jest.mock('../../src/config/database', () => ({ prisma: {
  $transaction: jest.fn(), subscription: { findUnique: jest.fn(), upsert: jest.fn(), update: jest.fn() },
  tenant: { update: jest.fn() },
  stripeSubscription: { findUnique: jest.fn() },
} }));
jest.mock('../../src/modules/settings/settings.repository', () => ({ settingsRepository: {} }));
jest.mock('../../src/modules/settings/settings.manager', () => ({ settingsManager: { getBillingContext: jest.fn().mockResolvedValue({
  tenant: { settings: {}, fileStorageQuota: 0, fileStorageUsed: 0 }, subscription: null, usersCount: 0, contactsCount: 0, apiCallsCount: 0,
}) } }));
jest.mock('../../src/common/services/mailer.service', () => ({ mailerService: {} }));
jest.mock('../../src/modules/emails/mailbox.repository', () => ({ mailboxRepository: {} }));

import { prisma } from '../../src/config/database';
import { settingsService } from '../../src/modules/settings/settings.service';

beforeEach(() => jest.clearAllMocks());

it('cannot activate a paid plan without verified payment processing', async () => {
  await expect(settingsService.updateBilling('tenant-1', { planType: 'ENTERPRISE', billingCycle: 'YEARLY' }))
    .rejects.toMatchObject({ statusCode: 503 });
  expect(prisma.subscription.upsert).not.toHaveBeenCalled();
  expect(prisma.tenant.update).not.toHaveBeenCalled();
  expect(prisma.$transaction).not.toHaveBeenCalled();
});

it('cannot reactivate paid entitlements without verified payment processing', async () => {
  (prisma.subscription.findUnique as jest.Mock).mockResolvedValue({ planType: 'ENTERPRISE', billingCycle: 'MONTHLY', status: 'CANCELLED' });
  await expect(settingsService.reactivateBillingSubscription('tenant-1')).rejects.toMatchObject({ statusCode: 503 });
  expect(prisma.subscription.update).not.toHaveBeenCalled();
  expect(prisma.tenant.update).not.toHaveBeenCalled();
  expect(prisma.$transaction).not.toHaveBeenCalled();
});

it('cannot locally cancel a provider-linked subscription', async () => {
  (prisma.stripeSubscription.findUnique as jest.Mock).mockResolvedValue({ id: 'stripe-sub' });
  await expect(settingsService.cancelBillingSubscription('tenant-1')).rejects.toMatchObject({ statusCode: 503 });
  expect(prisma.subscription.update).not.toHaveBeenCalled();
});
