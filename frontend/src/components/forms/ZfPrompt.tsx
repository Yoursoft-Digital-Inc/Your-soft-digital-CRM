// src/components/forms/ZfPrompt.tsx
// Imperative, zf-styled replacement for window.prompt(): mounts a small
// zf-dialog popup (icon header, scoped input, footer actions) and resolves
// with the entered text, or null when cancelled / dismissed.
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Link2, type LucideIcon } from "lucide-react";

export interface ZfPromptOptions {
  title: string;
  label?: string;
  placeholder?: string;
  defaultValue?: string;
  confirmText?: string;
  cancelText?: string;
  icon?: LucideIcon;
}

const PromptShell = ({
  options,
  onDone,
}: {
  options: ZfPromptOptions;
  onDone: (value: string | null) => void;
}) => {
  const [value, setValue] = useState(options.defaultValue ?? "");
  const inputRef = useRef<HTMLInputElement>(null);
  const Icon = options.icon ?? Link2;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 80);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onDone(null);
      }}
    >
      <DialogContent className="zf-dialog sm:max-w-[460px] p-0 overflow-hidden">
        <DialogHeader className="sr-only">
          <DialogTitle>{options.title}</DialogTitle>
          <DialogDescription>{options.label ?? options.title}</DialogDescription>
        </DialogHeader>
        <div className="zf-header">
          <div className="zf-header-icon">
            <Icon size={20} />
          </div>
          <div className="zf-header-text">
            <div className="zf-header-title">{options.title}</div>
            {options.label ? <div className="zf-header-desc">{options.label}</div> : null}
          </div>
        </div>
        <form
          className="zf-scope"
          onSubmit={(event) => {
            event.preventDefault();
            onDone(value);
          }}
        >
          <div className="zf-body">
            <input
              ref={inputRef}
              className="zf-input"
              value={value}
              placeholder={options.placeholder}
              onChange={(event) => setValue(event.target.value)}
            />
          </div>
          <div className="zf-footer">
            <button
              type="button"
              className="zf-btn zf-btn-secondary"
              onClick={() => onDone(null)}
            >
              {options.cancelText ?? "Cancel"}
            </button>
            <button type="submit" className="zf-btn zf-btn-primary">
              {options.confirmText ?? "Apply"}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export function zfPrompt(options: ZfPromptOptions): Promise<string | null> {
  return new Promise((resolve) => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    let settled = false;
    const finish = (value: string | null) => {
      if (settled) return;
      settled = true;
      root.unmount();
      host.remove();
      resolve(value);
    };
    root.render(<PromptShell options={options} onDone={finish} />);
  });
}

/* Selection helpers so execCommand-based rich text editors keep the user's
   selection across the (now async) prompt round-trip. */
export const captureEditorRange = (editor: HTMLElement | null): Range | null => {
  const selection = window.getSelection();
  if (!editor || !selection || selection.rangeCount === 0) return null;
  if (!editor.contains(selection.anchorNode)) return null;
  return selection.getRangeAt(0).cloneRange();
};

export const restoreEditorRange = (range: Range | null) => {
  if (!range) return;
  const selection = window.getSelection();
  if (!selection) return;
  selection.removeAllRanges();
  selection.addRange(range);
};
