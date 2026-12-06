jest.mock('../../src/config/database', () => ({ prisma: {
  tenant: { findUnique: jest.fn(), update: jest.fn() },
  role: { findMany: jest.fn() },
  $transaction: jest.fn(),
} }));
jest.mock('../../src/modules/users/users.service', () => ({ usersService: { invite: jest.fn() } }));

import { prisma } from '../../src/config/database';
import { TenantsService } from '../../src/modules/tenants/tenants.service';
import { usersService } from '../../src/modules/users/users.service';
import { tenantOnboardingSchema } from '../../src/modules/tenants/tenants.validators';
import { normalizePlanKey } from '../../src/modules/settings/settings.constants';
import { toBillingResponseDto, toCompanyProfileDto } from '../../src/modules/settings/settings.dto';

describe('onboarding support regressions', () => {
  const service = new TenantsService();
  const db = prisma as unknown as Record<string, any>;
  const invite = usersService.invite as jest.Mock;
  let tenant: any;
  let tx: any;
  const input = () => tenantOnboardingSchema.parse({ body: {
    modules: ['leads', 'finance', 'projects'],
    settings: { currency: 'CAD', timezone: 'America/Toronto', dateFormat: 'YYYY-MM-DD' },
    companyProfile: { companyName: 'Mock Roofing', address: '123 Test Street' },
    invoiceSettings: { paymentTermsDays: 0, defaultDepositPercent: 0, gstRate: 5, pstRate: 7, enablePst: false },
    teamInvites: [{ email: 'employee@example.test', role: 'employee' }],
    jobTemplates: [{ name: 'Roof', jobType: 'REPAIR', defaultTimeline: 1, crewSize: 1, tasks: [
      { title: 'First task', offsetDays: 0 }, { title: 'Second task', offsetDays: 0 },
    ] }],
  } }).body;

  beforeEach(() => {
    jest.clearAllMocks();
    tenant = { id: 'tenant-test', name: 'Mock Roofing', slug: 'mock', settings: { plan: 'standard' }, subscription: { planType: 'STANDARD' }, tenantSettings: { integrations: { untouched: true } } };
    tx = {
      tenant: {
        update: jest.fn(async ({ data }) => { Object.assign(tenant, data); return tenant; }),
        findUnique: jest.fn(async () => tenant),
      },
      tenantSettings: { upsert: jest.fn(async ({ update }) => { tenant.tenantSettings = update; return update; }) },
      projectStage: { upsert: jest.fn() },
      project: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
    };
    db.tenant.findUnique.mockResolvedValue(tenant);
    db.tenant.update.mockImplementation(async ({ data }: any) => { Object.assign(tenant, data); return tenant; });
    db.$transaction.mockImplementation((callback: any) => callback(tx));
    db.role.findMany.mockResolvedValue([{ id: 'staff-id', name: 'Staff' }, { id: 'manager-id', name: 'Manager' }, { id: 'admin-id', name: 'Admin' }]);
    invite.mockResolvedValue({ inviteEmailSent: true });
  });

  it('TK-0094/0096 preserves zero deposits, due days, and subsequent task day zero through save/read', async () => {
    const result = await service.completeOnboarding(tenant.id, input());
    expect(result.onboarding.invoiceSettings).toMatchObject({ paymentTermsDays: 0, defaultDepositPercent: 0, gstRate: 5, pstRate: 7, enablePst: false });
    expect(result.onboarding.jobTemplates?.[0].tasks.map((task) => task.offsetDays)).toEqual([0, 0]);
    expect(tx.tenantSettings.upsert.mock.calls[0][0].update.integrations).toMatchObject({ untouched: true, invoiceSettings: { defaultDepositPercent: 0 } });
  });

  it('TK-0094 does not supply unconfigured tax rates', () => {
    const body = input();
    const parsed = tenantOnboardingSchema.parse({ body: { ...body, invoiceSettings: {} } });
    expect(parsed.body.invoiceSettings).toMatchObject({ gstRate: 0, pstRate: 0, hstRate: 0 });
  });

  it.each([
    { taxCountry: 'CA', taxRegion: 'BC', gstRate: 5, pstRate: 7, hstRate: 0, enablePst: true },
    { taxCountry: 'CA', taxRegion: 'QC', gstRate: 5, pstRate: 9.975, hstRate: 0, enablePst: true },
    { taxCountry: 'CA', taxRegion: 'NS', gstRate: 0, pstRate: 0, hstRate: 14, enablePst: false },
    { taxCountry: 'US', taxRegion: 'Oregon', gstRate: 0, pstRate: 0, hstRate: 0, enablePst: false },
  ])('TK-0094 persists $taxCountry/$taxRegion components through onboarding and company invoice defaults', async (tax) => {
    const body = input();
    body.invoiceSettings = { ...body.invoiceSettings!, ...tax };
    await service.completeOnboarding(tenant.id, tenantOnboardingSchema.parse({ body }).body);
    expect((await service.getOnboarding(tenant.id)).onboarding.invoiceSettings).toMatchObject(tax);
    expect(toCompanyProfileDto(tenant.tenantSettings).invoiceSettings).toMatchObject(tax);
    expect(tenant.settings.onboarding.invoiceSettings).toMatchObject(tax);
  });

  it.each([
    { hstRate: -1 }, { hstRate: 101 }, { hstRate: 13, gstRate: 5 },
    { hstRate: 13, gstRate: 0, pstRate: 7, enablePst: true },
    { taxCountry: 'CA', taxRegion: 'invalid' }, { taxCountry: 'Canada' },
  ])('TK-0094 rejects invalid or overlapping tax components %j', (tax) => {
    const body = input();
    expect(tenantOnboardingSchema.safeParse({ body: { ...body, invoiceSettings: { ...body.invoiceSettings, ...tax } } }).success).toBe(false);
  });

  it('TK-0093 rejects unknown timezones and accepts UTC', () => {
    const body = input();
    expect(tenantOnboardingSchema.safeParse({ body: { ...body, settings: { ...body.settings, timezone: 'invalid/zone' } } }).success).toBe(false);
    expect(tenantOnboardingSchema.safeParse({ body: { ...body, settings: { ...body.settings, timezone: 'UTC' } } }).success).toBe(true);
  });

  it('TK-0095 invokes account setup delivery with the exact requested employee role', async () => {
    const result = await service.completeOnboarding(tenant.id, input());
    expect(invite).toHaveBeenCalledWith(expect.objectContaining({ email: 'employee@example.test', roleId: 'staff-id' }), tenant.id, { accountSetup: true });
    expect(result.invitationResults).toEqual([{ email: 'employee@example.test', role: 'employee', sent: true }]);
    expect((await service.getOnboarding(tenant.id)).invitationResults).toEqual(result.invitationResults);
  });

  it('TK-0095 reports mail delivery and plan-limit failures without reporting invitations sent', async () => {
    invite.mockResolvedValueOnce({ inviteEmailSent: false });
    const result = await service.completeOnboarding(tenant.id, input());
    expect(result.invitationResults?.[0]).toMatchObject({ sent: false, message: expect.stringContaining('could not be sent') });
    invite.mockRejectedValueOnce(new Error('Plan user limit reached'));
    expect((await service.completeOnboarding(tenant.id, input())).invitationResults?.[0]).toMatchObject({ sent: false, message: 'Plan user limit reached' });
  });

  it('TK-0095 never promotes an employee to manager when Staff is missing', async () => {
    db.role.findMany.mockResolvedValue([{ id: 'manager-id', name: 'Manager' }]);
    const result = await service.completeOnboarding(tenant.id, input());
    expect(invite).not.toHaveBeenCalled();
    expect(result.invitationResults?.[0]).toMatchObject({ sent: false, message: expect.stringContaining('role is unavailable') });
  });

  it.each([['BASIC', 'STARTER', 149], ['STANDARD', 'PROFESSIONAL', 249], ['PREMIUM', 'ENTERPRISE', 399]] as const)('TK-0099 retains selected %s tier and monthly price through onboarding into billing', async (signupPlan, billingPlan, monthlyRate) => {
    tenant.settings.plan = String(signupPlan).toLowerCase();
    tenant.subscription.planType = signupPlan;
    await service.completeOnboarding(tenant.id, input());
    expect((await service.getOnboarding(tenant.id)).tenant.plan).toBe(String(signupPlan).toLowerCase());
    expect(normalizePlanKey(signupPlan)).toBe(billingPlan);
    const result = toBillingResponseDto({ subscription: { ...tenant.subscription, status: 'TRIAL', billingCycle: 'MONTHLY' } as any, tenant: { ...tenant, fileStorageQuota: 0, fileStorageUsed: 0 } as any, usersCount: 1, contactsCount: 0, apiCallsCount: 0 });
    expect(result).toMatchObject({ key: billingPlan, status: 'TRIAL', billingCycle: 'MONTHLY', monthlyRate, currentRate: monthlyRate, hasPlanMismatch: false, onboardingPlan: { key: billingPlan, monthlyRate } });
  });

  it('TK-0099 keeps the reported premium onboarding / active Starter subscription mismatch without rewriting billing', async () => {
    tenant.settings.plan = 'premium';
    tenant.subscription = Object.freeze({ planType: 'STARTER', billingCycle: 'MONTHLY', status: 'ACTIVE', monthlyRate: 99, totalPaid: 0, startDate: new Date('2026-03-24'), nextBillingDate: new Date('2026-05-18') });
    const before = { ...tenant.subscription };
    await service.completeOnboarding(tenant.id, input());
    expect((await service.getOnboarding(tenant.id)).tenant.plan).toBe('premium');
    const result = toBillingResponseDto({ subscription: tenant.subscription, tenant, usersCount: 1, contactsCount: 0, apiCallsCount: 0 });
    expect(result).toMatchObject({
      key: 'STARTER', name: 'Starter', status: 'ACTIVE', currentRate: 149,
      recordedMonthlyRate: 99, rateSource: 'catalog', hasSubscription: true,
      hasPlanMismatch: true, onboardingPlan: { key: 'ENTERPRISE', monthlyRate: 399 },
      subscribedSince: before.startDate, recordedNextBillingDate: before.nextBillingDate, nextBillingDate: null, renewalScheduleStatus: 'stale', totalPaid: 0,
    });
    expect(tenant.subscription).toEqual(before);
    expect(tx.tenant.update.mock.calls.every(([args]: any[]) => !('subscription' in args.data))).toBe(true);
  });

  it('TK-0099 does not fabricate an active Starter subscription when only an onboarding choice exists', () => {
    const result = toBillingResponseDto({ subscription: null, tenant: { settings: { plan: 'premium' }, fileStorageQuota: 0, fileStorageUsed: 0 } as any, usersCount: 0, contactsCount: 0, apiCallsCount: 0 });
    expect(result).toMatchObject({ key: 'ENTERPRISE', status: 'NOT_SUBSCRIBED', currentRate: 0, recordedMonthlyRate: null, hasSubscription: false, hasPlanMismatch: false, onboardingPlan: { key: 'ENTERPRISE', monthlyRate: 399 } });
  });

  it('TK-0099 leaves legacy/unknown workspace selections unasserted', () => {
    const result = toBillingResponseDto({ subscription: { planType: 'PROFESSIONAL', monthlyRate: 0, status: 'CANCELLED' } as any, tenant: { settings: { plan: 'legacy' }, fileStorageQuota: 0, fileStorageUsed: 0 } as any, usersCount: 0, contactsCount: 0, apiCallsCount: 0 });
    expect(result).toMatchObject({ key: 'PROFESSIONAL', status: 'CANCELLED', hasPlanMismatch: false, onboardingPlan: null, recordedMonthlyRate: 0 });
  });
});
