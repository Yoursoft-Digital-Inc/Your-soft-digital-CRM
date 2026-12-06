import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

function setup({ path = '/dashboard', reject = false, refresh = true } = {}) {
  const values = new Map(Object.entries({ accessToken: 'test-access', token: 'test-access', user: '{}', employee: '{}', tenant: '{}', permissions: '[]', enabledFeatures: '[]', availableFeatures: '[]', onboardingCompleted: 'true', onboardingData: '{}', workspaceBranding: '{}', ...(refresh ? { refreshToken: 'test-refresh' } : {}) }));
  const events = [], requests = [], redirects = [];
  const localStorage = { getItem: key => values.get(key) ?? null, removeItem: key => values.delete(key) };
  const window = { dispatchEvent: event => events.push(event.type), location: { pathname: path, replace: url => redirects.push(url) } };
  const evaluate = (file, stubs = {}) => {
    const source = readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
    const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021, esModuleInterop: true } }).outputText;
    const module = { exports: {} };
    new Function('require', 'module', 'exports', 'localStorage', 'window', code)(name => {
      assert.ok(name in stubs, `Unexpected dependency ${name}`);
      return stubs[name];
    }, module, module.exports, localStorage, window);
    return module.exports;
  };
  const storage = evaluate('features/auth/lib/auth-storage.ts');
  const service = evaluate('features/auth/services/auth-service.ts', {
    '@/lib/axios': { post: async (...args) => { requests.push(args); assert.equal(storage.getAccessToken(), null); if (reject) throw new Error('offline'); } },
    '@/services/api': {},
    '../lib/auth-storage': storage,
    '@/features/demo/demo-safety': { isDemoPath: value => value === '/demo' || value.startsWith('/demo/') },
  });
  return { logout: service.logout, values, events, requests, redirects };
}

test('logout clears every session key before revoking and returns to login', async () => {
  const state = setup();
  await state.logout();
  assert.equal(state.values.size, 0);
  assert.deepEqual(state.requests, [['/auth/logout', { refreshToken: 'test-refresh' }, { timeout: 5000 }]]);
  assert.deepEqual(state.redirects, ['/login']);
  assert.deepEqual(state.events, ['zodo:auth-access-updated']);
});

test('offline revocation cannot retain a signed-in browser', async () => {
  const state = setup({ reject: true });
  await state.logout();
  assert.equal(state.values.size, 0);
  assert.deepEqual(state.redirects, ['/login']);
});

test('legacy access-only sessions are cleared without an invalid revoke request', async () => {
  const state = setup({ refresh: false });
  await state.logout();
  assert.equal(state.values.size, 0);
  assert.equal(state.requests.length, 0);
  assert.deepEqual(state.redirects, ['/login']);
});

test('leaving demo never signs out a real workspace or calls an auth endpoint', async () => {
  const state = setup({ path: '/demo/leads' });
  const before = [...state.values];
  await state.logout();
  assert.deepEqual([...state.values], before);
  assert.equal(state.requests.length, 0);
  assert.deepEqual(state.redirects, ['/']);
});
