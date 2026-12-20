jest.mock('../../src/config/database', () => ({
  prisma: {
    permission: { findMany: jest.fn() },
    employee: { findFirst: jest.fn() },
  },
}));
jest.mock('../../src/common/utils/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), debug: jest.fn(), error: jest.fn() } }));

import { prisma } from '../../src/config/database';
import { resolvePermissionCodes } from '../../src/modules/roles/roles.routes';
import { assertCanChangeEmployeeRole, assertCanGrantPermissions } from '../../src/common/utils/role-guard';
import { buildLeadWebhookUrl } from '../../src/modules/lead-sources/webhook-url';
import { rejectNonEditableTenantFields } from '../../src/modules/tenants/tenants.controller';
import { uploadEmployeeAvatar } from '../../src/modules/employees/employees-upload.middleware';

const db = prisma as any;
beforeEach(() => jest.clearAllMocks());

const runMiddleware = (mw: any, req: any) => new Promise<any>((resolve) => mw(req, {}, (err?: unknown) => resolve(err)));

describe('roles accept permission codes', () => {
  it('resolves codes to ids so the same guards apply', async () => {
    db.permission.findMany.mockResolvedValue([{ id: 'p1', code: 'leads.view' }]);
    const req: any = { method: 'POST', body: { name: 'R', permissions: ['leads.view'] } };
    expect(await runMiddleware(resolvePermissionCodes, req)).toBeUndefined();
    expect(req.body).toEqual({ name: 'R', permissionIds: ['p1'] });
  });

  it('refuses unknown codes and mixing both fields with 400', async () => {
    db.permission.findMany.mockResolvedValue([]);
    expect(await runMiddleware(resolvePermissionCodes, { method: 'POST', body: { permissions: ['nope'] } })).toMatchObject({ statusCode: 400 });
    expect(await runMiddleware(resolvePermissionCodes, { method: 'PUT', body: { permissions: ['a'], permissionIds: [] } })).toMatchObject({ statusCode: 400 });
  });

  it('the role guard still refuses codes the caller does not hold', async () => {
    db.permission.findMany.mockResolvedValue([{ code: 'billing.update' }]);
    await expect(assertCanGrantPermissions({ permissions: ['leads.view'], user: {} } as any, ['p9'])).rejects.toMatchObject({ statusCode: 403 });
  });
});

describe('role change message', () => {
  it('names the permissions that block the change', async () => {
    db.employee.findFirst.mockResolvedValue({
      id: 'emp-2', roleId: 'r-emp',
      role: { name: 'Employee', isSystemRole: true, permissions: [{ permission: { code: 'notifications.manage' } }] },
    });
    await expect(assertCanChangeEmployeeRole(
      { permissions: ['employees.update'], user: { employeeId: 'emp-1', role: 'Manager' } } as any,
      't', { employeeId: 'emp-2' } as any, 'r-new',
    )).rejects.toThrow(/within your own.*notifications\.manage/);
  });
});

describe('webhook URL', () => {
  const saved = { ...process.env };
  afterEach(() => { process.env = { ...saved }; });

  it('uses the configured public API URL', () => {
    process.env.PUBLIC_API_URL = 'https://staging-api.example.test/';
    expect(buildLeadWebhookUrl('s1')).toBe('https://staging-api.example.test/api/v1/webhooks/leads/s1');
  });

  it('outside production without a setting, uses the request host, never production', () => {
    delete process.env.PUBLIC_API_URL;
    delete process.env.API_BASE_URL;
    expect(buildLeadWebhookUrl('s1', 'http://localhost:3000')).toBe('http://localhost:3000/api/v1/webhooks/leads/s1');
    expect(buildLeadWebhookUrl('s1')).not.toContain('zodo.ca');
  });
});

describe('tenant update', () => {
  it('refuses plan fields with 403 instead of ignoring them', async () => {
    expect(await runMiddleware(rejectNonEditableTenantFields, { body: { subscriptionTier: 'ENTERPRISE' } })).toMatchObject({ statusCode: 403 });
    expect(await runMiddleware(rejectNonEditableTenantFields, { body: { name: 'Acme' } })).toBeUndefined();
  });
});

describe('employee avatar upload', () => {
  it('an SVG is a 400 with a clear message, not a 500', async () => {
    const boundary = 'x';
    const body = Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="avatar"; filename="a.svg"\r\nContent-Type: image/svg+xml\r\n\r\n<svg/>\r\n--${boundary}--\r\n`);
    const { Readable } = require('stream');
    const req: any = Readable.from([body]);
    req.headers = { 'content-type': `multipart/form-data; boundary=${boundary}`, 'content-length': String(body.length) };
    const err = await new Promise<any>((resolve) => uploadEmployeeAvatar(req, {} as any, resolve));
    expect(err).toMatchObject({ statusCode: 400 });
    expect(err.message).toMatch(/SVG is not accepted/);
  });
});
