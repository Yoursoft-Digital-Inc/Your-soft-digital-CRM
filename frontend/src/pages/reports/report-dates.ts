// Date range helpers shared by the report pages.

// ─── Date preset helpers ────────────────────────────────────────────────────────

export type DatePreset = "7d" | "30d" | "90d" | "1y" | "all" | "custom";

export const presets: { value: DatePreset; label: string }[] = [
  { value: "all", label: "All time" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "1y", label: "Last year" },
  { value: "custom", label: "Custom" },
];

// Day bounds are taken in the user's own timezone and sent as full ISO
// timestamps; splitting toISOString() used the UTC date, so "today" was left
// out for anyone east of UTC early in the day.
function localDayStart(date: Date): string {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

function localDayEnd(date: Date): string {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d.toISOString();
}

/** "YYYY-MM-DD" from a date input, read as a local calendar day. */
function parseLocalDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function getDateRange(preset: DatePreset): { dateFrom?: string; dateTo?: string } {
  if (preset === "all") return {};
  const now = new Date();
  const from = new Date();
  if (preset === "7d") from.setDate(now.getDate() - 6);
  else if (preset === "30d") from.setDate(now.getDate() - 29);
  else if (preset === "90d") from.setDate(now.getDate() - 89);
  else if (preset === "1y") from.setFullYear(now.getFullYear() - 1);
  return { dateFrom: localDayStart(from), dateTo: localDayEnd(now) };
}

export function getCustomRange(fromValue: string, toValue: string): { dateFrom?: string; dateTo?: string } {
  let from = parseLocalDate(fromValue);
  let to = parseLocalDate(toValue);
  if (from && to && from > to) [from, to] = [to, from];
  return { dateFrom: from ? localDayStart(from) : undefined, dateTo: to ? localDayEnd(to) : undefined };
}

/** Today's date as YYYY-MM-DD in the user's own timezone, for export file names. */
export function localDateStamp(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
