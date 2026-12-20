// Workspace navigation for the roofing CRM: every module, the group it belongs
// to, and the feature / permission checks that decide whether a user sees it.
// The menu and access rules are the ones the old components/Sidebar.tsx used.
// Groups drive the Planora shell: one rail icon per group, the group's modules
// as tabs in the top bar.
import {
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  CalendarOff,
  CheckSquare,
  ClipboardCheck,
  Clock,
  Contact,
  FileText,
  FolderKanban,
  FolderOpen,
  HardHat,
  HelpCircle,
  LayoutDashboard,
  LayoutGrid,
  LifeBuoy,
  Mail,
  Megaphone,
  MessageCircle,
  MessageSquare,
  PieChart,
  Plug,
  Receipt,
  Settings,
  Shield,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  UserCog,
  Users,
  UsersRound,
  Wallet,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import { hasModulePermission, hasPermissionCode, type PermissionAction } from "@/lib/access-control";
import type { FeatureId } from "@/lib/enabled-features";

export type NavBadgeColor = "teal" | "gold" | "red" | "blue";

export interface NavItem {
  title: string;
  icon: LucideIcon;
  path: string;
  featureId?: FeatureId | FeatureId[];
  permissionModule?: string | string[];
  permissionCodes?: readonly string[];
  permissionAction?: PermissionAction;
  adminOnly?: boolean;
  badge?: string | number;
  badgeColor?: NavBadgeColor;
  isNew?: boolean;
}

export type NavGroupId =
  | "home"
  | "crm"
  | "jobs"
  | "finance"
  | "field"
  | "communication"
  | "team"
  | "analytics"
  | "settings";

export interface NavGroup {
  id: NavGroupId;
  title: string;
  icon: LucideIcon;
  items: NavItem[];
}

export interface NavRuntimeMetaEntry {
  badge?: string | number;
  badgeColor?: NavBadgeColor;
  isNew?: boolean;
}

export type NavRuntimeMeta = Record<string, NavRuntimeMetaEntry>;

/** Paths whose live counts are fetched by the navigation provider. */
export const NAV_META_KEYS = {
  tasks: "/tasks",
  pipeline: "/leads/pipeline",
  letterbox: "/letterbox",
  chats: "/chats",
  tickets: "/support/tickets",
  notifications: "/notifications",
  leaveRequests: "/employees/leave-requests",
} as const;

// ============================================
// NAVIGATION CONFIGURATION
// ============================================

export const NAV_GROUPS: NavGroup[] = [
  {
    id: "home",
    title: "Home",
    icon: LayoutGrid,
    items: [
      { title: "Dashboard", icon: LayoutDashboard, path: "/dashboard", permissionModule: "dashboard" },
      { title: "Calendar", icon: Calendar, path: "/calendar", featureId: "calendar", permissionModule: "calendar" },
      { title: "Tasks", icon: CheckSquare, path: "/tasks", featureId: "tasks", permissionModule: "tasks" },
    ],
  },
  {
    id: "crm",
    title: "CRM",
    icon: Users,
    items: [
      { title: "All Leads", icon: Target, path: "/leads", featureId: "leads", permissionModule: "leads" },
      { title: "Pipeline", icon: Workflow, path: "/leads/pipeline", featureId: "leads", permissionModule: "leads" },
      { title: "Lead Sources", icon: Megaphone, path: "/leads/sources", featureId: "leads", permissionModule: ["leads", "lead-sources"] },
      { title: "Clients", icon: Building2, path: "/client-list", featureId: "clients", permissionModule: "clients" },
      { title: "Contacts", icon: Contact, path: "/contacts", featureId: "clients", permissionModule: ["clients", "contacts"] },
      { title: "Client Groups", icon: UsersRound, path: "/clients/groups", featureId: "clients", permissionModule: "groups" },
    ],
  },
  {
    id: "jobs",
    title: "Jobs",
    icon: Briefcase,
    items: [
      { title: "Active Jobs", icon: Briefcase, path: "/projects/active", featureId: "projects", permissionModule: "projects" },
      { title: "Archived", icon: FolderOpen, path: "/projects/archived", featureId: "projects", permissionModule: "projects" },
      { title: "Templates", icon: FileText, path: "/projects/templates", featureId: "projects", permissionModule: "projects" },
      { title: "Kanban Board", icon: FolderKanban, path: "/kanban", featureId: "kanban", permissionModule: "projects" },
      { title: "File Manager", icon: FolderOpen, path: "/filemanager", featureId: "files", permissionModule: "files" },
    ],
  },
  {
    id: "finance",
    title: "Finance",
    icon: Wallet,
    items: [
      { title: "Invoices", icon: Receipt, path: "/invoice", featureId: "finance", permissionModule: "invoices" },
      { title: "Estimates", icon: FileText, path: "/quotes", featureId: "finance", permissionModule: "quotes" },
      { title: "Proposals", icon: FileText, path: "/proposals", featureId: "finance", permissionModule: "quotes" },
      { title: "Payments", icon: Wallet, path: "/payments", featureId: "finance", permissionModule: "invoices" },
    ],
  },
  {
    id: "field",
    title: "Business",
    icon: HardHat,
    items: [
      { title: "AI Roof Estimator", icon: Sparkles, path: "/roof-estimator", featureId: "roofEstimator", permissionModule: "roof-estimator" },
      { title: "Inspections", icon: ClipboardCheck, path: "/inspections", featureId: "leads", permissionModule: "leads" },
      { title: "Insurance Claims", icon: ShieldCheck, path: "/insurance-claims", featureId: "leads", permissionModule: "leads" },
    ],
  },
  {
    id: "communication",
    title: "Communication",
    icon: MessageCircle,
    items: [
      { title: "Zodo Mail", icon: Mail, path: "/letterbox", featureId: "letterbox", permissionModule: "emails" },
      { title: "Chats", icon: MessageSquare, path: "/chats", featureId: "chat", permissionModule: "chat" },
      { title: "Tickets", icon: LifeBuoy, path: "/support/tickets", featureId: "support", permissionModule: "support" },
      { title: "Knowledge Base", icon: BookOpen, path: "/support/knowledge-base", featureId: "support", permissionModule: "support" },
      { title: "FAQ", icon: HelpCircle, path: "/support/faq", featureId: "support", permissionModule: "support" },
      { title: "Notifications", icon: Bell, path: "/notifications", featureId: "letterbox", permissionModule: "notifications" },
    ],
  },
  {
    id: "team",
    title: "Team",
    icon: UserCog,
    items: [
      { title: "Employees", icon: UserCog, path: "/employees", featureId: "team", permissionModule: "employees" },
      { title: "Departments", icon: Building2, path: "/employees/departments", featureId: "team", permissionModule: "employees", isNew: true },
      { title: "Attendance", icon: Clock, path: "/employees/attendance", featureId: "team" },
      { title: "Leave Requests", icon: CalendarOff, path: "/employees/leave-requests", featureId: "team" },
      { title: "Users", icon: Users, path: "/users", featureId: "team", permissionModule: "users" },
      { title: "Roles & Permissions", icon: Shield, path: "/roles", featureId: "team", permissionModule: "roles" },
    ],
  },
  {
    id: "analytics",
    title: "Analytics",
    icon: PieChart,
    items: [
      { title: "Reports", icon: BarChart3, path: "/reports", featureId: "reports", permissionModule: "analytics" },
      { title: "Analytics", icon: TrendingUp, path: "/analytics", featureId: "analytics", permissionModule: "analytics" },
    ],
  },
  {
    id: "settings",
    title: "Settings",
    icon: Settings,
    items: [
      { title: "Settings", icon: Settings, path: "/settings/general", permissionModule: "settings" },
      { title: "Integrations", icon: Plug, path: "/workspace/integrations", permissionModule: "settings" },
      { title: "Help Center", icon: HelpCircle, path: "/help" },
    ],
  },
];

// ============================================
// ACCESS FILTERING (same rules as the old Sidebar)
// ============================================

export const hasFeatureAccess = (
  required: FeatureId | FeatureId[] | undefined,
  enabled: Set<FeatureId>,
): boolean => {
  if (!required) return true;
  const list = Array.isArray(required) ? required : [required];
  return list.some((feature) => enabled.has(feature));
};

/**
 * Permission check for a module. `enabledTenantModules` is accepted for
 * signature parity with the shared shell; the roofing backend has no tenant
 * module gating, so it is ignored.
 */
export const hasNavigationAccess = (
  item: Pick<NavItem, "permissionModule" | "permissionCodes" | "permissionAction">,
  userPermissions: string[] | null,
  isOwnerOrAdmin: boolean,
  _enabledTenantModules?: unknown,
): boolean => {
  if (item.permissionCodes?.length) {
    return item.permissionCodes.some((code) => hasPermissionCode(code, userPermissions, isOwnerOrAdmin));
  }
  return hasModulePermission(item.permissionModule, userPermissions, isOwnerOrAdmin, item.permissionAction);
};

export interface NavAccessContext {
  enabledFeatures: Set<FeatureId>;
  enabledTenantModules?: unknown;
  userPermissions: string[] | null;
  isOwnerOrAdmin: boolean;
  /** Demo workspace: every module is shown, as in the old sidebar. */
  demoMode?: boolean;
}

export const canSeeNavItem = (item: NavItem, access: NavAccessContext): boolean => {
  if (access.demoMode) return true;
  if (!hasFeatureAccess(item.featureId, access.enabledFeatures)) return false;
  if (!access.isOwnerOrAdmin && item.adminOnly) return false;
  return hasNavigationAccess(item, access.userPermissions, access.isOwnerOrAdmin);
};

const applyRuntimeMeta = (item: NavItem, runtimeMeta: NavRuntimeMeta): NavItem => {
  const meta = runtimeMeta[item.path];
  return meta ? { ...item, ...meta } : item;
};

/** Groups and modules the user may open, with live badges applied. Empty groups are dropped. */
export function getVisibleNavGroups(
  access: NavAccessContext,
  runtimeMeta: NavRuntimeMeta = {},
  groups: NavGroup[] = NAV_GROUPS,
): NavGroup[] {
  return groups
    .map((group) => ({
      ...group,
      items: group.items
        .filter((item) => canSeeNavItem(item, access))
        .map((item) => applyRuntimeMeta(item, runtimeMeta)),
    }))
    .filter((group) => group.items.length > 0);
}

// ============================================
// DEMO WORKSPACE PATHS
// ============================================

/** `/demo/leads` → `/leads`, `/demo` → `/dashboard`. Non-demo paths are returned unchanged. */
export function fromDemoPath(pathname: string): string {
  if (pathname === "/demo" || pathname === "/demo/") return "/dashboard";
  if (pathname.startsWith("/demo/")) return pathname.slice("/demo".length);
  return pathname;
}

/** The demo workspace URL for a module path (same mapping as the old sidebar). */
export function toDemoPath(path: string): string {
  if (!path || path === "/dashboard") return "/demo";
  if (path === "/integrations") return "/demo/workspace/integrations";
  return `/demo${path}`;
}

// ============================================
// ROUTE MATCHING
// ============================================

const matchesPath = (pathname: string, path: string) =>
  pathname === path || pathname.startsWith(`${path}/`);

/** Routes that live outside a module's own path but belong to its group. */
const ROUTE_ALIASES: Array<{ prefix: string; path: string }> = [
  { prefix: "/employees/all", path: "/employees" },
  { prefix: "/settings", path: "/settings/general" },
  { prefix: "/integrations", path: "/workspace/integrations" },
  { prefix: "/lead-sources", path: "/leads/sources" },
  { prefix: "/client-contact-list", path: "/contacts" },
  { prefix: "/projects", path: "/projects/active" },
  { prefix: "/jobs", path: "/projects/active" },
  { prefix: "/crm", path: "/client-list" },
  { prefix: "/expenses", path: "/payments" },
  { prefix: "/construction-estimator", path: "/roof-estimator" },
  { prefix: "/time-tracking", path: "/kanban" },
];

/**
 * The module (and its group) a pathname belongs to, by the longest matching
 * module path. `/leads/pipeline` → Pipeline, `/leads/42` → All Leads.
 * Demo paths (`/demo/...`) are matched as their workspace equivalents.
 */
export function findActiveNav(
  rawPathname: string,
  groups: NavGroup[],
): { group: NavGroup; item: NavItem } | null {
  const pathname = fromDemoPath(rawPathname);
  const entries = groups.flatMap((group) => group.items.map((item) => ({ group, item })));

  const longest = (candidates: Array<{ path: string; length: number }>) => {
    const winner = candidates.sort((a, b) => b.length - a.length)[0];
    return winner ? entries.find((entry) => entry.item.path === winner.path) ?? null : null;
  };

  const direct = longest(
    entries
      .filter(({ item }) => matchesPath(pathname, item.path))
      .map(({ item }) => ({ path: item.path, length: item.path.length })),
  );
  if (direct) return direct;

  return longest(
    ROUTE_ALIASES
      .filter((alias) => matchesPath(pathname, alias.prefix))
      .map((alias) => ({ path: alias.path, length: alias.prefix.length })),
  );
}
