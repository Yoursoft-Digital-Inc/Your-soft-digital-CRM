/**
 * Start downloading a page's code when the pointer rests on (or keyboard focus
 * reaches) its menu link, so the click shows the page without waiting for the
 * chunk. Same modules as the lazy routes in App.tsx, so the bundler serves the
 * very same chunk. Demo paths (`/demo/...`) map to the same pages.
 */
const ROUTE_IMPORTERS: Record<string, () => Promise<unknown>> = {
  "/dashboard": () => import("@/pages/Index"),
  "/tasks": () => import("@/pages/Tasks"),
  "/leads": () => import("@/pages/Leads/AllLeads"),
  "/kanban": () => import("@/pages/Kanban"),
  "/projects": () => import("@/pages/Projects"),
  "/contacts": () => import("@/pages/ClientContactList"),
  "/client-list": () => import("@/pages/ClientList"),
  "/letterbox": () => import("@/pages/LetterBoxPage"),
  "/filemanager": () => import("@/pages/FileManager"),
  "/chats": () => import("@/pages/Chat"),
  "/calendar": () => import("@/pages/Calendar"),
  "/invoice": () => import("@/pages/Invoice"),
  "/payments": () => import("@/pages/Payments"),
  "/quotes": () => import("@/pages/Quotes"),
  "/roof-estimator": () => import("@/pages/RoofEstimator"),
  "/inspections": () => import("@/pages/Inspections/InspectionList"),
  "/notifications": () => import("@/pages/Notifications"),
  "/users": () => import("@/pages/Users"),
  "/employees": () => import("@/pages/employees/AllEmployees"),
  "/reports": () => import("@/pages/reports/ReportsPage"),
  "/analytics": () => import("@/pages/analytics/AnalyticsPage"),
  "/settings": () => import("@/pages/settings/SettingsPage"),
  "/help": () => import("@/pages/HelpCenter"),
};

const started = new Set<string>();

export function prefetchRoute(path: string): void {
  const segments = path.split(/[?#]/)[0].split("/").filter(Boolean);
  if (segments[0] === "demo") segments.shift();
  const base = `/${segments[0] || "dashboard"}`;
  const importer = ROUTE_IMPORTERS[base];
  if (!importer || started.has(base)) return;
  started.add(base);
  importer().catch(() => started.delete(base));
}

/** Props for a menu link: prefetch on hover or keyboard focus. */
export const prefetchProps = (path: string) => ({
  onPointerEnter: () => prefetchRoute(path),
  onFocus: () => prefetchRoute(path),
});
