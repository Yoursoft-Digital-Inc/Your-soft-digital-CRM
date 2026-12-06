import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { ArrowLeft, CreditCard, ExternalLink, Loader2, RefreshCw, Unplug } from "lucide-react";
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
  const statusTone = demo ? "accent" : loading ? "blue" : !canView || !connection ? "muted"
    : !connection.available ? "amber" : !connection.connected ? "muted" : connection.readyForPayments ? "green" : "amber";
  const note: CSSProperties = { fontSize: 13, lineHeight: 1.55, color: "var(--muted)", marginTop: 10 };
  // Planora template markup (`.page-head`, `.card`, `.chip`, `.btn`) from the
  // global template styles, so this page needs no page stylesheet of its own.
  return (
    <div className="pl-tpl">
      <div className="main quick settled" style={{ "--base": "0ms", "--stagger": 0.32, paddingBottom: 34 } as CSSProperties}>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 22, maxWidth: 880 }}>
          <header className="page-head">
            <div>
              <span className="page-eyebrow">Integrations / Payments</span>
              <h1>Stripe Payments</h1>
              <p>Collect homeowner and insurance invoice payments through your company&apos;s own Stripe account.</p>
            </div>
            <div className="page-actions">
              <Link to={`${demo ? "/demo" : ""}/workspace/integrations`} className="btn outline"><ArrowLeft size={16} />Integrations</Link>
            </div>
          </header>
          <section className="card" aria-labelledby="stripe-connection-heading" style={{ background: "linear-gradient(150deg, color-mix(in srgb, #635BFF 11%, var(--card)), var(--card) 62%)" }}>
            <header className="card-head">
              <div style={{ display: "flex", alignItems: "center", gap: 14, minWidth: 0 }}>
                <span className="logo" style={{ width: 48, height: 48, "--lc": "#635BFF" } as CSSProperties} aria-hidden="true"><CreditCard size={22} /></span>
                <div style={{ minWidth: 0 }}>
                  <h3 id="stripe-connection-heading">Customer invoice payments</h3>
                  <p role="status"><span className={`chip sm ${statusTone}`}>{status}</span></p>
                </div>
              </div>
              {!demo && canView && <div className="card-actions"><button type="button" className="icon-btn" aria-label="Refresh Stripe status" disabled={loading || busy} onClick={() => setRevision(value => value + 1)}><RefreshCw size={16} className={loading ? "spin" : ""} /></button></div>}
            </header>
            {connection?.mode === "test" && <p style={{ ...note, color: "var(--amber)", fontWeight: 650 }}>Test mode. Test payments do not transfer real money.</p>}
            {connection?.accountId && <p style={{ ...note, wordBreak: "break-all" }}>Stripe account: {connection.accountId}</p>}
            {connection?.connected && <p style={note}>Payouts: {connection.payoutsEnabled ? "Enabled" : "Not enabled. Review requirements in Stripe."}</p>}
            {connection?.reason && <p style={note}>{connection.reason}</p>}
            {callback.error && <p style={note}>Stripe authorization was not completed. Check the connection status before trying again.</p>}
            {error && <p role="alert" style={{ ...note, color: "var(--red)", fontWeight: 650, overflowWrap: "anywhere" }}>{error}</p>}
            <p style={note}>Customer payments go directly to your connected Stripe account. Your ZODO subscription and estimator wallet are billed separately.</p>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, marginTop: 18 }}>
              {(canManage || demo) && (connection?.connected
                ? <a href="https://dashboard.stripe.com/" target="_blank" rel="noopener noreferrer" className="btn outline"><ExternalLink size={16} />Open Stripe Dashboard</a>
                : <button type="button" className="btn accent" onClick={() => void act()} disabled={busy || loading || (!demo && !connection?.available)}><ExternalLink size={16} />{busy ? "Please wait..." : "Connect Stripe"}</button>)}
              {!demo && canManage && connection?.connected && <button type="button" className="btn outline" onClick={() => void act(true)} disabled={busy || loading}><Unplug size={16} />Disconnect</button>}
              {loading && <Loader2 size={20} className="spin" aria-label="Loading Stripe status" />}
            </div>
            {!demo && !canManage && <p style={note}>A workspace administrator with settings update permission must manage this connection.</p>}
          </section>
          <Link to={`${demo ? "/demo" : ""}/invoice`} className="link-btn" style={{ display: "inline-flex", alignItems: "center", gap: 6, justifySelf: "start" }}>View invoices<ExternalLink size={16} /></Link>
        </div>
      </div>
      {confirmationDialog}
    </div>
  );
}
