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
import { toBillingResponseDto } from '../../src/modules/settings/settings.dto';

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
    expect(parsed.body.invoiceSettings).toMatchObject({ gstRate: 0, pstRate: 0 });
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
    const result = toBillingResponseDto({ subscription: { ...tenant.subscription, status: 'TRIAL', billingCycle: 'MONTHLY' } as any, tenant: { fileStorageQuota: 0, fileStorageUsed: 0 } as any, usersCount: 1, contactsCount: 0, apiCallsCount: 0 });
    expect(result).toMatchObject({ key: billingPlan, status: 'TRIAL', billingCycle: 'MONTHLY', monthlyRate, currentRate: monthlyRate });
  });
});
