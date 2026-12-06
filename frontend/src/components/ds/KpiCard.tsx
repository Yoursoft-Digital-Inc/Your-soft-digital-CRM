import * as React from "react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ChipTone } from "./Chip";

const iconTone: Record<ChipTone, string> = {
  primary: "bg-primary-soft text-primary",
  success: "bg-success-soft text-success-ink",
  warning: "bg-warning-soft text-warning-ink",
  danger: "bg-destructive-soft text-destructive-ink",
  info: "bg-info-soft text-info-ink",
  neutral: "bg-soft-2 text-ink-2",
  pink: "bg-pink-soft text-pink",
  teal: "bg-teal-soft text-teal",
};

export interface KpiCardProps {
  label: React.ReactNode;
  value: React.ReactNode;
  icon?: React.ReactNode;
  tone?: ChipTone;
  /** Percentage change; positive renders green/up, negative red/down. */
  delta?: number | null;
  hint?: React.ReactNode;
  footer?: React.ReactNode;
  onClick?: () => void;
  active?: boolean;
  className?: string;
}

/** KPI tile: icon, label, big tabular value, optional delta and hint. Clickable when onClick is set. */
export function KpiCard({ label, value, icon, tone = "primary", delta, hint, footer, onClick, active, className }: KpiCardProps) {
  const Comp: React.ElementType = onClick ? "button" : "div";
  const up = typeof delta === "number" && delta >= 0;
  return (
    <Comp
      type={onClick ? "button" : undefined}
      onClick={onClick}
      aria-pressed={onClick ? Boolean(active) : undefined}
      className={cn(
        "group flex min-w-0 flex-col gap-3 rounded-ds-md border border-border/70 bg-card p-5 text-left shadow-card transition-[box-shadow,transform,border-color] duration-200 ease-theme",
        onClick && "cursor-pointer hover:-translate-y-0.5 hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active && "border-primary/40 ring-2 ring-primary/15",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[13px] font-semibold text-muted-foreground">{label}</span>
        {icon ? <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-ds-xs [&_svg]:h-[18px] [&_svg]:w-[18px]", iconTone[tone])}>{icon}</span> : null}
      </div>
      <div className="flex items-end gap-2">
        <span className="truncate text-[clamp(20px,2.1vw,28px)] font-extrabold leading-none tracking-[-0.03em] text-foreground tabular-nums">{value}</span>
        {typeof delta === "number" ? (
          <span className={cn("mb-0.5 inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-bold", up ? "bg-success-soft text-success-ink" : "bg-destructive-soft text-destructive-ink")}>
            {up ? <ArrowUpRight className="h-3 w-3" aria-hidden /> : <ArrowDownRight className="h-3 w-3" aria-hidden />}
            {Math.abs(delta).toFixed(Math.abs(delta) < 10 ? 1 : 0)}%
          </span>
        ) : null}
      </div>
      {hint ? <p className="truncate text-xs text-muted-foreground">{hint}</p> : null}
      {footer}
    </Comp>
  );
}
