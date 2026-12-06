import { useMemo } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  Calculator,
  LayoutDashboard,
  ReceiptText,
  Users,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { canPerformAction } from "@/lib/access-control";

interface MobileBottomNavItem {
  label: string;
  path: string;
  icon: LucideIcon;
  matchPrefixes: string[];
}

const navigationItems: MobileBottomNavItem[] = [
  {
    label: "Dashboard",
    path: "/dashboard",
    icon: LayoutDashboard,
    matchPrefixes: ["/dashboard"],
  },
  {
    label: "AI Estimator",
    path: "/roof-estimator",
    icon: Calculator,
    matchPrefixes: ["/roof-estimator"],
  },
  {
    label: "Invoice",
    path: "/invoice",
    icon: ReceiptText,
    matchPrefixes: ["/invoice"],
  },
  {
    label: "Leads",
    path: "/leads",
    icon: Users,
    matchPrefixes: ["/leads"],
  },
];

function matchesPath(pathname: string, prefixes: string[]): boolean {
  return prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export function MobileBottomNav() {
  const location = useLocation();

  const visibleItems = useMemo(
    () =>
      navigationItems.filter((item) => {
        if (item.path === "/dashboard") return canPerformAction("dashboard", "view");
        if (item.path === "/roof-estimator") return canPerformAction("roof-estimator", "view");
        if (item.path === "/invoice") return canPerformAction("invoices", "view");
        if (item.path === "/leads") return canPerformAction("leads", "view");
        return true;
      }),
    [],
  );

  if (visibleItems.length === 0) {
    return null;
  }

  return (
    <nav
      className="mobile-bottom-nav fixed inset-x-0 bottom-0 z-[45] px-3 md:hidden"
      style={{ bottom: "var(--mobile-browser-bottom-offset, 0px)" }}
      aria-label="Primary mobile navigation"
    >
      <div
        className="mx-auto mb-2 flex max-w-xl items-stretch gap-1 rounded-[26px] border border-border/70 bg-card/95 p-1.5 shadow-pop backdrop-blur-xl"
        style={{ marginBottom: "calc(env(safe-area-inset-bottom, 0px) + 0.5rem)" }}
      >
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const active = matchesPath(location.pathname, item.matchPrefixes);

          return (
            <Link
              key={item.path}
              to={item.path}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-[56px] flex-1 flex-col items-center justify-center rounded-[20px] px-2 py-1.5 text-[11px] font-semibold transition-[background-color,color,box-shadow] duration-200 ease-theme",
                active
                  ? "bg-primary text-primary-foreground shadow-accent"
                  : "text-muted-foreground hover:bg-soft hover:text-foreground",
              )}
            >
              <Icon size={20} className={cn("mb-1", active ? "text-primary-foreground" : "text-ink-2")} />
              <span className="text-center leading-tight">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export default MobileBottomNav;
