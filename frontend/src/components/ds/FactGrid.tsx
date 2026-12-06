import * as React from "react";
import { cn } from "@/lib/utils";

export interface Fact {
  label: React.ReactNode;
  value: React.ReactNode;
  /** Span both columns. */
  wide?: boolean;
}

/** Two-column definition list on a soft background — the detail-page "facts" block. */
export function FactGrid({ facts, columns = 2, className }: { facts: Fact[]; columns?: 1 | 2 | 3; className?: string }) {
  return (
    <dl
      className={cn(
        "grid gap-x-6 gap-y-4 rounded-ds-sm bg-soft p-4",
        columns === 1 ? "grid-cols-1" : columns === 2 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
        className,
      )}
    >
      {facts.map((fact, index) => (
        <div key={index} className={cn("min-w-0", fact.wide && "sm:col-span-full")}>
          <dt className="text-[11.5px] font-semibold uppercase tracking-[0.05em] text-muted-foreground">{fact.label}</dt>
          <dd className="mt-1 break-words text-sm font-semibold text-foreground">{fact.value ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
