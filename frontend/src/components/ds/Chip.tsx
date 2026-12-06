import * as React from "react";
import { cn } from "@/lib/utils";

export type ChipTone = "primary" | "success" | "warning" | "danger" | "info" | "neutral" | "pink" | "teal";

const toneClass: Record<ChipTone, string> = {
  primary: "bg-primary-soft text-primary",
  success: "bg-success-soft text-success-ink",
  warning: "bg-warning-soft text-warning-ink",
  danger: "bg-destructive-soft text-destructive-ink",
  info: "bg-info-soft text-info-ink",
  neutral: "bg-soft-2 text-ink-2",
  pink: "bg-pink-soft text-pink",
  teal: "bg-teal-soft text-teal",
};

const dotClass: Record<ChipTone, string> = {
  primary: "bg-primary",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-destructive",
  info: "bg-info",
  neutral: "bg-muted-foreground",
  pink: "bg-pink",
  teal: "bg-teal",
};

export interface ChipProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: ChipTone;
  dot?: boolean;
  size?: "sm" | "md";
}

/** Soft status pill (Planora "chip"). Text colours meet WCAG AA on their tint. */
export function Chip({ tone = "neutral", dot = false, size = "md", className, children, ...props }: ChipProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full font-semibold",
        size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs",
        toneClass[tone],
        className,
      )}
      {...props}
    >
      {dot ? <span aria-hidden className={cn("h-1.5 w-1.5 rounded-full", dotClass[tone])} /> : null}
      {children}
    </span>
  );
}
