type NotificationCategorySource = { category?: string; type?: string; actionUrl?: string };

export function notificationCategory(source: NotificationCategorySource): string {
  if (source.category) return source.category;
  const path = source.actionUrl?.replace(/^\/demo(?=\/)/, "") || "";
  if (/^\/(invoice|invoices|payments|quotes|expenses)(\/|\?|$)/.test(path)) return "finance";
  if (/^\/(projects|client-list|clients|leads)(\/|\?|$)/.test(path)) return "crm";
  if (/^\/(employees|users|roles|chats)(\/|\?|$)/.test(path)) return "team";
  if (/^\/settings(\/|\?|$)/.test(path) || source.type?.toLowerCase() === "system") return "system";
  return "general";
}

export function matchesNotificationCategory(source: NotificationCategorySource, filter: string): boolean {
  if (filter === "all") return true;
  const path = source.actionUrl?.replace(/^\/demo(?=\/)/, "") || "";
  if (filter === "projects") return /^\/projects(\/|\?|$)/.test(path);
  if (filter === "clients") return /^\/(client-list|clients)(\/|\?|$)/.test(path);
  if (filter === "meetings") return /^\/(calendar|bookings)(\/|\?|$)/.test(path) || source.type?.toLowerCase() === "calendar";
  return notificationCategory(source) === filter;
}
