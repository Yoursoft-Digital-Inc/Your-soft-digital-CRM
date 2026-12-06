jest.mock('../../src/config/database', () => ({ prisma: {
  $transaction: jest.fn(), invoice: { findFirst: jest.fn() }, tenantSettings: { findUnique: jest.fn() }, client: { findFirst: jest.fn() },
} }));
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
import { stripeConnectService } from '../../src/modules/stripe-connect/stripe-connect.service';
import { lockInvoice } from '../../src/modules/invoices/invoice-lock';
import { eventBus } from '../../src/common/events/event-bus';
import { activityLogger } from '../../src/common/services/activity-logger.service';

const db = prisma as any;
const mailer = tenantMailerService as jest.Mocked<typeof tenantMailerService>;
const createCheckout = stripeConnectService.createInvoiceCheckout as jest.Mock;
const paymentOptions = { includePaymentLink: true, idempotencyKey: 'synthetic-invoice-email-key' };
let row: Record<string, any>;
let checkoutOpen: boolean;
let service: InvoicesService;
let lockTail: Promise<void>;
let trace: string[];
let writes: Array<{ where: unknown; data: Record<string, unknown> }>;
let onLockRequest: (() => void) | undefined;

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

const readRow = (where: { id: string; tenantId: string }) => where.id === row.id && where.tenantId === row.tenantId ? { ...row } : null;

beforeEach(() => {
  jest.clearAllMocks();
  row = {
    id: 'invoice-a', tenantId: 'tenant-a', invoiceNumber: 'INV-QA-1', status: 'DRAFT', sentAt: null, paidAt: null,
    issueDate: new Date('2026-01-01'), dueDate: new Date('2026-02-01'), currency: 'CAD',
    subtotal: 100, taxAmount: 13, total: 113, amountPaid: 0, amountDue: 113,
    clientId: 'client-a', client: { id: 'client-a', clientName: 'Synthetic Customer', primaryEmail: 'client@example.invalid' },
    items: [], payments: [],
  };
  checkoutOpen = false; lockTail = Promise.resolve(); trace = []; writes = []; onLockRequest = undefined;
  db.invoice.findFirst.mockImplementation(async ({ where }: any) => readRow(where));
  db.client.findFirst.mockResolvedValue({ id: 'client-a' });
  db.tenantSettings.findUnique.mockResolvedValue({ tenant: { name: 'Synthetic Roofing' }, integrations: {} });
  // Execute the real repository against a fake database which serializes row
  // locks. A transaction cannot read or write an invoice before obtaining its lock.
  db.$transaction.mockImplementation(async (callback: (tx: any) => Promise<unknown>) => {
    let locked = false;
    let unlock = () => {};
    const tx = {
      $queryRaw: jest.fn(async (_sql, id: string, tenantId: string) => {
        expect([id, tenantId]).toEqual(['invoice-a', expect.any(String)]);
        trace.push('lock-request');
        onLockRequest?.();
        const previous = lockTail;
        lockTail = new Promise<void>(resolve => { unlock = resolve; });
        await previous;
        locked = true; trace.push('locked');
        return readRow({ id, tenantId }) ? [{ id }] : [];
      }),
      invoice: {
        findFirst: jest.fn(async ({ where }: any) => {
          expect(locked).toBe(true); trace.push('read');
          return readRow(where);
        }),
        update: jest.fn(async ({ where, data }: any) => {
          expect(locked).toBe(true); trace.push('write');
          expect(where).toEqual({ id_tenantId: { id: 'invoice-a', tenantId: 'tenant-a' } });
          writes.push({ where, data });
          Object.assign(row, data);
          return { ...row };
        }),
      },
      stripeCheckout: {
        findFirst: jest.fn(async ({ where }: any) => {
          expect(locked).toBe(true); trace.push('checkout-guard');
          expect(where).toMatchObject({ invoiceId: 'invoice-a', tenantId: 'tenant-a' });
          return checkoutOpen ? { id: 'checkout-a' } : null;
        }),
      },
    };
    try { return await callback(tx); } finally { if (locked) { trace.push('unlock'); unlock(); } }
  });
  mailer.getTenantSender.mockResolvedValue({ senderName: 'Synthetic Roofing', senderEmail: 'sender@example.invalid', send: jest.fn() });
  mailer.sendTenantEmail.mockResolvedValue({ sent: true, outcome: 'accepted', senderName: 'Synthetic Roofing', senderEmail: 'sender@example.invalid' });
  createCheckout.mockImplementation(async () => {
    checkoutOpen = true;
    return { checkoutId: 'checkout-a', status: 'OPEN', url: 'https://checkout.stripe.com/c/pay/cs_test_synthetic',
      sessionId: 'cs_test_synthetic', expiresAt: new Date(Date.now() + 3600000).toISOString(), amount: 113, currency: 'cad' };
  });
  service = new InvoicesService();
  jest.spyOn(service, 'generatePdf').mockResolvedValue({ buffer: Buffer.from('synthetic-pdf'), fileName: 'invoice-qa.pdf' });
});

it('persists an accepted payment-link email through the real repository while checkout remains OPEN', async () => {
  const outcome = await service.sendInvoice('invoice-a', 'tenant-a', undefined, 'actor-a', paymentOptions)
    .then(result => ({ result, error: null }), error => ({ result: null, error }));
  expect(mailer.sendTenantEmail).toHaveBeenCalledTimes(1);
  expect(outcome.error).toBeNull();
  expect(outcome.result).toMatchObject({ status: 'SENT', sentAt: expect.any(Date), amountDue: 113, amountPaid: 0 });
  expect(checkoutOpen).toBe(true);
  expect(trace).toEqual(['lock-request', 'locked', 'read', 'write', 'unlock']);
  expect(writes).toEqual([{ where: { id_tenantId: { id: 'invoice-a', tenantId: 'tenant-a' } }, data: { status: 'SENT', sentAt: expect.any(Date) } }]);
});

it.each(['PAID', 'PARTIALLY_PAID'])('waits for a concurrent %s settlement lock, then preserves its money and status', async status => {
  const smtpEntered = deferred();
  const smtpAccepted = deferred();
  const settlementLocked = deferred();
  const releaseSettlement = deferred();
  const markerRequested = deferred();
  const amountPaid = status === 'PAID' ? 113 : 50;
  const amountDue = 113 - amountPaid;
  const paidAt = status === 'PAID' ? new Date('2026-01-02') : null;
  mailer.sendTenantEmail.mockImplementation(async () => {
    smtpEntered.resolve();
    await smtpAccepted.promise;
    return { sent: true, outcome: 'accepted', senderName: 'Synthetic Roofing', senderEmail: 'sender@example.invalid' };
  });
  const sending = service.sendInvoice('invoice-a', 'tenant-a', undefined, 'actor-a', paymentOptions);
  await smtpEntered.promise;
  const settlement = db.$transaction(async (tx: any) => {
    await lockInvoice(tx, 'invoice-a', 'tenant-a');
    await tx.invoice.update({ where: { id_tenantId: { id: 'invoice-a', tenantId: 'tenant-a' } }, data: { status, amountPaid, amountDue, paidAt } });
    settlementLocked.resolve();
    await releaseSettlement.promise;
  });
  await settlementLocked.promise;
  onLockRequest = markerRequested.resolve;
  smtpAccepted.resolve();
  await markerRequested.promise;
  expect(trace).toEqual(['lock-request', 'locked', 'write', 'lock-request']);
  releaseSettlement.resolve();
  const [result] = await Promise.all([sending, settlement]);
  expect(result).toMatchObject({ status, amountPaid, amountDue, paidAt, sentAt: expect.any(Date) });
  expect(trace).toEqual(['lock-request', 'locked', 'write', 'lock-request', 'unlock', 'locked', 'read', 'write', 'unlock']);
  expect(writes[1].data).toEqual({ sentAt: expect.any(Date) });
  expect(activityLogger.log).toHaveBeenCalledWith(expect.objectContaining({ metadata: expect.objectContaining({ newStatus: status }) }));
  expect(mailer.sendTenantEmail).toHaveBeenCalledTimes(1);
});

it.each(['SENT', 'VIEWED', 'OVERDUE', 'PAID', 'PARTIALLY_PAID', 'CANCELLED', 'REFUNDED'])('the internal marker preserves existing %s and every financial field', async status => {
  row.status = status;
  row.amountPaid = 50;
  row.amountDue = 63;
  checkoutOpen = true;
  const sentAt = new Date();
  await expect(invoicesRepository.markSentAfterDelivery('invoice-a', 'tenant-a', sentAt))
    .resolves.toMatchObject({ status, sentAt, total: 113, amountPaid: 50, amountDue: 63, paidAt: null });
  expect(writes[0].data).toEqual({ sentAt });
  expect(trace).not.toContain('checkout-guard');
});

it('the marker rejects a foreign tenant under the lock without writing', async () => {
  await expect(invoicesRepository.markSentAfterDelivery('invoice-a', 'foreign-tenant', new Date()))
    .rejects.toMatchObject({ statusCode: 404 });
  expect(writes).toEqual([]);
  expect(trace).toEqual(['lock-request', 'locked', 'read', 'unlock']);
});

it.each([
  ['status', { status: 'SENT' }], ['currency', { currency: 'USD' }],
  ['tax', { taxRate: 5 }], ['discount', { discountAmount: 1 }],
  ['items', { items: [{ description: 'Changed', quantity: 1, unitPrice: 200, amount: 200 }] }],
])('generic %s edits remain blocked with an unresolved checkout', async (_label, data) => {
  checkoutOpen = true;
  await expect(invoicesRepository.update('invoice-a', 'tenant-a', data as never)).rejects.toMatchObject({ statusCode: 409 });
  expect(writes).toEqual([]);
  expect(trace).toEqual(['lock-request', 'locked', 'checkout-guard', 'unlock']);
});

it('manual payment and mark-paid mutations still honor the unresolved-checkout guard', async () => {
  checkoutOpen = true;
  await expect(invoicesRepository.recordPayment('invoice-a', 'tenant-a', { amount: 1, paymentMethod: 'CASH' }))
    .rejects.toMatchObject({ statusCode: 409 });
  await expect(invoicesRepository.markAsPaid('invoice-a', 'tenant-a')).rejects.toMatchObject({ statusCode: 409 });
  expect(writes).toEqual([]);
});

it.each(['partial', 'unknown'] as const)('%s SMTP never enters the sent-marker transaction', async outcome => {
  mailer.sendTenantEmail.mockResolvedValue({ sent: false, outcome, error: 'Check provider records first.', senderName: 'Synthetic Roofing', senderEmail: 'sender@example.invalid' });
  await expect(service.sendInvoice('invoice-a', 'tenant-a', undefined, 'actor-a', paymentOptions)).rejects.toMatchObject({ statusCode: 409 });
  expect(db.$transaction).not.toHaveBeenCalled();
  expect(row).toMatchObject({ status: 'DRAFT', sentAt: null, amountDue: 113, amountPaid: 0 });
  expect(eventBus.emit).not.toHaveBeenCalled();
});
