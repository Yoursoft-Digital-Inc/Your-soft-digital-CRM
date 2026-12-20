// Developer A final pass: #40 tenant timezone, #42 workflow/notification
// switches, #22 escaped reminder emails, #43 task lead link, #62 invoice
// billing address, #135 one shared Prisma client.

const mockDb: any = {
  tenantSettings: { findUnique: jest.fn() },
  quote: { findFirst: jest.fn() },
  $transaction: jest.fn(),
  task: { create: jest.fn(), findFirstOrThrow: jest.fn() },
};
jest.mock('../../src/config/database', () => ({ prisma: mockDb }));
jest.mock('../../src/common/services/tenant-mailer.service', () => ({
  tenantMailerService: { sendTenantEmail: jest.fn().mockResolvedValue({ sent: true }) },
}));
jest.mock('../../src/modules/tenants/tenant-preferences', () => ({
  getTenantWorkflowSettings: jest.fn(),
  getTenantNotificationPreferences: jest.fn(),
}));

import fs from 'fs';
import path from 'path';
import { ScheduledJob } from '@prisma/client';
import { businessDayAt, getTenantTimezone, leadFollowUpStart, zonedParts } from '../../src/common/utils/tenant-time';
import { toBillingAddress } from '../../src/modules/invoices/invoices.repository';
import { toInvoiceResponseDto } from '../../src/modules/invoices/invoices.dto';
import { quoteSignatureReminderService } from '../../src/modules/quotes/quote-signature-reminder.service';
import { tenantMailerService } from '../../src/common/services/tenant-mailer.service';
import { tasksRepository } from '../../src/modules/tasks/tasks.repository';

beforeEach(() => jest.clearAllMocks());

describe('#40 scheduling uses the workspace timezone', () => {
  const TZ = 'America/Toronto';

  it('a lead at 02:33 local gets its follow-up at 09:00 local, not 04:00', () => {
    const now = new Date('2026-12-21T07:33:00Z'); // 02:33 in Toronto (EST, UTC-5)
    const start = leadFollowUpStart(now, TZ);
    expect(start.toISOString()).toBe('2026-12-21T14:00:00.000Z');
    expect(zonedParts(start, TZ)).toMatchObject({ hour: 9, minute: 0 });
  });

  it('after 4 PM local the follow-up moves to 9 AM the next day; mid-day it is +2h on the hour', () => {
    expect(leadFollowUpStart(new Date('2026-12-21T22:10:00Z'), TZ).toISOString()).toBe('2026-12-22T14:00:00.000Z');
    expect(leadFollowUpStart(new Date('2026-12-21T15:45:00Z'), TZ).toISOString()).toBe('2026-12-21T17:00:00.000Z');
  });

  it('business days skip the weekend and land at the local hour, across DST', () => {
    // Friday 2026-12-18 → 3 business days → Wednesday 2026-12-23, 10:00 EST
    expect(businessDayAt(new Date('2026-12-18T16:00:00Z'), TZ, 3, 10).toISOString()).toBe('2026-12-23T15:00:00.000Z');
    // In summer the same wall time is UTC-4
    expect(businessDayAt(new Date('2026-07-10T16:00:00Z'), TZ, 1, 14).toISOString()).toBe('2026-07-13T18:00:00.000Z');
  });

  it('reads the timezone from tenant settings, falling back to America/Toronto', async () => {
    mockDb.tenantSettings.findUnique.mockResolvedValueOnce({ timezone: 'America/Vancouver' });
    await expect(getTenantTimezone('t-1')).resolves.toBe('America/Vancouver');
    mockDb.tenantSettings.findUnique.mockResolvedValueOnce({ timezone: 'Not/AZone' });
    await expect(getTenantTimezone('t-1')).resolves.toBe('America/Toronto');
    mockDb.tenantSettings.findUnique.mockResolvedValueOnce(null);
    await expect(getTenantTimezone('t-1')).resolves.toBe('America/Toronto');
  });
});

describe('#22 reminder emails escape client text', () => {
  it('a client name with HTML is escaped in the quote reminder', async () => {
    mockDb.quote.findFirst.mockResolvedValue({ status: 'SENT' });
    const sentAt = new Date('2026-12-01T10:00:00Z');
    await quoteSignatureReminderService.handleJob({
      id: 'j', tenantId: 't-1', type: 'quote.signature_reminder', status: 'RUNNING', attempts: 1,
      payload: { quoteId: 'q-1', day: 3, sentAt: sentAt.toISOString(), recipientEmail: 'a@b.c', recipientName: '<img src=x onerror=alert(1)>', publicLink: 'https://x/q?a=1&b=2' },
    } as unknown as ScheduledJob, new Date(sentAt.getTime() + 3 * 86400000 + 1000));

    const html = (tenantMailerService.sendTenantEmail as jest.Mock).mock.calls[0][0].html as string;
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).toContain('href="https://x/q?a=1&amp;b=2"');
  });
});

describe('#43 tasks can be linked to a lead', () => {
  it('stores leadId on create', async () => {
    const tx = { task: { create: jest.fn().mockResolvedValue({ id: 'task-1' }), findFirstOrThrow: jest.fn().mockResolvedValue({ id: 'task-1' }) }, taskTag: { findMany: jest.fn().mockResolvedValue([]), deleteMany: jest.fn(), createMany: jest.fn() }, tag: { upsert: jest.fn() } };
    mockDb.$transaction.mockImplementation((fn: any) => fn(tx));
    await tasksRepository.create('t-1', { title: 'Call Ann - New Lead', leadId: 'lead-1' } as any).catch(() => undefined);
    expect(tx.task.create.mock.calls[0][0].data.leadId).toBe('lead-1');
  });
});

describe('#62 per-invoice billing address', () => {
  it('keeps only filled fields and drops an empty address', () => {
    expect(toBillingAddress({ address: ' 12 King St ', city: 'Toronto', province: 'ON', postalCode: '' }))
      .toEqual({ address: '12 King St', city: 'Toronto', province: 'ON', postalCode: null });
    expect(toBillingAddress({ address: '', city: ' ' })).toBeNull();
    expect(toBillingAddress(undefined)).toBeUndefined();
  });

  it('is returned as billingAddress and clientAddress', () => {
    const dto = toInvoiceResponseDto({
      id: 'i', invoiceNumber: 'INV-0001', status: 'DRAFT', clientId: 'c', issueDate: new Date(), dueDate: new Date(),
      currency: 'CAD', subtotal: 0, taxAmount: 0, discountAmount: 0, total: 0, amountPaid: 0, amountDue: 0,
      billingAddress: { address: '12 King St', city: 'Toronto', province: 'ON', postalCode: 'M5H 1A1' },
    } as any);
    expect(dto.billingAddress).toEqual({ address: '12 King St', city: 'Toronto', province: 'ON', postalCode: 'M5H 1A1' });
    expect(dto.clientAddress).toEqual(dto.billingAddress);
  });
});

describe('#135 one shared Prisma client in Developer A modules', () => {
  it.each([
    'wallet/wallet.repository.ts',
    'crew/crew.service.ts',
    'expenses/expenses.repository.ts',
    'roof-estimator/roof-estimator.repository.ts',
    'roof-estimator/material-takeoff.service.ts',
    'proposals/proposals.repository.ts',
    'proposals/proposals.service.ts',
  ])('%s uses config/database', (file) => {
    const source = fs.readFileSync(path.join(__dirname, '../../src/modules', file), 'utf8');
    expect(source).not.toMatch(/new PrismaClient\(/);
    expect(source).toContain("from '../../config/database'");
  });
});
