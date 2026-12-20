jest.mock('../../src/config/database', () => ({
  prisma: {
    permission: { findMany: jest.fn() },
    employee: { findFirst: jest.fn(), count: jest.fn() },
  },
}));
jest.mock('../../src/common/utils/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), debug: jest.fn(), error: jest.fn() } }));
jest.mock('../../src/modules/employees/employees.service', () => ({
  employeesService: { update: jest.fn().mockResolvedValue({ id: 'emp' }), delete: jest.fn().mockResolvedValue(undefined) },
}));
jest.mock('../../src/modules/users/users.service', () => ({
  usersService: {
    update: jest.fn().mockResolvedValue({ id: 'u', email: 'a@example.com' }),
    updateStatus: jest.fn().mockResolvedValue({ id: 'u', email: 'a@example.com' }),
    suspend: jest.fn().mockResolvedValue({ id: 'u' }),
  },
}));
jest.mock('../../src/modules/audit/audit.service', () => ({ auditService: { logWithContext: jest.fn() } }));

import { prisma } from '../../src/config/database';
import { employeesController } from '../../src/modules/employees/employees.controller';
import { employeesService } from '../../src/modules/employees/employees.service';
import { usersController } from '../../src/modules/users/users.controller';
import { usersService } from '../../src/modules/users/users.service';
import { ROLE_DEFINITIONS } from '../../src/common/constants/roles';
import { assertCanChangeEmployeeRole } from '../../src/common/utils/role-guard';
import { readFileSync } from 'fs';
import { join } from 'path';

const db = prisma as any;
beforeEach(() => jest.clearAllMocks());

const rolePerms = (name: string) => ROLE_DEFINITIONS.find((r) => r.name === name)!.permissions;
const ALL = rolePerms('Owner');
const ADMIN = rolePerms('Admin');
const MANAGER = rolePerms('Manager');

const roleRow = (name: string, codes: string[]) => ({ name, isSystemRole: true, permissions: codes.map((code) => ({ permission: { code } })) });
const ownerEmployee = { id: 'emp-owner', userId: 'user-owner', role: roleRow('Owner', ALL) };
const adminEmployee = { id: 'emp-admin', userId: 'user-admin', role: roleRow('Admin', ADMIN) };

const actor = (role: string, permissions: string[], id: string) => ({
  user: { userId: `user-${id}`, employeeId: `emp-${id}`, role },
  permissions,
  context: { tenantId: 't1' },
});

async function call(handler: (req: any, res: any, next: any) => Promise<void>, req: any) {
  const res: any = { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis(), send: jest.fn().mockReturnThis() };
  const next = jest.fn();
  await handler(req, res, next);
  const err = next.mock.calls[0]?.[0];
  return err ? err.statusCode : res.status.mock.calls[0]?.[0] ?? 200;
}

describe('Owner account takeover is blocked', () => {
  it('Manager or Admin cannot change the Owner login email via PUT /employees/:id', async () => {
    db.employee.findFirst.mockResolvedValue(ownerEmployee);
    for (const [role, perms, id] of [['Manager', MANAGER, 'mgr'], ['Admin', ADMIN, 'admin']] as const) {
      const req = { ...actor(role, perms as string[], id), params: { id: 'emp-owner' }, body: { email: 'x@example.com' } };
      expect(await call(employeesController.update.bind(employeesController), req)).toBe(403);
    }
    expect(employeesService.update).not.toHaveBeenCalled();
  });

  it('Manager cannot edit the Owner profile via PUT /users/:id, nor suspend them', async () => {
    db.employee.findFirst.mockResolvedValue(ownerEmployee);
    const base = { ...actor('Manager', MANAGER, 'mgr'), params: { id: 'user-owner' } };
    expect(await call(usersController.update.bind(usersController), { ...base, body: { firstName: 'Hacked' } })).toBe(403);
    expect(await call(usersController.updateStatus.bind(usersController), { ...base, body: { status: 'SUSPENDED', reason: 'xyz' } })).toBe(403);
    expect(await call(usersController.suspend.bind(usersController), { ...base, body: { reason: 'xyz' } })).toBe(403);
    expect(usersService.update).not.toHaveBeenCalled();
  });

  it('Manager cannot change an Admin email (Admin holds more permissions)', async () => {
    db.employee.findFirst.mockResolvedValue(adminEmployee);
    const req = { ...actor('Manager', MANAGER, 'mgr'), params: { id: 'emp-admin' }, body: { email: 'x@example.com' } };
    expect(await call(employeesController.update.bind(employeesController), req)).toBe(403);
  });

  it('Owner can edit an Admin', async () => {
    db.employee.findFirst.mockResolvedValue(adminEmployee);
    const req = { ...actor('Owner', ALL, 'owner'), params: { id: 'emp-admin' }, body: { email: 'new@example.com' } };
    expect(await call(employeesController.update.bind(employeesController), req)).toBe(200);
    expect(employeesService.update).toHaveBeenCalled();
  });

  it('people can edit their own details', async () => {
    db.employee.findFirst.mockResolvedValue(adminEmployee);
    const req = { ...actor('Admin', ADMIN, 'admin'), params: { id: 'emp-admin' }, body: { email: 'me@example.com' } };
    expect(await call(employeesController.update.bind(employeesController), req)).toBe(200);
    const ureq = { ...actor('Admin', ADMIN, 'admin'), params: { id: 'user-admin' }, body: { firstName: 'Me' } };
    expect(await call(usersController.update.bind(usersController), ureq)).toBe(200);
  });

  it('non-identity HR fields stay editable by a Manager', async () => {
    db.employee.findFirst.mockResolvedValue(ownerEmployee);
    const req = { ...actor('Manager', MANAGER, 'mgr'), params: { id: 'emp-owner' }, body: { position: 'CEO' } };
    expect(await call(employeesController.update.bind(employeesController), req)).toBe(200);
  });
});

describe('Admin can manage Viewers', () => {
  const VIEWER = rolePerms('Viewer');

  it('the built-in Viewer holds no Owner-only company permissions and fits inside Admin', () => {
    expect(VIEWER.some((code) => code.startsWith('tenants.') || code.startsWith('billing.'))).toBe(false);
    expect(VIEWER.filter((code) => !ADMIN.includes(code))).toEqual([]);
    expect(VIEWER.length).toBeGreaterThan(0);
  });

  it('Admin can move a Viewer to Employee', async () => {
    db.employee.findFirst.mockResolvedValue({ id: 'emp-v', roleId: 'r-viewer', role: roleRow('Viewer', VIEWER) });
    db.role = { findFirst: jest.fn().mockResolvedValue({ id: 'r-emp', name: 'Employee', isSystemRole: true, permissions: rolePerms('Employee').map((code) => ({ permission: { code } })) }) };
    await expect(assertCanChangeEmployeeRole(actor('Admin', ADMIN, 'admin') as any, 't1', { employeeId: 'emp-v' }, 'r-emp')).resolves.toBeUndefined();
  });

  it('existing Viewer roles lose tenants.* once, through a data migration', () => {
    const sql = readFileSync(join(__dirname, '../../prisma/migrations/20261220200000_viewer_without_tenant_permissions/migration.sql'), 'utf8');
    expect(sql).toMatch(/DELETE FROM "RolePermission"/);
    expect(sql).toMatch(/r\."name" = 'Viewer'/);
    expect(sql).toMatch(/'tenants\.%'/);
  });
});
