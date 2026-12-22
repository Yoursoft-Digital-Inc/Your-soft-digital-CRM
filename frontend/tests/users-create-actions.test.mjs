import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

const require = createRequire(import.meta.url);
const components = names => `import React from 'react'; ${names.map(name =>
  `export const ${name} = props => React.createElement('mock-${name}', props, props.children);`
).join('\n')}`;
const ui = components([
  'Badge', 'Label', 'Checkbox', 'Switch', 'Select', 'SelectContent', 'SelectItem', 'SelectTrigger', 'SelectValue',
  'Tabs', 'TabsContent', 'TabsList', 'TabsTrigger', 'DialogContent', 'DialogDescription', 'DialogFooter',
  'DialogHeader', 'DialogTitle', 'AlertDialogAction', 'AlertDialogCancel', 'AlertDialogContent',
  'AlertDialogDescription', 'AlertDialogFooter', 'AlertDialogHeader', 'AlertDialogTitle',
  'Table', 'TableBody', 'TableCell', 'TableHead', 'TableHeader', 'TableRow',
  'DropdownMenu', 'DropdownMenuContent', 'DropdownMenuItem', 'DropdownMenuSeparator', 'DropdownMenuSub',
  'DropdownMenuSubContent', 'DropdownMenuSubTrigger', 'DropdownMenuTrigger',
  'Tooltip', 'TooltipContent', 'TooltipProvider', 'TooltipTrigger',
]) + `
  export const Dialog = props => React.createElement('mock-Dialog', props, props.open ? props.children : null);
  export const AlertDialog = Dialog;
  export const Button = props => React.createElement('button', props, props.children);
  export const Input = props => React.createElement('input', props);
  export const Textarea = props => React.createElement('textarea', props);
`;
const service = names => names.map(name =>
  `export const ${name} = (...args) => globalThis.usersActionTest.request('${name}', ...args);`
).join('\n');
const mocks = {
  '@/features/users': service(['createDepartment', 'createUser', 'deleteDepartment', 'getDepartments',
    'getEmployees', 'getUsers', 'inviteUser', 'requestUserPasswordReset', 'updateDepartment',
    'updateUser', 'updateUserRole', 'updateUserStatus']),
  '@/pages/roles/roles-api': service(['createRole', 'deleteRole', 'fetchAllPermissions', 'fetchEmployees', 'fetchRoles', 'updateRole']),
  '@/features/settings/services/settings-service': service(['exportAuditLogs', 'getAuditLogs']),
  '@/services/api/config': "export const API_ORIGIN = 'http://api.test';",
  '@/components/ui/use-toast': 'export const useToast = () => ({ toast: globalThis.usersActionTest.toast });',
  '@/hooks/useIsMobile': 'export const useIsMobile = () => ({ isMobile: globalThis.usersActionTest.mobile });',
  '@/features/demo/DemoContext': 'export const isDemoPath = path => /^\\/demo(?:\\/|$)/.test(path);',
  '@/components/NotificationBell': 'export const NotificationBell = () => null;',
  // WorkspaceTopBar (the Planora shell top bar) dependencies that need a browser or app providers.
  'next-themes': `export const useTheme = () => ({ theme: 'light', resolvedTheme: 'light', setTheme() {} });`,
  '@/lib/workspace-theme': 'export const setDeviceFollowsSystemTheme = () => {}; export const syncLegacyThemeStorage = () => {};',
  '@/lib/route-prefetch': 'export const prefetchProps = () => ({});',
  './DemoNotificationBell': 'export const DemoNotificationBell = () => null;',
  './WorkspaceNavigation': 'export const useWorkspaceNavigation = () => ({ activeGroup: undefined, activeItem: undefined, hrefFor: path => path });',
  './navigation': `export const fromDemoPath = path => path === '/demo' || path === '/demo/' ? '/dashboard' : path.startsWith('/demo/') ? path.slice(5) : path;`,
  '@/components/useWorkspaceProfile': 'export const useWorkspaceProfile = () => ({ name: "QA Admin", initials: "QA" });',
  '@/components/employees/AddDepartmentDialog': 'export const AddDepartmentDialog = () => null;',
  '@/features/users/components/SuspendUsersDialog': 'export const SuspendUsersDialog = () => null;',
  'framer-motion': `import React from 'react'; export const AnimatePresence = ({ children }) => children;
    export const motion = new Proxy({}, { get: (_, tag) => tag });`,
  'react-router-dom': `import React from 'react';
    export const useLocation = () => ({ pathname: globalThis.usersActionTest.path });
    export const useInRouterContext = () => true;
    export const Link = ({ to, ...props }) => React.createElement('a', { href: to, ...props });`,
};
async function compile(entry) {
  const result = await build({
    absWorkingDir: fileURLToPath(new URL('../', import.meta.url)), entryPoints: [entry],
    bundle: true, write: false, format: 'cjs', platform: 'node', target: 'node20',
    tsconfig: 'tsconfig.app.json', loader: { '.css': 'empty' }, external: ['react', 'react/jsx-runtime'],
    plugins: [{ name: 'users-action-mocks', setup(builder) {
      builder.onResolve({ filter: /.*/ }, ({ path }) =>
        path in mocks || path.startsWith('@/components/ui/') ? { path, namespace: 'mock' } : undefined);
      builder.onLoad({ filter: /.*/, namespace: 'mock' }, ({ path }) => ({
        contents: mocks[path] || ui, loader: 'js', resolveDir: fileURLToPath(new URL('../', import.meta.url)),
      }));
    } }],
  });
  const module = { exports: {} };
  new Function('require', 'module', 'exports', result.outputFiles[0].text)(require, module, module.exports);
  return module.exports;
}
const UsersPage = (await compile('src/pages/Users.tsx')).default;
const { WorkspaceTopBar } = await compile('src/components/shell/WorkspaceTopBar.tsx');
const { routeCopy } = await compile('src/components/shell/route-actions.ts');
const { triggerCreateUiAction } = await compile('src/lib/app-shortcuts.ts');
const originals = Object.fromEntries(['window', 'document', 'localStorage', 'usersActionTest'].map(key =>
  [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
let renderer;
const sampleUser = { id: 'user-test', firstName: 'Existing', lastName: 'Member', fullName: 'Existing Member',
  email: 'existing@example.test', status: 'ACTIVE', role: { id: 'staff', name: 'Staff' },
  createdAt: '2026-10-01T00:00:00Z', updatedAt: '2026-10-01T00:00:00Z' };
beforeEach(() => {
  const memory = new Map();
  globalThis.localStorage = { getItem: key => memory.get(key) ?? null,
    setItem: (key, value) => memory.set(key, String(value)) };
  globalThis.window = new EventTarget();
  window.localStorage = localStorage;
  window.setTimeout = () => 0;
  window.clearTimeout = () => {};
  localStorage.setItem('employee', JSON.stringify({ id: 'qa-admin', role: { name: 'admin' } }));
  globalThis.usersActionTest = {
    path: '/users', mobile: false, calls: [], toasts: [], genericCreates: 0, failure: false, sent: true,
    toast: message => usersActionTest.toasts.push(message),
    async request(method, ...args) {
      this.calls.push({ method, args });
      if (method === 'getUsers') return [sampleUser];
      if (method === 'fetchRoles') return [{ id: 'staff', name: 'Staff', permissions: [], employeesCount: 1 }];
      if (/^(createUser|inviteUser|updateUser)$/.test(method)) {
        if (this.failure) throw new Error('Simulated request failure');
        return method === 'inviteUser' ? { user: sampleUser, inviteEmailSent: this.sent } : sampleUser;
      }
      return [];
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
const text = node => typeof node === 'string' ? node : (node?.children || []).map(text).join('');
const formComponent = () => renderer.root.find(node => node.type?.name === 'UserFormDialog');
const inviteComponent = () => renderer.root.find(node => node.type?.name === 'InviteUsersDialog');
const button = (root, label) => root.findAllByType('button').find(node => text(node).trim() === label);
const header = () => renderer.root.findAllByType('header')[0];
const writes = () => usersActionTest.calls.filter(call => /^(create|invite|update|delete|request)/.test(call.method));
async function render() {
  await act(async () => {
    renderer = TestRenderer.create(React.createElement(React.Fragment, null,
      React.createElement(WorkspaceTopBar, { onCreate: () => usersActionTest.genericCreates++,
        onSave() {}, onExport() {}, onOpenSearch() {} }), React.createElement(UsersPage)));
  });
}
async function clickHeader(label = 'Add User') {
  await act(async () => button(header(), label).props.onClick());
}
async function fillForm() {
  for (const [placeholder, value] of [['Avery Thompson', 'Synthetic Tester'], ['avery@zodo.ca', 'synthetic@example.test']]) {
    await act(async () => formComponent().findByProps({ placeholder }).props.onChange({ target: { value } }));
  }
}
async function submitForm() {
  await act(async () => formComponent().findByType('form').props.onSubmit({ preventDefault() {} }));
}

for (const path of ['/users', '/demo/users']) {
  test(`${path}: header opens and reopens the user form, not the command palette or another module`, async () => {
    usersActionTest.path = path;
    await render();
    assert.equal(formComponent().props.isOpen, false);
    await clickHeader();
    assert.equal(formComponent().props.isOpen, true);
    assert.equal(usersActionTest.genericCreates, 0);
    assert.deepEqual(writes(), []);
    await act(async () => button(formComponent(), 'Cancel').props.onClick());
    assert.equal(formComponent().props.isOpen, false);
    await clickHeader();
    assert.equal(formComponent().props.isOpen, true);
  });
}
test('global create shortcut uses the scoped Users action rather than text matching', async () => {
  await render();
  const marker = renderer.root.find(node => typeof node.type === 'string' && node.props['data-workspace-create-event']);
  globalThis.document = { querySelector: selector => {
    assert.equal(selector, '[data-workspace-create-event]');
    return { dataset: { workspaceCreateEvent: marker.props['data-workspace-create-event'] },
      getBoundingClientRect: () => ({ width: 900, height: 600 }) };
  } };
  window.getComputedStyle = () => ({ display: 'block', visibility: 'visible' });
  await act(async () => assert.equal(await triggerCreateUiAction(), true));
  assert.equal(formComponent().props.isOpen, true);
  assert.deepEqual(writes(), []);
});
test('Add User clears editing selection rather than modifying an existing user', async () => {
  await render();
  const row = renderer.root.find(node => node.type?.name === 'UserRow');
  await act(async () => row.props.onEdit());
  assert.equal(formComponent().props.user.id, sampleUser.id);
  await act(async () => formComponent().props.onClose());
  await clickHeader();
  assert.equal(formComponent().props.user, null);
});
test('mobile create button opens the same user form', async () => {
  usersActionTest.mobile = true;
  await render();
  await act(async () => renderer.root.findByProps({ 'aria-label': 'Create Team Item' }).props.onClick());
  assert.equal(formComponent().props.isOpen, true);
  assert.deepEqual(writes(), []);
});
test('Invite Users remains a separate invite dialog', async () => {
  await render();
  await clickHeader('Invite Users');
  assert.equal(inviteComponent().props.isOpen, true);
  assert.equal(formComponent().props.isOpen, false);
});
for (const label of ['Add User', 'Invite Users']) {
  test(`${label} rejects view-only access at action time`, async () => {
    await render();
    localStorage.setItem('employee', JSON.stringify({ id: 'viewer', role: { name: 'staff' } }));
    localStorage.setItem('permissions', JSON.stringify(['users.view']));
    await clickHeader(label);
    assert.equal(formComponent().props.isOpen, false);
    assert.equal(inviteComponent().props.isOpen, false);
    assert.equal(usersActionTest.toasts.at(-1).title, 'Access denied');
    assert.deepEqual(writes(), []);
  });
}
test('explicit users.create permission is sufficient without an administrator role', async () => {
  localStorage.setItem('employee', JSON.stringify({ id: 'creator', role: { name: 'staff' } }));
  localStorage.setItem('permissions', JSON.stringify(['users.view', 'users.create']));
  await render();
  await clickHeader();
  assert.equal(formComponent().props.isOpen, true);
});
test('listeners are removed on leaving the page', async () => {
  const removed = [];
  const remove = window.removeEventListener.bind(window);
  window.removeEventListener = (name, ...args) => { removed.push(name); remove(name, ...args); };
  await render();
  await act(async () => renderer.unmount());
  assert.ok(removed.includes('zodo:users-create'));
  assert.ok(removed.includes('zodo:users-invite'));
});
test('failed saves preserve the open form and entered values; successful retry closes it', async () => {
  await render();
  await clickHeader();
  await fillForm();
  usersActionTest.failure = true;
  await submitForm();
  assert.equal(formComponent().props.isOpen, true);
  assert.equal(formComponent().findByProps({ placeholder: 'Avery Thompson' }).props.value, 'Synthetic Tester');
  assert.equal(usersActionTest.toasts.at(-1).title, 'Save Failed');
  usersActionTest.failure = false;
  await submitForm();
  assert.equal(formComponent().props.isOpen, false);
  assert.equal(usersActionTest.toasts.at(-1).title, 'Invitation Sent');
});
test('revoked permission also prevents submission of an already open form', async () => {
  await render();
  await clickHeader();
  await fillForm();
  localStorage.setItem('employee', JSON.stringify({ id: 'viewer', role: { name: 'staff' } }));
  localStorage.setItem('permissions', JSON.stringify(['users.view']));
  await submitForm();
  assert.equal(formComponent().props.isOpen, true);
  assert.equal(usersActionTest.toasts.at(-1).title, 'Access denied');
  assert.deepEqual(writes(), []);
});
test('create without email delegates unique password generation to the backend', async () => {
  await render();
  await clickHeader();
  await fillForm();
  await act(async () => formComponent().findByType('mock-Switch').props.onCheckedChange(false));
  await submitForm();
  assert.deepEqual(writes(), [{ method: 'createUser', args: [{ email: 'synthetic@example.test',
    firstName: 'Synthetic', lastName: 'Tester', phone: null, roleId: 'staff', department: null, position: null }] }]);
  assert.equal(formComponent().props.isOpen, false);
  assert.match(usersActionTest.toasts.at(-1).description, /Reset Password/);
});
test('email transport failure does not claim invitation delivery or offer duplicate creation', async () => {
  usersActionTest.sent = false;
  await render();
  await clickHeader();
  await fillForm();
  await submitForm();
  assert.equal(formComponent().props.isOpen, false);
  assert.equal(usersActionTest.toasts.at(-1).title, 'User Created - Email Not Sent');
  assert.equal(writes().length, 1);
});
for (const path of ['/users', '/demo/users']) {
  test(`${path}: route actions map the top bar to the Users page's scoped events`, async () => {
    const copy = routeCopy(path);
    assert.equal(copy.action, 'Add User');
    assert.equal(copy.primaryEvent, 'zodo:users-create');
    assert.equal(copy.secondaryAction, 'Invite Users');
    assert.equal(copy.secondaryEvent, 'zodo:users-invite');
    usersActionTest.path = path;
    await render();
    const actions = header().findAll(node => node.type === 'button' && /\bpl-btn\b/.test(node.props.className ?? ''))
      .map(node => text(node).trim());
    assert.deepEqual(actions, ['Invite Users', 'Add User']);
  });
}
