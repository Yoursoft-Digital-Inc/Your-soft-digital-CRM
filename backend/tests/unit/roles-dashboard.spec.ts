jest.mock('../../src/config/database', () => ({ prisma: {
    role: { findMany: jest.fn(), count: jest.fn(), findFirst: jest.fn() },
    employee: { findMany: jest.fn(), count: jest.fn() },
} }));
jest.mock('../../src/common/services/activity-logger.service', () => ({ activityLogger: { log: jest.fn() } }));
jest.mock('../../src/common/middleware/auth.middleware', () => ({
    authenticate: jest.fn(), loadEmployee: jest.fn(),
}));
jest.mock('../../src/common/utils/logger', () => ({ logger: { warn: jest.fn() } }));

import { prisma } from '../../src/config/database';
import { RolesService } from '../../src/modules/roles/roles.service';
import { RolesRepository } from '../../src/modules/roles/roles.repository';
import { EmployeesRepository } from '../../src/modules/employees/employees.repository';
import rolesRouter from '../../src/modules/roles/roles.routes';
import { requirePermission } from '../../src/common/middleware/permission.middleware';

const roleRows = Array.from({ length: 205 }, (_, index) => ({
    id: `role-${index}`, tenantId: 'tenant-a', name: `Role ${index}`, description: null,
    isSystemRole: index < 5, isDefault: false, createdAt: new Date(), updatedAt: new Date(),
    permissions: [{ permission: { id: 'p1', code: 'roles.view', name: 'View roles' } }],
}));
const employees = Array.from({ length: 251 }, (_, index) => ({
    id: `employee-${index}`, tenantId: 'tenant-a', roleId: `role-${index % 205}`, isActive: index % 2 === 0,
}));
const allRoles = [...roleRows, { ...roleRows[0], id: 'foreign-role', tenantId: 'tenant-b' }];
// A bad cross-tenant FK must not inflate assignment counts.
const allEmployees = [...employees, { id: 'foreign-employee', tenantId: 'tenant-b', roleId: 'role-0', isActive: true }];

beforeEach(() => {
    (prisma.role.findMany as jest.Mock).mockImplementation(async ({ where, include, skip, take }) =>
        allRoles.filter(row => row.tenantId === where.tenantId).slice(skip, skip + take).map(row => ({
            ...row, _count: { employees: allEmployees.filter(employee => employee.roleId === row.id
                && employee.tenantId === include._count.select.employees.where.tenantId).length },
        })));
    (prisma.role.count as jest.Mock).mockImplementation(async ({ where }) => allRoles.filter(row => row.tenantId === where.tenantId).length);
    (prisma.employee.findMany as jest.Mock).mockImplementation(async ({ where, skip, take }) =>
        allEmployees.filter(row => row.tenantId === where.tenantId).slice(skip, skip + take));
    (prisma.employee.count as jest.Mock).mockImplementation(async ({ where }) => allEmployees.filter(row => row.tenantId === where.tenantId).length);
});

describe('roles dashboard counts and isolation', () => {
    it('paginates all tenant roles and counts all assigned employees, including inactive members', async () => {
        const service = new RolesService();
        const pages = [];
        for (let page = 1; page <= 3; page++) pages.push(await service.getMany('tenant-a', { page, limit: 100 }));
        expect(pages.map(result => result.data.length)).toEqual([100, 100, 5]);
        expect(pages.map(result => result.meta.total)).toEqual([205, 205, 205]);
        expect(pages[2].meta).toEqual({ page: 3, limit: 100, total: 205, totalPages: 3, hasNextPage: false, hasPrevPage: true });
        expect(pages.flatMap(result => result.data).reduce((sum, row) => sum + row.employeesCount, 0)).toBe(251);
        expect(pages.flatMap(result => result.data).filter(row => !row.isSystemRole)).toHaveLength(200);
        expect(prisma.role.findMany).toHaveBeenLastCalledWith(expect.objectContaining({
            where: { tenantId: 'tenant-a' }, skip: 200, take: 100,
            orderBy: [{ name: 'asc' }, { id: 'asc' }],
            include: expect.objectContaining({ _count: { select: { employees: { where: { tenantId: 'tenant-a' } } } } }),
        }));
    });

    it('scopes role details and employee counts to the same tenant', async () => {
        (prisma.role.findFirst as jest.Mock).mockResolvedValue(null);
        await expect(new RolesService().getById('foreign-role', 'tenant-a')).rejects.toThrow('Role not found');
        expect(prisma.role.findFirst).toHaveBeenCalledWith(expect.objectContaining({
            where: { id: 'foreign-role', tenantId: 'tenant-a' },
            include: expect.objectContaining({ _count: { select: { employees: { where: { tenantId: 'tenant-a' } } } } }),
        }));
    });

    it('uses the same tenant/search filters for role rows and their total, with a stable tie breaker', async () => {
        await new RolesRepository().findMany('tenant-a', { search: 'Staff', sortBy: 'createdAt', sortOrder: 'desc', page: 2, limit: 100 });
        const options = (prisma.role.findMany as jest.Mock).mock.calls[0][0];
        expect(options.where).toEqual({ tenantId: 'tenant-a', name: { contains: 'Staff', mode: 'insensitive' } });
        expect(options.orderBy).toEqual([{ createdAt: 'desc' }, { id: 'asc' }]);
        expect(prisma.role.count).toHaveBeenCalledWith({ where: options.where });
    });

    it('retrieves every tenant employee beyond 200 without counting the foreign employee', async () => {
        const repository = new EmployeesRepository();
        const rows = [];
        for (let page = 1; page <= 3; page++) {
            const result = await repository.findMany('tenant-a', { page, limit: 100 });
            expect(result.total).toBe(251);
            rows.push(...result.data);
        }
        expect(rows).toHaveLength(251);
        expect(new Set(rows.map(row => row.id)).size).toBe(251);
        expect(prisma.employee.findMany).toHaveBeenLastCalledWith(expect.objectContaining({
            where: { tenantId: 'tenant-a' }, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], skip: 200, take: 100,
        }));
        expect(prisma.employee.count).toHaveBeenCalledWith({ where: { tenantId: 'tenant-a' } });
    });

    it('preserves employee filters in both the list and total queries', async () => {
        await new EmployeesRepository().findMany('tenant-a', { search: 'Staff', department: 'Field', isActive: false });
        const { where } = (prisma.employee.findMany as jest.Mock).mock.calls[0][0];
        expect(where).toEqual(expect.objectContaining({ tenantId: 'tenant-a', isActive: false, department: { contains: 'Field', mode: 'insensitive' } }));
        expect(prisma.employee.count).toHaveBeenCalledWith({ where });
    });

    it('an empty tenant has truthful zero totals and no assignments', async () => {
        const result = await new RolesService().getMany('empty-tenant', { page: 1, limit: 100 });
        expect(result.data).toEqual([]);
        expect(result.meta.total).toBe(0);
        expect(result.meta.hasNextPage).toBe(false);
    });
});

async function readRoles(permissions: string[], query = {}) {
    const route = rolesRouter.stack.find((layer: any) => layer.route?.path === '/' && layer.route.methods.get)?.route;
    if (!route) throw new Error('Missing roles list route');
    const req: any = { context: { tenantId: 'tenant-a' }, query, permissions, user: { userId: 'test-user' } };
    const res: any = { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() };
    let error: any;
    for (const layer of route.stack) {
        await layer.handle(req, res, (value: any) => { error = value; });
        if (error) break;
    }
    return { res, error };
}

describe('roles dashboard permission boundaries', () => {
    it('denies roles totals before querying persistence without roles.view', async () => {
        const { res, error } = await readRoles(['employees.view']);
        expect(error.statusCode).toBe(403);
        expect(res.json).not.toHaveBeenCalled();
        expect(prisma.role.findMany).not.toHaveBeenCalled();
        expect(prisma.role.count).not.toHaveBeenCalled();
    });

    it('allows roles.view with tenant context, coerces pagination and ignores caller-supplied tenant', async () => {
        const { res, error } = await readRoles(['roles.view'], { page: '3', limit: '100', tenantId: 'tenant-b' });
        expect(error).toBeUndefined();
        const response = res.json.mock.calls[0][0];
        expect(response.meta.total).toBe(205);
        expect(response.data).toHaveLength(5);
        expect(prisma.role.count).toHaveBeenCalledWith({ where: { tenantId: 'tenant-a' } });
    });

    it('roles.view does not grant permission to read employee identities', async () => {
        const next = jest.fn();
        await requirePermission('employees.view')({ permissions: ['roles.view'] } as any, {} as any, next);
        expect(next.mock.calls[0][0].statusCode).toBe(403);
    });

    it('rejects an oversized page instead of bypassing the roles page limit', async () => {
        const { error } = await readRoles(['roles.view'], { limit: '201' });
        expect(error.statusCode).toBe(422);
        expect(prisma.role.findMany).not.toHaveBeenCalled();
    });
});
