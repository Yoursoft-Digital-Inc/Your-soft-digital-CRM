// src/pages/Notifications.tsx
// Layout follows the Planora template's Activity page (timeline grouped by day,
// filter tabs, "today at a glance" side rail). Data, mutations, demo guards and
// zodo:* events are the roofing CRM's own.
import { useState, useMemo, useEffect, useCallback, useRef, type CSSProperties } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useToast } from "@/components/ui/use-toast";
import { Checkbox } from "@/components/ui/checkbox";
import Icon from "@/components/planora/tpl/Icon";
import Illustration from "@/components/planora/tpl/Illustrations";
import { Avatar, Card, CardHead, Chip, Empty, PageHead, Segmented, Select } from "@/components/planora/tpl/ui";
import { MultiRing } from "@/components/planora/tpl/Charts";
import { DAYS_LONG, ago, cx, dateLong, hueOf, sameDay } from "@/components/planora/tpl/format";
import "./notifications-planora.css";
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
import { notificationCategory, matchesNotificationCategory } from "@/features/notifications/utils/notification-category";

// ============================================
// TYPES
// ============================================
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

type Look = { label: string; icon: string; tone: string };

// ============================================
// CONSTANTS
// ============================================
/* How each API notification type is drawn when it is not a roofing event. */
const typeLooks: Record<Notification["type"], Look> = {
  info: { label: "Update", icon: "bell", tone: "accent" },
  success: { label: "Success", icon: "checkCircle", tone: "green" },
  warning: { label: "Warning", icon: "flag", tone: "amber" },
  error: { label: "Alert", icon: "flag", tone: "red" },
  message: { label: "Message", icon: "chat", tone: "accent" },
  task: { label: "Task", icon: "checkCircle", tone: "blue" },
  deal: { label: "Deal", icon: "dollar", tone: "green" },
  calendar: { label: "Meeting", icon: "calendar", tone: "blue" },
  system: { label: "System", icon: "gear", tone: "pink" },
  mention: { label: "Mention", icon: "users", tone: "accent" },
};

/* Roofing event kinds — every job, estimate, inspection, claim and payment gets its own look. */
const ROOF_KINDS = {
  claim: { label: "Insurance claim", icon: "shield", tone: "amber" },
  inspection: { label: "Inspection", icon: "eye", tone: "teal" },
  estimate: { label: "Estimate", icon: "file", tone: "blue" },
  invoice: { label: "Invoice", icon: "receipt", tone: "pink" },
  payment: { label: "Payment", icon: "dollar", tone: "green" },
  job: { label: "Job", icon: "home", tone: "accent" },
  task: { label: "Task", icon: "checkCircle", tone: "blue" },
  lead: { label: "Lead", icon: "userPlus", tone: "pink" },
} satisfies Record<string, Look>;
type RoofKind = keyof typeof ROOF_KINDS;
const ROOF_KIND_KEYS = Object.keys(ROOF_KINDS) as RoofKind[];

const KIND_BY_PATH: Array<[RegExp, RoofKind]> = [
  [/^\/(claims?|insurance)(\/|\?|$)/, "claim"],
  [/^\/inspections?(\/|\?|$)/, "inspection"],
  [/^\/(estimates?|estimators?|quotes?)(\/|\?|$)/, "estimate"],
  [/^\/invoices?(\/|\?|$)/, "invoice"],
  [/^\/payments?(\/|\?|$)/, "payment"],
  [/^\/(projects|jobs)(\/|\?|$)/, "job"],
  [/^\/tasks(\/|\?|$)/, "task"],
  [/^\/leads(\/|\?|$)/, "lead"],
];
const KIND_BY_WORD: Array<[RegExp, RoofKind]> = [
  [/\b(claim|insurance|adjuster|supplement)/i, "claim"],
  [/\binspect/i, "inspection"],
  [/\b(estimate|quote|proposal)/i, "estimate"],
  [/\binvoice/i, "invoice"],
  [/\b(payment|paid|deposit)/i, "payment"],
  [/\blead\b/i, "lead"],
  [/\btask\b/i, "task"],
  [/\b(job|project|crew|roof|install)/i, "job"],
];

const roofKind = (n: Pick<Notification, "actionUrl" | "title" | "message" | "type">): RoofKind | null => {
  const path = n.actionUrl?.replace(/^\/demo(?=\/)/, "") || "";
  for (const [pattern, kind] of KIND_BY_PATH) if (pattern.test(path)) return kind;
  const words = `${n.title} ${n.message}`;
  for (const [pattern, kind] of KIND_BY_WORD) if (pattern.test(words)) return kind;
  return n.type === "task" ? "task" : null;
};
const lookOf = (n: Notification): Look => {
  const kind = roofKind(n);
  return kind ? ROOF_KINDS[kind] : typeLooks[n.type] ?? typeLooks.info;
};
const TONE_VAR: Record<string, string> = {
  accent: "var(--accent)", green: "var(--green)", amber: "var(--amber)", red: "var(--red)",
  blue: "var(--blue)", teal: "var(--teal)", pink: "var(--pink)",
};

const categoryMeta: Record<string, { label: string; tone: string }> = {
  finance: { label: "Finance", tone: "green" },
  projects: { label: "Projects", tone: "accent" },
  clients: { label: "Clients", tone: "blue" },
  meetings: { label: "Meetings", tone: "red" },
  system: { label: "System", tone: "amber" },
  team: { label: "Team", tone: "accent" },
  crm: { label: "CRM", tone: "blue" },
  general: { label: "General", tone: "muted" },
};

const categoryOptions = [
  { value: "", label: "All Categories" },
  { value: "finance", label: "Finance" },
  { value: "projects", label: "Projects" },
  { value: "clients", label: "Clients" },
  { value: "meetings", label: "Meetings" },
  { value: "system", label: "System Updates" },
];

const quickFilters = [
  { label: "Finance", category: "finance", icon: "dollar", tone: "green" },
  { label: "Projects", category: "projects", icon: "home", tone: "accent" },
  { label: "Clients", category: "clients", icon: "user", tone: "blue" },
  { label: "Meetings", category: "meetings", icon: "calendar", tone: "red" },
  { label: "System Updates", category: "system", icon: "gear", tone: "amber" },
];

type StatusFilter = "all" | "unread" | "read" | "starred" | "archived";
/* lowercase labels; the tabs are capitalised in CSS */
const STATUS_TABS: Array<{ value: StatusFilter; label: string }> = [
  { value: "all", label: "all" },
  { value: "unread", label: "unread" },
  { value: "read", label: "read" },
  { value: "starred", label: "starred" },
  { value: "archived", label: "archived" },
];

const isNotificationType = (value: string): value is Notification["type"] =>
  Object.prototype.hasOwnProperty.call(typeLooks, value);

/** Each row already shows a category icon, so a leading emoji in the title
 * ("🆕 Client Onboarding Started") is dropped: one icon per item. */
const cleanTitle = (title: string) =>
  title.replace(/^(?:[\p{Extended_Pictographic}\uFE0F\u200D]|\s)+/u, "");

/** Older lifecycle notifications stored raw stage codes
 * ("moved from NEW_CUSTOMER → ONBOARDING"); show readable labels. */
const stageLabel = (code: string) =>
  code === "VIP" ? "VIP" : code.charAt(0) + code.slice(1).toLowerCase().replace(/_/g, " ");
const cleanMessage = (message: string) =>
  message.replace(/\bmoved from ([A-Z][A-Z_]+) → ([A-Z][A-Z_]+)/g, (_, from: string, to: string) => `moved from ${stageLabel(from)} to ${stageLabel(to)}`);

/** Normalise an API record into the local Notification shape */
const normalise = (n: Record<string, any>): Notification => {
  const type = typeof n.type === "string" ? n.type.toLowerCase() : "info";
  return {
    id: n.id,
    type: isNotificationType(type) ? type : "info",
    title: cleanTitle(String(n.title ?? "")),
    message: cleanMessage(String(n.message ?? n.description ?? "")),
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

const timeOf = (ts: string) => {
  const t = new Date(ts).getTime();
  return Number.isFinite(t) ? t : 0;
};
const dayLabel = (t: number, now: number) => {
  if (!t) return "Earlier";
  const d = new Date(t);
  if (sameDay(d, new Date(now))) return "Today";
  if (sameDay(d, new Date(now - 86400000))) return "Yesterday";
  return `${DAYS_LONG[d.getDay()]}, ${dateLong(t)}`;
};
const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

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
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [ring, setRing] = useState<number | null>(null);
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

  // Grouped by day (template timeline)
  const now = Date.now();
  const groups = useMemo(() => {
    const out: Array<{ label: string; items: Notification[] }> = [];
    [...filtered].sort((a, b) => timeOf(b.timestamp) - timeOf(a.timestamp)).forEach(n => {
      const label = dayLabel(timeOf(n.timestamp), now);
      const last = out[out.length - 1];
      if (last && last.label === label) last.items.push(n);
      else out.push({ label, items: [n] });
    });
    return out;
    // `now` only matters at day boundaries; regroup when the list changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  const setSelected = (id: string, on: boolean) => {
    setSelectedIds(previous => {
      const next = new Set(previous);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const prefix = demoMode ? "/demo" : "";
  const openPreferences = () => navigate(`${prefix}/settings/notifications`);

  // ── Row ─────────────────────────────────────────────
  const renderNotification = (n: Notification, i: number) => {
    const look = lookOf(n);
    const cat = categoryMeta[n.category] || categoryMeta.general;
    const t = timeOf(n.timestamp);
    const selected = selectedIds.has(n.id);
    const stop = (event: { stopPropagation: () => void }) => event.stopPropagation();
    return (
      <li
        key={n.id}
        data-notification-id={n.id}
        className={cx("tl-item ntp-item", !n.read && "ntp-unread", selected && "ntp-sel", n.archived && "ntp-archived")}
        style={{ "--i": i, "--tc": TONE_VAR[look.tone] ?? TONE_VAR.accent } as CSSProperties}
        role="button"
        tabIndex={0}
        onClick={() => void handleOpenNotification(n)}
        onKeyDown={(event) => { if (event.key === "Enter" && event.target === event.currentTarget) void handleOpenNotification(n); }}
      >
        <span className="ntp-check" onClick={stop}>
          <Checkbox
            checked={selected}
            aria-label={selected ? `Deselect ${n.title}` : `Select ${n.title}`}
            onCheckedChange={(checked) => setSelected(n.id, checked === true)}
          />
        </span>
        <span className={cx("tl-ic ntp-ic", look.tone)}>
          <Icon name={look.icon} size={18} />
        </span>
        <div className="tl-body">
          <div className="tl-top">
            {!n.read ? <i className="ntp-dot" aria-hidden="true" /> : null}
            <strong>{n.title}</strong>
            {!n.read ? <Chip tone="accent" className="sm tl-new">New</Chip> : null}
            {t ? <time dateTime={new Date(t).toISOString()}>{ago(t, now)}</time> : null}
          </div>
          {n.message ? <p>{n.message}</p> : null}
          <div className="tl-meta">
            {n.sender?.name ? (
              <span className="tl-who">
                <Avatar name={n.sender.name} hue={hueOf(n.sender.name)} size={22} />
                {n.sender.name}
              </span>
            ) : (
              <span className="tl-who auto">
                <span className="tl-bot"><Icon name="bolt" size={12} stroke={2.2} /></span>
                Zodo
              </span>
            )}
            <span className="tl-type">
              <i style={{ background: TONE_VAR[look.tone] ?? TONE_VAR.accent }} />
              {look.label}
            </span>
            <Chip tone={cat.tone} className="sm ntp-cat">{cat.label}</Chip>
            <span className="ntp-actions" onClick={stop}>
              <button
                type="button"
                className={cx("icon-btn sm", n.starred && "ntp-starred")}
                title={n.starred ? "Unstar" : "Star"}
                aria-label={n.starred ? "Unstar notification" : "Star notification"}
                aria-pressed={n.starred}
                disabled={saving}
                onClick={(event) => { event.stopPropagation(); void toggleStar(n.id); }}
              >
                <Icon name="star" size={15} />
              </button>
              <button
                type="button"
                className="icon-btn sm"
                title={n.read ? "Mark unread" : "Mark read"}
                aria-label={n.read ? "Mark as unread" : "Mark as read"}
                disabled={saving}
                onClick={(event) => { event.stopPropagation(); if (n.read) void markAsUnread(n.id); else void markAsRead(n.id); }}
              >
                <Icon name={n.read ? "mail" : "checkCircle"} size={15} />
              </button>
              <button
                type="button"
                className="icon-btn sm"
                title={n.archived ? "Unarchive" : "Archive"}
                aria-label={n.archived ? "Unarchive notification" : "Archive notification"}
                disabled={saving}
                onClick={(event) => { event.stopPropagation(); void archiveNotification(n.id); }}
              >
                <Icon name={n.archived ? "inbox" : "archive"} size={15} />
              </button>
              <button
                type="button"
                className="icon-btn sm ntp-del"
                title="Delete"
                aria-label="Delete notification"
                disabled={saving}
                onClick={(event) => { event.stopPropagation(); void handleDeleteNotification(n.id); }}
              >
                <Icon name="trash" size={15} />
              </button>
            </span>
          </div>
        </div>
      </li>
    );
  };

  // ── Side rail numbers ───────────────────────────────
  const readCount = Math.max(0, stats.total - stats.unread);
  const insightItems = [
    { label: "Unread", value: stats.unread, goal: stats.total, color: "var(--accent)" },
    { label: "Read", value: readCount, goal: stats.total, color: "var(--blue)" },
    { label: "Starred", value: stats.starred, goal: stats.total, color: "var(--amber)" },
  ];
  const kpis: Array<{ id: StatusFilter; label: string; value: number; note: string; icon: string; color: string }> = [
    { id: "unread", label: "Unread", value: stats.unread, note: "New notifications", icon: "bell", color: "var(--accent)" },
    { id: "starred", label: "Starred", value: stats.starred, note: "Important updates", icon: "star", color: "var(--amber)" },
    { id: "all", label: "Total", value: stats.total, note: "All notifications", icon: "inbox", color: "var(--blue)" },
    { id: "archived", label: "Archived", value: stats.archived, note: "Stored notifications", icon: "archive", color: "var(--green)" },
  ];
  const term = searchQuery.trim();

  return (
    <div className="pl-tpl">
      <div className="activity ntp-page">
        <PageHead
          title="Notifications"
          eyebrow="Communication"
          sub={loading ? "Loading your roofing updates…" : `${stats.unread} unread · ${stats.total} in your inbox — jobs, estimates, inspections, claims and payments in one feed.`}
        >
          <button
            type="button"
            className="btn accent"
            disabled={loading || saving || !notifications.some(n => !n.read)}
            onClick={handleMarkAllRead}
          >
            <Icon name="checkCircle" size={17} />Mark All Read
          </button>
        </PageHead>

        <div className="kpis ntp-kpis" aria-label="Notification statistics">
          {kpis.map((k, i) => (
            <Card
              key={k.id}
              as="button"
              type="button"
              d={i * 70}
              className={cx("kpi ntp-kpi", statusFilter === k.id && "on")}
              style={{ "--kc": k.color } as CSSProperties}
              aria-pressed={statusFilter === k.id}
              onClick={() => setStatusFilter(k.id)}
            >
              <span className="kpi-main">
                <span className="kpi-label">
                  <span className="kpi-ic"><Icon name={k.icon} size={16} stroke={2} /></span>
                  {k.label}
                </span>
                <strong className="kpi-val">{k.value}</strong>
                <span className="kpi-foot"><small>{k.note}</small></span>
              </span>
            </Card>
          ))}
        </div>

        <div className="ac-layout ntp-layout">
          <Card className="ac-feed" d={140}>
            <CardHead title="Roofing activity" sub={loading ? "Loading…" : `${filtered.length} notification${filtered.length === 1 ? "" : "s"} in this view`} />

            <div className="ac-tools ntp-tools">
              <label className="search-input ntp-search">
                <Icon name="search" size={17} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search notifications..."
                  aria-label="Search notifications"
                />
                {searchQuery ? (
                  <button type="button" onClick={() => setSearchQuery("")} aria-label="Clear search">
                    <Icon name="close" size={14} stroke={2.2} />
                  </button>
                ) : null}
              </label>
              <div className="ac-filter ntp-tabs">
                <Segmented size="sm" items={STATUS_TABS} value={statusFilter} onChange={(value: StatusFilter) => setStatusFilter(value)} label="Notification status" />
              </div>
              <Select
                value={categoryFilter}
                onChange={setCategoryFilter}
                icon="sliders"
                label="Filter by category"
                options={categoryOptions}
              />
            </div>

            {selectedIds.size > 0 && (
              <div className="ntp-bulk" role="toolbar" aria-label="Selected notifications">
                <span>{selectedIds.size} selected</span>
                <span className="ntp-grow" />
                <button type="button" className="btn sm outline" disabled={saving} onClick={bulkMarkRead}><Icon name="checkCircle" size={14} />Mark Read</button>
                <button type="button" className="btn sm outline" disabled={saving} onClick={bulkArchive}><Icon name={statusFilter === "archived" ? "inbox" : "archive"} size={14} />{statusFilter === "archived" ? "Unarchive" : "Archive"}</button>
                <button type="button" className="btn sm ntp-danger" disabled={saving} onClick={bulkDelete}><Icon name="trash" size={14} />Delete</button>
                <button type="button" className="btn sm ghost" onClick={() => setSelectedIds(new Set())}>Clear</button>
              </div>
            )}

            {loading ? (
              <Empty icon="bell" title="Loading notifications..." />
            ) : loadError ? (
              <div role="alert">
                <Empty
                  icon="info"
                  title="Notifications unavailable"
                  body="Check your connection and try again."
                  action={<button type="button" className="btn accent sm" onClick={() => void fetchNotifications()}>Retry</button>}
                />
              </div>
            ) : filtered.length === 0 ? (
              <Empty
                icon="bell"
                title="No notifications match your filters"
                body={term ? `Nothing matches “${term}”. Try another search or filter.` : "Job, estimate, inspection and claim updates will show up here."}
              />
            ) : (
              <div className="tl" key={`${statusFilter}-${categoryFilter}`}>
                {groups.map(group => (
                  <section key={group.label} className="tl-group">
                    <h5 className="tl-day">
                      {statusFilter === "archived" ? `Archived · ${group.label}` : group.label}
                      <em>{group.items.length}</em>
                    </h5>
                    <ul>{group.items.map(renderNotification)}</ul>
                  </section>
                ))}
              </div>
            )}
          </Card>

          <aside className="ac-side">
            <Card className="ac-glance" d={220}>
              <CardHead title="Notification insights" sub={`${stats.total} in your inbox`}>
                <button type="button" className="link-btn" onClick={() => navigate(`${prefix}/analytics`)}>
                  View Full Insights <Icon name="arrowRight" size={14} />
                </button>
              </CardHead>
              <div className="gl-body">
                <div className="gl-rings">
                  <MultiRing items={insightItems} size={140} stroke={12} gap={5} active={ring} onActive={setRing} />
                  <span className="gl-center">
                    <strong>{ring != null ? insightItems[ring].value : stats.total}</strong>
                    <small>{ring != null ? insightItems[ring].label : "total"}</small>
                  </span>
                </div>
                <ul className="gl-list">
                  {insightItems.map((item, i) => (
                    <li key={item.label} className={cx(ring === i && "on", ring != null && ring !== i && "dim")} onMouseEnter={() => setRing(i)} onMouseLeave={() => setRing(null)} style={{ "--i": i } as CSSProperties}>
                      <i className="sw" style={{ background: item.color }} />
                      <span>{item.label}</span>
                      <b>{item.value}<em> ({pct(item.value, stats.total)}%)</em></b>
                    </li>
                  ))}
                </ul>
              </div>
            </Card>

            <Card className="ntp-qf" d={300}>
              <CardHead title="Quick filters" sub="Jump to one kind of update">
                <button type="button" className="link-btn" onClick={() => setCategoryFilter("")}>
                  View All Categories <Icon name="arrowRight" size={14} />
                </button>
              </CardHead>
              <div className="ntp-qf-list">
                {quickFilters.map(filter => (
                  <button
                    key={filter.category}
                    type="button"
                    className={cx("ntp-qf-item", categoryFilter === filter.category && "on")}
                    style={{ "--tc": TONE_VAR[filter.tone] } as CSSProperties}
                    aria-pressed={categoryFilter === filter.category}
                    onClick={() => { setStatusFilter("all"); setCategoryFilter(filter.category); }}
                  >
                    <span className="ntp-qf-ic"><Icon name={filter.icon} size={16} /></span>
                    <span>{filter.label}</span>
                    <b>{notifications.filter(n => !n.archived && matchesNotificationCategory(n, filter.category)).length}</b>
                  </button>
                ))}
              </div>
            </Card>

            <Card className="ntp-cta" d={380}>
              <div className="ntp-cta-text">
                <strong>Never miss an update!</strong>
                <p>Get real-time alerts when a claim is approved, an inspection is booked or a payment lands.</p>
                <button type="button" className="btn accent sm" onClick={openPreferences}>Enable Notifications</button>
              </div>
              <Illustration name="stormShield" className="ntp-cta-art" />
            </Card>
          </aside>
        </div>
      </div>
    </div>
  );
};

export default NotificationsPage;
