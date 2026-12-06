import * as React from "react";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** List-page toolbar row: search on the left, filters and actions wrap to the right. */
export function Toolbar({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("flex flex-wrap items-center gap-2", className)}>{children}</div>;
}

export interface SearchPillProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange"> {
  value: string;
  onChange: (value: string) => void;
}

/** Rounded search input with clear button. */
export const SearchPill = React.forwardRef<HTMLInputElement, SearchPillProps>(({ value, onChange, className, placeholder = "Search…", ...props }, ref) => (
  <label className={cn("flex h-10 min-w-[200px] flex-1 items-center gap-2 rounded-full border border-input bg-card px-3.5 text-sm transition-[border-color,box-shadow] duration-200 ease-theme focus-within:border-primary/60 focus-within:ring-[3px] focus-within:ring-ring/15 sm:max-w-xs", className)}>
    <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
    <input
      ref={ref}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      className="min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-muted-foreground"
      {...props}
    />
    {value ? (
      <button type="button" onClick={() => onChange("")} aria-label="Clear search" className="touch-exempt grid h-5 w-5 place-items-center rounded-full text-muted-foreground hover:bg-soft-2 hover:text-foreground">
        <X className="h-3 w-3" />
      </button>
    ) : null}
  </label>
));
SearchPill.displayName = "SearchPill";

export interface FilterChipProps {
  label: React.ReactNode;
  value?: React.ReactNode;
  onRemove?: () => void;
  className?: string;
}

/** Applied-filter pill ("Status: Paid ×"). */
export function FilterChip({ label, value, onRemove, className }: FilterChipProps) {
  return (
    <span className={cn("inline-flex h-8 items-center gap-1.5 rounded-full bg-primary-soft pl-3 pr-1.5 text-xs font-semibold text-primary", !onRemove && "pr-3", className)}>
      <span className="text-primary/75">{label}{value ? ":" : ""}</span>
      {value ? <span>{value}</span> : null}
      {onRemove ? (
        <button type="button" onClick={onRemove} aria-label={`Remove filter ${typeof label === "string" ? label : ""}`.trim()} className="touch-exempt grid h-5 w-5 place-items-center rounded-full hover:bg-primary/15">
          <X className="h-3 w-3" />
        </button>
      ) : null}
    </span>
  );
}

export interface BulkbarProps {
  count: number;
  onClear: () => void;
  children: React.ReactNode;
  noun?: string;
  className?: string;
}

/** Floating selection bar shown while rows are selected. Renders nothing when count is 0. */
export function Bulkbar({ count, onClear, children, noun = "selected", className }: BulkbarProps) {
  if (count <= 0) return null;
  return (
    <div role="region" aria-label="Bulk actions" className={cn("sticky bottom-4 z-30 mx-auto flex w-fit max-w-full flex-wrap items-center gap-2 rounded-full bg-solid py-1.5 pl-4 pr-1.5 text-background shadow-pop animate-ds-pop-in", className)}>
      <span className="text-sm font-semibold tabular-nums">{count} {noun}</span>
      <span aria-hidden className="mx-1 h-5 w-px bg-background/20" />
      <div className="flex flex-wrap items-center gap-1">{children}</div>
      <Button type="button" size="sm" variant="ghost" onClick={onClear} className="rounded-full text-background/80 hover:bg-background/10 hover:text-background">
        Clear
      </Button>
    </div>
  );
}
