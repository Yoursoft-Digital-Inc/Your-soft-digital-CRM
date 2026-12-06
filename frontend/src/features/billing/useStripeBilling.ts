import { useCallback, useEffect, useRef, useState } from "react";
import { isDemoPath } from "@/features/demo/demo-safety";
import {
  clearStripeCheckoutRetry, createStripeCheckout, createStripePortal, getBillingAccessContext,
  getCheckoutRetryKey, getStripeAvailability, getStripeCheckout, rememberStripeCheckout,
  stripeErrorMessage, validateWalletAmount,
  type CheckoutInput, type CheckoutKind, type StripeAvailability,
} from "./services/stripe-billing-service";

export function useStripeBilling({ kind, canManage, demoMode, search, refreshAccount }: {
  kind: CheckoutKind;
  canManage: boolean;
  demoMode: boolean;
  search: string;
  refreshAccount: () => Promise<unknown>;
}) {
  const context = getBillingAccessContext();
  const mounted = useRef(true);
  const current = useRef({ context, canManage, demoMode, refreshAccount });
  current.current = { context, canManage, demoMode, refreshAccount };
  const [availability, setAvailability] = useState<StripeAvailability | null>(null);
  const [availabilityContext, setAvailabilityContext] = useState<string | null>(null);
  const [availabilityError, setAvailabilityError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState("");
  const [checkoutId, setCheckoutId] = useState<string | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [availabilityVersion, setAvailabilityVersion] = useState(0);

  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const isCurrent = useCallback((snapshot: string | null) => Boolean(mounted.current && snapshot && current.current.context === snapshot
    && getBillingAccessContext() === snapshot && current.current.canManage && !current.current.demoMode
    && !isDemoPath(window.location.pathname)), []);

  useEffect(() => {
    let active = true;
    setAvailability(null);
    setAvailabilityContext(null);
    setAvailabilityError("");
    setError("");
    if (!canManage || demoMode || !context) return;
    void getStripeAvailability().then((result) => {
      if (active && isCurrent(context)) { setAvailability(result); setAvailabilityContext(context); }
    }).catch((reason: unknown) => {
      if (active && isCurrent(context)) setAvailabilityError(stripeErrorMessage(reason));
    });
    return () => { active = false; };
  }, [availabilityVersion, canManage, context, demoMode, isCurrent]);

  useEffect(() => {
    const params = new URLSearchParams(search);
    const reference = params.get("checkoutId");
    setCheckoutId(reference);
    setMessage(reference || params.has("checkout")
      ? "Checkout return received. Payment is pending verification; this page has not added funds or activated a plan."
      : "");
    setChecking(false);
  }, [search, context, demoMode]);

  useEffect(() => {
    if (!checkoutId || !canManage || demoMode || !context) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;
    const check = async () => {
      setChecking(true);
      try {
        const checkout = await getStripeCheckout(checkoutId);
        if (!active || !isCurrent(context)) return;
        if (checkout.kind !== kind) throw new Error("Checkout belongs to a different billing workflow.");
        await current.current.refreshAccount();
        if (!active || !isCurrent(context)) return;
        setError("");
        if (checkout.reconciliationRequired || ["RECONCILIATION_REQUIRED", "DISPUTED"].includes(checkout.status)) {
          setMessage("Payment needs reconciliation. Contact support; no account change is confirmed by this return.");
        } else if (checkout.status === "PAID") {
          setMessage(`Payment confirmed by the server. ${kind === "WALLET" ? "Wallet balance" : "Subscription details"} refreshed from your account.`);
          clearStripeCheckoutRetry(checkoutId);
        } else if (["EXPIRED", "FAILED", "REFUNDED", "PARTIALLY_REFUNDED"].includes(checkout.status)) {
          setMessage(`Checkout status: ${checkout.status.toLowerCase().replaceAll("_", " ")}. Current account details have been refreshed.`);
          clearStripeCheckoutRetry(checkoutId);
        } else {
          setMessage("Payment is still pending server confirmation. No funds or plan activation are confirmed by this return.");
          if (++attempts < 5) timer = setTimeout(() => { void check(); }, 2000);
        }
      } catch (reason) {
        if (active && isCurrent(context)) {
          setMessage("Payment or account update is not yet verified. Refresh the status before trying another payment.");
          setError(stripeErrorMessage(reason));
        }
      } finally {
        if (active) setChecking(false);
      }
    };
    void check();
    return () => { active = false; if (timer) clearTimeout(timer); };
  }, [canManage, checkoutId, context, demoMode, isCurrent, kind, refreshVersion]);

  const checkoutAvailable = Boolean(context && availabilityContext === context && availability?.enabled && availability.configured
    && (kind === "WALLET" ? availability.walletTopupsAvailable : availability.subscriptionsAvailable));
  const portalAvailable = Boolean(context && availabilityContext === context && availability?.enabled && availability.configured && availability.portalAvailable);
  const unavailableReason = demoMode ? "Payments are unavailable in demo mode. No funds or plans will be changed."
    : !canManage ? "You do not have permission to manage these payments."
      : availabilityError || (!checkoutAvailable ? "Stripe checkout is unavailable until payment processing is configured. No funds were added and no plan was activated." : "");

  const startCheckout = async (input: CheckoutInput) => {
    if (inFlight.current) return;
    if (!isCurrent(context) || !checkoutAvailable) { setError(unavailableReason || "Checkout is unavailable."); return; }
    inFlight.current = true;
    setBusy(true);
    setError("");
    let redirected = false;
    try {
      if ("amount" in input) validateWalletAmount(input.amount);
      const key = getCheckoutRetryKey(kind, input);
      const result = await createStripeCheckout(kind, input, key);
      if (!isCurrent(context)) return;
      rememberStripeCheckout(kind, input, key, result.checkoutId);
      if (result.url) {
        window.location.assign(result.url);
        redirected = true;
      } else {
        setCheckoutId(result.checkoutId);
        setRefreshVersion((value) => value + 1);
      }
    } catch (reason) {
      if (isCurrent(context)) setError(`${stripeErrorMessage(reason)} No new funds or plan activation have been confirmed. Retry uses the same checkout reference.`);
    } finally {
      if (!redirected) { inFlight.current = false; setBusy(false); }
    }
  };

  const openPortal = async () => {
    if (inFlight.current) return;
    if (!isCurrent(context) || !portalAvailable) { setError("Stripe billing management is unavailable. Your subscription was not changed."); return; }
    inFlight.current = true;
    setBusy(true);
    setError("");
    let redirected = false;
    try {
      const url = await createStripePortal();
      if (!isCurrent(context)) return;
      window.location.assign(url);
      redirected = true;
    } catch (reason) {
      if (isCurrent(context)) setError(`${stripeErrorMessage(reason)} Your subscription was not changed by this page.`);
    } finally {
      if (!redirected) { inFlight.current = false; setBusy(false); }
    }
  };

  useEffect(() => {
    const onPageShow = () => {
      inFlight.current = false;
      setBusy(false);
      setAvailabilityVersion((value) => value + 1);
      setRefreshVersion((value) => value + 1);
      const snapshot = current.current.context;
      if (isCurrent(snapshot)) void current.current.refreshAccount().catch((reason: unknown) => {
        if (isCurrent(snapshot)) setError(`Account refresh failed. ${stripeErrorMessage(reason)}`);
      });
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, [isCurrent]);

  return { checkoutAvailable: canManage && !demoMode && checkoutAvailable, portalAvailable: canManage && !demoMode && portalAvailable,
    busy, error, message, checking, unavailableReason, startCheckout, openPortal,
    refresh: () => { setAvailabilityVersion((value) => value + 1); setRefreshVersion((value) => value + 1); } };
}
