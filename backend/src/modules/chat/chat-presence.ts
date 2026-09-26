export interface PresenceSession {
    lastSeenAt: Date;
    expiresAt: Date;
    revokedAt: Date | null;
    forceLogoutAt: Date | null;
}

// Never select tokens, IP addresses or device data for the chat directory.
export const presenceSessionsSelect = {
    select: { lastSeenAt: true, expiresAt: true, revokedAt: true, forceLogoutAt: true },
    orderBy: { lastSeenAt: 'desc' as const },
};

export function getChatPresence(
    sessions: PresenceSession[] = [],
    isActive = true,
    now = Date.now(),
): { status: 'online' | 'away' | 'offline'; lastSeen: Date | null } {
    const valid = sessions.filter((session) => Number.isFinite(new Date(session.lastSeenAt).getTime()));
    const latest = valid.reduce<Date | null>((last, session) =>
        !last || new Date(session.lastSeenAt) > last ? new Date(session.lastSeenAt) : last, null);
    const lastSeen = latest ? new Date(Math.min(latest.getTime(), now)) : null;
    const live = valid.filter((session) => !session.revokedAt
        && new Date(session.expiresAt).getTime() > now
        && (!session.forceLogoutAt || new Date(session.forceLogoutAt).getTime() > now));
    const elapsed = live.length ? Math.min(...live.map((session) => Math.max(0, now - new Date(session.lastSeenAt).getTime()))) : Infinity;
    return {
        status: !isActive ? 'offline' : elapsed <= 5 * 60_000 ? 'online' : elapsed <= 60 * 60_000 ? 'away' : 'offline',
        lastSeen,
    };
}
