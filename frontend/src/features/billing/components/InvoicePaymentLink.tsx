import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Copy, Link2, Loader2, Mail, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useHasPermission } from "@/hooks/usePermissionAccess";
import { useSettingsConfirmation } from "@/features/settings/components/useSettingsConfirmation";
import { isDemoPath, showDemoBlockedToast } from "@/features/demo/demo-safety";
import { sendInvoice, type InvoiceEntity } from "@/features/invoices/services/invoice-service";
import { createInvoiceCheckout } from "../services/stripe-connect-service";
import { getBillingAccessContext, stripeErrorMessage } from "../services/stripe-billing-service";

export function InvoicePaymentLink({ invoice, onRefresh }: { invoice: InvoiceEntity; onRefresh: () => Promise<void> }) {
  const { pathname } = useLocation();
  const demo = isDemoPath(pathname);
  const canUpdate = useHasPermission("invoices.update");
  const canViewSettings = useHasPermission("settings.view");
  const { confirm, confirmationDialog } = useSettingsConfirmation(invoice.id);
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const inFlight = useRef(false);
  const mounted = useRef(true);
  const currentInvoice = useRef(invoice.id);
  currentInvoice.current = invoice.id;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const recipient = invoice.clientEmail || invoice.client?.primaryEmail || "";
  const payable = Number.isFinite(invoice.amountDue) && invoice.amountDue > 0 && !["PAID", "CANCELLED", "REFUNDED"].includes(invoice.status);

  useEffect(() => { setUrl(null); setFeedback(""); setError(""); }, [invoice.id, invoice.amountDue]);

  const run = async (send = false) => {
    if (demo) { showDemoBlockedToast(); return; }
    if (!canUpdate || !payable || inFlight.current) return;
    if (send && !recipient) { setError("Add a client email address before sending this invoice."); return; }
    inFlight.current = true;
    const access = getBillingAccessContext();
    const isCurrent = () => mounted.current && currentInvoice.current === invoice.id && getBillingAccessContext() === access;
    if (send && !await confirm(`Email this invoice and a Stripe payment link to ${recipient}? This sends a real email to your customer.`)) {
      inFlight.current = false;
      return;
    }
    if (!isCurrent()) { inFlight.current = false; return; }
    setBusy(true); setError(""); setFeedback("");
    try {
      const storageKey = `zodo:stripe-invoice:${invoice.id}`;
      const key = sessionStorage.getItem(storageKey) || crypto.randomUUID();
      sessionStorage.setItem(storageKey, key);
      if (send) {
        await sendInvoice(invoice.id, recipient, { includePaymentLink: true, idempotencyKey: key });
        if (!isCurrent()) return;
        setFeedback("Invoice email accepted for delivery. Payment is still awaiting confirmation.");
        await onRefresh();
      } else {
        const result = await createInvoiceCheckout(invoice.id, key);
        if (!isCurrent()) return;
        if (result.url) {
          setUrl(result.url);
          setFeedback("Payment link created. No payment has been confirmed.");
        } else {
          setUrl(null);
          setFeedback(`Checkout status: ${result.status.toLowerCase().replace(/_/g, " ")}. Refresh the invoice before creating another payment link.`);
          if (["EXPIRED", "FAILED"].includes(result.status)) sessionStorage.removeItem(storageKey);
          await onRefresh();
        }
      }
    } catch (failure) {
      if (isCurrent()) setError(stripeErrorMessage(failure));
    } finally { inFlight.current = false; setBusy(false); }
  };

  const copy = async () => {
    if (!url) return;
    try { await navigator.clipboard.writeText(url); setFeedback("Payment link copied."); }
    catch { setError("Clipboard access is unavailable. Select and copy the link below."); }
  };

  if (!canUpdate && !demo) return null;
  return (
    <section aria-labelledby="invoice-online-payment" className="border-y border-[#E2E8F0] py-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 id="invoice-online-payment" className="text-base font-semibold text-[#0F172A]">Online payment</h2><p className="mt-1 text-sm leading-6 text-[#475569]">Stripe confirms online payments automatically. Recording a payment manually does not charge a card.</p></div>
        <Button variant="outline" size="icon" aria-label="Refresh invoice payment status" disabled={busy} onClick={() => {
          void onRefresh().catch(failure => setError(stripeErrorMessage(failure)));
        }}><RefreshCw size={16} /></Button>
      </div>
      {payable ? <div className="mt-4 flex flex-wrap gap-3">
        <Button variant="outline" onClick={() => void run()} disabled={busy}><Link2 size={16} className="mr-2" />Create payment link</Button>
        <Button onClick={() => void run(true)} disabled={busy || !recipient}><Mail size={16} className="mr-2" />Email invoice with payment link</Button>
        {busy && <Loader2 size={20} className="animate-spin" aria-label="Preparing invoice payment" />}
      </div> : <p className="mt-4 text-sm text-[#475569]">This invoice has no payable balance.</p>}
      {payable && !recipient && <p className="mt-3 text-sm text-[#64748B]">Add a client email address before emailing this invoice.</p>}
      {(canViewSettings || demo) && <Link to={`${demo ? "/demo" : ""}/workspace/integrations/stripe`} className="mt-3 inline-flex min-h-11 items-center text-sm text-[#6c5ce7]">Manage Stripe connection</Link>}
      {url && <div className="mt-3 flex min-w-0 gap-2"><Input aria-label="Invoice payment link" value={url} readOnly onFocus={event => event.target.select()} /><Button variant="outline" size="icon" aria-label="Copy payment link" onClick={() => void copy()}><Copy size={16} /></Button></div>}
      {feedback && <p role="status" className="mt-3 text-sm text-[#475569]">{feedback}</p>}
      {error && <p role="alert" className="mt-3 break-words text-sm text-red-700">{error}</p>}
      {confirmationDialog}
    </section>
  );
}
