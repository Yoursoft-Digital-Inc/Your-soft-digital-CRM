import { getChatPresence, presenceSessionsSelect, PresenceSession } from '../../src/modules/chat/chat-presence';
import { toParticipantResponseDto, ParticipantWithEmployee } from '../../src/modules/chat/chat.dto';

const now = new Date('2026-09-26T12:00:00Z').getTime();
const session = (minutes: number, changes: Partial<PresenceSession> = {}): PresenceSession => ({
  lastSeenAt: new Date(now - minutes * 60_000), expiresAt: new Date(now + 60_000), revokedAt: null, forceLogoutAt: null, ...changes,
});

describe('TK-0144 activity-based chat presence', () => {
  it.each([[0, 'online'], [4, 'online'], [10, 'away'], [61, 'offline']] as const)('uses activity %s minutes ago', (minutes, status) => {
    expect(getChatPresence([session(minutes)], true, now)).toEqual({ status, lastSeen: session(minutes).lastSeenAt });
  });
  it.each([
    { revokedAt: new Date(now - 1) },
    { expiresAt: new Date(now - 1) },
    { forceLogoutAt: new Date(now - 1) },
  ])('does not mark an ended session online: %s', (changes) => {
    expect(getChatPresence([session(0, changes)], true, now).status).toBe('offline');
  });
  it('supports multiple sessions, disabled staff, missing and future timestamps', () => {
    expect(getChatPresence([session(30), session(1)], true, now).status).toBe('online');
    expect(getChatPresence([session(1)], false, now).status).toBe('offline');
    expect(getChatPresence([], true, now)).toEqual({ status: 'offline', lastSeen: null });
    expect(getChatPresence([session(-5)], true, now).lastSeen).toEqual(new Date(now));
  });
  it('does not select credentials or expose session details in participant DTOs', () => {
    expect(Object.keys(presenceSessionsSelect.select).sort()).toEqual(['expiresAt', 'forceLogoutAt', 'lastSeenAt', 'revokedAt']);
    const participant = { employeeId: 'e', employee: { isActive: true, user: { id: 'u', firstName: 'Test', email: 'test@example.test', lastLoginAt: new Date(), refreshTokens: [] } } } as unknown as ParticipantWithEmployee;
    const result = toParticipantResponseDto(participant);
    expect(result.status).toBe('offline');
    expect(result.lastSeen).toBeNull();
    expect(result).not.toHaveProperty('refreshTokens');
  });
});
