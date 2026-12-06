import * as React from "react";
import * as HoverCardPrimitive from "@radix-ui/react-hover-card";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

export interface FlyoutLink {
  title: string;
  href: string;
  active: boolean;
  disabled?: boolean;
  badge?: React.ReactNode;
}

/**
 * Collapsed-sidebar ("icon band") flyout: hovering, focusing or clicking a group icon opens a
 * panel to its right listing that group's pages. Rendered in a portal so the scrolling nav
 * doesn't clip it. When `enabled` is false the trigger is returned untouched.
 */
export function SidebarFlyout({
  enabled,
  title,
  links,
  onNavigate,
  children,
}: {
  enabled: boolean;
  title: string;
  links: FlyoutLink[];
  onNavigate?: () => void;
  children: React.ReactElement;
}) {
  const [open, setOpen] = React.useState(false);
  if (!enabled) return children;
  const trigger = React.cloneElement(children, {
    onClick: (event: React.MouseEvent) => {
      children.props.onClick?.(event);
      setOpen((value) => !value);
    },
    "aria-haspopup": "menu",
    "aria-expanded": open,
  });
  return (
    <HoverCardPrimitive.Root open={open} onOpenChange={setOpen} openDelay={60} closeDelay={120}>
      <HoverCardPrimitive.Trigger asChild>{trigger}</HoverCardPrimitive.Trigger>
      <HoverCardPrimitive.Portal>
        <HoverCardPrimitive.Content
          side="right"
          align="start"
          sideOffset={14}
          className="zodo-sidebar-flyout z-[60] w-60 rounded-ds-md border border-border/70 bg-popover p-2 text-popover-foreground shadow-pop outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-left-2"
        >
          <p className="px-3 pb-1.5 pt-1 text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground">{title}</p>
          <ul role="menu" className="flex flex-col gap-0.5">
            {links.map((link) => (
              <li key={link.href + link.title} role="none">
                {link.disabled ? (
                  <span role="menuitem" aria-disabled className="flex items-center justify-between gap-2 rounded-ds-xs px-3 py-2 text-sm text-muted-foreground opacity-70">
                    {link.title}
                    <span className="rounded-full bg-soft-2 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider">Soon</span>
                  </span>
                ) : (
                  <Link
                    role="menuitem"
                    to={link.href}
                    aria-current={link.active ? "page" : undefined}
                    onClick={() => { setOpen(false); onNavigate?.(); }}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-ds-xs px-3 py-2 text-sm font-medium transition-colors duration-150",
                      link.active ? "bg-primary-soft text-primary" : "text-ink-2 hover:bg-soft hover:text-foreground",
                    )}
                  >
                    <span className="truncate">{link.title}</span>
                    {link.badge}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </HoverCardPrimitive.Content>
      </HoverCardPrimitive.Portal>
    </HoverCardPrimitive.Root>
  );
}

/** Right-side label for a collapsed sidebar icon (portal, so it isn't clipped by the nav scroller). */
export function SidebarTip({ enabled, label, children }: { enabled: boolean; label: React.ReactNode; children: React.ReactElement }) {
  if (!enabled) return children;
  return (
    <TooltipPrimitive.Provider delayDuration={80}>
      <TooltipPrimitive.Root>
        <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
        <TooltipPrimitive.Portal>
          <TooltipPrimitive.Content side="right" sideOffset={14} className="z-[60] flex items-center gap-2 rounded-ds-xs bg-solid px-2.5 py-1.5 text-xs font-semibold text-background shadow-pop animate-in fade-in-0 slide-in-from-left-1">
            {label}
          </TooltipPrimitive.Content>
        </TooltipPrimitive.Portal>
      </TooltipPrimitive.Root>
    </TooltipPrimitive.Provider>
  );
}
