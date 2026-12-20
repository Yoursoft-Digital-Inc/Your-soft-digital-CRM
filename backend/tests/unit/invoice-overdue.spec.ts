// QA #38 / #71: nothing ever set an invoice to OVERDUE.

jest.mock('../../src/config/database', () => ({
  prisma: { invoice: { findMany: jest.fn(), updateMany: jest.fn() } },
}));
jest.mock('../../src/common/events/event-bus', () => ({ eventBus: { emit: jest.fn(), on: jest.fn() } }));
jest.mock('../../src/common/services/tenant-mailer.service', () => ({ tenantMailerService: { sendTenantEmail: jest.fn() } }));
jest.mock('../../src/modules/communication-logs/communication-log.service', () => ({ communicationLogService: { createSafe: jest.fn() } }));

import { prisma } from '../../src/config/database';
import { eventBus } from '../../src/common/events/event-bus';
import { invoiceReminderService } from '../../src/modules/invoices/invoice-reminder.service';

const db = prisma as any;

beforeEach(() => jest.clearAllMocks());

it('marks past-due sent invoices OVERDUE and emits the status change', async () => {
  db.invoice.findMany.mockResolvedValue([
    { id: 'inv-1', tenantId: 't-1', invoiceNumber: 'INV-0001', status: 'SENT', clientId: 'c-1' },
    { id: 'inv-2', tenantId: 't-1', invoiceNumber: 'INV-0002', status: 'PARTIALLY_PAID', clientId: null },
  ]);
  db.invoice.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });

  const marked = await invoiceReminderService.markOverdueInvoices(new Date('2026-12-20T10:00:00'));

  const where = db.invoice.findMany.mock.calls[0][0].where;
  expect(where.status.in).toEqual(['SENT', 'VIEWED', 'PARTIALLY_PAID']);
  expect(where.amountDue).toEqual({ gt: 0 });
  expect(marked).toBe(1);
  expect(eventBus.emit).toHaveBeenCalledTimes(1);
  expect(eventBus.emit).toHaveBeenCalledWith('invoice.statusChanged', expect.objectContaining({
    invoiceId: 'inv-1', oldStatus: 'SENT', newStatus: 'OVERDUE',
  }));
});
