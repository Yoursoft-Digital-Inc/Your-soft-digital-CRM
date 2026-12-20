jest.mock('../../src/config/database', () => ({ prisma: {
  role: { findFirst: jest.fn(), update: jest.fn(), delete: jest.fn() },
  rolePermission: { deleteMany: jest.fn() },
  permission: { findMany: jest.fn().mockResolvedValue([]) },
} }));
jest.mock('../../src/modules/roles/roles.service', () => ({ rolesService: {
  create: jest.fn(), getMany: jest.fn(), getById: jest.fn(), update: jest.fn(), delete: jest.fn(),
} }));
jest.mock('../../src/common/middleware/auth.middleware', () => ({ authenticate: jest.fn(), loadEmployee: jest.fn() }));
jest.mock('../../src/common/utils/logger', () => ({ logger: { warn: jest.fn() } }));

import { prisma } from '../../src/config/database';
import { PERMISSIONS } from '../../src/common/constants/permissions';
import { rolesService } from '../../src/modules/roles/roles.service';
import { RolesRepository } from '../../src/modules/roles/roles.repository';
import rolesRouter from '../../src/modules/roles/roles.routes';

const roleId = '11111111-1111-4111-8111-111111111111';
const permissionId = '22222222-2222-4222-8222-222222222222';

async function mutateRole(method: 'post' | 'put', body: Record<string, unknown>, permissions: string[]) {
  const path = method === 'post' ? '/' : '/:id';
  const route = rolesRouter.stack.find((layer: any) => layer.route?.path === path && layer.route.methods[method])?.route;
  if (!route) throw new Error('Missing role mutation route');
  const req: any = { method: method.toUpperCase(), params: { id: roleId }, context: { tenantId: 'tenant-a' }, body, permissions };
  const res: any = { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() };
  let error: any;
  for (const layer of route.stack) {
    await layer.handle(req, res, (value: any) => { error = value; });
    if (error) break;
  }
  return { res, error };
}

describe('role permission assignment through role CRUD', () => {
  it.each([
    { method: 'post' as const, permission: PERMISSIONS.ROLES_CREATE, permissionIds: [permissionId] },
    { method: 'put' as const, permission: PERMISSIONS.ROLES_UPDATE, permissionIds: [permissionId] },
    { method: 'put' as const, permission: PERMISSIONS.ROLES_UPDATE, permissionIds: [] },
  ])('requires assignment permission for $method with $permissionIds', async ({ method, permission, permissionIds }) => {
    const { error, res } = await mutateRole(method, { name: 'Staff', permissionIds }, [permission]);
    expect(error).toMatchObject({ statusCode: 403 });
    expect(res.json).not.toHaveBeenCalled();
    expect(rolesService.create).not.toHaveBeenCalled();
    expect(rolesService.update).not.toHaveBeenCalled();
  });

  it.each([
    { method: 'post' as const, permission: PERMISSIONS.ROLES_CREATE },
    { method: 'put' as const, permission: PERMISSIONS.ROLES_UPDATE },
  ])('allows authorized grants for $method', async ({ method, permission }) => {
    const { error } = await mutateRole(method, { name: 'Staff', permissionIds: [permissionId] }, [permission, PERMISSIONS.ROLES_ASSIGN_PERMISSIONS]);
    expect(error).toBeUndefined();
    expect(method === 'post' ? rolesService.create : rolesService.update).toHaveBeenCalled();
  });

  it.each([
    { method: 'post' as const, permission: PERMISSIONS.ROLES_CREATE, body: { name: 'Staff' } },
    { method: 'post' as const, permission: PERMISSIONS.ROLES_CREATE, body: { name: 'Staff', permissionIds: [] } },
    { method: 'put' as const, permission: PERMISSIONS.ROLES_UPDATE, body: { name: 'Staff' } },
  ])('keeps metadata-only $method available without assignment permission', async ({ method, permission, body }) => {
    expect((await mutateRole(method, body, [permission])).error).toBeUndefined();
  });
});

describe('atomic role grant changes', () => {
  const repository = new RolesRepository();
  beforeEach(() => {
    (prisma.role.findFirst as jest.Mock).mockResolvedValue({ id: roleId, tenantId: 'tenant-a' });
    (prisma.role.update as jest.Mock).mockReset();
    (prisma.role.delete as jest.Mock).mockReset();
  });

  it('replaces permissions inside the role update instead of deleting grants before it', async () => {
    await repository.update(roleId, 'tenant-a', { name: 'Updated Staff', permissionIds: [permissionId] });
    expect(prisma.rolePermission.deleteMany).not.toHaveBeenCalled();
    expect(prisma.role.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id_tenantId: { id: roleId, tenantId: 'tenant-a' } },
      data: { name: 'Updated Staff', permissions: { deleteMany: {}, create: [{ permissionId }] } },
    }));
  });

  it.each(['duplicate name', 'invalid permission'])('does not independently delete grants before an update fails: %s', async reason => {
    (prisma.role.update as jest.Mock).mockRejectedValue(new Error(reason));
    await expect(repository.update(roleId, 'tenant-a', { permissionIds: [permissionId] })).rejects.toThrow(reason);
    expect(prisma.rolePermission.deleteMany).not.toHaveBeenCalled();
  });

  it('clears grants atomically when explicitly given an empty permission list', async () => {
    await repository.update(roleId, 'tenant-a', { permissionIds: [] });
    expect(prisma.role.update).toHaveBeenCalledWith(expect.objectContaining({ data: { permissions: { deleteMany: {}, create: [] } } }));
    expect(prisma.rolePermission.deleteMany).not.toHaveBeenCalled();
  });

  it('leaves grants untouched if permissionIds is omitted', async () => {
    await repository.update(roleId, 'tenant-a', { description: 'Updated description' });
    expect(prisma.role.update).toHaveBeenCalledWith(expect.objectContaining({ data: { description: 'Updated description' } }));
    expect(prisma.rolePermission.deleteMany).not.toHaveBeenCalled();
  });

  it('does not strip grants when deletion of an assigned role fails', async () => {
    (prisma.role.delete as jest.Mock).mockRejectedValue(new Error('Foreign key constraint'));
    await expect(repository.delete(roleId, 'tenant-a')).rejects.toThrow('Foreign key constraint');
    expect(prisma.rolePermission.deleteMany).not.toHaveBeenCalled();
  });

  it('rejects a foreign role before any permission write', async () => {
    (prisma.role.findFirst as jest.Mock).mockResolvedValue(null);
    await expect(repository.update(roleId, 'tenant-b', { permissionIds: [] })).rejects.toThrow('access denied');
    expect(prisma.role.update).not.toHaveBeenCalled();
    expect(prisma.rolePermission.deleteMany).not.toHaveBeenCalled();
  });

  it('refuses to give a role a permission the caller does not have', async () => {
    (prisma.permission.findMany as jest.Mock).mockResolvedValueOnce([{ code: PERMISSIONS.TENANTS_DELETE }]);
    const { error } = await mutateRole('post', { name: 'Staff', permissionIds: [permissionId] }, [PERMISSIONS.ROLES_CREATE, PERMISSIONS.ROLES_ASSIGN_PERMISSIONS]);
    expect(error).toMatchObject({ statusCode: 403 });
    expect(rolesService.create).not.toHaveBeenCalled();
  });

  it('refuses any change to the built-in Owner role', async () => {
    (prisma.role.findFirst as jest.Mock).mockResolvedValueOnce({ id: roleId, name: 'Owner', isSystemRole: true, permissions: [] });
    const { error } = await mutateRole('put', { description: 'mine now' }, [PERMISSIONS.ROLES_UPDATE]);
    expect(error).toMatchObject({ statusCode: 403 });
    expect(rolesService.update).not.toHaveBeenCalled();
  });
});
