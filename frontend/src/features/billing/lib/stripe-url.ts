export type StripeHostedHost = "checkout.stripe.com" | "billing.stripe.com" | "connect.stripe.com";

export function validateStripeHostedUrl(
  value: unknown,
  allowedHosts: readonly StripeHostedHost[] = ["checkout.stripe.com", "billing.stripe.com"],
): string {
  if (typeof value !== "string" || value.includes("\\")
    || Array.from(value).some((character) => character.charCodeAt(0) <= 32 || character.charCodeAt(0) === 127)) {
    throw new Error("Stripe returned an invalid hosted URL. No redirect was opened.");
  }
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password || url.port
    || !["checkout.stripe.com", "billing.stripe.com", "connect.stripe.com"].includes(url.hostname)
    || !allowedHosts.some((host) => host === url.hostname)) {
    throw new Error("Stripe returned an untrusted hosted URL. No redirect was opened.");
  }
  return url.href;
}
