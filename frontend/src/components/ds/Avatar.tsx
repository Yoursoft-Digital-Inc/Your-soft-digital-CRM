import { cn } from "@/lib/utils";

const TINTS = [
  "bg-primary-soft text-primary",
  "bg-info-soft text-info-ink",
  "bg-success-soft text-success-ink",
  "bg-warning-soft text-warning-ink",
  "bg-pink-soft text-pink",
  "bg-teal-soft text-teal",
];

export function initialsOf(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "?";
}

function tintFor(name: string) {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return TINTS[hash % TINTS.length];
}

export interface LogoMarkProps {
  name: string;
  src?: string | null;
  size?: number;
  /** "circle" for people, "tile" for companies. */
  shape?: "circle" | "tile";
  className?: string;
}

/** Person avatar or company letter tile with a stable colour per name. */
export function LogoMark({ name, src, size = 36, shape = "circle", className }: LogoMarkProps) {
  const style = { width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.36)) };
  const radius = shape === "circle" ? "rounded-full" : "rounded-ds-xs";
  if (src) return <img src={src} alt={name} style={style} className={cn("shrink-0 object-cover", radius, className)} />;
  return (
    <span aria-hidden style={style} className={cn("grid shrink-0 place-items-center font-bold", radius, tintFor(name), className)}>
      {initialsOf(name)}
    </span>
  );
}

export interface AvatarStackProps {
  people: ReadonlyArray<{ name: string; src?: string | null }>;
  max?: number;
  size?: number;
  className?: string;
}

/** Overlapping avatars with a "+N" overflow bubble. */
export function AvatarStack({ people, max = 4, size = 28, className }: AvatarStackProps) {
  const shown = people.slice(0, max);
  const extra = people.length - shown.length;
  return (
    <div className={cn("flex items-center", className)} aria-label={people.map((person) => person.name).join(", ")}>
      {shown.map((person, index) => (
        <LogoMark key={`${person.name}-${index}`} name={person.name} src={person.src} size={size} className={cn("ring-2 ring-card", index > 0 && "-ml-2")} />
      ))}
      {extra > 0 ? (
        <span style={{ width: size, height: size }} className="-ml-2 grid place-items-center rounded-full bg-soft-2 text-[11px] font-bold text-ink-2 ring-2 ring-card">+{extra}</span>
      ) : null}
    </div>
  );
}
