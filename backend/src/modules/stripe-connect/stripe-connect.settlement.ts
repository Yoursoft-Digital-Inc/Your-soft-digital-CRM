import { Prisma, StripeCheckout } from '@prisma/client';
import { ConflictError } from '../../common/errors/HttpErrors';
import { lockInvoice } from '../invoices/invoice-lock';
import type { ConnectedInvoiceHooks, TrustedCheckoutSpec } from '../stripe/stripe.types';
import { invoiceAmountCents } from './stripe-connect.service';

async function flagReconciliation(tx: Prisma.TransactionClient, checkout: StripeCheckout, reason: string): Promise<void> {
    await tx.stripeCheckout.update({ where: { id: checkout.id }, data: { reconciliationReason: reason } });
}

async function validateCheckout(tx: Prisma.TransactionClient, spec: Extract<TrustedCheckoutSpec, { kind: 'INVOICE' }>): Promise<void> {
    await lockInvoice(tx, spec.invoiceId, spec.tenantId);
    const invoice = await tx.invoice.findFirst({ where: { id: spec.invoiceId, tenantId: spec.tenantId } });
    if (!invoice || invoiceAmountCents(invoice) !== spec.amountCents || invoice.currency.toLowerCase() !== spec.currency) {
        throw new ConflictError('The invoice balance changed. Refresh it before creating a payment link.');
    }
}

const settleVerifiedPaid: ConnectedInvoiceHooks['settleVerifiedPaid'] = async (tx, { checkout, session, paymentIntent }) => {
    if (!checkout.invoiceId || !checkout.connectedAccountId || session.payment_status !== 'paid'
        || paymentIntent.status !== 'succeeded' || paymentIntent.amount_received !== checkout.amountCents
        || paymentIntent.currency !== checkout.currency.toLowerCase()) {
        throw new ConflictError('Invoice payment is not verified');
    }
    await lockInvoice(tx, checkout.invoiceId, checkout.tenantId);
    const invoice = await tx.invoice.findFirst({ where: { id: checkout.invoiceId, tenantId: checkout.tenantId } });
    if (!invoice || invoice.currency.toLowerCase() !== checkout.currency.toLowerCase()) {
        await flagReconciliation(tx, checkout, 'Payment received but the invoice is missing or its currency changed');
        return;
    }
    const reference = `stripe:${checkout.connectedAccountId}:${paymentIntent.id}`;
    const existing = await tx.invoicePayment.findUnique({ where: { id: checkout.id } });
    if (existing) {
        if (existing.tenantId !== checkout.tenantId || existing.invoiceId !== checkout.invoiceId || existing.reference !== reference) {
            throw new ConflictError('Invoice payment ledger binding mismatch');
        }
        return;
    }
    const amount = new Prisma.Decimal(checkout.amountCents).div(100);
    const amountPaid = new Prisma.Decimal(invoice.amountPaid).plus(amount);
    const amountDue = Prisma.Decimal.max(new Prisma.Decimal(invoice.total).minus(amountPaid), 0);
    await tx.invoicePayment.create({ data: {
        id: checkout.id, tenantId: checkout.tenantId, invoiceId: invoice.id,
        clientId: invoice.clientId, projectId: invoice.projectId, amount,
        paymentMethod: 'STRIPE', reference, notes: `Verified Stripe Checkout ${checkout.sessionId}`,
    } });
    const cancelled = invoice.status === 'CANCELLED' || invoice.status === 'REFUNDED';
    await tx.invoice.update({ where: { id_tenantId: { id: invoice.id, tenantId: checkout.tenantId } }, data: {
        amountPaid, amountDue,
        status: cancelled ? invoice.status : amountDue.isZero() ? 'PAID' : 'PARTIALLY_PAID',
        paidAt: !cancelled && amountDue.isZero() ? new Date() : null,
    } });
    if (cancelled || amountPaid.gt(invoice.total)) {
        await flagReconciliation(tx, checkout, 'Payment received after cancellation or beyond the current invoice balance; review refund requirements');
    }
};

const applyReversal: ConnectedInvoiceHooks['applyReversal'] = async (tx, { checkout, totalReversedCents, deltaCents }) => {
    if (!checkout.invoiceId || !Number.isInteger(totalReversedCents) || totalReversedCents < 0 || totalReversedCents > checkout.settledCents) {
        throw new ConflictError('Invalid Stripe invoice reversal');
    }
    await lockInvoice(tx, checkout.invoiceId, checkout.tenantId);
    const invoice = await tx.invoice.findFirst({ where: { id: checkout.invoiceId, tenantId: checkout.tenantId } });
    const payment = await tx.invoicePayment.findUnique({ where: { id: checkout.id } });
    const previousNet = new Prisma.Decimal(checkout.settledCents - totalReversedCents + deltaCents).div(100);
    if (!invoice || !payment || payment.tenantId !== checkout.tenantId || payment.invoiceId !== checkout.invoiceId
        || invoice.currency.toLowerCase() !== checkout.currency.toLowerCase() || !new Prisma.Decimal(payment.amount).eq(previousNet)) {
        await flagReconciliation(tx, checkout, 'Stripe reversal requires review because the local invoice payment changed or is unavailable');
        return;
    }
    const net = new Prisma.Decimal(checkout.settledCents - totalReversedCents).div(100);
    const amountPaid = new Prisma.Decimal(invoice.amountPaid).plus(net.minus(payment.amount));
    if (amountPaid.lt(0)) {
        await flagReconciliation(tx, checkout, 'Stripe reversal exceeds the recorded invoice credit; manual reconciliation required');
        return;
    }
    const amountDue = Prisma.Decimal.max(new Prisma.Decimal(invoice.total).minus(amountPaid), 0);
    await tx.invoicePayment.update({ where: { id: payment.id }, data: {
        amount: net, notes: `Stripe Checkout ${checkout.sessionId}; net credit after verified refunds/disputes`,
    } });
    await tx.invoice.update({ where: { id_tenantId: { id: invoice.id, tenantId: checkout.tenantId } }, data: {
        amountPaid, amountDue, paidAt: amountDue.isZero() ? invoice.paidAt || new Date() : null,
        status: invoice.status === 'CANCELLED' ? 'CANCELLED' : amountDue.isZero() ? 'PAID' : amountPaid.gt(0) ? 'PARTIALLY_PAID' : 'REFUNDED',
    } });
};

export const connectedInvoiceHooks = { validateCheckout, settleVerifiedPaid, applyReversal };
