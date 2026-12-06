jest.mock('../../src/config/database', () => ({ prisma: {
  passwordResetToken: { create: jest.fn() },
  tenant: { findUniqueOrThrow: jest.fn() },
} }));
jest.mock('../../src/modules/users/users.repository', () => ({ usersRepository: {
  findByEmail: jest.fn(), findRoleById: jest.fn(), createWithMembership: jest.fn(),
} }));
jest.mock('../../src/modules/settings/settings.manager', () => ({ settingsManager: { assertUsageWithinPlan: jest.fn() } }));
jest.mock('../../src/modules/settings/settings.repository', () => ({ settingsRepository: { ensure: jest.fn() } }));
jest.mock('../../src/common/services/tenant-mailer.service', () => ({ tenantMailerService: { sendSignupEmail: jest.fn(), sendTenantEmail: jest.fn() } }));

import crypto from 'crypto';
import { prisma } from '../../src/config/database';
import { UsersService } from '../../src/modules/users/users.service';
import { usersRepository } from '../../src/modules/users/users.repository';
import { tenantMailerService } from '../../src/common/services/tenant-mailer.service';
import { settingsManager } from '../../src/modules/settings/settings.manager';

describe('onboarding account setup invitations (mock delivery only)', () => {
  const service = new UsersService();
  const repo = usersRepository as jest.Mocked<typeof usersRepository>;
  const mail = tenantMailerService.sendSignupEmail as jest.Mock;
  const input = { email: 'invite@example.test', firstName: '<Test>', roleId: 'staff' };
  beforeEach(() => {
    jest.clearAllMocks();
    repo.findByEmail.mockResolvedValue(null);
    repo.findRoleById.mockResolvedValue({ id: 'staff', name: 'Staff' });
    repo.createWithMembership.mockResolvedValue({ id: 'user-test', email: input.email, firstName: input.firstName, lastName: '', status: 'ACTIVE', employees: [] } as any);
    (prisma.tenant.findUniqueOrThrow as jest.Mock).mockResolvedValue({ name: 'Test <Roofing>' });
    mail.mockResolvedValue({ sent: true });
  });

  it('TK-0095 mails a one-use hashed account-setup token, without sending a password or requiring workspace SMTP', async () => {
    const result = await service.invite(input, 'tenant-test', { accountSetup: true });
    expect(settingsManager.assertUsageWithinPlan).toHaveBeenCalledWith('tenant-test', 'users');
    expect(repo.findRoleById).toHaveBeenCalledWith('staff', 'tenant-test');
    expect(result).toMatchObject({ inviteEmailSent: true });
    expect(result).not.toHaveProperty('temporaryPassword');
    const email = mail.mock.calls[0][0];
    expect(email.to).toBe('invite@example.test');
    expect(email.text).toContain('as Staff');
    expect(email.html).toContain('Test &lt;Roofing&gt;');
    expect(email.text).not.toContain(repo.createWithMembership.mock.calls[0][0].password);
    const url = new URL(email.text.match(/https?:\/\/\S+/)[0]);
    expect(url.pathname).toBe('/reset-password');
    expect(url.searchParams.get('setup')).toBe('1');
    const token = url.searchParams.get('token')!;
    const record = (prisma.passwordResetToken.create as jest.Mock).mock.calls[0][0].data;
    expect(record.tokenHash).toBe(crypto.createHash('sha256').update(token).digest('hex'));
    expect(record.expiresAt.getTime() - Date.now()).toBeGreaterThan(59 * 60 * 1000);
    expect(record.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(60 * 60 * 1000);
    expect(tenantMailerService.sendTenantEmail).not.toHaveBeenCalled();
  });

  it('TK-0095 exposes failure without leaking a temporary credential', async () => {
    mail.mockRejectedValue(new Error('mock mail unavailable'));
    const result = await service.invite(input, 'tenant-test', { accountSetup: true });
    expect(result.inviteEmailSent).toBe(false);
    expect(result).not.toHaveProperty('temporaryPassword');
  });

  it('preserves the invited employee department and position on membership creation', async () => {
    await service.invite({ ...input, department: 'Roofing', position: 'Installer' }, 'tenant-test', { accountSetup: true });
    expect(repo.createWithMembership).toHaveBeenCalledWith(expect.objectContaining({
      department: 'Roofing', position: 'Installer', roleId: 'staff',
    }), 'tenant-test');
  });

  it('TK-0095 preserves duplicate-account and tenant-role guards', async () => {
    repo.findByEmail.mockResolvedValue({ id: 'already-existing' } as any);
    await expect(service.invite(input, 'tenant-test', { accountSetup: true })).rejects.toThrow('Email already exists');
    expect(mail).not.toHaveBeenCalled();
    expect(repo.createWithMembership).not.toHaveBeenCalled();
    repo.findByEmail.mockResolvedValue(null);
    repo.findRoleById.mockResolvedValue(null);
    await expect(service.invite(input, 'tenant-test', { accountSetup: true })).rejects.toThrow('Role not found');
  });
});
