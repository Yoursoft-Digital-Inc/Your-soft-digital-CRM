import * as React from "react";
import { Lock } from "lucide-react";
import { cn } from "@/lib/utils";

export interface LockedProps {
  locked: boolean;
  title?: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

/** Blurs content behind a lock tile for permission- or plan-gated areas. Content is inert while locked. */
export function Locked({ locked, title = "Not available", description, action, children, className }: LockedProps) {
  if (!locked) return <>{children}</>;
  return (
    <div className={cn("relative overflow-hidden rounded-[inherit]", className)}>
      <div aria-hidden className="pointer-events-none select-none blur-[6px] saturate-50" {...{ inert: "" }}>
        {children}
      </div>
      <div className="absolute inset-0 grid place-items-center bg-card/55 p-6 text-center">
        <div className="flex max-w-xs flex-col items-center gap-2">
          <span className="grid h-11 w-11 place-items-center rounded-ds-sm bg-solid text-background shadow-pop"><Lock className="h-4 w-4" /></span>
          <p className="text-sm font-bold text-foreground">{title}</p>
          {description ? <p className="text-xs text-muted-foreground">{description}</p> : null}
          {action}
        </div>
      </div>
    </div>
  );
}
