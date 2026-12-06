import * as React from "react";
import { cn } from "@/lib/utils";

export interface EmptyProps {
  icon?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

/** Empty / zero state with a soft icon tile, message and optional call to action. */
export function Empty({ icon, title, description, action, className }: EmptyProps) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-2 px-6 py-10 text-center", className)}>
      {icon ? <span className="mb-1 grid h-12 w-12 place-items-center rounded-ds-sm bg-primary-soft text-primary [&_svg]:h-5 [&_svg]:w-5">{icon}</span> : null}
      <p className="text-[15px] font-bold text-foreground">{title}</p>
      {description ? <p className="max-w-sm text-sm text-muted-foreground">{description}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
