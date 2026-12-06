import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
async function compile(entry) {
  const result = await build({ absWorkingDir: fileURLToPath(new URL('../', import.meta.url)), entryPoints: [entry], bundle: true, write: false, format: 'cjs', platform: 'node', target: 'node20' });
  const module = { exports: {} };
  new Function('require', 'module', 'exports', result.outputFiles[0].text)(require, module, module.exports);
  return module.exports;
}
const { SessionMonitor } = await compile('src/features/auth/lib/session-monitor.ts');
const { parseAuthSessionResponse } = await compile('src/features/auth/lib/auth-session-response.ts');
const unauthorized = () => ({ response: { status: 401 } });
function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
function setup() {
  const shared = { now: 0, token: 'session-a', deadline: 300_000, reads: 0, renewals: 0 };
  function tab(overrides = {}) {
    const events = { statuses: [], locks: [], logouts: 0 };
    const monitor = new SessionMonitor({
      token: shared.token, currentToken: () => shared.token, now: () => shared.now,
      readStatus: async () => {
        shared.reads++;
        if (shared.now >= shared.deadline) throw unauthorized();
        return { active: true, warning: false, logoutAt: null, expiresAt: new Date(shared.deadline).toISOString() };
      },
      renewActivity: async () => {
        shared.renewals++;
        if (shared.now >= shared.deadline) throw unauthorized();
        shared.deadline = shared.now + 300_000;
        return { expiresAt: new Date(shared.deadline).toISOString() };
      },
      onStatus: (status) => events.statuses.push(status),
      onLocked: (locked) => events.locks.push(locked),
      onLogout: () => events.logouts++,
      ...overrides,
    });
    return { monitor, events };
  }
  return { shared, tab };
}

test('a hidden tab with an old deadline does not log out a session renewed by another tab', async () => {
  const { shared, tab } = setup();
  const active = tab(), hidden = tab();
  await active.monitor.check(); await hidden.monitor.check();
  shared.now = 240_000;
  await active.monitor.activity();
  shared.now = 301_000;
  await hidden.monitor.tick(false);
  assert.equal(hidden.events.logouts, 0);
  assert.equal(hidden.events.statuses.at(-1).expiresAt, new Date(540_000).toISOString());
  assert.equal(hidden.events.locks.at(-1), false);
  assert.equal(shared.renewals, 1);
});

test('idle polls do not renew and server-confirmed expiry signs out visible and hidden tabs', async () => {
  const { shared, tab } = setup();
  const visible = tab(), hidden = tab();
  await visible.monitor.check(); await hidden.monitor.check();
  for (shared.now = 5000; shared.now < 300_000; shared.now += 5000) await visible.monitor.tick(true);
  await visible.monitor.tick(true); await hidden.monitor.tick(false);
  assert.equal(shared.renewals, 0);
  assert.equal(visible.events.logouts, 1);
  assert.equal(hidden.events.logouts, 1);
});

test('offline expiry locks cached content without destroying another tab session, then recovers', async () => {
  const { shared, tab } = setup();
  let offline = false;
  const view = tab({ readStatus: async () => {
    if (offline) throw new Error('offline');
    return { active: true, warning: false, logoutAt: null, expiresAt: new Date(shared.deadline).toISOString() };
  } });
  await view.monitor.check();
  offline = true; shared.now = 301_000;
  await view.monitor.tick(false);
  assert.equal(view.events.logouts, 0);
  assert.equal(view.events.locks.at(-1), true);
  offline = false; shared.deadline = 600_000;
  await view.monitor.check();
  assert.equal(view.events.locks.at(-1), false);
});

test('token replacement and disposal ignore delayed failures from the old session', async () => {
  for (const mode of ['replace', 'stop']) {
    const { shared, tab } = setup();
    const response = deferred();
    const view = tab({ readStatus: () => response.promise });
    const checking = view.monitor.check();
    if (mode === 'replace') shared.token = 'session-b'; else view.monitor.stop();
    response.reject(unauthorized()); await checking;
    assert.equal(view.events.logouts, 0);
    assert.equal(view.events.statuses.length, 0);
  }
});

test('a delayed pre-activity status response cannot overwrite a successful renewal', async () => {
  const { shared, tab } = setup();
  const response = deferred();
  const view = tab({ readStatus: () => response.promise });
  const checking = view.monitor.check();
  shared.now = 240_000;
  await view.monitor.activity();
  response.resolve({ active: false, warning: false, logoutAt: null, expiresAt: new Date(300_000).toISOString() });
  await checking;
  assert.equal(view.events.logouts, 0);
  assert.equal(view.events.statuses.length, 0);
});

test('checks deduplicate and activity is throttled without timer-driven renewal', async () => {
  const { shared, tab } = setup();
  const response = deferred();
  let reads = 0;
  const view = tab({ readStatus: () => { reads++; return response.promise; } });
  const first = view.monitor.check(), second = view.monitor.check();
  response.resolve({ active: true, warning: false, logoutAt: null, expiresAt: new Date(300_000).toISOString() });
  await Promise.all([first, second]);
  assert.equal(reads, 1);
  await view.monitor.activity(); await view.monitor.activity();
  assert.equal(shared.renewals, 1);
  shared.now = 30_000; await view.monitor.activity();
  assert.equal(shared.renewals, 2);
});

test('takeover deadline is checked in a hidden tab even when activity extends idle expiry', async () => {
  const { shared, tab } = setup();
  const view = tab({ readStatus: async () => {
    if (shared.now >= 30_000) throw unauthorized();
    return { active: true, warning: true, logoutAt: new Date(30_000).toISOString(), expiresAt: new Date(300_000).toISOString() };
  } });
  await view.monitor.check();
  shared.now = 10_000; await view.monitor.activity();
  shared.now = 30_000; await view.monitor.tick(false);
  assert.equal(view.events.logouts, 1);
});

test('an expired activity request logs out instead of extending locally', async () => {
  const { shared, tab } = setup();
  const view = tab(); await view.monitor.check();
  shared.now = 301_000; await view.monitor.activity();
  assert.equal(view.events.logouts, 1);
  assert.equal(shared.deadline, 300_000);
});

test('login response parsing validates tokens and user shape before storing credentials', () => {
  const response = { success: true, data: { tokens: { accessToken: 'access', refreshToken: 'refresh' }, user: { firstName: 'Staff' }, permissions: ['settings.update'] } };
  assert.deepEqual(parseAuthSessionResponse(response), { accessToken: 'access', refreshToken: 'refresh', user: { firstName: 'Staff' }, employee: undefined, tenant: undefined, permissions: ['settings.update'] });
  for (const invalid of [ { success: true, data: {} }, { ...response, success: false }, { ...response, data: { ...response.data, tokens: { accessToken: 123 } } }, { ...response, data: { ...response.data, user: 'untrusted' } } ]) {
    assert.throws(() => parseAuthSessionResponse(invalid));
  }
});
