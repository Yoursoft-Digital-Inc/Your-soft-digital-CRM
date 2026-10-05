import { format } from "date-fns";

export const calendarInputDate = (date: Date): string => format(date, "yyyy-MM-dd");

export function calendarRangeError(start: Date, end: Date): string | null {
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) return "Enter a valid start and end date.";
  if (end <= start) return "The event must end after it starts.";
  return null;
}
