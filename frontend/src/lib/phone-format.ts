/**
 * One display format for North American phone numbers across lists and cards:
 * "4165550914", "+14165550914" and "416-555-0914" all read "(416) 555-0914".
 * Anything else (international, extensions, partial input) is shown as stored.
 */
export function formatPhoneDisplay(raw: string | null | undefined): string {
  const value = (raw ?? "").trim();
  if (!value) return "";
  if (/[a-z]/i.test(value)) return value;
  const digits = value.replace(/\D/g, "");
  const national = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits.length === 10 ? digits : "";
  if (!national || (value.startsWith("+") && !value.startsWith("+1"))) return value;
  return `(${national.slice(0, 3)}) ${national.slice(3, 6)}-${national.slice(6)}`;
}
