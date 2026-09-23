jest.mock('../../src/config/database', () => ({ prisma: { $transaction: jest.fn(), user: { findFirst: jest.fn(), findMany: jest.fn(), count: jest.fn() } } }));
jest.mock('../../src/modules/settings/settings.manager', () => ({ settingsManager: {} }));
jest.mock('../../src/modules/settings/settings.repository', () => ({ settingsRepository: {} }));
jest.mock('../../src/common/services/tenant-mailer.service', () => ({ tenantMailerService: {} }));

import { prisma } from '../../src/config/database';
import { UsersService } from '../../src/modules/users/users.service';
import { usersRepository } from '../../src/modules/users/users.repository';
import { suspendUserSchema, updateUserStatusSchema } from '../../src/modules/users/users.validators';
import { toUserResponseDto } from '../../src/modules/users/users.dto';

describe('TK-0107 reasoned workspace suspension', () => {
  const service = new UsersService();
  const member = { id: 'member', userId: 'target', tenantId: 'workspace', isActive: true, role: { name: 'Staff' }, user: { status: 'ACTIVE' } };
  const tx = { employee: { findFirst: jest.fn(), update: jest.fn(), updateMany: jest.fn() }, auditLog: { create: jest.fn() }, user: { updateMany: jest.fn(), delete: jest.fn() }, refreshToken: { updateMany: jest.fn() } };
  beforeEach(() => {
    jest.clearAllMocks();
    (prisma.$transaction as jest.Mock).mockImplementation(callback => callback(tx));
    tx.employee.findFirst.mockResolvedValue(member);
    (prisma.user.findFirst as jest.Mock).mockResolvedValue({ id: 'target', firstName: 'Test', lastName: 'User', email: 'user@example.test', status: 'ACTIVE', employees: [{ ...member, isActive: false }] });
  });

  it.each(['', '  ', 'ab', 'x'.repeat(1001)])('rejects a missing or invalid reason (%s)', async reason => {
    expect(suspendUserSchema.safeParse({ body: { reason } }).success).toBe(false);
    await expect(service.suspend('target', 'workspace', 'actor', reason)).rejects.toThrow('suspension reason');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
  it('requires a reason through the legacy status route too', () => {
    for (const status of ['SUSPENDED', 'INACTIVE']) {
      expect(updateUserStatusSchema.safeParse({ body: { status } }).success).toBe(false);
      expect(updateUserStatusSchema.safeParse({ body: { status, reason: 'Access no longer needed' } }).success).toBe(true);
    }
  });
  it('retains the user and other workspace access while atomically recording the reason', async () => {
    const result = await service.suspend('target', 'workspace', 'actor', '  Contract ended  ');
    expect(tx.employee.findFirst).toHaveBeenCalledWith({ where: { tenantId: 'workspace', userId: 'target' }, include: { role: true } });
    expect(tx.employee.update).toHaveBeenCalledWith({ where: { id: 'member' }, data: { isActive: false } });
    expect(tx.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ tenantId: 'workspace', userId: 'actor', entityId: 'target', newValues: { isActive: false, reason: 'Contract ended' } }) });
    expect(tx.user.updateMany).not.toHaveBeenCalled();
    expect(tx.user.delete).not.toHaveBeenCalled();
    expect(tx.refreshToken.updateMany).not.toHaveBeenCalled();
    expect(result).toMatchObject({ id: 'target', status: 'SUSPENDED', membershipStatus: 'suspended' });
  });
  it('cannot suspend self, owner, or an account outside the current tenant', async () => {
    await expect(service.suspend('actor', 'workspace', 'actor', 'Testing self')).rejects.toThrow('own workspace');
    tx.employee.findFirst.mockResolvedValueOnce({ ...member, role: { name: 'Owner' } });
    await expect(service.suspend('target', 'workspace', 'actor', 'Testing owner')).rejects.toThrow('owner');
    tx.employee.findFirst.mockResolvedValueOnce(null);
    await expect(service.suspend('foreign-user', 'workspace', 'actor', 'Testing tenant')).rejects.toThrow('not found');
    expect(tx.employee.update).not.toHaveBeenCalled();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });
  it('rejects status changes through general profile updates', async () => {
    await expect(service.update('target', 'workspace', { status: 'ACTIVE' })).rejects.toThrow('workspace status action');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
  it('restores only this membership and cannot override a platform-disabled account', async () => {
    await service.updateStatus('target', 'workspace', 'ACTIVE', 'actor');
    expect(tx.employee.updateMany).toHaveBeenCalledWith({ where: { tenantId: 'workspace', userId: 'target' }, data: { isActive: true } });
    expect(tx.user.updateMany).not.toHaveBeenCalled();
    tx.employee.findFirst.mockResolvedValueOnce({ ...member, user: { status: 'SUSPENDED' } });
    await expect(service.updateStatus('target', 'workspace', 'ACTIVE', 'actor')).rejects.toThrow('platform administrator');
  });
  it('filters suspended members using the tenant membership, not global user status', async () => {
    (prisma.user.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.user.count as jest.Mock).mockResolvedValue(0);
    await usersRepository.findMany({ status: 'SUSPENDED' }, 'workspace');
    expect(prisma.user.count).toHaveBeenCalledWith({ where: { employees: { some: { tenantId: 'workspace', isActive: false } } } });
    expect(toUserResponseDto({ status: 'ACTIVE', firstName: 'Test', lastName: 'User', employees: [{ isActive: true }] } as any).status).toBe('ACTIVE');
  });
});
