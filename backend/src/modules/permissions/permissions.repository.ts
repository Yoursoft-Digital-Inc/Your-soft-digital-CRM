import { Prisma } from '@prisma/client';
import { prisma } from '../../config/database';
import { NotFoundError } from '../../common/errors/HttpErrors';
import { ErrorCodes } from '../../common/errors/errorCodes';

async function assertRoleOwnership(roleId: string, tenantId: string, db: Pick<Prisma.TransactionClient, 'role'>) {
    // Do not let an absent tenant become an omitted Prisma filter.
    if (!tenantId || !await db.role.findFirst({ where: { id: roleId, tenantId }, select: { id: true } })) {
        throw new NotFoundError('Role not found', ErrorCodes.RESOURCE_NOT_FOUND);
    }
}

export class PermissionsRepository {
    async findAll() {
        return prisma.permission.findMany({
            orderBy: [{ module: 'asc' }, { action: 'asc' }],
        });
    }

    async findByModule(module: string) {
        return prisma.permission.findMany({
            where: { module },
            orderBy: { action: 'asc' },
        });
    }

    async findByIds(ids: string[]) {
        return prisma.permission.findMany({
            where: { id: { in: ids } },
        });
    }

    async assertRoleOwnership(roleId: string, tenantId: string) {
        await assertRoleOwnership(roleId, tenantId, prisma);
    }

    async findRolePermissions(roleId: string, tenantId: string) {
        await this.assertRoleOwnership(roleId, tenantId);
        const rolePermissions = await prisma.rolePermission.findMany({
            where: { roleId, role: { tenantId } },
            include: { permission: true },
        });
        return rolePermissions.map(rp => rp.permission);
    }

    async syncRolePermissions(roleId: string, tenantId: string, permissionIds: string[]) {
        return prisma.$transaction(async (tx) => {
            await assertRoleOwnership(roleId, tenantId, tx);
            const where = { roleId, role: { tenantId } };
            await tx.rolePermission.deleteMany({ where });
            if (permissionIds.length > 0) {
                await tx.rolePermission.createMany({
                    data: permissionIds.map(permissionId => ({ roleId, permissionId })),
                });
            }
            const rolePermissions = await tx.rolePermission.findMany({
                where, include: { permission: true },
            });
            return rolePermissions.map(rp => rp.permission);
        });
    }

    async getAllModules() {
        const permissions = await prisma.permission.findMany({
            select: { module: true },
            distinct: ['module'],
            orderBy: { module: 'asc' },
        });
        return permissions.map(p => p.module);
    }
}

export const permissionsRepository = new PermissionsRepository();
