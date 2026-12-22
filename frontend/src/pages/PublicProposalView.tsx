// /proposal-view/:id?token=… — the customer's proposal link (no login).
// Shows the proposal and lets the customer sign or decline it once.
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  declinePublicProposal,
  getPublicProposal,
  PublicProposalError,
  signPublicProposal,
  type PublicProposal,
} from "@/features/proposals/services/proposals-service";

/** Customer-facing money: "$24,000.00" (the currency code is shown once, on the Total). */
const money = (value: number, currency = "CAD") =>
  new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: currency || "CAD",
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value || 0));

export default function PublicProposalView() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";
  const [proposal, setProposal] = useState<PublicProposal | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [initials, setInitials] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDecline, setConfirmDecline] = useState(false);
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    let cancelled = false;
    if (!token) {
      setError("This proposal link is incomplete. Please use the link from your email or text message.");
      setLoading(false);
      return;
    }
    getPublicProposal(token)
      .then((data) => { if (!cancelled) setProposal(data); })
      .catch((err) => {
        if (!cancelled) setError(err instanceof PublicProposalError && err.status === 404
          ? "This proposal link is invalid or has expired. Please contact us for a new link."
          : "The proposal could not be loaded. Please try again later.");
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [token]);

  const answered = proposal && !["SENT", "GENERATED", "VIEWED"].includes(proposal.status);

  const handleSign = async () => {
    if (!proposal || !name.trim() || !agreed) return;
    setBusy(true);
    setActionError("");
    try {
      await signPublicProposal(token, { signedByName: name.trim(), initials: initials.trim() || undefined, signatureData: name.trim() });
      setProposal({ ...proposal, status: "ACCEPTED", signedByName: name.trim(), signedAt: new Date().toISOString() });
    } catch (err) {
      setActionError(err instanceof PublicProposalError && err.status === 409
        ? "This proposal has already been answered."
        : (err as Error).message || "The signature could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  const handleDecline = async () => {
    if (!proposal) return;
    setBusy(true);
    setActionError("");
    try {
      await declinePublicProposal(token);
      setProposal({ ...proposal, status: "DECLINED" });
    } catch (err) {
      setActionError(err instanceof PublicProposalError && err.status === 409
        ? "This proposal has already been answered."
        : (err as Error).message || "Your response could not be saved.");
    } finally {
      setBusy(false);
      setConfirmDecline(false);
    }
  };

  if (loading) {
    return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-6 w-6 animate-spin" /></div>;
  }
  if (error || !proposal) {
    return (
      <div className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center gap-3 p-6 text-center">
        <XCircle className="h-10 w-10 text-destructive" />
        <p>{error || "Proposal not found."}</p>
      </div>
    );
  }

  const quote = proposal.quote;
  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6">
      <header className="space-y-1">
        {proposal.companyName ? <p className="text-sm text-muted-foreground">{proposal.companyName}</p> : null}
        <h1 className="text-2xl font-semibold">Proposal {proposal.proposalNumber}</h1>
        <p className="text-sm text-muted-foreground">
          {[proposal.customerName, proposal.propertyAddress].filter(Boolean).join(" · ")}
        </p>
      </header>

      {proposal.customMessageToClient ? <p className="whitespace-pre-wrap">{proposal.customMessageToClient}</p> : null}

      {proposal.roof ? (
        <section className="rounded-md border p-4 text-sm">
          <h2 className="mb-2 font-medium">Roof</h2>
          <p>
            {[proposal.roof.roofType, proposal.roof.roofAreaSqft ? `${proposal.roof.roofAreaSqft.toLocaleString()} sq ft` : null,
              proposal.roof.pitch ? `pitch ${proposal.roof.pitch}` : null,
              proposal.roof.stories ? `${proposal.roof.stories} storey` : null].filter(Boolean).join(" · ") || "—"}
          </p>
        </section>
      ) : null}

      {proposal.scopeOfWork ? (
        <section>
          <h2 className="mb-2 font-medium">Scope of work</h2>
          <p className="whitespace-pre-wrap text-sm">{proposal.scopeOfWork}</p>
        </section>
      ) : null}

      {quote ? (
        <section className="rounded-md border">
          <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left">
                <th className="px-2 py-3 sm:p-3">Description</th>
                <th className="px-2 py-3 sm:p-3 text-right">Qty</th>
                <th className="px-2 py-3 sm:p-3 text-right">Price</th>
                <th className="px-2 py-3 sm:p-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {quote.items.map((item, i) => (
                <tr key={i} className="border-b">
                  <td className="px-2 py-3 sm:p-3">{item.description}</td>
                  <td className="px-2 py-3 sm:p-3 text-right">{item.quantity}</td>
                  <td className="px-2 py-3 sm:p-3 text-right whitespace-nowrap">{money(item.unitPrice, quote.currency)}</td>
                  <td className="px-2 py-3 sm:p-3 text-right whitespace-nowrap">{money(item.total, quote.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          <div className="space-y-1 p-3 text-right text-sm">
            <div>Subtotal {money(quote.subtotal, quote.currency)}</div>
            {quote.discountAmount > 0 ? <div>Discount - {money(quote.discountAmount, quote.currency)}</div> : null}
            <div>Tax {money(quote.taxAmount, quote.currency)}</div>
            <div className="text-base font-semibold">Total ({quote.currency || "CAD"}) {money(quote.total, quote.currency)}</div>
          </div>
        </section>
      ) : null}

      {proposal.termsAndConditions || quote?.terms ? (
        <section>
          <h2 className="mb-2 font-medium">Terms and conditions</h2>
          <p className="whitespace-pre-wrap text-sm text-muted-foreground">{proposal.termsAndConditions || quote?.terms}</p>
        </section>
      ) : null}

      {answered ? (
        <div className="flex items-center gap-2 rounded-md border p-4">
          {proposal.status === "ACCEPTED"
            ? <><CheckCircle2 className="h-5 w-5 text-green-600" /> Accepted{proposal.signedByName ? ` and signed by ${proposal.signedByName}` : ""}. Thank you!</>
            : <><XCircle className="h-5 w-5 text-destructive" /> This proposal was {proposal.status.toLowerCase()}.</>}
        </div>
      ) : (
        <section className="space-y-4 rounded-md border p-4">
          <h2 className="font-medium">Accept and sign</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="signer-name">Full legal name</Label>
              <Input id="signer-name" value={name} onChange={(e) => setName(e.target.value)} disabled={busy} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="signer-initials">Initials</Label>
              <Input id="signer-initials" value={initials} maxLength={5} onChange={(e) => setInitials(e.target.value)} disabled={busy} />
            </div>
          </div>
          <label className="flex items-start gap-2 text-sm">
            <Checkbox checked={agreed} onCheckedChange={(v) => setAgreed(v === true)} disabled={busy} />
            <span>I accept this proposal and its terms. Typing my name above is my electronic signature.</span>
          </label>
          {actionError ? <p className="text-sm text-destructive">{actionError}</p> : null}
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void handleSign()} disabled={busy || !name.trim() || !agreed}>
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}Accept and sign
            </Button>
            {confirmDecline ? (
              <>
                <Button variant="destructive" onClick={() => void handleDecline()} disabled={busy}>Yes, decline</Button>
                <Button variant="ghost" onClick={() => setConfirmDecline(false)} disabled={busy}>Cancel</Button>
              </>
            ) : (
              <Button variant="outline" onClick={() => setConfirmDecline(true)} disabled={busy}>Decline</Button>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
