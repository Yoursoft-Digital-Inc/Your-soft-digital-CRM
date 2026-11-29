import type { ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { FormIllustration, type FormIllustrationVariant } from "./FormIllustration";

/**
 * ZODO form design system — shared layout primitives.
 * Pair with DialogContent className="zf-dialog zf-scope zf-md" and
 * import "@/styles/zform-system.css" (registered globally in main.tsx).
 */

export function FormHeader({
  icon,
  title,
  description,
  className,
}: {
  icon: ReactNode;
  title: string;
  description?: string;
  className?: string;
}) {
  return (
    <div className={cn("zf-header", className)}>
      <div className="zf-header-icon">{icon}</div>
      <div className="zf-header-text">
        <div className="zf-header-title">{title}</div>
        {description ? <div className="zf-header-desc">{description}</div> : null}
      </div>
    </div>
  );
}

export function FormSection({
  title,
  children,
  className,
}: {
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("zf-section", className)}>
      {title ? <div className="zf-section-title">{title}</div> : null}
      {children}
    </div>
  );
}

/**
 * Right-hand illustration aside (meeting / task form style).
 * Drop inside a `.zf-split` next to `.zf-split-main`. Hidden below 1024px.
 */
export function FormAside({
  variant,
  title,
  caption,
  size = 210,
  className,
}: {
  variant: FormIllustrationVariant;
  title: string;
  caption?: string;
  size?: number;
  className?: string;
}) {
  return (
    <aside className={cn("zf-illus-panel", className)}>
      <FormIllustration variant={variant} size={size} />
      <div className="zf-illus-caption">
        <strong>{title}</strong>
        {caption ? <span>{caption}</span> : null}
      </div>
    </aside>
  );
}

export function FormField({
  label,
  required,
  hint,
  error,
  children,
  className,
}: {
  label?: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("zf-field", className)}>
      {label ? (
        <label className="zf-label">
          {label}
          {required ? <span className="zf-required">*</span> : null}
        </label>
      ) : null}
      {children}
      {hint && !error ? <div className="zf-hint">{hint}</div> : null}
      {error ? <div className="zf-error">{error}</div> : null}
    </div>
  );
}

export function FormActions({
  children,
  info,
  className,
}: {
  children?: ReactNode;
  info?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("zf-footer", className)}>
      {info ? <div className="zf-footer-info">{info}</div> : null}
      {children}
    </div>
  );
}

export function FormSecondaryButton({
  children,
  onClick,
  type = "button",
  disabled,
  className,
}: {
  children: ReactNode;
  onClick?: () => void;
  type?: "button" | "submit";
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={cn("zf-btn zf-btn-secondary", className)}
    >
      {children}
    </button>
  );
}

export function FormPrimaryButton({
  children,
  onClick,
  type = "submit",
  loading,
  disabled,
  icon,
  className,
}: {
  children: ReactNode;
  onClick?: () => void;
  type?: "button" | "submit";
  loading?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      className={cn("zf-btn zf-btn-primary", className)}
    >
      {loading ? <Loader2 size={16} className="animate-spin" /> : icon}
      {children}
    </button>
  );
}
