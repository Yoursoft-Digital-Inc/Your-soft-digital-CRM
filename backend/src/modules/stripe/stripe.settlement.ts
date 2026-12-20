import type Stripe from 'stripe';
import { Prisma, StripeCheckout } from '@prisma/client';
import { BadRequestError } from '../../common/errors/HttpErrors';
import { getStripeClient } from './stripe.client';
import { getConnectedInvoiceHooks } from './stripe.integrations';
import { lockStripeKey } from './stripe.locks';

export const objectId = (value: string | { id: string } | null | undefined): string | null => typeof value === 'string' ? value : value?.id || null;
export const scopeOptions = (checkout: StripeCheckout): Stripe.RequestOptions => checkout.connectedAccountId ? { stripeAccount: checkout.connectedAccountId } : {};

export function assertCheckoutBinding(checkout: StripeCheckout, metadata: Stripe.Metadata | null, event: Stripe.Event) {
  if (checkout.accountScope !== (event.account || 'platform') || checkout.mode !== (event.livemode ? 'live' : 'test')
    || metadata?.zodoCheckoutId !== checkout.id || metadata.tenantId !== checkout.tenantId || metadata.kind !== checkout.kind
    || (metadata.connectedAccountId || '') !== (checkout.connectedAccountId || '')) {
    throw new BadRequestError('Stripe checkout ownership or mode mismatch');
  }
}

export async function flagCheckout(tx: Prisma.TransactionClient, checkout: StripeCheckout, reason: string) {
  if (checkout.kind === 'WALLET') await tx.$queryRaw`SELECT "id" FROM "Wallet" WHERE "tenantId" = ${checkout.tenantId} FOR UPDATE`;
  await tx.stripeCheckout.update({ where: { id: checkout.id }, data: { status: 'RECONCILIATION_REQUIRED', reconciliationReason: reason } });
}

async function walletDelta(tx: Prisma.TransactionClient, checkout: StripeCheckout, deltaCents: number, event: Stripe.Event) {
  if (!deltaCents) return;
  await tx.wallet.upsert({ where: { tenantId: checkout.tenantId }, create: { tenantId: checkout.tenantId, currency: 'CAD', balance: 0 }, update: { tenantId: checkout.tenantId } });
  await tx.$queryRaw`SELECT "id" FROM "Wallet" WHERE "tenantId" = ${checkout.tenantId} FOR UPDATE`;
  const wallet = await tx.wallet.findUniqueOrThrow({ where: { tenantId: checkout.tenantId } });
  if (wallet.currency !== 'CAD' || checkout.currency !== 'cad') throw new BadRequestError('Wallet currency mismatch');
  const balance = new Prisma.Decimal(wallet.balance).plus(new Prisma.Decimal(deltaCents).div(100));
  await tx.wallet.update({ where: { id: wallet.id }, data: { balance } });
  await tx.walletTransaction.create({ data: { walletId: wallet.id, type: deltaCents > 0 ? 'credit' : 'debit', amount: new Prisma.Decimal(Math.abs(deltaCents)).div(100),
    balanceAfter: balance, referenceType: 'stripe', referenceId: checkout.id, createdBy: checkout.createdByUserId,
    description: `Verified Stripe ${deltaCents > 0 ? 'credit' : 'reversal'} (${event.id})` } });
  if (balance.isNegative()) await tx.stripeCheckout.update({ where: { id: checkout.id }, data: { reconciliationReason: 'Refund or dispute exceeds the unspent wallet balance; funding required' } });
}

export async function applyChargeState(tx: Prisma.TransactionClient, original: StripeCheckout, charge: Stripe.Charge, event: Stripe.Event) {
  if (charge.currency !== original.currency || charge.amount !== original.amountCents || objectId(charge.payment_intent) !== original.paymentIntentId
    || charge.livemode !== (original.mode === 'live') || !Number.isSafeInteger(charge.amount_refunded) || charge.amount_refunded < 0 || charge.amount_refunded > original.amountCents) {
    await flagCheckout(tx, original, 'Charge reversal amount, currency, or binding mismatch');
    return;
  }
  const stripe = getStripeClient();
  const disputes = charge.disputed ? await stripe.disputes.list({ charge: charge.id, limit: 100 }, scopeOptions(original)) : { data: [], has_more: false };
  if (disputes.has_more) throw new BadRequestError('Dispute history requires reconciliation');
  const moneyAtRisk = new Set(['needs_response', 'under_review', 'lost']);
  const dispute = disputes.data.find(value => moneyAtRisk.has(value.status)) || disputes.data[0] || null;
  if (disputes.data.some(value => objectId(value.charge) !== charge.id || value.currency !== original.currency || value.livemode !== (original.mode === 'live')
    || !Number.isSafeInteger(value.amount) || value.amount <= 0 || value.amount > original.amountCents)) {
    await flagCheckout(tx, original, 'Dispute amount, currency, or binding requires reconciliation');
    return;
  }
  const refundCents = Math.max(original.refundCents, charge.amount_refunded);
  // Inquiries (warning_*) do not withdraw funds. Only actual chargeback exposure is held.
  const disputedCents = disputes.data.filter(value => moneyAtRisk.has(value.status)).reduce((sum, value) => sum + value.amount, 0);
  const held = disputedCents > 0;
  const reversedCents = Math.min(original.settledCents, refundCents + disputedCents);
  const delta = reversedCents - original.reversedCents;
  if (delta && original.kind === 'WALLET') await walletDelta(tx, original, -delta, event);
  if (delta && original.kind === 'INVOICE') await getConnectedInvoiceHooks().applyReversal(tx, { checkout: original, charge, dispute, event, totalReversedCents: reversedCents, deltaCents: delta });
  const current = await tx.stripeCheckout.findUniqueOrThrow({ where: { id: original.id } });
  await tx.stripeCheckout.update({ where: { id: original.id }, data: { refundCents, reversedCents, disputeStatus: dispute?.status || null,
    disputeEventCreated: Math.max(original.disputeEventCreated, event.created),
    status: current.reconciliationReason ? 'RECONCILIATION_REQUIRED' : held ? 'DISPUTED' : reversedCents === original.amountCents ? 'REFUNDED' : reversedCents > 0 ? 'PARTIALLY_REFUNDED' : original.settledCents ? 'PAID' : original.status } });
}

export async function settleSession(tx: Prisma.TransactionClient, initial: StripeCheckout, sessionId: string, event: Stripe.Event) {
  await lockStripeKey(tx, `tenant:${initial.tenantId}`);
  let checkout = await tx.stripeCheckout.findUniqueOrThrow({ where: { id: initial.id } });
  const stripe = getStripeClient();
  const session = await stripe.checkout.sessions.retrieve(sessionId, {}, scopeOptions(checkout));
  assertCheckoutBinding(checkout, session.metadata, event);
  if (session.livemode !== (checkout.mode === 'live') || session.client_reference_id !== checkout.id || (checkout.sessionId && checkout.sessionId !== session.id)) throw new BadRequestError('Checkout session binding mismatch');
  if (checkout.kind !== 'INVOICE') {
    const customer = await tx.stripeCustomer.findUnique({ where: { tenantId: checkout.tenantId } });
    if (!customer || customer.mode !== checkout.mode || objectId(session.customer) !== customer.customerId) throw new BadRequestError('Stripe customer binding mismatch');
  }
  await tx.stripeCheckout.update({ where: { id: checkout.id }, data: { sessionId: session.id } });
  if (session.status === 'expired' && session.payment_status !== 'paid' && !checkout.settledCents) {
    await tx.stripeCheckout.update({ where: { id: checkout.id }, data: { status: 'EXPIRED', url: null } });
    return;
  }
  if (session.status !== 'complete' || session.payment_status !== 'paid') return;
  if (checkout.kind === 'SUBSCRIPTION') {
    if (session.mode !== 'subscription' || !objectId(session.subscription)) throw new BadRequestError('Subscription session mismatch');
    await tx.stripeCheckout.update({ where: { id: checkout.id }, data: { subscriptionId: objectId(session.subscription) } });
    return; // Only the separately verified invoice payment grants entitlements.
  }
  if (session.mode !== 'payment' || session.amount_total !== checkout.amountCents || session.currency !== checkout.currency) {
    await flagCheckout(tx, checkout, 'Paid Checkout total or currency differs from the requested amount');
    return;
  }
  const piId = objectId(session.payment_intent);
  if (!piId) throw new BadRequestError('Missing payment intent');
  const pi = await stripe.paymentIntents.retrieve(piId, {}, scopeOptions(checkout));
  assertCheckoutBinding(checkout, pi.metadata, event);
  if (pi.status !== 'succeeded' || pi.amount !== checkout.amountCents || pi.amount_received !== checkout.amountCents || pi.currency !== checkout.currency
    || pi.livemode !== (checkout.mode === 'live') || pi.application_fee_amount || pi.transfer_data || (checkout.paymentIntentId && checkout.paymentIntentId !== pi.id)) {
    await flagCheckout(tx, checkout, 'Payment intent amount, currency, destination, or status mismatch');
    return;
  }
  const chargeId = objectId(pi.latest_charge);
  if (!chargeId) throw new BadRequestError('Missing settled charge');
  const charge = await stripe.charges.retrieve(chargeId, {}, scopeOptions(checkout));
  if (!charge.paid || !charge.captured || charge.amount_captured !== checkout.amountCents || charge.amount !== checkout.amountCents || charge.currency !== checkout.currency || objectId(charge.payment_intent) !== pi.id) {
    await flagCheckout(tx, checkout, 'Charge is not fully captured for this payment');
    return;
  }
  checkout = await tx.stripeCheckout.update({ where: { id: checkout.id }, data: { paymentIntentId: pi.id, sessionId: session.id } });
  if (!checkout.settledCents) {
    if (checkout.kind === 'WALLET') await walletDelta(tx, checkout, checkout.amountCents, event);
    else await getConnectedInvoiceHooks().settleVerifiedPaid(tx, { checkout, session, paymentIntent: pi, event });
    checkout = await tx.stripeCheckout.update({ where: { id: checkout.id }, data: { settledCents: checkout.amountCents, status: 'PAID', url: null } });
  }
  // Inspect the canonical charge even on a delayed completion after a refund/dispute.
  await applyChargeState(tx, checkout, charge, event);
}
