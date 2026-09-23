import { useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import api from "@/lib/axios";

export function SuspendUsersDialog({ users, onClose, onSuspended }: {
  users: Array<{ id: string | number; name: string }>;
  onClose: () => void;
  onSuspended: () => void | Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const completed = useRef(new Set<string | number>());
  return <Dialog open onOpenChange={(open) => { if (!open && !submitting.current) onClose(); }}>
    <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-md overflow-y-auto">
      <DialogHeader>
        <DialogTitle>Suspend {users.length === 1 ? users[0].name : `${users.length} users`}?</DialogTitle>
        <DialogDescription>Workspace access will be suspended. The account, assignments and history will not be deleted.</DialogDescription>
      </DialogHeader>
      <form className="space-y-4" onSubmit={async (event) => {
        event.preventDefault();
        if (submitting.current || reason.trim().length < 3) return;
        submitting.current = true; setBusy(true); setError("");
        try {
          for (const user of users) {
            if (completed.current.has(user.id)) continue;
            await api.post(`/users/${user.id}/suspend`, { reason: reason.trim() });
            completed.current.add(user.id);
          }
          await onSuspended(); onClose();
        } catch (failure: unknown) {
          const response = failure as { response?: { data?: { message?: string } } };
          setError(response.response?.data?.message || "Suspension failed. Completed changes are retained; retry the remaining users.");
          if (completed.current.size) await onSuspended();
        } finally { submitting.current = false; setBusy(false); }
      }}>
        <label className="block text-sm font-medium" htmlFor="suspension-reason">Reason for suspension</label>
        <textarea id="suspension-reason" required minLength={3} maxLength={1000} className="min-h-28 w-full rounded-md border p-3 text-sm" value={reason} disabled={busy} onChange={(event) => setReason(event.target.value)} />
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={busy || reason.trim().length < 3}>{busy ? "Suspending..." : "Suspend access"}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
