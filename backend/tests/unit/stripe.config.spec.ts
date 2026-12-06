import Stripe from 'stripe';
import { getStripeConfig, catalogPrice, hostedStripeUrl, assertCatalogPrice } from '../../src/modules/stripe/stripe.client';
jest.mock('../../src/config/database', () => ({ prisma: {} }));
import { verifyStripeEvent } from '../../src/modules/stripe/stripe.webhook';
const original = { ...process.env };
beforeEach(() => {
  for (const key of Object.keys(process.env)) if (key.startsWith('STRIPE_')) delete process.env[key];
  Object.assign(process.env, { STRIPE_PAYMENTS_ENABLED: 'true', STRIPE_MODE: 'test', STRIPE_SECRET_KEY: 'sk_test_synthetic', STRIPE_WEBHOOK_SECRET: 'whsec_synthetic', FRONTEND_URL: 'http://localhost:4305' });
});
afterAll(() => { process.env = original; });
it.each(['', 'false', 'TRUE'])('disabled by default/strict flag %s', flag => {
  process.env.STRIPE_PAYMENTS_ENABLED = flag;
  expect(() => getStripeConfig()).toThrow('disabled');
});
it.each(['sk_live_synthetic', '', 'rk_test_synthetic'])('rejects absent/wrong mode key %s', key => {
  process.env.STRIPE_SECRET_KEY = key;
  expect(() => getStripeConfig()).toThrow('configuration');
});
it('refuses live mode outside production', () => {
  process.env.STRIPE_MODE = 'live'; process.env.STRIPE_SECRET_KEY = 'sk_live_synthetic';
  expect(() => getStripeConfig()).toThrow('production runtime');
});
it.each(['http://crm.example', 'https://crm.example/redirect', 'https://user@crm.example', 'https://crm.example?next=elsewhere'])('rejects unsafe configured origin %s', origin => {
  process.env.FRONTEND_URL = origin;
  expect(() => getStripeConfig()).toThrow('not allowed');
});
it.each(['STARTER', 'PROFESSIONAL', 'ENTERPRISE'] as const)('uses exact CAD catalog for %s', plan => {
  process.env[`STRIPE_PRICE_${plan}_MONTHLY`] = `price_${plan}`;
  process.env[`STRIPE_PRICE_${plan}_YEARLY`] = `price_${plan}_year`;
  const expected = { STARTER: [14900, 160900], PROFESSIONAL: [24900, 268900], ENTERPRISE: [39900, 430900] }[plan];
  expect(catalogPrice(plan, 'MONTHLY').amountCents).toBe(expected[0]);
  expect(catalogPrice(plan, 'YEARLY').amountCents).toBe(expected[1]);
});
it('rejects an incorrect provider catalog price', () => {
  process.env.STRIPE_PRICE_STARTER_MONTHLY = 'price_starter';
  const price = { id: 'price_starter', active: true, livemode: false, currency: 'cad', unit_amount: 14900, type: 'recurring', recurring: { interval: 'month', interval_count: 1, usage_type: 'licensed' } } as Stripe.Price;
  expect(() => assertCatalogPrice(price, 'STARTER', 'MONTHLY')).not.toThrow();
  expect(() => assertCatalogPrice({ ...price, unit_amount: 1 }, 'STARTER', 'MONTHLY')).toThrow('catalog');
  expect(() => assertCatalogPrice({ ...price, currency: 'usd' }, 'STARTER', 'MONTHLY')).toThrow('catalog');
});
it.each(['https://checkout.stripe.com.evil.test/a', 'http://checkout.stripe.com/a', 'https://evil@checkout.stripe.com/a', 'https://billing.stripe.com/a'])('rejects unallowlisted checkout URL %s', url => expect(() => hostedStripeUrl(url)).toThrow('allowed hosted URL'));
it('verifies an authentic raw-body signature and rejects any altered body', () => {
  const stripe = new Stripe('sk_test_synthetic');
  const body = JSON.stringify({ id: 'evt_signature', type: 'checkout.session.completed', livemode: false, data: { object: { id: 'cs_test' } } });
  const signature = stripe.webhooks.generateTestHeaderString({ payload: body, secret: 'whsec_synthetic' });
  expect(verifyStripeEvent(Buffer.from(body), signature).id).toBe('evt_signature');
  expect(() => verifyStripeEvent(Buffer.from(body + ' '), signature)).toThrow('signature');
  expect(() => verifyStripeEvent(Buffer.from(body), '')).toThrow('signed raw');
});
it('rejects replayed old signatures, mode mismatch and connected events signed by platform secret', () => {
  const stripe = new Stripe('sk_test_synthetic');
  for (const fields of [{ livemode: true }, { livemode: false, account: 'acct_other' }]) {
    const body = JSON.stringify({ id: 'evt_bad', ...fields });
    const signature = stripe.webhooks.generateTestHeaderString({ payload: body, secret: 'whsec_synthetic' });
    expect(() => verifyStripeEvent(Buffer.from(body), signature)).toThrow('scope or mode');
  }
  const body = '{"id":"evt_old","livemode":false}';
  const signature = stripe.webhooks.generateTestHeaderString({ payload: body, secret: 'whsec_synthetic', timestamp: 1 });
  expect(() => verifyStripeEvent(Buffer.from(body), signature)).toThrow('signature');
});
it('accepts connected scope only with the dedicated connected secret', () => {
  process.env.STRIPE_CONNECT_WEBHOOK_SECRET = 'whsec_connected';
  const body = '{"id":"evt_connect","livemode":false,"account":"acct_test"}';
  const signature = new Stripe('sk_test_synthetic').webhooks.generateTestHeaderString({ payload: body, secret: 'whsec_connected' });
  expect(verifyStripeEvent(Buffer.from(body), signature).account).toBe('acct_test');
});
