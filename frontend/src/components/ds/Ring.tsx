import { cn } from "@/lib/utils";

export interface RingProps {
  /** 0–100 */
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  label?: React.ReactNode;
  className?: string;
}

/** Progress ring with an optional centred label. */
export function Ring({ value, size = 56, stroke = 6, color = "hsl(var(--primary))", label, className }: RingProps) {
  const pct = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className={cn("relative inline-grid place-items-center", className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" role="img" aria-label={`${Math.round(pct)}%`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="hsl(var(--soft-2))" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (pct / 100) * c}
          style={{ transition: "stroke-dashoffset 600ms var(--ease)" }}
        />
      </svg>
      <span className="absolute text-xs font-bold tabular-nums text-foreground">{label ?? `${Math.round(pct)}%`}</span>
    </div>
  );
}

export interface MultiRingSegment {
  value: number;
  color: string;
  label: string;
}

/** Donut of several segments (e.g. status breakdown) with a centre total. */
export function MultiRing({ segments, size = 120, stroke = 14, center, className }: { segments: MultiRingSegment[]; size?: number; stroke?: number; center?: React.ReactNode; className?: string }) {
  const total = segments.reduce((sum, segment) => sum + Math.max(0, segment.value), 0) || 1;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className={cn("relative inline-grid place-items-center", className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" role="img" aria-label={segments.map((s) => `${s.label} ${s.value}`).join(", ")}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="hsl(var(--soft-2))" strokeWidth={stroke} />
        {segments.map((segment) => {
          const length = (Math.max(0, segment.value) / total) * c;
          const node = (
            <circle key={segment.label} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={segment.color} strokeWidth={stroke} strokeDasharray={`${length} ${c - length}`} strokeDashoffset={-offset} />
          );
          offset += length;
          return node;
        })}
      </svg>
      {center ? <div className="absolute text-center">{center}</div> : null}
    </div>
  );
}
