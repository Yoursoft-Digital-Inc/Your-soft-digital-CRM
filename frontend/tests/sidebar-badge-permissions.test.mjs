import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

const require = createRequire(import.meta.url);
const service = names => names.map(name => `export const ${name} = (...args) => globalThis.badgeTest.api('${name}', ...args);`).join('\n');
const mocks = {
  '@/features/tasks/services/tasks-service': service(['getTasks']),
  '@/features/leads/services/leads-service': service(['getLeads']),
  '@/features/emails/services/emails-service': service(['getEmails']),
  '@/services/supportTicketsService': service(['getTicketStats']),
  '@/features/users/services/users-service': service(['getLeaveRequests', 'getMyLeaveRequests']),
  '@/features/notifications': service(['getNotificationCounts']),
  '@/features/chat': service(['getConversations']),
  '@/features/auth/services/auth-service': 'export const logout = () => globalThis.badgeTest.logouts++;',
  '@/features/guidance/events': 'export const openProductTour = () => globalThis.badgeTest.tours++;',
  '@/features/settings/context/workspace-branding': 'export const useWorkspaceBranding = () => ({ branding: { companyName: "Synthetic QA" } });',
  '@/hooks/useIsMobile': 'export default () => ({ isMobile: Boolean(globalThis.badgeTest.mobile), isTablet: Boolean(globalThis.badgeTest.tablet) });',
  '@/features/demo/DemoContext': 'export const isDemoPath = path => /^\\/demo(?:\\/|$)/.test(path);',
  'next-themes': 'export const useTheme = () => ({ resolvedTheme: "light" });',
  'react-router-dom': `import React from 'react'; export const useLocation = () => ({pathname: globalThis.badgeTest.path}); export const useNavigate = () => () => {}; export const Link = ({to, ...props}) => React.createElement('a', { href: to, ...props });`,
  'framer-motion': 'export const motion = new Proxy({}, {get: (_, tag) => tag}); export const AnimatePresence = ({children}) => children;',
  '@/components/ui/use-toast': 'export const useToast = () => ({ toast: () => {} });',
  '@/features/notifications/context/notification-provider': 'export const useNotifications = () => globalThis.badgeTest.notifications;',
};

async function compile(entry) {
  const result = await build({
    absWorkingDir: fileURLToPath(new URL('../', import.meta.url)), entryPoints: [entry],
    bundle: true, write: false, format: 'cjs', platform: 'node', target: 'node20',
    tsconfig: 'tsconfig.app.json', external: ['react', 'react/jsx-runtime'],
    plugins: [{ name: 'badge-mocks', setup(builder) {
      builder.onResolve({ filter: /.*/ }, ({ path }) => path in mocks ? { path, namespace: 'mock' } : undefined);
      builder.onLoad({ filter: /.*/, namespace: 'mock' }, ({ path }) => ({ contents: mocks[path], loader: 'js' }));
    } }],
  });
  const module = { exports: {} };
  new Function('require', 'module', 'exports', result.outputFiles[0].text)(require, module, module.exports);
  return module.exports;
}
const { Sidebar, SidebarSuppressionContext } = await compile('src/components/Sidebar.tsx');
const { NotificationBell } = await compile('src/components/NotificationBell.tsx');
const originals = Object.fromEntries(['window', 'document', 'localStorage', 'fetch', 'badgeTest'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
let mounted;
let timers;
let state;
const grants = ['tasks.view', 'leads.view', 'emails.view', 'chat.view', 'support.view', 'notifications.view', 'employees.view'];
const moduleCalls = ['getTasks', 'getLeads', 'getEmails', 'getConversations', 'getTicketStats', 'getNotificationCounts'];
const permissions = value => localStorage.setItem('permissions', JSON.stringify(value));
const features = value => localStorage.setItem('availableFeatures', JSON.stringify(value));
const role = name => localStorage.setItem('employee', JSON.stringify({ id: 'employee-a', role: { name } }));

beforeEach(() => {
  mounted = undefined; timers = new Map();
  const storage = new Map();
  globalThis.localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, String(value)), removeItem: key => storage.delete(key) };
  localStorage.setItem('accessToken', 'synthetic-only');
  localStorage.setItem('user', '{"id":"user-a","firstName":"QA","lastName":"Staff"}');
  localStorage.setItem('tenant', '{"id":"tenant-a"}');
  permissions([]); role('Staff');
  globalThis.window = new EventTarget();
  window.localStorage = localStorage;
  window.setInterval = callback => { const id = Symbol(); timers.set(id, callback); return id; };
  window.clearInterval = id => timers.delete(id);
  globalThis.document = new EventTarget();
  globalThis.fetch = () => { throw new Error('Network is forbidden in synthetic tests'); };
  state = globalThis.badgeTest = {
    path: '/dashboard', calls: [], logouts: 0, tours: 0, handlers: {},
    notifications: { canView: false, notifications: [], isLoading: false, preferences: {}, refresh() {}, markRead() {}, markAllRead() {}, toggleSound() {} },
    async api(method, ...args) {
      this.calls.push({ method, args });
      if (this.handlers[method]) return this.handlers[method](...args);
      if (method === 'getTicketStats') return { open: 3, inProgress: 2, waiting: 1 };
      if (method === 'getNotificationCounts') return { unread: 2 };
      return [];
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
const methods = () => state.calls.map(call => call.method);
async function mount(props = {}, suppressed = false) {
  await act(async () => { mounted = TestRenderer.create(React.createElement(SidebarSuppressionContext.Provider, { value: suppressed }, React.createElement(Sidebar, props))); });
}
async function tick() { await act(async () => { for (const callback of timers.values()) callback(); }); }
async function accessChanged() { await act(async () => window.dispatchEvent(new Event('zodo:auth-access-updated'))); }
function deferred() { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; }

test('closed mobile navigation is inert and excluded from the accessibility tree', async () => {
  state.mobile = true;
  await mount();
  const sidebar = mounted.root.findByType('aside');
  assert.equal(sidebar.props.inert, '');
  assert.equal(sidebar.props['aria-hidden'], true);
  assert.match(sidebar.props.className, /-translate-x-full/);
  assert.equal(mounted.root.findAllByProps({ className: 'sidebar-overlay' }).length, 0);
});

test('opening and closing mobile navigation toggles inertness without removing its controls', async () => {
  state.mobile = true;
  const changes = [];
  const props = { setMobileOpen: value => changes.push(value) };
  await mount(props);
  const update = async mobileOpen => act(async () => mounted.update(
    React.createElement(SidebarSuppressionContext.Provider, { value: false }, React.createElement(Sidebar, { ...props, mobileOpen })),
  ));
  await update(true);
  const sidebar = mounted.root.findByType('aside');
  assert.equal(sidebar.props.inert, undefined);
  assert.notEqual(sidebar.props['aria-hidden'], true);
  assert.ok(sidebar.findAllByType('a').length > 0);
  assert.equal(mounted.root.findAllByProps({ className: 'sidebar-overlay' }).length, 1);
  changes.length = 0;
  await act(async () => sidebar.findByProps({ 'aria-label': 'Close navigation' }).props.onClick());
  assert.deepEqual(changes, [false]);
  await update(false);
  assert.equal(mounted.root.findByType('aside').props.inert, '');
  assert.equal(mounted.root.findByType('aside').props['aria-hidden'], true);
});

for (const collapsed of [false, true]) {
  test(`desktop navigation remains accessible when ${collapsed ? 'collapsed' : 'expanded'} despite mobileOpen=false`, async () => {
    await mount({ collapsed, mobileOpen: false });
    const sidebar = mounted.root.findByType('aside');
    assert.equal(sidebar.props.inert, undefined);
    assert.notEqual(sidebar.props['aria-hidden'], true);
    assert.ok(sidebar.findAllByType('a').length > 0);
    assert.ok(sidebar.findByProps({ 'aria-label': collapsed ? 'Expand navigation' : 'Collapse navigation' }));
  });
}

test('resizing a closed mobile drawer to tablet restores accessible collapsed navigation', async () => {
  state.mobile = true;
  await mount();
  state.mobile = false;
  state.tablet = true;
  await act(async () => mounted.update(React.createElement(SidebarSuppressionContext.Provider, { value: false }, React.createElement(Sidebar))));
  const sidebar = mounted.root.findByType('aside');
  assert.equal(sidebar.props.inert, undefined);
  assert.notEqual(sidebar.props['aria-hidden'], true);
  assert.ok(sidebar.findByProps({ 'aria-label': 'Expand navigation' }));
});

test('restricted staff never poll hidden modules, including support stats, on mount or intervals', async () => {
  permissions(['tasks.view']); await mount(); await tick(); await tick();
  assert.deepEqual(methods(), ['getTasks', 'getMyLeaveRequests', 'getTasks', 'getMyLeaveRequests', 'getTasks', 'getMyLeaveRequests']);
  assert.equal(mounted.root.findAllByType('a').some(node => node.props.href === '/support/tickets'), false);
});

for (const [index, module] of ['tasks', 'leads', 'emails', 'chat', 'support', 'notifications'].entries()) {
  test(`${module}.view enables only its own module badge`, async () => {
    permissions([`${module}.view`]); features(['tasks', 'leads', 'letterbox', 'chat', 'support']);
    await mount(); await tick();
    assert.deepEqual(methods(), [moduleCalls[index], moduleCalls[index]]);
  });
  test(`${module}.create/update never grants a read badge`, async () => {
    permissions([`${module}.create`, `${module}.update`]); features(['tasks', 'leads', 'letterbox', 'chat', 'support']);
    await mount(); await tick(); assert.deepEqual(methods(), []);
  });
}

test('feature-disabled modules make no badge requests despite their view grants', async () => {
  permissions(grants); features([]); await mount(); await tick(); assert.deepEqual(methods(), []);
});

for (const name of ['Admin', 'Owner', 'Super Admin']) {
  test(`${name} label without explicit grants does not bypass badge endpoint permissions`, async () => {
    role(name); await mount(); await tick();
    assert.deepEqual(methods(), ['getMyLeaveRequests', 'getMyLeaveRequests']);
  });
}

test('admin leave badge uses the workspace endpoint only with employees.view', async () => {
  role('Admin'); permissions(['employees.view']); await mount();
  assert.deepEqual(methods(), ['getLeaveRequests']);
  permissions([]); await accessChanged();
  assert.deepEqual(methods(), ['getLeaveRequests', 'getMyLeaveRequests']);
});

test('staff retain their self-service leave endpoint rather than requesting the admin list', async () => {
  permissions(['employees.view']); await mount();
  assert.deepEqual(methods(), ['getMyLeaveRequests']);
});

test('403 stops repeated badge polling and route navigation does not reset the denial', async () => {
  permissions(['support.view', 'tasks.view']); features(['support', 'tasks']);
  state.handlers.getTicketStats = () => { throw Object.assign(new Error('Denied'), { response: { status: 403 } }); };
  await mount(); await tick(); await tick();
  assert.equal(methods().filter(method => method === 'getTicketStats').length, 1);
  assert.equal(methods().filter(method => method === 'getTasks').length, 3);
  state.path = '/tasks';
  await act(async () => mounted.update(React.createElement(SidebarSuppressionContext.Provider, { value: false }, React.createElement(Sidebar))));
  await tick(); assert.equal(methods().filter(method => method === 'getTicketStats').length, 1);
  permissions(['support.view', 'tasks.view', 'leads.view']); await accessChanged();
  assert.equal(methods().filter(method => method === 'getTicketStats').length, 2);
});

test('transient failures remain retryable on the next interval', async () => {
  permissions(['support.view']); features(['support']);
  state.handlers.getTicketStats = () => { throw Object.assign(new Error('Unavailable'), { response: { status: 503 } }); };
  await mount(); await tick(); assert.deepEqual(methods(), ['getTicketStats', 'getTicketStats']);
});

test('permission revocation stops future calls and discards a late restricted badge', async () => {
  permissions(['tasks.view']); features(['tasks']);
  const pending = deferred(); state.handlers.getTasks = () => pending.promise;
  await mount(); permissions([]); await accessChanged(); await tick();
  await act(async () => pending.resolve(Array.from({ length: 73 }, () => ({ status: 'PENDING' }))));
  permissions(['tasks.view']); state.handlers.getTasks = () => new Promise(() => {}); await accessChanged();
  assert.doesNotMatch(text(mounted.toJSON()), /Tasks73/);
  assert.equal(methods().length, 2);
});

test('workspace switch discards old badges even when the new permissions are identical', async () => {
  permissions(['tasks.view']); features(['tasks']);
  const pending = deferred(); state.handlers.getTasks = () => pending.promise;
  await mount(); localStorage.setItem('tenant', '{"id":"tenant-b"}');
  state.handlers.getTasks = () => [{ status: 'PENDING' }]; await accessChanged();
  await act(async () => pending.resolve(Array.from({ length: 73 }, () => ({ status: 'PENDING' }))));
  const tasks = mounted.root.findAllByType('a').find(node => node.props.href === '/tasks');
  assert.equal(text(tasks), 'Tasks1');
});

test('overlapping interval ticks do not duplicate in-flight requests', async () => {
  permissions(['support.view']); features(['support']);
  const pending = deferred(); state.handlers.getTicketStats = () => pending.promise;
  await mount(); await tick(); await tick(); assert.deepEqual(methods(), ['getTicketStats']);
  await act(async () => pending.resolve({ open: 1 })); await tick();
  assert.deepEqual(methods(), ['getTicketStats', 'getTicketStats']);
});

test('suppressed duplicate Sidebar instances do not poll; force-rendered shell still does', async () => {
  permissions(grants); await mount({}, true); await tick();
  assert.deepEqual(methods(), []); assert.equal(timers.size, 0);
  await act(async () => mounted.unmount()); await mount({ forceRender: true }, true);
  assert.ok(methods().includes('getTicketStats'));
});

test('signed-out and demo sidebars make no live service calls', async () => {
  permissions(grants); localStorage.removeItem('accessToken'); await mount(); await tick();
  assert.deepEqual(methods(), []);
  await act(async () => mounted.unmount()); state.path = '/demo'; localStorage.setItem('accessToken', 'mock-only');
  await mount(); await tick(); assert.deepEqual(methods(), []); assert.equal(timers.size, 0);
});

test('logout immediately stops badge polling and invalidates old access snapshots', async () => {
  permissions(grants); await mount(); const count = methods().length;
  localStorage.removeItem('accessToken'); await accessChanged(); await tick();
  assert.equal(methods().length, count); assert.equal(timers.size, 0);
});

test('parent logout handler and Product Tour guidance remain wired', async () => {
  await mount();
  await act(async () => mounted.root.findByProps({ 'data-guidance': 'product-tour' }).props.onClick());
  assert.equal(state.tours, 1);
  const user = mounted.root.findAllByType('button').find(node => text(node).includes('QA Staff'));
  assert.ok(user); await act(async () => user.props.onClick());
  const logout = mounted.root.findAllByType('button').find(node => /Log\s?out|Sign Out/i.test(text(node)));
  assert.ok(logout); await act(async () => logout.props.onClick()); assert.equal(state.logouts, 1);
});

test('NotificationBell stays hidden without provider access and closes on revocation', async () => {
  await act(async () => { mounted = TestRenderer.create(React.createElement(NotificationBell)); });
  assert.equal(mounted.toJSON(), null);
  state.notifications = { ...state.notifications, canView: true };
  await act(async () => mounted.update(React.createElement(NotificationBell)));
  const trigger = mounted.root.findByProps({ 'aria-label': 'Open notifications' });
  assert.equal(trigger.props['data-guidance'], 'notifications');
  await act(async () => trigger.props.onClick());
  assert.equal(mounted.root.findByProps({ 'aria-label': 'Open notifications' }).props['aria-expanded'], true);
  state.notifications = { ...state.notifications, canView: false };
  await act(async () => mounted.update(React.createElement(NotificationBell))); assert.equal(mounted.toJSON(), null);
  state.notifications = { ...state.notifications, canView: true };
  await act(async () => mounted.update(React.createElement(NotificationBell)));
  assert.equal(mounted.root.findByProps({ 'aria-label': 'Open notifications' }).props['aria-expanded'], false);
});
