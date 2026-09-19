jest.mock('../../src/config/database', () => ({ prisma: {
  tenant: { findUniqueOrThrow: jest.fn() },
  subscription: { findUnique: jest.fn() },
  employee: { count: jest.fn() },
  contact: { count: jest.fn() },
  auditLog: { count: jest.fn() },
} }));
jest.mock('../../src/modules/settings/settings.repository', () => ({ settingsRepository: {} }));
jest.mock('../../src/common/services/mailer.service', () => ({ mailerService: {} }));
jest.mock('../../src/modules/emails/mailbox.repository', () => ({ mailboxRepository: {} }));

import { prisma } from '../../src/config/database';
import { SettingsManager } from '../../src/modules/settings/settings.manager';
import { toBillingResponseDto } from '../../src/modules/settings/settings.dto';
import { settingsService } from '../../src/modules/settings/settings.service';

it('TK-0099 billing context reads both persisted sources without a mutation dependency', async () => {
  const db = prisma as any;
  db.tenant.findUniqueOrThrow.mockResolvedValue({ settings: { plan: 'premium' }, fileStorageQuota: 0, fileStorageUsed: 0 });
  db.subscription.findUnique.mockResolvedValue({ planType: 'STARTER', status: 'ACTIVE', monthlyRate: 99, totalPaid: 0 });
  db.employee.count.mockResolvedValue(1);
  db.contact.count.mockResolvedValue(0);
  db.auditLog.count.mockResolvedValue(0);
  const response = toBillingResponseDto(await new SettingsManager().getBillingContext('mock-tenant'));
  expect(db.tenant.findUniqueOrThrow).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'mock-tenant' }, select: expect.objectContaining({ settings: true }) }));
  expect(db.subscription.findUnique).toHaveBeenCalledWith({ where: { tenantId: 'mock-tenant' } });
  expect(response).toMatchObject({ key: 'STARTER', hasPlanMismatch: true, onboardingPlan: { key: 'ENTERPRISE' }, recordedMonthlyRate: 99 });
});

describe('TK-0099 renewal representation', () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-09-19T12:00:00Z'));
    (prisma.tenant.findUniqueOrThrow as jest.Mock).mockResolvedValue({ settings: { plan: 'premium' }, fileStorageQuota: 0, fileStorageUsed: 0 });
  });
  afterEach(() => jest.useRealTimers());

  it.each(['2026-05-18T00:00:00Z', '2026-09-19T12:00:00Z'])('past or elapsed renewal %s is not a synthetic upcoming invoice', async (date) => {
    const subscription = Object.freeze({ id: 'mock-subscription', planType: 'STARTER', status: 'ACTIVE', monthlyRate: 99, totalPaid: 0, nextBillingDate: new Date(date) });
    (prisma.subscription.findUnique as jest.Mock).mockResolvedValue(subscription);
    expect(await settingsService.getBilling('mock-tenant')).toMatchObject({ recordedNextBillingDate: new Date(date), nextBillingDate: null, renewalScheduleStatus: 'stale' });
    expect(await settingsService.getBillingInvoices('mock-tenant')).toEqual([]);
    expect(subscription.nextBillingDate).toEqual(new Date(date));
  });

  it('a genuine future renewal remains visible without modifying the stored record', async () => {
    (prisma.subscription.findUnique as jest.Mock).mockResolvedValue({ id: 'mock-subscription', planType: 'STARTER', status: 'ACTIVE', monthlyRate: 99, totalPaid: 0, nextBillingDate: new Date('2026-10-18') });
    expect(await settingsService.getBilling('mock-tenant')).toMatchObject({ nextBillingDate: new Date('2026-10-18'), renewalScheduleStatus: 'scheduled' });
    expect(await settingsService.getBillingInvoices('mock-tenant')).toEqual([expect.objectContaining({ status: 'UPCOMING', dueAt: new Date('2026-10-18') })]);
  });

  it('cancelled subscriptions never imply a future renewal', async () => {
    (prisma.subscription.findUnique as jest.Mock).mockResolvedValue({ id: 'mock-subscription', planType: 'STARTER', status: 'CANCELLED', monthlyRate: 99, totalPaid: 0, nextBillingDate: new Date('2026-10-18') });
    expect(await settingsService.getBilling('mock-tenant')).toMatchObject({ nextBillingDate: null, renewalScheduleStatus: 'none' });
    expect(await settingsService.getBillingInvoices('mock-tenant')).toEqual([]);
  });
});
