jest.mock('../../src/config', () => ({ config: { jwt: { accessSecret: 'synthetic-signing-secret-at-least-32-characters' } } }));
jest.mock('../../src/config/database', () => ({ prisma: {
  $transaction: jest.fn(), $queryRaw: jest.fn(),
  stripeConnection: { findUnique: jest.fn(), upsert: jest.fn(), updateMany: jest.fn() },
  stripeOAuthState: { create: jest.fn(), updateMany: jest.fn(), findFirst: jest.fn() },
  stripeCheckout: { update: jest.fn(), findFirst: jest.fn() },
  invoice: { findFirst: jest.fn(), update: jest.fn() },
  invoicePayment: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
} }));
jest.mock('../../src/modules/stripe/stripe.client', () => ({ getStripeConfig: jest.fn(), getStripeClient: jest.fn() }));
jest.mock('../../src/modules/stripe/stripe.checkout', () => ({ createHostedCheckout: jest.fn() }));
jest.mock('../../src/common/utils/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } }));
jest.mock('../../src/common/middleware/auth.middleware', () => ({ loadEmployee: jest.fn() }));
jest.mock('../../src/common/middleware/data-access.middleware', () => ({ loadDataAccess: jest.fn() }));

import { Prisma } from '@prisma/client';
import { prisma } from '../../src/config/database';
import { ServiceUnavailableError } from '../../src/common/errors/HttpErrors';
import { getStripeClient, getStripeConfig } from '../../src/modules/stripe/stripe.client';
import { createHostedCheckout } from '../../src/modules/stripe/stripe.checkout';
import { stripeConnectService } from '../../src/modules/stripe-connect/stripe-connect.service';
import { connectedInvoiceHooks } from '../../src/modules/stripe-connect/stripe-connect.settlement';
import router, { stripeConnectCompleteSchema, stripeInvoiceCheckoutSchema } from '../../src/modules/stripe-connect/stripe-connect.routes';

const db = prisma as any;
const context = { tenantId: 'tenant-a', userId: 'user-a' };
const invoiceId = 'bca1c00e-6254-4df0-a4e8-fae9ceccbb53';
const stripe = { oauth: { token: jest.fn(), deauthorize: jest.fn() }, accounts: { retrieve: jest.fn() } };
const configuration = { mode: 'test', frontendOrigin: 'https://crm.example', connectClientId: 'ca_synthetic', connectWebhookSecret: 'whsec_synthetic' };
const account = { id: 'acct_synthetic', type: 'standard', charges_enabled: true, payouts_enabled: true, details_submitted: true, capabilities: { card_payments: 'active' } };
let states: any[];
let connection: any;
let invoice: any;
let payment: any;
const matches = (row: any, where: any) => Object.entries(where).every(([key, value]: [string, any]) => {
  if (value && typeof value === 'object' && value.gt) return row[key] > value.gt;
  return row[key] === value;
});

beforeEach(() => {
  jest.clearAllMocks();
  states = [];
  connection = null;
  payment = null;
  invoice = { id: invoiceId, tenantId: 'tenant-a', clientId: 'client-a', projectId: null, status: 'SENT', currency: 'CAD',
    total: new Prisma.Decimal(25), amountPaid: new Prisma.Decimal(0), amountDue: new Prisma.Decimal(25), client: { primaryEmail: 'synthetic@example.test' } };
  (getStripeConfig as jest.Mock).mockReturnValue(configuration);
  (getStripeClient as jest.Mock).mockReturnValue(stripe);
  stripe.oauth.token.mockResolvedValue({ stripe_user_id: account.id, scope: 'read_write', livemode: false, access_token: 'not-to-be-stored' });
  stripe.accounts.retrieve.mockResolvedValue(account);
  stripe.oauth.deauthorize.mockResolvedValue({ stripe_user_id: account.id });
  db.$transaction.mockImplementation((fn: any) => fn(db));
  db.stripeCheckout.findFirst.mockResolvedValue(null);
  db.stripeConnection.findUnique.mockImplementation(async () => connection);
  db.stripeConnection.upsert.mockImplementation(async ({ create, update }: any) => (connection = connection ? { ...connection, ...update } : create));
  db.stripeConnection.updateMany.mockImplementation(async ({ where, data }: any) => {
    if (!connection || !matches(connection, where)) return { count: 0 };
    Object.assign(connection, data); return { count: 1 };
  });
  db.stripeOAuthState.create.mockImplementation(async ({ data }: any) => { states.push({ consumedAt: null, ...data }); return data; });
  db.stripeOAuthState.updateMany.mockImplementation(async ({ where, data }: any) => {
    const matching = states.filter(row => matches(row, where));
    matching.forEach(row => Object.assign(row, data)); return { count: matching.length };
  });
  db.stripeOAuthState.findFirst.mockImplementation(async ({ where }: any) => states.find(row => matches(row, where)) || null);
  db.invoice.findFirst.mockImplementation(async () => invoice);
  db.invoice.update.mockImplementation(async ({ data }: any) => Object.assign(invoice, data));
  db.invoicePayment.findUnique.mockImplementation(async () => payment);
  db.invoicePayment.create.mockImplementation(async ({ data }: any) => (payment = data));
  db.invoicePayment.update.mockImplementation(async ({ data }: any) => Object.assign(payment, data));
  (createHostedCheckout as jest.Mock).mockResolvedValue({ checkoutId: 'checkout-a', url: 'https://checkout.stripe.com/c/pay/test',
    status: 'OPEN', sessionId: 'cs_test_synthetic', expiresAt: new Date(Date.now() + 3600000).toISOString(), amount: 25, currency: 'cad' });
});

async function authorize() {
  const result = await stripeConnectService.authorize(context);
  return new URL(result.url).searchParams.get('state')!;
}
function connect() {
  connection = { tenantId: 'tenant-a', accountId: account.id, mode: 'test', status: 'ACTIVE',
    chargesEnabled: true, payoutsEnabled: true, cardPaymentsActive: true, detailsSubmitted: true };
}

describe('Stripe Connect OAuth and status', () => {
  test('status is read-only, secret-free and honest when disabled', async () => {
    (getStripeConfig as jest.Mock).mockImplementation(() => { throw new ServiceUnavailableError(); });
    await expect(stripeConnectService.getStatus('tenant-a')).resolves.toMatchObject({ available: false, connected: false });
    expect(getStripeClient).not.toHaveBeenCalled();
  });

  test('status refreshes merchant capabilities and reports all readiness requirements', async () => {
    connect();
    stripe.accounts.retrieve.mockResolvedValueOnce({ ...account, capabilities: { card_payments: 'pending' } });
    await expect(stripeConnectService.getStatus('tenant-a')).resolves.toMatchObject({ connected: true, readyForPayments: false, reason: expect.stringContaining('requirements') });
    expect(connection.cardPaymentsActive).toBe(false);
    await expect(stripeConnectService.getStatus('tenant-a')).resolves.toMatchObject({ readyForPayments: true });
  });

  test('failed status refresh never returns stale green readiness or provider secrets', async () => {
    connect(); stripe.accounts.retrieve.mockRejectedValueOnce(new Error('secret-provider-body'));
    const status = await stripeConnectService.getStatus('tenant-a');
    expect(status).toMatchObject({ available: false, connected: true, chargesEnabled: false, readyForPayments: false });
    expect(JSON.stringify(status)).not.toContain('secret-provider-body');
  });

  test.each(['authorize', 'createInvoiceCheckout'] as const)('%s fails503 without configuration, before any provider request', async action => {
    (getStripeConfig as jest.Mock).mockImplementation(() => { throw new ServiceUnavailableError(); });
    await expect(action === 'authorize' ? stripeConnectService.authorize(context) : stripeConnectService.createInvoiceCheckout(context, invoiceId, 'retry-key-123')).rejects.toMatchObject({ statusCode: 503 });
    expect(getStripeClient).not.toHaveBeenCalled();
    expect(createHostedCheckout).not.toHaveBeenCalled();
  });

  test('authorization stores only a hash of signed opaque state and fixes the return destination', async () => {
    const url = new URL((await stripeConnectService.authorize(context)).url);
    expect(url.origin + url.pathname).toBe('https://connect.stripe.com/oauth/authorize');
    expect(url.searchParams.get('redirect_uri')).toBe('https://crm.example/workspace/integrations/stripe');
    expect(url.searchParams.get('scope')).toBe('read_write');
    const state = url.searchParams.get('state')!;
    expect(state).toMatch(/^[A-Za-z0-9_-]{43}\.[A-Za-z0-9_-]{43}$/);
    expect(states[0]).toMatchObject({ tenantId: 'tenant-a', userId: 'user-a', mode: 'test', consumedAt: null });
    expect(states[0].tokenHash).not.toBe(state);
    expect(states[0].expiresAt.getTime() - Date.now()).toBeGreaterThan(590_000);
    expect(getStripeClient).not.toHaveBeenCalled();
  });

  test.each([{ tenantId: 'tenant-b', userId: 'user-a' }, { tenantId: 'tenant-a', userId: 'user-b' }])('state cannot be used in another user/workspace: %s', async wrongContext => {
    const state = await authorize();
    await expect(stripeConnectService.complete(wrongContext, { state, code: 'synthetic' })).rejects.toMatchObject({ statusCode: 400 });
    expect(stripe.oauth.token).not.toHaveBeenCalled();
  });

  test.each(['tampered', 'expired', 'superseded'])('rejects %s state before OAuth', async kind => {
    let state = await authorize();
    if (kind === 'tampered') state = `${state.slice(0, -1)}${state.endsWith('A') ? 'B' : 'A'}`;
    if (kind === 'expired') states[0].expiresAt = new Date(0);
    if (kind === 'superseded') await authorize();
    await expect(stripeConnectService.complete(context, { state, code: 'synthetic' })).rejects.toMatchObject({ statusCode: 400 });
    expect(stripe.oauth.token).not.toHaveBeenCalled();
  });

  test('single-use state allows one concurrent exchange, stores account ID but not access tokens', async () => {
    const state = await authorize();
    const results = await Promise.allSettled([1, 2].map(() => stripeConnectService.complete(context, { state, code: 'synthetic' })));
    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1);
    expect(stripe.oauth.token).toHaveBeenCalledTimes(1);
    expect(connection).toMatchObject({ accountId: 'acct_synthetic', status: 'ACTIVE', tenantId: 'tenant-a' });
    expect(JSON.stringify(connection)).not.toContain('not-to-be-stored');
  });

  test.each([{ livemode: true }, { scope: 'read_only' }, { stripe_user_id: 'invalid' }])('rejects OAuth binding mismatch %s', async changes => {
    const state = await authorize();
    stripe.oauth.token.mockResolvedValue({ stripe_user_id: account.id, scope: 'read_write', livemode: false, ...changes });
    await expect(stripeConnectService.complete(context, { state, code: 'synthetic' })).rejects.toMatchObject({ statusCode: 409 });
    expect(db.stripeConnection.upsert).not.toHaveBeenCalled();
  });

  test('OAuth failure consumes state without returning provider secrets', async () => {
    const state = await authorize();
    stripe.oauth.token.mockRejectedValueOnce(new Error('secret-provider-body'));
    await expect(stripeConnectService.complete(context, { state, code: 'synthetic' })).rejects.toMatchObject({ statusCode: 503 });
    await expect(stripeConnectService.complete(context, { state, code: 'synthetic' })).rejects.toMatchObject({ statusCode: 400 });
    expect(stripe.oauth.token).toHaveBeenCalledTimes(1);
  });

  test('disconnect revokes the account and invalidates pending states', async () => {
    await authorize(); connect();
    await expect(stripeConnectService.disconnect(context)).resolves.toMatchObject({ connected: false });
    expect(stripe.oauth.deauthorize).toHaveBeenCalledWith({ client_id: 'ca_synthetic', stripe_user_id: 'acct_synthetic' });
    expect(states[0].expiresAt.getTime()).toBeLessThanOrEqual(Date.now());
  });

  test('disconnect revokes an account connected just before the transaction acquired its lock', async () => {
    db.$transaction.mockImplementationOnce(async (fn: any) => { connect(); return fn(db); });
    await expect(stripeConnectService.disconnect(context)).resolves.toMatchObject({ connected: false });
    expect(stripe.oauth.deauthorize).toHaveBeenCalledWith({ client_id: 'ca_synthetic', stripe_user_id: 'acct_synthetic' });
  });

  test.each(['PENDING', 'OPEN', 'RECONCILIATION_REQUIRED', 'DISPUTED'])('disconnect is blocked for unresolved invoice checkout status %s', async status => {
    connect();
    db.stripeCheckout.findFirst.mockImplementationOnce(async ({ where }: any) => where.status.in.includes(status) ? { id: 'checkout-a', status } : null);
    await expect(stripeConnectService.disconnect(context)).rejects.toMatchObject({ statusCode: 409 });
    expect(db.stripeCheckout.findFirst).toHaveBeenCalledWith({ where: {
      tenantId: 'tenant-a', kind: 'INVOICE', status: { in: ['PENDING', 'OPEN', 'RECONCILIATION_REQUIRED', 'DISPUTED'] },
    } });
    expect(connection.status).toBe('ACTIVE');
    expect(db.stripeConnection.updateMany).not.toHaveBeenCalled();
    expect(db.stripeOAuthState.updateMany).not.toHaveBeenCalled();
    expect(stripe.oauth.deauthorize).not.toHaveBeenCalled();
  });

  test('uncertain disconnect blocks new payments/reconnects and does not claim remote success', async () => {
    connect(); stripe.oauth.deauthorize.mockRejectedValueOnce(new Error('timeout'));
    await expect(stripeConnectService.disconnect(context)).rejects.toMatchObject({ statusCode: 503 });
    expect(connection.status).toBe('DISCONNECTING');
    await expect(stripeConnectService.getStatus('tenant-a')).resolves.toMatchObject({ connected: true, readyForPayments: false, reason: expect.stringContaining('Retry disconnect') });
    await expect(stripeConnectService.authorize(context)).rejects.toMatchObject({ statusCode: 409 });
    await expect(stripeConnectService.createInvoiceCheckout(context, invoiceId, 'retry-123')).rejects.toMatchObject({ statusCode: 409 });
  });
});

describe('Direct-charge invoice preparation', () => {
  test('uses scoped server invoice values and only the shared direct-charge helper', async () => {
    connect();
    await stripeConnectService.createInvoiceCheckout({ ...context, dataAccess: { hasFullAccess: true } as any }, invoiceId, 'retry-key-123');
    expect(db.invoice.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ id: invoiceId, tenantId: 'tenant-a' }) }));
    expect(stripe.accounts.retrieve).toHaveBeenCalledWith('acct_synthetic');
    expect(createHostedCheckout).toHaveBeenCalledWith({ kind: 'INVOICE', tenantId: 'tenant-a', userId: 'user-a', invoiceId,
      connectedAccountId: 'acct_synthetic', amountCents: 2500, currency: 'cad', customerEmail: 'synthetic@example.test' }, 'retry-key-123');
  });

  test('inaccessible invoice returns404 before any provider call', async () => {
    invoice = null;
    await expect(stripeConnectService.createInvoiceCheckout(context, invoiceId, 'retry-key-123')).rejects.toMatchObject({ statusCode: 404 });
    expect(getStripeClient).not.toHaveBeenCalled();
  });

  test('restricted finance scope reaches the server invoice query', async () => {
    invoice = null;
    await expect(stripeConnectService.createInvoiceCheckout({ ...context, dataAccess: {
      hasFullAccess: false, allowedClientIds: [], allowedProjectIds: [], employeeId: 'employee-a',
    } }, invoiceId, 'retry-key-123')).rejects.toMatchObject({ statusCode: 404 });
    const where = db.invoice.findFirst.mock.calls[0][0].where;
    expect(JSON.stringify(where)).toContain('employee-a');
    expect(JSON.stringify(where)).toContain('tenant-a');
    expect(getStripeClient).not.toHaveBeenCalled();
  });

  test.each(['PAID', 'CANCELLED', 'REFUNDED'])('rejects %s invoices', async status => {
    connect(); invoice.status = status;
    await expect(stripeConnectService.createInvoiceCheckout(context, invoiceId, 'retry-key-123')).rejects.toMatchObject({ statusCode: 409 });
    expect(createHostedCheckout).not.toHaveBeenCalled();
  });

  test.each([{ currency: 'JPY' }, { amountDue: new Prisma.Decimal(99) }, { total: new Prisma.Decimal(0), amountDue: new Prisma.Decimal(0) }])('rejects unsafe amounts/currencies %s', async changes => {
    connect(); Object.assign(invoice, changes);
    await expect(stripeConnectService.createInvoiceCheckout(context, invoiceId, 'retry-key-123')).rejects.toMatchObject({ statusCode: 409 });
    expect(stripe.accounts.retrieve).not.toHaveBeenCalled();
  });

  test.each([{ charges_enabled: false }, { payouts_enabled: false }, { details_submitted: false }, { capabilities: { card_payments: 'pending' } }, { type: 'express' }])('fresh capabilities fail closed: %s', async changes => {
    connect(); stripe.accounts.retrieve.mockResolvedValueOnce({ ...account, ...changes });
    await expect(stripeConnectService.createInvoiceCheckout(context, invoiceId, 'retry-key-123')).rejects.toMatchObject({ statusCode: 409 });
    expect(createHostedCheckout).not.toHaveBeenCalled();
  });
});

describe('Transactional invoice settlement hooks', () => {
  const checkout = { id: 'checkout-a', tenantId: 'tenant-a', invoiceId, connectedAccountId: 'acct_synthetic', currency: 'cad', amountCents: 2500, settledCents: 2500, sessionId: 'cs_test_synthetic' } as any;
  const verified = { checkout, session: { payment_status: 'paid' }, paymentIntent: { id: 'pi_synthetic', status: 'succeeded', amount_received: 2500, currency: 'cad' }, event: {} } as any;

  test('paid replay credits only once under invoice lock', async () => {
    await connectedInvoiceHooks.settleVerifiedPaid(db, verified);
    await connectedInvoiceHooks.settleVerifiedPaid(db, verified);
    expect(db.$queryRaw).toHaveBeenCalled();
    expect(db.invoicePayment.create).toHaveBeenCalledTimes(1);
    expect(invoice.amountPaid.toNumber()).toBe(25);
    expect(invoice.status).toBe('PAID');
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  test('unpaid or mismatched settlement is rejected without ledger writes', async () => {
    await expect(connectedInvoiceHooks.settleVerifiedPaid(db, { ...verified, session: { payment_status: 'unpaid' } } as any)).rejects.toMatchObject({ statusCode: 409 });
    expect(db.invoicePayment.create).not.toHaveBeenCalled();
  });

  test('overpayment records received money and explicit reconciliation rather than endless retries', async () => {
    invoice.amountPaid = new Prisma.Decimal(10);
    invoice.amountDue = new Prisma.Decimal(15);
    await connectedInvoiceHooks.settleVerifiedPaid(db, verified);
    expect(invoice.amountPaid.toNumber()).toBe(35);
    expect(invoice.amountDue.toNumber()).toBe(0);
    expect(db.stripeCheckout.update).toHaveBeenCalledWith(expect.objectContaining({ data: { reconciliationReason: expect.stringContaining('beyond') } }));
  });

  test('changed currency keeps funds in shared ledger for reconciliation, not a wrong invoice credit', async () => {
    invoice.currency = 'USD';
    await connectedInvoiceHooks.settleVerifiedPaid(db, verified);
    expect(db.invoicePayment.create).not.toHaveBeenCalled();
    expect(db.stripeCheckout.update).toHaveBeenCalled();
  });

  test('verified refund reduces payment credit atomically and dispute resolution can restore it', async () => {
    await connectedInvoiceHooks.settleVerifiedPaid(db, verified);
    await connectedInvoiceHooks.applyReversal(db, { checkout, totalReversedCents: 1000, deltaCents: 1000 } as any);
    expect(invoice.amountPaid.toNumber()).toBe(15);
    expect(invoice.amountDue.toNumber()).toBe(10);
    expect(payment.amount.toNumber()).toBe(15);
    await connectedInvoiceHooks.applyReversal(db, { checkout, totalReversedCents: 0, deltaCents: -1000 } as any);
    expect(invoice.amountPaid.toNumber()).toBe(25);
    expect(invoice.status).toBe('PAID');
  });

  test('manually changed ledger is flagged, never double-debited on reversal', async () => {
    await connectedInvoiceHooks.settleVerifiedPaid(db, verified);
    payment.amount = new Prisma.Decimal(24);
    await connectedInvoiceHooks.applyReversal(db, { checkout, totalReversedCents: 1000, deltaCents: 1000 } as any);
    expect(db.invoicePayment.update).not.toHaveBeenCalled();
    expect(db.stripeCheckout.update).toHaveBeenCalled();
  });

  test('reservation rechecks locked invoice amount and currency', async () => {
    await expect(connectedInvoiceHooks.validateCheckout(db, { kind: 'INVOICE', ...context, userId: 'user-a', invoiceId, connectedAccountId: 'acct_synthetic', amountCents: 2400, currency: 'cad' })).rejects.toMatchObject({ statusCode: 409 });
    expect(db.$queryRaw).toHaveBeenCalled();
  });
});

describe('Connect HTTP contracts', () => {
  test.each(['/connect/status', '/connect/authorize', '/connect/complete', '/connect/disconnect', '/invoices/:invoiceId/checkout'])('permission gates %s before service/provider calls', async path => {
    const route = router.stack.find(layer => layer.route?.path === path)!.route!;
    const req: any = { body: {}, params: { invoiceId }, user: { userId: 'user-a' }, permissions: [] };
    let error: any;
    for (const layer of route.stack) {
      await layer.handle(req, {} as any, (failure?: any) => { error = failure; });
      if (error) break;
    }
    expect(error).toMatchObject({ statusCode: 403 });
    expect(getStripeClient).not.toHaveBeenCalled();
  });

  test('rejects client amounts, keys, accounts and return URLs', () => {
    for (const field of ['amount', 'currency', 'accountId', 'returnUrl', 'secretKey', 'idempotencyKey']) {
      expect(stripeInvoiceCheckoutSchema.safeParse({ params: { invoiceId }, body: { [field]: 'untrusted' } }).success).toBe(false);
    }
    expect(stripeConnectCompleteSchema.safeParse({ body: { code: 'synthetic', state: 'synthetic', tenantId: 'other' } }).success).toBe(false);
  });

  test('invoice route independently enforces finance module under the stripe prefix', async () => {
    const route = router.stack.find(layer => layer.route?.path === '/invoices/:invoiceId/checkout')!.route!;
    const next = jest.fn();
    await route.stack[0].handle({ tenant: { settings: { enabledModules: ['leads'] } } } as any, {} as any, next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403, code: 'MODULE_DISABLED' }));
  });
});
