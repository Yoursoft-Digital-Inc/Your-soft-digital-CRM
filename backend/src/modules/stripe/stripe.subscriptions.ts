import type Stripe from 'stripe';
import { Prisma, StripeCheckout } from '@prisma/client';
import { BadRequestError } from '../../common/errors/HttpErrors';
import { getPlanDefinition } from '../auth/signup-access';
import { BILLING_PLANS } from '../settings/settings.constants';
import { assertCatalogPrice, getStripeClient, matchCatalogPrice } from './stripe.client';
import { assertCheckoutBinding, flagCheckout, objectId } from './stripe.settlement';
import { lockStripeKey } from './stripe.locks';

async function syncAccess(tx: Prisma.TransactionClient, tenantId: string, plan: string, expiresAt: Date | null, active: boolean) {
  const tenant = await tx.tenant.findUniqueOrThrow({ where: { id: tenantId } });
  const settings = (tenant.settings && typeof tenant.settings === 'object' && !Array.isArray(tenant.settings)) ? tenant.settings as Prisma.JsonObject : {};
  const selection = active ? ({ STARTER: 'basic', PROFESSIONAL: 'standard', ENTERPRISE: 'premium' }[plan] || 'basic') : 'basic';
  const definition = getPlanDefinition(selection);
  await tx.tenant.update({ where: { id: tenantId }, data: { subscriptionTier: active ? selection : 'free', subscriptionExpiresAt: expiresAt,
    settings: { ...settings, plan: selection, enabledModules: definition.enabledModules, uiFeatures: definition.uiFeatures } } });
}

export async function settleSubscriptionEvent(tx: Prisma.TransactionClient, event: Stripe.Event, checkout: StripeCheckout, subscriptionId: string, invoiceId?: string) {
  if (event.account || checkout.kind !== 'SUBSCRIPTION') throw new BadRequestError('Subscription account scope mismatch');
  await lockStripeKey(tx, `tenant:${checkout.tenantId}`);
  const stripe = getStripeClient();
  const subscription = await stripe.subscriptions.retrieve(subscriptionId);
  assertCheckoutBinding(checkout, subscription.metadata, event);
  const customer = await tx.stripeCustomer.findUnique({ where: { tenantId: checkout.tenantId } });
  if (!customer?.customerId || customer.customerId !== objectId(subscription.customer) || customer.mode !== checkout.mode
    || subscription.livemode !== (checkout.mode === 'live')) throw new BadRequestError('Subscription customer or mode mismatch');
  const previous = await tx.stripeSubscription.findUnique({ where: { tenantId: checkout.tenantId } });
  if (previous && previous.providerSubscriptionId !== subscription.id && !['canceled', 'incomplete_expired'].includes(previous.providerStatus)) {
    await flagCheckout(tx, checkout, 'Another subscription is already associated with this tenant');
    return;
  }
  // A delayed event from a replaced subscription must not replace the current subscription.
  if (previous && previous.providerSubscriptionId !== subscription.id && previous.createdAt > checkout.createdAt) return;
  const same = previous?.providerSubscriptionId === subscription.id;
  let paidPeriodEnd = same ? previous.paidPeriodEnd : null;
  let billing = await tx.subscription.findUnique({ where: { tenantId: checkout.tenantId } });
  let planType = billing?.planType || checkout.planType || 'STARTER';
  let billingCycle = billing?.billingCycle || checkout.billingCycle || 'MONTHLY';
  let reconciliationReason = same ? previous.reconciliationReason : null;
  let acceptedPayment = false;
  if (invoiceId && event.type === 'invoice.paid') {
    const invoice = await stripe.invoices.retrieve(invoiceId);
    const line = invoice.lines.data[0];
    const priceId = line?.pricing?.price_details?.price;
    const catalog = typeof priceId === 'string' ? matchCatalogPrice(priceId) : null;
    const linkedSub = objectId(invoice.parent?.subscription_details?.subscription);
    const periodEnd = line?.period?.end ? new Date(line.period.end * 1000) : null;
    let valid = Boolean(catalog && line && periodEnd && linkedSub === subscription.id && objectId(invoice.customer) === customer.customerId
      && invoice.livemode === (checkout.mode === 'live') && invoice.status === 'paid' && invoice.currency === 'cad'
      && invoice.amount_paid === catalog.amountCents && invoice.amount_due === catalog.amountCents && invoice.total === catalog.amountCents
      && !invoice.amount_paid_off_stripe && invoice.collection_method === 'charge_automatically'
      && invoice.lines.data.length === 1 && !invoice.lines.has_more && line.quantity === 1 && line.amount === catalog.amountCents
      && !line.parent?.subscription_item_details?.proration && objectId(line.subscription) === subscription.id);
    if (valid && catalog) {
      assertCatalogPrice(await stripe.prices.retrieve(catalog.priceId), catalog.planType, catalog.billingCycle);
      const payments = await stripe.invoicePayments.list({ invoice: invoice.id, limit: 100 });
      valid = !payments.has_more && payments.data.length === 1;
      const payment = payments.data[0];
      const piId = objectId(payment?.payment?.payment_intent);
      if (!piId || payment.status !== 'paid' || payment.amount_paid !== catalog.amountCents || objectId(payment.invoice) !== invoice.id) valid = false;
      if (valid && piId) {
        const pi = await stripe.paymentIntents.retrieve(piId);
        valid = pi.status === 'succeeded' && pi.amount_received === catalog.amountCents && pi.currency === 'cad'
          && pi.livemode === (checkout.mode === 'live') && objectId(pi.customer) === customer.customerId && !pi.application_fee_amount && !pi.transfer_data;
      }
    }
    if (!valid || !catalog || !periodEnd) {
      reconciliationReason = 'Subscription invoice requires reconciliation: expected one fully paid server-catalog period in CAD';
      await flagCheckout(tx, checkout, reconciliationReason);
    } else {
      const already = await tx.stripeInvoiceSettlement.findUnique({ where: { id: invoice.id } });
      if (!already) {
        await tx.stripeInvoiceSettlement.create({ data: { id: invoice.id, tenantId: checkout.tenantId, providerSubscriptionId: subscription.id,
          amountCents: invoice.amount_paid, currency: invoice.currency, periodEnd } });
        billing = await tx.subscription.upsert({ where: { tenantId: checkout.tenantId },
          create: { tenantId: checkout.tenantId, planType: catalog.planType, billingCycle: catalog.billingCycle, status: 'PENDING', monthlyRate: BILLING_PLANS[catalog.planType].monthlyPrice, totalPaid: invoice.amount_paid / 100 },
          update: { totalPaid: { increment: new Prisma.Decimal(invoice.amount_paid).div(100) } } });
      } else if (already.tenantId !== checkout.tenantId || already.providerSubscriptionId !== subscription.id) throw new BadRequestError('Invoice settlement ownership mismatch');
      if (!paidPeriodEnd || periodEnd >= paidPeriodEnd) {
        paidPeriodEnd = periodEnd;
        planType = catalog.planType;
        billingCycle = catalog.billingCycle;
        reconciliationReason = null;
        acceptedPayment = true;
      }
      await tx.stripeCheckout.update({ where: { id: checkout.id }, data: { subscriptionId: subscription.id, settledCents: checkout.amountCents, status: 'PAID', url: null, reconciliationReason: null } });
    }
  }
  const lifecycle = { customerId: customer.customerId, providerSubscriptionId: subscription.id, checkoutId: checkout.id, mode: checkout.mode,
    providerStatus: subscription.status, cancelAtPeriodEnd: subscription.cancel_at_period_end, paidPeriodEnd,
    lastEventCreated: Math.max(same ? previous.lastEventCreated : 0, event.created), reconciliationReason };
  await tx.stripeSubscription.upsert({ where: { tenantId: checkout.tenantId }, create: { tenantId: checkout.tenantId, ...lifecycle }, update: lifecycle });
  const active = subscription.status === 'active' && Boolean(paidPeriodEnd && paidPeriodEnd > new Date()) && !reconciliationReason;
  const terminal = ['canceled', 'incomplete_expired'].includes(subscription.status);
  if (billing) {
    await tx.subscription.update({ where: { tenantId: checkout.tenantId }, data: {
      ...(acceptedPayment && { planType, billingCycle, monthlyRate: BILLING_PLANS[planType as keyof typeof BILLING_PLANS].monthlyPrice }),
      status: active ? 'ACTIVE' : terminal ? 'CANCELLED' : reconciliationReason ? 'RECONCILIATION_REQUIRED' : subscription.status.toUpperCase(),
      nextBillingDate: active && !subscription.cancel_at_period_end ? paidPeriodEnd : null,
      cancelledAt: terminal ? new Date((subscription.canceled_at || event.created) * 1000) : null,
      failedPayments: subscription.status === 'past_due' || subscription.status === 'unpaid' ? 1 : 0,
    } });
  }
  // Existing legacy entitlements are only replaced once this subscription has a verified payment,
  // or when its previously paid subscription is revoked by a canonical provider state.
  if (paidPeriodEnd) await syncAccess(tx, checkout.tenantId, planType, paidPeriodEnd, active);
}
