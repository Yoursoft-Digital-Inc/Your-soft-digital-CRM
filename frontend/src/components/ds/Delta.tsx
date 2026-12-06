import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cn } from "@/lib/utils";

export interface DeltaProps {
  value: number | null | undefined;
  /** When true a decrease is good (e.g. overdue amount, churn). */
  invert?: boolean;
  suffix?: string;
  className?: string;
}

/** Small % change pill: green when the change is good, red when bad, grey when flat. */
export function Delta({ value, invert = false, suffix = "%", className }: DeltaProps) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const flat = Math.abs(value) < 0.05;
  const good = flat ? null : invert ? value < 0 : value > 0;
  const Icon = flat ? Minus : value > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums",
        good === null ? "bg-soft-2 text-ink-2" : good ? "bg-success-soft text-success-ink" : "bg-destructive-soft text-destructive-ink",
        className,
      )}
    >
      <Icon className="h-3 w-3" aria-hidden />
      {Math.abs(value).toFixed(Math.abs(value) < 10 ? 1 : 0)}
      {suffix}
    </span>
  );
}
