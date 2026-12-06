import { settingsRepository } from './settings.repository';
import { DEFAULT_SECURITY_SETTINGS } from './settings.constants';
import { cachedSecurityPolicy } from './security-policy-cache';

export type SecurityPolicy = { enforce2FA: boolean; mfaVersion?: string; sessionTimeoutMinutes: number };

/** The tenant's security policy as a request-time check sees it: shared for a few
 * seconds across concurrent requests. Sign-in and policy changes use getSecurityPolicy. */
export function getRequestSecurityPolicy(tenantId: string): Promise<SecurityPolicy> {
  return cachedSecurityPolicy(tenantId, () => getSecurityPolicy(tenantId));
}

/** The tenant's stored security policy, read fresh. */
export async function getSecurityPolicy(tenantId: string): Promise<SecurityPolicy> {
  const settings = await settingsRepository.ensure(tenantId);
  const integrations = settings.integrations as Record<string, unknown> | null;
  const raw = (integrations?.securitySettings || {}) as Record<string, unknown>;
  const minutes = Number(raw.sessionTimeoutMinutes);
  return {
    enforce2FA: Boolean(settings.mfaActivationId && settings.mfaActivatedAt && settings.mfaActivatedBy),
    mfaVersion: settings.mfaActivationId || undefined,
    sessionTimeoutMinutes: Number.isInteger(minutes) && minutes >= 5 && minutes <= 1440
      ? minutes : DEFAULT_SECURITY_SETTINGS.sessionTimeoutMinutes,
  };
}

export function hasMfaProof(policy: { enforce2FA: boolean; mfaVersion?: string }, token: { mfaVersion?: string; twoStepVerifiedAt?: number }) {
  return !policy.enforce2FA || (token.mfaVersion === policy.mfaVersion &&
    typeof token.twoStepVerifiedAt === 'number' && Number.isFinite(token.twoStepVerifiedAt) &&
    token.twoStepVerifiedAt > 0 && token.twoStepVerifiedAt <= Date.now());
}

export function sessionDeadline(session: { expiresAt: Date; lastSeenAt?: Date | null; createdAt: Date }, minutes: number): Date {
  return new Date(Math.min(session.expiresAt.getTime(), (session.lastSeenAt || session.createdAt).getTime() + minutes * 60_000));
}
