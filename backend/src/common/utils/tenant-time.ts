import { prisma } from '../../config/database';

/**
 * Scheduling in the workspace's own timezone (Settings -> General), so an
 * automation that books "9 AM next business day" means 9 AM where the
 * roofer works, not 9 AM wherever the server happens to run.
 */

export const DEFAULT_TENANT_TIMEZONE = 'America/Toronto';

export function isValidTimeZone(timeZone: string | null | undefined): timeZone is string {
    if (!timeZone) return false;
    try {
        new Intl.DateTimeFormat('en-US', { timeZone });
        return true;
    } catch {
        return false;
    }
}

export async function getTenantTimezone(tenantId: string): Promise<string> {
    try {
        const record = await prisma.tenantSettings.findUnique({ where: { tenantId }, select: { timezone: true } });
        return isValidTimeZone(record?.timezone) ? record!.timezone : DEFAULT_TENANT_TIMEZONE;
    } catch {
        return DEFAULT_TENANT_TIMEZONE;
    }
}

export interface ZonedParts {
    year: number;
    month: number; // 1-12
    day: number;
    hour: number;
    minute: number;
    weekday: number; // 0 = Sunday
}

const WEEKDAYS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** Wall-clock parts of `date` in `timeZone`. */
export function zonedParts(date: Date, timeZone: string): ZonedParts {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone, hourCycle: 'h23', weekday: 'short',
        year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }).formatToParts(date);
    const get = (type: string) => parts.find((p) => p.type === type)?.value || '0';
    return {
        year: Number(get('year')),
        month: Number(get('month')),
        day: Number(get('day')),
        hour: Number(get('hour')) % 24,
        minute: Number(get('minute')),
        weekday: WEEKDAYS[get('weekday')] ?? 0,
    };
}

/** The instant at which the wall clock in `timeZone` shows the given local date/time. */
export function zonedTimeToUtc(timeZone: string, year: number, month: number, day: number, hour = 0, minute = 0): Date {
    const target = Date.UTC(year, month - 1, day, hour, minute);
    let guess = target;
    // Two passes settle the offset, including across DST changes.
    for (let i = 0; i < 2; i += 1) {
        const p = zonedParts(new Date(guess), timeZone);
        const shown = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
        guess += target - shown;
    }
    return new Date(guess);
}

function addLocalDays(parts: ZonedParts, days: number): { year: number; month: number; day: number; weekday: number } {
    const d = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days));
    return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), weekday: d.getUTCDay() };
}

/**
 * `businessDays` business days after today (Mon-Fri), at `hour:minute`
 * local time in `timeZone`.
 */
export function businessDayAt(now: Date, timeZone: string, businessDays: number, hour: number, minute = 0): Date {
    const today = zonedParts(now, timeZone);
    let offset = 0;
    let counted = 0;
    let day = addLocalDays(today, 0);
    while (counted < businessDays) {
        offset += 1;
        day = addLocalDays(today, offset);
        if (day.weekday !== 0 && day.weekday !== 6) counted += 1;
    }
    return zonedTimeToUtc(timeZone, day.year, day.month, day.day, hour, minute);
}

/**
 * New-lead follow-up slot: two hours from now on the hour, kept inside
 * 8 AM-4 PM local time (after 4 PM -> next day 9 AM, before 8 AM -> 9 AM).
 */
export function leadFollowUpStart(now: Date, timeZone: string): Date {
    const local = zonedParts(now, timeZone);
    if (local.hour >= 16) {
        const next = addLocalDays(local, 1);
        return zonedTimeToUtc(timeZone, next.year, next.month, next.day, 9, 0);
    }
    if (local.hour < 8) {
        return zonedTimeToUtc(timeZone, local.year, local.month, local.day, 9, 0);
    }
    return zonedTimeToUtc(timeZone, local.year, local.month, local.day, local.hour + 2, 0);
}

/**
 * `days` calendar days after today, moved forward to Monday if that lands
 * on a weekend, at `hour:minute` local time in `timeZone`.
 */
export function calendarDayAt(now: Date, timeZone: string, days: number, hour: number, minute = 0): Date {
    const today = zonedParts(now, timeZone);
    let offset = Math.max(0, Math.round(days));
    let day = addLocalDays(today, offset);
    while (day.weekday === 0 || day.weekday === 6) {
        offset += 1;
        day = addLocalDays(today, offset);
    }
    return zonedTimeToUtc(timeZone, day.year, day.month, day.day, hour, minute);
}

/** Workspace-time slot: `days` calendar days out, on a weekday, at `hour:minute` there. */
export async function tenantSlot(tenantId: string, days: number, hour: number, minute = 0): Promise<Date> {
    return calendarDayAt(new Date(), await getTenantTimezone(tenantId), days, hour, minute);
}
