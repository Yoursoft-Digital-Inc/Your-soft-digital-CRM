import { createHash } from 'crypto';

jest.mock('../../src/config/database', () => ({
  prisma: {
    passwordResetToken: {
      deleteMany: jest.fn(),
      create: jest.fn(),
      findUnique: jest.fn(),
      updateMany: jest.fn(),
    },
    user: { update: jest.fn() },
    refreshToken: { updateMany: jest.fn() },
    $transaction: jest.fn(),
  },
}));

jest.mock('../../src/modules/auth/auth.repository', () => ({
  authRepository: {
    findUserByEmail: jest.fn(),
  },
}));

jest.mock('../../src/common/services/tenant-mailer.service', () => ({
  tenantMailerService: {
    sendSignupEmail: jest.fn(),
  },
}));

jest.mock('../../src/common/utils/password', () => ({
  hashPassword: jest.fn(),
  comparePassword: jest.fn(),
}));

jest.mock('../../src/common/utils/logger', () => ({
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

jest.mock('../../src/modules/settings/settings.manager', () => ({
  settingsManager: { assertIpAllowed: jest.fn() },
}));

jest.mock('../../src/modules/tenants/onboarding.service', () => ({ onboardingService: {} }));
jest.mock('../../src/modules/auth/signup-otp.service', () => ({ signupOtpService: {} }));
jest.mock('../../src/modules/auth/auth.manager', () => ({ authManager: {} }));

import { prisma } from '../../src/config/database';
import { tenantMailerService } from '../../src/common/services/tenant-mailer.service';
import { hashPassword } from '../../src/common/utils/password';
import { authRepository } from '../../src/modules/auth/auth.repository';
import { AuthService } from '../../src/modules/auth/auth.service';

const database = prisma as jest.Mocked<typeof prisma>;
const repository = authRepository as jest.Mocked<typeof authRepository>;
const mailer = tenantMailerService as jest.Mocked<typeof tenantMailerService>;
const passwordHasher = hashPassword as jest.MockedFunction<typeof hashPassword>;

describe('AuthService password recovery', () => {
  const service = new AuthService();

  beforeEach(() => {
    jest.clearAllMocks();
    (database.$transaction as jest.Mock).mockImplementation(async (operation) => {
      if (typeof operation === 'function') {
        return operation({
          passwordResetToken: database.passwordResetToken,
          user: database.user,
          refreshToken: database.refreshToken,
        });
      }
      return Promise.all(operation);
    });
    (database.passwordResetToken.deleteMany as jest.Mock).mockResolvedValue({ count: 0 });
    (database.passwordResetToken.create as jest.Mock).mockResolvedValue({ id: 'reset-1' });
    (database.passwordResetToken.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
    (database.user.update as jest.Mock).mockResolvedValue({ id: 'user-1' });
    (database.refreshToken.updateMany as jest.Mock).mockResolvedValue({ count: 2 });
    mailer.sendSignupEmail.mockResolvedValue({
      sent: true,
      senderEmail: 'security@zodo.ca',
      senderName: 'ZODO CRM',
    });
  });

  it('does not reveal or persist a reset request for an unknown email', async () => {
    repository.findUserByEmail.mockResolvedValue(null);

    await expect(service.forgotPassword('missing@example.com')).resolves.toBeUndefined();

    expect(database.$transaction).not.toHaveBeenCalled();
    expect(mailer.sendSignupEmail).not.toHaveBeenCalled();
  });

  it('stores only a token hash and sends a one-hour reset link', async () => {
    repository.findUserByEmail.mockResolvedValue({
      id: 'user-1',
      email: 'owner@example.com',
      firstName: 'Avery',
      lastName: 'Owner',
    } as never);

    await service.forgotPassword('OWNER@example.com');

    expect(repository.findUserByEmail).toHaveBeenCalledWith('owner@example.com');
    const createInput = (database.passwordResetToken.create as jest.Mock).mock.calls[0][0];
    expect(createInput.data.userId).toBe('user-1');
    expect(createInput.data.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(createInput.data.expiresAt.getTime()).toBeGreaterThan(Date.now() + 59 * 60 * 1000);

    const delivery = mailer.sendSignupEmail.mock.calls[0][0];
    const resetUrl = new URL(delivery.text!.match(/https?:\/\/\S+/)![0]);
    const rawToken = resetUrl.searchParams.get('token');
    expect(rawToken).toBeTruthy();
    expect(createHash('sha256').update(rawToken!).digest('hex')).toBe(createInput.data.tokenHash);
    expect(delivery.text).not.toContain(createInput.data.tokenHash);
  });

  it('rejects an expired or already-used reset token', async () => {
    (database.passwordResetToken.findUnique as jest.Mock).mockResolvedValue({
      id: 'reset-1',
      userId: 'user-1',
      usedAt: new Date(),
      expiresAt: new Date(Date.now() + 60_000),
    });

    await expect(service.resetPassword('used-token', 'NewStrongPassword!2026')).rejects.toMatchObject({
      statusCode: 400,
      message: 'This password reset link is invalid or has expired',
    });
    expect(database.user.update).not.toHaveBeenCalled();
  });

  it.each(['false', 'throw'])('keeps recovery non-enumerating when delivery returns %s', async failure => {
    repository.findUserByEmail.mockResolvedValue({ id: 'user-1', email: 'owner@example.invalid', firstName: 'QA' } as never);
    if (failure === 'throw') mailer.sendSignupEmail.mockRejectedValue(new Error('Synthetic provider exception'));
    else mailer.sendSignupEmail.mockResolvedValue({ sent: false, error: 'Synthetic provider error', senderEmail: '', senderName: '' });
    await expect(service.forgotPassword('owner@example.invalid')).resolves.toBeUndefined();
    expect(mailer.sendSignupEmail).toHaveBeenCalledTimes(1);
  });

  it('changes the password, consumes the token, and revokes active sessions atomically', async () => {
    (database.passwordResetToken.findUnique as jest.Mock).mockResolvedValue({
      id: 'reset-1',
      userId: 'user-1',
      usedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    });
    passwordHasher.mockResolvedValue('new-password-hash');

    await service.resetPassword('valid-token', 'NewStrongPassword!2026');

    expect(database.user.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'user-1' },
      data: expect.objectContaining({ passwordHash: 'new-password-hash' }),
    }));
    expect(database.passwordResetToken.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: 'reset-1', userId: 'user-1', usedAt: null }),
      data: { usedAt: expect.any(Date) },
    }));
    expect(database.refreshToken.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: 'user-1', revokedAt: null },
      data: expect.objectContaining({ revokedReason: 'password_reset' }),
    }));
    expect(database.$transaction).toHaveBeenCalledTimes(1);
  });

  it('rejects a concurrent replay when atomic token consumption loses the race', async () => {
    (database.passwordResetToken.findUnique as jest.Mock).mockResolvedValue({
      id: 'reset-1',
      userId: 'user-1',
      usedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    });
    (database.passwordResetToken.updateMany as jest.Mock).mockResolvedValue({ count: 0 });
    passwordHasher.mockResolvedValue('new-password-hash');

    await expect(service.resetPassword('raced-token', 'NewStrongPassword!2026')).rejects.toMatchObject({
      statusCode: 400,
      message: 'This password reset link is invalid or has expired',
    });
    expect(database.user.update).not.toHaveBeenCalled();
    expect(database.refreshToken.updateMany).not.toHaveBeenCalled();
  });
});
