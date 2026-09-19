import { settingsRepository } from './settings.repository';
import { DEFAULT_SECURITY_SETTINGS } from './settings.constants';

export async function getSecurityPolicy(tenantId: string) {
  const settings = await settingsRepository.ensure(tenantId);
  const integrations = settings.integrations as Record<string, unknown> | null;
  const raw = (integrations?.securitySettings || {}) as Record<string, unknown>;
  const minutes = Number(raw.sessionTimeoutMinutes);
  return {
    sessionTimeoutMinutes: Number.isInteger(minutes) && minutes >= 5 && minutes <= 1440
      ? minutes : DEFAULT_SECURITY_SETTINGS.sessionTimeoutMinutes,
  };
}

export function sessionDeadline(session: { expiresAt: Date; lastSeenAt?: Date | null; createdAt: Date }, minutes: number): Date {
  return new Date(Math.min(session.expiresAt.getTime(), (session.lastSeenAt || session.createdAt).getTime() + minutes * 60_000));
}
