import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

const require = createRequire(import.meta.url);
const mocks = {
  '@/lib/axios': 'export default { get: (...args) => globalThis.rolesTest.get(...args) };',
  '@/hooks/use-toast': 'export const useToast = () => ({ toast: globalThis.rolesTest.toast });',
  '@/hooks/useIsMobile': 'export const useIsMobile = () => ({ isMobile: false });',
  '@/features/demo/DemoContext': 'export const isDemoPath = path => path.startsWith("/demo");',
  '@/components/NotificationBell': 'export const NotificationBell = () => null;',
  // Planora shell (WorkspaceTopBar, AppRail) dependencies that need a browser or app providers.
  'next-themes': `export const useTheme = () => ({ theme: 'light', resolvedTheme: 'light', setTheme() {} });`,
  '@/components/ui/dropdown-menu': `import React from 'react'; const Pass = ({children}) => React.createElement(React.Fragment, null, children); export const DropdownMenu = Pass, DropdownMenuTrigger = Pass, DropdownMenuContent = Pass, DropdownMenuItem = ({asChild, onSelect, ...props}) => asChild ? props.children : React.createElement('button', { ...props, onClick: onSelect });`,
  '@/lib/workspace-theme': 'export const setDeviceFollowsSystemTheme = () => {}; export const syncLegacyThemeStorage = () => {};',
  '@/lib/route-prefetch': 'export const prefetchProps = () => ({});',
  '@/features/settings/context/workspace-branding': 'export const useWorkspaceBranding = () => ({ branding: null });',
  '@/features/auth/services/auth-service': 'export const logout = () => {};',
  './useDockMagnify': 'export const useDockMagnify = () => {};',
  './DemoNotificationBell': 'export const DemoNotificationBell = () => null;',
  './WorkspaceNavigation': `export const useWorkspaceNavigation = () => ({ groups: [], activeGroup: undefined, activeItem: undefined,
    demoMode: globalThis.rolesTest.path.startsWith('/demo'), hrefFor: path => path, groupEntryPath: group => group.path });`,
  './navigation': `export const fromDemoPath = path => path === '/demo' || path === '/demo/' ? '/dashboard' : path.startsWith('/demo/') ? path.slice(5) : path;`,
  'react-router-dom': `
    import React from 'react';
    export const useLocation = () => ({ pathname: globalThis.rolesTest.path });
    export const useInRouterContext = () => true;
    export const Link = ({to, ...props}) => React.createElement('a', {href: to, ...props});
  `,
};
async function compile(entry) {
  const result = await build({
    absWorkingDir: fileURLToPath(new URL('../', import.meta.url)), entryPoints: [entry],
    bundle: true, write: false, format: 'cjs', platform: 'node', target: 'node20',
    tsconfig: 'tsconfig.app.json', loader: { '.css': 'empty' }, external: ['react', 'react/jsx-runtime'],
    plugins: [{ name: 'roles-mocks', setup(builder) {
      builder.onResolve({ filter: /.*/ }, ({ path }) => path in mocks ? { path, namespace: 'mock' } : undefined);
      builder.onLoad({ filter: /.*/, namespace: 'mock' }, ({ path }) => ({ contents: mocks[path], loader: 'js' }));
    } }],
  });
  const module = { exports: {} };
  new Function('require', 'module', 'exports', result.outputFiles[0].text)(require, module, module.exports);
  return module.exports;
}
const api = await compile('src/pages/roles/roles-api.ts');
const RolesPage = (await compile('src/pages/roles/RolesPage.tsx')).default;
const { WorkspaceTopBar } = await compile('src/components/shell/WorkspaceTopBar.tsx');
const { AppRail } = await compile('src/components/shell/AppRail.tsx');
const { routeCopy } = await compile('src/components/shell/route-actions.ts');
let renderer;
const originals = Object.fromEntries(['window', 'localStorage', 'rolesTest'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
const role = (i) => ({ id: `role-${i}`, name: `Role ${i}`, description: null, isSystemRole: i < 5,
  employeesCount: i % 3, permissions: [], createdAt: '2026-09-19T00:00:00Z' });
const employee = (i) => ({ id: `employee-${i}`, isActive: i % 2 === 0,
  user: { firstName: `User ${i}`, lastName: 'Test', email: `user${i}@example.test` }, role: { id: 'role-0', name: 'Role 0' } });
const envelope = (rows, page = 1, limit = 100) => ({ data: {
  data: rows.slice((page - 1) * limit, page * limit),
  meta: { page, limit, total: rows.length, totalPages: Math.ceil(rows.length / limit) },
} });
const denied = () => Object.assign(new Error('Forbidden'), { response: { status: 403 } });
function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
beforeEach(() => {
  const memory = new Map();
  globalThis.localStorage = { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, String(value)) };
  globalThis.window = new EventTarget();
  window.localStorage = localStorage;
  window.setTimeout = () => 0;
  window.clearTimeout = () => {};
  localStorage.setItem('tenant', JSON.stringify({ id: 'tenant-a' }));
  localStorage.setItem('accessToken', 'token-a');
  globalThis.rolesTest = {
    path: '/roles', calls: [], errors: [], roles: Array.from({ length: 205 }, (_, i) => role(i)),
    employees: Array.from({ length: 251 }, (_, i) => employee(i)),
    permissions: Array.from({ length: 148 }, (_, i) => ({ id: `p-${i}`, code: `m${i % 34}.action${i}`, module: `module-${i % 34}`, action: `action${i}`, name: `Permission ${i}` })),
    toast: (error) => rolesTest.errors.push(error),
    async get(path, config = {}) {
      this.calls.push({ path, config });
      if (path === '/permissions') return { data: { data: this.permissions } };
      return envelope(path === '/roles' ? this.roles : this.employees, config.params.page, config.params.limit);
    },
  };
});
afterEach(async () => {
  if (renderer) await act(async () => renderer.unmount());
  renderer = undefined;
  for (const [key, descriptor] of Object.entries(originals)) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else delete globalThis[key];
  }
});
async function render(component = RolesPage) {
  await act(async () => { renderer = TestRenderer.create(React.createElement(component, { onOpenSearch() {}, onCreate() {}, onSave() {}, onExport() {} })); });
}
const text = (node) => typeof node === 'string' || typeof node === 'number' ? String(node) : (node?.children || []).map(text).join('');
const hasClass = (node, cls) => typeof node.props.className === 'string' && node.props.className.split(' ').includes(cls);
const stats = () => Object.fromEntries(renderer.root.findAll(node => node.type === 'article').map(node => [text(node.findAllByType('span')[0]), Number(text(node.findByType('strong')))]));
const button = (label) => renderer.root.findAllByType('button').find(node => text(node).trim() === label);

for (const count of [0, 100, 101, 200, 251]) {
  test(`pagination returns all ${count} records for both lists without an extra page`, async () => {
    rolesTest.roles = Array.from({ length: count }, (_, i) => role(i));
    rolesTest.employees = Array.from({ length: count }, (_, i) => employee(i));
    assert.equal((await api.fetchRoles()).length, count);
    assert.equal((await api.fetchEmployees()).length, count);
    assert.equal(rolesTest.calls.length, Math.max(1, Math.ceil(count / 100)) * 2);
    assert.ok(rolesTest.calls.every(call => call.config.params.limit === 100));
  });
}
test('pagination follows the server page size when it is lower than the requested size', async () => {
  rolesTest.get = async (path, { params }) => envelope(rolesTest.roles, params.page, 40);
  assert.equal((await api.fetchRoles()).length, 205);
});
for (const mode of ['missing-meta', 'empty-page', 'duplicate', 'changed-total', 'changed-limit', 'wrong-page', 'failure']) {
  test(`pagination rejects ${mode} instead of returning partial totals`, async () => {
    rolesTest.get = async (path, { params }) => {
      const response = envelope(rolesTest.roles, params.page);
      if (params.page === 2) {
        if (mode === 'missing-meta') delete response.data.meta;
        if (mode === 'empty-page') response.data.data = [];
        if (mode === 'duplicate') response.data.data[0] = rolesTest.roles[0];
        if (mode === 'changed-total') response.data.meta.total++;
        if (mode === 'changed-limit') response.data.meta.limit = 101;
        if (mode === 'wrong-page') response.data.meta.page = 1;
        if (mode === 'failure') throw new Error('offline');
      }
      return response;
    };
    await assert.rejects(api.fetchRoles());
  });
}
for (const key of ['tenant', 'user', 'employee', 'permissions']) {
  test(`pagination rejects a changed ${key} before loading another page`, async () => {
    const pending = deferred();
    rolesTest.get = () => pending.promise;
    const fetching = api.fetchRoles();
    localStorage.setItem(key, 'changed');
    pending.resolve(envelope(rolesTest.roles));
    await assert.rejects(fetching, /access changed/);
  });
}
test('a refreshed token or a re-synced employee of the same account keeps loading (Sales & Permissions)', async () => {
  localStorage.setItem('user', JSON.stringify({ id: 'user-a', email: 'owner@example.test' }));
  localStorage.setItem('employee', JSON.stringify({ id: 'emp-a', employeeNumber: 'E1', department: 'Sales', role: { id: 'role-owner', name: 'Owner' } }));
  localStorage.setItem('permissions', JSON.stringify(['roles.view', 'employees.view']));
  const pending = deferred();
  const serve = rolesTest.get.bind(rolesTest);
  rolesTest.get = (path, config) => (config.params.page === 1 ? pending.promise : serve(path, config));
  const fetching = api.fetchRoles();
  localStorage.setItem('accessToken', 'token-b');
  localStorage.setItem('employee', JSON.stringify({ id: 'emp-a', role: { id: 'role-owner', name: 'Owner' } }));
  localStorage.setItem('permissions', JSON.stringify(['employees.view', 'roles.view']));
  pending.resolve(envelope(rolesTest.roles, 1));
  assert.equal((await fetching).length, 205);
});
test('abort rejects a late result even when the transport does not cancel', async () => {
  const pending = deferred(), controller = new AbortController();
  rolesTest.get = () => pending.promise;
  const fetching = api.fetchEmployees(controller.signal);
  controller.abort();
  pending.resolve(envelope(rolesTest.employees));
  await assert.rejects(fetching, /access changed/);
});
test('dashboard totals, chart denominator and user list include every page', async () => {
  await render();
  assert.deepEqual(stats(), { 'Total Roles': 205, 'Total Permissions': 148, 'Users Assigned': 204, 'Custom Roles': 200 });
  const legend = renderer.root.find(node => hasClass(node, 'roles-reference-legend'));
  assert.equal(legend.children.length, 6);
  assert.equal(legend.findAllByType('strong').reduce((sum, node) => sum + parseInt(text(node)), 0), 148);
  assert.match(text(legend), /Other123 \(83.1%\)/);
  const donut = renderer.root.find(node => hasClass(node, 'roles-reference-donut'));
  assert.match(donut.props.style.background, /100%\)$/);
  await act(async () => button('User Assignments').props.onClick());
  assert.match(text(renderer.toJSON()), /251 of 251 users/);
  assert.equal(renderer.root.findByType('tbody').findAllByType('tr').length, 251);
  const search = renderer.root.findAllByType('input').find(node => node.props.placeholder === 'Search users\u2026');
  await act(async () => search.props.onChange({ target: { value: 'user250@' } }));
  assert.match(text(renderer.toJSON()), /1 of 251 users/);
  assert.deepEqual(stats(), { 'Total Roles': 205, 'Total Permissions': 148, 'Users Assigned': 204, 'Custom Roles': 200 });
});
test('a legitimate empty workspace shows zero totals and a neutral chart', async () => {
  rolesTest.roles = []; rolesTest.employees = []; rolesTest.permissions = [];
  await render();
  assert.ok(Object.values(stats()).every(value => value === 0));
  assert.equal(renderer.root.find(node => hasClass(node, 'roles-reference-donut')).props.style.background, '#e7e5f4');
});
test('4 roles / 6 staff / 148 permissions in 34 modules retains distinct count definitions', async () => {
  rolesTest.roles = [role(0), role(1), role(2), role(5)].map((row, i) => ({ ...row, employeesCount: [1, 2, 1, 1][i] }));
  rolesTest.employees = Array.from({ length: 6 }, (_, i) => ({ ...employee(i), role: i === 5 ? null : { id: `role-${i % 4}`, name: `Role ${i % 4}` } }));
  await render();
  assert.deepEqual(stats(), { 'Total Roles': 4, 'Total Permissions': 148, 'Users Assigned': 5, 'Custom Roles': 1 });
  assert.match(text(renderer.toJSON()), /Staff with roles/);
  const legend = renderer.root.find(node => hasClass(node, 'roles-reference-legend'));
  assert.equal(legend.findAllByType('strong').reduce((sum, node) => sum + parseInt(text(node)), 0), 148);
  assert.equal(new Set(rolesTest.permissions.map(permission => permission.module)).size, 34);
  await act(async () => button('User Assignments').props.onClick());
  assert.match(text(renderer.toJSON()), /6 of 6 users/);
});
for (const count of [undefined, -1, '6', NaN]) {
  test(`malformed assignment count ${count} is not silently treated as zero`, async () => {
    rolesTest.roles = [{ ...role(0), employeesCount: count }];
    await assert.rejects(api.fetchRoles(), /Invalid role counts/);
  });
}
for (const status of [403, 500]) {
  test(`employee ${status} shows unavailable users without erasing authorized role totals`, async () => {
    const get = rolesTest.get.bind(rolesTest);
    rolesTest.get = (path, config) => path === '/employees' ? Promise.reject({ response: { status } }) : get(path, config);
    await render();
    assert.equal(stats()['Users Assigned'], 204);
    await act(async () => button('User Assignments').props.onClick());
    assert.match(text(renderer.root.findByProps({ role: 'alert' })), status === 403 ? /do not have permission/ : /could not be loaded/);
    assert.doesNotMatch(text(renderer.toJSON()), /No users match|0 of 0/);
  });
}
for (const endpoint of ['/roles', '/permissions']) {
  test(`${endpoint} denial never renders fabricated zero totals`, async () => {
    const get = rolesTest.get.bind(rolesTest);
    rolesTest.get = (path, config) => path === endpoint ? Promise.reject(denied()) : get(path, config);
    await render();
    assert.match(text(renderer.root.findByProps({ role: 'alert' })), /totals could not be loaded/);
    assert.equal(renderer.root.findAllByType('article').length, 0);
  });
}
test('refresh failure hides previously loaded totals and retry restores the current data', async () => {
  await render();
  const get = rolesTest.get;
  rolesTest.get = async () => { throw denied(); };
  await act(async () => renderer.root.findByProps({ 'aria-label': 'Refresh roles' }).props.onClick());
  assert.equal(renderer.root.findAllByType('article').length, 0);
  rolesTest.get = get; rolesTest.roles = [role(0)];
  await act(async () => button('Retry').props.onClick());
  assert.equal(stats()['Total Roles'], 1);
});
test('workspace switch ignores late old results and clears cached employee details', async () => {
  await render();
  const old = deferred();
  const get = rolesTest.get.bind(rolesTest);
  rolesTest.get = () => old.promise;
  await act(async () => renderer.root.findByProps({ 'aria-label': 'Refresh roles' }).props.onClick());
  assert.doesNotMatch(text(renderer.toJSON()), /Role 0/);
  rolesTest.get = get; rolesTest.roles = [role(900)]; rolesTest.employees = [];
  localStorage.setItem('tenant', '{"id":"tenant-b"}');
  await act(async () => window.dispatchEvent(new Event('zodo:auth-access-updated')));
  assert.equal(stats()['Total Roles'], 1);
  await act(async () => old.resolve(envelope(Array.from({ length: 205 }, (_, i) => role(i)))));
  assert.equal(stats()['Total Roles'], 1);
  assert.doesNotMatch(text(renderer.toJSON()), /Role 0/);
});
test('New Role header event opens the role form without generic navigation', async () => {
  localStorage.setItem('permissions', JSON.stringify(['roles.view', 'roles.create']));
  await render();
  await act(async () => window.dispatchEvent(new Event('zodo:roles-create')));
  assert.match(text(renderer.toJSON()), /Create New Role/);
});
test('New Role event does not grant creation to a read-only member', async () => {
  localStorage.setItem('permissions', JSON.stringify(['roles.view']));
  await render();
  await act(async () => window.dispatchEvent(new Event('zodo:roles-create')));
  assert.doesNotMatch(text(renderer.toJSON()), /Create New Role/);
  assert.equal(rolesTest.errors.at(-1).title, 'Permission denied');
});
// The Planora shell has no profile chip in its top bar: the signed-in identity lives in the
// side band's account menu (AppRail). These tests check that menu shows the real member.
const profileCard = () => renderer.root.find(node => hasClass(node, 'pl-menu-user'));
const profileName = () => text(profileCard().findByType('strong'));
const profileDetail = () => text(profileCard().findByType('small'));
const topBarActions = () => renderer.root.findAll(node => node.type === 'button' && /\bpl-btn\b/.test(node.props.className ?? ''));
for (const roleName of ['Staff', 'Admin', 'Administrator']) {
  test(`account menu displays the actual ${roleName} role and name`, async () => {
    localStorage.setItem('user', JSON.stringify({ firstName: ' Jamie ', lastName: ' Doe ' }));
    localStorage.setItem('employee', JSON.stringify({ role: { name: roleName } }));
    await render(AppRail);
    assert.ok(renderer.root.findByProps({ 'aria-label': 'Account menu' }));
    assert.equal(profileName(), 'Jamie Doe');
    assert.equal(profileDetail(), roleName);
    assert.equal(text(profileCard().find(node => hasClass(node, 'pl-avatar'))), 'JD');
  });
}
for (const value of ['{broken', 'null', '[]', '123', '{"firstName":{},"lastName":true,"email":42}', '{"firstName":"   "}']) {
  test(`account menu handles malformed user storage: ${value}`, async () => {
    localStorage.setItem('user', value);
    localStorage.setItem('employee', '{"role":{"name":"Staff"}}');
    await render(AppRail);
    assert.equal(profileName(), 'My account');
    assert.equal(profileDetail(), 'Staff');
    assert.equal(text(profileCard().find(node => hasClass(node, 'pl-avatar'))), 'ME');
  });
}
test('account menu falls back to the email for invalid user names and employee storage', async () => {
  localStorage.setItem('user', '{"firstName":{},"email":"staff@example.test"}');
  localStorage.setItem('employee', '{broken');
  await render(AppRail);
  assert.equal(profileName(), 'staff@example.test');
  // The menu shows the email (when there is one) in place of the role label.
  assert.equal(profileDetail(), 'staff@example.test');
  assert.doesNotMatch(text(renderer.toJSON()), /Admin|Owner/);
});
test('account menu responds to both storage and access events', async () => {
  await render(AppRail);
  const name = 'Alex'.repeat(80), roleName = 'Field Manager '.repeat(20).trim();
  localStorage.setItem('user', JSON.stringify({ firstName: name }));
  localStorage.setItem('employee', JSON.stringify({ roleName }));
  await act(async () => window.dispatchEvent(new Event('storage')));
  assert.equal(profileName(), name);
  assert.equal(profileDetail(), roleName);
  localStorage.setItem('employee', '{"role":{"name":"Staff"}}');
  await act(async () => window.dispatchEvent(new Event('zodo:auth-access-updated')));
  assert.equal(profileDetail(), 'Staff');
});
test('demo account menu keeps its explicit demo identity', async () => {
  rolesTest.path = '/demo/roles';
  await render(AppRail);
  assert.equal(profileName(), 'Demo Admin');
});
test('a legacy user-level admin label cannot override the current staff membership', async () => {
  localStorage.setItem('user', '{"firstName":"Staff","role":"Administrator","roleName":"Owner"}');
  localStorage.setItem('employee', '{"role":{"name":"Staff"}}');
  await render(AppRail);
  assert.equal(profileDetail(), 'Staff');
  localStorage.setItem('employee', 'null');
  await act(async () => window.dispatchEvent(new Event('zodo:auth-access-updated')));
  assert.equal(profileDetail(), 'Member');
});
test('storage access failure keeps a neutral usable account menu', async () => {
  localStorage.getItem = () => { throw new Error('storage unavailable'); };
  await render(AppRail);
  assert.equal(profileName(), 'My account');
  assert.equal(profileDetail(), 'Member');
});
for (const path of ['/roles', '/demo/roles']) {
  test(`${path} top bar offers Export and New Role, and New Role opens the role form`, async () => {
    rolesTest.path = path;
    const copy = routeCopy(path);
    assert.equal(copy.primaryEvent, 'zodo:roles-create');
    assert.equal(copy.secondaryEvent, 'zodo:roles-export');
    localStorage.setItem('permissions', JSON.stringify(['roles.view', 'roles.create']));
    let generic = 0;
    await act(async () => {
      renderer = TestRenderer.create(React.createElement(React.Fragment, null,
        React.createElement(WorkspaceTopBar, { onOpenSearch() {}, onCreate() { generic++; }, onSave() {}, onExport() {} }),
        React.createElement(RolesPage)));
    });
    const header = renderer.root.findByType('header');
    assert.deepEqual(topBarActions().filter(node => header.findAll(child => child === node).length)
      .map(node => text(node).trim()), ['Export', 'New Role']);
    assert.equal(header.findAllByProps({ 'aria-label': 'Priority filter' }).length, 0);
    assert.doesNotMatch(text(header), /Create New Role/);
    const exports = [];
    window.addEventListener('zodo:roles-export', () => exports.push(path));
    await act(async () => topBarActions().find(node => text(node).trim() === 'Export').props.onClick());
    assert.deepEqual(exports, [path]);
    await act(async () => topBarActions().find(node => text(node).trim() === 'New Role').props.onClick());
    assert.match([].concat(renderer.toJSON()).map(text).join(''), /Create New Role/);
    assert.equal(generic, 0);
  });
}
test('top bar carries no profile chip or placeholder administrator identity', async () => {
  localStorage.setItem('user', '{"firstName":"Staff","role":"Administrator"}');
  await render(WorkspaceTopBar);
  assert.equal(renderer.root.findAllByProps({ 'aria-label': 'Open profile' }).length, 0);
  assert.doesNotMatch(text(renderer.toJSON()), /SAdmin|Administrator|Admin|R2/);
});
for (const file of ['components/SettingsDropdown.tsx',
  'pages/LetterBoxPage.tsx', 'pages/Ecommerce.tsx', 'pages/FileManager.tsx',
  'pages/Users.tsx', 'pages/ClientList.tsx', 'pages/ClientContactList.tsx']) {
  test(`${file} profile labels use the display hook, not administrator placeholders`, () => {
    const source = readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
    assert.match(source, /const profile = useWorkspaceProfile\(\)/);
    assert.doesNotMatch(source, /SAdmin|Administrator|["'>]R2["'<]/);
    assert.match(source, /title=\{(?:profile\.role|roleName|user\.role)\}/);
  });
}
test('components/shell/AppRail.tsx account menu uses the display hook, not administrator placeholders', () => {
  const source = readFileSync(new URL('../src/components/shell/AppRail.tsx', import.meta.url), 'utf8');
  assert.match(source, /const profile = useWorkspaceProfile\(\)/);
  assert.doesNotMatch(source, /SAdmin|Administrator|["'>]R2["'<]/);
});

// The Planora dashboard, Kanban board and shell top bar have no profile chip (the shell's side
// band account menu shows the signed-in user), so they only have to stay free of placeholder identities.
for (const file of ['pages/Index.tsx', 'pages/Kanban.tsx', 'components/shell/WorkspaceTopBar.tsx']) {
  test(`${file} shows no administrator placeholder identity`, () => {
    const source = readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /SAdmin|Administrator|["'>]R2["'<]/);
  });
}
