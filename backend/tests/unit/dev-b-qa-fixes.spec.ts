jest.mock('../../src/config/database', () => ({
  prisma: {
    superAdmin: { count: jest.fn(), create: jest.fn() },
    role: { findMany: jest.fn() },
    tenant: { findUniqueOrThrow: jest.fn() },
    subscription: { findUnique: jest.fn() },
    employee: { count: jest.fn() },
    contact: { count: jest.fn() },
    auditLog: { count: jest.fn() },
  },
}));
jest.mock('../../src/modules/leads/leads.service', () => ({
  leadsService: { create: jest.fn() },
  DuplicateLeadError: class DuplicateLeadError extends Error {},
}));
jest.mock('../../src/common/utils/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), debug: jest.fn(), error: jest.fn() } }));

import { prisma } from '../../src/config/database';
import { adminAuthService } from '../../src/modules/super-admin/admin-auth.service';
import { getRequestIp } from '../../src/common/utils/request-ip';
import { validate } from '../../src/common/middleware/validate.middleware';
import { groupIdSchema, removeMembersSchema } from '../../src/modules/groups/groups.validators';
import { leadsManager } from '../../src/modules/leads/leads.manager';
import { leadsService } from '../../src/modules/leads/leads.service';
import { importLeadsSchema } from '../../src/modules/leads/leads.validators';
import {
  createPortalAccessSchema,
  updateEmployeeSchema,
  updateMyEmployeeSchema,
} from '../../src/modules/employees/employees.validators';
import { employeesService } from '../../src/modules/employees/employees.service';
import { resolveTenantPlanValue } from '../../src/common/utils/tenant-plan';
import { SettingsManager } from '../../src/modules/settings/settings.manager';

const db = prisma as any;

function runMiddleware(mw: (req: any, res: any, next: any) => Promise<void> | void, req: any) {
  return new Promise<any>((resolve) => {
    void mw(req, {}, (error?: unknown) => resolve(error));
  });
}

describe('#6 super admin is never seeded with a password from the source code', () => {
  const saved = { email: process.env.SUPER_ADMIN_EMAIL, password: process.env.SUPER_ADMIN_PASSWORD };
  afterEach(() => {
    process.env.SUPER_ADMIN_EMAIL = saved.email;
    process.env.SUPER_ADMIN_PASSWORD = saved.password;
    if (saved.email === undefined) delete process.env.SUPER_ADMIN_EMAIL;
    if (saved.password === undefined) delete process.env.SUPER_ADMIN_PASSWORD;
  });

  it('skips seeding when SUPER_ADMIN_PASSWORD is missing', async () => {
    delete process.env.SUPER_ADMIN_PASSWORD;
    db.superAdmin.count.mockResolvedValueOnce(0);
    await adminAuthService.seedSuperAdmin();
    expect(db.superAdmin.create).not.toHaveBeenCalled();
  });

  it('seeds with the configured password only', async () => {
    process.env.SUPER_ADMIN_PASSWORD = 'Configured-Secret-123!';
    process.env.SUPER_ADMIN_EMAIL = 'ops@example.com';
    db.superAdmin.count.mockResolvedValueOnce(0);
    db.superAdmin.create.mockResolvedValueOnce({});
    await adminAuthService.seedSuperAdmin();
    const bcrypt = require('bcryptjs');
    const { data } = db.superAdmin.create.mock.calls[0][0];
    expect(data.email).toBe('ops@example.com');
    expect(await bcrypt.compare('Configured-Secret-123!', data.passwordHash)).toBe(true);
    expect(await bcrypt.compare('Admin@2026!', data.passwordHash)).toBe(false);
  });
});

describe('#9 client IP cannot be chosen with X-Forwarded-For', () => {
  it('uses req.ip (trust proxy) and ignores the raw header', () => {
    const req: any = { ip: '203.0.113.7', headers: { 'x-forwarded-for': '1.2.3.4' }, socket: {} };
    expect(getRequestIp(req)).toBe('203.0.113.7');
  });
});

describe('#79 removing a client from a group keeps the clientId param', () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const clientId = '22222222-2222-4222-8222-222222222222';

  it('a validator that declares only some params does not drop the others', async () => {
    const req: any = { params: { id, clientId }, body: {}, query: {} };
    expect(await runMiddleware(validate(groupIdSchema), req)).toBeUndefined();
    expect(await runMiddleware(validate(removeMembersSchema), req)).toBeUndefined();
    expect(req.params).toEqual({ id, clientId });
  });

});

describe('#81 lead CSV import validates every row', () => {
  it('rejects bad emails and negative values instead of storing them', async () => {
    (leadsService.create as jest.Mock).mockResolvedValue({ id: 'lead' });
    const rows: any[] = [
      { firstName: 'Good', lastName: 'Row', email: 'good@example.com', potentialValue: 1000 },
      { firstName: 'Bad', lastName: 'Email', email: 'not-an-email' },
      { firstName: 'Neg', lastName: 'Value', potentialValue: -500 },
    ];
    const result = await leadsManager.importLeads({} as any, 'tenant-a', rows, 'emp-1');
    expect(result.imported).toBe(1);
    expect(result.failed).toBe(2);
    expect(result.errors.join(' ')).toMatch(/Row 2: email/);
    expect(result.errors.join(' ')).toMatch(/Row 3: potentialValue/);
    expect(leadsService.create).toHaveBeenCalledTimes(1);
  });

  it('requires a non-empty leads array', () => {
    expect(importLeadsSchema.safeParse({ body: {} }).success).toBe(false);
    expect(importLeadsSchema.safeParse({ body: { leads: [] } }).success).toBe(false);
  });
});

describe('#93 / #105 optional employee fields may be left empty', () => {
  it('My Profile saves with empty address, emergency contact and phone', () => {
    const parsed = updateMyEmployeeSchema.safeParse({
      body: {
        firstName: 'Sam',
        lastName: 'Crew',
        email: 'sam@example.com',
        phone: '',
        address: { street: '', city: '', state: '', zipCode: '', country: '' },
        emergencyContact: { name: '', relationship: '', phone: '' },
      },
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.body.phone).toBeNull();
      expect(parsed.data.body.address?.zipCode).toBeNull();
    }
  });

  it('still rejects an invalid postal code when one is given', () => {
    expect(updateEmployeeSchema.safeParse({ body: { address: { zipCode: '12' } } }).success).toBe(false);
  });
});

describe('#95 / #94 crew portal accounts', () => {
  it('accepts the company\'s own email domain', () => {
    const parsed = createPortalAccessSchema.safeParse({
      body: { email: 'crew@acmeroofing.ca', password: 'Passw0rd!x', firstName: 'Ann', lastName: 'Lee' },
    });
    expect(parsed.success).toBe(true);
  });

  it('falls back to the Employee role when a company has no Staff role', async () => {
    db.role.findMany.mockResolvedValueOnce([
      { id: 'r-owner', name: 'Owner', isDefault: false },
      { id: 'r-emp', name: 'Employee', isDefault: true },
    ]);
    await expect(employeesService.findCrewRole('tenant-a')).resolves.toMatchObject({ id: 'r-emp' });
  });

  it('never falls back to Owner or Admin', async () => {
    db.role.findMany.mockResolvedValueOnce([{ id: 'r-admin', name: 'Admin', isDefault: true }]);
    await expect(employeesService.findCrewRole('tenant-a')).resolves.toBeNull();
  });
});

describe('#96 one plan resolver; user limit reads the workspace plan', () => {
  it('prefers settings.plan, then subscription.planType, then subscriptionTier', () => {
    expect(resolveTenantPlanValue({ settings: { plan: 'Premium' }, subscription: { planType: 'STARTER' }, subscriptionTier: 'free' })).toBe('premium');
    expect(resolveTenantPlanValue({ settings: {}, subscription: { planType: 'PROFESSIONAL' }, subscriptionTier: 'free' })).toBe('professional');
    expect(resolveTenantPlanValue({ settings: null, subscription: null, subscriptionTier: 'standard' })).toBe('standard');
    expect(resolveTenantPlanValue(null)).toBe('');
  });

  it('a premium company is not held to the Starter user limit', async () => {
    const manager = new SettingsManager();
    jest.spyOn(manager, 'getBillingContext').mockResolvedValue({
      tenant: { settings: { plan: 'premium' }, subscriptionTier: 'premium' },
      subscription: { planType: 'STARTER' },
      usersCount: 10,
      contactsCount: 0,
      apiCallsCount: 0,
    } as any);
    await expect(manager.assertUsageWithinPlan('tenant-a', 'users')).resolves.toBeUndefined();
  });
});
