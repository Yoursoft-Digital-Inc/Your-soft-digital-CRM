export function isValidTicketPageUrl(value: string): boolean {
  if (!value.trim() || value.trim().length > 2048) return false;
  try {
    const url = new URL(value.trim());
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password;
  } catch { return false; }
}
