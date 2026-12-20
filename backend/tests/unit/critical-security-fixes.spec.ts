jest.mock('../../src/modules/tenants/tenants.service', () => ({
  tenantsService: { getById: jest.fn(), update: jest.fn(), create: jest.fn(), delete: jest.fn(), getMany: jest.fn() },
}));

import { tenantsController } from '../../src/modules/tenants/tenants.controller';
import { tenantsService } from '../../src/modules/tenants/tenants.service';
import { isPrivateAddress, assertPublicHttpUrl } from '../../src/common/utils/safe-outbound-url';
import { copilotPermissionGuard } from '../../src/modules/copilot/copilot-permission.guard';
import { PERMISSIONS } from '../../src/common/constants/permissions';

function run(handler: (req: any, res: any, next: any) => Promise<void>, req: any) {
  const res: any = { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis(), send: jest.fn().mockReturnThis() };
  let error: any;
  return handler(req, res, (e: any) => { error = e; }).then(() => ({ res, error }));
}

describe('tenant endpoints are limited to the caller\'s own company', () => {
  const own = { user: { tenantId: 'tenant-a' } };

  it('refuses to read another company', async () => {
    const { error } = await run(tenantsController.getById.bind(tenantsController), { ...own, params: { id: 'tenant-b' } });
    expect(error).toMatchObject({ statusCode: 404 });
    expect(tenantsService.getById).not.toHaveBeenCalled();
  });

  it('refuses to edit another company', async () => {
    const { error } = await run(tenantsController.update.bind(tenantsController), { ...own, params: { id: 'tenant-b' }, body: { name: 'x' } });
    expect(error).toMatchObject({ statusCode: 404 });
    expect(tenantsService.update).not.toHaveBeenCalled();
  });

  it('refuses plan, status or settings changes on the own company', async () => {
    const { error } = await run(tenantsController.update.bind(tenantsController), {
      ...own, params: { id: 'tenant-a' }, body: { settings: { plan: 'premium', enabledModules: ['analytics'] } },
    });
    expect(error).toMatchObject({ statusCode: 403 });
    expect(tenantsService.update).not.toHaveBeenCalled();
  });

  it('lets a company rename itself', async () => {
    (tenantsService.update as jest.Mock).mockResolvedValueOnce({ id: 'tenant-a', name: 'New' });
    const { error } = await run(tenantsController.update.bind(tenantsController), { ...own, params: { id: 'tenant-a' }, body: { name: 'New' } });
    expect(error).toBeUndefined();
    expect(tenantsService.update).toHaveBeenCalledWith('tenant-a', { name: 'New' });
  });

  it('lists only the own company', async () => {
    (tenantsService.getById as jest.Mock).mockResolvedValueOnce({ id: 'tenant-a' });
    await run(tenantsController.getMany.bind(tenantsController), { ...own, query: {} });
    expect(tenantsService.getById).toHaveBeenCalledWith('tenant-a');
    expect(tenantsService.getMany).not.toHaveBeenCalled();
  });

  it.each(['create', 'delete'] as const)('never allows %s from a customer account', async (method) => {
    const { error } = await run((tenantsController as any)[method].bind(tenantsController), { ...own, params: { id: 'tenant-a' }, body: {} });
    expect(error).toMatchObject({ statusCode: 403 });
    expect((tenantsService as any)[method]).not.toHaveBeenCalled();
  });
});

describe('customer-typed URLs cannot reach private addresses', () => {
  it.each(['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '::1', 'fd00::1', '::ffff:127.0.0.1', '0.0.0.0', '::ffff:7f00:1', '::ffff:a9fe:a9fe', '0:0:0:0:0:ffff:7f00:1', '::7f00:1', '64:ff9b::a9fe:a9fe', 'fe80::1', 'not-an-ip'])(
    'treats %s as private', (ip) => expect(isPrivateAddress(ip)).toBe(true),
  );
  it.each(['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111', '::ffff:8.8.8.8'])('treats %s as public', (ip) => expect(isPrivateAddress(ip)).toBe(false));

  it.each([
    'http://127.0.0.1/admin',
    'http://169.254.169.254/latest/meta-data',
    'http://localhost:3001/api',
    'file:///etc/passwd',
    'http://user:pass@8.8.8.8/',
    'http://[::ffff:127.0.0.1]/',
    'http://[::ffff:169.254.169.254]/latest',
  ])('rejects %s', async (url) => {
    await expect(assertPublicHttpUrl(url)).rejects.toMatchObject({ statusCode: 400 });
  });

  it('accepts a public IP address', async () => {
    await expect(assertPublicHttpUrl('https://8.8.8.8/leads')).resolves.toBeInstanceOf(URL);
  });
});

describe('AI assistant only shares what the role can see', () => {
  const context: any = {
    tenantName: 'Acme', businessType: 'roofing', businessHealth: 'good',
    revenue: { total: 5000, thisMonth: 1200, lastMonth: 900, outstanding: 300, growth: 33, trend: [{ month: 'Jan', value: 1 }] },
    expenses: { total: 400 },
    pipeline: { totalLeads: 12, conversionRate: 25, stages: [{ status: 'NEW', count: 3 }] },
    tasks: { total: 4, overdue: 1 }, clients: { total: 3 }, projects: { total: 2 }, bookings: { total: 1 },
    growthIndicators: { leads: 5 }, insights: ['Revenue up'],
  };

  it('empties revenue and pipeline for a basic employee', () => {
    const redacted = copilotPermissionGuard.redactContext(context, [PERMISSIONS.DASHBOARD_VIEW, PERMISSIONS.TASKS_VIEW]);
    expect(redacted.revenue.thisMonth).toBe(0);
    expect(redacted.revenue.trend).toEqual([]);
    expect(redacted.pipeline.totalLeads).toBe(0);
    expect(redacted.insights).toEqual([]);
    expect(redacted.tasks.total).toBe(4);
  });

  it('keeps figures for someone allowed to see them', () => {
    const redacted = copilotPermissionGuard.redactContext(context, [PERMISSIONS.INVOICES_VIEW, PERMISSIONS.LEADS_VIEW, PERMISSIONS.ANALYTICS_VIEW]);
    expect(redacted.revenue.thisMonth).toBe(1200);
    expect(redacted.pipeline.totalLeads).toBe(12);
  });

  it('refuses revenue questions without invoice or analytics access', () => {
    expect(copilotPermissionGuard.deniedTopicAnswer('What is our revenue this month?', [PERMISSIONS.DASHBOARD_VIEW])).toMatch(/does not have access/);
    expect(copilotPermissionGuard.deniedTopicAnswer('What is our revenue this month?', [PERMISSIONS.INVOICES_VIEW])).toBeNull();
  });
});
