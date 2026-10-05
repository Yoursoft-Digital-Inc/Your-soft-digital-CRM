// Opt-in real PostgreSQL transactions and advisory locks, with a wholly mocked Stripe SDK.
jest.mock('../../src/config/database', () => {
  if (process.env.RUN_STRIPE_LOCAL_QA !== '1') return { prisma: {} };
  const { PrismaClient } = jest.requireActual('../../node_modules/.prisma/client');
  return { prisma: new PrismaClient({ datasources: { db: { url: 'postgresql://lucifer@localhost:5432/zodo_qa_20261005_audit?connection_limit=8' } } }) };
});
jest.mock('../../src/config', () => ({ config: { jwt: { accessSecret: 'synthetic-local-qa-only-secret' } } }));
jest.mock('../../src/modules/stripe/stripe.client', () => ({ ...jest.requireActual('../../src/modules/stripe/stripe.client'), getStripeClient: jest.fn() }));
import { randomUUID, createHash } from 'crypto';
import type Stripe from 'stripe';
import { prisma } from '../../src/config/database';
import { getStripeClient } from '../../src/modules/stripe/stripe.client';
import { checkoutResponse, createHostedCheckout, refreshCheckout } from '../../src/modules/stripe/stripe.checkout';
import { dispatchStripeEvent } from '../../src/modules/stripe/stripe.webhook';
import { registerConnectedInvoiceHooks } from '../../src/modules/stripe/stripe.integrations';
import { connectedInvoiceHooks } from '../../src/modules/stripe-connect/stripe-connect.settlement';
import { invoicesRepository } from '../../src/modules/invoices/invoices.repository';
import { paymentsRepository } from '../../src/modules/payments/payments.repository';

const local = process.env.RUN_STRIPE_LOCAL_QA === '1' ? describe : describe.skip;
const snapshots = { sessions: new Map<string, any>(), intents: new Map<string, any>(), charges: new Map<string, any>(), subscriptions: new Map<string, any>(), invoices: new Map<string, any>(), prices: new Map<string, any>() };
let tenantId: string;
let events: string[] = [];
let params: any;
const disputes: any[] = [];
const sessionsByKey = new Map<string, any>();
const clone = (value: any) => structuredClone(value);
const provider = {
  customers: { create: jest.fn(async (_: unknown, opts: any) => ({ id: `cus_${opts.idempotencyKey.split(':').pop()}`, livemode: false })) },
  checkout: { sessions: {
    create: jest.fn(async (data: any, options: any) => {
      params = data;
      if (sessionsByKey.has(options.idempotencyKey)) return clone(sessionsByKey.get(options.idempotencyKey));
      const id = `cs_${randomUUID()}`; const pi = `pi_${randomUUID()}`; const ch = `ch_${randomUUID()}`;
      const amount = data.line_items[0].price_data?.unit_amount || 14900;
      const currency = data.line_items[0].price_data?.currency || 'cad';
      const session = { id, customer: data.customer || null, metadata: data.metadata, client_reference_id: data.client_reference_id,
        livemode: false, mode: data.mode, status: 'open', payment_status: 'unpaid', amount_total: amount, currency,
        payment_intent: pi, expires_at: Math.floor(Date.now() / 1000) + 3600, url: `https://checkout.stripe.com/c/pay/${id}` };
      snapshots.sessions.set(id, session); sessionsByKey.set(options.idempotencyKey, session);
      snapshots.intents.set(pi, { id: pi, customer: data.customer || null, metadata: data.metadata, status: 'requires_payment_method', amount, amount_received: 0, currency, livemode: false, latest_charge: ch });
      snapshots.charges.set(ch, { id: ch, currency, amount, amount_captured: 0, amount_refunded: 0, payment_intent: pi, livemode: false, disputed: false, paid: false, captured: false });
      return clone(session);
    }),
    retrieve: jest.fn(async (id: string) => clone(snapshots.sessions.get(id))),
  } },
  paymentIntents: { retrieve: jest.fn(async (id: string) => clone(snapshots.intents.get(id))) },
  charges: { retrieve: jest.fn(async (id: string) => clone(snapshots.charges.get(id))) },
  disputes: { list: jest.fn(async ({ charge }: any) => ({ data: clone(disputes.filter(row => row.charge === charge)), has_more: false })) },
  subscriptions: { retrieve: jest.fn(async (id: string) => clone(snapshots.subscriptions.get(id))) },
  invoices: { retrieve: jest.fn(async (id: string) => clone(snapshots.invoices.get(id))) },
  invoicePayments: { list: jest.fn() },
  prices: { retrieve: jest.fn(async (id: string) => clone(snapshots.prices.get(id))) },
  accounts: { retrieve: jest.fn() },
};

function event(type: string, object: any, account?: string) {
  const value = { id: `evt_${randomUUID()}`, type, livemode: false, created: Math.floor(Date.now() / 1000), data: { object: clone(object) }, ...(account && { account }) } as unknown as Stripe.Event;
  events.push(value.id); return value;
}
const deliver = (value: Stripe.Event) => dispatchStripeEvent(value, createHash('sha256').update(JSON.stringify(value)).digest('hex'));
async function wallet(key = randomUUID()) { return createHostedCheckout({ tenantId, userId: randomUUID(), kind: 'WALLET', amountCents: 2500 }, key); }
function pay(sessionId: string) {
  const session = snapshots.sessions.get(sessionId); session.status = 'complete'; session.payment_status = 'paid';
  const intent = snapshots.intents.get(session.payment_intent); intent.status = 'succeeded'; intent.amount_received = intent.amount;
  const charge = snapshots.charges.get(intent.latest_charge); charge.paid = true; charge.captured = true; charge.amount_captured = intent.amount;
  return { session, intent, charge };
}
async function invoiceFixture() {
  const client = await prisma.client.create({ data: { tenantId, clientName: 'Synthetic payer', primaryEmail: 'payer@example.invalid', primaryPhone: '4165550100' } });
  const invoice = await prisma.invoice.create({ data: { tenantId, clientId: client.id, invoiceNumber: randomUUID(), dueDate: new Date(), total: 25, subtotal: 25, amountDue: 25, currency: 'CAD' } });
  await prisma.stripeConnection.create({ data: { tenantId, accountId: `acct_${tenantId}`, mode: 'test', status: 'ACTIVE', chargesEnabled: true, payoutsEnabled: true, cardPaymentsActive: true, detailsSubmitted: true } });
  const spec = { tenantId, userId: randomUUID(), kind: 'INVOICE' as const, invoiceId: invoice.id, connectedAccountId: `acct_${tenantId}`, amountCents: 2500, currency: 'cad' };
  return { invoice, spec };
}

local('Stripe local QA durable lifecycle', () => {
  beforeAll(async () => {
    const rows = await prisma.$queryRaw<Array<{ db: string; host: string }>>`SELECT current_database() AS db, inet_server_addr()::text AS host`;
    expect(rows[0].db).toBe('zodo_qa_20261005_audit'); expect(['127.0.0.1/32', '::1/128', '127.0.0.1', '::1']).toContain(rows[0].host);
    registerConnectedInvoiceHooks(connectedInvoiceHooks);
  });
  beforeEach(async () => {
    jest.clearAllMocks(); events = []; params = null; disputes.length = 0; sessionsByKey.clear();
    Object.values(snapshots).forEach(map => map.clear());
    Object.assign(process.env, { STRIPE_PAYMENTS_ENABLED: 'true', STRIPE_MODE: 'test', STRIPE_SECRET_KEY: 'sk_test_synthetic', STRIPE_WEBHOOK_SECRET: 'whsec_synthetic', STRIPE_CONNECT_WEBHOOK_SECRET: 'whsec_connect_synthetic', FRONTEND_URL: 'http://localhost:4305', STRIPE_PRICE_STARTER_MONTHLY: 'price_starter' });
    (getStripeClient as jest.Mock).mockReturnValue(provider);
    snapshots.prices.set('price_starter', { id: 'price_starter', active: true, livemode: false, currency: 'cad', unit_amount: 14900, type: 'recurring', recurring: { interval: 'month', interval_count: 1, usage_type: 'licensed' } });
    tenantId = (await prisma.tenant.create({ data: { name: 'Synthetic Stripe QA', slug: `stripe-local-${randomUUID()}`, settings: { plan: 'basic', preserved: true } } })).id;
  });
  afterEach(async () => {
    await prisma.stripeWebhookEvent.deleteMany({ where: { id: { in: events } } });
    await prisma.tenant.delete({ where: { id: tenantId } });
  });
  afterAll(async () => { await prisma.$disconnect(); });

  it('durably replays simultaneous checkout requests without creating two provider sessions', async () => {
    const key = randomUUID();
    const results = await Promise.all([wallet(key), wallet(key)]);
    expect(results[0].checkoutId).toBe(results[1].checkoutId); expect(results[0].sessionId).toBe(results[1].sessionId);
    expect(await prisma.stripeCheckout.count({ where: { tenantId } })).toBe(1); expect(sessionsByKey.size).toBe(1);
    expect(results[0].currency).toBe('CAD'); expect(params.success_url).toContain('/roof-estimator?checkout=returned');
    expect(params.cancel_url).toContain('checkout=cancelled'); expect(params).not.toHaveProperty('transfer_data');
  });
  it('rejects changed amounts under a used idempotency key', async () => {
    const key = randomUUID(); await wallet(key);
    await expect(createHostedCheckout({ tenantId, userId: randomUUID(), kind: 'WALLET', amountCents: 3000 }, key)).rejects.toMatchObject({ statusCode: 409 });
    expect(sessionsByKey.size).toBe(1);
  });
  it('resumes matching platform checkout after a browser loses its retry key', async () => {
    const first = await wallet(); const replay = await wallet();
    expect(replay.checkoutId).toBe(first.checkoutId); expect(replay.sessionId).toBe(first.sessionId); expect(sessionsByKey.size).toBe(1);
  });
  it('does not reserve or call a provider when disabled', async () => {
    process.env.STRIPE_PAYMENTS_ENABLED = 'false'; await expect(wallet()).rejects.toMatchObject({ statusCode: 503 });
    expect(provider.customers.create).not.toHaveBeenCalled(); expect(await prisma.stripeCheckout.count({ where: { tenantId } })).toBe(0);
  });
  it('does not credit an unpaid, open, or cancelled browser return', async () => {
    const checkout = await wallet(); const session = snapshots.sessions.get(checkout.sessionId!);
    await deliver(event('checkout.session.completed', session));
    expect(await prisma.wallet.findUnique({ where: { tenantId } })).toBeNull();
    expect((await prisma.stripeCheckout.findUniqueOrThrow({ where: { id: checkout.checkoutId } })).status).toBe('OPEN');
  });
  it('settles concurrent duplicate event IDs and separate completion events exactly once', async () => {
    const checkout = await wallet(); const { session } = pay(checkout.sessionId!); const first = event('checkout.session.completed', session);
    await Promise.all([deliver(first), deliver(first), deliver(event('checkout.session.async_payment_succeeded', session))]);
    expect((await prisma.wallet.findUniqueOrThrow({ where: { tenantId } })).balance).toBe(25);
    expect(await prisma.walletTransaction.count({ where: { wallet: { tenantId } } })).toBe(1);
    expect((await prisma.stripeCheckout.findUniqueOrThrow({ where: { id: checkout.checkoutId } })).settledCents).toBe(2500);
  });
  it.each(['amount', 'currency', 'intentAmount', 'destination'])('does not credit a mismatched paid %s', async field => {
    const checkout = await wallet(); const { session, intent } = pay(checkout.sessionId!);
    if (field === 'amount') session.amount_total = 2400;
    if (field === 'currency') session.currency = 'usd';
    if (field === 'intentAmount') intent.amount_received = 2400;
    if (field === 'destination') intent.transfer_data = { destination: 'acct_wrong' };
    await deliver(event('checkout.session.completed', session));
    expect(await prisma.wallet.findUnique({ where: { tenantId } })).toBeNull();
    expect((await prisma.stripeCheckout.findUniqueOrThrow({ where: { id: checkout.checkoutId } })).status).toBe('RECONCILIATION_REQUIRED');
  });
  it.each(['tenant', 'account', 'mode', 'customer'])('rejects %s binding mismatch with no persisted event or credit', async field => {
    const checkout = await wallet(); const { session } = pay(checkout.sessionId!);
    if (field === 'tenant') session.metadata.tenantId = randomUUID();
    if (field === 'customer') session.customer = 'cus_elsewhere';
    const value = event('checkout.session.completed', session, field === 'account' ? 'acct_other' : undefined);
    if (field === 'mode') value.livemode = true;
    await expect(deliver(value)).rejects.toMatchObject({ statusCode: 400 });
    expect(await prisma.stripeWebhookEvent.findUnique({ where: { id: value.id } })).toBeNull();
    expect(await prisma.wallet.findUnique({ where: { tenantId } })).toBeNull();
  });
  it('records refunds arriving before completion and never leaves reversed credit spendable', async () => {
    const checkout = await wallet(); const { session, charge } = pay(checkout.sessionId!); charge.amount_refunded = 2500;
    await deliver(event('charge.refunded', charge)); await deliver(event('checkout.session.completed', session));
    expect((await prisma.wallet.findUniqueOrThrow({ where: { tenantId } })).balance).toBe(0);
    const saved = await prisma.stripeCheckout.findUniqueOrThrow({ where: { id: checkout.checkoutId } }); expect(saved.status).toBe('REFUNDED'); expect(saved.reversedCents).toBe(2500);
  });
  it('reverses spent funds into a visible negative balance and does not double reverse duplicates', async () => {
    const checkout = await wallet(); const { session, charge } = pay(checkout.sessionId!); await deliver(event('checkout.session.completed', session));
    await prisma.wallet.update({ where: { tenantId }, data: { balance: 5 } });
    charge.amount_refunded = 2500; const refund = event('charge.refunded', charge); await Promise.all([deliver(refund), deliver(refund)]);
    expect((await prisma.wallet.findUniqueOrThrow({ where: { tenantId } })).balance).toBe(-20);
    expect((await prisma.stripeCheckout.findUniqueOrThrow({ where: { id: checkout.checkoutId } })).reconciliationReason).toContain('unspent');
  });
  it('holds disputed credit, restores a won dispute, and ignores stale event snapshots', async () => {
    const checkout = await wallet(); const { session, charge } = pay(checkout.sessionId!); await deliver(event('checkout.session.completed', session));
    charge.disputed = true;
    const dispute = { id: `dp_${randomUUID()}`, charge: charge.id, amount: 2500, status: 'needs_response', currency: 'cad', livemode: false };
    disputes.push(dispute); const opened = event('charge.dispute.created', dispute); await deliver(opened);
    expect((await prisma.wallet.findUniqueOrThrow({ where: { tenantId } })).balance).toBe(0);
    dispute.status = 'won'; await deliver(event('charge.dispute.closed', dispute));
    await deliver(event('charge.dispute.created', { ...dispute, status: 'needs_response' }));
    expect((await prisma.wallet.findUniqueOrThrow({ where: { tenantId } })).balance).toBe(25);
  });
  it('reverses only a partial dispute plus refund, and restores only the won dispute amount', async () => {
    const checkout = await wallet(); const { session, charge } = pay(checkout.sessionId!); await deliver(event('checkout.session.completed', session));
    charge.amount_refunded = 1000; charge.disputed = true;
    const dispute = { id: `dp_${randomUUID()}`, charge: charge.id, amount: 500, status: 'needs_response', currency: 'cad', livemode: false }; disputes.push(dispute);
    await deliver(event('charge.dispute.created', dispute));
    expect((await prisma.wallet.findUniqueOrThrow({ where: { tenantId } })).balance).toBe(10);
    dispute.status = 'won'; await deliver(event('charge.dispute.closed', dispute));
    expect((await prisma.wallet.findUniqueOrThrow({ where: { tenantId } })).balance).toBe(15);
    await deliver(event('charge.refunded', { ...charge, amount_refunded: 0 }));
    expect((await prisma.wallet.findUniqueOrThrow({ where: { tenantId } })).balance).toBe(15);
  });
  it.each([0, -1, 3000, 1.5])('flags invalid dispute amount %s instead of changing money', async amount => {
    const checkout = await wallet(); const { session, charge } = pay(checkout.sessionId!); await deliver(event('checkout.session.completed', session)); charge.disputed = true;
    const dispute = { id: `dp_${randomUUID()}`, charge: charge.id, amount, status: 'needs_response', currency: 'cad', livemode: false }; disputes.push(dispute);
    await deliver(event('charge.dispute.created', dispute));
    expect((await prisma.wallet.findUniqueOrThrow({ where: { tenantId } })).balance).toBe(25);
    expect((await prisma.stripeCheckout.findUniqueOrThrow({ where: { id: checkout.checkoutId } })).status).toBe('RECONCILIATION_REQUIRED');
  });
  it('does not debit wallet credit for an inquiry that has not withdrawn money', async () => {
    const checkout = await wallet(); const { session, charge } = pay(checkout.sessionId!); await deliver(event('checkout.session.completed', session)); charge.disputed = true;
    const dispute = { id: `dp_${randomUUID()}`, charge: charge.id, amount: 500, status: 'warning_needs_response', currency: 'cad', livemode: false }; disputes.push(dispute);
    await deliver(event('charge.dispute.created', dispute));
    expect((await prisma.wallet.findUniqueOrThrow({ where: { tenantId } })).balance).toBe(25);
  });
  it('refreshes verified unpaid expiry and never returns a stale provider URL', async () => {
    const checkout = await wallet(); const row = await prisma.stripeCheckout.findUniqueOrThrow({ where: { id: checkout.checkoutId } });
    expect(checkoutResponse({ ...row, expiresAt: new Date(0) }).url).toBeNull();
    snapshots.sessions.get(checkout.sessionId!).status = 'expired';
    const current = await refreshCheckout(row); expect(current.status).toBe('EXPIRED'); expect(checkoutResponse(current).url).toBeNull();
    await expect(wallet()).resolves.toMatchObject({ status: 'OPEN' });
  });
  it('refreshing completed checkout suppresses its URL without independently crediting funds', async () => {
    const checkout = await wallet(); pay(checkout.sessionId!);
    const current = await refreshCheckout(await prisma.stripeCheckout.findUniqueOrThrow({ where: { id: checkout.checkoutId } }));
    expect(current.url).toBeNull(); expect(current.settledCents).toBe(0); expect(await prisma.wallet.findUnique({ where: { tenantId } })).toBeNull();
  });
  it('creates invoice charges only in connected scope with public allowlisted returns and reuses payable links', async () => {
    const { spec } = await invoiceFixture(); const first = await createHostedCheckout(spec, randomUUID());
    const second = await createHostedCheckout(spec, randomUUID());
    expect(second.checkoutId).toBe(first.checkoutId); expect(provider.customers.create).not.toHaveBeenCalled();
    expect(provider.checkout.sessions.create.mock.calls[0][1].stripeAccount).toBe(spec.connectedAccountId);
    expect(params.success_url).toBe(`http://localhost:4305/payment-result?checkout=returned&checkoutId=${first.checkoutId}`);
    expect(params.cancel_url).toContain('/payment-result?checkout=cancelled');
    expect(params.payment_intent_data).not.toHaveProperty('application_fee_amount'); expect(params.payment_intent_data).not.toHaveProperty('transfer_data');
  });
  it('blocks all manual money mutations during unresolved invoice checkout, even past local expiry', async () => {
    const { invoice, spec } = await invoiceFixture(); const checkout = await createHostedCheckout(spec, randomUUID());
    await prisma.stripeCheckout.update({ where: { id: checkout.checkoutId }, data: { expiresAt: new Date(0) } });
    await expect(invoicesRepository.update(invoice.id, tenantId, { currency: 'USD' })).rejects.toMatchObject({ statusCode: 409 });
    await expect(invoicesRepository.update(invoice.id, tenantId, { status: 'CANCELLED' })).rejects.toMatchObject({ statusCode: 409 });
    await expect(invoicesRepository.markAsPaid(invoice.id, tenantId)).rejects.toMatchObject({ statusCode: 409 });
    await expect(invoicesRepository.recordPayment(invoice.id, tenantId, { amount: 5, paymentMethod: 'CASH' })).rejects.toMatchObject({ statusCode: 409 });
    await expect(invoicesRepository.delete(invoice.id, tenantId)).rejects.toMatchObject({ statusCode: 409 });
  });
  it('settles and reverses real invoice ledger atomically and makes provider payment rows manually immutable', async () => {
    const { invoice, spec } = await invoiceFixture(); const checkout = await createHostedCheckout(spec, randomUUID()); const { session, charge } = pay(checkout.sessionId!);
    await deliver(event('checkout.session.completed', session, spec.connectedAccountId));
    expect(Number((await prisma.invoice.findUniqueOrThrow({ where: { id: invoice.id } })).amountPaid)).toBe(25);
    await expect(invoicesRepository.update(invoice.id, tenantId, { currency: 'USD' })).rejects.toMatchObject({ statusCode: 400 });
    await expect(paymentsRepository.update(checkout.checkoutId, tenantId, { amount: 1 })).rejects.toMatchObject({ statusCode: 409 });
    await expect(paymentsRepository.delete(checkout.checkoutId, tenantId)).rejects.toMatchObject({ statusCode: 409 });
    charge.amount_refunded = 1000; await deliver(event('charge.refunded', charge, spec.connectedAccountId));
    expect(Number((await prisma.invoice.findUniqueOrThrow({ where: { id: invoice.id } })).amountPaid)).toBe(15);
    expect(Number((await prisma.invoicePayment.findUniqueOrThrow({ where: { id: checkout.checkoutId } })).amount)).toBe(15);
  });
  it('holds invoice mutations and replacement checkout while captured funds require reconciliation', async () => {
    const { invoice, spec } = await invoiceFixture(); const checkout = await createHostedCheckout(spec, randomUUID());
    const { session } = pay(checkout.sessionId!); session.amount_total = 2400;
    await deliver(event('checkout.session.completed', session, spec.connectedAccountId));
    await expect(invoicesRepository.update(invoice.id, tenantId, { status: 'CANCELLED' })).rejects.toMatchObject({ statusCode: 409 });
    const replay = await createHostedCheckout(spec, randomUUID()); expect(replay.status).toBe('RECONCILIATION_REQUIRED'); expect(replay.url).toBeNull();
    expect(sessionsByKey.size).toBe(1);
  });
  it('rolls back failed provider retrievals and retries the same durable event successfully', async () => {
    const checkout = await wallet(); const { session } = pay(checkout.sessionId!); const value = event('checkout.session.completed', session);
    provider.paymentIntents.retrieve.mockRejectedValueOnce(new Error('synthetic timeout'));
    await expect(deliver(value)).rejects.toThrow('synthetic timeout'); expect(await prisma.stripeWebhookEvent.findUnique({ where: { id: value.id } })).toBeNull();
    await deliver(value); expect((await prisma.wallet.findUniqueOrThrow({ where: { tenantId } })).balance).toBe(25);
  });
  it('rejects replayed event IDs with changed payload hashes', async () => {
    const checkout = await wallet(); const value = event('checkout.session.completed', snapshots.sessions.get(checkout.sessionId!)); await deliver(value);
    await expect(dispatchStripeEvent(value, 'changed')).rejects.toMatchObject({ statusCode: 400 });
  });

  async function subscriptionFixture() {
    const checkout = await createHostedCheckout({ tenantId, userId: randomUUID(), kind: 'SUBSCRIPTION', planType: 'STARTER', billingCycle: 'MONTHLY' }, randomUUID());
    const session = snapshots.sessions.get(checkout.sessionId!); const subId = `sub_${randomUUID()}`; const invoiceId = `in_${randomUUID()}`;
    const period = Math.floor(Date.now() / 1000) + 30 * 86400;
    session.subscription = subId;
    const sub = { id: subId, customer: session.customer, metadata: session.metadata, status: 'active', livemode: false, cancel_at_period_end: false };
    snapshots.subscriptions.set(subId, sub);
    const invoice = { id: invoiceId, parent: { subscription_details: { subscription: subId } }, customer: session.customer, livemode: false,
      status: 'paid', currency: 'cad', amount_paid: 14900, amount_due: 14900, total: 14900, amount_paid_off_stripe: 0, collection_method: 'charge_automatically',
      lines: { has_more: false, data: [{ amount: 14900, quantity: 1, subscription: subId, period: { end: period }, pricing: { price_details: { price: 'price_starter' } }, parent: { subscription_item_details: { proration: false } } }] } };
    snapshots.invoices.set(invoiceId, invoice);
    const { intent } = pay(checkout.sessionId!);
    provider.invoicePayments.list.mockImplementation(async ({ invoice: id }: any) => ({ has_more: false, data: [{ invoice: id, status: 'paid', amount_paid: 14900, payment: { payment_intent: intent.id } }] }));
    return { checkout, session, sub, invoice, period, intent };
  }
  it('activates only after verified full subscription invoice, handles duplicates, renewals, failure and cancellation', async () => {
    const { session, sub, invoice, period } = await subscriptionFixture();
    await deliver(event('checkout.session.completed', session)); expect(await prisma.subscription.findUnique({ where: { tenantId } })).toBeNull();
    const paid = event('invoice.paid', invoice); await Promise.all([deliver(paid), deliver(paid), deliver(event('invoice.paid', invoice))]);
    let billing = await prisma.subscription.findUniqueOrThrow({ where: { tenantId } }); expect(billing.status).toBe('ACTIVE'); expect(Number(billing.totalPaid)).toBe(149);
    const renewal = { ...clone(invoice), id: `in_${randomUUID()}` }; renewal.lines.data[0].period.end = period + 30 * 86400; snapshots.invoices.set(renewal.id, renewal);
    await deliver(event('invoice.paid', renewal)); billing = await prisma.subscription.findUniqueOrThrow({ where: { tenantId } }); expect(Number(billing.totalPaid)).toBe(298);
    sub.status = 'past_due'; await deliver(event('invoice.payment_failed', renewal)); expect((await prisma.subscription.findUniqueOrThrow({ where: { tenantId } })).status).toBe('PAST_DUE');
    sub.status = 'canceled'; await deliver(event('customer.subscription.deleted', sub));
    await deliver(event('invoice.paid', invoice));
    expect((await prisma.subscription.findUniqueOrThrow({ where: { tenantId } })).status).toBe('CANCELLED');
    const tenant = await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } }); expect(tenant.subscriptionTier).toBe('free'); expect(tenant.settings).toMatchObject({ preserved: true });
  });
  it.each(['amount', 'currency', 'offStripe', 'unverifiedPayment'])('does not activate subscription from %s invoice', async field => {
    const { invoice, intent } = await subscriptionFixture();
    if (field === 'amount') invoice.amount_paid = 100;
    if (field === 'currency') invoice.currency = 'usd';
    if (field === 'offStripe') invoice.amount_paid_off_stripe = 14900;
    if (field === 'unverifiedPayment') intent.status = 'processing';
    await deliver(event('invoice.paid', invoice));
    expect(await prisma.subscription.findUnique({ where: { tenantId } })).toBeNull();
    expect(await prisma.stripeInvoiceSettlement.count({ where: { tenantId } })).toBe(0);
    expect((await prisma.stripeSubscription.findUniqueOrThrow({ where: { tenantId } })).reconciliationReason).toBeTruthy();
  });
  it('synchronizes connected deauthorization without moving money', async () => {
    const { spec } = await invoiceFixture(); await deliver(event('account.application.deauthorized', { id: 'ca_synthetic' }, spec.connectedAccountId));
    const connection = await prisma.stripeConnection.findUniqueOrThrow({ where: { tenantId } }); expect(connection.status).toBe('DISCONNECTED'); expect(connection.chargesEnabled).toBe(false);
  });
});
