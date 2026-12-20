import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

const require = createRequire(import.meta.url);
const frontend = fileURLToPath(new URL('../', import.meta.url));
const checkoutId = '00000000-0000-4000-8000-000000000001';
const checkoutUrl = 'https://checkout.stripe.com/c/pay/cs_test_qa#fragment';
const original = Object.fromEntries(['window', 'localStorage', 'sessionStorage', 'fetch', 'setTimeout', 'clearTimeout'].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
const realSetTimeout = setTimeout;
const realClearTimeout = clearTimeout;
let state, mounted, hook;
const proxy = (get) => new Proxy({}, { get: (_, key) => key === '__esModule' ? true : get(key) });
const toast = (value) => state.toasts.push(value);
const icons = require('lucide-react');
const ui = new Map();
function component(name) {
  if (!ui.has(name)) ui.set(name, ({ children, ...props }) => {
    if (['Dialog', 'AlertDialog'].includes(name) && !props.open) return null;
    return React.createElement(({ Button: 'button', Input: 'input', Checkbox: 'input', Label: 'label' })[name] || `mock-${name}`, props, children);
  });
  return ui.get(name);
}
const request = async (method, url, body, config) => {
  state.calls.push({ method, url, body, config });
  return { data: { success: true, data: await state.api(method, url, body, config) } };
};
const api = { get: (url, config) => request('get', url, undefined, config), post: (url, body, config) => request('post', url, body, config) };
function mockedRequire(name) {
  if (name === '@/lib/axios') return api;
  if (name === '@/features/auth/lib/auth-storage') return { AUTH_STORAGE_KEYS: { tenant: 'tenant', user: 'user', employee: 'employee', permissions: 'permissions' }, getAccessToken: () => localStorage.getItem('accessToken') };
  if (name === '@/features/demo/demo-safety' || name === '@/features/demo/DemoContext') return { isDemoPath: (path) => /^\/demo(?:\/|$)/.test(path) };
  if (name === '@/features/billing/useStripeBilling') return billingHook;
  if (name === '@/features/billing/services/stripe-billing-service') return service;
  if (name === '@/hooks/useIsMobile') return () => ({ isMobile: false, isTablet: false });
  if (name === '@/hooks/use-toast') return { useToast: () => ({ toast }) };
  if (name === '@/hooks/usePermissionAccess') return { useHasPermission: (permission) => state.permissions.includes(permission), useHasAnyPermission: (codes) => codes.some((code) => state.permissions.includes(code)), useCanPerformAction: (module, action) => state.permissions.includes(`${module}.${action}`) };
  if (name === 'react-router-dom') return { useLocation: () => ({ pathname: state.path, search: state.search }), useNavigate: () => (path) => state.navigations.push(path) };
  if (name === 'next-themes') return { useTheme: () => ({ setTheme: () => undefined }) };
  if (name === 'framer-motion') return { motion: proxy((tag) => tag), AnimatePresence: ({ children }) => children };
  if (name === 'lucide-react') return icons;
  if (name === '@/lib/utils') return { cn: (...parts) => parts.filter(Boolean).join(' ') };
  if (name === '@/pages/reports/report-dates') return { localDateStamp: () => '2026-12-20' };
  if (name === '@/lib/user-localization') return { getUserLocalizationSnapshot: () => ({ timezone: 'UTC', locale: 'en-CA' }) };
  if (name === '@/lib/workspace-theme') return { syncLegacyThemeStorage: () => undefined, setDeviceFollowsSystemTheme: () => undefined };
  if (name === '@/lib/appearance-prefs') return { ACCENTS: [], readAppearancePrefs: () => ({ accent: 'blue', reduced: false, compact: false, live: true, quiet: 'off' }), updateAppearancePrefs: (patch) => ({ accent: 'blue', reduced: false, compact: false, live: true, quiet: 'off', ...patch }) };
  if (name === '@/features/settings/context/workspace-branding') return { useWorkspaceBranding: () => ({ updateBranding: () => undefined }) };
  if (name === '@/features/settings/lib/notification-preferences') return { writeStoredNotificationPreferences: () => undefined };
  if (name === '@/features/settings/components/useSettingsConfirmation') return { useSettingsConfirmation: () => ({ confirm: async () => true, confirmationDialog: null }) };
  if (name === '@/features/auth') return { setAuthSession: () => undefined };
  if (name === '@/features/auth/lib/auth-session-response') return { parseAuthSessionResponse: () => undefined };
  if (name === '@/features/auth/components/TwoStepDialog') return { TwoStepDialog: () => null, parseTwoStepChallenge: () => null };
  if (name === '@/features/users/components/SuspendUsersDialog') return { SuspendUsersDialog: () => null };
  if (name === '@/components/billing/BillingPlanSelectionNotice') return { BillingPlanSelectionNotice: () => null };
  if (name === '@/components/address/AddressAutocompleteInput') return () => null;
  if (name === '@/features/clients/components/responsive-helpers') return { usePullToRefresh: () => ({ handlers: {}, pullDistance: 0, isRefreshing: false }), ListCardSkeleton: () => null, PullToRefreshIndicator: () => null, SwipeActionCard: ({ children }) => children };
  if (name.startsWith('@/components/ui/')) return proxy(component);
  if (name.includes('/services/')) return proxy((method) => async (...args) => {
    state.legacyCalls.push({ method, args });
    if (state.legacyApi?.[method]) return state.legacyApi[method](...args);
    if (method === 'getBillingSettings') return state.billing;
    if (method === 'getBillingInvoices' || method === 'getEstimates') return [];
    if (method === 'getEstimateStatistics') return { totalEstimates: 0, totalRevenue: 0, avgRoofArea: 0, avgConfidence: 0 };
    if (method === 'getWallet') return { id: 'wallet-1', balance: state.balance, currency: 'CAD', estimateCost: 20 };
    if (method === 'getTransactions') return { data: [], total: 0, page: 1, limit: 10 };
    throw new Error(`Unavailable/unexpected legacy operation: ${method}`);
  });
  if (name.startsWith('@/')) throw new Error(`Unmocked module: ${name}`);
  return require(name);
}
async function compile(entry) {
  const result = await build({ absWorkingDir: frontend, entryPoints: [entry], bundle: true, write: false, platform: 'node', format: 'cjs', tsconfig: 'tsconfig.app.json', external: ['react', 'react/jsx-runtime', 'axios', 'react-router-dom', 'framer-motion', 'lucide-react', 'next-themes', '@/*'],
    loader: { '.css': 'empty' },
    plugins: [{ name: 'planora-kit', setup(builder) {
      // The Planora kit only imports itself, so bundle it for real instead of mocking it.
      builder.onResolve({ filter: /^@\/components\/planora\// }, async ({ path: spec }) => {
        const result = await builder.resolve(spec.replace(/^@\//, './src/'), { resolveDir: frontend, kind: 'import-statement' });
        return { path: result.path };
      });
    } }],
  });
  const module = { exports: {} };
  new Function('require', 'module', 'exports', result.outputFiles[0].text)(mockedRequire, module, module.exports);
  return module.exports;
}
const { validateStripeHostedUrl } = await compile('src/features/billing/lib/stripe-url.ts');
const service = await compile('src/features/billing/services/stripe-billing-service.ts');
const billingHook = await compile('src/features/billing/useStripeBilling.ts');
const { default: RoofEstimator } = await compile('src/pages/RoofEstimator.tsx');
const { default: SettingsPage } = await compile('src/pages/settings/SettingsPage.tsx');
function storage(entries = []) {
  const values = new Map(entries);
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)), removeItem: (key) => values.delete(key), key: (index) => [...values.keys()][index] ?? null, get length() { return values.size; } };
}
const available = () => ({ enabled: true, configured: true, mode: 'test', subscriptionsAvailable: true, walletTopupsAvailable: true, portalAvailable: true });
const checkout = (status = 'PENDING', kind = 'WALLET') => ({ checkoutId, kind, status, amount: 50, currency: 'CAD', reconciliationRequired: false });
const httpError = (status, message) => Object.assign(new Error('Request failed'), { isAxiosError: true, response: { status, data: { message } } });
function billingFixture(key = 'STARTER') {
  const plans = ['STARTER', 'PROFESSIONAL', 'ENTERPRISE'].map((key, index) => ({ key, name: key === 'STARTER' ? 'Starter' : key === 'PROFESSIONAL' ? 'Professional' : 'Enterprise', description: 'Roofing plan', monthlyRate: 99 * (index + 1), yearlyRate: 999 * (index + 1), features: [], limits: { users: 5, contacts: 100, storageBytes: 1000, apiCalls: 1000 } }));
  const plan = plans.find((plan) => plan.key === key);
  const metric = { used: 0, limit: 100, percent: 0 };
  return { ...plan, hasSubscription: false, billingCycle: 'MONTHLY', status: 'NONE', currentRate: plan.monthlyRate, totalPaid: 0, nextBillingDate: null, subscribedSince: null, cancelledAt: null, availablePlans: plans, usage: { users: metric, contacts: metric, storage: { usedBytes: 0, limitBytes: 1000, percent: 0 }, apiCalls: metric } };
}
beforeEach(() => {
  state = { calls: [], legacyCalls: [], toasts: [], redirects: [], navigations: [], refreshes: 0, permissions: ['roof-estimator.settings', 'roof-estimator.view', 'settings.update', 'settings.view'], path: '/roof-estimator', search: '', timers: new Map(), balance: 100, billing: billingFixture() };
  state.api = async (method, url) => {
    if (url === '/stripe/status') return available();
    if (url.startsWith('/stripe/checkouts/')) return checkout();
    if (url === '/stripe/portal') return { url: 'https://billing.stripe.com/p/session/qa' };
    if (method === 'post') return { checkoutId, status: 'OPEN', url: checkoutUrl };
    throw new Error(`Unexpected API: ${url}`);
  };
  globalThis.localStorage = storage([['accessToken', 'qa-token'], ['tenant', JSON.stringify({ id: 'tenant-1' })], ['user', JSON.stringify({ id: 'qa-user' })], ['permissions', JSON.stringify(state.permissions)]]);
  globalThis.sessionStorage = storage();
  globalThis.window = new EventTarget();
  window.location = { pathname: state.path, assign: (url) => state.redirects.push(url) };
  globalThis.fetch = () => { throw new Error('Real network calls are forbidden'); };
  globalThis.setTimeout = (callback, delay, ...args) => {
    if (delay !== 2000) return realSetTimeout(callback, delay, ...args);
    const key = Symbol(); state.timers.set(key, callback); return key;
  };
  globalThis.clearTimeout = (id) => { if (!state.timers.delete(id)) realClearTimeout(id); };
  window.setTimeout = globalThis.setTimeout;
  window.clearTimeout = globalThis.clearTimeout;
});
afterEach(async () => {
  if (mounted) await act(async () => mounted.unmount());
  mounted = undefined; hook = undefined;
  for (const [key, descriptor] of Object.entries(original)) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key];
  }
});
const refreshAccount = async () => { state.refreshes++; if (state.refreshError) throw state.refreshError; };
function Harness(props) { hook = billingHook.useStripeBilling({ kind: 'WALLET', canManage: true, demoMode: false, search: '', refreshAccount, ...props }); return null; }
const mount = async (Component = Harness, props = {}) => act(async () => { mounted = TestRenderer.create(React.createElement(Component, props)); });
const text = (node) => node == null ? '' : typeof node === 'string' || typeof node === 'number' ? String(node) : (Array.isArray(node) ? node : node.children || []).map(text).join('');
const button = (pattern) => { const node = mounted.root.findAllByType('button').find((node) => pattern.test(text(node).trim())); assert.ok(node, `Missing button ${pattern}`); return node; };
const click = async (pattern) => act(async () => button(pattern).props.onClick());
const posts = () => state.calls.filter(({ method }) => method === 'post');
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
const tick = async () => act(async () => { const callbacks = [...state.timers.values()]; state.timers.clear(); callbacks.forEach((callback) => callback()); });

for (const url of [checkoutUrl, 'https://billing.stripe.com/p/session/test', 'https://checkout.stripe.com:443/pay/qa']) test(`allows hosted Stripe URL ${url}`, () => assert.equal(validateStripeHostedUrl(url), new URL(url).href));
for (const url of ['http://checkout.stripe.com/pay/qa', '//checkout.stripe.com/pay/qa', 'javascript:alert(1)', 'https://checkout.stripe.com.evil.invalid/pay', 'https://evil.invalid/checkout.stripe.com', 'https://checkout.stripe.com@evil.invalid', 'https://user@checkout.stripe.com', 'https://checkout.stripe.com:8443/pay', 'https://checkout.stripe.com./pay', 'https://connect.stripe.com/oauth/authorize', 'https://checkout.stripe.com\\evil', 'https://checkout.stripe.com/\nqa', ' https://checkout.stripe.com/pay', null, {}]) test(`rejects untrusted URL ${JSON.stringify(url)}`, () => assert.throws(() => validateStripeHostedUrl(url)));
test('Connect OAuth host requires its explicit allowlist and never permits checkout host by accident', () => {
  assert.equal(validateStripeHostedUrl('https://connect.stripe.com/oauth/authorize?client_id=qa', ['connect.stripe.com']), 'https://connect.stripe.com/oauth/authorize?client_id=qa');
  assert.throws(() => validateStripeHostedUrl(checkoutUrl, ['connect.stripe.com']));
  assert.throws(() => validateStripeHostedUrl('https://evil.invalid', ['evil.invalid']));
});

for (const result of [{ ...available(), enabled: false }, { ...available(), configured: false }, {}, { ...available(), walletTopupsAvailable: 'true' }, { ...available(), mode: null }]) test(`unverified provider is disabled: ${JSON.stringify(result)}`, async () => {
  state.api = async () => result;
  await mount();
  assert.equal(hook.checkoutAvailable, false);
  await act(async () => hook.startCheckout({ amount: 50 }));
  assert.equal(posts().length, 0);
  assert.deepEqual(state.redirects, []);
});
test('403/503 provider availability is explicit and cannot start a payment', async () => {
  state.api = async () => { throw httpError(503, 'Stripe is not configured'); };
  await mount();
  assert.match(hook.unavailableReason, /not configured/);
  await act(async () => hook.startCheckout({ amount: 50 }));
  assert.equal(posts().length, 0);
});
for (const props of [{ demoMode: true }, { canManage: false }]) test(`restricted hook never calls Stripe API: ${JSON.stringify(props)}`, async () => {
  await mount(Harness, props);
  await act(async () => { await hook.startCheckout({ amount: 50 }); await hook.openPortal(); });
  assert.deepEqual(state.calls, []);
  assert.deepEqual(state.redirects, []);
});
for (const amount of [0, 19.99, 5000.01, -20, Infinity, NaN, 20.001]) test(`wallet amount ${amount} fails before POST`, async () => {
  await mount();
  await act(async () => hook.startCheckout({ amount }));
  assert.equal(posts().length, 0);
  assert.match(hook.error, /two decimal places/);
});
test('checkout uses shared API, stable idempotency on failure/reload, and a distinct key per amount', async () => {
  const delegate = state.api;
  state.api = async (method, url) => { if (method === 'post') throw httpError(503, 'Provider unavailable'); return delegate(method, url); };
  await mount();
  await act(async () => hook.startCheckout({ amount: 50 }));
  await act(async () => hook.startCheckout({ amount: 50 }));
  await act(async () => mounted.unmount()); mounted = undefined;
  await mount();
  await act(async () => hook.startCheckout({ amount: 50 }));
  await act(async () => hook.startCheckout({ amount: 100 }));
  const keys = posts().map(({ config }) => config.headers['Idempotency-Key']);
  assert.equal(keys[0], keys[1]); assert.equal(keys[1], keys[2]); assert.notEqual(keys[2], keys[3]);
  assert.deepEqual(posts()[0].body, { amount: 50 });
  assert.equal(posts()[0].url, '/stripe/wallet-checkout');
  assert.match(hook.error, /No new funds or plan activation have been confirmed/);
});
test('same-tick checkout requests are single-flight and redirect never credits funds', async () => {
  const pending = deferred(); const delegate = state.api;
  state.api = (method, url) => method === 'post' ? pending.promise : delegate(method, url);
  await mount();
  let first;
  await act(async () => { first = hook.startCheckout({ amount: 50 }); void hook.startCheckout({ amount: 50 }); });
  assert.equal(posts().length, 1); assert.equal(hook.busy, true); assert.equal(state.refreshes, 0);
  await act(async () => { pending.resolve({ checkoutId, status: 'OPEN', url: checkoutUrl }); await first; });
  assert.deepEqual(state.redirects, [checkoutUrl]); assert.equal(hook.busy, true); assert.equal(state.refreshes, 0);
});
for (const mutation of ['permissions', 'tenant', 'token', 'demo', 'unmount']) test(`late checkout cannot redirect after ${mutation} changes`, async () => {
  const pending = deferred(); const delegate = state.api;
  state.api = (method, url) => method === 'post' ? pending.promise : delegate(method, url);
  await mount(); let first;
  await act(async () => { first = hook.startCheckout({ amount: 50 }); });
  if (mutation === 'unmount') { await act(async () => mounted.unmount()); mounted = undefined; }
  if (mutation === 'permissions') localStorage.setItem('permissions', '[]');
  if (mutation === 'tenant') localStorage.setItem('tenant', JSON.stringify({ id: 'other-tenant' }));
  if (mutation === 'token') localStorage.setItem('accessToken', 'other-session');
  if (mutation === 'demo') window.location.pathname = '/demo/roof-estimator';
  await act(async () => { pending.resolve({ checkoutId, status: 'OPEN', url: checkoutUrl }); await first; });
  assert.deepEqual(state.redirects, []);
});
test('invalid hosted redirect and provider rejection retain retry key and never report payment', async () => {
  const delegate = state.api;
  state.api = (method, url) => method === 'post' ? { checkoutId, status: 'OPEN', url: 'https://evil.invalid' } : delegate(method, url);
  await mount();
  await act(async () => hook.startCheckout({ amount: 50 }));
  assert.match(hook.error, /untrusted hosted URL/); assert.deepEqual(state.redirects, []); assert.equal(hook.busy, false);
});
for (const marker of ['returned', 'cancelled', 'paid']) test(`URL marker ${marker} cannot confirm payment`, async () => {
  await mount(Harness, { search: `?checkout=${marker}&status=PAID` });
  assert.match(hook.message, /pending verification/);
  assert.equal(state.refreshes, 0);
  assert.equal(state.calls.some(({ url }) => url.startsWith('/stripe/checkouts/')), false);
});
test('pending returns poll boundedly and only a verified PAID result refreshes into confirmed UI', async () => {
  await mount(Harness, { search: `?checkout=returned&checkoutId=${checkoutId}` });
  assert.match(hook.message, /still pending/);
  for (let i = 0; i < 4; i++) await tick();
  assert.equal(state.calls.filter(({ url }) => url.startsWith('/stripe/checkouts/')).length, 5);
  assert.equal(state.timers.size, 0);
  const delegate = state.api;
  state.api = (method, url) => url.startsWith('/stripe/checkouts/') ? checkout('PAID') : delegate(method, url);
  await act(async () => hook.refresh());
  assert.match(hook.message, /Payment confirmed by the server.*Wallet balance.*refreshed/);
});
test('reconciliation and failed account refresh never claim a completed account update', async () => {
  const delegate = state.api;
  state.api = (method, url) => url.startsWith('/stripe/checkouts/') ? { ...checkout('PAID'), reconciliationRequired: true } : delegate(method, url);
  await mount(Harness, { search: `?checkoutId=${checkoutId}` });
  assert.match(hook.message, /needs reconciliation/);
  state.refreshError = new Error('Account read failed');
  await act(async () => hook.refresh());
  assert.match(hook.message, /not yet verified/); assert.match(hook.error, /Account read failed/);
});
test('terminal checkout replay never redirects and retires the matching key after account refresh', async () => {
  const delegate = state.api;
  state.api = (method, url) => url.startsWith('/stripe/checkouts/') ? checkout('PAID') : method === 'post' ? { checkoutId, status: 'PAID', url: null } : delegate(method, url);
  await mount();
  await act(async () => hook.startCheckout({ amount: 50 }));
  assert.deepEqual(state.redirects, []); assert.match(hook.message, /Payment confirmed by the server/); assert.equal(sessionStorage.length, 0);
});

for (const status of ['OPEN', 'PENDING']) test(`${status} with explicit null URL polls until webhook confirmation without redirecting or claiming payment`, async () => {
  const delegate = state.api;
  let verified = false;
  state.api = (method, url) => url.startsWith('/stripe/checkouts/') ? checkout(verified ? 'PAID' : status)
    : method === 'post' ? { checkoutId, status, url: null } : delegate(method, url);
  await mount();
  await act(async () => hook.startCheckout({ amount: 50 }));
  assert.deepEqual(state.redirects, []);
  assert.equal(hook.error, '');
  assert.equal(hook.busy, false);
  assert.match(hook.message, /still pending server confirmation/);
  assert.doesNotMatch(hook.message, /Payment confirmed by the server/);
  assert.equal(state.refreshes, 1);
  assert.equal(sessionStorage.length, 1, 'retain the pending attempt for safe retries');
  verified = true;
  await tick();
  assert.match(hook.message, /Payment confirmed by the server/);
  assert.equal(state.refreshes, 2);
  assert.equal(sessionStorage.length, 0);
});

for (const url of [undefined, '', false, 'https://evil.invalid/pay']) test(`pending checkout still rejects missing or malformed URL ${JSON.stringify(url)}`, async () => {
  const delegate = state.api;
  state.api = (method, path) => method === 'post' ? { checkoutId, status: 'PENDING', ...(url === undefined ? {} : { url }) } : delegate(method, path);
  await mount();
  await act(async () => hook.startCheckout({ amount: 50 }));
  assert.ok(hook.error);
  assert.deepEqual(state.redirects, []);
  assert.equal(state.refreshes, 0);
  assert.equal(state.calls.some(({ url }) => url.startsWith('/stripe/checkouts/')), false);
});

test('expired replay clears its retry key so the next deliberate checkout gets a new reference', async () => {
  const delegate = state.api;
  state.api = (method, url) => url.startsWith('/stripe/checkouts/') ? checkout('EXPIRED')
    : method === 'post' ? { checkoutId, status: 'EXPIRED', url: null } : delegate(method, url);
  await mount();
  await act(async () => hook.startCheckout({ amount: 50 }));
  const expiredKey = posts()[0].config.headers['Idempotency-Key'];
  assert.match(hook.message, /Checkout status: expired/);
  assert.equal(sessionStorage.length, 0);
  assert.deepEqual(state.redirects, []);
  state.api = delegate;
  await act(async () => hook.startCheckout({ amount: 50 }));
  assert.notEqual(posts()[1].config.headers['Idempotency-Key'], expiredKey);
  assert.deepEqual(state.redirects, [checkoutUrl]);
});

test('portal is hosted, single-flight, and does not locally reactivate/cancel a subscription', async () => {
  await mount(Harness, { kind: 'SUBSCRIPTION' });
  await act(async () => { void hook.openPortal(); void hook.openPortal(); });
  assert.equal(posts().length, 1); assert.equal(posts()[0].url, '/stripe/portal'); assert.deepEqual(posts()[0].body, {});
  assert.deepEqual(state.redirects, ['https://billing.stripe.com/p/session/qa']); assert.equal(state.refreshes, 0);
  await act(async () => window.dispatchEvent(new Event('pageshow')));
  assert.equal(state.refreshes, 1); assert.equal(hook.busy, false);
});

test('wallet page redirects to checkout with unchanged displayed balance and no legacy credit call', async () => {
  await mount(RoofEstimator);
  await click(/^\+ Add Funds$/);
  await act(async () => mounted.root.findByProps({ placeholder: 'Enter amount...' }).props.onChange({ target: { value: '50' } }));
  await click(/^Continue to Stripe$/);
  assert.deepEqual(state.redirects, [checkoutUrl]);
  assert.match(text(mounted.toJSON()), /\$100\.00/); assert.doesNotMatch(text(mounted.toJSON()), /\$150\.00|Funds Added/);
  assert.equal(state.legacyCalls.some(({ method }) => method === 'addFunds'), false);
  assert.equal(state.toasts.some(({ title }) => title === 'Funds Added'), false);
});
test('wallet 503 is visible, retains amount, and retry sends the identical idempotency key', async () => {
  const delegate = state.api;
  state.api = (method, url) => { if (method === 'post') throw httpError(503, 'Stripe unavailable. No funds were added.'); return delegate(method, url); };
  await mount(RoofEstimator); await click(/^\+ Add Funds$/);
  await act(async () => mounted.root.findByProps({ placeholder: 'Enter amount...' }).props.onChange({ target: { value: '50' } }));
  await click(/^Continue to Stripe$/); await click(/^Continue to Stripe$/);
  assert.match(text(mounted.root.findByProps({ role: 'alert' })), /No funds were added/);
  assert.equal(mounted.root.findByProps({ placeholder: 'Enter amount...' }).props.value, '50');
  assert.equal(posts()[0].config.headers['Idempotency-Key'], posts()[1].config.headers['Idempotency-Key']);
});
test('settings selected plan opens checkout, never the legacy update/cancel/reactivate endpoints', async () => {
  state.path = '/settings/billing'; window.location.pathname = state.path;
  await mount(SettingsPage);
  await click(/^ProfessionalRoofing plan/);
  await click(/^Continue to Stripe$/);
  assert.equal(posts()[0].url, '/stripe/subscription-checkout');
  assert.deepEqual(posts()[0].body, { planType: 'PROFESSIONAL', billingCycle: 'MONTHLY' });
  assert.deepEqual(state.redirects, [checkoutUrl]);
  assert.equal(state.legacyCalls.some(({ method }) => ['updateBillingSettings', 'cancelBillingSubscription', 'reactivateBillingSubscription'].includes(method)), false);
  assert.equal(state.toasts.some(({ title }) => /Billing updated|activated|cancelled/.test(title)), false);
  assert.match(text(mounted.toJSON()), /Starter Plan/);
});
for (const Component of [RoofEstimator, SettingsPage]) test(`${Component.name} read-only controls cannot checkout or portal`, async () => {
  state.permissions = [];
  state.path = Component === SettingsPage ? '/settings/billing' : '/roof-estimator'; window.location.pathname = state.path;
  await mount(Component);
  assert.equal(mounted.root.findAllByType('button').some((node) => /Continue to Stripe|Add Funds|Manage subscription in Stripe/.test(text(node))), false);
  assert.equal(state.calls.length, 0);
});

for (const Component of [RoofEstimator, SettingsPage]) test(`${Component.name} demo blocks even forced checkout callbacks and never calls Stripe APIs`, async () => {
  state.path = Component === SettingsPage ? '/demo/settings/billing' : '/demo/roof-estimator'; window.location.pathname = state.path;
  await mount(Component);
  if (Component === RoofEstimator) {
    assert.equal(button(/^\+ Add Funds$/).props.disabled, true);
    await click(/^\+ Add Funds$/);
    await act(async () => mounted.root.findByProps({ placeholder: 'Enter amount...' }).props.onChange({ target: { value: '50' } }));
  }
  assert.equal(button(/^Continue to Stripe$/).props.disabled, true);
  await click(/^Continue to Stripe$/);
  assert.deepEqual(state.calls, []); assert.deepEqual(state.redirects, []);
  assert.match(text(mounted.toJSON()), /demo mode/);
});

for (const Component of [RoofEstimator, SettingsPage]) test(`${Component.name} verified return refreshes authoritative data and rejects a late initial read`, async () => {
  const pending = deferred();
  let reads = 0;
  state.path = Component === SettingsPage ? '/settings/billing' : '/roof-estimator'; window.location.pathname = state.path;
  const method = Component === SettingsPage ? 'getBillingSettings' : 'getWallet';
  state.legacyApi = { [method]: () => ++reads === 1 ? pending.promise : Component === SettingsPage ? billingFixture('PROFESSIONAL') : { balance: 150, currency: 'CAD' } };
  await mount(Component);
  const delegate = state.api;
  state.api = (method, url) => url.startsWith('/stripe/checkouts/') ? checkout('PAID', Component === SettingsPage ? 'SUBSCRIPTION' : 'WALLET') : delegate(method, url);
  state.search = `?checkout=returned&checkoutId=${checkoutId}`;
  await act(async () => mounted.update(React.createElement(Component)));
  await act(async () => pending.resolve(Component === SettingsPage ? billingFixture() : { balance: 100, currency: 'CAD' }));
  assert.ok(reads >= 2);
  assert.match(text(mounted.toJSON()), /Payment confirmed by the server/);
  assert.match(text(mounted.toJSON()), Component === SettingsPage ? /Professional Plan/ : /\$150\.00/);
  if (Component === SettingsPage) assert.doesNotMatch(text(mounted.toJSON()), /Starter Plan/);
  assert.equal(posts().length, 0);
});

test('subscription retry key is stable per plan and cadence and isolated by workspace', () => {
  const input = { planType: 'PROFESSIONAL', billingCycle: 'MONTHLY' };
  const first = service.getCheckoutRetryKey('SUBSCRIPTION', input);
  assert.equal(service.getCheckoutRetryKey('SUBSCRIPTION', input), first);
  assert.notEqual(service.getCheckoutRetryKey('SUBSCRIPTION', { ...input, billingCycle: 'YEARLY' }), first);
  localStorage.setItem('tenant', JSON.stringify({ id: 'tenant-2' }));
  assert.notEqual(service.getCheckoutRetryKey('SUBSCRIPTION', input), first);
});

test('missing session storage fails before POST instead of losing the retry identity', async () => {
  sessionStorage.setItem = () => { throw new Error('Storage unavailable'); };
  await mount();
  await act(async () => hook.startCheckout({ amount: 50 }));
  assert.equal(posts().length, 0); assert.match(hook.error, /Storage unavailable/);
});

test('invalid checkout IDs and wrong-kind status do not refresh account or claim payment', async () => {
  await mount(Harness, { search: '?checkoutId=not-a-checkout&checkout=returned' });
  assert.match(hook.error, /Invalid checkout reference/); assert.equal(state.refreshes, 0);
  const delegate = state.api;
  state.api = (method, url) => url.startsWith('/stripe/checkouts/') ? checkout('PAID', 'SUBSCRIPTION') : delegate(method, url);
  await act(async () => mounted.update(React.createElement(Harness, { search: `?checkoutId=${checkoutId}` })));
  assert.match(hook.error, /different billing workflow/); assert.equal(state.refreshes, 0);
});

test('portal 409 preserves subscription and advertises no local cancellation/reactivation', async () => {
  state.path = '/settings/billing'; window.location.pathname = state.path;
  state.billing.hasSubscription = true;
  const delegate = state.api;
  state.api = (method, url) => { if (url === '/stripe/portal') throw httpError(409, 'No Stripe-linked subscription'); return delegate(method, url); };
  await mount(SettingsPage);
  await click(/^Manage subscription in Stripe$/);
  assert.match(text(mounted.root.findByProps({ role: 'alert' })), /No Stripe-linked subscription.*not changed/);
  assert.deepEqual(state.redirects, []);
  assert.equal(state.toasts.length, 0);
});
