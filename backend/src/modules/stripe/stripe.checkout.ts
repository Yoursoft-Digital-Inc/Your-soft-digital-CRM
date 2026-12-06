import { createHash } from 'crypto';
import type Stripe from 'stripe';
import type { StripeCheckout } from '@prisma/client';
import { prisma } from '../../config/database';
import { BadRequestError, ConflictError, NotFoundError, ServiceUnavailableError } from '../../common/errors/HttpErrors';
import { assertCatalogPrice, catalogPrice, getStripeClient, getStripeConfig, hostedStripeUrl } from './stripe.client';
import { lockStripeKey } from './stripe.locks';
import { getConnectedInvoiceHooks } from './stripe.integrations';
import type { CheckoutResponse, TrustedCheckoutSpec } from './stripe.types';

export function checkoutResponse(row: StripeCheckout): CheckoutResponse {
  return { checkoutId: row.id, url: row.status === 'OPEN' && row.expiresAt && row.expiresAt.getTime() > Date.now() ? row.url : null,
    status: row.status, sessionId: row.sessionId, expiresAt: row.expiresAt?.toISOString() || null,
    amount: row.amountCents / 100, currency: row.currency.toUpperCase() };
}

export async function refreshCheckout(row: StripeCheckout): Promise<StripeCheckout> {
  if (!row.sessionId || !['OPEN', 'PENDING'].includes(row.status)) return row;
  return prisma.$transaction(async tx => {
    await lockStripeKey(tx, `tenant:${row.tenantId}`);
    const current = await tx.stripeCheckout.findUniqueOrThrow({ where: { id: row.id } });
    if (!['OPEN', 'PENDING'].includes(current.status)) return current;
    const session = await getStripeClient().checkout.sessions.retrieve(current.sessionId!, {}, current.connectedAccountId ? { stripeAccount: current.connectedAccountId } : {});
    if (session.id !== current.sessionId || session.metadata?.zodoCheckoutId !== current.id || session.metadata.tenantId !== current.tenantId
      || session.livemode !== (current.mode === 'live')) throw new ConflictError('Checkout status binding mismatch');
    if (session.status === 'expired' && session.payment_status !== 'paid') return tx.stripeCheckout.update({ where: { id: current.id }, data: { status: 'EXPIRED', url: null } });
    if (session.status === 'complete') return tx.stripeCheckout.update({ where: { id: current.id }, data: { url: null } });
    return current;
  }, { timeout: 20000 });
}

async function platformCustomer(tenantId: string) {
  const config = getStripeConfig();
  const record = await prisma.stripeCustomer.upsert({ where: { tenantId }, create: { tenantId, mode: config.mode }, update: { tenantId } });
  if (record.mode !== config.mode) throw new ConflictError('The workspace Stripe customer belongs to a different mode');
  if (record.customerId) return record.customerId;
  if (Date.now() - record.createdAt.getTime() > 23 * 3600000) throw new ConflictError('Pending Stripe customer requires reconciliation');
  const customer = await getStripeClient().customers.create({ metadata: { tenantId, zodoCustomerId: record.id } }, { idempotencyKey: `zodo:customer:${record.id}` });
  if (customer.livemode !== (config.mode === 'live')) throw new ServiceUnavailableError('Stripe customer mode mismatch');
  await prisma.stripeCustomer.update({ where: { id: record.id }, data: { customerId: customer.id } });
  return customer.id;
}

export async function createHostedCheckout(spec: TrustedCheckoutSpec, idempotencyKey: string): Promise<CheckoutResponse> {
  const config = getStripeConfig();
  if (!/^[A-Za-z0-9._:-]{8,128}$/.test(idempotencyKey || '')) throw new BadRequestError('A valid Idempotency-Key is required');
  const amountCents = spec.kind === 'SUBSCRIPTION' ? catalogPrice(spec.planType, spec.billingCycle).amountCents : spec.amountCents;
  const currency = spec.kind === 'INVOICE' ? spec.currency.toLowerCase() : 'cad';
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0 || amountCents > 99999999 || !['cad', 'usd', 'eur', 'gbp', 'aud', 'inr', 'cny'].includes(currency)) throw new BadRequestError('Invalid checkout amount or currency');
  if (spec.kind === 'WALLET' && (amountCents < 2000 || amountCents > 500000)) throw new BadRequestError('Wallet top-ups must be between CAD 20 and CAD 5000');
  if (spec.kind === 'INVOICE' && (!spec.connectedAccountId || !config.connectWebhookSecret?.startsWith('whsec_'))) throw new ServiceUnavailableError('Connected invoice payments are not configured');
  const accountScope = spec.kind === 'INVOICE' ? spec.connectedAccountId : 'platform';
  const canonical = { kind: spec.kind, amountCents, currency, accountScope,
    invoiceId: spec.kind === 'INVOICE' ? spec.invoiceId : null,
    planType: spec.kind === 'SUBSCRIPTION' ? spec.planType : null,
    billingCycle: spec.kind === 'SUBSCRIPTION' ? spec.billingCycle : null };
  const requestHash = createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
  const checkout = await prisma.$transaction(async tx => {
    await lockStripeKey(tx, `tenant:${spec.tenantId}`);
    const existing = await tx.stripeCheckout.findUnique({ where: { tenantId_requestKey: { tenantId: spec.tenantId, requestKey: idempotencyKey } } });
    if (existing) {
      if (existing.requestHash !== requestHash || existing.mode !== config.mode) throw new ConflictError('Idempotency key was already used for a different checkout');
      return existing;
    }
    if (spec.kind === 'INVOICE') {
      const connection = await tx.stripeConnection.findFirst({ where: { tenantId: spec.tenantId, accountId: spec.connectedAccountId, mode: config.mode, status: 'ACTIVE', chargesEnabled: true, payoutsEnabled: true, detailsSubmitted: true, cardPaymentsActive: true } });
      if (!connection) throw new ServiceUnavailableError('The connected account cannot accept payments');
      await tx.$queryRaw`SELECT "id" FROM "Invoice" WHERE "id" = ${spec.invoiceId} AND "tenantId" = ${spec.tenantId} FOR UPDATE`;
      const invoice = await tx.invoice.findFirst({ where: { id: spec.invoiceId, tenantId: spec.tenantId } });
      if (!invoice) throw new NotFoundError('Invoice not found');
      if (['CANCELLED', 'REFUNDED'].includes(invoice.status) || invoice.currency.toLowerCase() !== currency || Math.round(Number(invoice.amountDue) * 100) !== amountCents) throw new ConflictError('The invoice balance changed; refresh before creating a payment link');
      await getConnectedInvoiceHooks().validateCheckout(tx, spec);
    }
    const pending = await tx.stripeCheckout.findFirst({ where: { tenantId: spec.tenantId, kind: spec.kind,
      ...(spec.kind === 'INVOICE' && { invoiceId: spec.invoiceId }),
      OR: [{ status: { in: ['PENDING', 'OPEN'] } }, { status: 'RECONCILIATION_REQUIRED', ...(spec.kind === 'WALLET' && { settledCents: 0 }) },
        ...(spec.kind === 'INVOICE' ? [{ status: 'DISPUTED' }] : [])] } });
    if (pending) {
      if (pending.requestHash === requestHash && pending.mode === config.mode) return pending;
      throw new ConflictError(`A different checkout is unresolved (${pending.id}); resume its original amount or plan, or request reconciliation`);
    }
    if (spec.kind === 'SUBSCRIPTION') {
      const subscription = await tx.stripeSubscription.findUnique({ where: { tenantId: spec.tenantId } });
      if (subscription && !['canceled', 'incomplete_expired'].includes(subscription.providerStatus)) throw new ConflictError('Manage the existing subscription through the billing portal');
    }
    return tx.stripeCheckout.create({ data: { ...canonical, tenantId: spec.tenantId, createdByUserId: spec.userId,
      connectedAccountId: spec.kind === 'INVOICE' ? spec.connectedAccountId : null,
      mode: config.mode, requestKey: idempotencyKey, requestHash } });
  });
  if (checkout.sessionId || !['PENDING', 'OPEN'].includes(checkout.status)) return checkoutResponse(await refreshCheckout(checkout));
  if (Date.now() - checkout.createdAt.getTime() > 23 * 3600000) throw new ConflictError('Pending checkout requires reconciliation before retrying');
  const stripe = getStripeClient();
  const customerId = spec.kind === 'INVOICE' ? undefined : await platformCustomer(spec.tenantId);
  const metadata = { zodoCheckoutId: checkout.id, tenantId: spec.tenantId, kind: spec.kind, connectedAccountId: spec.kind === 'INVOICE' ? spec.connectedAccountId : '' };
  const returnPath = spec.kind === 'INVOICE' ? '/payment-result' : spec.kind === 'WALLET' ? '/roof-estimator' : '/settings/billing';
  const returnUrl = (state: string) => `${config.frontendOrigin}${returnPath}?checkout=${state}&checkoutId=${checkout.id}`;
  let lineItems: Stripe.Checkout.SessionCreateParams.LineItem[];
  if (spec.kind === 'SUBSCRIPTION') {
    const price = catalogPrice(spec.planType, spec.billingCycle);
    assertCatalogPrice(await stripe.prices.retrieve(price.priceId), spec.planType, spec.billingCycle);
    lineItems = [{ price: price.priceId, quantity: 1 }];
  } else {
    lineItems = [{ quantity: 1, price_data: { currency: currency.toLowerCase(), unit_amount: amountCents,
      product_data: { name: spec.kind === 'INVOICE' ? 'Invoice payment' : 'ZODO wallet credit' } } }];
  }
  const params: Stripe.Checkout.SessionCreateParams = {
    mode: spec.kind === 'SUBSCRIPTION' ? 'subscription' : 'payment', customer: customerId,
    ...(spec.kind === 'INVOICE' && spec.customerEmail && { customer_email: spec.customerEmail }),
    client_reference_id: checkout.id, metadata, line_items: lineItems,
    allowed_payment_method_types: ['card'], allow_promotion_codes: false,
    adaptive_pricing: { enabled: false },
    automatic_tax: { enabled: false }, success_url: returnUrl('returned'), cancel_url: returnUrl('cancelled'),
    ...(spec.kind === 'SUBSCRIPTION' ? { subscription_data: { metadata } } : { payment_intent_data: { metadata } }),
  };
  const session = await stripe.checkout.sessions.create(params, { idempotencyKey: `zodo:checkout:${checkout.id}`,
    ...(spec.kind === 'INVOICE' && { stripeAccount: spec.connectedAccountId }) });
  if (session.livemode !== (config.mode === 'live')) throw new ServiceUnavailableError('Stripe Checkout mode mismatch');
  const url = hostedStripeUrl(session.url);
  const saved = await prisma.$transaction(async tx => {
    await lockStripeKey(tx, `tenant:${spec.tenantId}`);
    const current = await tx.stripeCheckout.findUniqueOrThrow({ where: { id: checkout.id } });
    if (current.sessionId && current.sessionId !== session.id) throw new ConflictError('Provider checkout response requires reconciliation');
    return tx.stripeCheckout.update({ where: { id: checkout.id }, data: { sessionId: session.id, customerId: customerId || (typeof session.customer === 'string' ? session.customer : null),
      url, expiresAt: new Date(session.expires_at * 1000), status: current.status === 'PENDING' ? 'OPEN' : current.status } });
  });
  return checkoutResponse(saved);
}
