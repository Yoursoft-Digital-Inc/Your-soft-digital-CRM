jest.mock('../../src/config/database', () => ({ prisma: {
  invoice: { findFirst: jest.fn() }, tenantSettings: { findUnique: jest.fn() },
} }));
jest.mock('../../src/modules/invoices/invoices.repository', () => ({ invoicesRepository: { findById: jest.fn(), update: jest.fn(), markSentAfterDelivery: jest.fn() } }));
jest.mock('../../src/common/services/tenant-mailer.service', () => ({ tenantMailerService: { getTenantSender: jest.fn(), sendTenantEmail: jest.fn() } }));
jest.mock('../../src/common/services/activity-logger.service', () => ({ activityLogger: { log: jest.fn() } }));
jest.mock('../../src/common/services/client-lifecycle.service', () => ({ clientLifecycleService: {} }));
jest.mock('../../src/common/events/event-bus', () => ({ eventBus: { emit: jest.fn() } }));
jest.mock('../../src/common/utils/logger', () => ({ logger: { warn: jest.fn() } }));
jest.mock('../../src/modules/communication-logs/communication-log.service', () => ({ communicationLogService: { createSafe: jest.fn() } }));
jest.mock('../../src/config', () => ({ config: { upload: { uploadPath: '/synthetic/uploads' } } }));
jest.mock('../../src/modules/stripe-connect/stripe-connect.service', () => ({ stripeConnectService: { createInvoiceCheckout: jest.fn() } }));

import { prisma } from '../../src/config/database';
import { invoicesRepository } from '../../src/modules/invoices/invoices.repository';
import { InvoicesService } from '../../src/modules/invoices/invoices.service';
import { tenantMailerService } from '../../src/common/services/tenant-mailer.service';
import { eventBus } from '../../src/common/events/event-bus';
import { stripeConnectService } from '../../src/modules/stripe-connect/stripe-connect.service';
import { ConflictError, ServiceUnavailableError } from '../../src/common/errors/HttpErrors';

const repo = invoicesRepository as jest.Mocked<typeof invoicesRepository>;
const db = prisma as any;
const mailer = tenantMailerService as jest.Mocked<typeof tenantMailerService>;
const createCheckout = stripeConnectService.createInvoiceCheckout as jest.Mock;
const paymentOptions = { includePaymentLink: true, idempotencyKey: 'synthetic-invoice-email-key' };
const checkoutResult = () => ({
  checkoutId: 'checkout-a', status: 'OPEN',
  url: 'https://checkout.stripe.com/c/pay/cs_test_synthetic?locale=en&qa=local',
  sessionId: 'cs_test_synthetic', expiresAt: new Date(Date.now() + 3600000).toISOString(), amount: 113, currency: 'cad',
});
const invoice = () => ({
  id: 'invoice-a', tenantId: 'tenant-a', invoiceNumber: 'INV-QA-1', status: 'DRAFT',
  issueDate: new Date('2026-01-01'), dueDate: new Date('2026-02-01'), currency: 'CAD',
  subtotal: 100, taxAmount: 13, total: 113, amountPaid: 0, amountDue: 113,
  clientId: 'client-a', client: { id: 'client-a', clientName: 'Synthetic Customer', primaryEmail: 'client@example.invalid' },
  items: [{ description: 'Synthetic roof repair', quantity: 1, unitPrice: 100, amount: 100 }],
});
let service: InvoicesService;
let pdf: jest.SpyInstance;

beforeEach(() => {
  service = new InvoicesService();
  repo.findById.mockResolvedValue(invoice() as never);
  repo.update.mockImplementation(async (_id, _tenant, data) => ({ ...invoice(), ...data }) as never);
  repo.markSentAfterDelivery.mockImplementation(async (_id, _tenant, sentAt) => ({ ...invoice(), status: 'SENT', sentAt }) as never);
  db.invoice.findFirst.mockResolvedValue(invoice());
  db.tenantSettings.findUnique.mockResolvedValue({ tenant: { name: 'Synthetic Roofing' }, integrations: {} });
  mailer.getTenantSender.mockResolvedValue({ senderName: 'Synthetic Roofing', senderEmail: 'sender@example.invalid', send: jest.fn() });
  mailer.sendTenantEmail.mockResolvedValue({ sent: true, outcome: 'accepted', senderName: 'Synthetic Roofing', senderEmail: 'sender@example.invalid' });
  pdf = jest.spyOn(service, 'generatePdf').mockResolvedValue({ buffer: Buffer.from('synthetic-pdf'), fileName: 'invoice-qa.pdf' });
  createCheckout.mockResolvedValue(checkoutResult());
});

it('preserves a manual invoice send with its PDF and no invented payment link', async () => {
  const result = await service.sendInvoice('invoice-a', 'tenant-a', undefined, 'actor-a');
  expect(result.status).toBe('SENT');
  expect(repo.findById).toHaveBeenCalledWith('invoice-a', 'tenant-a');
  expect(db.invoice.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'invoice-a', tenantId: 'tenant-a' } }));
  expect(pdf).toHaveBeenCalledWith('invoice-a', 'tenant-a');
  expect(mailer.sendTenantEmail).toHaveBeenCalledWith(expect.objectContaining({
    tenantId: 'tenant-a', preferredUserId: 'actor-a', to: 'client@example.invalid',
    subject: 'Invoice INV-QA-1 from Synthetic Roofing',
    attachments: [{ filename: 'invoice-qa.pdf', content: Buffer.from('synthetic-pdf'), contentType: 'application/pdf' }],
  }));
  const sent = mailer.sendTenantEmail.mock.calls[0][0];
  expect(sent.html).not.toMatch(/Pay (?:now|invoice)|checkout\.stripe\.com|href=/i);
  expect(sent.text).not.toMatch(/Pay (?:now|invoice)|checkout\.stripe\.com/i);
  expect(createCheckout).not.toHaveBeenCalled();
  expect(repo.markSentAfterDelivery).toHaveBeenCalledWith('invoice-a', 'tenant-a', expect.any(Date));
  expect(repo.markSentAfterDelivery.mock.invocationCallOrder[0]).toBeGreaterThan(mailer.sendTenantEmail.mock.invocationCallOrder[0]);
  expect(repo.update).not.toHaveBeenCalled();
});

it('uses the explicitly selected recipient without accepting caller payment URL fields', async () => {
  db.invoice.findFirst.mockResolvedValue({ ...invoice(), paymentUrl: 'https://attacker.example.invalid/pay', checkoutUrl: 'javascript:alert(1)' });
  await service.sendInvoice('invoice-a', 'tenant-a', 'alternate@example.invalid', 'actor-a');
  const sent = mailer.sendTenantEmail.mock.calls[0][0];
  expect(sent.to).toBe('alternate@example.invalid');
  expect(sent.html).not.toMatch(/attacker|javascript:/);
  expect(sent.text).not.toMatch(/attacker|javascript:/);
});

it('HTML-escapes client, company, invoice number and line-item text', async () => {
  db.invoice.findFirst.mockResolvedValue({ ...invoice(), invoiceNumber: 'INV-<script>alert(1)</script>',
    client: { ...invoice().client, clientName: '<img src=x onerror=alert(1)>' },
    items: [{ ...invoice().items[0], description: '<a href="https://attacker.invalid">Repair</a>' }],
  });
  db.tenantSettings.findUnique.mockResolvedValue({ tenant: { name: 'Roofing <script>alert(2)</script>' }, integrations: {} });
  await service.sendInvoice('invoice-a', 'tenant-a');
  const html = mailer.sendTenantEmail.mock.calls[0][0].html;
  expect(html).not.toMatch(/<script|<img src=x|<a href="https:\/\/attacker/);
  expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
  expect(html).toContain('&lt;script&gt;');
  expect(html).toContain('&lt;a href=&quot;https://attacker.invalid&quot;&gt;');
});

it('denies a foreign tenant invoice before accessing mail or generating a PDF', async () => {
  repo.findById.mockResolvedValue(null);
  await expect(service.sendInvoice('foreign-invoice', 'tenant-a')).rejects.toMatchObject({ statusCode: 404 });
  expect(db.invoice.findFirst).not.toHaveBeenCalled();
  expect(mailer.getTenantSender).not.toHaveBeenCalled();
  expect(mailer.sendTenantEmail).not.toHaveBeenCalled();
  expect(pdf).not.toHaveBeenCalled();
});

it('does not send an invoice that disappeared between tenant-scoped reads', async () => {
  db.invoice.findFirst.mockResolvedValue(null);
  await expect(service.sendInvoice('invoice-a', 'tenant-a')).rejects.toMatchObject({ statusCode: 404 });
  expect(mailer.sendTenantEmail).not.toHaveBeenCalled();
  expect(repo.update).not.toHaveBeenCalled();
  expect(repo.markSentAfterDelivery).not.toHaveBeenCalled();
});

it('requires a recipient before any mail provider activity', async () => {
  db.invoice.findFirst.mockResolvedValue({ ...invoice(), client: { ...invoice().client, primaryEmail: '' } });
  await expect(service.sendInvoice('invoice-a', 'tenant-a')).rejects.toMatchObject({ statusCode: 400 });
  expect(mailer.getTenantSender).not.toHaveBeenCalled();
  expect(mailer.sendTenantEmail).not.toHaveBeenCalled();
});

it.each(['partial', 'unknown'] as const)('%s SMTP acceptance never marks an invoice sent or emits invoice.sent', async outcome => {
  mailer.sendTenantEmail.mockResolvedValue({ sent: false, outcome, error: 'Check provider records before retrying to avoid duplicate emails.', senderEmail: 'sender@example.invalid', senderName: 'Synthetic Roofing' });
  await expect(service.sendInvoice('invoice-a', 'tenant-a')).rejects.toMatchObject({ statusCode: 409, message: expect.stringMatching(/Check provider records before retrying/) });
  expect(mailer.sendTenantEmail).toHaveBeenCalledTimes(1);
  expect(repo.update).not.toHaveBeenCalled();
  expect(repo.markSentAfterDelivery).not.toHaveBeenCalled();
  expect(eventBus.emit).not.toHaveBeenCalled();
});

it('passes only server invoice identity and access context to checkout, then escapes the returned URL', async () => {
  const dataAccess = { hasFullAccess: false, allowedClientIds: ['client-a'], allowedProjectIds: [], employeeId: 'employee-a' };
  await service.sendInvoice('invoice-a', 'tenant-a', undefined, 'actor-a', {
    ...paymentOptions, dataAccess,
    url: 'https://attacker.invalid', amount: 1, currency: 'usd', connectedAccountId: 'acct_foreign',
  } as any);
  expect(createCheckout).toHaveBeenCalledWith({ tenantId: 'tenant-a', userId: 'actor-a', dataAccess }, 'invoice-a', paymentOptions.idempotencyKey);
  const sent = mailer.sendTenantEmail.mock.calls[0][0];
  expect(sent.html).toContain('href="https://checkout.stripe.com/c/pay/cs_test_synthetic?locale=en&amp;qa=local"');
  expect(sent.html).toContain('Pay invoice securely');
  expect(sent.text).toContain('Pay invoice securely: https://checkout.stripe.com/c/pay/cs_test_synthetic?locale=en&qa=local');
  expect(sent.html).not.toMatch(/attacker|acct_foreign/);
  expect(createCheckout.mock.invocationCallOrder[0]).toBeLessThan(mailer.sendTenantEmail.mock.invocationCallOrder[0]);
});

it('explicit false preserves a manual send without a configured gateway', async () => {
  createCheckout.mockRejectedValue(new ServiceUnavailableError('Stripe is not configured'));
  await expect(service.sendInvoice('invoice-a', 'tenant-a', undefined, 'actor-a', { includePaymentLink: false })).resolves.toMatchObject({ status: 'SENT' });
  expect(createCheckout).not.toHaveBeenCalled();
});

it('requires the requested-link idempotency key before checkout or SMTP', async () => {
  await expect(service.sendInvoice('invoice-a', 'tenant-a', undefined, 'actor-a', { includePaymentLink: true })).rejects.toMatchObject({ statusCode: 400 });
  expect(createCheckout).not.toHaveBeenCalled();
  expect(mailer.sendTenantEmail).not.toHaveBeenCalled();
  expect(repo.update).not.toHaveBeenCalled();
  expect(repo.markSentAfterDelivery).not.toHaveBeenCalled();
});

it.each([
  ['missing gateway', new ServiceUnavailableError('Stripe is not configured'), 503],
  ['merchant not ready', new ConflictError('Merchant is not ready'), 409],
  ['invoice changed', new ConflictError('Invoice balance changed'), 409],
] as const)('does not silently send without a requested link when %s', async (_label, error, statusCode) => {
  createCheckout.mockRejectedValue(error);
  await expect(service.sendInvoice('invoice-a', 'tenant-a', undefined, 'actor-a', paymentOptions)).rejects.toMatchObject({ statusCode });
  expect(mailer.sendTenantEmail).not.toHaveBeenCalled();
  expect(repo.update).not.toHaveBeenCalled();
  expect(repo.markSentAfterDelivery).not.toHaveBeenCalled();
  expect(eventBus.emit).not.toHaveBeenCalled();
});

it.each([
  ['no URL', { url: null }],
  ['malformed URL', { url: 'not-a-url' }],
  ['script URL', { url: 'javascript:alert(1)' }],
  ['insecure URL', { url: 'http://checkout.stripe.com/c/pay/cs_test_synthetic' }],
  ['lookalike hostname', { url: 'https://checkout.stripe.com.attacker.invalid/c/pay/cs_test_synthetic' }],
  ['embedded credentials', { url: 'https://user:pass@checkout.stripe.com/c/pay/cs_test_synthetic' }],
  ['nonstandard port', { url: 'https://checkout.stripe.com:8443/c/pay/cs_test_synthetic' }],
  ['missing session', { sessionId: null }],
  ['missing expiry', { expiresAt: null }],
  ['invalid expiry', { expiresAt: 'not-a-date' }],
  ['expired checkout', { expiresAt: '2020-01-01T00:00:00Z' }],
  ['settled checkout', { status: 'PAID' }],
  ['pending checkout', { status: 'PENDING' }],
])('fails closed for %s and never calls SMTP', async (_label, invalid) => {
  createCheckout.mockResolvedValue({ ...checkoutResult(), ...invalid });
  await expect(service.sendInvoice('invoice-a', 'tenant-a', undefined, 'actor-a', paymentOptions)).rejects.toMatchObject({ statusCode: 503 });
  expect(mailer.sendTenantEmail).not.toHaveBeenCalled();
  expect(repo.update).not.toHaveBeenCalled();
  expect(repo.markSentAfterDelivery).not.toHaveBeenCalled();
});

it.each(['partial', 'unknown'] as const)('requested payment link plus %s SMTP result is a conflict, not false success', async outcome => {
  mailer.sendTenantEmail.mockResolvedValue({ sent: false, outcome, error: 'Check provider records before retrying.', senderEmail: 'sender@example.invalid', senderName: 'Synthetic Roofing' });
  await expect(service.sendInvoice('invoice-a', 'tenant-a', undefined, 'actor-a', paymentOptions)).rejects.toMatchObject({ statusCode: 409 });
  expect(createCheckout).toHaveBeenCalledTimes(1);
  expect(mailer.sendTenantEmail).toHaveBeenCalledTimes(1);
  expect(repo.update).not.toHaveBeenCalled();
  expect(repo.markSentAfterDelivery).not.toHaveBeenCalled();
  expect(eventBus.emit).not.toHaveBeenCalled();
});

it('an SMTP failure does not change invoice status', async () => {
  mailer.sendTenantEmail.mockResolvedValue({ sent: false, outcome: 'rejected', error: 'SMTP authentication failed.', senderEmail: 'sender@example.invalid', senderName: 'Synthetic Roofing' });
  await expect(service.sendInvoice('invoice-a', 'tenant-a')).rejects.toMatchObject({ statusCode: 400 });
  expect(repo.update).not.toHaveBeenCalled();
  expect(repo.markSentAfterDelivery).not.toHaveBeenCalled();
  expect(eventBus.emit).not.toHaveBeenCalled();
});
