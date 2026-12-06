import { useId, useRef, useState } from "react";
import { Paperclip, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

const extensions = ["png", "jpg", "jpeg", "webp", "gif", "avif", "heic", "heif", "mp4", "webm", "mov", "pdf", "doc", "docx", "xls", "xlsx", "txt", "csv", "zip"];

export function TicketAttachments({ files, onChange, disabled = false }: {
  files: File[]; onChange: (files: File[]) => void; disabled?: boolean;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const add = (incoming: File[]) => {
    if (disabled) return;
    const next = [...files];
    for (const file of incoming) {
      if (!extensions.includes(file.name.split(".").pop()?.toLowerCase() || "")) {
        setError("Use a screenshot, video, PDF, document or ZIP."); return;
      }
      if (file.size > 50 * 1024 * 1024) { setError("Each attachment must be 50MB or smaller."); return; }
      if (!next.some(item => item.name === file.name && item.size === file.size && item.lastModified === file.lastModified)) next.push(file);
    }
    if (next.length > 10) { setError("Attach at most 10 files."); return; }
    setError(""); onChange(next);
  };
  return <div className="space-y-2 min-w-0">
    <Label htmlFor={id}>Screenshots / files (optional)</Label>
    <div className="rounded-md border border-dashed border-border p-3"
      onDragOver={event => event.preventDefault()}
      onDrop={event => { event.preventDefault(); add(Array.from(event.dataTransfer.files)); }}>
      <Button type="button" variant="outline" disabled={disabled} onClick={() => input.current?.click()}>
        <Paperclip size={16} /> Add files
      </Button>
      <input ref={input} id={id} type="file" multiple disabled={disabled} className="sr-only"
        accept={extensions.map(extension => `.${extension}`).join(",")} aria-describedby={`${id}-limits`}
        onChange={event => { add(Array.from(event.target.files || [])); event.target.value = ""; }} />
      <p id={`${id}-limits`} className="mt-2 text-xs text-muted-foreground">Up to 10 files, 50MB each.</p>
    </div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {files.length > 0 && <ul className="space-y-1">
      {files.map((file, index) => <li key={`${file.name}-${index}`} className="flex min-w-0 items-center gap-2 rounded-md bg-muted p-2 text-foreground">
        <Paperclip size={14} className="shrink-0" />
        <span className="min-w-0 flex-1 break-all text-sm">{file.name}</span>
        <Button type="button" variant="ghost" size="icon" disabled={disabled} aria-label={`Remove ${file.name}`}
          onClick={() => { setError(""); onChange(files.filter((_, i) => i !== index)); }}><X size={16} /></Button>
      </li>)}
    </ul>}
  </div>;
}
