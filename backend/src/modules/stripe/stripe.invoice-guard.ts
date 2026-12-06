import type { Prisma } from '@prisma/client';
import { ConflictError } from '../../common/errors/HttpErrors';

// Caller holds the invoice row lock. Local expiry is not proof that payment failed.
export async function assertInvoiceCheckoutResolved(tx: Prisma.TransactionClient, invoiceId: string, tenantId: string) {
  const pending = await tx.stripeCheckout.findFirst({ where: { invoiceId, tenantId, kind: 'INVOICE', status: { in: ['PENDING', 'OPEN', 'RECONCILIATION_REQUIRED', 'DISPUTED'] } }, select: { id: true } });
  if (pending) throw new ConflictError('A Stripe payment link is unresolved. Wait for verified payment or expiry before changing this invoice.');
}

export async function assertManualPayment(tx: Prisma.TransactionClient, paymentId: string, tenantId: string) {
  if (await tx.stripeCheckout.findFirst({ where: { id: paymentId, tenantId, kind: 'INVOICE' }, select: { id: true } })) {
    throw new ConflictError('Stripe payments can only change through verified provider refunds or disputes.');
  }
}
