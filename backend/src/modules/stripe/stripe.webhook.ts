import { createHash } from 'crypto';
import { Router, raw } from 'express';
import type Stripe from 'stripe';
import { prisma } from '../../config/database';
import { BadRequestError } from '../../common/errors/HttpErrors';
import { AppError } from '../../common/errors/AppError';
import { getStripeClient, getStripeConfig } from './stripe.client';
import { lockStripeKey } from './stripe.locks';
import { applyChargeState, assertCheckoutBinding, objectId, settleSession } from './stripe.settlement';
import { settleSubscriptionEvent } from './stripe.subscriptions';

export function verifyStripeEvent(body: Buffer, signature: string): Stripe.Event {
  const config = getStripeConfig();
  if (!Buffer.isBuffer(body) || !signature) throw new BadRequestError('Stripe requires a signed raw request');
  const stripe = getStripeClient();
  for (const [secret, connected] of [[config.webhookSecret, false], [config.connectWebhookSecret, true]] as const) {
    if (!secret) continue;
    let event: Stripe.Event;
    try { event = stripe.webhooks.constructEvent(body, signature, secret); } catch { continue; }
    if (Boolean(event.account) !== connected || event.livemode !== (config.mode === 'live')) throw new BadRequestError('Stripe webhook account scope or mode mismatch');
    return event;
  }
  throw new BadRequestError('Invalid Stripe webhook signature');
}

// Exported for isolated tests; HTTP callers can reach this only after signature verification.
export async function dispatchStripeEvent(event: Stripe.Event, payloadHash: string) {
  return prisma.$transaction(async tx => {
    await lockStripeKey(tx, `event:${event.id}`);
    const accountScope = event.account || 'platform';
    const existing = await tx.stripeWebhookEvent.findUnique({ where: { id: event.id } });
    if (existing) {
      if (existing.payloadHash !== payloadHash || existing.accountScope !== accountScope || existing.mode !== (event.livemode ? 'live' : 'test')) throw new BadRequestError('Webhook replay binding mismatch');
      return { duplicate: true };
    }
    const object = event.data.object as Stripe.Event.Data.Object & { id: string; metadata?: Stripe.Metadata; payment_intent?: string | Stripe.PaymentIntent; charge?: string | Stripe.Charge; parent?: Stripe.Invoice.Parent; };
    await tx.stripeWebhookEvent.create({ data: { id: event.id, mode: event.livemode ? 'live' : 'test', accountScope,
      type: event.type, objectId: object.id, providerCreated: event.created, payloadHash } });
    let handled = false;
    if (event.type.startsWith('checkout.session.')) {
      const checkout = object.metadata?.zodoCheckoutId ? await tx.stripeCheckout.findUnique({ where: { id: object.metadata.zodoCheckoutId } }) : null;
      if (checkout) { await settleSession(tx, checkout, object.id, event); handled = true; }
    } else if (event.type === 'charge.refunded' || event.type.startsWith('charge.dispute.')) {
      const options = event.account ? { stripeAccount: event.account } : {};
      const stripe = getStripeClient();
      const chargeId = event.type === 'charge.refunded' ? object.id : objectId(object.charge);
      if (!chargeId) throw new BadRequestError('Missing reversal charge');
      const snapshot = await stripe.charges.retrieve(chargeId, {}, options);
      const piId = objectId(snapshot.payment_intent);
      const pi = piId ? await stripe.paymentIntents.retrieve(piId, {}, options) : null;
      const checkout = pi?.metadata?.zodoCheckoutId ? await tx.stripeCheckout.findUnique({ where: { id: pi.metadata.zodoCheckoutId } }) : null;
      if (checkout && pi) {
        assertCheckoutBinding(checkout, pi.metadata, event);
        await lockStripeKey(tx, `tenant:${checkout.tenantId}`);
        const current = await tx.stripeCheckout.findUniqueOrThrow({ where: { id: checkout.id } });
        if (current.paymentIntentId && current.paymentIntentId !== pi.id) throw new BadRequestError('Reversal payment binding mismatch');
        const bound = await tx.stripeCheckout.update({ where: { id: current.id }, data: { paymentIntentId: pi.id } });
        await applyChargeState(tx, bound, await stripe.charges.retrieve(chargeId, {}, options), event);
        handled = true;
      }
    } else if (!event.account && (event.type.startsWith('customer.subscription.') || event.type === 'invoice.paid' || event.type === 'invoice.payment_failed')) {
      const stripe = getStripeClient();
      const invoice = event.type.startsWith('invoice.') ? await stripe.invoices.retrieve(object.id) : null;
      const subId = invoice ? objectId(invoice.parent?.subscription_details?.subscription) : object.id;
      if (subId) {
        const sub = await stripe.subscriptions.retrieve(subId);
        const checkout = sub.metadata?.zodoCheckoutId ? await tx.stripeCheckout.findUnique({ where: { id: sub.metadata.zodoCheckoutId } }) : null;
        if (checkout) { await settleSubscriptionEvent(tx, event, checkout, subId, invoice?.id); handled = true; }
      }
    } else if (event.account && (event.type === 'account.updated' || event.type === 'account.application.deauthorized')) {
      const connection = await tx.stripeConnection.findUnique({ where: { accountId: event.account } });
      if (connection && connection.mode === (event.livemode ? 'live' : 'test')) {
        await lockStripeKey(tx, `tenant:${connection.tenantId}`);
        if (event.type === 'account.application.deauthorized') {
          await tx.stripeConnection.update({ where: { id: connection.id }, data: { status: 'DISCONNECTED', disconnectedAt: new Date(), chargesEnabled: false, payoutsEnabled: false, cardPaymentsActive: false } });
        } else {
          if (object.id !== event.account) throw new BadRequestError('Connected account event mismatch');
          const account = await getStripeClient().accounts.retrieve(event.account);
          await tx.stripeConnection.update({ where: { id: connection.id }, data: { chargesEnabled: account.charges_enabled,
            payoutsEnabled: account.payouts_enabled, cardPaymentsActive: account.capabilities?.card_payments === 'active', detailsSubmitted: account.details_submitted } });
        }
        handled = true;
      }
    }
    await tx.stripeWebhookEvent.update({ where: { id: event.id }, data: { status: handled ? 'PROCESSED' : 'IGNORED', processedAt: new Date() } });
    return { duplicate: false };
  }, { timeout: 60000, maxWait: 10000 });
}

export const stripeWebhookRouter = Router();
stripeWebhookRouter.post('/', raw({ type: 'application/json', limit: '1mb' }), async (req, res) => {
  try {
    const signature = req.headers['stripe-signature'];
    const event = verifyStripeEvent(req.body, typeof signature === 'string' ? signature : '');
    await dispatchStripeEvent(event, createHash('sha256').update(req.body).digest('hex'));
    res.json({ received: true });
  } catch (error) {
    // Do not log provider errors or raw bodies: they may contain customer data.
    const status = error instanceof AppError && error.statusCode === 400 ? 400 : 503;
    res.status(status).json({ success: false, message: status === 400 ? 'Invalid Stripe webhook' : 'Stripe webhook processing unavailable; retry required' });
  }
});
