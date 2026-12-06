import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { AlertTriangle, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  getCurrentSessionStatus,
  recordSessionActivity,
  type CurrentSessionStatus,
} from "@/features/settings/services/settings-service";
import { AUTH_ACCESS_UPDATED_EVENT, clearAuthSession, getAccessToken } from "@/features/auth/lib/auth-storage";
import { isDemoPath } from "@/features/demo/DemoContext";
import { SessionMonitor } from "@/features/auth/lib/session-monitor";

function getRemainingSeconds(logoutAt: string | null): number | null {
  if (!logoutAt) return null;
  const timestamp = new Date(logoutAt).getTime();
  if (Number.isNaN(timestamp)) return null;
  return Math.max(0, Math.ceil((timestamp - Date.now()) / 1000));
}

export function SessionTakeoverGuard() {
  const [status, setStatus] = useState<CurrentSessionStatus | null>(null);
  const [secondsRemaining, setSecondsRemaining] = useState<number | null>(null);
  const [accessToken, setAccessToken] = useState(getAccessToken);
  const [sessionLocked, setSessionLocked] = useState(false);
  const location = useLocation();
  useEffect(() => {
    const sync = (event: Event) => {
      const token = getAccessToken();
      setAccessToken(token);
      if (event.type === "storage" && !token && !isDemoPath(window.location.pathname) && accessToken) {
        window.location.href = "/login";
      }
    };
    window.addEventListener(AUTH_ACCESS_UPDATED_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(AUTH_ACCESS_UPDATED_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [accessToken]);
  const demoMode = isDemoPath(location.pathname);

  const performForcedLogout = useCallback(() => {
    if (isDemoPath(window.location.pathname)) {
      return;
    }
    clearAuthSession();
    if (window.location.pathname !== "/login") {
      window.location.href = "/login";
    }
  }, []);

  useEffect(() => {
    setStatus(null);
    setSecondsRemaining(null);
    setSessionLocked(false);
    if (!accessToken || demoMode) return;
    const monitor = new SessionMonitor<CurrentSessionStatus>({
      token: accessToken, currentToken: getAccessToken, now: Date.now,
      readStatus: getCurrentSessionStatus, renewActivity: recordSessionActivity,
      onStatus: setStatus, onLocked: setSessionLocked, onLogout: performForcedLogout,
    });
    void monitor.check();
    const activity = (event: Event) => {
      if (event.isTrusted && document.visibilityState === "visible") void monitor.activity();
    };
    const recheck = () => { if (document.visibilityState === "visible") void monitor.check(); };
    const events = ["pointerdown", "keydown", "wheel", "touchstart"];
    events.forEach((name) => window.addEventListener(name, activity, { passive: true }));
    document.addEventListener("visibilitychange", recheck);
    window.addEventListener("online", recheck);
    const timer = window.setInterval(() => void monitor.tick(document.visibilityState === "visible"), 1000);
    return () => {
      monitor.stop();
      events.forEach((name) => window.removeEventListener(name, activity));
      document.removeEventListener("visibilitychange", recheck);
      window.removeEventListener("online", recheck);
      window.clearInterval(timer);
    };
  }, [demoMode, accessToken, performForcedLogout]);

  useEffect(() => {
    if (!status?.warning || !status.logoutAt) {
      setSecondsRemaining(null);
      return;
    }

    setSecondsRemaining(getRemainingSeconds(status.logoutAt));

    const countdownId = window.setInterval(() => {
      const nextRemaining = getRemainingSeconds(status.logoutAt);
      setSecondsRemaining(nextRemaining);

      // The monitor confirms expiry, including takeover, against the current server session.
    }, 1000);

    return () => window.clearInterval(countdownId);
  }, [performForcedLogout, status?.logoutAt, status?.warning]);

  const shouldShowWarning = useMemo(
    () => Boolean(status?.warning && status.logoutAt),
    [status],
  );

  if (sessionLocked && !demoMode) return (
    <div role="alertdialog" aria-modal="true" aria-labelledby="session-check-title" className="fixed inset-0 z-[120] flex items-center justify-center bg-card px-4 dark:bg-[#0F172A]">
      <div className="max-w-md text-center">
        <h2 id="session-check-title" className="text-lg font-semibold">Session check required</h2>
        <p className="mt-2 text-sm text-muted-foreground">Waiting for a secure connection to verify your session.</p>
        <Button type="button" className="mt-6" onClick={performForcedLogout}>Sign out</Button>
      </div>
    </div>
  );

  if (!shouldShowWarning) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-[#0F172A]/55 px-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-[rgba(255,255,255,0.12)] bg-card p-6 shadow-2xl dark:bg-[#0F172A] dark:text-[#E2E8F0]">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-2xl bg-[#F97316]/10 text-[#F97316]">
            <AlertTriangle size={24} />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold text-foreground dark:text-[#E2E8F0]">
              Another device signed in
            </h2>
            <p className="mt-2 text-sm leading-6 text-ink-2 dark:text-faint">
              Your account was just used on another device. This device will be logged out automatically in{" "}
              <span className="font-semibold text-destructive-ink">{secondsRemaining ?? 30}s</span>.
            </p>
            <p className="mt-3 text-xs text-muted-foreground dark:text-muted-foreground">
              To keep one account on one device only, the newer login is being kept active.
            </p>
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <Button
            type="button"
            onClick={performForcedLogout}
            className="bg-destructive text-white hover:bg-[#B91C1C]"
          >
            <LogOut size={16} className="mr-2" />
            Log out now
          </Button>
        </div>
      </div>
    </div>
  );
}
