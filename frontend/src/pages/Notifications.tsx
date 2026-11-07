// src/pages/Notifications.tsx
import { useState, useMemo, useEffect, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useLocation, useNavigate } from "react-router-dom";
// import { Sidebar } from "@/components/Sidebar"; // Removed: global sidebar in App.tsx
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/use-toast";
import { cn } from "@/lib/utils";
import "./notifications-reference.css";
import useIsMobile from "@/hooks/useIsMobile";
import {
  Bell, BellOff, BellRing, Search, X, CheckCheck, Trash2,
  Archive, ArchiveRestore, Mail, MailOpen, Users, Calendar,
  DollarSign, Settings, AlertTriangle, CheckCircle2, Info, MessageSquare,
  Star, StarOff, Sparkles, TrendingUp, RefreshCw, Loader2,
  ArrowRight, FolderKanban, UserRound,
  type LucideIcon,
} from "lucide-react";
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
const typeConfig: Record<Notification["type"], { icon: LucideIcon; color: string; bg: string }> = {
  info: { icon: Info, color: "text-blue-600", bg: "bg-blue-100" },
  success: { icon: CheckCircle2, color: "text-green-600", bg: "bg-green-100" },
  warning: { icon: AlertTriangle, color: "text-amber-600", bg: "bg-amber-100" },
  error: { icon: AlertTriangle, color: "text-red-600", bg: "bg-red-100" },
  message: { icon: MessageSquare, color: "text-[#6c5ce7]", bg: "bg-[#6c5ce7]/10" },
  task: { icon: CheckCircle2, color: "text-purple-600", bg: "bg-purple-100" },
  deal: { icon: DollarSign, color: "text-green-600", bg: "bg-green-100" },
  calendar: { icon: Calendar, color: "text-[#6c5ce7]", bg: "bg-[#6c5ce7]/10" },
  system: { icon: Settings, color: "text-[#475569]", bg: "bg-[#F1F5F9]" },
  mention: { icon: Users, color: "text-[#6c5ce7]", bg: "bg-[#6c5ce7]/10" },
};

const categoryOptions = [
  { value: "all", label: "All Categories" },
  { value: "general", label: "General" },
  { value: "crm", label: "CRM" },
  { value: "projects", label: "Projects" },
  { value: "clients", label: "Clients" },
  { value: "meetings", label: "Meetings" },
  { value: "finance", label: "Finance" },
  { value: "team", label: "Team" },
  { value: "system", label: "System" },
];

const isNotificationType = (value: string): value is Notification["type"] =>
  Object.prototype.hasOwnProperty.call(typeConfig, value);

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

const formatTimestamp = (ts: string) => {
  const now = new Date();
  const date = new Date(ts);
  if (isNaN(date.getTime())) return "";
  const diff = (now.getTime() - date.getTime()) / 1000;
  if (diff < 60) return "Just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 172800) return "Yesterday";
  return date.toLocaleDateString("en-CA", { month: "short", day: "numeric" });
};

const getInitials = (name: string) => name.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2);

function NotificationHeroArt() {
  return (
    <svg viewBox="0 0 280 112" role="img" aria-label="Notification center illustration">
      <defs>
        <linearGradient id="notificationBellGradient" x1="0" x2="1">
          <stop stopColor="#8d7cf5" />
          <stop offset="1" stopColor="#6255dc" />
        </linearGradient>
      </defs>
      <path d="M52 93c28-20 46-22 74-14 31 9 61 6 91-9" fill="none" stroke="#e5e1fb" strokeWidth="10" strokeLinecap="round" />
      <path d="M151 73c-13 0-24-4-24-11 8-7 10-18 10-31 0-12 7-21 18-23v-3a4 4 0 0 1 8 0v3c11 2 18 11 18 23 0 13 2 24 10 31 0 7-11 11-24 11Z" fill="url(#notificationBellGradient)" />
      <path d="M150 76h18c-1 8-5 12-9 12s-8-4-9-12Z" fill="#5144c4" />
      <circle cx="193" cy="18" r="12" fill="#ef6a6a" />
      <text x="193" y="22" textAnchor="middle" fill="#fff" fontSize="10" fontWeight="800">3</text>
      <path d="m74 25 29-11 8 19-30 12Z" fill="#ffd985" />
      <path d="m74 25 19 7 10-18" fill="none" stroke="#efb944" strokeWidth="2" />
      <path d="M212 31h40a8 8 0 0 1 8 8v15a8 8 0 0 1-8 8h-14l-9 9 2-9h-19a8 8 0 0 1-8-8V39a8 8 0 0 1 8-8Z" fill="#7180ea" />
      <circle cx="220" cy="47" r="2.5" fill="#fff" /><circle cx="231" cy="47" r="2.5" fill="#fff" /><circle cx="242" cy="47" r="2.5" fill="#fff" />
      <path d="m112 7 18-6-8 18-3-7Z" fill="#5ca6ed" />
      <path d="M211 79c0-14 5-24 12-29 7 8 8 18 4 30m3-1c1-11 7-19 16-23 3 10 0 19-9 27" fill="#76d0a0" />
      <path d="M209 80h31l-4 25h-23Z" fill="#dff5e9" />
      <g fill="#d3ccfb"><path d="m42 15 3 8 8 3-8 3-3 8-3-8-8-3 8-3Z"/><path d="m193 92 2 6 6 2-6 2-2 6-2-6-6-2 6-2Z"/></g>
    </svg>
  );
}

function NotificationPreferenceArt() {
  return (
    <svg viewBox="0 0 260 116" aria-hidden>
      <rect x="38" y="18" width="145" height="83" rx="12" fill="#fff" stroke="#ded8fb" strokeWidth="2" />
      <rect x="52" y="31" width="18" height="18" rx="5" fill="#6c5ce7" />
      <circle cx="61" cy="40" r="3" fill="#fff" />
      <path d="M82 37h65M82 45h43M52 61h94M52 70h75M52 84h102" stroke="#cbc6ed" strokeWidth="5" strokeLinecap="round" />
      <rect x="162" y="7" width="43" height="43" rx="10" fill="#7464ea" />
      <path d="M175 34h17c-3-4-4-7-4-11 0-4-2-7-5-7s-5 3-5 7c0 4-1 7-3 11Z" fill="#fff" />
      <path d="m204 65 36-17-13 39-8-12-12 12Z" fill="#7264eb" />
      <path d="M209 91c0-10 4-17 10-21 4 6 5 13 2 22m4-1c1-8 5-14 12-17 2 7 0 14-6 20" fill="#7ed2a2" />
      <path d="M205 91h34l-5 20h-25Z" fill="#fff" stroke="#ded8fb" />
      <g fill="#cfc8fb"><path d="m17 49 3 8 8 3-8 3-3 8-3-8-8-3 8-3Z"/><path d="m220 16 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/></g>
    </svg>
  );
}

// ============================================
// MAIN COMPONENT
// ============================================
const NotificationsPage = () => {
  const { isMobile } = useIsMobile();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const demoMode = isDemoPath(pathname);
  const { toast } = useToast();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "unread" | "read" | "starred" | "archived">("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(false);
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

  // Stats
  const stats = useMemo(() => ({
    total: notifications.filter(n => !n.archived).length,
    unread: notifications.filter(n => !n.read && !n.archived).length,
    starred: notifications.filter(n => n.starred && !n.archived).length,
    archived: notifications.filter(n => n.archived).length,
  }), [notifications]);

  // AI Insights
  const aiInsights = useMemo(() => {
    const insights: { icon: LucideIcon; text: string; type: string }[] = [];
    if (stats.unread > 5) insights.push({ icon: BellRing, text: `${stats.unread} unread notifications — you may be falling behind.`, type: "warning" });
    const urgentCount = notifications.filter(n => !n.archived && !n.read && (n.type === "error" || n.type === "warning")).length;
    if (urgentCount > 0) insights.push({ icon: AlertTriangle, text: `${urgentCount} urgent notification${urgentCount > 1 ? 's' : ''} requiring attention.`, type: "danger" });
    const dealsToday = notifications.filter(n => !n.archived && n.type === "deal" && (Date.now() - new Date(n.timestamp).getTime()) < 86400000).length;
    if (dealsToday > 0) insights.push({ icon: TrendingUp, text: `${dealsToday} deal update${dealsToday > 1 ? 's' : ''} today — check your pipeline.`, type: "success" });
    return insights;
  }, [notifications, stats]);

  // Filtered
  const filtered = useMemo(() => {
    let result = notifications.filter(n => statusFilter === "archived" ? n.archived : !n.archived);
    if (statusFilter === "unread") result = result.filter(n => !n.read);
    else if (statusFilter === "read") result = result.filter(n => n.read);
    else if (statusFilter === "starred") result = result.filter(n => n.starred);
    if (categoryFilter !== "all") result = result.filter(n => matchesNotificationCategory(n, categoryFilter));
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

  const renderNotification = (n: Notification) => {
    const config = typeConfig[n.type] || typeConfig.info;
    const Icon = config.icon;
    return (
      <motion.div key={n.id} data-notification-id={n.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 10 }}
        onClick={() => void handleOpenNotification(n)}
        className={cn("group flex items-start gap-4 p-4 border-b border-[rgba(15,23,42,0.06)] transition-colors cursor-pointer",
          !n.read ? "bg-[#6c5ce7]/5 hover:bg-[#6c5ce7]/8" : "hover:bg-[#F8FAFC]")}>
        {/* Checkbox + Icon */}
        <div className="flex items-center gap-3 pt-0.5" onClick={(e) => e.stopPropagation()}>
          {!isMobile ? (
            <Checkbox checked={selectedIds.has(n.id)} aria-label={`Select ${n.title}`}
              disabled={saving || (!selectedIds.has(n.id) && selectedIds.size >= 100)}
              onCheckedChange={(checked) => {
                const nextIds = new Set(selectedIds);
                if (checked && nextIds.size < 100) nextIds.add(n.id);
                else nextIds.delete(n.id);
                setSelectedIds(nextIds);
              }}
              className="border-slate-300 data-[state=checked]:bg-[#6c5ce7] data-[state=checked]:border-[#8b5cf6]" />
          ) : null}
          <div className={cn("w-10 h-10 rounded-md flex items-center justify-center shrink-0", config.bg)}>
            {n.sender ? (
              <span className={cn("text-xs font-bold", config.color)}>{getInitials(n.sender.name)}</span>
            ) : (
              <Icon size={18} className={config.color} />
            )}
          </div>
        </div>
        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                {!n.read && <div className="w-2 h-2 rounded-full bg-[#6c5ce7] shrink-0" />}
                <p className={cn("text-sm truncate", !n.read ? "font-semibold text-[#0F172A]" : "font-medium text-[#475569]")}>{n.title}</p>
              </div>
              <p className="text-xs text-[#94A3B8] mt-0.5 line-clamp-2">{n.message}</p>
              {n.sender && <p className="text-xs text-[#94A3B8] mt-1">from {n.sender.name}</p>}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <span className="text-xs text-[#94A3B8] whitespace-nowrap">{formatTimestamp(n.timestamp)}</span>
              {isMobile ? (
                <motion.button disabled={saving} whileTap={{ scale: 0.92 }} onClick={(e) => { e.stopPropagation(); void toggleStar(n.id); }}
                  className="p-1.5 rounded-md hover:bg-white/10 transition-colors" title={n.starred ? "Unstar" : "Star"}>
                  {n.starred ? <Star size={14} className="text-amber-500 fill-amber-500" /> : <StarOff size={14} className="text-[#94A3B8]" />}
                </motion.button>
              ) : null}
            </div>
          </div>
          {/* Actions */}
          <div className="flex items-center gap-2 mt-2">
            {n.actionLabel && (
              <Button size="sm" variant="outline" className="h-7 text-xs rounded-md border-[rgba(15,23,42,0.06)] text-[#6c5ce7]"
                onClick={(e) => {
                  e.stopPropagation();
                  void handleOpenNotification(n);
                }}>
                {n.actionLabel}
              </Button>
            )}
            <div className="flex-1" />
            <div className={cn("flex items-center gap-0.5 transition-opacity", isMobile ? "opacity-100" : "opacity-0 group-hover:opacity-100")}>
              <motion.button disabled={saving} whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }} onClick={(e) => { e.stopPropagation(); void toggleStar(n.id); }}
                className="p-1.5 rounded-md hover:bg-white/10 transition-colors" title={n.starred ? "Unstar" : "Star"}>
                {n.starred ? <Star size={14} className="text-amber-500 fill-amber-500" /> : <StarOff size={14} className="text-[#94A3B8]" />}
              </motion.button>
              <motion.button disabled={saving} whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }} onClick={(e) => {
                e.stopPropagation();
                if (n.read) markAsUnread(n.id);
                else markAsRead(n.id);
              }}
                className="p-1.5 rounded-md hover:bg-white/10 transition-colors" title={n.read ? "Mark unread" : "Mark read"}>
                {n.read ? <Mail size={14} className="text-[#94A3B8]" /> : <MailOpen size={14} className="text-[#6c5ce7]" />}
              </motion.button>
              <motion.button disabled={saving} whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }} onClick={(e) => { e.stopPropagation(); void archiveNotification(n.id); }}
                className="p-1.5 rounded-md hover:bg-white/10 transition-colors" title={n.archived ? "Unarchive" : "Archive"}>
                {n.archived ? <ArchiveRestore size={14} className="text-[#94A3B8]" /> : <Archive size={14} className="text-[#94A3B8]" />}
              </motion.button>
              <motion.button disabled={saving} whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }} onClick={(e) => { e.stopPropagation(); void handleDeleteNotification(n.id); }}
                className="p-1.5 rounded-md hover:bg-red-50 transition-colors" title="Delete">
                <Trash2 size={14} className="text-[#94A3B8] hover:text-red-500" />
              </motion.button>
            </div>
          </div>
        </div>
      </motion.div>
    );
  };

  const renderGroup = (title: string, items: Notification[]) => {
    if (items.length === 0) return null;
    return (
      <div>
        <div className="px-4 py-2 bg-[#F8FAFC] border-b border-[rgba(15,23,42,0.06)]">
          <p className="text-xs font-semibold text-[#94A3B8] uppercase tracking-wider">{title} ({items.length})</p>
        </div>
        <AnimatePresence>{items.map(renderNotification)}</AnimatePresence>
      </div>
    );
  };

  const readCount = Math.max(0, stats.total - stats.unread);
  const insightTotal = Math.max(1, stats.total + stats.archived);
  const unreadPercent = Math.round((stats.unread / insightTotal) * 100);
  const readPercent = Math.round((readCount / insightTotal) * 100);
  const archivedPercent = Math.round((stats.archived / insightTotal) * 100);
  const openPreferences = () => {
    const prefix = window.location.pathname.startsWith("/demo") ? "/demo" : "";
    navigate(`${prefix}/settings/notifications`);
  };
  const quickFilters = [
    { label: "Payments", icon: DollarSign, category: "finance", count: notifications.filter(n => !n.archived && n.category === "finance").length, tone: "green" },
    { label: "Projects", icon: FolderKanban, category: "projects", count: notifications.filter(n => !n.archived && matchesNotificationCategory(n, "projects")).length, tone: "purple" },
    { label: "Clients", icon: UserRound, category: "clients", count: notifications.filter(n => !n.archived && matchesNotificationCategory(n, "clients")).length, tone: "blue" },
    { label: "Meetings", icon: Calendar, category: "meetings", count: notifications.filter(n => !n.archived && matchesNotificationCategory(n, "meetings")).length, tone: "red" },
    { label: "System Updates", icon: Settings, category: "system", count: notifications.filter(n => !n.archived && n.category === "system").length, tone: "amber" },
  ];

  return (
    <div className="notifications-reference-page min-h-screen bg-[#F5F6FC]">
      <div className={cn("mx-auto max-w-[1320px]", isMobile ? "p-3" : "p-7")}>
        <div className="notifications-reference-layout">
          <main className="notifications-reference-main">
            <motion.header initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} className="notifications-reference-hero">
              <div>
                <h1>Notifications</h1>
                <p>Stay updated with important activities and alerts across<br className="hidden lg:block" /> your workspace.</p>
              </div>
              <div className="notifications-reference-hero-art"><NotificationHeroArt /></div>
            </motion.header>

            <div className={cn("notifications-reference-stats", isMobile && "overflow-x-auto")}>
              {[
                { label: "Unread", detail: "New notifications", value: stats.unread, icon: BellRing, tone: "purple", onClick: () => setStatusFilter("unread") },
                { label: "Starred", detail: "Important updates", value: stats.starred, icon: Star, tone: "amber", onClick: () => setStatusFilter("starred") },
                { label: "Total", detail: "All notifications", value: stats.total, icon: Bell, tone: "blue", onClick: () => setStatusFilter("all") },
                { label: "Archived", detail: "Stored notifications", value: stats.archived, icon: Archive, tone: "green", onClick: () => setStatusFilter("archived") },
              ].map((stat, index) => (
                <motion.button key={stat.label} type="button" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.04 }} onClick={stat.onClick} className="notifications-reference-stat">
                  <div><span>{stat.label}</span><strong>{stat.value}</strong><small>{stat.detail}</small></div>
                  <i data-tone={stat.tone}><stat.icon size={20} /></i>
                </motion.button>
              ))}
            </div>

            <section className="notifications-reference-preferences">
              <div>
                <h2>Stay Ahead, Stay Informed</h2>
                <p>Never miss an important update. Enable real-time<br className="hidden lg:block" /> notifications and keep your team in the loop.</p>
                <button type="button" onClick={openPreferences}>Manage Preferences <ArrowRight size={15} /></button>
              </div>
              <div><NotificationPreferenceArt /></div>
            </section>

            {aiInsights.length > 0 ? (
              <div className="notifications-reference-ai">
                <Sparkles size={15} />
                <span>{aiInsights[0].text}</span>
              </div>
            ) : null}

            <section className="notifications-reference-feed">
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="notifications-reference-toolbar">
                <div className="relative flex-1 min-w-[200px]">
                  <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9695ad]" />
                  <Input value={searchQuery} onChange={event => setSearchQuery(event.target.value)} placeholder="Search notifications..." className="pl-10" />
                  {searchQuery ? <button type="button" onClick={() => setSearchQuery("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8]"><X size={14} /></button> : null}
                </div>
                <div className="notifications-reference-tabs">
                  {(["all", "unread", "read", "starred", "archived"] as const).map(status => (
                    <button key={status} type="button" onClick={() => setStatusFilter(status)} data-active={statusFilter === status}>{status}</button>
                  ))}
                </div>
                <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                  <SelectTrigger className="notifications-reference-category"><SelectValue /></SelectTrigger>
                  <SelectContent>{categoryOptions.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
                </Select>
                <Button variant="outline" size="sm" onClick={handleMarkAllRead} disabled={loading || saving || !notifications.some(n => !n.read)} className="notifications-reference-read-all">
                  <CheckCheck size={15} /> Mark All Read
                </Button>
              </motion.div>

              <AnimatePresence>
                {selectedIds.size > 0 ? (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="notifications-reference-bulk">
                    <span>{selectedIds.size} selected</span>
                    <Button size="sm" variant="outline" disabled={saving} onClick={bulkMarkRead}><CheckCheck size={14} />Mark Read</Button>
                    <Button size="sm" variant="outline" disabled={saving} onClick={bulkArchive}>{statusFilter === "archived" ? <ArchiveRestore size={14} /> : <Archive size={14} />}{statusFilter === "archived" ? "Unarchive" : "Archive"}</Button>
                    <Button size="sm" variant="outline" disabled={saving} className="text-red-600" onClick={bulkDelete}><Trash2 size={14} />Delete</Button>
                    <Button size="sm" variant="ghost" onClick={() => setSelectedIds(new Set())}>Clear</Button>
                  </motion.div>
                ) : null}
              </AnimatePresence>

              <div className="notifications-reference-list">
                {loading ? (
                  <div className="p-16 text-center"><Loader2 size={32} className="mx-auto mb-4 animate-spin text-[#6c5ce7]" /><p className="text-[#94A3B8]">Loading notifications...</p></div>
                ) : loadError ? (
                  <div role="alert" className="p-16 text-center"><p>Notifications unavailable</p><Button variant="outline" onClick={fetchNotifications}><RefreshCw size={14} />Retry</Button></div>
                ) : filtered.length === 0 ? (
                  <div className="p-16 text-center"><div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-[#F1F5F9]"><BellOff size={32} className="text-[#94A3B8]" /></div><h3 className="mb-2 text-lg font-semibold text-[#0F172A]">No notifications</h3><p className="text-[#94A3B8]">You're all caught up!</p></div>
                ) : <>{renderGroup("Today", grouped.today)}{renderGroup("Yesterday", grouped.yesterday)}{renderGroup("Earlier", grouped.older)}</>}
              </div>
            </section>
          </main>

          <aside className="notifications-reference-rail">
            <section className="notifications-reference-insights">
              <h2>Notification Insights</h2>
              <div className="notifications-reference-insight-body">
                <div className="notifications-reference-donut" style={{ background: `conic-gradient(#6c5ce7 0 ${unreadPercent}%, #4f9bea ${unreadPercent}% ${unreadPercent + readPercent}%, #efb44f ${unreadPercent + readPercent}% 100%)` }}><span /></div>
                <div>
                  <p><i data-tone="purple" />Unread <strong>{stats.unread} ({unreadPercent}%)</strong></p>
                  <p><i data-tone="blue" />Read <strong>{readCount} ({readPercent}%)</strong></p>
                  <p><i data-tone="amber" />Archived <strong>{stats.archived} ({archivedPercent}%)</strong></p>
                </div>
              </div>
              <button type="button" onClick={() => setStatusFilter("all")}><TrendingUp size={14} />View Full Insights<ArrowRight size={14} /></button>
            </section>

            <section className="notifications-reference-quick-filters">
              <h2>Quick Filters</h2>
              {quickFilters.map(filter => (
                <button key={filter.label} type="button" onClick={() => { setStatusFilter("all"); setCategoryFilter(filter.category); }}>
                  <i data-tone={filter.tone}><filter.icon size={17} /></i>
                  <span>{filter.label}</span>
                  <b>{filter.count}</b>
                </button>
              ))}
              <button type="button" className="notifications-reference-all-categories" onClick={() => setCategoryFilter("all")}>View All Categories <ArrowRight size={14} /></button>
            </section>

            <section className="notifications-reference-prompt">
              <div><h2>Never miss an update!</h2><p>Choose the alerts that matter to your team.</p><button type="button" onClick={openPreferences}>Manage Preferences <ArrowRight size={13} /></button></div>
              <BellRing size={56} aria-hidden="true" />
            </section>

            <section className="notifications-reference-sync"><RefreshCw size={17} /><Button variant="ghost" disabled={loading || saving} onClick={fetchNotifications}>Refresh notifications</Button></section>
          </aside>
        </div>
      </div>
    </div>
  );
};

export default NotificationsPage;
