import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AUTH_ACCESS_UPDATED_EVENT, getAccessToken } from "@/features/auth/lib/auth-storage";
import { isDemoPath } from "@/features/demo/demo-safety";
import { getNotifications, markAllAsRead, markNotificationAsRead, type NotificationEntity } from "@/features/notifications";
import { playNotificationSound, unlockNotificationAudio } from "../lib/notification-sound";
import { resolveNotificationTarget } from "../utils/notification-navigation";
import { NOTIFICATION_PREFERENCES_STORAGE_KEY, NOTIFICATION_PREFERENCES_UPDATED_EVENT, readStoredNotificationPreferences, writeStoredNotificationPreferences } from "@/features/settings/lib/notification-preferences";
import { getNotificationSettings, type NotificationSettings } from "@/features/settings/services/settings-service";
import { useToast } from "@/components/ui/use-toast";
import { getStoredPermissions, hasPermissionCode } from "@/lib/access-control";
import { getEnabledFeatures, subscribeEnabledFeatures } from "@/lib/enabled-features";

type NotificationContextValue = {
  canView: boolean;
  notifications: NotificationEntity[];
  isLoading: boolean;
  preferences: NotificationSettings;
  refresh: (silent?: boolean) => Promise<void>;
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  toggleSound: () => Promise<void>;
};

const NotificationContext = createContext<NotificationContextValue | null>(null);
const NOTIFICATION_POLL_MS = 30_000;

export function useNotifications() {
  const value = useContext(NotificationContext);
  if (!value) throw new Error("NotificationBell requires NotificationProvider");
  return value;
}

function storageGet(key: string) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function storageSet(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* In-memory preferences still work. */ }
}

function sessionScope() {
  try {
    if (!getAccessToken() || !hasPermissionCode("notifications.view", getStoredPermissions(), false)
      || !getEnabledFeatures().includes("letterbox")) return "";
    const user = JSON.parse(storageGet("user") || "{}");
    const tenant = JSON.parse(storageGet("tenant") || "{}");
    const employee = JSON.parse(storageGet("employee") || "{}");
    return `${tenant.id || employee.tenantId || "workspace"}:${user.id || employee.id || "user"}`;
  } catch { return ""; }
}

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const [scope, setScope] = useState(sessionScope);
  useEffect(() => {
    const sync = () => setScope(sessionScope());
    window.addEventListener(AUTH_ACCESS_UPDATED_EVENT, sync);
    window.addEventListener("storage", sync);
    const unsubscribeFeatures = subscribeEnabledFeatures(sync);
    return () => {
      window.removeEventListener(AUTH_ACCESS_UPDATED_EVENT, sync);
      window.removeEventListener("storage", sync);
      unsubscribeFeatures();
    };
  }, []);
  const enabled = Boolean(scope) && !isDemoPath(pathname) && !/^\/(login|signup|auth)(\/|$)/.test(pathname);
  return <NotificationSession scope={enabled ? scope : ""}>{children}</NotificationSession>;
}

function NotificationSession({ children, scope }: { children: ReactNode; scope: string }) {
  const { toast } = useToast();
  const navigate = useNavigate();
  const soundKey = `zodo:notification-sound:${scope}`;
  const [notifications, setNotifications] = useState<NotificationEntity[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [preferences, setPreferences] = useState(() => {
    const stored = readStoredNotificationPreferences();
    const override = storageGet(soundKey);
    return override === null ? stored : { ...stored, notificationSound: override === "true" };
  });
  const preferencesRef = useRef(preferences);
  preferencesRef.current = preferences;
  const active = useRef(true);
  const generation = useRef(0);
  const loaded = useRef(false);
  const seen = useRef(new Set<string>());
  const inFlight = useRef<Promise<void> | null>(null);
  const preferenceRevision = useRef(0);
  const syncingPreferences = useRef(false);

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  useEffect(() => {
    const epoch = ++generation.current;
    loaded.current = false;
    seen.current = new Set();
    inFlight.current = null;
    setNotifications([]);
    setIsLoading(false);
    const initial = readStoredNotificationPreferences();
    const localSound = storageGet(soundKey);
    initial.notificationSound = localSound === null ? true : localSound === "true";
    preferencesRef.current = initial;
    setPreferences(initial);
    if (!scope) return;
    const sync = (event: Event) => {
      const next = (event as CustomEvent<NotificationSettings>).detail || readStoredNotificationPreferences();
      if (!syncingPreferences.current) {
        preferenceRevision.current += 1;
        storageSet(soundKey, String(next.notificationSound));
      }
      preferencesRef.current = next;
      setPreferences(next);
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === NOTIFICATION_PREFERENCES_STORAGE_KEY || event.key === soundKey) {
        const next = readStoredNotificationPreferences();
        const override = storageGet(soundKey);
        if (override !== null) next.notificationSound = override === "true";
        preferenceRevision.current += 1;
        preferencesRef.current = next;
        setPreferences(next);
      }
    };
    window.addEventListener(NOTIFICATION_PREFERENCES_UPDATED_EVENT, sync);
    window.addEventListener("storage", onStorage);
    const revision = preferenceRevision.current;
    void getNotificationSettings().then((remote) => {
      if (!active.current || epoch !== generation.current || revision !== preferenceRevision.current) return;
      const override = storageGet(soundKey);
      syncingPreferences.current = true;
      writeStoredNotificationPreferences({ ...remote, notificationSound: override === null ? remote.notificationSound : override === "true" });
      syncingPreferences.current = false;
    }).catch(() => undefined);
    const unlock = () => { void unlockNotificationAudio(); };
    window.addEventListener("pointerdown", unlock, { capture: true });
    window.addEventListener("keydown", unlock, { capture: true });
    return () => {
      window.removeEventListener(NOTIFICATION_PREFERENCES_UPDATED_EVENT, sync);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pointerdown", unlock, { capture: true });
      window.removeEventListener("keydown", unlock, { capture: true });
    };
  }, [scope, soundKey]);

  const refresh = useCallback((silent = false): Promise<void> => {
    if (!scope) return Promise.resolve();
    if (inFlight.current) return inFlight.current;
    if (!silent) setIsLoading(true);
    const epoch = generation.current;
    const request = (async () => {
      try {
        const data = await getNotifications({ limit: 100 });
        if (!active.current || epoch !== generation.current) return;
        const allItems = [...new Map(data.map((item) => [item.id, item])).values()];
        const items = allItems.filter(item => !item.archived);
        const fresh = loaded.current ? items.filter((item) => !item.isRead && !seen.current.has(item.id)) : [];
        allItems.forEach((item) => seen.current.add(item.id));
        loaded.current = true;
        setNotifications(items);
        if (fresh.length && preferencesRef.current.notificationSound) playNotificationSound();
        if (preferencesRef.current.desktopNotifications && "Notification" in window && Notification.permission === "granted") {
          for (const item of fresh) {
            try {
              const notification = new Notification(item.title, { body: item.message, tag: item.id, silent: true });
              notification.onclick = () => {
                window.focus();
                const target = resolveNotificationTarget(item) || "/notifications";
                if (/^https?:\/\//i.test(target)) window.open(target, "_blank", "noopener,noreferrer");
                else navigate(target);
                notification.close();
              };
            } catch { /* Desktop notification support varies by browser. */ }
          }
        }
      } catch {
        if (!silent && active.current && epoch === generation.current) toast({ title: "Notifications unavailable", description: "Could not load notifications right now.", variant: "destructive" });
      } finally {
        if (epoch === generation.current) {
          inFlight.current = null;
          if (active.current) setIsLoading(false);
        }
      }
    })();
    inFlight.current = request;
    return request;
  }, [scope, navigate, toast]);

  useEffect(() => {
    if (!scope) return;
    void refresh(true);
    // No push channel yet, so new notifications arrive by polling: only while the
    // tab is visible, plus straight away when the user comes back to it.
    const visible = () => typeof document === "undefined" || document.visibilityState === "visible";
    const timer = window.setInterval(() => {
      if (visible()) void refresh(true);
    }, NOTIFICATION_POLL_MS);
    const onVisible = () => { if (visible()) void refresh(true); };
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisible);
    const changed = () => {
      // A poll started before the mutation may contain old state; refresh after it settles.
      const epoch = generation.current;
      if (inFlight.current) void inFlight.current.then(() => {
        if (active.current && epoch === generation.current) return refresh(true);
      });
      else void refresh(true);
    };
    window.addEventListener("zodo:notifications-changed", changed);
    return () => {
      window.clearInterval(timer);
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("zodo:notifications-changed", changed);
    };
  }, [scope, refresh]);

  const markRead = async (id: string) => {
    if (!scope) return;
    const epoch = generation.current;
    await markNotificationAsRead(id);
    if (!active.current || epoch !== generation.current) return;
    setNotifications((items) => items.map((item) => item.id === id ? { ...item, isRead: true } : item));
  };
  const markAllRead = async () => {
    if (!scope) return;
    const epoch = generation.current;
    await markAllAsRead();
    if (!active.current || epoch !== generation.current) return;
    setNotifications((items) => items.map((item) => ({ ...item, isRead: true })));
  };
  const toggleSound = async () => {
    if (!scope) return;
    const next = { ...preferencesRef.current, notificationSound: !preferencesRef.current.notificationSound };
    preferenceRevision.current += 1;
    storageSet(soundKey, String(next.notificationSound));
    preferencesRef.current = next;
    setPreferences(next);
  };

  return <NotificationContext.Provider value={{ canView: Boolean(scope), notifications, isLoading, preferences, refresh, markRead, markAllRead, toggleSound }}>{children}</NotificationContext.Provider>;
}
