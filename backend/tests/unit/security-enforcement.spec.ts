jest.mock('../../src/config/database', () => ({ prisma: { refreshToken: { findFirst: jest.fn(), updateMany: jest.fn() } } }));
jest.mock('../../src/modules/settings/settings.repository', () => ({ settingsRepository: { ensure: jest.fn() } }));
jest.mock('../../src/modules/auth/auth.repository', () => ({ authRepository: {
  findUserByEmail: jest.fn(), findUserById: jest.fn(), updateUser: jest.fn(), findRefreshToken: jest.fn(), createRefreshToken: jest.fn(), revokeRefreshToken: jest.fn(), revokeAllUserRefreshTokens: jest.fn(), findEmployeeWithPermissions: jest.fn(),
} }));
jest.mock('../../src/modules/auth/auth.manager', () => ({ authManager: { getSessionById: jest.fn(), touchSession: jest.fn(), scheduleForcedLogoutForOtherSessions: jest.fn() } }));
jest.mock('../../src/modules/settings/settings.manager', () => ({ settingsManager: { assertIpAllowed: jest.fn() } }));
jest.mock('../../src/common/utils/password', () => ({ comparePassword: jest.fn(), hashPassword: jest.fn() }));
jest.mock('../../src/modules/tenants/onboarding.service', () => ({ onboardingService: {} }));
jest.mock('../../src/modules/auth/signup-otp.service', () => ({ signupOtpService: {} }));
jest.mock('../../src/modules/auth/two-step.service', () => ({ twoStepService: { start: jest.fn(), consume: jest.fn() } }));
jest.mock('../../src/common/services/tenant-mailer.service', () => ({ tenantMailerService: {} }));
jest.mock('../../src/common/utils/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() } }));

import { prisma } from '../../src/config/database';
import { settingsRepository } from '../../src/modules/settings/settings.repository';
import { authRepository } from '../../src/modules/auth/auth.repository';
import { authManager } from '../../src/modules/auth/auth.manager';
import { settingsManager } from '../../src/modules/settings/settings.manager';
import { comparePassword } from '../../src/common/utils/password';
import { generateAccessToken, generateRefreshToken, verifyAccessToken, verifyRefreshToken } from '../../src/common/utils/jwt';
import { AuthService } from '../../src/modules/auth/auth.service';
import { authenticate, optionalAuthenticate } from '../../src/common/middleware/auth.middleware';
import { SessionsService } from '../../src/modules/sessions/sessions.service';
import { getSecurityPolicy } from '../../src/modules/settings/security-policy';
import { forgetSecurityPolicy } from '../../src/modules/settings/security-policy-cache';
import { twoStepService } from '../../src/modules/auth/two-step.service';

const repo = authRepository as unknown as Record<string, jest.Mock>;
const manager = authManager as unknown as Record<string, jest.Mock>;
const db = prisma.refreshToken as unknown as Record<string, jest.Mock>;
const ensure = settingsRepository.ensure as jest.Mock;
const ipAllowed = settingsManager.assertIpAllowed as jest.Mock;

describe('Security enforcement (mock database, real signed JWTs)', () => {
  const auth = new AuthService();
  const sessions = new SessionsService();
  const initialTime = Date.UTC(2026, 8, 19, 12);
  let user: any;
  let session: any;
  const context = { userId: 'user-a', email: 'staff@example.com', tenantId: 'tenant-a', employeeId: 'employee-a', sessionId: 'session-a', role: 'Staff' };
  beforeEach(() => {
    jest.useFakeTimers({ now: initialTime });
    jest.resetAllMocks();
    forgetSecurityPolicy();
    ensure.mockResolvedValue({ integrations: { securitySettings: { enforce2FA: true, sessionTimeoutMinutes: 5 } } });
    user = { id: 'user-a', email: 'staff@example.com', firstName: 'Staff', lastName: 'Member', passwordHash: 'hash', status: 'ACTIVE', emailVerified: true, employees: [{ id: 'employee-a', tenantId: 'tenant-a', isActive: true, role: { id: 'role-a', name: 'Staff', permissions: [] }, tenant: { id: 'tenant-a', name: 'Workspace', slug: 'workspace', status: 'ACTIVE', settings: {}, subscription: null } }] };
    session = { id: 'session-a', userId: 'user-a', createdAt: new Date(), lastSeenAt: new Date(), expiresAt: new Date(Date.now() + 30 * 60_000), revokedAt: null, forceLogoutAt: null, token: generateRefreshToken(context), user };
    repo.findUserByEmail.mockResolvedValue(user);
    repo.findUserById.mockResolvedValue(user);
    repo.findRefreshToken.mockImplementation(async () => session);
    repo.findEmployeeWithPermissions.mockResolvedValue(user.employees[0]);
    manager.getSessionById.mockImplementation(async () => session);
    db.findFirst.mockImplementation(async () => session);
    db.updateMany.mockImplementation(async ({ data }) => { Object.assign(session, data); return { count: 1 }; });
    (comparePassword as jest.Mock).mockResolvedValue(true);
    ipAllowed.mockResolvedValue(undefined);
  });
  afterEach(() => jest.useRealTimers());

  async function request(tokenContext: Record<string, unknown> = {}, optional = false) {
    const token = generateAccessToken({ ...context, ...tokenContext });
    const req: any = { headers: { authorization: `Bearer ${token}` }, path: '/sessions/current-status' };
    const res: any = { locals: {} };
    const next = jest.fn();
    await (optional ? optionalAuthenticate : authenticate)(req, res, next);
    return { req, res, error: next.mock.calls[0]?.[0] };
  }

  it.each([true, 'true', false, 'false', undefined])('does not activate or mutate the stored MFA flag %s during login', async (value) => {
    const settings = { integrations: { securitySettings: { enforce2FA: value, sessionTimeoutMinutes: 5 } } };
    ensure.mockResolvedValue(settings);
    expect(await getSecurityPolicy('tenant-a')).toEqual({ enforce2FA: false, mfaVersion: undefined, sessionTimeoutMinutes: 5 });
    const result = await auth.login({ email: user.email, password: 'correct' }, {});
    if (!('tokens' in result)) throw new Error('Legacy flag unexpectedly activated');
    expect(verifyAccessToken(result.tokens.accessToken)).toMatchObject({ userId: user.id, tenantId: 'tenant-a' });
    expect(repo.createRefreshToken).toHaveBeenCalledTimes(1);
    expect(settings).toEqual({ integrations: { securitySettings: { enforce2FA: value, sessionTimeoutMinutes: 5 } } });
  });
  it('rejects the wrong password without issuing tokens', async () => {
    (comparePassword as jest.Mock).mockResolvedValue(false);
    await expect(auth.login({ email: user.email, password: 'wrong' }, {})).rejects.toMatchObject({ statusCode: 401 });
    expect(repo.createRefreshToken).not.toHaveBeenCalled();
  });
  it('preserves social login and workspace switching with a pre-existing MFA flag', async () => {
    const social = await auth.loginWithSocialEmail(user.email, {});
    const switched = await auth.switchTenant(user.id, 'tenant-a', {});
    if (!('tokens' in social) || !('tokens' in switched)) throw new Error('Legacy flag unexpectedly activated');
    expect(verifyAccessToken(social.tokens.accessToken)).toMatchObject({ tenantId: 'tenant-a' });
    expect(verifyAccessToken(switched.tokens.accessToken)).toMatchObject({ tenantId: 'tenant-a' });
    expect(repo.createRefreshToken).toHaveBeenCalledTimes(2);
  });
  it('rejects workspace non-members before issuing tokens', async () => {
    await expect(auth.switchTenant(user.id, 'other-tenant', {})).rejects.toMatchObject({ statusCode: 403 });
    expect(repo.createRefreshToken).not.toHaveBeenCalled();
  });
  it.each(['suspended', 'membership', 'tenant', 'ip'])('preserves the %s guard during workspace switching', async (restriction) => {
    if (restriction === 'suspended') user.status = 'SUSPENDED';
    if (restriction === 'membership') user.employees[0].isActive = false;
    if (restriction === 'tenant') user.employees[0].tenant.status = 'SUSPENDED';
    if (restriction === 'ip') ipAllowed.mockRejectedValueOnce(new Error('IP denied'));
    await expect(auth.switchTenant(user.id, 'tenant-a', {})).rejects.toThrow();
    expect(repo.createRefreshToken).not.toHaveBeenCalled();
  });
  it('accepts ordinary session access with a pre-existing MFA flag but blocks sessionless access', async () => {
    expect((await request()).error).toBeUndefined();
    expect((await request({ sessionId: undefined })).error).toMatchObject({ statusCode: 401 });
  });

  function activate() {
    forgetSecurityPolicy(); // a real policy change clears the request cache
    ensure.mockResolvedValue({ mfaActivationId: 'version-a', mfaActivatedAt: new Date(), mfaActivatedBy: 'admin-a', integrations: { securitySettings: { enforce2FA: true, sessionTimeoutMinutes: 5 } } });
    (twoStepService.start as jest.Mock).mockResolvedValue({ twoStepRequired: true, challengeId: 'challenge-a' });
    (twoStepService.consume as jest.Mock).mockResolvedValue({ userId: user.id, tenantId: 'tenant-a', email: user.email, policyVersion: 'version-a' });
  }
  it('requires a challenge for password, social and target-tenant sign-ins only after activation', async () => {
    activate();
    await expect(auth.login({ email: user.email, password: 'correct' }, {})).resolves.toMatchObject({ twoStepRequired: true });
    await expect(auth.loginWithSocialEmail(user.email, {})).resolves.toMatchObject({ twoStepRequired: true });
    await expect(auth.switchTenant(user.id, 'tenant-a', {})).resolves.toMatchObject({ twoStepRequired: true });
    expect(twoStepService.start).toHaveBeenCalledTimes(3);
    expect(twoStepService.start).toHaveBeenCalledWith(user, 'tenant-a', { purpose: 'login', policyVersion: 'version-a' });
    expect(repo.createRefreshToken).not.toHaveBeenCalled();
  });
  it.each([{}, { mfaVersion: 'old-version', twoStepVerifiedAt: initialTime }, { mfaVersion: 'version-a' }, { mfaVersion: 'version-a', twoStepVerifiedAt: initialTime + 1 }])('rejects unverified/stale access and optional context %j', async (claims) => {
    activate();
    expect((await request(claims)).error).toMatchObject({ statusCode: 401 });
    expect((await request(claims, true)).req.user).toBeUndefined();
  });
  it('accepts a verified access token only for its current tenant policy version', async () => {
    activate();
    expect((await request({ mfaVersion: 'version-a', twoStepVerifiedAt: initialTime })).error).toBeUndefined();
  });
  it('issues verified tokens after OTP completion and rechecks the target tenant', async () => {
    activate();
    const result = await auth.verifyTwoStep('challenge-a', '123456', {});
    expect(twoStepService.consume).toHaveBeenCalledWith('challenge-a', '123456', { purpose: 'login' });
    expect(verifyAccessToken(result.tokens.accessToken)).toMatchObject({ tenantId: 'tenant-a', mfaVersion: 'version-a', twoStepVerifiedAt: initialTime, mfaActivationProof: false });
  });
  it.each(['user', 'email', 'membership', 'tenant', 'policy', 'ip'])('rejects OTP completion after %s changes', async (change) => {
    activate();
    if (change === 'user') user.status = 'SUSPENDED';
    if (change === 'email') user.email = 'changed@example.com';
    if (change === 'membership') user.employees[0].isActive = false;
    if (change === 'tenant') user.employees[0].tenant.status = 'SUSPENDED';
    if (change === 'policy') (twoStepService.consume as jest.Mock).mockResolvedValue({ userId: user.id, tenantId: 'tenant-a', email: user.email, policyVersion: 'old-version' });
    if (change === 'ip') ipAllowed.mockRejectedValue(new Error('IP denied'));
    await expect(auth.verifyTwoStep('challenge-a', '123456', {})).rejects.toThrow();
    expect(repo.createRefreshToken).not.toHaveBeenCalled();
  });
  it('binds activation verification to the authenticated user, tenant and session without activating settings', async () => {
    (twoStepService.consume as jest.Mock).mockResolvedValue({ id: 'proof-a', userId: user.id, tenantId: 'tenant-a', email: user.email });
    const context = { userId: user.id, tenantId: 'tenant-a', sessionId: session.id };
    const result = await auth.verifyTwoStep('proof-a', '123456', {}, context);
    expect(twoStepService.consume).toHaveBeenCalledWith('proof-a', '123456', { purpose: 'activation', ...context });
    expect(verifyAccessToken(result.tokens.accessToken)).toMatchObject({ mfaVersion: 'proof-a', mfaActivationProof: true, twoStepVerifiedAt: initialTime });
    expect((await getSecurityPolicy('tenant-a')).enforce2FA).toBe(false);
  });
  it.each([undefined, 'old-version'])('blocks refresh with missing/stale MFA proof %s', async (version) => {
    activate();
    session.token = generateRefreshToken({ ...context, mfaVersion: version, twoStepVerifiedAt: initialTime });
    await expect(auth.refreshToken(session.token, {})).rejects.toMatchObject({ statusCode: 401 });
    expect(repo.createRefreshToken).not.toHaveBeenCalled();
  });
  it('preserves MFA version and original verification time on refresh, not activation privilege', async () => {
    activate();
    session.token = generateRefreshToken({ ...context, mfaVersion: 'version-a', twoStepVerifiedAt: initialTime - 600_000, mfaActivationProof: true });
    const tokens = await auth.refreshToken(session.token, {});
    expect(verifyAccessToken(tokens.accessToken)).toMatchObject({ mfaVersion: 'version-a', twoStepVerifiedAt: initialTime - 600_000, mfaActivationProof: false });
    expect(verifyRefreshToken(tokens.refreshToken)).toMatchObject({ mfaVersion: 'version-a', twoStepVerifiedAt: initialTime - 600_000 });
  });
  it('does not renew during repeated idle polls and expires at the policy boundary', async () => {
    for (let minutes = 0; minutes < 5; minutes++) {
      jest.setSystemTime(initialTime + minutes * 60_000);
      const result = await request();
      expect(result.error).toBeUndefined();
      expect(result.res.locals.sessionExpiresAt.getTime()).toBe(initialTime + 300_000);
    }
    expect(manager.touchSession).not.toHaveBeenCalled();
    expect(db.updateMany).not.toHaveBeenCalled();
    jest.setSystemTime(initialTime + 300_000);
    expect((await request()).error).toMatchObject({ statusCode: 401 });
    expect(session.revokedReason).toBe('SESSION_TIMEOUT');
  });
  it.each(['revoked', 'expired', 'takeover', 'ownership', 'missing'])('preserves the %s access guard', async (reason) => {
    if (reason === 'revoked') session.revokedAt = new Date();
    if (reason === 'expired') session.expiresAt = new Date(Date.now());
    if (reason === 'takeover') session.forceLogoutAt = new Date(Date.now());
    if (reason === 'ownership') session.userId = 'another-user';
    if (reason === 'missing') session = null;
    expect((await request()).error).toMatchObject({ statusCode: 401 });
  });
  it('does not revoke a session renewed by another tab after an expired snapshot was read', async () => {
    manager.getSessionById.mockResolvedValueOnce({ ...session, lastSeenAt: new Date(initialTime - 301_000) });
    db.updateMany.mockResolvedValueOnce({ count: 0 });
    expect((await request()).error).toBeUndefined();
    expect(session.revokedAt).toBeNull();
    expect(db.updateMany.mock.calls[0][0].where).toMatchObject({ lastSeenAt: new Date(initialTime - 301_000), expiresAt: session.expiresAt });
  });
  it('does not grant optional authenticated context to a revoked session', async () => {
    session.revokedAt = new Date();
    const result = await request({}, true);
    expect(result.req.user).toBeUndefined();
    expect(result.error).toBeUndefined();
  });
  it('renews on activity and keeps the next idle poll read-only', async () => {
    jest.setSystemTime(initialTime + 240_000);
    const renewed = await sessions.recordActivity(user.id, 'tenant-a', session.id);
    expect(renewed.expiresAt.getTime()).toBe(initialTime + 540_000);
    expect(session.lastSeenAt.getTime()).toBe(initialTime + 240_000);
    jest.setSystemTime(initialTime + 301_000);
    expect((await request()).error).toBeUndefined();
    expect(db.updateMany).toHaveBeenCalledTimes(1);
  });
  it.each(['idle', 'expired', 'revoked', 'takeover', 'missing'])('cannot renew a %s session', async (reason) => {
    if (reason === 'idle') session.lastSeenAt = new Date(initialTime - 300_000);
    if (reason === 'expired') session.expiresAt = new Date();
    if (reason === 'revoked') session.revokedAt = new Date();
    if (reason === 'takeover') session.forceLogoutAt = new Date();
    if (reason === 'missing') session = null;
    await expect(sessions.recordActivity(user.id, 'tenant-a', 'session-a')).rejects.toMatchObject({ statusCode: 401 });
    expect(db.updateMany).not.toHaveBeenCalled();
  });
  it('rejects tenant substitution during renewal', async () => {
    await expect(sessions.recordActivity(user.id, 'tenant-b', session.id)).rejects.toMatchObject({ statusCode: 401 });
    expect(db.updateMany).not.toHaveBeenCalled();
  });
  it('rechecks revocation when an activity update loses the race', async () => {
    db.updateMany.mockImplementationOnce(async () => { session.revokedAt = new Date(); return { count: 0 }; });
    await expect(sessions.recordActivity(user.id, 'tenant-a', session.id)).rejects.toMatchObject({ statusCode: 401 });
    expect(db.updateMany).toHaveBeenCalledTimes(1);
  });
  it.each(['idle', 'takeover', 'suspended', 'revoked', 'expired'])('prevents refresh bypass for %s sessions', async (reason) => {
    if (reason === 'idle') session.lastSeenAt = new Date(initialTime - 300_000);
    if (reason === 'takeover') session.forceLogoutAt = new Date(initialTime + 30_000);
    if (reason === 'suspended') user.status = 'SUSPENDED';
    if (reason === 'revoked') session.revokedAt = new Date();
    if (reason === 'expired') session.expiresAt = new Date();
    await expect(auth.refreshToken(session.token, {})).rejects.toMatchObject({ statusCode: 401 });
    expect(repo.createRefreshToken).not.toHaveBeenCalled();
  });
  it('preserves tenant binding and idle deadline when rotating tokens with a pre-existing MFA flag', async () => {
    jest.setSystemTime(initialTime + 60_000);
    const tokens = await auth.refreshToken(session.token, {});
    expect(verifyAccessToken(tokens.accessToken)).toMatchObject({ tenantId: 'tenant-a' });
    expect(verifyRefreshToken(tokens.refreshToken)).toMatchObject({ tenantId: 'tenant-a' });
    expect(repo.createRefreshToken.mock.calls[0][0]).toMatchObject({ lastSeenAt: new Date(initialTime), expiresAt: new Date(initialTime + 300_000) });
    expect(repo.revokeRefreshToken).toHaveBeenCalledWith(session.token, tokens.refreshToken);
  });
});
