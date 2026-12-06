import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

const require = createRequire(import.meta.url);
const mocks = {
  '@/lib/axios': `export default Object.fromEntries(['get','post','patch','delete'].map(method => [method, (...args) => globalThis.notificationStateTest.api(method, ...args)]));`,
  '@/components/ui/use-toast': 'export const useToast = () => ({ toast: globalThis.notificationStateTest.toast });',
  '@/hooks/use-toast': 'export const toast = (...args) => globalThis.notificationStateTest.toast(...args);',
  '@/hooks/useIsMobile': 'export default () => ({ isMobile: false });',
  '@/components/ui/button': `import React from 'react'; export const Button = props => React.createElement('button', props);`,
  '@/components/ui/input': `import React from 'react'; export const Input = props => React.createElement('input', props);`,
  '@/components/ui/checkbox': `import React from 'react'; export const Checkbox = props => React.createElement('input', { ...props, type: 'checkbox' });`,
  '@/components/ui/select': `import React from 'react'; export const Select = props => React.createElement('select', props); export const SelectContent = ({children}) => children; export const SelectItem = props => React.createElement('option', props); export const SelectTrigger = ({children}) => children; export const SelectValue = () => null;`,
  'framer-motion': 'export const motion = new Proxy({}, {get: (_, tag) => tag}); export const AnimatePresence = ({children}) => children;',
  'react-router-dom': `import React from 'react'; export const useLocation = () => ({ pathname: globalThis.notificationStateTest.path }); export const useNavigate = () => globalThis.notificationStateTest.navigate; export const Link = ({to, ...props}) => React.createElement('a', {href: to, ...props});`,
  '@/features/demo/DemoContext': 'export const isDemoPath = path => /^\\/demo(?:\\/|$)/.test(path);',
  '@/components/NotificationBell': 'export const NotificationBell = () => null;',
  '@/components/WorkspaceThemeToggle': 'export const WorkspaceThemeToggle = () => null;',
  // WorkspaceTopBar (the Planora shell top bar) dependencies that need a browser or app providers.
  'next-themes': `export const useTheme = () => ({ theme: 'light', resolvedTheme: 'light', setTheme() {} });`,
  '@/components/ui/dropdown-menu': `import React from 'react'; const Pass = ({children}) => React.createElement(React.Fragment, null, children); export const DropdownMenu = Pass, DropdownMenuTrigger = Pass, DropdownMenuContent = Pass, DropdownMenuItem = props => React.createElement('button', props);`,
  '@/lib/workspace-theme': 'export const setDeviceFollowsSystemTheme = () => {}; export const syncLegacyThemeStorage = () => {};',
  '@/lib/route-prefetch': 'export const prefetchProps = () => ({});',
  './DemoNotificationBell': 'export const DemoNotificationBell = () => null;',
  './WorkspaceNavigation': 'export const useWorkspaceNavigation = () => ({ activeGroup: undefined, activeItem: undefined, hrefFor: path => path });',
  './navigation': `export const fromDemoPath = path => path === '/demo' || path === '/demo/' ? '/dashboard' : path.startsWith('/demo/') ? path.slice(5) : path;`,
};

async function compile(entry) {
  const result = await build({
    absWorkingDir: fileURLToPath(new URL('../', import.meta.url)), entryPoints: [entry],
    bundle: true, write: false, format: 'cjs', platform: 'node', target: 'node20',
    tsconfig: 'tsconfig.app.json', external: ['react', 'react/jsx-runtime'],
    plugins: [{ name: 'notification-mocks', setup(builder) {
      builder.onResolve({ filter: /.*/ }, ({ path }) => path in mocks ? { path, namespace: 'mock' } : undefined);
      builder.onLoad({ filter: /.*/, namespace: 'mock' }, ({ path }) => ({ contents: mocks[path], loader: 'js' }));
      builder.onLoad({ filter: /\.css$/ }, () => ({ contents: '', loader: 'js' }));
      builder.onLoad({ filter: /\/Notifications\.tsx$/ }, async ({ path }) => ({
        contents: `${await readFile(path, 'utf8')}\nexport { normalise };`, loader: 'tsx',
      }));
    } }],
  });
  const module = { exports: {} };
  new Function('require', 'module', 'exports', result.outputFiles[0].text)(require, module, module.exports);
  return module.exports;
}

const { default: Page, normalise } = await compile('src/pages/Notifications.tsx');
const { WorkspaceTopBar } = await compile('src/components/shell/WorkspaceTopBar.tsx');
const api = await compile('src/features/notifications/services/notifications-service.ts');
const originals = Object.fromEntries(['window', 'localStorage', 'fetch', 'notificationStateTest'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
let mounted;
let state;
const item = (id, patch = {}) => ({ id, title: `Roofing ${id}`, message: 'Synthetic QA', type: 'INFO', isRead: false,
  starred: false, archived: false, createdAt: new Date().toISOString(), actionUrl: `/projects/${id}`,
  metadata: { projectId: id }, ...patch });
const copy = value => structuredClone(value);
const scope = () => localStorage.getItem('tenant');

beforeEach(() => {
  mounted = undefined;
  const storage = new Map([['tenant', '{"id":"tenant-a"}'], ['user', '{"id":"user-a"}'], ['accessToken', 'mock-only']]);
  globalThis.localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) };
  globalThis.window = new EventTarget();
  window.localStorage = localStorage;
  window.location = { pathname: '/notifications' };
  window.open = () => { throw new Error('No external navigation in synthetic QA'); };
  globalThis.fetch = () => { throw new Error('Network calls are forbidden in this suite'); };
  state = globalThis.notificationStateTest = {
    path: '/notifications', calls: [], toasts: [], navigations: [], fail: null,
    databases: new Map([[scope(), [item('one'), item('two')]]]),
    toast: value => state.toasts.push(value), navigate: value => state.navigations.push(value),
    async api(method, path, payload) {
      this.calls.push({ method, path, payload });
      if (this.handler) return this.handler(method, path, payload);
      return this.handle(method, path, payload);
    },
    handle(method, path, payload) {
      if (this.fail === method || this.fail === path) throw new Error('Synthetic request failed');
      const rows = this.databases.get(scope()) ?? [];
      if (method === 'get') {
        const page = payload?.params?.page ?? 1, limit = payload?.params?.limit ?? 20;
        return { data: { data: copy(rows.slice((page - 1) * limit, page * limit)), meta: { page, limit, total: rows.length, totalPages: Math.ceil(rows.length / limit) } } };
      }
      assert.ok(!this.path.startsWith('/demo'), 'Demo must not send mutation requests');
      if (method === 'patch') {
        assert.equal(path, '/notifications/state');
        const { notificationIds, ...patch } = payload;
        const matched = rows.filter(row => notificationIds.includes(row.id));
        assert.equal(matched.length, notificationIds.length);
        matched.forEach(row => Object.assign(row, patch));
        return { data: { data: copy(matched) } };
      }
      if (method === 'delete') {
        this.databases.set(scope(), rows.filter(row => path !== `/notifications/${row.id}`));
        return {};
      }
      if (method === 'post') {
        rows.filter(row => path.endsWith('read-all') || payload?.notificationIds?.includes(row.id)).forEach(row => { row.isRead = true; });
        return {};
      }
      throw new Error(`Unexpected ${method} ${path}`);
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
const text = node => typeof node === 'string' || typeof node === 'number' ? String(node) : (node?.children || []).map(text).join('');
const content = () => text(mounted.toJSON());
const button = label => {
  const found = mounted.root.findAllByType('button').find(node => typeof label === 'string' ? text(node).trim() === label : label.test(text(node)));
  assert.ok(found, `Missing button ${label}`);
  return found;
};
const row = id => mounted.root.findByProps({ 'data-notification-id': id });
const rows = () => mounted.root.findAll(node => typeof node.type === 'string' && Boolean(node.props['data-notification-id']));
async function mount(component = Page) {
  await act(async () => { mounted = TestRenderer.create(React.createElement(component, { onOpenSearch() {}, onCreate() { throw new Error('Unexpected generic create'); }, onSave() {}, onExport() {} })); });
}
async function remount() { await act(async () => mounted.unmount()); await mount(); }
async function click(label) { await act(async () => button(label).props.onClick()); }
async function action(id, title) { await act(async () => row(id).findByProps({ title }).props.onClick({ stopPropagation() {} })); }
async function select(id) { await act(async () => row(id).findByProps({ type: 'checkbox' }).props.onCheckedChange(true)); }
async function refresh() { await act(async () => window.dispatchEvent(new Event('zodo:notifications-refresh'))); }
const mutations = () => state.calls.filter(call => call.method !== 'get');
function deferred() { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; }

test('API notification types normalize to the supported type union', () => {
  for (const type of ['info', 'success', 'warning', 'error', 'message', 'task', 'deal', 'calendar', 'system', 'mention']) {
    assert.equal(normalise(item('one', { type: type.toUpperCase() })).type, type);
    assert.equal(normalise(item('one', { type })).type, type);
  }
});

test('unknown, non-string and inherited object keys normalize to info', () => {
  for (const type of ['new-provider-type', 'constructor', '__proto__', 'toString', '', undefined, null, 42, {}]) {
    assert.equal(normalise(item('one', { type })).type, 'info');
  }
});

test('stars are confirmed by the backend and survive refresh and remount', async () => {
  await mount(); await action('one', 'Star');
  assert.equal(row('one').findByProps({ title: 'Unstar' }).props.disabled, false);
  assert.deepEqual(mutations()[0], { method: 'patch', path: '/notifications/state', payload: { notificationIds: ['one'], starred: true } });
  await refresh(); await remount();
  assert.ok(row('one').findByProps({ title: 'Unstar' }));
  await action('one', 'Unstar'); await refresh();
  assert.ok(row('one').findByProps({ title: 'Star' }));
});

test('archive card opens persisted archived items, supports unarchive and refresh', async () => {
  await mount(); await action('one', 'Archive');
  assert.deepEqual(rows().map(node => node.props['data-notification-id']), ['two']);
  await remount(); await click(/^Archived1Stored notifications$/);
  assert.deepEqual(rows().map(node => node.props['data-notification-id']), ['one']);
  await action('one', 'Unarchive');
  assert.equal(rows().length, 0);
  await click('all'); await refresh();
  assert.equal(rows().length, 2);
  assert.ok(row('one').findByProps({ title: 'Archive' }));
});

test('bulk archive and unarchive persist the exact selected IDs', async () => {
  await mount(); await select('one'); await select('two'); await click('Archive');
  assert.equal(rows().length, 0);
  assert.deepEqual(mutations()[0].payload, { notificationIds: ['one', 'two'], archived: true });
  await remount(); await click('archived');
  await select('one'); await select('two'); await click('Unarchive');
  await click('all'); await refresh();
  assert.equal(rows().length, 2);
  assert.deepEqual(mutations()[1].payload, { notificationIds: ['one', 'two'], archived: false });
});

test('read, unread, bulk read and mark-all-read persist', async () => {
  await mount(); await action('one', 'Mark read'); await refresh();
  assert.ok(row('one').findByProps({ title: 'Mark unread' }));
  await action('one', 'Mark unread'); await refresh();
  assert.ok(row('one').findByProps({ title: 'Mark read' }));
  await select('one'); await select('two'); await click('Mark Read'); await refresh();
  assert.equal(button('Mark All Read').props.disabled, true);
  await action('two', 'Mark unread'); await click('Mark All Read'); await refresh();
  assert.equal(button('Mark All Read').props.disabled, true);
});

for (const title of ['Star', 'Archive', 'Mark read', 'Delete']) {
  test(`failed ${title} does not change local state or report success`, async () => {
    await mount(); state.fail = title === 'Delete' ? 'delete' : 'patch';
    await action('one', title);
    assert.ok(row('one').findByProps({ title }));
    assert.equal(rows().length, 2);
    assert.ok(state.toasts.length > 0);
    assert.ok(state.toasts.every(toast => toast.variant === 'destructive'));
  });
}

test('failed bulk archive keeps selection and can be retried', async () => {
  await mount(); await select('one'); await select('two'); state.fail = 'patch'; await click('Archive');
  assert.equal(rows().length, 2); assert.match(content(), /2 selected/);
  state.fail = null; await click('Archive'); assert.equal(rows().length, 0);
});

test('pending mutation stays unchanged and prevents duplicate mutation requests', async () => {
  await mount(); const pending = deferred();
  state.handler = () => pending.promise;
  await action('one', 'Star');
  assert.equal(row('one').findByProps({ title: 'Star' }).props.disabled, true);
  await action('one', 'Star');
  assert.equal(mutations().length, 1);
  await act(async () => pending.resolve({ data: { data: [item('one', { starred: true })] } }));
  assert.ok(row('one').findByProps({ title: 'Unstar' }));
});

test('demo disables all mutations without pretending local changes were saved', async () => {
  state.path = '/demo/notifications'; window.location.pathname = state.path;
  await mount();
  for (const title of ['Star', 'Archive', 'Mark read', 'Delete']) await action('one', title);
  await click('Mark All Read'); await select('one'); await click('Archive'); await click('Delete'); await click('Mark Read');
  assert.equal(mutations().length, 0);
  assert.equal(rows().length, 2);
  assert.ok(row('one').findByProps({ title: 'Star' }));
  assert.ok(state.toasts.every(toast => toast.title === 'Demo mode' && toast.variant === 'destructive'));
  await act(async () => row('one').props.onClick());
  assert.deepEqual(state.navigations, ['/demo/projects/one']);
});

test('all pages are loaded so old archives and counts are reachable', async () => {
  state.databases.set(scope(), Array.from({ length: 205 }, (_, index) => item(`n${index}`, { archived: index >= 200 })));
  await mount(); assert.equal(rows().length, 200);
  assert.equal(state.calls.filter(call => call.method === 'get').length, 3);
  await click(/^Archived5Stored notifications$/); assert.equal(rows().length, 5);
});

test('project/client/meeting category quick filters remain distinct', async () => {
  state.databases.set(scope(), [item('project'), item('client', { actionUrl: '/clients/client', metadata: { category: 'clients' } }),
    item('meeting', { actionUrl: '/calendar', metadata: { category: 'meetings' } })]);
  await mount();
  for (const [label, id] of [['Projects1', 'project'], ['Clients1', 'client'], ['Meetings1', 'meeting']]) {
    await click(label); assert.deepEqual(rows().map(node => node.props['data-notification-id']), [id]);
  }
});

test('selection clears when switching views so hidden items cannot be bulk archived', async () => {
  await mount(); await select('one'); await click('archived');
  assert.doesNotMatch(content(), /1 selected/);
});

test('load failures show retry, not an empty successful inbox', async () => {
  state.fail = 'get'; await mount();
  assert.match(content(), /Notifications unavailable/); assert.doesNotMatch(content(), /You're all caught up/);
  state.fail = null; await click('Retry'); assert.equal(rows().length, 2);
});

test('workspace changes discard late mutation responses and reset selection', async () => {
  await mount(); await select('one'); const pending = deferred();
  state.handler = () => pending.promise; await action('one', 'Star');
  state.handler = null; localStorage.setItem('tenant', '{"id":"tenant-b"}');
  state.databases.set(scope(), [item('different-workspace')]);
  await act(async () => window.dispatchEvent(new Event('zodo:auth-access-updated')));
  await act(async () => pending.resolve({ data: { data: [item('one', { starred: true })] } }));
  assert.deepEqual(rows().map(node => node.props['data-notification-id']), ['different-workspace']);
  assert.doesNotMatch(content(), /1 selected/);
});

test('a stale workspace fetch cannot replace new workspace data', async () => {
  const pending = deferred(); state.handler = () => pending.promise; await mount();
  state.handler = null; localStorage.setItem('tenant', '{"id":"tenant-b"}'); state.databases.set(scope(), [item('new-workspace')]);
  await act(async () => window.dispatchEvent(new Event('zodo:auth-access-updated')));
  await act(async () => pending.resolve({ data: { data: [item('old-workspace')], meta: { page: 1, totalPages: 1 } } }));
  assert.deepEqual(rows().map(node => node.props['data-notification-id']), ['new-workspace']);
});

test('an old notification cannot navigate after its pending read crosses a workspace switch', async () => {
  await mount(); const pending = deferred(); state.handler = () => pending.promise;
  await act(async () => row('one').props.onClick());
  state.handler = null; localStorage.setItem('tenant', '{"id":"tenant-b"}');
  state.databases.set(scope(), [item('new-workspace')]);
  await act(async () => window.dispatchEvent(new Event('zodo:auth-access-updated')));
  await act(async () => pending.resolve({ data: { data: [item('one', { isRead: true })] } }));
  assert.deepEqual(state.navigations, []);
});

test('bulk read service uses the backend notificationIds contract', async () => {
  await api.markManyAsRead(['one', 'two']);
  assert.deepEqual(mutations()[0].payload, { notificationIds: ['one', 'two'] });
});

for (const records of [[], [item('wrong', { starred: true })], [item('one')], [item('one', { starred: true }), item('one', { starred: true })]]) {
  test(`mutation response must confirm unique IDs and persisted values: ${JSON.stringify(records.map(row => row.id))}`, async () => {
    state.handler = () => ({ data: { data: records } });
    await assert.rejects(api.updateNotificationState(records.length === 2 ? ['one', 'two'] : ['one'], { starred: true }), /could not be confirmed/);
  });
}

for (const path of ['/notifications', '/demo/notifications']) {
  test(`${path} top bar has notification-specific Refresh/Preferences and page responds`, async () => {
    state.path = path; window.location.pathname = path;
    await mount(WorkspaceTopBar);
    const actions = mounted.root.findAll(node => node.type === 'button' && /\bpl-btn\b/.test(node.props.className ?? '')).map(node => text(node).trim());
    assert.deepEqual(actions, ['Preferences', 'Refresh']);
    assert.doesNotMatch(content(), /New Ticket|Live Sync|Support/);
    const events = []; for (const name of ['refresh', 'preferences']) window.addEventListener(`zodo:notifications-${name}`, () => events.push(name));
    await click('Refresh'); await click('Preferences'); assert.deepEqual(events, ['refresh', 'preferences']);
    await act(async () => mounted.unmount()); await mount();
    await act(async () => window.dispatchEvent(new Event('zodo:notifications-preferences')));
    assert.equal(state.navigations.at(-1), `${path.startsWith('/demo') ? '/demo' : ''}/settings/notifications`);
    assert.doesNotMatch(content(), /Live sync active/);
  });
}

test('top-bar global search retains the existing guidance anchor', async () => {
  state.path = '/projects'; await mount(WorkspaceTopBar);
  assert.ok(mounted.root.findByProps({ 'data-guidance': 'global-search' }));
});
