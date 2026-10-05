import api from "@/lib/axios";
import { validateStripeHostedUrl } from "../lib/stripe-url";

export interface StripeConnection {
  available: boolean;
  connected: boolean;
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
  readyForPayments: boolean;
  accountId?: string | null;
  mode: "test" | "live" | null;
  reason?: string | null;
}

function dataOf(response: unknown): Record<string, unknown> {
  if (!response || typeof response !== "object" || !("success" in response) || response.success !== true
    || !("data" in response) || !response.data || typeof response.data !== "object" || Array.isArray(response.data)) {
    throw new Error("Stripe connection could not be verified.");
  }
  return response.data as Record<string, unknown>;
}

function connectionOf(response: unknown): StripeConnection {
  const data = dataOf(response);
  if (["available", "connected", "chargesEnabled", "payoutsEnabled", "readyForPayments"].some(key => typeof data[key] !== "boolean")
    || !["test", "live", null].includes(data.mode as string | null)
    || (data.reason != null && typeof data.reason !== "string")
    || (data.accountId != null && (typeof data.accountId !== "string" || !/^acct_[A-Za-z0-9]+$/.test(data.accountId)))
    || (data.connected && (!data.accountId || !data.mode))
    || (data.readyForPayments && (!data.available || !data.connected || !data.chargesEnabled || !data.payoutsEnabled))) throw new Error("Stripe connection status could not be verified.");
  return data as unknown as StripeConnection;
}

export async function getStripeConnection(): Promise<StripeConnection> {
  return connectionOf((await api.get("/stripe/connect/status")).data);
}

export async function authorizeStripeConnection(): Promise<string> {
  const data = dataOf((await api.post("/stripe/connect/authorize", {})).data);
  return validateStripeHostedUrl(data.url, ["connect.stripe.com"]);
}

export async function completeStripeConnection(code: string, state: string): Promise<StripeConnection> {
  return connectionOf((await api.post("/stripe/connect/complete", { code, state })).data);
}

export async function disconnectStripeConnection(): Promise<StripeConnection> {
  return connectionOf((await api.post("/stripe/connect/disconnect", {})).data);
}

export async function createInvoiceCheckout(invoiceId: string, idempotencyKey: string): Promise<{ checkoutId: string; url: string | null; status: string }> {
  const data = dataOf((await api.post(`/stripe/invoices/${encodeURIComponent(invoiceId)}/checkout`, {}, {
    headers: { "Idempotency-Key": idempotencyKey },
  })).data);
  if (typeof data.checkoutId !== "string" || typeof data.status !== "string") throw new Error("Invoice checkout could not be verified.");
  return {
    checkoutId: data.checkoutId,
    status: data.status,
    url: (data.status === "OPEN" || data.status === "PENDING") && data.url !== null ? validateStripeHostedUrl(data.url, ["checkout.stripe.com"]) : null,
  };
}
