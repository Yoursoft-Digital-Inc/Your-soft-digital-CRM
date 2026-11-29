import { openProductTour } from "@/features/guidance/events";
import { logout } from "@/features/auth/services/auth-service";
import { createContext, useContext, useEffect, useMemo, useState, useCallback } from "react";
import { Link, useLocation } from "react-router-dom";
import useIsMobile from "@/hooks/useIsMobile";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import { getTasks, type TaskEntity } from "@/features/tasks/services/tasks-service";
import { getNotificationCounts } from "@/features/notifications";
import { getEmails } from "@/features/emails/services/emails-service";
import { getTicketStats } from "@/services/supportTicketsService";
import { getLeaveRequests, getMyLeaveRequests } from "@/features/users/services/users-service";
import { getLeads, type LeadEntity } from "@/features/leads/services/leads-service";
import { getConversations } from "@/features/chat";
import {
  getEnabledFeatures,
  subscribeEnabledFeatures,
  type FeatureId,
} from "@/lib/enabled-features";
import { useWorkspaceBranding } from "@/features/settings/context/workspace-branding";
import {
  LayoutDashboard,
  Users,
  FolderKanban,
  FileText,
  CalendarCheck,
  Receipt,
  UserCog,
  ShoppingCart,
  Mail,
  MessageSquare,
  ChevronRight,
  Menu,
  X,
  Circle,
  Briefcase,
  Landmark,
  CalendarDays,
  LogOut,
  Settings,
  ChevronDown,
  Sparkles,
  Target,
  Contact,
  Clock,
  FileStack,
  BarChart3,
  TrendingUp,
  Bell,
  Plug,
  Shield,
  HelpCircle,
  CreditCard,
  Wallet,
  PieChart,
  Calendar,
  CheckSquare,
  Headphones,
  BookOpen,
  Globe,
  Zap,
  Package,
  Truck,
  Tags,
  Megaphone,
  Building2,
  UserPlus,
  GitBranch,
  Layers,
  Crown,
  ArrowRight,
  Star,
  CalendarOff,
  UserCheck,
  Grid3X3,
  type LucideIcon,
} from "lucide-react";
import { AUTH_ACCESS_UPDATED_EVENT, AUTH_STORAGE_KEYS, getAccessToken } from "@/features/auth/lib/auth-storage";
import { DEMO_COMPANY, DEMO_ROLE } from "@/features/demo/demo-data";
import { isDemoPath } from "@/features/demo/DemoContext";
import { useTheme } from "next-themes";

// ============================================
// TYPES
// ============================================

interface SubMenuItem {
  title: string;
  path: string;
  featureId?: FeatureId | FeatureId[];
  permissionModule?: string | string[];
  adminOnly?: boolean;
  badge?: string | number;
  badgeColor?: "teal" | "gold" | "red" | "blue";
  isNew?: boolean;
  disabled?: boolean;
}

interface NavigationItem {
  title: string;
  icon?: LucideIcon;
  path?: string;
  featureId?: FeatureId | FeatureId[];
  permissionModule?: string | string[];
  adminOnly?: boolean;
  isHeader?: boolean;
  submenu?: SubMenuItem[];
  badge?: string | number;
  badgeColor?: "teal" | "gold" | "red" | "blue";
  isNew?: boolean;
  isPro?: boolean;
  disabled?: boolean;
}

interface SidebarProps {
  collapsed?: boolean;
  setCollapsed?: (value: boolean) => void;
  forceRender?: boolean;
  mobileOpen?: boolean;
  setMobileOpen?: (value: boolean) => void;
}

type BadgeColor = NonNullable<NavigationItem["badgeColor"]>;

interface SidebarRuntimeMetaEntry {
  badge?: string | number;
  badgeColor?: BadgeColor;
  isNew?: boolean;
}

type SidebarRuntimeMeta = Record<string, SidebarRuntimeMetaEntry>;

export const SidebarSuppressionContext = createContext<boolean>(false);

const SIDEBAR_META_KEYS = {
  tasks: "/tasks",
  pipeline: "/leads/pipeline",
  letterbox: "/letterbox",
  chats: "/chats",
  tickets: "/support/tickets",
  notifications: "/notifications",
  leaveRequests: "/employees/leave-requests",
} as const;

const RECENT_LEAD_WINDOW_MS = 1000 * 60 * 60 * 24 * 3;

function applyRuntimeMeta(items: NavigationItem[], runtimeMeta: SidebarRuntimeMeta): NavigationItem[] {
  return items.map((item) => {
    const itemKey = item.path;
    const itemMeta = itemKey ? runtimeMeta[itemKey] : undefined;

    return {
      ...item,
      ...(itemMeta ? itemMeta : {}),
      submenu: item.submenu?.map((subItem) => {
        const subMeta = runtimeMeta[subItem.path];
        return subMeta ? { ...subItem, ...subMeta } : subItem;
      }),
    };
  });
}

function isPendingTask(task: TaskEntity): boolean {
  const status = String(task.status || "").toUpperCase();
  return status !== "DONE" && status !== "COMPLETED" && status !== "CANCELLED";
}

function isRecentLead(lead: LeadEntity): boolean {
  const createdAt = new Date(String(lead.createdAt || ""));
  if (Number.isNaN(createdAt.getTime())) {
    return false;
  }

  return Date.now() - createdAt.getTime() <= RECENT_LEAD_WINDOW_MS;
}

function readStoredPermissions(): string[] | null {
  try {
    const storedPerms = localStorage.getItem(AUTH_STORAGE_KEYS.permissions);
    if (!storedPerms) {
      return null;
    }

    const perms = JSON.parse(storedPerms);
    return Array.isArray(perms) ? perms : null;
  } catch {
    return null;
  }
}

function readBadgeAccessContext(): string {
  return JSON.stringify(Object.values(AUTH_STORAGE_KEYS).map(key => localStorage.getItem(key)));
}

function readStoredOwnerOrAdmin(): boolean {
  try {
    const storedEmployee = localStorage.getItem("employee");
    if (!storedEmployee) {
      return false;
    }

    const employee = JSON.parse(storedEmployee);
    const roleName = employee?.role?.name || employee?.roleName || "";
    return ["Owner", "Admin", "Super Admin"].includes(roleName);
  } catch {
    return false;
  }
}

// ============================================
// NAVIGATION CONFIGURATION
// ============================================

const navigationItems: NavigationItem[] = [
  // ===== MAIN =====
  { title: "Main", isHeader: true },
  {
    title: "Dashboard",
    icon: LayoutDashboard,
    path: "/dashboard",
    permissionModule: "dashboard",
  },
  {
    title: "Calendar",
    icon: Calendar,
    path: "/calendar",
    featureId: "calendar",
    permissionModule: "calendar",
    isNew: true,
  },
  {
    title: "Tasks",
    icon: CheckSquare,
    path: "/tasks",
    featureId: "tasks",
    permissionModule: "tasks",
  },

  // ===== CRM =====
  { title: "CRM", isHeader: true },
  {
    title: "Leads",
    icon: Target,
    featureId: "leads",
    permissionModule: "leads",
    submenu: [
      { title: "All Leads", path: "/leads", featureId: "leads" },
      { title: "Pipeline", path: "/leads/pipeline", featureId: "leads" },
      { title: "Lead Sources", path: "/leads/sources", featureId: "leads", permissionModule: "lead-sources" },
    ]
  },
  {
    title: "Clients",
    icon: Users,
    featureId: "clients",
    permissionModule: "clients",
    submenu: [
      { title: "Client List", path: "/client-list", featureId: "clients" },
      { title: "Client Contacts", path: "/contacts", featureId: "clients", permissionModule: "contacts" },
      { title: "Client Groups", path: "/clients/groups", featureId: "clients" },
    ]
  },

  // ===== PROJECT MANAGEMENT =====
  { title: "Jobs", isHeader: true },
  {
    title: "All Jobs",
    icon: Briefcase,
    featureId: "projects",
    permissionModule: "projects",
    submenu: [
      { title: "Active Jobs", path: "/projects/active", featureId: "projects" },
      { title: "Archived", path: "/projects/archived", featureId: "projects" },
      { title: "Templates", path: "/projects/templates", featureId: "projects" },
    ]
  },
  {
    title: "Kanban Board",
    icon: FolderKanban,
    path: "/kanban",
    featureId: "kanban",
    permissionModule: "projects",
  },
  {
    title: "File Manager",
    icon: FileText,
    path: "/filemanager",
    featureId: "files",
    permissionModule: "files",
  },

  // ===== FINANCE =====
  { title: "Finance", isHeader: true },
  {
    title: "Invoices",
    icon: Receipt,
    featureId: "finance",
    permissionModule: "invoices",
    submenu: [
      { title: "All Invoices", path: "/invoice", featureId: "finance" },
      { title: "Create Invoice", path: "/invoice/create", featureId: "finance" },
      { title: "Recurring", path: "/invoice/recurring", featureId: "finance", disabled: true },
    ]
  },
  {
    title: "Estimates",
    icon: FileStack,
    path: "/quotes",
    featureId: "finance",
    permissionModule: "quotes",
    isNew: true,
  },
  {
    title: "Payments",
    icon: CreditCard,
    path: "/payments",
    featureId: "finance",
    permissionModule: "invoices",
  },

  // ===== BUSINESS =====
  { title: "Business", isHeader: true },
  {
    title: "AI Roof Estimator",
    icon: Zap,
    path: "/roof-estimator",
    featureId: "roofEstimator",
    permissionModule: "roof-estimator",
    badge: "AI",
    badgeColor: "teal",
  },
  {
    title: "Inspections",
    icon: CheckSquare,
    path: "/inspections",
    featureId: "leads",
    permissionModule: "leads",
    isNew: true,
  },
  {
    title: "Insurance Claims",
    icon: Shield,
    path: "/insurance-claims",
    featureId: "leads",
    permissionModule: "leads",
    isNew: true,
  },

  // ===== COMMUNICATION =====
  { title: "Communication", isHeader: true },
  {
    title: "Zodo Mail",
    icon: Mail,
    path: "/letterbox",
    featureId: "letterbox",
    permissionModule: "emails",
  },
  {
    title: "Chats",
    icon: MessageSquare,
    path: "/chats",
    featureId: "chat",
    permissionModule: "chat",
  },
  {
    title: "Support",
    icon: Headphones,
    featureId: "support",
    permissionModule: "support",
    submenu: [
      { title: "Tickets", path: "/support/tickets", featureId: "support", permissionModule: "support" },
      { title: "Knowledge Base", path: "/support/knowledge-base", featureId: "support", permissionModule: "support" },
      { title: "FAQ", path: "/support/faq", featureId: "support", permissionModule: "support" },
    ]
  },
  {
    title: "Notifications",
    icon: Bell,
    path: "/notifications",
    featureId: "letterbox",
    permissionModule: "notifications",
  },
  // ===== TEAM =====
  { title: "Team", isHeader: true },
  {
    title: "Employees",
    icon: UserCog,
    featureId: "team",
    submenu: [
      { title: "All Employees", path: "/employees", featureId: "team", permissionModule: "employees", adminOnly: true },
      { title: "Departments", path: "/employees/departments", featureId: "team", permissionModule: "employees", isNew: true, adminOnly: true },
      { title: "Attendance", path: "/employees/attendance", featureId: "team" },
      { title: "Leave Requests", path: "/employees/leave-requests", featureId: "team" },
    ]
  },
  {
    title: "Users",
    icon: Users,
    path: "/users",
    featureId: "team",
    permissionModule: "users",
  },
  {
    title: "Roles & Permissions",
    icon: Shield,
    path: "/roles",
    featureId: "team",
    permissionModule: "roles",
  },

  // ===== ANALYTICS =====
  { title: "Analytics", isHeader: true },
  {
    title: "Reports",
    icon: BarChart3,
    path: "/reports",
    featureId: "reports",
    permissionModule: "analytics",
  },
  {
    title: "Analytics",
    icon: TrendingUp,
    path: "/analytics",
    featureId: "analytics",
    permissionModule: "analytics",
    isPro: true,
  },

  // ===== SETTINGS =====
  { title: "Settings", isHeader: true },
  {
    title: "Settings",
    icon: Settings,
    submenu: [
      { title: "General", path: "/settings/general", permissionModule: "settings" },
      { title: "Company Profile", path: "/settings/company", permissionModule: "settings" },
      { title: "Billing", path: "/settings/billing", permissionModule: "settings" },
      { title: "Email Settings", path: "/settings/email", permissionModule: ["settings", "emails"] },
      { title: "Security", path: "/settings/security", permissionModule: "settings" },
      { title: "Integrations", path: "/settings/integrations/whatsapp", permissionModule: "settings" },
    ]
  },
  {
    title: "Integrations",
    icon: Plug,
    path: "/workspace/integrations",
    permissionModule: "settings",
    isNew: true,
  },
  {
    title: "Help Center",
    icon: HelpCircle,
    path: "/help",
  },
];

// ============================================
// FEATURE FILTERING
// ============================================

const hasFeatureAccess = (
  required: FeatureId | FeatureId[] | undefined,
  enabled: Set<FeatureId>
): boolean => {
  if (!required) return true;
  const list = Array.isArray(required) ? required : [required];
  return list.some((f) => enabled.has(f));
};

// ============================================
// PERMISSION-BASED FILTERING
// ============================================

/** Check if user has the module's view permission */
const hasModulePermission = (
  permissionModule: string | string[] | undefined,
  userPermissions: string[] | null
): boolean => {
  if (!permissionModule) return true;
  if (Array.isArray(permissionModule)) {
    return permissionModule.some((module) => hasModulePermission(module, userPermissions));
  }
  if (!userPermissions) return false;
  return userPermissions.includes(`${permissionModule}.view`);
};

const filterNavigationItems = (
  items: NavigationItem[],
  enabled: Set<FeatureId>,
  userPermissions: string[] | null,
  isOwnerOrAdmin: boolean
): NavigationItem[] => {
  const sections: Array<{ header: NavigationItem | null; items: NavigationItem[] }> = [];
  let current: { header: NavigationItem | null; items: NavigationItem[] } = {
    header: null,
    items: [],
  };

  for (const item of items) {
    if (item.isHeader) {
      if (current.header || current.items.length > 0) sections.push(current);
      current = { header: item, items: [] };
      continue;
    }
    current.items.push(item);
  }
  sections.push(current);

  const filtered: NavigationItem[] = [];

  for (const section of sections) {
    const visibleItems = section.items
      .map((item) => {
        // Feature gate check
        if (!hasFeatureAccess(item.featureId, enabled)) return null;

        if (!isOwnerOrAdmin && item.adminOnly) return null;

        // Permission check (Owner/Admin bypass)
        if (!isOwnerOrAdmin && !hasModulePermission(item.permissionModule, userPermissions)) return null;

        // Regular link item
        if (!item.submenu) return item;

        // Submenu group: filter children
        const submenu = item.submenu
          .filter((sub) => {
            if (!hasFeatureAccess(sub.featureId ?? item.featureId, enabled)) return false;
            if (!isOwnerOrAdmin && sub.adminOnly) return false;
            // Check sub-item permission if it has its own permissionModule
            if (!isOwnerOrAdmin && sub.permissionModule && !hasModulePermission(sub.permissionModule, userPermissions)) return false;
            return true;
          })
          .map((sub) => ({ ...sub }));

        if (submenu.length === 0) return null;

        return { ...item, submenu };
      })
      .filter(Boolean) as NavigationItem[];

    if (visibleItems.length === 0) continue;
    if (section.header) filtered.push(section.header);
    filtered.push(...visibleItems);
  }

  return filtered;
};

// ============================================
// BADGE COMPONENT
// ============================================

const Badge = ({
  children,
  color = "teal",
  size = "sm"
}: {
  children: React.ReactNode;
  color?: "teal" | "gold" | "red" | "blue";
  size?: "xs" | "sm";
}) => {
  const colorClasses = {
    teal: "bg-[#6637F4] text-white",
    gold: "bg-[#FBBF23] text-[#0F172A]",
    red: "bg-red-500 text-white",
    blue: "bg-blue-500 text-white",
  };

  const sizeClasses = {
    xs: "text-[9px] px-1 py-0.5 min-w-[14px]",
    sm: "text-[10px] px-1.5 py-0.5 min-w-[18px]",
  };

  return (
    <span className={cn(
      "rounded-full font-bold inline-flex items-center justify-center",
      colorClasses[color],
      sizeClasses[size]
    )}>
      {children}
    </span>
  );
};

// ============================================
// NEW/PRO TAG COMPONENT
// ============================================

const Tag = ({ type }: { type: "new" | "pro" }) => {
  if (type === "new") {
    return (
      <span className="px-1.5 py-0.5 text-[9px] font-bold bg-[#F1F5F9]/80 text-[#0F172A] rounded-md uppercase tracking-wider">
        New
      </span>
    );
  }
  return (
    <span className="px-1.5 py-0.5 text-[9px] font-bold bg-[#F1F5F9]/80 text-[#0F172A] rounded-md uppercase tracking-wider flex items-center gap-0.5">
      <Star size={8} className="fill-current" />
      Pro
    </span>
  );
};

function toDemoPath(path: string | undefined): string {
  if (!path) return "/demo";
  if (path === "/dashboard") return "/demo";
  if (path === "/integrations") return "/demo/workspace/integrations";
  return `/demo${path}`;
}

// ============================================
// MAIN SIDEBAR COMPONENT
// ============================================

export function Sidebar({
  collapsed: controlledCollapsed,
  setCollapsed: controlledSetCollapsed,
  forceRender = false,
  mobileOpen = false,
  setMobileOpen,
}: SidebarProps) {
  const suppressSidebar = useContext(SidebarSuppressionContext);
  const { branding } = useWorkspaceBranding();
  const { isMobile, isTablet } = useIsMobile();
  const [internalCollapsed, setInternalCollapsed] = useState(false);
  const collapsed = isMobile ? false : (isTablet ? true : (controlledCollapsed ?? internalCollapsed));
  const setCollapsed = controlledSetCollapsed ?? setInternalCollapsed;

  const closeMobileDrawer = useCallback(() => {
    setMobileOpen?.(false);
  }, [setMobileOpen]);

  const location = useLocation();
  const { resolvedTheme, theme } = useTheme();
  const demoMode = isDemoPath(location.pathname);
  const [enabledFeatures, setEnabledFeaturesState] = useState<FeatureId[]>(() =>
    getEnabledFeatures()
  );
  const [openSubmenus, setOpenSubmenus] = useState<{ [key: string]: boolean }>({});
  const [user, setUser] = useState<{ firstName: string; lastName: string; email?: string; avatar?: string } | null>(null);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [upgradeDismissed, setUpgradeDismissed] = useState(false);
  const [userPermissions, setUserPermissions] = useState<string[] | null>(() => readStoredPermissions());
  const [isOwnerOrAdmin, setIsOwnerOrAdmin] = useState(() => readStoredOwnerOrAdmin());
  const [badgeAccessContext, setBadgeAccessContext] = useState(readBadgeAccessContext);
  const [runtimeNavigationMeta, setRuntimeNavigationMeta] = useState<SidebarRuntimeMeta>({});
  const brandName = demoMode ? DEMO_COMPANY : branding?.companyName?.trim() || "ZODO CRM";
  const brandLogoUrl = branding?.logoUrl || null;
  const darkReferenceSidebar = (resolvedTheme || theme) === "dark";

  useEffect(() => {
    return subscribeEnabledFeatures(() =>
      setEnabledFeaturesState(getEnabledFeatures())
    );
  }, []);

  // Load user permissions from localStorage
  useEffect(() => {
    const loadPermissions = () => {
      try {
        const permissions = readStoredPermissions();
        setUserPermissions(previous => JSON.stringify(previous) === JSON.stringify(permissions) ? previous : permissions);
        setIsOwnerOrAdmin(readStoredOwnerOrAdmin());
        setBadgeAccessContext(readBadgeAccessContext());
      } catch (e) {
        console.error("Failed to parse permissions");
      }
    };
    loadPermissions();
    window.addEventListener("storage", loadPermissions);
    window.addEventListener(AUTH_ACCESS_UPDATED_EVENT, loadPermissions);
    return () => {
      window.removeEventListener("storage", loadPermissions);
      window.removeEventListener(AUTH_ACCESS_UPDATED_EVENT, loadPermissions);
    };
  }, []);

  const enabledFeatureSet = useMemo(
    () => new Set<FeatureId>(enabledFeatures),
    [enabledFeatures]
  );

  const runtimeNavigationItems = useMemo(
    () => applyRuntimeMeta(navigationItems, runtimeNavigationMeta),
    [runtimeNavigationMeta]
  );

  const visibleNavigationItems = useMemo(
    () => demoMode
      ? runtimeNavigationItems
      : filterNavigationItems(runtimeNavigationItems, enabledFeatureSet, userPermissions, isOwnerOrAdmin),
    [demoMode, enabledFeatureSet, runtimeNavigationItems, userPermissions, isOwnerOrAdmin]
  );

  useEffect(() => {
    if (suppressSidebar && !forceRender) {
      setRuntimeNavigationMeta({});
      return;
    }
    if (demoMode) {
      setRuntimeNavigationMeta({
        [SIDEBAR_META_KEYS.tasks]: { badge: 9, badgeColor: "red" },
        [SIDEBAR_META_KEYS.letterbox]: { badge: 6, badgeColor: "teal" },
        [SIDEBAR_META_KEYS.notifications]: { badge: 4, badgeColor: "red" },
        [SIDEBAR_META_KEYS.chats]: { badge: 2, badgeColor: "teal" },
      });
      return;
    }

    setRuntimeNavigationMeta({});
    if (!getAccessToken()) return;

    let cancelled = false;
    let loading = false;
    const deniedBadges = new Set<string>();
    const ignoreBadgeError = (key: string) => (error: unknown): SidebarRuntimeMeta => {
      if ((error as { response?: { status?: number } })?.response?.status === 403) deniedBadges.add(key);
      return {};
    };

    // Badge endpoints require explicit grants, even when an admin-labelled navigation item is visible.
    const canAccessItem = (key: string, featureId?: FeatureId, permissionModule?: string) =>
      !deniedBadges.has(key) &&
      hasFeatureAccess(featureId, enabledFeatureSet) &&
      hasModulePermission(permissionModule, userPermissions);

    const loadSidebarMeta = async () => {
      if (cancelled || loading || badgeAccessContext !== readBadgeAccessContext() || !getAccessToken()) return;
      loading = true;
      const requests: Array<Promise<SidebarRuntimeMeta>> = [];

      if (canAccessItem(SIDEBAR_META_KEYS.tasks, "tasks", "tasks")) {
        requests.push(
          getTasks({ limit: 200 })
            .then((tasks): SidebarRuntimeMeta => {
              const pendingCount = tasks.filter(isPendingTask).length;
              return pendingCount > 0
                ? {
                    [SIDEBAR_META_KEYS.tasks]: {
                      badge: pendingCount,
                      badgeColor: "red",
                    },
                  }
                : {};
            })
            .catch(ignoreBadgeError(SIDEBAR_META_KEYS.tasks))
        );
      }

      if (canAccessItem(SIDEBAR_META_KEYS.pipeline, "leads", "leads")) {
        requests.push(
          getLeads({ limit: 20, sortBy: "createdAt", sortOrder: "desc" })
            .then((leads) => ({
              [SIDEBAR_META_KEYS.pipeline]: {
                isNew: leads.some(isRecentLead),
              },
            }))
            .catch(ignoreBadgeError(SIDEBAR_META_KEYS.pipeline))
        );
      }

      if (canAccessItem(SIDEBAR_META_KEYS.letterbox, "letterbox", "emails")) {
        requests.push(
          getEmails({ folder: "INBOX", limit: 200 })
            .then((emails): SidebarRuntimeMeta => {
              const unreadCount = emails.filter((email) => !email.isRead).length;
              return unreadCount > 0
                ? {
                    [SIDEBAR_META_KEYS.letterbox]: {
                      badge: unreadCount,
                      badgeColor: "teal",
                    },
                  }
                : {};
            })
            .catch(ignoreBadgeError(SIDEBAR_META_KEYS.letterbox))
        );
      }

      if (canAccessItem(SIDEBAR_META_KEYS.chats, "chat", "chat")) {
        requests.push(
          getConversations()
            .then((conversations): SidebarRuntimeMeta => {
              const unreadCount = conversations.reduce((total, conversation) => total + Number(conversation.unreadCount || 0), 0);
              return unreadCount > 0
                ? {
                    [SIDEBAR_META_KEYS.chats]: {
                      badge: unreadCount,
                      badgeColor: "teal",
                    },
                  }
                : {};
            })
            .catch(ignoreBadgeError(SIDEBAR_META_KEYS.chats))
        );
      }

      if (canAccessItem(SIDEBAR_META_KEYS.tickets, "support", "support")) {
        requests.push(
          getTicketStats()
            .then((stats): SidebarRuntimeMeta => {
              const activeTickets = Number(stats.open || 0) + Number(stats.inProgress || 0) + Number(stats.waiting || 0);
              return activeTickets > 0
                ? {
                    [SIDEBAR_META_KEYS.tickets]: {
                      badge: activeTickets,
                      badgeColor: "red",
                    },
                  }
                : {};
            })
            .catch(ignoreBadgeError(SIDEBAR_META_KEYS.tickets))
        );
      }

      if (canAccessItem(SIDEBAR_META_KEYS.notifications, "letterbox", "notifications")) {
        requests.push(
          getNotificationCounts()
            .then((counts): SidebarRuntimeMeta => {
              const unreadCount = Number(counts.unread || 0);
              return unreadCount > 0
                ? {
                    [SIDEBAR_META_KEYS.notifications]: {
                      badge: unreadCount,
                      badgeColor: "red",
                    },
                  }
                : {};
            })
            .catch(ignoreBadgeError(SIDEBAR_META_KEYS.notifications))
        );
      }

      if (canAccessItem(SIDEBAR_META_KEYS.leaveRequests, "team")) {
        requests.push(
          (isOwnerOrAdmin && hasModulePermission("employees", userPermissions) ? getLeaveRequests() : getMyLeaveRequests())
            .then((requestsList): SidebarRuntimeMeta => {
              const pendingCount = requestsList.filter((request) => request.status === "pending").length;
              return pendingCount > 0
                ? {
                    [SIDEBAR_META_KEYS.leaveRequests]: {
                      badge: pendingCount,
                      badgeColor: "gold",
                    },
                  }
                : {};
            })
            .catch(ignoreBadgeError(SIDEBAR_META_KEYS.leaveRequests))
        );
      }

      const results = await Promise.all(requests);
      loading = false;
      if (!cancelled && badgeAccessContext === readBadgeAccessContext()) setRuntimeNavigationMeta(Object.assign({}, ...results));
    };

    void loadSidebarMeta();

    const intervalId = window.setInterval(() => {
      void loadSidebarMeta();
    }, 60000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [badgeAccessContext, demoMode, enabledFeatureSet, forceRender, isOwnerOrAdmin, suppressSidebar, userPermissions]);

  // Auto-open submenu if current path is inside it
  useEffect(() => {
    visibleNavigationItems.forEach((item) => {
      if (item.submenu) {
        const isActive = item.submenu.some((sub) => {
          const activePath = demoMode ? toDemoPath(sub.path) : sub.path;
          return location.pathname === activePath || location.pathname.startsWith(`${activePath}/`);
        });
        if (isActive) {
          setOpenSubmenus((prev) => ({ ...prev, [item.title]: true }));
        }
      }
    });
  }, [demoMode, location.pathname, visibleNavigationItems]);

  useEffect(() => {
    closeMobileDrawer();
  }, [location.pathname, closeMobileDrawer]);

  useEffect(() => {
    const loadUser = () => {
      const storedUser = localStorage.getItem("user");
      if (storedUser) {
        try {
          setUser(JSON.parse(storedUser));
        } catch (e) {
          console.error("Failed to parse user data");
        }
      }
    };
    loadUser();
    window.addEventListener("storage", loadUser);
    window.addEventListener(AUTH_ACCESS_UPDATED_EVENT, loadUser);
    return () => {
      window.removeEventListener("storage", loadUser);
      window.removeEventListener(AUTH_ACCESS_UPDATED_EVENT, loadUser);
    };
  }, []);

  const toggleSubmenu = (title: string) => {
    setOpenSubmenus((prev) => ({ ...prev, [title]: !prev[title] }));
  };

  const getInitials = () => demoMode ? "DA" : (user ? (user.firstName[0] + user.lastName[0]).toUpperCase() : "GU");
  const getFullName = () => demoMode ? DEMO_ROLE : (user ? `${user.firstName} ${user.lastName}` : "Guest User");
  const getEmail = () => demoMode ? "demo@yoursoftdigital.ca" : user?.email || "guest@yoursoft.ca";
  const getAvatar = () => (user?.avatar && typeof user.avatar === "string" ? user.avatar : "");

  // Check if path is active (exact match or starts with for nested routes)
  const isActive = (path: string) => {
    const activePath = demoMode ? toDemoPath(path) : path;
    if (path === "/employees") {
      return demoMode
        ? location.pathname === "/demo/employees" || location.pathname === "/demo/employees/all"
        : location.pathname === "/employees" || location.pathname === "/employees/all";
    }
    return location.pathname === activePath;
  };

  // The attached CRM references use one compact shell throughout the product.
  // This sidebar only renders for workspace routes, so applying it here keeps
  // public pages untouched while making every CRM module visually consistent.
  const referenceWorkspaceShell = true;

  // Check if any submenu item is active
  const isSubmenuActive = (submenu: SubMenuItem[]) => {
    return submenu.some((item) => {
      if (item.path === "/employees") {
        return demoMode
          ? location.pathname === "/demo/employees" || location.pathname === "/demo/employees/all"
          : location.pathname === "/employees" || location.pathname === "/employees/all";
      }
      const activePath = demoMode ? toDemoPath(item.path) : item.path;
      return location.pathname === activePath || location.pathname.startsWith(activePath + '/');
    });
  };

  // Calculate total notifications/badges for collapsed tooltip
  const getTotalBadge = (item: NavigationItem): number | null => {
    if (item.badge && typeof item.badge === "number") return item.badge;
    if (item.submenu) {
      const total = item.submenu.reduce((acc, sub) => {
        if (sub.badge && typeof sub.badge === "number") return acc + sub.badge;
        return acc;
      }, 0);
      return total > 0 ? total : null;
    }
    return null;
  };

  // On mobile, sidebar is hidden unless mobileOpen is true
  const sidebarVisible = isMobile ? mobileOpen : true;

  if (suppressSidebar && !forceRender) return null;

  return (
    <>
      {/* Mobile overlay backdrop */}
      {isMobile && mobileOpen && (
        <div
          className="sidebar-overlay"
          onClick={closeMobileDrawer}
          aria-hidden
        />
      )}

      {/* Sidebar */}
      <aside
        aria-hidden={!sidebarVisible || undefined}
        {...(!sidebarVisible ? { inert: "" } : {})}
        className={cn(
          "fixed top-0 left-0 h-screen z-[46] transition-all duration-300 flex flex-col bg-white border-r border-[rgba(15,23,42,0.06)]",
          collapsed ? "w-20" : referenceWorkspaceShell ? "w-[240px]" : "w-72",
          referenceWorkspaceShell && "zodo-reference-sidebar",
          referenceWorkspaceShell && (darkReferenceSidebar ? "zodo-reference-sidebar-dark" : "zodo-reference-sidebar-light"),
          isMobile && !mobileOpen && "-translate-x-full",
          isMobile && mobileOpen && "translate-x-0 shadow-2xl",
        )}
      >

        {/* Header */}
        <div className="zodo-sidebar-brand relative flex h-[62px] items-center justify-between px-5 flex-shrink-0">
          <AnimatePresence mode="wait">
            {!collapsed ? (
              <motion.div
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="flex min-w-0 flex-1 items-center"
              >
                <div className="flex min-w-0 w-full items-center gap-2.5">
                  <div className={cn("zodo-sidebar-logo-mark flex h-9 shrink-0 items-center justify-center overflow-hidden", brandLogoUrl ? "zodo-sidebar-logo-custom w-16" : "w-9")}>
                    {brandLogoUrl ? (
                      <img
                        src={brandLogoUrl}
                        alt={brandName}
                        className="h-full w-full object-contain"
                      />
                    ) : <img src="/assets/zodo-crm-mark.svg" alt="ZODO" className="h-full w-full object-contain" />}
                  </div>
                  <div className="min-w-0">
                    <p className="zodo-sidebar-brand-name truncate text-[16px] font-bold" title={brandName}>{brandName}</p>
                    <p className="zodo-sidebar-brand-sub truncate text-[11px]">{demoMode ? "Sample data only" : "Workspace CRM"}</p>
                  </div>
                </div>
              </motion.div>
            ) : (
              <motion.div
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                className="mx-auto"
              >
                <div className="flex h-10 w-10 items-center justify-center overflow-hidden">
                  {brandLogoUrl ? (
                    <img
                      src={brandLogoUrl}
                      alt={brandName}
                      className="h-full w-full object-contain p-1.5"
                    />
                  ) : <img src="/assets/zodo-crm-mark.svg" alt="ZODO" className="h-full w-full object-contain" />}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => {
              if (isMobile) {
                closeMobileDrawer();
                return;
              }
              setCollapsed(!collapsed);
            }}
            aria-label={isMobile ? "Close navigation" : collapsed ? "Expand navigation" : "Collapse navigation"}
            className={cn(
              "zodo-sidebar-collapse shrink-0 p-2 rounded-md transition-all",
              collapsed && "mx-auto"
            )}
          >
            {isMobile ? <X size={20} /> : collapsed ? <Menu size={20} /> : <ChevronRight size={16} className="rotate-180" />}
          </motion.button>
        </div>

        {!collapsed && (
          <button
            type="button"
            className="zodo-sidebar-apps"
            aria-label="Open applications"
            onClick={() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true }))}
          >
            <Grid3X3 size={17} />
          </button>
        )}

        {/* Navigation */}
        <nav className="relative flex-1 overflow-y-auto px-3 pb-3 pt-1 space-y-0.5 custom-scrollbar">
          {visibleNavigationItems.map((item, index) => {
            // Header
            if (item.isHeader) {
              return !collapsed ? (
                <motion.div
                  key={index}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="pt-6 pb-2 first:pt-0"
                >
                  <p className="px-3 text-[10px] font-semibold text-[#475569] uppercase tracking-[0.15em]">
                    {item.title}
                  </p>
                </motion.div>
              ) : (
                <div key={index} className="my-3 mx-2 border-t border-[rgba(15,23,42,0.06)]" />
              );
            }

            const Icon = item.icon;
            const totalBadge = getTotalBadge(item);

            // Submenu
            if (item.submenu) {
              const isOpen = openSubmenus[item.title];
              const hasActiveChild = isSubmenuActive(item.submenu);

              return (
                <div key={index}>
                  <motion.button
                    whileHover={{ x: collapsed ? 0 : 4 }}
                    onClick={() => !collapsed && toggleSubmenu(item.title)}
                    aria-current={hasActiveChild ? "page" : undefined}
                    className={cn(
                      "flex items-center justify-between w-full gap-3 px-3 py-2 rounded-lg transition-all group relative",
                      hasActiveChild
                        ? "bg-[#F0EEFF] text-[#6637F4]"
                        : "text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]",
                      collapsed && "justify-center px-3"
                    )}
                  >
                    {/* Left accent bar for active parent */}
                    {hasActiveChild && !collapsed && (
                      <div className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 bg-[#6637F4] rounded-r-full" />
                    )}
                    <div className="flex items-center gap-3">
                      <div className={cn(
                        "transition-colors",
                        hasActiveChild ? "text-[#6637F4]" : "text-[#94A3B8] group-hover:text-[#475569]"
                      )}>
                        {Icon && <Icon size={18} strokeWidth={1.75} />}
                      </div>
                      {!collapsed && (
                        <span className="font-medium text-sm">{item.title}</span>
                      )}
                    </div>
                    {!collapsed && (
                      <div className="flex items-center gap-2">
                        {item.isNew && <Tag type="new" />}
                        {item.isPro && <Tag type="pro" />}
                        {item.badge && (
                          <Badge color={item.badgeColor}>{item.badge}</Badge>
                        )}
                        <motion.div
                          animate={{ rotate: isOpen ? 90 : 0 }}
                          transition={{ duration: 0.2 }}
                        >
                          <ChevronRight className="h-4 w-4" />
                        </motion.div>
                      </div>
                    )}

                    {/* Tooltip for collapsed state */}
                    {collapsed && (
                      <div className="absolute left-full ml-2 px-3 py-2 bg-white border border-[rgba(15,23,42,0.06)] rounded-md text-[#0F172A] text-sm font-medium opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all whitespace-nowrap z-50 card-shadow">
                        <div className="flex items-center gap-2">
                          {item.title}
                          {totalBadge && <Badge color="red" size="xs">{totalBadge}</Badge>}
                        </div>
                        <div className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-1 w-2 h-2 bg-white border-l border-b border-[rgba(15,23,42,0.06)] rotate-45" />
                      </div>
                    )}
                  </motion.button>

                  <AnimatePresence>
                    {!collapsed && isOpen && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden"
                      >
                        <div className="pl-4 mt-1 space-y-0.5 border-l-2 border-[rgba(15,23,42,0.06)] ml-6">
                          {item.submenu.map((subItem, subIndex) => (
                            <motion.div
                              key={subIndex}
                              initial={{ opacity: 0, x: -10 }}
                              animate={{ opacity: 1, x: 0 }}
                              transition={{ delay: subIndex * 0.05 }}
                            >
                              {subItem.disabled ? (
                                <button
                                  type="button"
                                  disabled
                                  className={cn(
                                    "flex w-full items-center justify-between gap-2 px-3 py-2 rounded-md text-left text-sm transition-all group/sub cursor-not-allowed opacity-60",
                                    "text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                                  )}
                                  title="Coming Soon"
                                >
                                  <div className="flex items-center gap-2">
                                    <Circle className="h-1.5 w-1.5 fill-[#64748B]" />
                                    <span>{subItem.title}</span>
                                  </div>
                                  <div className="flex items-center gap-1.5">
                                    <span className="px-1.5 py-0.5 text-[8px] font-bold bg-[#F1F5F9] text-[#94A3B8] rounded uppercase tracking-wider">Soon</span>
                                    {subItem.isNew && <Tag type="new" />}
                                  </div>
                                </button>
                              ) : (
                                <Link
                                  to={demoMode ? toDemoPath(subItem.path) : subItem.path}
                                  aria-current={isActive(subItem.path) ? "page" : undefined}
                                  className={cn(
                                    "flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-sm transition-all group/sub",
                                    isActive(subItem.path)
                                      ? "bg-[#6637F4]/10 text-[#6637F4] font-medium"
                                      : "text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                                  )}
                                >
                                  <div className="flex items-center gap-2">
                                    <Circle
                                      className={cn(
                                        "h-1.5 w-1.5 transition-all",
                                        isActive(subItem.path)
                                          ? "fill-[#6637F4] scale-125"
                                          : "fill-[#64748B] group-hover/sub:fill-[#6637F4]"
                                      )}
                                    />
                                    <span>{subItem.title}</span>
                                  </div>
                                  <div className="flex items-center gap-1.5">
                                    {subItem.isNew && <Tag type="new" />}
                                    {subItem.badge && (
                                      <Badge color={subItem.badgeColor} size="xs">
                                        {subItem.badge}
                                      </Badge>
                                    )}
                                  </div>
                                </Link>
                              )}
                            </motion.div>
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            }

            // Regular Link
            return (
              <motion.div key={index} whileHover={{ x: collapsed ? 0 : 4 }}>
                {item.disabled ? (
                  <button
                    type="button"
                    disabled
                    className={cn(
                      "flex w-full items-center justify-between gap-3 px-3 py-2 rounded-md text-left transition-all group relative cursor-not-allowed opacity-60",
                      "text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]",
                      collapsed && "justify-center px-3"
                    )}
                    title="Coming Soon"
                  >
                    <div className="flex items-center gap-3">
                      <div className="text-[#94A3B8] group-hover:text-[#475569] transition-colors">
                        {Icon && <Icon size={18} strokeWidth={1.75} />}
                      </div>
                      {!collapsed && (
                        <span className="font-medium text-sm">{item.title}</span>
                      )}
                    </div>
                    {!collapsed && (
                      <div className="flex items-center gap-1.5">
                        <span className="px-1.5 py-0.5 text-[8px] font-bold bg-[#F1F5F9] text-[#94A3B8] rounded uppercase tracking-wider">Soon</span>
                        {item.isNew && <Tag type="new" />}
                      </div>
                    )}
                    {collapsed && (
                      <div className="absolute left-full ml-2 px-3 py-2 bg-white border border-[rgba(15,23,42,0.06)] rounded-md text-[#0F172A] text-sm font-medium opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all whitespace-nowrap z-50 card-shadow">
                        <div className="flex items-center gap-2">
                          {item.title}
                          <span className="px-1.5 py-0.5 text-[8px] font-bold bg-[#F1F5F9] text-[#94A3B8] rounded uppercase">Soon</span>
                        </div>
                        <div className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-1 w-2 h-2 bg-white border-l border-b border-[rgba(15,23,42,0.06)] rotate-45" />
                      </div>
                    )}
                  </button>
                ) : (
                  <Link
                    to={demoMode ? toDemoPath(item.path) : item.path || "/dashboard"}
                    aria-current={isActive(item.path!) ? "page" : undefined}
                    className={cn(
                      "flex items-center justify-between gap-3 px-3 py-2 rounded-lg transition-all group relative",
                      isActive(item.path!)
                        ? "bg-[#F0EEFF] text-[#6637F4]"
                        : "text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]",
                      collapsed && "justify-center px-3"
                    )}
                  >
                    {/* Active Indicator */}
                    {isActive(item.path!) && (
                      <motion.div
                        layoutId="activeIndicator"
                        className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-6 bg-[#6637F4] rounded-r-full"
                      />
                    )}

                    <div className="flex items-center gap-3">
                      <div className={cn(
                        "transition-colors",
                        isActive(item.path!) ? "text-[#6637F4]" : "text-[#94A3B8] group-hover:text-[#475569]"
                      )}>
                        {Icon && <Icon size={18} strokeWidth={1.75} />}
                        {collapsed && item.badge && (
                          <span className="absolute -top-1 -right-1 w-2 h-2 bg-red-500 rounded-full" />
                        )}
                      </div>
                      {!collapsed && (
                        <span className="font-medium text-sm">{item.title}</span>
                      )}
                    </div>

                    {!collapsed && (
                      <div className="flex items-center gap-1.5">
                        {item.isNew && <Tag type="new" />}
                        {item.isPro && <Tag type="pro" />}
                        {item.badge && (
                          <Badge color={item.badgeColor}>{item.badge}</Badge>
                        )}
                      </div>
                    )}

                    {/* Tooltip for collapsed state */}
                    {collapsed && (
                      <div className="absolute left-full ml-2 px-3 py-2 bg-white border border-[rgba(15,23,42,0.06)] rounded-md text-[#0F172A] text-sm font-medium opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all whitespace-nowrap z-50 card-shadow">
                        <div className="flex items-center gap-2">
                          {item.title}
                          {item.badge && typeof item.badge === "number" && (
                            <Badge color={item.badgeColor} size="xs">{item.badge}</Badge>
                          )}
                          {item.isNew && <Tag type="new" />}
                        </div>
                        <div className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-1 w-2 h-2 bg-white border-l border-b border-[rgba(15,23,42,0.06)] rotate-45" />
                      </div>
                    )}
                  </Link>
                )}
              </motion.div>
            );
          })}
          <button type="button" data-guidance="product-tour" aria-label="Product Tour" title="Product Tour" className="flex w-full items-center gap-3 rounded-md px-4 py-3 text-sm font-medium text-inherit hover:bg-[#6637F4]/10" onClick={() => { closeMobileDrawer(); openProductTour(); }}>
            <HelpCircle size={18} aria-hidden="true" />{!collapsed && <span>Product Tour</span>}
          </button>
        </nav>

        {/* Upgrade Card - premium, plan-aware, dismissible; compact crown + tooltip when collapsed */}
        {!demoMode && (() => {
          // Read plan from localStorage
          let plan = 'free';
          try {
            const storedUser = localStorage.getItem('user');
            if (storedUser) {
              const parsed = JSON.parse(storedUser);
              plan = (parsed.subscriptionTier || parsed.planType || 'free').toLowerCase();
            }
          } catch {
            plan = 'free';
          }
          // Don't show for premium/pro users
          if (plan === 'premium' || plan === 'pro') return null;
          if (upgradeDismissed) return null;
          const upgradeTarget = plan === 'standard' ? 'Premium' : plan === 'basic' ? 'Standard or Premium' : 'Pro';

          if (collapsed) {
            return (
              <div className="group relative mx-auto mb-3 flex-shrink-0">
                <Link
                  to="/settings/billing"
                  aria-label={`Upgrade to ${upgradeTarget}`}
                  className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#6637F4] to-[#7C3AED] text-white shadow-[0_6px_16px_rgba(102,55,244,0.35)] transition-transform duration-200 hover:scale-105"
                >
                  <Crown size={18} aria-hidden="true" />
                </Link>
                <div className="pointer-events-none absolute left-full top-1/2 z-50 ml-2 -translate-y-1/2 whitespace-nowrap rounded-md border border-[rgba(15,23,42,0.06)] bg-white px-3 py-2 text-sm font-medium text-[#0F172A] opacity-0 invisible transition-all group-hover:opacity-100 group-hover:visible card-shadow dark:border-white/10 dark:bg-[#1B1530] dark:text-white">
                  Upgrade to {upgradeTarget}
                </div>
              </div>
            );
          }

          return (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="mx-3 mb-4 flex-shrink-0"
            >
              <div className="group relative overflow-hidden rounded-[20px] border border-[#E7E1FF] bg-gradient-to-br from-[#F4F1FF] via-white to-[#EFE8FF] p-4 shadow-[0_10px_28px_rgba(102,55,244,0.10)] transition-shadow duration-300 hover:shadow-[0_14px_34px_rgba(102,55,244,0.18)] dark:border-white/10 dark:bg-gradient-to-br dark:from-[#1C1631] dark:via-[#151226] dark:to-[#1C1631] dark:shadow-[0_10px_28px_rgba(0,0,0,0.45)]">
                <button
                  onClick={() => setUpgradeDismissed(true)}
                  aria-label="Dismiss upgrade offer"
                  className="absolute right-2 top-2 rounded-md p-1 text-[#94A3B8] transition-colors hover:bg-[#6637F4]/10 hover:text-[#0F172A] dark:hover:bg-white/10 dark:hover:text-white"
                >
                  <X size={14} />
                </button>
                <div className="mb-1.5 flex items-center gap-2 pr-6">
                  <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-[#6637F4]/10 text-[#6637F4] dark:bg-[#8B5CF6]/20 dark:text-[#A78BFA]">
                    <Crown size={15} aria-hidden="true" />
                  </span>
                  <span className="text-sm font-bold text-[#0F172A] dark:text-white">Upgrade to {upgradeTarget}</span>
                </div>
                <div className="flex items-end justify-between gap-1">
                  <div className="min-w-0">
                    <p className="mb-3 text-xs leading-relaxed text-[#475569] dark:text-[#A9A7BE]">
                      Unlock advanced analytics, custom reports, and more.
                    </p>
                    <Link
                      to="/settings/billing"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6637F4] to-[#7C3AED] px-3.5 py-2 text-xs font-semibold text-white shadow-[0_8px_18px_rgba(102,55,244,0.35)] transition-all duration-200 hover:brightness-110 hover:shadow-[0_10px_22px_rgba(102,55,244,0.5)] active:scale-[0.98]"
                    >
                      Upgrade Now
                      <ArrowRight size={14} className="transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
                    </Link>
                  </div>
                  <svg viewBox="0 0 72 104" className="h-[104px] w-[72px] flex-shrink-0 -rotate-[8deg]" aria-hidden="true">
                    <defs>
                      <linearGradient id="upBody" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0" stopColor="#8B74FF" />
                        <stop offset="0.5" stopColor="#6637F4" />
                        <stop offset="1" stopColor="#4C1FD0" />
                      </linearGradient>
                      <linearGradient id="upGloss" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.5" />
                        <stop offset="0.45" stopColor="#FFFFFF" stopOpacity="0.06" />
                        <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
                      </linearGradient>
                      <linearGradient id="upFin" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0" stopColor="#5B34E8" />
                        <stop offset="1" stopColor="#3F1BB8" />
                      </linearGradient>
                      <radialGradient id="upWin" cx="0.35" cy="0.3" r="0.9">
                        <stop offset="0" stopColor="#EAF2FF" />
                        <stop offset="0.5" stopColor="#9CC2FF" />
                        <stop offset="1" stopColor="#3B82F6" />
                      </radialGradient>
                      <linearGradient id="upTrail" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" stopColor="#A78BFA" stopOpacity="0.85" />
                        <stop offset="1" stopColor="#A78BFA" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <path d="M36 78 C33 88 33 96 36 103 C39 96 39 88 36 78 Z" fill="url(#upTrail)" />
                    <path d="M28 76 C26 84 27 90 29 95" stroke="url(#upTrail)" strokeWidth="1.6" fill="none" strokeLinecap="round" opacity="0.55" />
                    <path d="M44 76 C46 84 45 90 43 95" stroke="url(#upTrail)" strokeWidth="1.6" fill="none" strokeLinecap="round" opacity="0.55" />
                    <path d="M25 56 L14 74 L27 68 Z" fill="url(#upFin)" />
                    <path d="M47 56 L58 74 L45 68 Z" fill="url(#upFin)" />
                    <path d="M36 8 C44 20 48 34 48 50 L48 62 C48 70 42 76 36 76 C30 76 24 70 24 62 L24 50 C24 34 28 20 36 8 Z" fill="url(#upBody)" />
                    <path d="M36 8 C44 20 48 34 48 50 L48 62 C48 70 42 76 36 76 C30 76 24 70 24 62 L24 50 C24 34 28 20 36 8 Z" fill="url(#upGloss)" />
                    <path d="M36 8 C40 14 43 21 44.5 28 L27.5 28 C29 21 32 14 36 8 Z" fill="#C7B8FF" opacity="0.92" />
                    <circle cx="36" cy="46" r="9" fill="#2A1566" />
                    <circle cx="36" cy="46" r="7.4" fill="url(#upWin)" />
                    <circle cx="33.6" cy="43.6" r="2.1" fill="#FFFFFF" opacity="0.85" />
                    <path d="M24 62 C26 68 30 72 36 72 C42 72 46 68 48 62" stroke="#3F1BB8" strokeWidth="1.5" fill="none" opacity="0.45" />
                    <path d="M58 22 l1.3 3 3 1.3 -3 1.3 -1.3 3 -1.3 -3 -3 -1.3 3 -1.3 Z" fill="#C4B5FD" />
                    <circle cx="14" cy="36" r="1.3" fill="#A78BFA" />
                    <circle cx="62" cy="50" r="1" fill="#C4B5FD" />
                  </svg>
                </div>
              </div>
            </motion.div>
          );
        })()}

        {demoMode && !collapsed ? (
          <div className="zodo-sidebar-demo-cta flex-shrink-0 space-y-2 px-4 pb-3" data-testid="demo-sidebar-cta">
            <Link
              to="/signup"
              className="flex min-h-9 items-center justify-center gap-2 rounded-md bg-[#6C5CE7] px-3 py-2 text-[11px] font-semibold text-white hover:bg-[#5B4BD5]"
            >
              <Sparkles size={14} aria-hidden />
              Start Free Trial
            </Link>
            <Link
              to="/contact"
              className="flex min-h-9 items-center justify-center gap-2 rounded-md border border-current/15 px-3 py-2 text-[11px] font-semibold"
            >
              <Calendar size={14} aria-hidden />
              Book Live Demo
            </Link>
          </div>
        ) : null}

        {/* User Footer */}
        <div className="relative p-4 border-t border-[rgba(15,23,42,0.06)] flex-shrink-0">
          <AnimatePresence>
            {!collapsed ? (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                {/* User Menu Toggle */}
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  onClick={() => setShowUserMenu(!showUserMenu)}
                  className="w-full flex items-center gap-3 p-3 rounded-md bg-white hover:bg-[#F1F5F9] transition-colors group"
                >
                  <div className="relative">
                    {getAvatar() ? (
                      <img
                        src={getAvatar()}
                        alt={getFullName()}
                        className="h-9 w-9 rounded-md object-cover"
                      />
                    ) : (
                      <div className="h-9 w-9 rounded-md bg-[#6637F4] flex items-center justify-center text-white font-bold text-sm">
                        {getInitials()}
                      </div>
                    )}
                    <motion.div
                      animate={{ scale: [1, 1.2, 1] }}
                      transition={{ repeat: Infinity, duration: 2, delay: 1 }}
                      className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-[#01C44A] rounded-full border-2 border-[#F7F7FB]"
                    />
                  </div>
                  <div className="flex-1 min-w-0 text-left">
                    <p className="text-sm font-medium text-[#0F172A] truncate">
                      {getFullName()}
                    </p>
                    <p className="text-xs text-[#475569] truncate">{getEmail()}</p>
                  </div>
                  <motion.div
                    animate={{ rotate: showUserMenu ? 180 : 0 }}
                    transition={{ duration: 0.2 }}
                  >
                    <ChevronDown size={16} className="text-[#475569]" />
                  </motion.div>
                </motion.button>

                {/* User Dropdown Menu */}
                <AnimatePresence>
                  {showUserMenu && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 10 }}
                      className="absolute bottom-full left-4 right-4 mb-2 bg-white border border-[rgba(15,23,42,0.06)] rounded-md card-shadow overflow-hidden"
                    >
                      <div className="p-3 border-b border-[rgba(15,23,42,0.06)]">
                        <p className="text-xs text-[#475569]">Signed in as</p>
                        <p className="text-sm font-medium text-[#0F172A] truncate">
                          {getEmail()}
                        </p>
                      </div>
                      <Link
                        to={demoMode ? "/demo/settings" : "/profile"}
                        className="flex items-center gap-3 px-4 py-2.5 text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] transition-colors"
                      >
                        <UserCog size={18} />
                        <span className="text-sm font-medium">My Profile</span>
                      </Link>
                      <Link
                        to={demoMode ? "/demo/settings" : "/settings"}
                        className="flex items-center gap-3 px-4 py-2.5 text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] transition-colors"
                      >
                        <Settings size={18} />
                        <span className="text-sm font-medium">Settings</span>
                      </Link>
                      <Link
                        to={demoMode ? "/demo/help" : "/help"}
                        className="flex items-center gap-3 px-4 py-2.5 text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] transition-colors"
                      >
                        <HelpCircle size={18} />
                        <span className="text-sm font-medium">Help & Support</span>
                      </Link>
                      <div className="border-t border-[rgba(15,23,42,0.06)]">
                        <button
                          onClick={() => { void logout(); }}
                          className="flex items-center gap-3 px-4 py-3 text-red-400 hover:bg-red-500/10 hover:text-red-300 transition-all w-full"
                        >
                          <LogOut size={18} />
                          <span className="text-sm font-medium">Logout</span>
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            ) : (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex justify-center"
              >
                <motion.div
                  whileHover={{ scale: 1.1 }}
                  className="relative cursor-pointer group"
                  onClick={() => setCollapsed(false)}
                >
                  {getAvatar() ? (
                    <img
                      src={getAvatar()}
                      alt={getFullName()}
                      className="h-9 w-9 rounded-md object-cover"
                    />
                  ) : (
                    <div className="h-9 w-9 rounded-md bg-[#6637F4] flex items-center justify-center text-white font-bold text-sm">
                      {getInitials()}
                    </div>
                  )}
                  <div className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-[#01C44A] rounded-full border-2 border-[#F7F7FB]" />

                  {/* Tooltip */}
                  <div className="absolute left-full ml-2 px-3 py-2 bg-white border border-[rgba(15,23,42,0.06)] rounded-md text-[#0F172A] text-sm font-medium opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all whitespace-nowrap z-50 card-shadow">
                    {getFullName()}
                    <div className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-1 w-2 h-2 bg-white border-l border-b border-[rgba(15,23,42,0.06)] rotate-45" />
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Version Badge */}
        {!collapsed && (
          <div className="px-4 pb-4">
            <div className="px-3 py-1.5 rounded-md bg-white border border-[rgba(15,23,42,0.06)]">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-[#94A3B8]">Version</span>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-medium text-[#475569]">v2.1.0</span>
                  <span className="w-1.5 h-1.5 bg-[#01C44A] rounded-full" />
                </div>
              </div>
            </div>
          </div>
        )}
      </aside>

      {/* Spacer â€” hidden on mobile, matches sidebar width on desktop */}
      {!isMobile && (
        <div
          className={cn(
            "flex-shrink-0 transition-all duration-300 hide-mobile",
            collapsed ? "w-20" : referenceWorkspaceShell ? "w-[240px]" : "w-72"
          )}
        />
      )}

      {/* Custom Scrollbar Styles */}
      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 3px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(148, 163, 184, 0.15);
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: rgba(148, 163, 184, 0.3);
        }
      `}</style>
    </>
  );
}
