jest.mock('../../src/config/database', () => ({ prisma: {
    role: { findFirst: jest.fn() },
    permission: { findMany: jest.fn() },
    rolePermission: { findMany: jest.fn(), deleteMany: jest.fn(), createMany: jest.fn() },
    $transaction: jest.fn(),
} }));
jest.mock('../../src/common/middleware/auth.middleware', () => ({ authenticate: jest.fn(), loadEmployee: jest.fn() }));
jest.mock('../../src/common/utils/logger', () => ({ logger: { warn: jest.fn() } }));

import { prisma } from '../../src/config/database';
import { PermissionsService } from '../../src/modules/permissions/permissions.service';
import { PermissionsRepository } from '../../src/modules/permissions/permissions.repository';
import permissionsRouter from '../../src/modules/permissions/permissions.routes';
import { PERMISSIONS } from '../../src/common/constants/permissions';

const ownRole = '11111111-1111-4111-8111-111111111111';
const foreignRole = '22222222-2222-4222-8222-222222222222';
const missingRole = '33333333-3333-4333-8333-333333333333';
const permissionId = '44444444-4444-4444-8444-444444444444';
const permission = { id: permissionId, code: 'roles.view', name: 'View roles', module: 'roles', action: 'view', description: null };
const service = new PermissionsService();
const repository = new PermissionsRepository();
const tx = {
    role: { findFirst: jest.fn() },
    rolePermission: { findMany: jest.fn(), deleteMany: jest.fn(), createMany: jest.fn() },
};
const findRole = ({ where }: any) => Promise.resolve(
    (where.id === ownRole && where.tenantId === 'tenant-a') || (where.id === foreignRole && where.tenantId === 'tenant-b')
        ? { id: where.id } : null,
);

beforeEach(() => {
    (prisma.role.findFirst as jest.Mock).mockImplementation(findRole);
    (prisma.permission.findMany as jest.Mock).mockResolvedValue([permission]);
    (prisma.rolePermission.findMany as jest.Mock).mockResolvedValue([{ permission }]);
    tx.role.findFirst.mockImplementation(findRole);
    tx.rolePermission.findMany.mockResolvedValue([{ permission }]);
    tx.rolePermission.deleteMany.mockResolvedValue({ count: 1 });
    tx.rolePermission.createMany.mockResolvedValue({ count: 1 });
    (prisma.$transaction as jest.Mock).mockImplementation(callback => callback(tx));
});

function expectNoPermissionWrites() {
    expect(prisma.rolePermission.deleteMany).not.toHaveBeenCalled();
    expect(prisma.rolePermission.createMany).not.toHaveBeenCalled();
    expect(tx.rolePermission.deleteMany).not.toHaveBeenCalled();
    expect(tx.rolePermission.createMany).not.toHaveBeenCalled();
}

describe('role permission tenant isolation', () => {
    it.each([foreignRole, missingRole])('denies reading inaccessible role %s before reading its permissions', async roleId => {
        await expect(service.getRolePermissions(roleId, 'tenant-a')).rejects.toMatchObject({ statusCode: 404, message: 'Role not found' });
        expect(prisma.role.findFirst).toHaveBeenCalledWith({ where: { id: roleId, tenantId: 'tenant-a' }, select: { id: true } });
        expect(prisma.rolePermission.findMany).not.toHaveBeenCalled();
        expectNoPermissionWrites();
    });

    it.each([{ ids: [] }, { ids: [permissionId] }])('denies foreign-role assignment %j before validation or destructive writes', async ({ ids }) => {
        await expect(service.assignPermissionsToRole(foreignRole, 'tenant-a', ids)).rejects.toMatchObject({ statusCode: 404, message: 'Role not found' });
        expect(prisma.permission.findMany).not.toHaveBeenCalled();
        expect(prisma.$transaction).not.toHaveBeenCalled();
        expectNoPermissionWrites();
    });

    it('also denies missing-role assignment before writes', async () => {
        await expect(service.assignPermissionsToRole(missingRole, 'tenant-a', [])).rejects.toMatchObject({ statusCode: 404 });
        expectNoPermissionWrites();
    });

    it.each(['', undefined, null])('fails closed for absent tenant %s rather than dropping the Prisma filter', async tenantId => {
        await expect(service.getRolePermissions(ownRole, tenantId as any)).rejects.toMatchObject({ statusCode: 404 });
        await expect(service.assignPermissionsToRole(ownRole, tenantId as any, [])).rejects.toMatchObject({ statusCode: 404 });
        expect(prisma.role.findFirst).not.toHaveBeenCalled();
        expect(prisma.rolePermission.findMany).not.toHaveBeenCalled();
        expectNoPermissionWrites();
    });

    it('reads own-role permissions with both role and tenant filters', async () => {
        await expect(service.getRolePermissions(ownRole, 'tenant-a')).resolves.toEqual([permission]);
        expect(prisma.rolePermission.findMany).toHaveBeenCalledWith({ where: { roleId: ownRole, role: { tenantId: 'tenant-a' } }, include: { permission: true } });
    });

    it('repository assignment enforces tenant ownership even when called directly', async () => {
        await expect(repository.syncRolePermissions(foreignRole, 'tenant-a', [permissionId])).rejects.toMatchObject({ statusCode: 404 });
        expect(tx.role.findFirst).toHaveBeenCalledWith({ where: { id: foreignRole, tenantId: 'tenant-a' }, select: { id: true } });
        expect(tx.rolePermission.findMany).not.toHaveBeenCalled();
        expectNoPermissionWrites();
    });

    it('rechecks ownership inside the assignment transaction before deleting existing grants', async () => {
        tx.role.findFirst.mockResolvedValue(null);
        await expect(service.assignPermissionsToRole(ownRole, 'tenant-a', [permissionId])).rejects.toMatchObject({ statusCode: 404 });
        expect(prisma.role.findFirst).toHaveBeenCalledTimes(1);
        expect(tx.role.findFirst).toHaveBeenCalledTimes(1);
        expectNoPermissionWrites();
    });

    it('validates permissions before deleting existing own-tenant grants', async () => {
        (prisma.permission.findMany as jest.Mock).mockResolvedValue([]);
        await expect(service.assignPermissionsToRole(ownRole, 'tenant-a', [permissionId])).rejects.toMatchObject({ statusCode: 404 });
        expect(prisma.$transaction).not.toHaveBeenCalled();
        expectNoPermissionWrites();
    });

    it('replaces only own-tenant grants in a single transaction after ownership checks', async () => {
        await expect(service.assignPermissionsToRole(ownRole, 'tenant-a', [permissionId])).resolves.toEqual([permission]);
        expect(prisma.$transaction).toHaveBeenCalledTimes(1);
        const where = { roleId: ownRole, role: { tenantId: 'tenant-a' } };
        expect(tx.rolePermission.deleteMany).toHaveBeenCalledWith({ where });
        expect(tx.rolePermission.createMany).toHaveBeenCalledWith({ data: [{ roleId: ownRole, permissionId }] });
        expect(tx.rolePermission.findMany).toHaveBeenCalledWith({ where, include: { permission: true } });
        expect(tx.role.findFirst.mock.invocationCallOrder[0]).toBeLessThan(tx.rolePermission.deleteMany.mock.invocationCallOrder[0]);
        expect(tx.rolePermission.deleteMany.mock.invocationCallOrder[0]).toBeLessThan(tx.rolePermission.createMany.mock.invocationCallOrder[0]);
        expect(prisma.rolePermission.deleteMany).not.toHaveBeenCalled();
        expect(prisma.rolePermission.createMany).not.toHaveBeenCalled();
    });

    it('permits explicit clearing only for an owned role', async () => {
        tx.rolePermission.findMany.mockResolvedValue([]);
        await expect(service.assignPermissionsToRole(ownRole, 'tenant-a', [])).resolves.toEqual([]);
        expect(tx.rolePermission.deleteMany).toHaveBeenCalledTimes(1);
        expect(tx.rolePermission.createMany).not.toHaveBeenCalled();
    });

    it('propagates create failures through the transaction, without nontransactional writes', async () => {
        tx.rolePermission.createMany.mockRejectedValue(new Error('mock write failed'));
        await expect(service.assignPermissionsToRole(ownRole, 'tenant-a', [permissionId])).rejects.toThrow('mock write failed');
        expect(tx.rolePermission.findMany).not.toHaveBeenCalled();
        expect(prisma.rolePermission.deleteMany).not.toHaveBeenCalled();
        expect(prisma.rolePermission.createMany).not.toHaveBeenCalled();
    });
});

async function callRoute(method: 'get' | 'post', roleId: string, permissions: string[]) {
    const path = method === 'get' ? '/roles/:roleId' : '/roles/:roleId/assign';
    const route = permissionsRouter.stack.find((layer: any) => layer.route?.path === path && layer.route.methods[method])?.route;
    if (!route) throw new Error('Missing role permissions route');
    const req: any = {
        params: { roleId }, context: { tenantId: 'tenant-a' }, permissions,
        query: { tenantId: 'tenant-b' }, body: { tenantId: 'tenant-b', permissionIds: [permissionId] },
    };
    const res: any = { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() };
    let error: any;
    for (const layer of route.stack) {
        await layer.handle(req, res, (value: any) => { error = value; });
        if (error) break;
    }
    return { res, error };
}

describe('role permission routes', () => {
    it.each(['get', 'post'] as const)('%s ignores caller tenant and rejects foreign role despite the required permission', async method => {
        const required = method === 'get' ? PERMISSIONS.ROLES_VIEW : PERMISSIONS.ROLES_ASSIGN_PERMISSIONS;
        const { res, error } = await callRoute(method, foreignRole, [required]);
        expect(error).toMatchObject({ statusCode: 404, message: 'Role not found' });
        expect(res.json).not.toHaveBeenCalled();
        expect(prisma.role.findFirst).toHaveBeenCalledWith({ where: { id: foreignRole, tenantId: 'tenant-a' }, select: { id: true } });
        expectNoPermissionWrites();
    });

    it.each(['get', 'post'] as const)('%s denies missing endpoint permission before ownership queries', async method => {
        const { error } = await callRoute(method, ownRole, []);
        expect(error).toMatchObject({ statusCode: 403 });
        expect(prisma.role.findFirst).not.toHaveBeenCalled();
        expectNoPermissionWrites();
    });

    it('roles.view alone cannot assign even an owned role', async () => {
        const { error } = await callRoute('post', ownRole, [PERMISSIONS.ROLES_VIEW]);
        expect(error).toMatchObject({ statusCode: 403 });
        expectNoPermissionWrites();
    });

    it.each(['get', 'post'] as const)('%s keeps authorized same-tenant behavior', async method => {
        const required = method === 'get' ? PERMISSIONS.ROLES_VIEW : PERMISSIONS.ROLES_ASSIGN_PERMISSIONS;
        const { res, error } = await callRoute(method, ownRole, [required]);
        expect(error).toBeUndefined();
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json.mock.calls[0][0].data).toEqual([permission]);
    });
});
