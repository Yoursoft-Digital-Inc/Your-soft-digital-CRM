import Stripe from 'stripe';
import { ServiceUnavailableError } from '../../common/errors/HttpErrors';
import { BILLING_PLANS, BillingCycle, BillingPlanKey } from '../settings/settings.constants';
import type { StripeMode } from './stripe.types';

export interface StripeConfiguration {
  mode: StripeMode;
  secretKey: string;
  webhookSecret: string;
  connectWebhookSecret?: string;
  connectClientId?: string;
  frontendOrigin: string;
  portalConfigurationId?: string;
}

export function getStripeConfig(): StripeConfiguration {
  if (process.env.STRIPE_PAYMENTS_ENABLED !== 'true') throw new ServiceUnavailableError('Stripe payments are disabled');
  const mode = process.env.STRIPE_MODE;
  const secretKey = process.env.STRIPE_SECRET_KEY || '';
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || '';
  if ((mode !== 'test' && mode !== 'live') || !secretKey.startsWith(`sk_${mode}_`) || !webhookSecret.startsWith('whsec_')) {
    throw new ServiceUnavailableError('Stripe configuration is missing or its mode does not match');
  }
  if (mode === 'live' && process.env.NODE_ENV !== 'production') throw new ServiceUnavailableError('Live Stripe requires the production runtime');
  let origin: URL;
  try { origin = new URL(process.env.FRONTEND_URL || ''); }
  catch { throw new ServiceUnavailableError('Stripe return origin is not configured'); }
  const localTest = mode === 'test' && ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname);
  if ((origin.protocol !== 'https:' && !(localTest && origin.protocol === 'http:')) || origin.username || origin.password || origin.search || origin.hash || origin.pathname !== '/') {
    throw new ServiceUnavailableError('Stripe return origin is not allowed');
  }
  return { mode, secretKey, webhookSecret, frontendOrigin: origin.origin,
    connectClientId: process.env.STRIPE_CONNECT_CLIENT_ID || undefined,
    connectWebhookSecret: process.env.STRIPE_CONNECT_WEBHOOK_SECRET || undefined,
    portalConfigurationId: process.env.STRIPE_PORTAL_CONFIGURATION_ID || undefined };
}

let cached: { key: string; client: Stripe } | undefined;
export function getStripeClient(): Stripe {
  const config = getStripeConfig();
  if (!cached || cached.key !== config.secretKey) {
    cached = { key: config.secretKey, client: new Stripe(config.secretKey, { timeout: 5000, maxNetworkRetries: 1 }) };
  }
  return cached.client;
}

export function catalogPrice(planType: BillingPlanKey, billingCycle: BillingCycle) {
  const plan = BILLING_PLANS[planType];
  if (!plan || !['MONTHLY', 'YEARLY'].includes(billingCycle)) throw new ServiceUnavailableError('Unknown Stripe billing plan');
  const priceId = process.env[`STRIPE_PRICE_${planType}_${billingCycle}`];
  if (!priceId?.startsWith('price_')) throw new ServiceUnavailableError('Stripe catalog prices are not configured');
  return { priceId, amountCents: Math.round((billingCycle === 'YEARLY' ? plan.yearlyPrice : plan.monthlyPrice) * 100), interval: billingCycle === 'YEARLY' ? 'year' as const : 'month' as const };
}

export function matchCatalogPrice(priceId: string) {
  for (const planType of Object.keys(BILLING_PLANS) as BillingPlanKey[]) {
    for (const billingCycle of ['MONTHLY', 'YEARLY'] as const) {
      if (process.env[`STRIPE_PRICE_${planType}_${billingCycle}`] === priceId) return { planType, billingCycle, ...catalogPrice(planType, billingCycle) };
    }
  }
  return null;
}

export function assertCatalogPrice(price: Stripe.Price, planType: BillingPlanKey, billingCycle: BillingCycle) {
  const expected = catalogPrice(planType, billingCycle);
  const config = getStripeConfig();
  if (price.id !== expected.priceId || !price.active || price.livemode !== (config.mode === 'live') || price.currency !== 'cad' || price.unit_amount !== expected.amountCents || price.type !== 'recurring' || price.recurring?.interval !== expected.interval || price.recurring.interval_count !== 1 || price.recurring.usage_type !== 'licensed') {
    throw new ServiceUnavailableError('Stripe price does not match the server billing catalog');
  }
}

export function hostedStripeUrl(value: string | null | undefined, portal = false): string {
  try {
    const url = new URL(value || '');
    if (url.protocol === 'https:' && !url.username && !url.password && url.hostname === (portal ? 'billing.stripe.com' : 'checkout.stripe.com') && (!url.port || url.port === '443')) return url.href;
  } catch { /* Fail closed on malformed provider responses. */ }
  throw new ServiceUnavailableError('Stripe did not return an allowed hosted URL');
}
