import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const require = createRequire(import.meta.url);
let calls, response;
const api = Object.fromEntries(['get', 'post'].map(method => [method, async (...args) => { calls.push({ method, args }); return { data: response }; }]));
const result = await build({ absWorkingDir: fileURLToPath(new URL('../', import.meta.url)),
  entryPoints: ['src/features/billing/services/stripe-connect-service.ts'], bundle: true, write: false,
  format: 'cjs', platform: 'node', tsconfig: 'tsconfig.app.json', external: ['@/lib/axios'] });
const module = { exports: {} };
new Function('require', 'module', 'exports', result.outputFiles[0].text)(name => name === '@/lib/axios' ? api : require(name), module, module.exports);
const service = module.exports;
beforeEach(() => { calls = []; response = { success: true, data: { available: false, connected: false, chargesEnabled: false, payoutsEnabled: false, readyForPayments: false, mode: 'test' } }; });
test('connection reads the authenticated service without collecting credentials', async () => {
  assert.equal((await service.getStripeConnection()).available, false);
  assert.deepEqual(calls, [{ method: 'get', args: ['/stripe/connect/status'] }]);
});
for (const invalid of [null, [], { success: false }, { success: true, data: { connected: true } },
  { success: true, data: { available: true, connected: true, chargesEnabled: true, payoutsEnabled: true, mode: 'live', accountId: 'wrong' } }]) {
  test(`malformed connection fails closed: ${JSON.stringify(invalid)}`, async () => {
    response = invalid; await assert.rejects(service.getStripeConnection(), /could not be verified/);
  });
}
test('authorization accepts only a Stripe Connect URL', async () => {
  response = { success: true, data: { url: 'https://connect.stripe.com/oauth/authorize?state=opaque' } };
  assert.match(await service.authorizeStripeConnection(), /^https:\/\/connect.stripe.com\//);
  assert.deepEqual(calls[0], { method: 'post', args: ['/stripe/connect/authorize', {}] });
});
for (const url of ['javascript:alert(1)', 'https://connect.stripe.com.evil.example/', 'https://checkout.stripe.com/c/pay/test', 'https://user:pass@connect.stripe.com/']) {
  test(`authorization rejects untrusted provider URL ${url}`, async () => {
    response = { success: true, data: { url } }; await assert.rejects(service.authorizeStripeConnection(), /Stripe returned an (invalid|untrusted) hosted URL/);
  });
}
test('OAuth completion posts code and state to the authenticated backend', async () => {
  await service.completeStripeConnection('test-code', 'test-state');
  assert.deepEqual(calls[0], { method: 'post', args: ['/stripe/connect/complete', { code: 'test-code', state: 'test-state' }] });
});
test('invoice checkout sends identity and idempotency only, never an amount or account', async () => {
  response = { success: true, data: { checkoutId: 'checkout-test', status: 'OPEN', url: 'https://checkout.stripe.com/c/pay/test' } };
  assert.equal((await service.createInvoiceCheckout('invoice-test', 'retry-key')).url, response.data.url);
  assert.deepEqual(calls[0], { method: 'post', args: ['/stripe/invoices/invoice-test/checkout', {}, { headers: { 'Idempotency-Key': 'retry-key' } }] });
});
test('a settled checkout never exposes its stale payment link', async () => {
  response = { success: true, data: { checkoutId: 'checkout-test', status: 'PAID', url: 'https://checkout.stripe.com/c/pay/test' } };
  assert.equal((await service.createInvoiceCheckout('invoice-test', 'retry-key')).url, null);
});
test('a completed provider session awaiting its webhook exposes no stale pay link', async () => {
  response = { success: true, data: { checkoutId: 'checkout-test', status: 'OPEN', url: null } };
  assert.equal((await service.createInvoiceCheckout('invoice-test', 'retry-key')).url, null);
});
test('a missing URL is not treated as an explicit pending-provider response', async () => {
  response = { success: true, data: { checkoutId: 'checkout-test', status: 'OPEN' } };
  await assert.rejects(service.createInvoiceCheckout('invoice-test', 'retry-key'), /invalid hosted URL/);
});
