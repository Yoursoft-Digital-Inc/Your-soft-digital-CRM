// Demo-mode notification bell. The real NotificationBell needs a signed-in
// notification session, which the public demo doesn't have, so this one shows
// the demo's sample notifications in the same dropdown. Read state is local to
// the page; nothing is sent to the server.
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { Bell, CalendarDays, ClipboardCheck, FileText, UserPlus, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface DemoNotification {
  id: string;
  title: string;
  message: string;
  time: string;
  path: string;
  icon: LucideIcon;
  tone: string;
}

const DEMO_NOTIFICATIONS: DemoNotification[] = [
  { id: "notif-1", title: "Johnson inspection due", message: "Sample inspection is scheduled today.", time: "Just now", path: "/demo/calendar", icon: CalendarDays, tone: "bg-[color-mix(in_srgb,var(--pl-blue,#3b82f6)_14%,transparent)] text-[var(--pl-blue,#3b82f6)]" },
  { id: "notif-2", title: "Northview invoice is overdue", message: "INV-2050 is ready for a sample follow-up.", time: "12 min ago", path: "/demo/invoice", icon: FileText, tone: "bg-[color-mix(in_srgb,var(--pl-red,#ef4444)_14%,transparent)] text-[var(--pl-red,#ef4444)]" },
  { id: "notif-3", title: "New storm lead assigned", message: "Sarah Johnson was assigned to Demo Admin.", time: "1 hr ago", path: "/demo/leads", icon: UserPlus, tone: "bg-[color-mix(in_srgb,var(--pl-green,#22c55e)_14%,transparent)] text-[var(--pl-green,#22c55e)]" },
  { id: "notif-4", title: "Wilson report needs review", message: "The commercial inspection draft is available.", time: "3 hr ago", path: "/demo/inspections", icon: ClipboardCheck, tone: "bg-[color-mix(in_srgb,var(--pl-amber,#f59e0b)_14%,transparent)] text-[var(--pl-amber,#f59e0b)]" },
];

export function DemoNotificationBell({ buttonClassName }: { buttonClassName?: string }) {
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [readIds, setReadIds] = useState<Set<string>>(() => new Set());
  const containerRef = useRef<HTMLDivElement>(null);
  const unreadCount = DEMO_NOTIFICATIONS.filter((item) => !readIds.has(item.id)).length;

  useEffect(() => {
    if (!isOpen) return;
    const onPointer = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [isOpen]);

  const open = (item: DemoNotification) => {
    setReadIds((current) => new Set(current).add(item.id));
    setIsOpen(false);
    navigate(item.path);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label="Open notifications"
        aria-expanded={isOpen}
        data-guidance="notifications"
        onClick={() => setIsOpen((value) => !value)}
        className={cn("relative overflow-visible", buttonClassName)}
      >
        <Bell aria-hidden />
        {unreadCount > 0 ? (
          <span className="absolute -top-1 -right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-white bg-[#FF7B36] px-1 text-[9px] font-bold leading-none text-white">
            {unreadCount}
          </span>
        ) : null}
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            data-guidance="notifications-open"
            initial={{ opacity: 0, y: 10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 z-50 mt-2 flex max-h-[calc(100dvh-6rem)] w-[calc(100vw-2rem)] max-w-80 flex-col overflow-hidden rounded-md border border-[rgba(15,23,42,0.06)] bg-card card-shadow sm:w-80"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-[rgba(15,23,42,0.06)] p-4">
              <h4 className="font-semibold text-foreground">Notifications</h4>
              <button
                type="button"
                onClick={() => setReadIds(new Set(DEMO_NOTIFICATIONS.map((item) => item.id)))}
                className="text-xs font-medium text-primary hover:underline disabled:cursor-not-allowed disabled:text-muted-foreground"
                disabled={unreadCount === 0}
              >
                Mark all as read
              </button>
            </div>
            <div className="min-h-0 max-h-80 overflow-y-auto">
              {DEMO_NOTIFICATIONS.map((item) => {
                const Icon = item.icon;
                const read = readIds.has(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => open(item)}
                    className={cn(
                      "flex w-full items-start gap-3 border-b border-[rgba(15,23,42,0.06)] p-4 text-left transition-colors last:border-b-0 hover:bg-soft",
                      !read && "bg-primary/5",
                    )}
                  >
                    <div className={cn("flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-md", item.tone)}>
                      <Icon size={18} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start gap-2">
                        {!read && <span className="mt-1.5 h-2 w-2 flex-shrink-0 rounded-full bg-primary" />}
                        <div className="min-w-0 flex-1">
                          <p className={cn("truncate text-sm text-foreground", read ? "font-medium" : "font-semibold")}>{item.title}</p>
                          <p className="mt-0.5 line-clamp-2 text-xs text-ink-2">{item.message}</p>
                          <p className="mt-1 text-[11px] text-muted-foreground">{item.time}</p>
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="border-t border-[rgba(15,23,42,0.06)] bg-card p-3 text-center">
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  navigate("/demo/notifications");
                }}
                className="text-sm font-medium text-primary hover:underline"
              >
                View all notifications
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
