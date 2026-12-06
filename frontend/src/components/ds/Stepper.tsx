import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export interface StepperProps {
  steps: ReadonlyArray<{ label: string; description?: string }>;
  current: number;
  onStepClick?: (index: number) => void;
  className?: string;
}

/** Horizontal wizard progress: done steps show a check, the current step is filled with the primary colour. */
export function Stepper({ steps, current, onStepClick, className }: StepperProps) {
  return (
    <ol className={cn("flex w-full items-center gap-2", className)}>
      {steps.map((step, index) => {
        const done = index < current;
        const active = index === current;
        const clickable = Boolean(onStepClick) && index <= current;
        return (
          <li key={step.label} className="flex min-w-0 flex-1 items-center gap-2">
            <button
              type="button"
              disabled={!clickable}
              onClick={() => onStepClick?.(index)}
              aria-current={active ? "step" : undefined}
              className="flex min-w-0 items-center gap-2 disabled:cursor-default"
            >
              <span
                className={cn(
                  "grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold transition-colors duration-200",
                  done && "bg-success text-white",
                  active && "bg-primary text-primary-foreground shadow-accent",
                  !done && !active && "bg-soft-2 text-muted-foreground",
                )}
              >
                {done ? <Check className="h-3.5 w-3.5" aria-hidden /> : index + 1}
              </span>
              <span className={cn("hidden truncate text-[13px] font-semibold sm:block", active ? "text-foreground" : "text-muted-foreground")}>{step.label}</span>
            </button>
            {index < steps.length - 1 ? <span aria-hidden className={cn("h-0.5 flex-1 rounded-full", done ? "bg-success" : "bg-line-2")} /> : null}
          </li>
        );
      })}
    </ol>
  );
}
