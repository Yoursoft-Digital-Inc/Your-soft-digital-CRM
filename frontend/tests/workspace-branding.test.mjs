import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

const mocks = {
  '@/features/settings/services/settings-service': 'export const getCompanyProfile = () => globalThis.brandingTest.getCompanyProfile();',
  '@/services/api/config': 'export const API_ORIGIN = "https://api.example.test";',
  '@/hooks/use-toast': 'export const toast = () => {};',
  'react-router-dom': 'export const useLocation = () => ({ pathname: window.location.pathname });',
};
const result = await build({
  absWorkingDir: fileURLToPath(new URL('../', import.meta.url)),
  stdin: { contents: `export * from './src/features/settings/context/workspace-branding';
    export * from './src/features/auth/lib/auth-storage';`, resolveDir: fileURLToPath(new URL('../', import.meta.url)) },
  bundle: true, write: false, format: 'cjs', platform: 'node', target: 'node20',
  tsconfig: 'tsconfig.app.json', external: ['react', 'react/jsx-runtime'],
  plugins: [{ name: 'branding-mocks', setup(builder) {
    builder.onResolve({ filter: /.*/ }, ({ path }) => path in mocks ? { path, namespace: 'mock' } : undefined);
    builder.onLoad({ filter: /.*/, namespace: 'mock' }, ({ path }) => ({ contents: mocks[path], loader: 'js' }));
  } }],
});
const module = { exports: {} };
new Function('require', 'module', 'exports', result.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
const { WorkspaceBrandingProvider, useWorkspaceBranding, pushWorkspaceBranding, clearWorkspaceBranding,
  AUTH_ACCESS_UPDATED_EVENT, setAuthSession, clearAuthSession, updateStoredAccessContext } = module.exports;
const originals = Object.fromEntries(['window', 'localStorage', 'fetch', 'CustomEvent', 'brandingTest']
  .map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
let mounted, context, state;

function deferred() {
  let resolve, reject;
  const promise = new Promise((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}
function Probe() { context = useWorkspaceBranding(); return null; }
const tree = () => React.createElement(WorkspaceBrandingProvider, null, React.createElement(Probe));
async function mount() { await act(async () => { mounted = TestRenderer.create(tree()); }); }
async function navigate(pathname) {
  window.location.pathname = pathname;
  await act(async () => mounted.update(tree()));
}
function session(id) {
  return { accessToken: `synthetic-${id}`, user: { id: `user-${id}` }, tenant: { id, name: `Tenant ${id}` } };
}
async function login(id) { await act(async () => setAuthSession(session(id))); }
async function complete(index, companyName, extra = {}) {
  await act(async () => state.calls[index].resolve({ companyName, ...extra }));
}
const cache = () => JSON.parse(localStorage.getItem('workspaceBranding'));
const tenant = () => JSON.parse(localStorage.getItem('tenant'));
async function storageEvent(key, storageArea = localStorage) {
  const event = new Event('storage');
  Object.assign(event, { key, storageArea });
  await act(async () => window.dispatchEvent(event));
}

beforeEach(() => {
  mounted = context = undefined;
  const values = new Map();
  globalThis.localStorage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key),
    clear: () => values.clear(),
  };
  globalThis.window = new EventTarget();
  window.localStorage = localStorage;
  window.location = { pathname: '/dashboard' };
  globalThis.CustomEvent = class extends Event {
    constructor(type, options) { super(type); this.detail = options?.detail; }
  };
  globalThis.fetch = () => { throw new Error('Network is forbidden in branding tests'); };
  state = globalThis.brandingTest = {
    calls: [],
    getCompanyProfile() {
      const call = { ...deferred(), tenant: tenant()?.id };
      this.calls.push(call);
      return call.promise;
    },
  };
});

afterEach(async () => {
  if (mounted) await act(async () => mounted.unmount());
  for (const [key, descriptor] of Object.entries(originals)) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else delete globalThis[key];
  }
});

test('guest mount discards stale branding and login refreshes without a reload', async () => {
  localStorage.setItem('tenant', JSON.stringify({ id: 'old', name: 'Old company' }));
  localStorage.setItem('workspaceBranding', JSON.stringify({ tenantId: 'old', branding: { companyName: 'Old company' } }));
  await mount();
  assert.equal(context.branding, null);
  assert.equal(cache(), null);
  assert.equal(state.calls.length, 0);
  await login('a');
  assert.equal(context.branding.companyName, 'Tenant a');
  assert.equal(state.calls.length, 1);
  await complete(0, 'Company A', { logoUrl: '/uploads/a/logo.png' });
  assert.equal(context.branding.companyName, 'Company A');
  assert.equal(context.branding.logoUrl, 'https://api.example.test/uploads/a/logo.png');
  assert.equal(cache().tenantId, 'a');
  assert.equal(tenant().name, 'Company A');
  assert.equal(tenant().logo, '/uploads/a/logo.png');
});

for (const outcome of ['resolve', 'reject']) {
  test(`late old-tenant ${outcome} cannot replace new-tenant branding or storage`, async () => {
    await login('a'); await mount();
    await login('b');
    assert.equal(context.branding.companyName, 'Tenant b');
    await complete(1, 'Company B');
    await act(async () => state.calls[0][outcome](outcome === 'resolve' ? { companyName: 'Late A' } : new Error('Synthetic failure')));
    assert.equal(context.branding.companyName, 'Company B');
    assert.equal(cache().tenantId, 'b');
    assert.equal(cache().branding.companyName, 'Company B');
    assert.equal(tenant().name, 'Company B');
  });
}

test('logout immediately clears branding and late responses cannot restore it', async () => {
  await login('a'); await mount();
  await act(async () => clearAuthSession());
  assert.equal(context.branding, null);
  assert.equal(state.calls.length, 1);
  await complete(0, 'Late company');
  assert.equal(context.branding, null);
  assert.equal(cache(), null);
  assert.equal(tenant(), null);
});

test('cross-tab auth and clear events refresh or reset; unrelated storage is ignored', async () => {
  await mount();
  localStorage.setItem('accessToken', 'synthetic-a');
  localStorage.setItem('tenant', JSON.stringify({ id: 'a', name: 'Tenant a' }));
  await storageEvent('accessToken');
  assert.equal(context.branding.companyName, 'Tenant a');
  await complete(0, 'Company A');
  await storageEvent('unrelated');
  await storageEvent('tenant', {});
  assert.equal(state.calls.length, 1);
  localStorage.setItem('accessToken', 'synthetic-b');
  localStorage.setItem('tenant', JSON.stringify({ id: 'b', name: 'Tenant b' }));
  await storageEvent('tenant');
  assert.equal(context.branding.companyName, 'Tenant b');
  localStorage.clear();
  await storageEvent(null);
  assert.equal(context.branding, null);
  await complete(1, 'Late B');
  assert.equal(context.branding, null);
  assert.equal(cache(), null);
});

test('updated access context refreshes branding and only the newest same-scope request wins', async () => {
  await login('a'); await mount();
  await act(async () => updateStoredAccessContext({ tenant: { id: 'a', name: 'New fallback' } }));
  assert.equal(context.branding.companyName, 'New fallback');
  await complete(1, 'Newest profile');
  await complete(0, 'Older profile');
  assert.equal(context.branding.companyName, 'Newest profile');
  assert.equal(cache().branding.companyName, 'Newest profile');
});

test('token changes invalidate pending requests even before their storage event arrives', async () => {
  await login('a'); await mount();
  localStorage.setItem('accessToken', 'replacement-token');
  await complete(0, 'Old session response');
  assert.equal(cache(), null);
  assert.equal(tenant().name, 'Tenant a');
  await storageEvent('accessToken');
  await complete(1, 'Current session');
  assert.equal(context.branding.companyName, 'Current session');
});

test('manual profile updates supersede pending refresh; old-tenant callbacks cannot write', async () => {
  await login('a'); await mount();
  const oldUpdate = context.updateBranding;
  await act(async () => context.updateBranding({ companyName: 'Saved manually' }));
  await complete(0, 'Stale profile');
  assert.equal(context.branding.companyName, 'Saved manually');
  await login('b');
  await act(async () => assert.equal(oldUpdate({ companyName: 'Wrong tenant' }), null));
  assert.equal(context.branding.companyName, 'Tenant b');
  assert.equal(tenant().name, 'Tenant b');
  await complete(1, 'Company B');
  assert.equal(cache().tenantId, 'b');
});

test('unmounted provider does not persist a late profile response or react to auth events', async () => {
  await login('a'); await mount();
  await act(async () => mounted.unmount()); mounted = undefined;
  await complete(0, 'Late profile');
  await login('b');
  assert.equal(state.calls.length, 1);
  assert.equal(cache(), null);
  assert.equal(tenant().name, 'Tenant b');
});

for (const storedTenantId of [undefined, 'another-tenant']) {
  test(`cache with ${storedTenantId ? 'mismatched' : 'missing'} tenant identity is not displayed`, async () => {
    await login('a');
    localStorage.setItem('workspaceBranding', JSON.stringify({ tenantId: storedTenantId, branding: { companyName: 'Wrong cached profile' } }));
    await mount();
    assert.equal(context.branding.companyName, 'Tenant a');
    await act(async () => state.calls[0].reject(new Error('Synthetic failure')));
    assert.equal(context.branding.companyName, 'Tenant a');
  });
}

test('branding events read tenant-scoped storage instead of trusting stale event details', async () => {
  await login('a'); await mount();
  await complete(0, 'Company A');
  localStorage.setItem('workspaceBranding', JSON.stringify({ tenantId: 'b', branding: { companyName: 'Wrong company' } }));
  await act(async () => window.dispatchEvent(new CustomEvent('workspace-branding-updated', { detail: { companyName: 'Stale detail' } })));
  assert.equal(context.branding.companyName, 'Company A');
  localStorage.setItem('workspaceBranding', JSON.stringify({ tenantId: 'a', branding: { companyName: 'Cross-tab company' } }));
  await storageEvent('workspaceBranding');
  assert.equal(context.branding.companyName, 'Cross-tab company');
  assert.equal(state.calls.length, 1);
});

test('demo never fetches or mutates real branding, including events and explicit updates', async () => {
  await login('a');
  localStorage.setItem('workspaceBranding', JSON.stringify({ tenantId: 'a', branding: { companyName: 'Real company' } }));
  const originalCache = localStorage.getItem('workspaceBranding');
  const originalTenant = localStorage.getItem('tenant');
  window.location.pathname = '/demo/dashboard';
  await mount();
  await act(async () => window.dispatchEvent(new Event(AUTH_ACCESS_UPDATED_EVENT)));
  await storageEvent('tenant');
  await act(async () => {
    await context.refreshBranding();
    assert.equal(context.updateBranding({ companyName: 'Demo company' }), null);
    assert.equal(pushWorkspaceBranding({ companyName: 'Demo company' }), null);
    clearWorkspaceBranding();
  });
  assert.equal(context.branding, null);
  assert.equal(state.calls.length, 0);
  assert.equal(localStorage.getItem('workspaceBranding'), originalCache);
  assert.equal(localStorage.getItem('tenant'), originalTenant);
  await navigate('/dashboard');
  assert.equal(context.branding.companyName, 'Real company');
  assert.equal(state.calls.length, 1);
  await complete(0, 'Fresh real company');
  assert.equal(context.branding.companyName, 'Fresh real company');
});

test('entering demo invalidates in-flight real profiles while retaining real storage', async () => {
  await login('a'); await mount();
  const originalTenant = localStorage.getItem('tenant');
  await navigate('/demo');
  assert.equal(context.branding, null);
  await complete(0, 'Late real company');
  assert.equal(context.branding, null);
  assert.equal(cache(), null);
  assert.equal(localStorage.getItem('tenant'), originalTenant);
  await navigate('/dashboard');
  assert.equal(state.calls.length, 2);
});
