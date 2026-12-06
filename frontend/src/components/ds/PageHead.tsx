import * as React from "react";
import { cn } from "@/lib/utils";

export interface PageHeadProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  eyebrow?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

/** Page title row: eyebrow · large title · subtitle on the left, actions on the right. */
export function PageHead({ title, subtitle, eyebrow, actions, className }: PageHeadProps) {
  return (
    <header className={cn("flex flex-wrap items-end justify-between gap-4", className)}>
      <div className="min-w-0">
        {eyebrow ? <p className="mb-1 text-xs font-bold uppercase tracking-[0.08em] text-primary">{eyebrow}</p> : null}
        <h1 className="text-[26px] font-extrabold leading-tight tracking-[-0.03em] text-foreground sm:text-[30px]">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export interface CardHeadProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

/** Header row used inside cards: optional icon tile, title + subtitle, trailing actions. */
export function CardHead({ title, subtitle, icon, actions, className }: CardHeadProps) {
  return (
    <div className={cn("flex items-start justify-between gap-3", className)}>
      <div className="flex min-w-0 items-center gap-3">
        {icon ? <span className="grid h-9 w-9 shrink-0 place-items-center rounded-ds-xs bg-primary-soft text-primary [&_svg]:h-4 [&_svg]:w-4">{icon}</span> : null}
        <div className="min-w-0">
          <h2 className="truncate text-[15px] font-bold tracking-[-0.01em] text-foreground">{title}</h2>
          {subtitle ? <p className="truncate text-xs text-muted-foreground">{subtitle}</p> : null}
        </div>
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-1.5">{actions}</div> : null}
    </div>
  );
}
