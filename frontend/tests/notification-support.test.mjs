import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

const require = createRequire(import.meta.url);
const frontend = fileURLToPath(new URL('../', import.meta.url));
const serviceMocks = {
  '@/features/notifications': `
    export const getNotifications = (...args) => globalThis.notificationTest.api('list', ...args);
    export const markAllAsRead = (...args) => globalThis.notificationTest.api('readAll', ...args);
    export const markNotificationAsRead = (...args) => globalThis.notificationTest.api('read', ...args);
  `,
  '@/features/settings/services/settings-service': `
    export const getNotificationSettings = (...args) => globalThis.notificationTest.api('settings', ...args);
  `,
  'react-router-dom': `
    export const useLocation = () => ({ pathname: globalThis.notificationTest.path });
    export const useNavigate = () => globalThis.notificationTest.navigate;
  `,
  '@/components/ui/use-toast': `export const useToast = () => ({ toast: globalThis.notificationTest.toast });`,
};

async function compile(entry) {
  const result = await build({
    absWorkingDir: frontend, entryPoints: [entry], bundle: true, write: false,
    format: 'cjs', platform: 'node', target: 'node20', tsconfig: 'tsconfig.app.json',
    external: ['react', 'react/jsx-runtime'],
    plugins: [{ name: 'mock-only-services', setup(builder) {
      builder.onResolve({ filter: /.*/ }, ({ path }) => path in serviceMocks ? { path, namespace: 'mock' } : undefined);
      builder.onLoad({ filter: /.*/, namespace: 'mock' }, ({ path }) => ({ contents: serviceMocks[path], loader: 'js' }));
    } }],
  });
  return () => {
    const module = { exports: {} };
    new Function('require', 'module', 'exports', result.outputFiles[0].text)(require, module, module.exports);
    return module.exports;
  };
}

const loadProvider = await compile('src/features/notifications/context/notification-provider.tsx');
const loadSound = await compile('src/features/notifications/lib/notification-sound.ts');
const loadPreferences = await compile('src/features/settings/lib/notification-preferences.ts');
const defaults = { emailNotifications: true, pushNotifications: true, desktopNotifications: false, notificationSound: true, weeklyDigest: true, productUpdates: false };
const originalGlobals = Object.fromEntries(['window', 'localStorage', 'CustomEvent', 'Notification', 'notificationTest'].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
let mounted;
let contexts;
let store;
let timers;
let desktopNotifications;

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
function notification(id, isRead = false) {
  return { id, isRead, title: id, message: 'Mock only', type: 'message', createdAt: '2026-09-19T10:00:00Z' };
}
function login(user = 'user-a', tenant = 'tenant-a') {
  localStorage.setItem('accessToken', 'mock-only-token');
  localStorage.setItem('user', JSON.stringify({ id: user }));
  localStorage.setItem('tenant', JSON.stringify({ id: tenant }));
  localStorage.setItem('permissions', JSON.stringify(['notifications.view']));
}
function soundKey(user = 'user-a', tenant = 'tenant-a') { return `zodo:notification-sound:${tenant}:${user}`; }
function audioStarts() { return contexts.flatMap((context) => context.oscillators).reduce((sum, oscillator) => sum + oscillator.starts.length, 0); }

beforeEach(() => {
  contexts = [];
  store = new Map();
  timers = new Map();
  desktopNotifications = [];
  mounted = undefined;
  const target = new EventTarget();
  target.setInterval = (callback) => { const id = Symbol(); timers.set(id, callback); return id; };
  target.clearInterval = (id) => timers.delete(id);
  target.focus = () => {};
  target.open = () => {};
  target.AudioContext = class {
    state = 'suspended'; currentTime = 10; destination = {}; oscillators = []; gains = []; resumes = 0;
    constructor() { contexts.push(this); }
    async resume() { this.resumes++; if (this.rejectResume) throw new Error('Autoplay denied'); this.state = 'running'; }
    createGain() {
      const node = { disconnected: false, gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, disconnect() { this.disconnected = true; } };
      this.gains.push(node); return node;
    }
    createOscillator() {
      const node = { starts: [], stops: [], disconnected: false, frequency: { setValueAtTime() {} }, connect() {}, start(at) { this.starts.push(at); }, stop(at) { this.stops.push(at); }, disconnect() { this.disconnected = true; } };
      this.oscillators.push(node); return node;
    }
  };
  globalThis.window = target;
  globalThis.localStorage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, String(value)), removeItem: (key) => store.delete(key) };
  globalThis.CustomEvent = class extends Event { constructor(type, options) { super(type); this.detail = options?.detail; } };
  globalThis.Notification = class {
    static permission = 'denied';
    constructor(title, options) { this.title = title; this.options = options; desktopNotifications.push(this); }
    close() {}
  };
  target.Notification = globalThis.Notification;
  globalThis.notificationTest = {
    path: '/chats', calls: [], items: [notification('baseline')], navigate() {}, toast() {},
    api(name, ...args) {
      this.calls.push({ name, args });
      if (this.handlers?.[name]) return this.handlers[name](...args);
      if (name === 'list') return Promise.resolve([...this.items]);
      if (name === 'settings') return Promise.resolve({ ...defaults });
      return Promise.resolve();
    },
  };
  login();
});

afterEach(async () => {
  if (mounted) await act(async () => mounted.unmount());
  for (const [key, descriptor] of Object.entries(originalGlobals)) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else delete globalThis[key];
  }
});

async function mountProvider() {
  const { NotificationProvider, useNotifications } = loadProvider();
  const observed = { mounts: 0, unmounts: 0 };
  function Consumer() {
    observed.value = useNotifications();
    React.useEffect(() => { observed.mounts++; return () => observed.unmounts++; }, []);
    return null;
  }
  const tree = () => React.createElement(NotificationProvider, null, React.createElement(Consumer));
  await act(async () => { mounted = TestRenderer.create(tree()); });
  observed.rerender = async () => { await act(async () => mounted.update(tree())); };
  observed.refresh = async () => { await act(async () => observed.value.refresh(true)); };
  observed.gesture = async (type = 'pointerdown') => { await act(async () => window.dispatchEvent(new Event(type))); };
  return observed;
}

for (const role of ['Staff', 'Admin', 'Owner']) {
  test(`notification polling requires notifications.view for ${role}, with no role-label bypass`, async () => {
    localStorage.setItem('employee', JSON.stringify({ role: { name: role } }));
    localStorage.setItem('permissions', JSON.stringify(['support.view']));
    const provider = await mountProvider();
    assert.equal(provider.value.canView, false);
    await provider.refresh();
    assert.deepEqual(notificationTest.calls, []);
    assert.equal(timers.size, 0);
  });
}

test('notification access revocation stops polling, clears state and ignores late responses', async () => {
  const provider = await mountProvider();
  assert.equal(provider.value.canView, true);
  const old = deferred(); notificationTest.handlers = { list: () => old.promise };
  let request;
  await act(async () => { request = provider.value.refresh(true); });
  localStorage.setItem('permissions', '[]');
  await act(async () => window.dispatchEvent(new Event('zodo:auth-access-updated')));
  assert.equal(provider.value.canView, false);
  assert.equal(timers.size, 0);
  const calls = notificationTest.calls.length;
  await act(async () => { old.resolve([notification('private')]); await request; });
  await provider.refresh();
  assert.deepEqual(provider.value.notifications, []);
  assert.equal(notificationTest.calls.length, calls);
  notificationTest.handlers = {};
  localStorage.setItem('permissions', '["notifications.view"]');
  await act(async () => window.dispatchEvent(new Event('zodo:auth-access-updated')));
  assert.equal(provider.value.canView, true);
  assert.equal(timers.size, 1);
});

test('notification polling follows feature access changes as well as permissions', async () => {
  localStorage.setItem('availableFeatures', '["support"]');
  const provider = await mountProvider();
  assert.equal(provider.value.canView, false);
  assert.deepEqual(notificationTest.calls, []);
  localStorage.setItem('availableFeatures', '["support","letterbox"]');
  await act(async () => window.dispatchEvent(new Event('enabledFeatures:change')));
  assert.equal(provider.value.canView, true);
  assert.equal(timers.size, 1);
  localStorage.setItem('availableFeatures', '[]');
  await act(async () => window.dispatchEvent(new Event('enabledFeatures:change')));
  assert.equal(provider.value.canView, false);
  assert.equal(timers.size, 0);
});

test('archived notifications stay out of the bell and unarchiving does not announce old history', async () => {
  notificationTest.items = [{ ...notification('archived'), archived: true }];
  const provider = await mountProvider();
  await provider.gesture();
  assert.deepEqual(provider.value.notifications, []);
  notificationTest.items = [notification('archived')];
  await act(async () => window.dispatchEvent(new Event('zodo:notifications-changed')));
  assert.deepEqual(provider.value.notifications.map(item => item.id), ['archived']);
  assert.equal(audioStarts(), 0);
  notificationTest.items = [{ ...notification('archived'), archived: true }];
  await act(async () => window.dispatchEvent(new Event('zodo:notifications-changed')));
  assert.deepEqual(provider.value.notifications, []);
});

test('a mutation during an old poll fetches confirmed state after that poll settles', async () => {
  const provider = await mountProvider();
  const old = deferred();
  notificationTest.handlers = { list: () => old.promise };
  let request;
  await act(async () => { request = provider.value.refresh(true); });
  await act(async () => window.dispatchEvent(new Event('zodo:notifications-changed')));
  notificationTest.handlers = {};
  notificationTest.items = [{ ...notification('baseline'), archived: true }];
  await act(async () => { old.resolve([notification('baseline')]); await request; });
  assert.deepEqual(provider.value.notifications, []);
});

test('a queued mutation refresh cannot restart provider polling after entering demo', async () => {
  const provider = await mountProvider();
  const old = deferred();
  notificationTest.handlers = { list: () => old.promise };
  let request;
  await act(async () => { request = provider.value.refresh(true); });
  await act(async () => window.dispatchEvent(new Event('zodo:notifications-changed')));
  notificationTest.path = '/demo/notifications';
  await provider.rerender();
  const calls = notificationTest.calls.length;
  await act(async () => { old.resolve([notification('baseline')]); await request; });
  assert.equal(notificationTest.calls.length, calls);
  assert.deepEqual(provider.value.notifications, []);
});

test('TK-0102 sound does not allocate or queue audio before gesture unlock', async () => {
  const sound = loadSound();
  assert.equal(sound.playNotificationSound(), false);
  assert.equal(contexts.length, 0);
  await sound.unlockNotificationAudio();
  assert.equal(audioStarts(), 0);
  assert.equal(sound.playNotificationSound(), true);
  assert.equal(audioStarts(), 2);
  assert.deepEqual(contexts[0].oscillators.map((item) => item.starts[0]), [10, 10.09]);
  contexts[0].oscillators.forEach((item) => item.onended());
  assert.ok(contexts[0].oscillators.every((item) => item.disconnected));
  assert.ok(contexts[0].gains[0].disconnected);
});

test('TK-0102 rejected resume is caught and retried; closed contexts are replaced', async () => {
  const sound = loadSound();
  await sound.unlockNotificationAudio();
  const context = contexts[0];
  context.state = 'suspended'; context.rejectResume = true;
  await assert.doesNotReject(sound.unlockNotificationAudio());
  assert.equal(sound.playNotificationSound(), false);
  context.rejectResume = false;
  await sound.unlockNotificationAudio();
  assert.equal(sound.playNotificationSound(), true);
  context.state = 'closed';
  await sound.unlockNotificationAudio();
  assert.equal(contexts.length, 2);
});

test('TK-0102 unsupported AudioContext is harmless', async () => {
  delete window.AudioContext;
  const sound = loadSound();
  await assert.doesNotReject(sound.unlockNotificationAudio());
  assert.equal(sound.playNotificationSound(), false);
});

test('TK-0102 pending resume never queues an oscillator before the context is running', async () => {
  const sound = loadSound();
  await sound.unlockNotificationAudio();
  const pending = deferred();
  contexts[0].state = 'suspended';
  contexts[0].resume = () => pending.promise;
  const unlocking = sound.unlockNotificationAudio();
  assert.equal(sound.playNotificationSound(), false);
  contexts[0].state = 'running';
  pending.resolve();
  await unlocking;
  assert.equal(audioStarts(), 0);
});

test('TK-0102 provider silences initial history, dedupes batches and ignores read arrivals', async () => {
  const provider = await mountProvider();
  assert.equal(provider.value.notifications.length, 1);
  assert.equal(audioStarts(), 0);
  await provider.gesture();
  notificationTest.items.unshift(notification('new-1'), notification('new-2'), notification('already-read', true));
  await provider.refresh();
  assert.equal(audioStarts(), 2, 'one two-tone chime per batch');
  await provider.refresh();
  assert.equal(audioStarts(), 2);
  notificationTest.items.unshift(notification('another-read', true));
  await provider.refresh();
  assert.equal(audioStarts(), 2);
});

test('TK-0102 blocked arrivals do not play later on unlock', async () => {
  const provider = await mountProvider();
  notificationTest.items.unshift(notification('blocked'));
  await provider.refresh();
  await provider.gesture('keydown');
  await provider.refresh();
  assert.equal(audioStarts(), 0);
  notificationTest.items.unshift(notification('after-unlock'));
  await provider.refresh();
  assert.equal(audioStarts(), 2);
});

test('TK-0102 serializes overlapping refresh calls and keeps one timer through navigation', async () => {
  const provider = await mountProvider();
  const pending = deferred();
  notificationTest.handlers = { list: () => pending.promise };
  const before = notificationTest.calls.filter((item) => item.name === 'list').length;
  let first;
  let second;
  await act(async () => { first = provider.value.refresh(); second = provider.value.refresh(); });
  assert.equal(first, second);
  assert.equal(notificationTest.calls.filter((item) => item.name === 'list').length, before + 1);
  await act(async () => { pending.resolve([notification('baseline')]); await first; });
  notificationTest.path = '/letterbox';
  await provider.rerender();
  assert.equal(timers.size, 1);
  assert.equal(provider.mounts, 1);
});

test('TK-0102 local mute persists on remount and never writes workspace settings', async () => {
  const provider = await mountProvider();
  await provider.gesture();
  await act(async () => provider.value.toggleSound());
  assert.equal(localStorage.getItem(soundKey()), 'false');
  notificationTest.items.unshift(notification('muted'));
  await provider.refresh();
  assert.equal(audioStarts(), 0);
  await act(async () => mounted.unmount());
  const remounted = await mountProvider();
  assert.equal(remounted.value.preferences.notificationSound, false);
  await act(async () => remounted.value.toggleSound());
  await remounted.refresh();
  assert.equal(audioStarts(), 0, 'unmuting does not replay old arrivals');
  assert.ok(notificationTest.calls.every((item) => ['list', 'settings'].includes(item.name)));
});

test('TK-0102 slow server preferences cannot overwrite a newer local mute', async () => {
  const pending = deferred();
  notificationTest.handlers = { settings: () => pending.promise };
  const provider = await mountProvider();
  await act(async () => provider.value.toggleSound());
  await act(async () => pending.resolve({ ...defaults, notificationSound: true }));
  assert.equal(provider.value.preferences.notificationSound, false);
});

test('TK-0102 settings-read denial still permits device mute', async () => {
  notificationTest.handlers = { settings: () => Promise.reject(new Error('Forbidden')) };
  const provider = await mountProvider();
  await act(async () => provider.value.toggleSound());
  assert.equal(provider.value.preferences.notificationSound, false);
  assert.equal(localStorage.getItem(soundKey()), 'false');
});

test('TK-0102 cross-tab mute is respected by the next scheduled poll', async () => {
  const provider = await mountProvider();
  await provider.gesture();
  await act(async () => {
    localStorage.setItem(soundKey(), 'false');
    const event = new Event('storage'); event.key = soundKey(); window.dispatchEvent(event);
  });
  notificationTest.items.unshift(notification('cross-tab-muted'));
  await act(async () => { for (const tick of timers.values()) tick(); });
  assert.equal(provider.value.preferences.notificationSound, false);
  assert.equal(audioStarts(), 0);
});

test('TK-0102 mute is isolated between tenants for the same user', async () => {
  const provider = await mountProvider();
  await act(async () => provider.value.toggleSound());
  await act(async () => { login('user-a', 'tenant-b'); window.dispatchEvent(new Event('zodo:auth-access-updated')); });
  assert.equal(provider.value.preferences.notificationSound, true);
  assert.equal(localStorage.getItem(soundKey('user-a', 'tenant-b')), null);
});

test('TK-0102 a signed-out provider makes no API requests', async () => {
  localStorage.removeItem('accessToken');
  const provider = await mountProvider();
  await provider.refresh();
  assert.deepEqual(notificationTest.calls, []);
  assert.equal(timers.size, 0);
});

test('TK-0102 switching accounts invalidates old requests without remounting consumers or sharing mute', async () => {
  const provider = await mountProvider();
  await act(async () => provider.value.toggleSound());
  const old = deferred();
  notificationTest.handlers = { list: () => old.promise };
  let refresh;
  await act(async () => { refresh = provider.value.refresh(); });
  notificationTest.handlers = {};
  notificationTest.items = [notification('user-b-baseline')];
  await act(async () => { login('user-b'); window.dispatchEvent(new Event('zodo:auth-access-updated')); });
  await act(async () => { old.resolve([notification('user-a-private')]); await refresh; });
  assert.deepEqual(provider.value.notifications.map((item) => item.id), ['user-b-baseline']);
  assert.equal(provider.value.preferences.notificationSound, true);
  assert.equal(provider.mounts, 1);
  assert.equal(provider.unmounts, 0);
  assert.equal(localStorage.getItem(soundKey('user-b')), null);
});

for (const path of ['/demo', '/demo/chats', '/demo/letterbox', '/login']) {
  test(`TK-0102 logged-in ${path} has no provider API calls, timer or gesture audio`, async () => {
    notificationTest.path = path;
    const provider = await mountProvider();
    await provider.gesture();
    await provider.refresh();
    await act(async () => provider.value.toggleSound());
    assert.deepEqual(notificationTest.calls, []);
    assert.equal(timers.size, 0);
    assert.equal(contexts.length, 0);
  });
}

test('TK-0102 entering demo invalidates old responses and removes polling without remount', async () => {
  const provider = await mountProvider();
  const old = deferred();
  notificationTest.handlers = { list: () => old.promise };
  let request;
  await act(async () => { request = provider.value.refresh(); });
  notificationTest.path = '/demo/chats';
  await provider.rerender();
  await act(async () => { old.resolve([notification('late-private')]); await request; });
  assert.deepEqual(provider.value.notifications, []);
  assert.equal(timers.size, 0);
  assert.equal(provider.mounts, 1);
  await provider.gesture();
  assert.equal(contexts.length, 0);
});

test('TK-0102 desktop notification uses silent mode to avoid a second system sound', async () => {
  Notification.permission = 'granted';
  notificationTest.handlers = { settings: () => Promise.resolve({ ...defaults, desktopNotifications: true }) };
  const provider = await mountProvider();
  await provider.gesture();
  notificationTest.items.unshift(notification('desktop'));
  await provider.refresh();
  await provider.refresh();
  assert.equal(desktopNotifications.length, 1);
  assert.equal(desktopNotifications[0].options.silent, true);
  assert.equal(audioStarts(), 2);
});

test('TK-0102 duplicate IDs in the same poll produce only one desktop announcement', async () => {
  Notification.permission = 'granted';
  notificationTest.handlers = { settings: () => Promise.resolve({ ...defaults, desktopNotifications: true }) };
  const provider = await mountProvider();
  notificationTest.items.unshift(notification('duplicate'), notification('duplicate'));
  await provider.refresh();
  assert.equal(desktopNotifications.length, 1);
  assert.equal(provider.value.notifications.filter((item) => item.id === 'duplicate').length, 1);
});

test('TK-0102 blocked preference storage still publishes in-memory changes', () => {
  const preferences = loadPreferences();
  localStorage.getItem = () => { throw new Error('Storage denied'); };
  localStorage.setItem = () => { throw new Error('Storage denied'); };
  let detail;
  window.addEventListener(preferences.NOTIFICATION_PREFERENCES_UPDATED_EVENT, (event) => { detail = event.detail; });
  assert.equal(preferences.readStoredNotificationPreferences().notificationSound, true);
  preferences.writeStoredNotificationPreferences({ notificationSound: false });
  assert.equal(detail.notificationSound, false);
  const first = preferences.readStoredNotificationPreferences();
  first.notificationSound = false;
  assert.equal(preferences.readStoredNotificationPreferences().notificationSound, true);
});
