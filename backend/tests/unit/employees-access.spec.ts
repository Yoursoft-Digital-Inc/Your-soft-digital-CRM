jest.mock('../../src/config/database', () => ({ prisma: {
  employee: { findFirst: jest.fn(), update: jest.fn() },
  role: { findFirst: jest.fn() },
} }));
jest.mock('../../src/common/services/activity-logger.service', () => ({ activityLogger: { log: jest.fn() } }));
jest.mock('../../src/common/events/event-bus', () => ({ eventBus: { emit: jest.fn() } }));
jest.mock('../../src/common/middleware/auth.middleware', () => ({ authenticate: jest.fn(), loadEmployee: jest.fn() }));
jest.mock('../../src/common/utils/logger', () => ({ logger: { warn: jest.fn() } }));
// Shared contracts live outside backend's dependency-resolution tree.
jest.mock('zod', () => jest.requireActual('../../node_modules/zod'), { virtual: true });
jest.mock('@contracts/contact', () => jest.requireActual('../../../packages/contracts/contact'), { virtual: true });

import { prisma } from '../../src/config/database';
import { employeesService } from '../../src/modules/employees/employees.service';
import { EmployeesRepository } from '../../src/modules/employees/employees.repository';
import employeesRouter from '../../src/modules/employees/employees.routes';

const employeeId = '11111111-1111-4111-8111-111111111111';
const roleId = '22222222-2222-4222-8222-222222222222';

async function updateProfile(body: Record<string, unknown>, permissions: string[] = []) {
  const route = employeesRouter.stack.find((layer: any) => layer.route?.path === '/me' && layer.route.methods.put)?.route;
  if (!route) throw new Error('Missing employee self-service route');
  const req: any = { context: { tenantId: 'tenant-a', employeeId }, user: { userId: 'user-a', employeeId }, body, permissions };
  const res: any = { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() };
  let error: any;
  for (const layer of route.stack) {
    await layer.handle(req, res, (value: any) => { error = value; });
    if (error) break;
  }
  return { res, error };
}

describe('employee self-service write boundary', () => {
  afterEach(() => jest.restoreAllMocks());

  it.each([{ permissions: [] }, { permissions: ['employees.update'] }])('keeps administrative fields out of /me with permissions $permissions', async ({ permissions }) => {
    const update = jest.spyOn(employeesService, 'update').mockResolvedValue({ id: employeeId } as any);
    const { error } = await updateProfile({
      firstName: 'Taylor', roleId, salary: 999999, isActive: true,
      employmentStatus: 'active', employmentType: 'full-time', employeeNumber: 'OWNER',
      employeeCode: 'OWNER', department: 'Management', position: 'Owner',
      hireDate: '2026-01-01T00:00:00.000Z', tenantId: 'tenant-b',
    }, permissions);
    expect(error).toBeUndefined();
    expect(update).toHaveBeenCalledWith(employeeId, 'tenant-a', { firstName: 'Taylor' });
  });

  it('still allows personal profile fields without employee management permissions', async () => {
    const update = jest.spyOn(employeesService, 'update').mockResolvedValue({ id: employeeId } as any);
    const body = { firstName: 'Taylor', lastName: 'Roofer', email: 'taylor@example.test',
      avatar: 'https://example.test/photo.png', phone: '+14165551234', skills: ['Roofing'],
      address: { city: 'Toronto' }, emergencyContact: { name: 'Alex Roofer' } };
    const { error, res } = await updateProfile(body);
    expect(error).toBeUndefined();
    expect(update).toHaveBeenCalledWith(employeeId, 'tenant-a', body);
    expect(res.status).toHaveBeenCalledWith(200);
  });
});

describe('employee role tenant boundary', () => {
  const repository = new EmployeesRepository();
  beforeEach(() => {
    (prisma.employee.findFirst as jest.Mock).mockResolvedValue({ id: employeeId, tenantId: 'tenant-a', profileData: {} });
    (prisma.employee.update as jest.Mock).mockResolvedValue({ id: employeeId });
    (prisma.role.findFirst as jest.Mock).mockResolvedValue(null);
  });

  it('rejects a foreign or missing role before updating the employee', async () => {
    await expect(repository.update(employeeId, 'tenant-a', { roleId })).rejects.toMatchObject({ statusCode: 400 });
    expect(prisma.role.findFirst).toHaveBeenCalledWith({ where: { id: roleId, tenantId: 'tenant-a' }, select: { id: true } });
    expect(prisma.employee.update).not.toHaveBeenCalled();
  });

  it('connects a permitted role through its tenant-scoped compound key', async () => {
    (prisma.role.findFirst as jest.Mock).mockResolvedValue({ id: roleId });
    await repository.update(employeeId, 'tenant-a', { roleId });
    expect(prisma.employee.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id_tenantId: { id: employeeId, tenantId: 'tenant-a' } },
      data: { role: { connect: { id_tenantId: { id: roleId, tenantId: 'tenant-a' } } } },
    }));
  });

  it('does not look up roles for an ordinary profile update', async () => {
    await repository.update(employeeId, 'tenant-a', { firstName: 'Taylor' });
    expect(prisma.role.findFirst).not.toHaveBeenCalled();
    expect(prisma.employee.update).toHaveBeenCalledWith(expect.objectContaining({ data: { user: { update: { firstName: 'Taylor' } } } }));
  });
});
