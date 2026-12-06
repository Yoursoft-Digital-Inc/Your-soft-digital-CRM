import type Stripe from 'stripe';
import type { Prisma, StripeCheckout } from '@prisma/client';
import type { BillingCycle, BillingPlanKey } from '../settings/settings.constants';

export type StripeMode = 'test' | 'live';
export type CheckoutKind = 'SUBSCRIPTION' | 'WALLET' | 'INVOICE';
export type TrustedCheckoutSpec = {
  tenantId: string;
  userId: string;
} & (
  | { kind: 'SUBSCRIPTION'; planType: BillingPlanKey; billingCycle: BillingCycle }
  | { kind: 'WALLET'; amountCents: number }
  | { kind: 'INVOICE'; invoiceId: string; connectedAccountId: string; amountCents: number; currency: string; customerEmail?: string }
);

export interface CheckoutResponse {
  checkoutId: string;
  url: string | null;
  status: string;
  sessionId: string | null;
  expiresAt: string | null;
  amount: number;
  currency: string;
}

export interface ConnectedInvoiceHooks {
  validateCheckout(tx: Prisma.TransactionClient, spec: Extract<TrustedCheckoutSpec, { kind: 'INVOICE' }>): Promise<void>;
  settleVerifiedPaid(tx: Prisma.TransactionClient, input: {
    checkout: StripeCheckout;
    session: Stripe.Checkout.Session;
    paymentIntent: Stripe.PaymentIntent;
    event: Stripe.Event;
  }): Promise<void>;
  applyReversal(tx: Prisma.TransactionClient, input: {
    checkout: StripeCheckout;
    charge: Stripe.Charge;
    dispute: Stripe.Dispute | null;
    event: Stripe.Event;
    totalReversedCents: number;
    deltaCents: number;
  }): Promise<void>;
}
