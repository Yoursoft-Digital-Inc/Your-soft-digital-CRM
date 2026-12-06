import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { build } from 'esbuild';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

const require = createRequire(import.meta.url);
let state, mounted;
const originals = Object.fromEntries(['window', 'sessionStorage', 'navigator'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
const setParams = () => { state.params = new URLSearchParams(); state.scrubbed++; };
const defaults = { available: true, connected: false, chargesEnabled: false, payoutsEnabled: false, readyForPayments: false, mode: 'test' };
const invoke = method => (...args) => { state.calls.push({ method, args }); return state.api[method](...args); };
function mockedRequire(name) {
  if (name === 'react-router-dom') return {
    useLocation: () => ({ pathname: state.path }), useSearchParams: () => [state.params, setParams],
    Link: ({ to, ...props }) => React.createElement('a', { href: to, ...props }),
  };
  if (name === '@/components/ui/button') return { Button: props => React.createElement('button', props) };
  if (name === '@/components/ui/input') return { Input: props => React.createElement('input', props) };
  if (name === '@/hooks/usePermissionAccess') return { useHasPermission: permission => state.permissions.includes(permission) };
  if (name === '@/features/settings/components/useSettingsConfirmation') return { useSettingsConfirmation: () => ({ confirm: async message => { state.confirmations.push(message); return state.confirm; }, confirmationDialog: null }) };
  if (name === '@/features/demo/demo-safety') return { isDemoPath: path => /^\/demo(?:\/|$)/.test(path), showDemoBlockedToast: () => state.blocked++ };
  if (name.endsWith('stripe-billing-service')) return { getBillingAccessContext: () => state.access, stripeErrorMessage: error => error.message };
  if (name.endsWith('stripe-connect-service')) return Object.fromEntries(['getStripeConnection', 'authorizeStripeConnection', 'completeStripeConnection', 'disconnectStripeConnection', 'createInvoiceCheckout'].map(method => [method, invoke(method)]));
  if (name === '@/features/invoices/services/invoice-service') return { sendInvoice: invoke('sendInvoice') };
  if (name.startsWith('@/')) throw new Error(`Unmocked module ${name}`);
  return require(name);
}
async function compile(entry) {
  const result = await build({ absWorkingDir: fileURLToPath(new URL('../', import.meta.url)), entryPoints: [entry],
    bundle: true, write: false, format: 'cjs', platform: 'node', tsconfig: 'tsconfig.app.json',
    external: ['react', 'react/jsx-runtime', 'react-router-dom', '@/*', '../services/stripe-connect-service', '../services/stripe-billing-service'] });
  const module = { exports: {} };
  new Function('require', 'module', 'exports', result.outputFiles[0].text)(mockedRequire, module, module.exports);
  return module.exports;
}
const Page = (await compile('src/pages/integrations/StripeIntegrationPage.tsx')).default;
const { InvoicePaymentLink } = await compile('src/features/billing/components/InvoicePaymentLink.tsx');
const invoice = { id: 'inv-test', status: 'SENT', amountDue: 250, client: { primaryEmail: 'synthetic@example.invalid' } };
const text = node => typeof node === 'string' ? node : (node?.children || []).map(text).join('');
const content = () => text(mounted.toJSON());
const button = label => mounted.root.findAllByType('button').find(node => text(node).trim() === label || node.props['aria-label'] === label);
const click = async label => act(async () => { const target = button(label); assert.ok(target, label); assert.ok(!target.props.disabled, `${label} is disabled`); await target.props.onClick(); });
const mount = async (Component = Page) => act(async () => { mounted = TestRenderer.create(React.createElement(Component, { invoice, onRefresh: async () => { state.refreshes++; } })); });
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
beforeEach(() => {
  const memory = new Map();
  globalThis.window = new EventTarget();
  window.location = { assign: url => state.redirects.push(url) };
  globalThis.sessionStorage = { getItem: key => memory.get(key) || null, setItem: (key, value) => memory.set(key, value), removeItem: key => memory.delete(key) };
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { clipboard: { writeText: async value => state.copied.push(value) } } });
  state = { path: '/workspace/integrations/stripe', params: new URLSearchParams(), scrubbed: 0, access: 'tenant-a:user-a',
    permissions: ['settings.view', 'settings.update', 'invoices.update'], calls: [], redirects: [], copied: [], confirmations: [], confirm: true, blocked: 0, refreshes: 0,
    api: { getStripeConnection: async () => defaults, authorizeStripeConnection: async () => 'https://connect.stripe.com/oauth/authorize',
      completeStripeConnection: async () => ({ ...defaults, connected: true, chargesEnabled: true }),
      disconnectStripeConnection: async () => defaults,
      createInvoiceCheckout: async () => ({ checkoutId: 'checkout-a', status: 'OPEN', url: 'https://checkout.stripe.com/c/pay/test' }), sendInvoice: async () => invoice } };
});
afterEach(async () => {
  if (mounted) await act(async () => mounted.unmount());
  mounted = null;
  for (const [key, descriptor] of Object.entries(originals)) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key];
  }
});

test('unconfigured Stripe is explicit and cannot launch connection', async () => {
  state.api.getStripeConnection = async () => ({ ...defaults, available: false });
  await mount(); assert.match(content(), /Platform setup required/); assert.equal(button('Connect Stripe').props.disabled, true);
  assert.deepEqual(state.calls.map(call => call.method), ['getStripeConnection']);
});
test('read-only settings can inspect but cannot authorize or disconnect', async () => {
  state.permissions = ['settings.view']; await mount();
  assert.equal(button('Connect Stripe'), undefined); assert.equal(button('Disconnect'), undefined);
});
test('charges alone do not imply account readiness', async () => {
  state.api.getStripeConnection = async () => ({ ...defaults, connected: true, chargesEnabled: true });
  await mount(); assert.match(content(), /Account needs attention/); assert.doesNotMatch(content(), /Ready to accept payments/);
});
test('verified readiness is displayed after account and payout requirements are complete', async () => {
  state.api.getStripeConnection = async () => ({ ...defaults, connected: true, chargesEnabled: true, payoutsEnabled: true, readyForPayments: true });
  await mount(); assert.match(content(), /Ready to accept payments/);
  assert.equal(button('Connect Stripe'), undefined);
  assert.equal(mounted.root.findByProps({ href: 'https://dashboard.stripe.com/' }).props.target, '_blank');
});
test('an incomplete callback can recover through refresh without replaying authorization', async () => {
  state.params = new URLSearchParams('code=test-code'); await mount();
  assert.match(content(), /connection response is incomplete/); await click('Refresh Stripe status');
  assert.match(content(), /Not connected/); assert.equal(state.calls.filter(call => call.method === 'completeStripeConnection').length, 0);
});
test('no settings permission makes no provider request', async () => {
  state.permissions = []; await mount(); assert.equal(state.calls.length, 0); assert.match(content(), /Access restricted/);
});
test('demo connection controls never call Stripe services', async () => {
  state.path = '/demo/workspace/integrations/stripe'; await mount(); await click('Connect Stripe');
  assert.equal(state.blocked, 1); assert.equal(state.calls.length, 0); assert.equal(state.redirects.length, 0);
});
test('both demo Stripe routes resolve to payment settings rather than the catalog', () => {
  const source = ts.createSourceFile('DemoWorkspace.tsx', readFileSync(new URL('../src/features/demo/DemoWorkspace.tsx', import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const route = source.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'RoutedDemoContent');
  assert.ok(route);
  const code = ts.transpileModule(route.getText(source), { compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 } }).outputText;
  const Catalog = () => null;
  for (const pathname of ['/demo/workspace/integrations/stripe', '/demo/integrations/stripe']) {
    const rendered = new Function('React', 'useLocation', 'StripeIntegrationPage', 'WorkspaceIntegrationsPage', `${code}; return RoutedDemoContent();`)(React, () => ({ pathname }), Page, Catalog);
    assert.equal(rendered.type, Page, pathname);
  }
});
test('authorization is single flight and never claims a connected account before callback', async () => {
  const pending = deferred(); state.api.authorizeStripeConnection = () => pending.promise; await mount();
  await act(async () => { button('Connect Stripe').props.onClick(); button('Connect Stripe').props.onClick(); });
  assert.equal(state.calls.filter(call => call.method === 'authorizeStripeConnection').length, 1);
  await act(async () => pending.resolve('https://connect.stripe.com/oauth/authorize'));
  assert.deepEqual(state.redirects, ['https://connect.stripe.com/oauth/authorize']); assert.match(content(), /Not connected/);
});
test('late authorization cannot redirect a changed workspace', async () => {
  const pending = deferred(); state.api.authorizeStripeConnection = () => pending.promise; await mount(); await click('Connect Stripe');
  state.access = 'tenant-b:user-b'; await act(async () => window.dispatchEvent(new Event('zodo:auth-access-updated')));
  await act(async () => pending.resolve('https://connect.stripe.com/oauth/authorize')); assert.equal(state.redirects.length, 0);
});
test('callback is scrubbed and completed once; refresh uses authoritative status', async () => {
  state.params = new URLSearchParams('code=test-code&state=test-state'); await mount();
  assert.ok(state.scrubbed > 0); assert.equal(state.calls.filter(call => call.method === 'completeStripeConnection').length, 1);
  await click('Refresh Stripe status'); assert.ok(state.calls.some(call => call.method === 'getStripeConnection'));
  assert.equal(state.calls.filter(call => call.method === 'completeStripeConnection').length, 1);
});
test('disconnect cancellation makes no disconnect call', async () => {
  state.api.getStripeConnection = async () => ({ ...defaults, connected: true }); state.confirm = false;
  await mount(); await click('Disconnect'); assert.equal(state.calls.filter(call => call.method === 'disconnectStripeConnection').length, 0);
});
test('provider failure stays visible and refresh recovers', async () => {
  state.api.getStripeConnection = async () => { throw new Error('Stripe unavailable'); }; await mount();
  assert.match(content(), /Stripe unavailable/); state.api.getStripeConnection = async () => defaults; await click('Refresh Stripe status');
  assert.doesNotMatch(content(), /Stripe unavailable/); assert.match(content(), /Not connected/);
});
test('invoice link creation uses only invoice identity and reuses its retry key', async () => {
  await mount(InvoicePaymentLink); await click('Create payment link'); await click('Create payment link');
  const calls = state.calls.filter(call => call.method === 'createInvoiceCheckout');
  assert.equal(calls.length, 2); assert.equal(calls[0].args[0], invoice.id); assert.equal(calls[0].args[1], calls[1].args[1]);
  assert.match(content(), /No payment has been confirmed/); await click('Copy payment link');
  assert.deepEqual(state.copied, ['https://checkout.stripe.com/c/pay/test']); assert.equal(state.refreshes, 0);
});
test('late checkout results cannot appear on a different invoice', async () => {
  const pending = deferred(); state.api.createInvoiceCheckout = () => pending.promise;
  await mount(InvoicePaymentLink); await click('Create payment link');
  await act(async () => mounted.update(React.createElement(InvoicePaymentLink, { invoice: { ...invoice, id: 'invoice-b' }, onRefresh: async () => { state.refreshes++; } })));
  await act(async () => pending.resolve({ checkoutId: 'checkout-a', status: 'OPEN', url: 'https://checkout.stripe.com/c/pay/test' }));
  assert.equal(mounted.root.findAllByProps({ 'aria-label': 'Invoice payment link' }).length, 0);
  assert.doesNotMatch(content(), /Payment link created/); assert.equal(state.refreshes, 0);
});
test('refunded invoices do not offer a new payment link', async () => {
  await act(async () => { mounted = TestRenderer.create(React.createElement(InvoicePaymentLink, { invoice: { ...invoice, status: 'REFUNDED' }, onRefresh: async () => {} })); });
  assert.equal(button('Create payment link'), undefined);
});
test('emailing a payment link requires confirmation and preserves server checkout flow', async () => {
  await mount(InvoicePaymentLink); state.confirm = false; await click('Email invoice with payment link'); assert.equal(state.calls.length, 0);
  state.confirm = true; await click('Email invoice with payment link');
  assert.match(state.confirmations.at(-1), /synthetic@example.invalid/);
  const call = state.calls.find(call => call.method === 'sendInvoice');
  assert.equal(call.args[2].includePaymentLink, true); assert.ok(call.args[2].idempotencyKey);
  assert.match(content(), /awaiting confirmation/); assert.equal(state.refreshes, 1);
});
test('failed invoice email never reports delivery and permits retry with same key', async () => {
  state.api.sendInvoice = async () => { throw new Error('SMTP unavailable'); }; await mount(InvoicePaymentLink); await click('Email invoice with payment link');
  assert.match(content(), /SMTP unavailable/); assert.doesNotMatch(content(), /accepted for delivery/);
  state.api.sendInvoice = async () => invoice; await click('Email invoice with payment link');
  const calls = state.calls.filter(call => call.method === 'sendInvoice'); assert.equal(calls[0].args[2].idempotencyKey, calls[1].args[2].idempotencyKey);
});
test('invoice payment preview in demo blocks both create and email', async () => {
  state.path = '/demo/invoice/inv-test'; await mount(InvoicePaymentLink); await click('Create payment link'); await click('Email invoice with payment link');
  assert.equal(state.blocked, 2); assert.equal(state.calls.length, 0); assert.equal(state.confirmations.length, 0);
});
test('read-only invoice hides payment link mutations', async () => {
  state.permissions = ['invoices.view']; await mount(InvoicePaymentLink); assert.equal(mounted.toJSON(), null); assert.equal(state.calls.length, 0);
});
