// Shared navigation state for the Planora shell. Loads the user's features,
// permissions and tenant modules once (and the live badge counts the old
// sidebar showed), so the rail and the top-bar tabs read the same data.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { DEMO_NAV_BADGES, getNavBadges, type NavBadges, type NavBadgeSource } from "@/services/navBadgesService";
import { isDemoPath } from "@/features/demo/DemoContext";
import { sharedKeys } from "@/lib/query-client";
import { getAccessToken } from "@/features/auth/lib/auth-storage";
import { isLiveConnected, restartLiveEvents, startLiveEvents } from "@/lib/live-events";
import { getStoredPermissions, hasModulePermission } from "@/lib/access-control";
import { getEnabledFeatures, subscribeEnabledFeatures, type FeatureId } from "@/lib/enabled-features";
import {
  AUTH_ACCESS_UPDATED_EVENT,
  getStoredEmployee,
  getStoredEmployeeRoleName,
  isStoredEmployeeAdmin,
} from "@/features/auth/lib/auth-storage";
import {
  NAV_META_KEYS,
  findActiveNav,
  getVisibleNavGroups,
  hasFeatureAccess,
  toDemoPath,
  type NavGroup,
  type NavGroupId,
  type NavItem,
  type NavRuntimeMeta,
} from "./navigation";
import { isLiveDataOn } from "@/lib/appearance-prefs";

/** True while the workspace shell is on screen; pages that still render their own chrome check it. */
export const SidebarSuppressionContext = createContext<boolean>(false);

const META_REFRESH_MS = 60_000;
const META_FALLBACK_MS = 5 * 60_000;
const BADGES_START_DELAY_MS = 2_500;
const BADGES_STORAGE_PREFIX = "zodo.shell.badges:";

function readStoredBadges(key: string): NavBadges | undefined {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as NavBadges) : undefined;
  } catch {
    return undefined;
  }
}
const LAST_PATH_STORAGE_KEY = "zodo.shell.lastPathByGroup";

function readLastPaths(): Partial<Record<NavGroupId, string>> {
  try {
    return JSON.parse(sessionStorage.getItem(LAST_PATH_STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
}

interface WorkspaceNavigationValue {
  groups: NavGroup[];
  activeGroup: NavGroup | null;
  activeItem: NavItem | null;
  /** Where a rail click on this group should go: the last module visited in it, else its first. */
  groupEntryPath: (group: NavGroup) => string;
  /** True inside the demo workspace (`/demo/...`). */
  demoMode: boolean;
  /** The URL for a module path: `/demo`-prefixed inside the demo workspace. */
  hrefFor: (path: string) => string;
}

/** Owner/Admin as the old sidebar read it (role name on the stored employee). */
function readOwnerOrAdmin(): boolean {
  const employee = getStoredEmployee();
  if (isStoredEmployeeAdmin(employee)) return true;
  return ["Owner", "Admin", "Super Admin"].includes(getStoredEmployeeRoleName(employee));
}

/** Changes whenever the signed-in user or tenant changes; scopes cached badge counts. */
function readBadgeScope(): string {
  const employee = getStoredEmployee() as { id?: string | number; tenantId?: string | number } | null;
  return `${employee?.tenantId ?? ""}:${employee?.id ?? ""}`;
}

const WorkspaceNavigationContext = createContext<WorkspaceNavigationValue | null>(null);

export function WorkspaceNavigationProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const [enabledFeatures, setEnabledFeatures] = useState<FeatureId[]>(() => getEnabledFeatures());
  const [userPermissions, setUserPermissions] = useState<string[] | null>(() => getStoredPermissions());
  const [isOwnerOrAdmin, setIsOwnerOrAdmin] = useState(readOwnerOrAdmin);
  const demoMode = isDemoPath(location.pathname);
  const [runtimeMeta, setRuntimeMeta] = useState<NavRuntimeMeta>({});
  const lastPaths = useRef(readLastPaths());
  const lastGroupId = useRef<NavGroupId | null>(null);

  useEffect(() => subscribeEnabledFeatures(() => setEnabledFeatures(getEnabledFeatures())), []);

  // One live change stream for the signed-in shell; restarted when the sign-in changes.
  useEffect(() => {
    const stop = startLiveEvents();
    let token = getAccessToken();
    const onAccess = () => {
      const next = getAccessToken();
      if (next === token) return;
      token = next;
      restartLiveEvents();
    };
    window.addEventListener(AUTH_ACCESS_UPDATED_EVENT, onAccess);
    return () => {
      window.removeEventListener(AUTH_ACCESS_UPDATED_EVENT, onAccess);
      stop();
    };
  }, []);

  useEffect(() => {
    // Keep the previous array/object when the stored value is unchanged, so a
    // no-op access refresh doesn't re-render the shell or refetch badges.
    const keepIfSame = <T,>(next: T) => (prev: T) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next);
    const loadAccess = () => {
      try {
        setUserPermissions(keepIfSame(getStoredPermissions()));
        setIsOwnerOrAdmin(readOwnerOrAdmin());
      } catch {
        console.error("Failed to parse permissions");
      }
    };
    loadAccess();
    window.addEventListener("storage", loadAccess);
    window.addEventListener(AUTH_ACCESS_UPDATED_EVENT, loadAccess);
    return () => {
      window.removeEventListener("storage", loadAccess);
      window.removeEventListener(AUTH_ACCESS_UPDATED_EVENT, loadAccess);
    };
  }, []);

  const enabledFeatureSet = useMemo(() => new Set<FeatureId>(enabledFeatures), [enabledFeatures]);

  const groups = useMemo(
    () => getVisibleNavGroups({ enabledFeatures: enabledFeatureSet, userPermissions, isOwnerOrAdmin, demoMode }, runtimeMeta),
    [demoMode, enabledFeatureSet, isOwnerOrAdmin, runtimeMeta, userPermissions],
  );

  // Live badge counts: one request for all of them, cached and shared, refreshed
  // every minute while the tab is visible (not on every route change).
  // Badge endpoints need an explicit grant even for owners/admins (old sidebar rule),
  // so these checks pass isOwnerOrAdmin = false. None in the demo workspace.
  const badgeSources = useMemo(() => {
    if (demoMode || !getAccessToken()) return [] as NavBadgeSource[];
    const canAccess = (featureId?: FeatureId, permissionModule?: string) =>
      hasFeatureAccess(featureId, enabledFeatureSet)
      && hasModulePermission(permissionModule, userPermissions, false);
    const sources: NavBadgeSource[] = [];
    if (canAccess("tasks", "tasks")) sources.push("tasks");
    if (canAccess("leads", "leads")) sources.push("leads");
    if (canAccess("letterbox", "emails")) sources.push("emails");
    if (canAccess("chat", "chat")) sources.push("chat");
    if (canAccess("support", "support")) sources.push("support");
    if (canAccess("letterbox", "notifications")) sources.push("notifications");
    if (canAccess("team")) sources.push("leave");
    return sources;
  }, [demoMode, enabledFeatureSet, userPermissions]);
  const canManageLeave = isOwnerOrAdmin && hasModulePermission("employees", userPermissions, false);

  // Badge counts are seven list requests. They wait until the page's own data has
  // had a head start; the last counts from this session show meanwhile.
  const [badgesDue, setBadgesDue] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setBadgesDue(true), BADGES_START_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);

  const badgesKey = `${BADGES_STORAGE_PREFIX}${readBadgeScope()}:${badgeSources.join(",")}:${canManageLeave ? 1 : 0}`;
  const badgesQuery = useQuery({
    queryKey: [...sharedKeys.navBadges, readBadgeScope(), badgeSources.join(","), canManageLeave],
    queryFn: async () => {
      const badges = await getNavBadges(badgeSources, { canManageLeave });
      try {
        sessionStorage.setItem(badgesKey, JSON.stringify(badges));
      } catch {
        /* storage full or blocked */
      }
      return badges;
    },
    // Last counts from this browser session show instantly; the request refreshes them.
    initialData: () => readStoredBadges(badgesKey),
    initialDataUpdatedAt: 0,
    enabled: badgesDue && badgeSources.length > 0,
    staleTime: META_REFRESH_MS / 2,
    // Settings › Appearance › Live data turns background refreshes off. With the
    // live stream connected, changes arrive as signals and polling is only a safety net.
    refetchInterval: () => (isLiveDataOn() ? (isLiveConnected() ? META_FALLBACK_MS : META_REFRESH_MS) : false),
    placeholderData: keepPreviousData,
  });

  // Moving to another page refreshes counts that are more than a minute old.
  const { dataUpdatedAt: badgesUpdatedAt, refetch: refetchBadges } = badgesQuery;
  useEffect(() => {
    if (badgesUpdatedAt && Date.now() - badgesUpdatedAt > META_REFRESH_MS) void refetchBadges();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  useEffect(() => {
    const badges = demoMode ? DEMO_NAV_BADGES : badgesQuery.data;
    if (!badges) {
      setRuntimeMeta({});
      return;
    }
    const meta: NavRuntimeMeta = {};
    const count = (value: number | undefined, key: string, badgeColor: "red" | "teal" | "gold") => {
      if (value && value > 0) meta[key] = { badge: value, badgeColor };
    };
    count(badges.tasksPending, NAV_META_KEYS.tasks, "red");
    if (badges.leadsRecent !== undefined) meta[NAV_META_KEYS.pipeline] = { isNew: badges.leadsRecent };
    count(badges.emailsUnread, NAV_META_KEYS.letterbox, "teal");
    count(badges.chatUnread, NAV_META_KEYS.chats, "teal");
    count(badges.ticketsActive, NAV_META_KEYS.tickets, "red");
    count(badges.notificationsUnread, NAV_META_KEYS.notifications, "red");
    count(badges.leavePending, NAV_META_KEYS.leaveRequests, "gold");
    setRuntimeMeta(meta);
  }, [badgesQuery.data, demoMode]);

  const active = useMemo(() => findActiveNav(location.pathname, groups), [groups, location.pathname]);

  // Pages outside any module (profile, detail screens) keep the group the user came from.
  const activeGroup = active?.group
    ?? groups.find((group) => group.id === lastGroupId.current)
    ?? null;

  useEffect(() => {
    if (!active) return;
    lastGroupId.current = active.group.id;
    lastPaths.current = { ...lastPaths.current, [active.group.id]: location.pathname + location.search };
    try {
      sessionStorage.setItem(LAST_PATH_STORAGE_KEY, JSON.stringify(lastPaths.current));
    } catch {
      // Session storage is optional; the rail falls back to the group's first module.
    }
  }, [active, location.pathname, location.search]);

  const hrefFor = useCallback((path: string) => (demoMode ? toDemoPath(path) : path), [demoMode]);

  const groupEntryPath = useCallback((group: NavGroup) => {
    const remembered = lastPaths.current[group.id];
    const rememberedPath = remembered?.split("?")[0];
    // A remembered URL is only reused in the same workspace (demo vs signed-in).
    const sameWorkspace = rememberedPath ? isDemoPath(rememberedPath) === demoMode : false;
    const stillAllowed = sameWorkspace && rememberedPath && findActiveNav(rememberedPath, [group]);
    return stillAllowed && remembered ? remembered : hrefFor(group.items[0].path);
  }, [demoMode, hrefFor]);

  const value = useMemo<WorkspaceNavigationValue>(
    () => ({ groups, activeGroup, activeItem: active?.item ?? null, groupEntryPath, demoMode, hrefFor }),
    [active, activeGroup, demoMode, groupEntryPath, groups, hrefFor],
  );

  return <WorkspaceNavigationContext.Provider value={value}>{children}</WorkspaceNavigationContext.Provider>;
}

export function useWorkspaceNavigation(): WorkspaceNavigationValue {
  const value = useContext(WorkspaceNavigationContext);
  if (!value) throw new Error("useWorkspaceNavigation must be used inside WorkspaceNavigationProvider");
  return value;
}
