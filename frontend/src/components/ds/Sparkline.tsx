import { useId } from "react";
import { cn } from "@/lib/utils";

export interface SparklineProps {
  data: number[];
  /** Any CSS colour; defaults to the primary token. */
  color?: string;
  height?: number;
  fill?: boolean;
  className?: string;
  "aria-label"?: string;
}

/** Lightweight SVG trend line (no chart library). Scales to its container width. */
export function Sparkline({ data, color = "hsl(var(--primary))", height = 36, fill = true, className, ...rest }: SparklineProps) {
  const id = useId().replace(/:/g, "");
  const points = data.length > 1 ? data : [0, ...(data.length ? data : [0])];
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const width = 100;
  const coords = points.map((value, index) => [
    (index / (points.length - 1)) * width,
    height - 3 - ((value - min) / span) * (height - 6),
  ]);
  const line = coords.map(([x, y], index) => `${index ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`).join(" ");
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className={cn("block w-full", className)}
      style={{ height }}
      role={rest["aria-label"] ? "img" : undefined}
      aria-label={rest["aria-label"]}
      aria-hidden={rest["aria-label"] ? undefined : true}
    >
      {fill ? (
        <>
          <defs>
            <linearGradient id={`spark-${id}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity="0.22" />
              <stop offset="100%" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={`${line} L${width} ${height} L0 ${height} Z`} fill={`url(#spark-${id})`} />
        </>
      ) : null}
      <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export interface MiniBarsProps {
  data: number[];
  color?: string;
  height?: number;
  /** Index of the bar to emphasise (e.g. today). Defaults to the last bar. */
  highlight?: number;
  className?: string;
}

/** Compact bar strip for KPI cards. */
export function MiniBars({ data, color = "hsl(var(--primary))", height = 36, highlight, className }: MiniBarsProps) {
  const max = Math.max(1, ...data);
  const active = highlight ?? data.length - 1;
  return (
    <div className={cn("flex items-end gap-1", className)} style={{ height }} aria-hidden>
      {data.map((value, index) => (
        <span
          key={index}
          className="flex-1 rounded-[4px] transition-[height] duration-500 ease-theme"
          style={{ height: `${Math.max(8, (value / max) * 100)}%`, background: color, opacity: index === active ? 1 : 0.28 }}
        />
      ))}
    </div>
  );
}
