// src/pages/Notifications.tsx
import { useState, useMemo, useEffect, useCallback, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useToast } from "@/components/ui/use-toast";
import { cn } from "@/lib/utils";
import "./notifications-reference.css";
import {
  getAllNotifications,
  updateNotificationState,
  type NotificationStatePatch,
  markAllAsRead,
  deleteNotification as deleteNotificationApi,
} from "@/features/notifications";
import { resolveNotificationTarget } from "@/features/notifications/utils/notification-navigation";
import { isDemoPath, showDemoBlockedToast } from "@/features/demo/demo-safety";
import { AUTH_ACCESS_UPDATED_EVENT } from "@/features/auth/lib/auth-storage";

// ============================================
// TYPES
// ============================================
import { notificationCategory, matchesNotificationCategory } from "@/features/notifications/utils/notification-category";

interface Notification {
  id: string;
  type: "info" | "success" | "warning" | "error" | "message" | "task" | "deal" | "calendar" | "system" | "mention";
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  starred: boolean;
  archived: boolean;
  actionUrl?: string;
  actionLabel?: string;
  metadata?: Record<string, unknown>;
  sender?: { name: string; avatar?: string };
  category: string;
}

// ============================================
// CONSTANTS
// ============================================
const typeIcons: Record<Notification["type"], string> = {
  info: "fa-regular fa-bell",
  success: "fa-solid fa-circle-check",
  warning: "fa-solid fa-triangle-exclamation",
  error: "fa-solid fa-triangle-exclamation",
  message: "fa-solid fa-comment-dots",
  task: "fa-solid fa-square-check",
  deal: "fa-solid fa-sack-dollar",
  calendar: "fa-regular fa-calendar",
  system: "fa-solid fa-gear",
  mention: "fa-solid fa-at",
};

const categoryMeta: Record<string, { label: string; tone: string }> = {
  finance: { label: "Payments", tone: "green" },
  projects: { label: "Projects", tone: "purple" },
  clients: { label: "Clients", tone: "blue" },
  meetings: { label: "Meetings", tone: "red" },
  system: { label: "System", tone: "orange" },
  team: { label: "Team", tone: "purple" },
  crm: { label: "CRM", tone: "blue" },
  general: { label: "General", tone: "purple" },
};

const categoryOptions = [
  { value: "", label: "All Categories" },
  { value: "finance", label: "Payments" },
  { value: "projects", label: "Projects" },
  { value: "clients", label: "Clients" },
  { value: "meetings", label: "Meetings" },
  { value: "system", label: "System Updates" },
];

const isNotificationType = (value: string): value is Notification["type"] =>
  Object.prototype.hasOwnProperty.call(typeIcons, value);

/** Normalise an API record into the local Notification shape */
const normalise = (n: Record<string, any>): Notification => {
  const type = typeof n.type === "string" ? n.type.toLowerCase() : "info";
  return {
    id: n.id,
    type: isNotificationType(type) ? type : "info",
    title: n.title ?? "",
    message: n.message ?? n.description ?? "",
    timestamp: n.createdAt ?? n.timestamp ?? new Date().toISOString(),
    read: n.isRead ?? n.read ?? false,
    starred: n.starred ?? false,
    archived: n.archived ?? false,
    actionUrl: resolveNotificationTarget({ actionUrl: n.actionUrl, link: n.link, metadata: n.metadata }),
    actionLabel: n.actionLabel,
    metadata: n.metadata,
    sender: n.sender,
    category: notificationCategory({ ...n, actionUrl: resolveNotificationTarget(n) }),
  };
};

const dateParts = (ts: string) => {
  const date = new Date(ts);
  if (isNaN(date.getTime())) return { date: "", time: "" };
  return {
    date: date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
    time: date.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }),
  };
};

function NotificationHeroArt() {
  return (
    <svg viewBox="0 0 640 190" fill="none" aria-hidden="true">
      <g fill="#efeaff">
        <ellipse cx="120" cy="60" rx="46" ry="13" />
        <ellipse cx="152" cy="50" rx="28" ry="9" />
        <ellipse cx="470" cy="42" rx="40" ry="11" />
        <ellipse cx="500" cy="33" rx="22" ry="7" />
        <ellipse cx="300" cy="30" rx="30" ry="9" />
      </g>
      <ellipse cx="360" cy="168" rx="120" ry="16" fill="#e6e0fa" />
      <ellipse cx="360" cy="162" rx="96" ry="13" fill="#f1edff" />
      <g transform="rotate(-12 190 92)">
        <rect x="160" y="78" width="56" height="38" rx="6" fill="#ffd9a0" />
        <path d="M160 84 L 188 104 L 216 84" stroke="#f3b64a" strokeWidth="3" fill="none" strokeLinecap="round" />
      </g>
      <path d="M236 40 l44 -14 -30 30 -6 -8 Z" fill="#5f9df8" />
      <path d="M244 44 l-4 14 10 -10 Z" fill="#3f8cf3" />
      <path d="M214 66 q 18 10 34 4" stroke="#b9c6fb" strokeWidth="2.5" strokeDasharray="1 7" strokeLinecap="round" />
      <g>
        <path d="M360 34 c 6 0 10 4 10 10 v 4 c 26 8 38 30 38 58 c 0 22 6 30 12 36 H 300 c 6 -6 12 -14 12 -36 c 0 -28 12 -50 38 -58 v -4 c 0 -6 4 -10 10 -10 Z" fill="url(#nt-gp)" />
        <path d="M344 146 a 16 16 0 0 0 32 0 Z" fill="#5b4bd1" />
        <circle cx="408" cy="46" r="17" fill="#ef4444" />
        <text x="408" y="52" textAnchor="middle" fontSize="17" fontWeight="800" fill="#ffffff" fontFamily="Inter, sans-serif">3</text>
      </g>
      <g>
        <path d="M470 128 q -4 -24 8 -38 q 10 16 4 38 Z" fill="#7ed491" />
        <path d="M462 130 q -13 -13 -9 -29 q 15 7 15 27 Z" fill="#5cc479" />
        <path d="M486 130 q 13 -13 9 -29 q -15 7 -15 27 Z" fill="#5cc479" />
        <path d="M458 128 h34 l-5 26 h-24 Z" fill="#ffffff" stroke="#e2dcf8" strokeWidth="2" />
      </g>
      <g>
        <rect x="540" y="66" width="72" height="44" rx="14" fill="url(#nt-gb)" />
        <path d="M556 108 l-6 14 18 -12 Z" fill="#7c8cf8" />
        <circle cx="562" cy="88" r="4" fill="#ffffff" />
        <circle cx="576" cy="88" r="4" fill="#ffffff" />
        <circle cx="590" cy="88" r="4" fill="#ffffff" />
      </g>
      <g fill="#a78bfa">
        <path d="M90 118 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3 Z" />
        <path d="M520 130 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3 Z" fill="#8a6cf6" />
        <path d="M270 120 l2.5 7 7 2.5 -7 2.5 -2.5 7 -2.5 -7 -7 -2.5 7 -2.5 Z" fill="#c3b4f9" />
        <circle cx="440" cy="70" r="3.5" fill="#c3b4f9" />
        <circle cx="250" cy="96" r="3" fill="#d9d2f6" />
      </g>
    </svg>
  );
}

function NotificationBannerArt() {
  return (
    <svg viewBox="0 0 360 170" fill="none" aria-hidden="true">
      <ellipse cx="170" cy="152" rx="130" ry="12" fill="#e2dbf9" opacity="0.7" />
      <rect x="70" y="30" width="200" height="112" rx="12" fill="#ffffff" stroke="#ddd6f8" strokeWidth="2.5" />
      <rect x="150" y="142" width="40" height="10" rx="3" fill="#cfc3f7" />
      <rect x="132" y="152" width="76" height="7" rx="3.5" fill="#ddd6f8" />
      <g>
        <circle cx="98" cy="56" r="7" fill="#6c5ce7" />
        <rect x="114" y="50" width="110" height="6" rx="3" fill="#e4def9" />
        <rect x="114" y="60" width="70" height="5" rx="2.5" fill="#efeaff" />
        <circle cx="98" cy="84" r="7" fill="#8ab6fb" />
        <rect x="114" y="78" width="110" height="6" rx="3" fill="#e4def9" />
        <rect x="114" y="88" width="86" height="5" rx="2.5" fill="#efeaff" />
        <circle cx="98" cy="112" r="7" fill="#b3a0fc" />
        <rect x="114" y="106" width="96" height="6" rx="3" fill="#e4def9" />
        <rect x="114" y="116" width="60" height="5" rx="2.5" fill="#efeaff" />
      </g>
      <g>
        <rect x="228" y="18" width="52" height="40" rx="10" fill="url(#nt-gp)" />
        <path d="M254 28 c 3 0 5 2 5 5 v 2 c 7 3 9 9 9 15 h -28 c 0 -6 2 -12 9 -15 v -2 c 0 -3 2 -5 5 -5 Z" fill="#ffffff" />
        <path d="M249 52 a 5 5 0 0 0 10 0 Z" fill="#ffffff" />
      </g>
      <path d="M300 92 l44 -16 -30 32 -6 -8 Z" fill="#8a6cf6" />
      <path d="M308 96 l-4 14 10 -10 Z" fill="#6c5ce7" />
      <path d="M282 118 q 16 10 30 2" stroke="#c3b4f9" strokeWidth="2.5" strokeDasharray="1 7" strokeLinecap="round" />
      <g>
        <path d="M322 128 q -3 -18 6 -28 q 8 12 3 28 Z" fill="#7ed491" />
        <path d="M316 130 q -10 -10 -7 -22 q 11 5 11 20 Z" fill="#5cc479" />
        <path d="M334 130 q 10 -10 7 -22 q -11 5 -11 20 Z" fill="#5cc479" />
        <path d="M314 128 h26 l-4 20 h-18 Z" fill="#ffffff" stroke="#e2dcf8" strokeWidth="2" />
      </g>
      <g fill="#b9a7f8">
        <path d="M52 60 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3 Z" />
        <path d="M300 40 l2.5 7 7 2.5 -7 2.5 -2.5 7 -2.5 -7 -7 -2.5 7 -2.5 Z" />
        <circle cx="40" cy="110" r="3" fill="#d9d2f6" />
      </g>
    </svg>
  );
}

function AlertBellArt() {
  return (
    <svg className="nt-alert-bell" viewBox="0 0 120 120" fill="none" aria-hidden="true">
      <path d="M60 18 c 5 0 9 4 9 9 v 4 c 20 7 28 24 28 45 c 0 16 5 22 9 27 H 14 c 4 -5 9 -11 9 -27 c 0 -21 8 -38 28 -45 v -4 c 0 -5 4 -9 9 -9 Z" fill="url(#nt-gold)" />
      <path d="M48 105 a 12 12 0 0 0 24 0 Z" fill="#e09a1a" />
      <circle cx="92" cy="30" r="14" fill="#ef4444" />
      <text x="92" y="36" textAnchor="middle" fontSize="15" fontWeight="800" fill="#ffffff" fontFamily="Inter, sans-serif">1</text>
      <g fill="#ffffff" opacity="0.85">
        <path d="M18 40 l2.5 6 6 2.5 -6 2.5 -2.5 6 -2.5 -6 -6 -2.5 6 -2.5 Z" />
        <path d="M102 78 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2 Z" />
      </g>
    </svg>
  );
}

// ============================================
// MAIN COMPONENT
// ============================================
const NotificationsPage = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const demoMode = isDemoPath(pathname);
  const { toast } = useToast();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "unread" | "read" | "starred" | "archived">("all");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const requestVersion = useRef(0);
  const sessionVersion = useRef(0);
  const pending = useRef(false);

  // ── Fetch ───────────────────────────────────────────
  const fetchNotifications = useCallback(async () => {
    if (pending.current) return;
    const version = ++requestVersion.current;
    try {
      setLoading(true);
      setLoadError(false);
      const data = await getAllNotifications();
      if (version !== requestVersion.current) return;
      setNotifications(data.map(normalise));
      setSelectedIds(previous => new Set([...previous].filter(id => data.some(item => item.id === id))));
    } catch (err) {
      if (version !== requestVersion.current) return;
      console.error("Failed to load notifications", err);
      setNotifications([]);
      setSelectedIds(new Set());
      setLoadError(true);
      toast({ title: "Error", description: "Failed to load notifications", variant: "destructive" });
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    const refresh = () => void fetchNotifications();
    const openPreferences = () => navigate(`${demoMode ? "/demo" : ""}/settings/notifications`);
    const invalidate = () => {
      sessionVersion.current++;
      requestVersion.current++;
    };
    const resetSession = () => {
      invalidate();
      pending.current = false;
      setSaving(false);
      setNotifications([]);
      setSelectedIds(new Set());
      void fetchNotifications();
    };
    resetSession();
    window.addEventListener("zodo:notifications-refresh", refresh);
    window.addEventListener("zodo:notifications-preferences", openPreferences);
    window.addEventListener(AUTH_ACCESS_UPDATED_EVENT, resetSession);
    const storageChanged = (event: StorageEvent) => {
      if (!event.key || ["user", "tenant", "employee", "accessToken", "token"].includes(event.key)) resetSession();
    };
    window.addEventListener("storage", storageChanged);
    return () => {
      invalidate();
      window.removeEventListener("zodo:notifications-refresh", refresh);
      window.removeEventListener("zodo:notifications-preferences", openPreferences);
      window.removeEventListener(AUTH_ACCESS_UPDATED_EVENT, resetSession);
      window.removeEventListener("storage", storageChanged);
    };
  }, [fetchNotifications, navigate, demoMode]);

  useEffect(() => { setSelectedIds(new Set()); }, [statusFilter, categoryFilter, searchQuery]);

  useEffect(() => {
    if (!categoryMenuOpen && !menuId) return;
    const close = () => { setCategoryMenuOpen(false); setMenuId(null); };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") close(); };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [categoryMenuOpen, menuId]);

  // Stats
  const stats = useMemo(() => ({
    total: notifications.filter(n => !n.archived).length,
    unread: notifications.filter(n => !n.read && !n.archived).length,
    starred: notifications.filter(n => n.starred && !n.archived).length,
    archived: notifications.filter(n => n.archived).length,
  }), [notifications]);

  // Filtered
  const filtered = useMemo(() => {
    let result = notifications.filter(n => statusFilter === "archived" ? n.archived : !n.archived);
    if (statusFilter === "unread") result = result.filter(n => !n.read);
    else if (statusFilter === "read") result = result.filter(n => n.read);
    else if (statusFilter === "starred") result = result.filter(n => n.starred);
    if (categoryFilter) result = result.filter(n => matchesNotificationCategory(n, categoryFilter));
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter(n => n.title.toLowerCase().includes(q) || n.message.toLowerCase().includes(q));
    }
    return result;
  }, [notifications, statusFilter, categoryFilter, searchQuery]);

  // Grouped by time
  const grouped = useMemo(() => {
    const now = new Date();
    const today: Notification[] = [], yesterday: Notification[] = [], older: Notification[] = [];
    const todayStart = new Date(now); todayStart.setHours(0, 0, 0, 0);
    const yesterdayStart = new Date(todayStart); yesterdayStart.setDate(yesterdayStart.getDate() - 1);
    filtered.forEach(n => {
      const ts = new Date(n.timestamp);
      if (ts >= todayStart) today.push(n);
      else if (ts >= yesterdayStart) yesterday.push(n);
      else older.push(n);
    });
    return { today, yesterday, older };
  }, [filtered]);

  async function mutate<T>(operation: () => Promise<T>, apply: (result: T) => void, title?: string) {
    if (demoMode) { showDemoBlockedToast(); return; }
    if (pending.current || loading || loadError) return;
    const session = sessionVersion.current;
    pending.current = true;
    setSaving(true);
    requestVersion.current++;
    try {
      const result = await operation();
      if (session !== sessionVersion.current) return;
      apply(result);
      window.dispatchEvent(new Event("zodo:notifications-changed"));
      if (title) toast({ title });
    } catch {
      if (session === sessionVersion.current) {
        toast({ title: "Update failed", description: "Notification changes could not be saved. Please try again.", variant: "destructive" });
      }
    } finally {
      if (session === sessionVersion.current) { pending.current = false; setSaving(false); }
    }
  }
  const changeState = (ids: string[], patch: NotificationStatePatch, title?: string) => mutate(
    () => updateNotificationState(ids, patch),
    (updated) => {
      const byId = new Map(updated.map(item => [item.id, normalise(item)]));
      setNotifications(previous => previous.map(item => byId.get(item.id) ?? item));
      setSelectedIds(previous => new Set([...previous].filter(id => !byId.has(id))));
    }, title
  );
  const markAsRead = (id: string) => changeState([id], { isRead: true });
  const openTarget = useCallback((target?: string) => {
    if (!target) return;
    if (/^https?:\/\//i.test(target)) {
      window.open(target, "_blank", "noopener,noreferrer");
      return;
    }
    navigate(demoMode && !isDemoPath(target) ? `/demo${target}` : target);
  }, [navigate, demoMode]);
  const handleOpenNotification = async (notification: Notification) => {
    const session = sessionVersion.current;
    if (!notification.read && !demoMode) {
      await markAsRead(notification.id);
    }
    if (session === sessionVersion.current) openTarget(notification.actionUrl);
  };
  const markAsUnread = (id: string) => changeState([id], { isRead: false });
  const toggleStar = (id: string) => changeState([id], { starred: !notifications.find(n => n.id === id)?.starred });
  const archiveNotification = (id: string) => {
    const archived = !notifications.find(n => n.id === id)?.archived;
    return changeState([id], { archived }, archived ? "Archived" : "Moved to inbox");
  };
  const deleteNotifications = (ids: string[]) => mutate(
    () => Promise.allSettled(ids.map(id => deleteNotificationApi(id))),
    (results) => {
      const deleted = new Set(ids.filter((_, index) => results[index].status === "fulfilled"));
      setNotifications(previous => previous.filter(item => !deleted.has(item.id)));
      setSelectedIds(previous => new Set([...previous].filter(id => !deleted.has(id))));
      if (deleted.size) toast({ title: "Deleted", description: `${deleted.size} notification(s) deleted.` });
      if (deleted.size !== ids.length) toast({ title: "Delete failed", description: "Some notifications could not be deleted. Please try again.", variant: "destructive" });
    }
  );
  const handleDeleteNotification = (id: string) => deleteNotifications([id]);
  const handleMarkAllRead = () => mutate(markAllAsRead,
    () => setNotifications(previous => previous.map(item => ({ ...item, read: true }))), "All notifications marked as read"
  );
  const bulkMarkRead = () => changeState([...selectedIds], { isRead: true }, "Marked as read");
  const bulkArchive = () => changeState([...selectedIds], { archived: statusFilter !== "archived" }, statusFilter === "archived" ? "Moved to inbox" : "Archived");
  const bulkDelete = () => deleteNotifications([...selectedIds]);

  const toggleSelected = (id: string) => {
    setSelectedIds(previous => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const renderNotification = (n: Notification) => {
    const meta = categoryMeta[n.category] || categoryMeta.general;
    const { date, time } = dateParts(n.timestamp);
    const menuOpen = menuId === n.id;
    return (
      <div
        key={n.id}
        data-notification-id={n.id}
        className="nt-item"
        role="button"
        tabIndex={0}
        onClick={() => void handleOpenNotification(n)}
        onKeyDown={(event) => { if (event.key === "Enter" && event.target === event.currentTarget) void handleOpenNotification(n); }}
      >
        <span className={cn("nt-dot", n.read ? "read" : "unread")} aria-hidden="true" />
        <span className={cn("nt-ico", meta.tone)}><i className={typeIcons[n.type]} aria-hidden="true" /></span>
        <div className="nt-body">
          <div className="nt-title-row">
            <strong>{n.title}</strong>
            {!n.read && <span className="nt-new-badge">New</span>}
          </div>
          <p>{n.message}</p>
          <span className={cn("nt-cat", `c-${meta.tone}`)}>{meta.label}</span>
        </div>
        <div className="nt-meta">
          <button
            type="button"
            className={cn("nt-check", selectedIds.has(n.id) && "checked")}
            aria-label={selectedIds.has(n.id) ? `Deselect ${n.title}` : `Select ${n.title}`}
            aria-pressed={selectedIds.has(n.id)}
            onClick={(event) => { event.stopPropagation(); toggleSelected(n.id); }}
          >
            <i className={selectedIds.has(n.id) ? "fa-solid fa-circle-check" : "fa-regular fa-circle"} aria-hidden="true" />
          </button>
          <span className="nt-date">{date}<br />{time}</span>
          <button
            type="button"
            className={cn("nt-star", n.starred && "starred")}
            aria-label={n.starred ? "Unstar notification" : "Star notification"}
            disabled={saving}
            onClick={(event) => { event.stopPropagation(); void toggleStar(n.id); }}
          >
            <i className={n.starred ? "fa-solid fa-star" : "fa-regular fa-star"} aria-hidden="true" />
          </button>
          <div className="nt-more-wrap">
            <button
              type="button"
              className="nt-more"
              aria-label="Notification actions"
              aria-haspopup="true"
              aria-expanded={menuOpen}
              onClick={(event) => { event.stopPropagation(); setMenuId(menuOpen ? null : n.id); }}
            >
              <i className="fa-solid fa-ellipsis" aria-hidden="true" />
            </button>
            <div className={cn("fm-menu nt-menu", menuOpen && "open")} role="menu" onClick={(event) => event.stopPropagation()}>
              <button type="button" disabled={saving} onClick={() => { setMenuId(null); if (n.read) markAsUnread(n.id); else markAsRead(n.id); }}>{n.read ? "Mark as Unread" : "Mark as Read"}</button>
              <button type="button" disabled={saving} onClick={() => { setMenuId(null); void archiveNotification(n.id); }}>{n.archived ? "Unarchive" : "Archive"}</button>
              <button type="button" disabled={saving} onClick={() => { setMenuId(null); void handleDeleteNotification(n.id); }}>Delete</button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderGroup = (title: string, items: Notification[]) => {
    if (items.length === 0) return null;
    return (
      <div key={title}>
        <div className="nt-day-label">{title}</div>
        <div className="nt-list">{items.map(renderNotification)}</div>
      </div>
    );
  };

  const readCount = Math.max(0, stats.total - stats.unread);
  const insightTotal = Math.max(1, stats.total);
  const unreadPercent = Math.round((stats.unread / insightTotal) * 100);
  const readPercent = Math.round((readCount / insightTotal) * 100);
  const starredPercent = Math.max(0, 100 - unreadPercent - readPercent);
  const openPreferences = () => {
    const prefix = window.location.pathname.startsWith("/demo") ? "/demo" : "";
    navigate(`${prefix}/settings/notifications`);
  };
  const quickFilters = [
    { label: "Payments", category: "finance", icon: "fa-solid fa-sack-dollar", tone: "green" },
    { label: "Projects", category: "projects", icon: "fa-regular fa-folder", tone: "purple" },
    { label: "Clients", category: "clients", icon: "fa-regular fa-user", tone: "blue" },
    { label: "Meetings", category: "meetings", icon: "fa-regular fa-calendar", tone: "red" },
    { label: "System Updates", category: "system", icon: "fa-solid fa-gear", tone: "orange" },
  ];
  const categoryLabel = categoryOptions.find(option => option.value === categoryFilter)?.label || "All Categories";
  const activeFilterLabel = statusFilter === "archived" ? "Archived" : "All";

  return (
    <div className="content-area nt-page">
      <div className="nt-layout">
        <div className="nt-main">
          <div className="nt-head">
            <div className="nt-head-text">
              <h1 className="nt-title">Notifications</h1>
              <p className="nt-sub">Stay updated with important activities and alerts across your workspace.</p>
            </div>
            <div className="nt-hero-art" aria-hidden="true"><NotificationHeroArt /></div>
          </div>

          <div className="nt-stats" aria-label="Notification statistics">
            <div className="nt-stat-card" role="button" tabIndex={0} onClick={() => setStatusFilter("unread")} onKeyDown={(event) => { if (event.key === "Enter") setStatusFilter("unread"); }}>
              <div className="nt-stat-text"><span className="nt-stat-label">Unread</span><strong>{stats.unread}</strong><small>New notifications</small></div>
              <span className="nt-stat-ico purple"><i className="fa-regular fa-bell" aria-hidden="true" /></span>
            </div>
            <div className="nt-stat-card" role="button" tabIndex={0} onClick={() => setStatusFilter("starred")} onKeyDown={(event) => { if (event.key === "Enter") setStatusFilter("starred"); }}>
              <div className="nt-stat-text"><span className="nt-stat-label c-orange">Starred</span><strong>{stats.starred}</strong><small>Important updates</small></div>
              <span className="nt-stat-ico orange"><i className="fa-regular fa-star" aria-hidden="true" /></span>
            </div>
            <div className="nt-stat-card" role="button" tabIndex={0} onClick={() => setStatusFilter("all")} onKeyDown={(event) => { if (event.key === "Enter") setStatusFilter("all"); }}>
              <div className="nt-stat-text"><span className="nt-stat-label c-blue">Total</span><strong>{stats.total}</strong><small>All notifications</small></div>
              <span className="nt-stat-ico blue"><i className="fa-regular fa-file-lines" aria-hidden="true" /></span>
            </div>
            <div className="nt-stat-card" role="button" tabIndex={0} onClick={() => setStatusFilter("archived")} onKeyDown={(event) => { if (event.key === "Enter") setStatusFilter("archived"); }}>
              <div className="nt-stat-text"><span className="nt-stat-label c-green">Archived</span><strong>{stats.archived}</strong><small>Stored notifications</small></div>
              <span className="nt-stat-ico green"><i className="fa-solid fa-box-archive" aria-hidden="true" /></span>
            </div>
          </div>

          <section className="nt-banner">
            <div className="nt-banner-text">
              <h2>Stay Ahead, Stay Informed</h2>
              <p>Never miss an important update. Enable real-time notifications and keep your team in the loop.</p>
              <button type="button" className="nt-banner-btn" onClick={openPreferences}>Manage Preferences <i className="fa-solid fa-arrow-right" aria-hidden="true" /></button>
            </div>
            <div className="nt-banner-art" aria-hidden="true"><NotificationBannerArt /></div>
          </section>

          <div className="nt-shell">
            <div className="nt-toolbar">
              <div className="nt-search">
                <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
                <input
                  ref={searchRef}
                  type="text"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search notifications..."
                  aria-label="Search notifications"
                />
              </div>
              <div className="nt-tabs" role="tablist" aria-label="Notification status">
                {(["all", "unread", "read", "starred"] as const).map(status => (
                  <button
                    key={status}
                    type="button"
                    role="tab"
                    aria-selected={statusFilter === status}
                    className={cn("nt-tab", statusFilter === status && "active")}
                    onClick={() => setStatusFilter(status)}
                  >
                    {status.charAt(0).toUpperCase() + status.slice(1)}
                  </button>
                ))}
              </div>
              <div className="sp-drop-wrap nt-cat-wrap">
                <button
                  type="button"
                  className="nt-cat-btn"
                  aria-haspopup="true"
                  aria-expanded={categoryMenuOpen}
                  onClick={(event) => { event.stopPropagation(); setCategoryMenuOpen(!categoryMenuOpen); }}
                >
                  <i className="fa-solid fa-sliders" aria-hidden="true" /> <span>{categoryLabel}</span> <i className="fa-solid fa-chevron-down" aria-hidden="true" />
                </button>
                <div className={cn("fm-menu nt-cat-menu", categoryMenuOpen && "open")} role="menu" onClick={(event) => event.stopPropagation()}>
                  {categoryOptions.map(option => (
                    <button
                      key={option.value || "all"}
                      type="button"
                      className={cn(categoryFilter === option.value && "active")}
                      onClick={() => { setCategoryFilter(option.value); setCategoryMenuOpen(false); }}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                className="nt-cat-btn nt-read-all"
                disabled={loading || saving || !notifications.some(n => !n.read)}
                onClick={handleMarkAllRead}
              >
                <i className="fa-solid fa-check-double" aria-hidden="true" /> <span>Mark All Read</span>
              </button>
            </div>

            {selectedIds.size > 0 && (
              <div className="nt-bulk">
                <span>{selectedIds.size} selected</span>
                <button type="button" disabled={saving} onClick={bulkMarkRead}><i className="fa-solid fa-check-double" aria-hidden="true" /> Mark Read</button>
                <button type="button" disabled={saving} onClick={bulkArchive}><i className="fa-solid fa-box-archive" aria-hidden="true" /> {statusFilter === "archived" ? "Unarchive" : "Archive"}</button>
                <button type="button" disabled={saving} className="danger" onClick={bulkDelete}><i className="fa-regular fa-trash-can" aria-hidden="true" /> Delete</button>
                <button type="button" className="ghost" onClick={() => setSelectedIds(new Set())}>Clear</button>
              </div>
            )}

            {activeFilterLabel === "Archived" && (
              <div className="nt-day-label">ARCHIVED</div>
            )}

            {loading ? (
              <div className="nt-empty"><i className="fa-solid fa-spinner fa-spin" aria-hidden="true" /><p>Loading notifications...</p></div>
            ) : loadError ? (
              <div className="nt-empty" role="alert">
                <i className="fa-solid fa-triangle-exclamation" aria-hidden="true" />
                <p>Notifications unavailable</p>
                <button type="button" className="nt-alert-btn" onClick={() => void fetchNotifications()}>Retry</button>
              </div>
            ) : filtered.length === 0 ? (
              <div className="nt-empty"><i className="fa-regular fa-bell-slash" aria-hidden="true" /><p>No notifications match your filters</p></div>
            ) : statusFilter === "archived" ? (
              <div className="nt-list">{filtered.map(renderNotification)}</div>
            ) : (
              <>
                {renderGroup("TODAY", grouped.today)}
                {renderGroup("YESTERDAY", grouped.yesterday)}
                {renderGroup("EARLIER", grouped.older)}
              </>
            )}
          </div>
        </div>

        <aside className="nt-side">
          <div className="nt-card">
            <div className="nt-card-head"><strong>Notification Insights</strong></div>
            <div className="nt-insights">
              <svg className="nt-donut" viewBox="0 0 120 120" aria-hidden="true">
                <circle cx="60" cy="60" r="44" fill="none" stroke="#f0eef8" strokeWidth="16" />
                <circle cx="60" cy="60" r="44" fill="none" stroke="#6c5ce7" strokeWidth="16" pathLength="100" strokeDasharray={`${unreadPercent} ${100 - unreadPercent}`} strokeDashoffset="25" strokeLinecap="butt" />
                <circle cx="60" cy="60" r="44" fill="none" stroke="#3f8cf3" strokeWidth="16" pathLength="100" strokeDasharray={`${readPercent} ${100 - readPercent}`} strokeDashoffset={25 - unreadPercent} strokeLinecap="butt" />
                <circle cx="60" cy="60" r="44" fill="none" stroke="#f5a623" strokeWidth="16" pathLength="100" strokeDasharray={`${starredPercent} ${100 - starredPercent}`} strokeDashoffset={25 - unreadPercent - readPercent} strokeLinecap="butt" />
              </svg>
              <div className="nt-legend">
                <div className="nt-legend-row"><span className="nt-legend-dot purple" /><span>Unread</span><strong>{stats.unread} ({unreadPercent}%)</strong></div>
                <div className="nt-legend-row"><span className="nt-legend-dot blue" /><span>Read</span><strong>{readCount} ({readPercent}%)</strong></div>
                <div className="nt-legend-row"><span className="nt-legend-dot orange" /><span>Starred</span><strong>{stats.starred} ({starredPercent}%)</strong></div>
              </div>
            </div>
            <button type="button" className="nt-insights-btn" onClick={() => navigate(`${demoMode ? "/demo" : ""}/analytics`)}>
              <i className="fa-solid fa-chart-line" aria-hidden="true" /> View Full Insights <i className="fa-solid fa-arrow-right" aria-hidden="true" />
            </button>
          </div>

          <div className="nt-card">
            <div className="nt-card-head"><strong>Quick Filters</strong></div>
            <div className="nt-qf-list">
              {quickFilters.map(filter => (
                <button
                  key={filter.category}
                  type="button"
                  className="nt-qf-item"
                  onClick={() => { setStatusFilter("all"); setCategoryFilter(filter.category); }}
                >
                  <span className={cn("nt-qf-ico", filter.tone)}><i className={filter.icon} aria-hidden="true" /></span>
                  <span>{filter.label}</span>
                  <strong>{notifications.filter(n => !n.archived && matchesNotificationCategory(n, filter.category)).length}</strong>
                </button>
              ))}
            </div>
            <button type="button" className="nt-qf-all" onClick={() => setCategoryFilter("")}>View All Categories <i className="fa-solid fa-arrow-right" aria-hidden="true" /></button>
          </div>

          <div className="nt-alert-card">
            <div className="nt-alert-text">
              <strong>Never miss an update!</strong>
              <p>Enable browser notifications and get real-time alerts.</p>
              <button type="button" className="nt-alert-btn" onClick={openPreferences}>Enable Notifications</button>
            </div>
            <AlertBellArt />
          </div>
        </aside>
      </div>

      <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
        <defs>
          <linearGradient id="nt-gp" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#9480f8" />
            <stop offset="100%" stopColor="#6c5ce7" />
          </linearGradient>
          <linearGradient id="nt-gb" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#82a6fb" />
            <stop offset="100%" stopColor="#5f7cf9" />
          </linearGradient>
          <linearGradient id="nt-gold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffd76a" />
            <stop offset="100%" stopColor="#f5a623" />
          </linearGradient>
        </defs>
      </svg>

      <button type="button" className="nt-fab" aria-label="Focus notification search" onClick={() => searchRef.current?.focus()}>
        <i className="fa-solid fa-wand-magic-sparkles" aria-hidden="true" />
      </button>
    </div>
  );
};

export default NotificationsPage;
