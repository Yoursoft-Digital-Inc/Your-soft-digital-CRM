import * as React from "react";
import { cn } from "@/lib/utils";
import type { ChipTone } from "./Chip";

const DOT: Record<ChipTone, string> = {
  primary: "bg-primary-soft text-primary",
  success: "bg-success-soft text-success-ink",
  warning: "bg-warning-soft text-warning-ink",
  danger: "bg-destructive-soft text-destructive-ink",
  info: "bg-info-soft text-info-ink",
  neutral: "bg-soft-2 text-ink-2",
  pink: "bg-pink-soft text-pink",
  teal: "bg-teal-soft text-teal",
};

export interface TimelineItem {
  id: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  time?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: ChipTone;
  /** Briefly highlight a newly arrived item. */
  fresh?: boolean;
}

/** Vertical activity feed with tinted icon dots joined by a rail. */
export function Timeline({ items, className }: { items: TimelineItem[]; className?: string }) {
  return (
    <ol className={cn("relative flex flex-col", className)}>
      {items.map((item, index) => (
        <li key={item.id} className={cn("relative flex gap-3 pb-5 last:pb-0", item.fresh && "animate-ds-fade-up")}>
          {index < items.length - 1 ? <span aria-hidden className="absolute left-[15px] top-8 h-[calc(100%-2rem)] w-px bg-line-2" /> : null}
          <span className={cn("relative z-[1] grid h-8 w-8 shrink-0 place-items-center rounded-full [&_svg]:h-3.5 [&_svg]:w-3.5", DOT[item.tone ?? "neutral"])}>
            {item.icon ?? <span className="h-1.5 w-1.5 rounded-full bg-current" />}
          </span>
          <div className="min-w-0 pt-1">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <p className="text-sm font-semibold text-foreground">{item.title}</p>
              {item.time ? <span className="text-xs text-muted-foreground">{item.time}</span> : null}
            </div>
            {item.description ? <div className="mt-0.5 text-[13px] text-muted-foreground">{item.description}</div> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
