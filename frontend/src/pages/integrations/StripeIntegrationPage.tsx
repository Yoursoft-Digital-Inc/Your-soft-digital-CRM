import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { ArrowLeft, CreditCard, ExternalLink, Loader2, RefreshCw, Unplug } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useHasPermission } from "@/hooks/usePermissionAccess";
import { isDemoPath, showDemoBlockedToast } from "@/features/demo/demo-safety";
import { useSettingsConfirmation } from "@/features/settings/components/useSettingsConfirmation";
import { stripeErrorMessage, getBillingAccessContext } from "@/features/billing/services/stripe-billing-service";
import {
  authorizeStripeConnection, completeStripeConnection, disconnectStripeConnection,
  getStripeConnection, type StripeConnection,
} from "@/features/billing/services/stripe-connect-service";

export default function StripeIntegrationPage() {
  const { pathname } = useLocation();
  const [params, setParams] = useSearchParams();
  const demo = isDemoPath(pathname);
  const canView = useHasPermission("settings.view");
  const canManage = useHasPermission("settings.update");
  const { confirm, confirmationDialog } = useSettingsConfirmation(pathname);
  const [callback] = useState(() => ({ code: params.get("code"), state: params.get("state"), error: params.get("error") }));
  const callbackRequest = useRef<Promise<StripeConnection> | null>(null);
  const callbackFinished = useRef(false);
  const [connection, setConnection] = useState<StripeConnection | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const actionBusy = useRef(false);
  const [revision, setRevision] = useState(0);
  const [access, setAccess] = useState(getBillingAccessContext);
  const scope = useRef(access);
  scope.current = access;

  useEffect(() => {
    const update = () => setAccess(getBillingAccessContext());
    window.addEventListener("zodo:auth-access-updated", update);
    return () => window.removeEventListener("zodo:auth-access-updated", update);
  }, []);

  useEffect(() => {
    // Remove authorization values without restarting the connection request.
    if (params.has("code") || params.has("state") || params.has("error")) setParams({}, { replace: true });
  }, [params, setParams]);

  useEffect(() => {
    let active = true;
    setConnection(null);
    setError("");
    if (demo || !canView) return;
    setLoading(true);
    const load = async () => {
      if ((callback.code || callback.state) && !callbackFinished.current) {
        if (!canManage || !callback.code || !callback.state) {
          callbackFinished.current = true;
          throw new Error("The connection response is incomplete or you no longer have permission. Refresh the status, then start again from Connect Stripe.");
        }
        callbackRequest.current ??= completeStripeConnection(callback.code, callback.state);
        try { return await callbackRequest.current; }
        finally { callbackFinished.current = true; }
      }
      return getStripeConnection();
    };
    void load().then(value => { if (active) setConnection(value); })
      .catch(failure => { if (active) setError(stripeErrorMessage(failure)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [access, callback, canManage, canView, demo, revision]);

  const act = async (disconnect = false) => {
    if (demo) { showDemoBlockedToast(); return; }
    if (!canManage || actionBusy.current) return;
    actionBusy.current = true;
    const startedFor = scope.current;
    if (disconnect && !await confirm("Disconnect this workspace's Stripe account? Existing payments remain in Stripe. New invoice payment links will be unavailable.")) {
      actionBusy.current = false;
      return;
    }
    if (getBillingAccessContext() !== startedFor) { actionBusy.current = false; return; }
    setBusy(true);
    setError("");
    try {
      if (disconnect) {
        const next = await disconnectStripeConnection();
        if (scope.current === startedFor) setConnection(next);
      } else {
        const url = await authorizeStripeConnection();
        if (scope.current === startedFor && getBillingAccessContext() === startedFor) window.location.assign(url);
      }
    } catch (failure) {
      if (scope.current === startedFor) setError(stripeErrorMessage(failure));
    } finally {
      actionBusy.current = false;
      setBusy(false);
    }
  };

  const status = demo ? "Demo preview" : loading ? "Checking Stripe" : !canView ? "Access restricted"
    : !connection ? "Status unavailable" : !connection.available ? "Platform setup required"
      : !connection.connected ? "Not connected" : connection.readyForPayments ? "Ready to accept payments" : "Account needs attention";
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <header className="crm-module-header border-b border-[#E2E8F0] bg-white px-4 py-4 sm:px-6">
        <div className="crm-toolbar-row">
          <div className="flex min-w-0 items-center gap-3"><CreditCard className="shrink-0 text-[#635BFF]" size={22} /><h1 className="crm-toolbar-title">Stripe Payments</h1></div>
          <Link to={`${demo ? "/demo" : ""}/workspace/integrations`} className="crm-toolbar-button"><ArrowLeft size={16} />Integrations</Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6">
        <section className="border-b border-[#E2E8F0] pb-6" aria-labelledby="stripe-connection-heading">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h2 id="stripe-connection-heading" className="text-lg font-semibold">Customer invoice payments</h2><p role="status" className="mt-2 text-sm text-[#475569]">{status}</p></div>
            {!demo && canView && <Button variant="outline" size="icon" aria-label="Refresh Stripe status" disabled={loading || busy} onClick={() => setRevision(value => value + 1)}><RefreshCw size={16} className={loading ? "animate-spin" : ""} /></Button>}
          </div>
          {connection?.mode === "test" && <p className="mt-3 text-sm font-medium text-[#92400E]">Test mode. Test payments do not transfer real money.</p>}
          {connection?.accountId && <p className="mt-3 break-all text-sm text-[#475569]">Stripe account: {connection.accountId}</p>}
          {connection?.connected && <p className="mt-2 text-sm text-[#475569]">Payouts: {connection.payoutsEnabled ? "Enabled" : "Not enabled. Review requirements in Stripe."}</p>}
          {connection?.reason && <p className="mt-3 text-sm text-[#475569]">{connection.reason}</p>}
          {callback.error && <p className="mt-3 text-sm text-[#475569]">Stripe authorization was not completed. Check the connection status before trying again.</p>}
          {error && <p role="alert" className="mt-4 break-words text-sm text-red-700">{error}</p>}
          <p className="mt-4 text-sm leading-6 text-[#475569]">Customer payments go directly to your connected Stripe account. Your ZODO subscription and estimator wallet are billed separately.</p>
          <div className="mt-5 flex flex-wrap gap-3">
            {(canManage || demo) && (connection?.connected
              ? <a href="https://dashboard.stripe.com/" target="_blank" rel="noopener noreferrer" className="crm-toolbar-button"><ExternalLink size={16} />Open Stripe Dashboard</a>
              : <Button onClick={() => void act()} disabled={busy || loading || (!demo && !connection?.available)}><ExternalLink size={16} className="mr-2" />{busy ? "Please wait..." : "Connect Stripe"}</Button>)}
            {!demo && canManage && connection?.connected && <Button variant="outline" onClick={() => void act(true)} disabled={busy || loading}><Unplug size={16} className="mr-2" />Disconnect</Button>}
            {loading && <Loader2 size={20} className="animate-spin" aria-label="Loading Stripe status" />}
          </div>
          {!demo && !canManage && <p className="mt-4 text-sm text-[#64748B]">A workspace administrator with settings update permission must manage this connection.</p>}
        </section>
        <Link to={`${demo ? "/demo" : ""}/invoice`} className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-[#0891B2]">View invoices<ExternalLink size={16} /></Link>
      </main>
      {confirmationDialog}
    </div>
  );
}
