import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import api from "@/lib/axios";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { AuthApiResponse } from "../services/auth-service";

const challengeSchema = z.object({
  twoStepRequired: z.literal(true), challengeId: z.string().uuid(),
  destination: z.string().min(1), expiresIn: z.number().int().positive().max(300),
});
export type TwoStepChallenge = z.infer<typeof challengeSchema>;
export function parseTwoStepChallenge(value: unknown): TwoStepChallenge | null {
  const result = challengeSchema.safeParse(value);
  return result.success ? result.data : null;
}

export function TwoStepDialog({ challenge, activation = false, onComplete, onCancel }: {
  challenge: TwoStepChallenge;
  activation?: boolean;
  onComplete: (response: AuthApiResponse) => void | Promise<void>;
  onCancel: () => void;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [remaining, setRemaining] = useState(challenge.expiresIn);
  const submitting = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    const deadline = Date.now() + challenge.expiresIn * 1000;
    const timer = window.setInterval(() => setRemaining(Math.max(0, Math.ceil((deadline - Date.now()) / 1000))), 1000);
    return () => { mounted.current = false; window.clearInterval(timer); };
  }, [challenge]);
  return <Dialog open onOpenChange={(open) => { if (!open && !submitting.current) onCancel(); }}>
    <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-sm overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{activation ? "Enable two-step verification" : "Verify your sign-in"}</DialogTitle>
        <DialogDescription>Enter the code sent to {challenge.destination}.</DialogDescription>
      </DialogHeader>
      <form className="space-y-4" onSubmit={async (event) => {
        event.preventDefault();
        if (submitting.current || !remaining || !/^\d{6}$/.test(code)) return;
        submitting.current = true;
        setBusy(true); setError("");
        try {
          const response = await api.post<AuthApiResponse>(activation ? "/settings/security/two-step/verify" : "/auth/two-step/verify", { challengeId: challenge.challengeId, code });
          if (mounted.current) await onComplete(response.data);
        } catch (failure: any) {
          if (mounted.current) setError(failure?.response?.data?.message || failure.message || "Verification failed. Try again.");
        } finally { submitting.current = false; if (mounted.current) setBusy(false); }
      }}>
        <label htmlFor="two-step-code" className="block text-sm font-medium">Verification code</label>
        <input id="two-step-code" className="h-11 w-full rounded-md border px-3" autoFocus autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} disabled={busy} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} />
        <p className="text-sm text-muted-foreground">{remaining ? `Expires in ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}` : "Code expired. Cancel and try again to request a new code."}</p>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={busy} onClick={onCancel}>Cancel</Button><Button type="submit" disabled={busy || !remaining || code.length !== 6}>{busy ? "Verifying..." : "Verify"}</Button></div>
      </form>
    </DialogContent>
  </Dialog>;
}
