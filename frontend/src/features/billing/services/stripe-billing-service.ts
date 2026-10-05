import { isAxiosError } from "axios";
import api from "@/lib/axios";
import { AUTH_STORAGE_KEYS, getAccessToken } from "@/features/auth/lib/auth-storage";
import type { BillingCycle, BillingPlanKey } from "@/features/settings/services/settings-service";
import { validateStripeHostedUrl } from "../lib/stripe-url";

export type CheckoutKind = "WALLET" | "SUBSCRIPTION";
export type CheckoutStatus = "PENDING" | "OPEN" | "PAID" | "EXPIRED" | "FAILED" | "PARTIALLY_REFUNDED" | "REFUNDED" | "DISPUTED" | "RECONCILIATION_REQUIRED";
export interface StripeAvailability {
  enabled: boolean;
  configured: boolean;
  mode: "test" | "live" | null;
  subscriptionsAvailable: boolean;
  walletTopupsAvailable: boolean;
  portalAvailable: boolean;
}
export interface StripeCheckout {
  checkoutId: string;
  kind: CheckoutKind;
  status: CheckoutStatus;
  amount: number;
  currency: "CAD";
  reconciliationRequired: boolean;
}
export interface CheckoutRedirect {
  checkoutId: string;
  status: CheckoutStatus;
  url: string | null;
}
export type SubscriptionCheckoutInput = { planType: BillingPlanKey; billingCycle: BillingCycle };
export type CheckoutInput = { amount: number } | SubscriptionCheckoutInput;
const statuses: readonly string[] = ["PENDING", "OPEN", "PAID", "EXPIRED", "FAILED", "PARTIALLY_REFUNDED", "REFUNDED", "DISPUTED", "RECONCILIATION_REQUIRED"];
const checkoutIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const record = (value: unknown): Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
function dataOf(value: unknown) {
  const envelope = record(value);
  if (envelope.success !== true) throw new Error("Billing response could not be verified.");
  return record(envelope.data);
}
function checkoutIdentity(data: Record<string, unknown>) {
  if (typeof data.checkoutId !== "string" || !checkoutIdPattern.test(data.checkoutId)
    || typeof data.status !== "string" || !statuses.includes(data.status)) {
    throw new Error("Checkout status could not be verified.");
  }
  return { checkoutId: data.checkoutId, status: data.status as CheckoutStatus };
}
export function stripeErrorMessage(error: unknown): string {
  if (isAxiosError<{ message?: string }>(error) && typeof error.response?.data?.message === "string") return error.response.data.message;
  return error instanceof Error ? error.message : "Payment service unavailable. No payment has been confirmed.";
}
export async function getStripeAvailability(): Promise<StripeAvailability> {
  const data = dataOf((await api.get("/stripe/status")).data);
  if (["enabled", "configured", "subscriptionsAvailable", "walletTopupsAvailable", "portalAvailable"].some((key) => typeof data[key] !== "boolean")
    || !["test", "live", null].includes(data.mode as string | null)
    || (data.configured && data.mode === null)) throw new Error("Payment provider availability could not be verified.");
  return { enabled: data.enabled as boolean, configured: data.configured as boolean, mode: data.mode as StripeAvailability["mode"],
    subscriptionsAvailable: data.subscriptionsAvailable as boolean, walletTopupsAvailable: data.walletTopupsAvailable as boolean, portalAvailable: data.portalAvailable as boolean };
}
export async function getStripeCheckout(checkoutId: string): Promise<StripeCheckout> {
  if (!checkoutIdPattern.test(checkoutId)) throw new Error("Invalid checkout reference. No payment has been confirmed.");
  const data = dataOf((await api.get(`/stripe/checkouts/${checkoutId}`)).data);
  const identity = checkoutIdentity(data);
  if (identity.checkoutId !== checkoutId || !["WALLET", "SUBSCRIPTION"].includes(String(data.kind))
    || typeof data.amount !== "number" || !Number.isFinite(data.amount) || data.amount < 0
    || data.currency !== "CAD" || typeof data.reconciliationRequired !== "boolean") throw new Error("Checkout details could not be verified.");
  return { ...identity, kind: data.kind as CheckoutKind, amount: data.amount, currency: "CAD", reconciliationRequired: data.reconciliationRequired };
}
export function validateWalletAmount(amount: number): void {
  if (!Number.isFinite(amount) || amount < 20 || amount > 5000 || Math.abs(amount * 100 - Math.round(amount * 100)) > 0.000001) {
    throw new Error("Enter a CAD amount from $20.00 to $5,000.00 with at most two decimal places.");
  }
}
export async function createStripeCheckout(kind: CheckoutKind, input: CheckoutInput, idempotencyKey: string): Promise<CheckoutRedirect> {
  if (!/^[A-Za-z0-9._:-]{8,128}$/.test(idempotencyKey)) throw new Error("Invalid checkout retry reference.");
  if (kind === "WALLET") {
    if (!("amount" in input)) throw new Error("A wallet amount is required.");
    validateWalletAmount(input.amount);
  } else if (!("planType" in input) || !["STARTER", "PROFESSIONAL", "ENTERPRISE"].includes(input.planType) || !["MONTHLY", "YEARLY"].includes(input.billingCycle)) {
    throw new Error("Select a valid subscription plan and billing cycle.");
  }
  const data = dataOf((await api.post(`/stripe/${kind === "WALLET" ? "wallet" : "subscription"}-checkout`, input, { headers: { "Idempotency-Key": idempotencyKey } })).data);
  const identity = checkoutIdentity(data);
  const url = data.url === null ? null : validateStripeHostedUrl(data.url);
  return { ...identity, url: identity.status === "OPEN" || identity.status === "PENDING" ? url : null };
}
export async function createStripePortal(): Promise<string> {
  const data = dataOf((await api.post("/stripe/portal", {})).data);
  return validateStripeHostedUrl(data.url, ["billing.stripe.com"]);
}

export function getBillingAccessContext(): string | null {
  try {
    const token = getAccessToken();
    return token ? JSON.stringify([token, ...[AUTH_STORAGE_KEYS.tenant, AUTH_STORAGE_KEYS.user, AUTH_STORAGE_KEYS.employee, AUTH_STORAGE_KEYS.permissions].map((key) => localStorage.getItem(key))]) : null;
  } catch { return null; }
}
function retryPrefix(): string {
  const tenant = record(JSON.parse(localStorage.getItem(AUTH_STORAGE_KEYS.tenant) || "null"));
  const user = record(JSON.parse(localStorage.getItem(AUTH_STORAGE_KEYS.user) || "null"));
  if (typeof tenant.id !== "string" || !tenant.id) throw new Error("Workspace could not be verified. Checkout was not started.");
  return `zodo:stripe-retry:${encodeURIComponent(JSON.stringify([tenant.id, user.id || user.email || "member"]))}:`;
}
function retryStorageKey(kind: CheckoutKind, input: CheckoutInput): string {
  const payload = "amount" in input ? input.amount.toFixed(2) : `${input.planType}:${input.billingCycle}`;
  return `${retryPrefix()}${kind}:${payload}`;
}
export function getCheckoutRetryKey(kind: CheckoutKind, input: CheckoutInput): string {
  const storageKey = retryStorageKey(kind, input);
  const previous = sessionStorage.getItem(storageKey);
  if (previous) {
    const attempt = record(JSON.parse(previous));
    if (typeof attempt.key !== "string" || !/^[A-Za-z0-9._:-]{8,128}$/.test(attempt.key)) throw new Error("Stored checkout reference is invalid. Contact support before retrying.");
    return attempt.key;
  }
  const key = crypto.randomUUID();
  // Persist before sending so a reload or an uncertain response keeps the same payment attempt.
  sessionStorage.setItem(storageKey, JSON.stringify({ key }));
  return key;
}
export function rememberStripeCheckout(kind: CheckoutKind, input: CheckoutInput, key: string, checkoutId: string): void {
  sessionStorage.setItem(retryStorageKey(kind, input), JSON.stringify({ key, checkoutId }));
}
export function clearStripeCheckoutRetry(checkoutId: string): void {
  const prefix = retryPrefix();
  const keys = Array.from({ length: sessionStorage.length }, (_, index) => sessionStorage.key(index));
  for (const key of keys) {
    if (key?.startsWith(prefix)) {
      try {
        if (record(JSON.parse(sessionStorage.getItem(key) || "null")).checkoutId === checkoutId) sessionStorage.removeItem(key);
      } catch { /* Keep unreadable attempts for manual reconciliation. */ }
    }
  }
}
