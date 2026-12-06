jest.mock('../../src/config/database', () => ({ prisma: { quote: { findFirst: jest.fn(), findMany: jest.fn(), count: jest.fn() } } }));
jest.mock('../../src/common/services/tenant-mailer.service', () => ({ tenantMailerService: { sendTenantEmail: jest.fn() } }));
jest.mock('../../src/modules/projects/projects.service', () => ({ projectsService: {} }));
jest.mock('../../src/modules/notifications/notifications.service', () => ({ notificationsService: {} }));
jest.mock('../../src/modules/quotes/quote-signature-reminder.service', () => ({ quoteSignatureReminderService: {} }));
jest.mock('../../src/modules/quotes/quote-contract-pdf', () => ({ generateQuoteContractPdfBuffer: jest.fn() }));
jest.mock('../../src/modules/quotes/quote-schema-compat', () => ({ buildQuoteSelect: jest.fn(async relations => relations), stripUnsupportedQuoteSignatureFields: jest.fn() }));

import { quotesService } from '../../src/modules/quotes/quotes.service';
import { quotesController } from '../../src/modules/quotes/quotes.controller';
import { prisma } from '../../src/config/database';
import { tenantMailerService } from '../../src/common/services/tenant-mailer.service';

it.each(['billing@example.invalid', ''])('preserves recipient relations through the quote list controller for primaryEmail=%s', async primaryEmail => {
  const contact = { contactName: 'QA Contact', email: 'contact@example.invalid', mobilePhone: '4165550100' };
  const client = { id: 'client-1', clientName: 'QA Client', primaryEmail, contacts: [contact] };
  (prisma.quote.findMany as jest.Mock).mockResolvedValue([{
    id: 'quote-1', quoteNumber: 'QT-00001', client,
    lead: { id: 'lead-1', firstName: 'QA', lastName: 'Lead', email: 'lead@example.invalid' },
    subtotal: 100, taxAmount: 0, discountAmount: 0, total: 100,
  }]);
  (prisma.quote.count as jest.Mock).mockResolvedValue(1);
  const json = jest.fn();
  const next = jest.fn();

  await quotesController.getMany({ context: { tenantId: 'tenant-1' }, query: { page: 1, limit: 200 } } as any, { json } as any, next);

  expect(next).not.toHaveBeenCalled();
  expect(prisma.quote.findMany).toHaveBeenLastCalledWith(expect.objectContaining({
    select: expect.objectContaining({ client: { select: expect.objectContaining({
      primaryEmail: true, contacts: expect.objectContaining({ where: { isPrimaryContact: true } }),
    }) } }),
  }));
  expect(json).toHaveBeenCalledWith(expect.objectContaining({
    data: [expect.objectContaining({
      id: 'quote-1',
      client: { ...client, primaryEmail: primaryEmail || null },
      lead: expect.objectContaining({ email: 'lead@example.invalid' }),
    })],
    meta: expect.objectContaining({ page: 1, limit: 200, total: 1 }),
  }));
});

it.each([
  [{ primaryEmail: 'billing@example.invalid', contacts: [{ email: 'contact@example.invalid' }] }, { email: 'lead@example.invalid' }, 'billing@example.invalid'],
  [{ primaryEmail: ' ', contacts: [{ email: 'contact@example.invalid', mobilePhone: '4165550100' }] }, { email: 'lead@example.invalid' }, 'contact@example.invalid'],
  [{ primaryEmail: '', contacts: [] }, { email: 'lead@example.invalid' }, 'lead@example.invalid'],
  [null, null, undefined],
])('resolves only existing recipient email data, without sending mail', (client, lead, expected) => {
  const recipient = (quotesService as any).resolveRecipientProfile({ client, lead });
  expect(recipient.email).toBe(expected);
  expect(tenantMailerService.sendTenantEmail).not.toHaveBeenCalled();
});

it('loads the primary contact relation for contract and delivery recipient resolution', async () => {
  (prisma.quote.findFirst as jest.Mock).mockResolvedValue(null);
  await (quotesService as any).loadQuoteContractRecord({ id: 'quote-1', tenantId: 'tenant-1' });
  expect((prisma.quote.findFirst as jest.Mock).mock.calls[0][0].select.client.select.contacts).toMatchObject({
    where: { isPrimaryContact: true }, take: 1, select: { contactName: true, email: true, mobilePhone: true },
  });
});
