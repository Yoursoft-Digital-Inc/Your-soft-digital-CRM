// Attendance instants stay in UTC; calendar keys and clocks use the tenant's IANA timezone.
export const DEFAULT_ATTENDANCE_TIME_ZONE = 'UTC';

export function attendanceTimeZone(value?: string | null): string {
  if (!value) return DEFAULT_ATTENDANCE_TIME_ZONE;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value }).format(0);
    return value;
  } catch {
    return DEFAULT_ATTENDANCE_TIME_ZONE;
  }
}

const formatters = new Map<string, Intl.DateTimeFormat>();
function parts(value: Date, timeZone: string) {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone, calendar: 'gregory', numberingSystem: 'latn', hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    formatters.set(timeZone, formatter);
  }
  return Object.fromEntries(formatter.formatToParts(value).map(part => [part.type, part.value]));
}

export function attendanceDateKey(value: Date, timeZone: string): string {
  const p = parts(value, timeZone);
  return `${p.year}-${p.month}-${p.day}`;
}

export function attendanceMinutesSinceMidnight(value: Date, timeZone: string): number {
  const p = parts(value, timeZone);
  return Number(p.hour) * 60 + Number(p.minute);
}

export function isAttendanceCalendarDay(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value)
    && Number.isFinite(Date.parse(`${value}T00:00:00Z`))
    && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}

export function addAttendanceDays(day: string, count: number): string {
  if (!isAttendanceCalendarDay(day)) throw new RangeError('Invalid attendance calendar date');
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

export function attendanceDayStart(day: string, timeZone: string): Date {
  if (!isAttendanceCalendarDay(day)) throw new RangeError('Invalid attendance calendar date');
  const anchor = Date.parse(`${day}T00:00:00Z`);
  let low = anchor - 36 * 3_600_000;
  let high = anchor + 36 * 3_600_000;
  // Find the first instant of the calendar day, including DST midnight transitions.
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (attendanceDateKey(new Date(middle), timeZone) < day) low = middle + 1;
    else high = middle;
  }
  const result = new Date(low);
  if (attendanceDateKey(result, timeZone) !== day) throw new RangeError('This calendar date does not exist in the attendance timezone');
  return result;
}

export function attendanceDayEnd(day: string, timeZone: string): Date {
  return new Date(attendanceDayStart(addAttendanceDays(day, 1), timeZone).getTime() - 1);
}

export function isAttendanceWeekend(day: string): boolean {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  return weekday === 0 || weekday === 6;
}

export function attendanceWallTimeToInstant(day: string, time: string, timeZone: string, original?: Date): Date {
  if (!isAttendanceCalendarDay(day) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    throw new RangeError('Invalid attendance date or time');
  }
  const matches = (date: Date) => attendanceDateKey(date, timeZone) === day
    && formatAttendanceDate(date, 'HH:mm', timeZone) === time;
  // Preserve seconds and the original offset when editing a repeated fall-back clock time.
  if (original && matches(original)) return original;
  const wall = Date.parse(`${day}T${time}:00Z`);
  const candidates = new Set<number>();
  for (const hours of [-36, -12, 0, 12, 36]) {
    const sample = new Date(wall + hours * 3_600_000);
    const p = parts(sample, timeZone);
    const offset = Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`) - sample.getTime();
    const candidate = wall - offset;
    if (matches(new Date(candidate))) candidates.add(candidate);
  }
  if (!candidates.size) throw new RangeError('This local time does not exist in the attendance timezone');
  // Newly selected repeated times use the earlier occurrence; unchanged values retain their offset above.
  return new Date(Math.min(...candidates));
}

type AttendanceDateFormat = 'yyyy-MM-dd' | 'HH:mm' | 'HH:mm:ss' | 'h:mm a'
  | 'MMM d' | 'MMM d, yyyy' | 'MMM d, yyyy h:mm a' | 'yyyy-MM-dd HH:mm:ss' | 'EEEE, MMMM d, yyyy';

export function formatAttendanceDate(value: Date, pattern: AttendanceDateFormat, timeZone: string): string {
  const p = parts(value, timeZone);
  const date = `${p.year}-${p.month}-${p.day}`;
  const clock = `${p.hour}:${p.minute}`;
  if (pattern === 'yyyy-MM-dd') return date;
  if (pattern === 'HH:mm') return clock;
  if (pattern === 'HH:mm:ss') return `${clock}:${p.second}`;
  if (pattern === 'yyyy-MM-dd HH:mm:ss') return `${date} ${clock}:${p.second}`;
  const shortClock = `${Number(p.hour) % 12 || 12}:${p.minute} ${Number(p.hour) >= 12 ? 'PM' : 'AM'}`;
  if (pattern === 'h:mm a') return shortClock;
  const options: Intl.DateTimeFormatOptions = pattern === 'EEEE, MMMM d, yyyy'
    ? { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }
    : { month: 'short', day: 'numeric', ...(pattern !== 'MMM d' ? { year: 'numeric' } : {}) };
  const label = new Intl.DateTimeFormat('en-US', { ...options, timeZone }).format(value);
  return pattern === 'MMM d, yyyy h:mm a' ? `${label} ${shortClock}` : label;
}
