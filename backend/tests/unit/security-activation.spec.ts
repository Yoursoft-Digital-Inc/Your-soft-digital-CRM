jest.mock('../../src/config/database', () => ({ prisma: {
  $transaction: jest.fn(), tenantSettings: { findUnique: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
  twoStepChallenge: { updateMany: jest.fn() }, auditLog: { create: jest.fn() },
} }));
import { prisma } from '../../src/config/database';
import { SettingsRepository } from '../../src/modules/settings/settings.repository';
import { assertSecurityChange } from '../../src/modules/settings/security-activation';
import { toWorkspaceSettingsResponseDto } from '../../src/modules/settings/settings.dto';

describe('Verified MFA activation and compatibility', () => {
  const repo = new SettingsRepository();
  const proof = () => ({ userId: 'admin-a', mfaVersion: 'proof-a', mfaActivationProof: true, twoStepVerifiedAt: Date.now() });
  let settings: any;
  beforeEach(() => {
    jest.resetAllMocks();
    settings = { id: 'settings-a', tenantId: 'tenant-a', mfaActivationId: null, mfaActivatedAt: null, mfaActivatedBy: null, integrations: { securitySettings: { enforce2FA: true } } };
    (prisma.$transaction as jest.Mock).mockImplementation((fn) => fn(prisma));
    (prisma.tenantSettings.findUnique as jest.Mock).mockImplementation(async () => settings);
    (prisma.tenantSettings.updateMany as jest.Mock).mockImplementation(async ({ data }) => { Object.assign(settings, data); return { count: 1 }; });
    (prisma.twoStepChallenge.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
  });
  it.each([true, 'true', false, 'false', undefined])('reports legacy flag %s as inactive without mutating it', (value) => {
    settings.integrations.securitySettings.enforce2FA = value;
    expect(toWorkspaceSettingsResponseDto(settings).security.enforce2FA).toBe(false);
    expect(settings.integrations.securitySettings.enforce2FA).toBe(value);
  });
  it('ordinary settings writes preserve legacy flags and do not activate MFA', async () => {
    await repo.update('tenant-a', { general: { language: 'en' } });
    expect(prisma.twoStepChallenge.updateMany).not.toHaveBeenCalled();
    expect(prisma.tenantSettings.updateMany).not.toHaveBeenCalled();
    expect((prisma.tenantSettings.update as jest.Mock).mock.calls[0][0].data.integrations.securitySettings.enforce2FA).toBe(true);
  });
  it('rejects direct activation through either settings route without proof', async () => {
    await expect(repo.update('tenant-a', { security: { enforce2FA: true } })).rejects.toMatchObject({ statusCode: 403 });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
  it.each([undefined, NaN, Infinity, -1, 0])('rejects invalid verification timestamp %s', (timestamp) => {
    expect(() => assertSecurityChange(null, true, { ...proof(), twoStepVerifiedAt: timestamp })).toThrow();
  });
  it('rejects expired, future and ordinary sign-in proof', () => {
    for (const claims of [{ ...proof(), twoStepVerifiedAt: Date.now() - 300_001 }, { ...proof(), twoStepVerifiedAt: Date.now() + 60_000 }, { ...proof(), mfaActivationProof: false }]) {
      expect(() => assertSecurityChange(null, true, claims)).toThrow();
    }
  });
  it('atomically records explicit activation, consumes proof once and audits delivery verification', async () => {
    await repo.update('tenant-a', { security: { enforce2FA: true } }, proof());
    expect(settings).toMatchObject({ mfaActivationId: 'proof-a', mfaActivatedBy: 'admin-a', mfaActivatedAt: expect.any(Date) });
    expect(prisma.twoStepChallenge.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ userId: 'admin-a', tenantId: 'tenant-a', deliveredAt: { not: null }, activatedAt: null, purpose: 'activation' }) }));
    expect(prisma.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ userId: 'admin-a', tenantId: 'tenant-a', newValues: { enforce2FA: true, activationId: 'proof-a' } }) });
    expect(toWorkspaceSettingsResponseDto(settings).security.enforce2FA).toBe(true);
  });
  it('cannot reuse activation proof after disabling', async () => {
    (prisma.twoStepChallenge.updateMany as jest.Mock).mockResolvedValue({ count: 0 });
    await expect(repo.update('tenant-a', { security: { enforce2FA: true } }, proof())).rejects.toMatchObject({ statusCode: 403 });
    expect(prisma.tenantSettings.updateMany).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });
  it('rejects a concurrent policy change before any settings are persisted', async () => {
    (prisma.tenantSettings.updateMany as jest.Mock).mockResolvedValue({ count: 0 });
    await expect(repo.update('tenant-a', { security: { enforce2FA: true } }, proof())).rejects.toMatchObject({ statusCode: 409 });
    expect(prisma.tenantSettings.update).not.toHaveBeenCalled();
  });
  it('disables only with current verified policy context and audits it', async () => {
    settings.mfaActivationId = 'proof-a';
    settings.mfaActivatedAt = new Date();
    settings.mfaActivatedBy = 'admin-a';
    await expect(repo.update('tenant-a', { security: { enforce2FA: false } })).rejects.toMatchObject({ statusCode: 403 });
    await repo.update('tenant-a', { security: { enforce2FA: false } }, proof());
    expect(settings.mfaActivationId).toBeNull();
    expect(prisma.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ newValues: { enforce2FA: false, activationId: null } }) });
  });
  it('does not persist security settings if the atomic audit fails', async () => {
    (prisma.auditLog.create as jest.Mock).mockRejectedValue(new Error('Audit unavailable'));
    await expect(repo.update('tenant-a', { security: { enforce2FA: true } }, proof())).rejects.toThrow('Audit unavailable');
    expect(prisma.tenantSettings.update).not.toHaveBeenCalled();
  });
});

describe('Read-only policy audit script', () => {
  const { auditTwoStepPolicies } = require('../../scripts/audit-two-step-policies.cjs');
  it('queries aggregate counts in a read-only transaction and strips unknown output', async () => {
    const counts = { totalSettings: 9, legacyTrue: 3, legacyFalse: 4, legacyUnset: 1, legacyOther: 1, activeMarkers: 1, legacyTrueInactive: 2, incompleteMarkers: 0 };
    const tx = { $executeRaw: jest.fn(), $queryRaw: jest.fn().mockResolvedValue([{ ...counts, unexpectedIdentifier: 'must-not-print' }]) };
    const db = { $transaction: jest.fn((fn) => fn(tx)) };
    await expect(auditTwoStepPolicies(db)).resolves.toEqual(counts);
    expect(tx.$executeRaw.mock.calls[0][0].join('')).toBe('SET TRANSACTION READ ONLY');
    expect(tx.$queryRaw.mock.calls[0][0].join('')).toContain('COUNT(*)');
  });
  it('rejects non-count output', async () => {
    const tx = { $executeRaw: jest.fn(), $queryRaw: jest.fn().mockResolvedValue([{ totalSettings: 'secret' }]) };
    await expect(auditTwoStepPolicies({ $transaction: (fn: any) => fn(tx) })).rejects.toThrow('Invalid audit result');
  });
});
