import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

const require = createRequire(import.meta.url);
const components = (names) => `import React from 'react'; ${names.map(name =>
  `export const ${name} = props => React.createElement('mock-${name}', props, props.children);`
).join('\n')}`;
const ui = components([
  'Badge', 'Label', 'Select', 'SelectContent', 'SelectItem', 'SelectTrigger', 'SelectValue',
  'Tabs', 'TabsContent', 'TabsList', 'TabsTrigger', 'Dialog', 'DialogContent', 'DialogDescription',
  'DialogFooter', 'DialogHeader', 'DialogTitle', 'AlertDialog', 'AlertDialogAction',
  'AlertDialogCancel', 'AlertDialogContent', 'AlertDialogDescription', 'AlertDialogFooter',
  'AlertDialogHeader', 'AlertDialogTitle',
  'DropdownMenu', 'DropdownMenuContent', 'DropdownMenuItem', 'DropdownMenuTrigger',
]) + `
  export const Button = props => React.createElement('button', props, props.children);
  export const Input = props => React.createElement('input', props);
  export const Textarea = props => React.createElement('textarea', props);
`;
const mocks = {
  '@/lib/axios': `export default Object.fromEntries(['get', 'post', 'put', 'delete'].map(method =>
    [method, (...args) => globalThis.employeeHeaderTest.request(method, ...args)]));`,
  '@/hooks/useIsMobile': 'export const useIsMobile = () => ({ isMobile: globalThis.employeeHeaderTest.mobile });',
  '@/features/demo/DemoContext': 'export const isDemoPath = path => /^\\/demo(?:\\/|$)/.test(path);',
  '@/components/NotificationBell': 'export const NotificationBell = () => null;',
  // WorkspaceTopBar (the Planora shell top bar) dependencies that need a browser or app providers.
  'next-themes': `export const useTheme = () => ({ theme: 'light', resolvedTheme: 'light', setTheme() {} });`,
  '@/lib/workspace-theme': 'export const setDeviceFollowsSystemTheme = () => {}; export const syncLegacyThemeStorage = () => {};',
  '@/lib/route-prefetch': 'export const prefetchProps = () => ({});',
  './DemoNotificationBell': 'export const DemoNotificationBell = () => null;',
  './WorkspaceNavigation': 'export const useWorkspaceNavigation = () => ({ activeGroup: undefined, activeItem: undefined, hrefFor: path => path });',
  './navigation': `export const fromDemoPath = path => path === '/demo' || path === '/demo/' ? '/dashboard' : path.startsWith('/demo/') ? path.slice(5) : path;`,
  '@/services/api/config': 'export const API_ORIGIN = "https://example.test";',
  '@/components/employees': components([
    'EmployeeStats', 'EmployeeCard', 'EmployeeTable', 'EmployeeFilters', 'AddEmployeeDialog',
    'EmployeeDetailPanel', 'DepartmentStats', 'DepartmentCard', 'DepartmentList', 'AddDepartmentDialog',
    'LeaveStats', 'LeaveRequestCard', 'LeaveRequestTable', 'LeaveBalanceCard', 'LeaveCalendar',
    'AddLeaveRequestDialog', 'AttendanceStatsCards', 'AttendanceSummaryCard', 'AttendanceTable',
    'AttendanceCalendar', 'CheckInOutCard',
  ]) + '\nexport * from "@/components/employees/utils";',
  '@/features/clients/components/responsive-helpers': `
    export const PullToRefreshIndicator = () => null;
    export const SwipeActionCard = ({ children }) => children;
    export const usePullToRefresh = () => ({ handlers: {}, pullDistance: 0, isRefreshing: false });
  `,
  'sonner': `export const toast = Object.fromEntries(['error', 'success', 'info'].map(kind =>
    [kind, message => globalThis.employeeHeaderTest.toasts.push({ kind, message })]));`,
  'framer-motion': `import React from 'react';
    export const motion = new Proxy({}, { get: (_, tag) => tag });`,
  'react-router-dom': `import React from 'react';
    export const useLocation = () => ({ pathname: globalThis.employeeHeaderTest.path });
    export const useInRouterContext = () => true;
    export const useNavigate = () => globalThis.employeeHeaderTest.navigate;
    export const useSearchParams = () => [globalThis.employeeHeaderTest.searchParams];
    export const Link = ({ to, ...props }) => React.createElement('a', { href: to, ...props });
  `,
};
async function compile(entry) {
  const result = await build({
    absWorkingDir: fileURLToPath(new URL('../', import.meta.url)), entryPoints: [entry],
    bundle: true, write: false, format: 'cjs', platform: 'node', target: 'node20',
    tsconfig: 'tsconfig.app.json', loader: { '.css': 'empty' }, external: ['react', 'react/jsx-runtime'],
    plugins: [{ name: 'employee-header-mocks', setup(builder) {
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
const { WorkspaceTopBar } = await compile('src/components/shell/WorkspaceTopBar.tsx');
const { routeCopy } = await compile('src/components/shell/route-actions.ts');
const Departments = (await compile('src/pages/employees/Departments.tsx')).default;
const LeaveRequests = (await compile('src/pages/employees/LeaveRequests.tsx')).default;
const Attendance = (await compile('src/pages/employees/Attendance.tsx')).default;
const AllEmployees = (await compile('src/pages/employees/AllEmployees.tsx')).default;
const originals = Object.fromEntries(['window', 'localStorage', 'navigator', 'employeeHeaderTest'].map(key =>
  [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
let renderer;
const summary = {
  totalEmployees: 0, presentCount: 0, absentCount: 0, lateCount: 0, halfDayCount: 0,
  onLeaveCount: 0, totalWorkingDays: 0, averageCheckIn: null, averageWorkHours: 0, overtimeHours: 0,
};
beforeEach(() => {
  const memory = new Map();
  globalThis.localStorage = {
    getItem: key => memory.get(key) ?? null,
    setItem: (key, value) => memory.set(key, String(value)),
  };
  globalThis.window = new EventTarget();
  window.localStorage = localStorage;
  window.setTimeout = () => 0;
  window.clearTimeout = () => {};
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {} });
  localStorage.setItem('employee', JSON.stringify({ id: 'employee-test', role: { name: 'admin' } }));
  localStorage.setItem('permissions', JSON.stringify(['employees.view', 'employees.create']));
  globalThis.employeeHeaderTest = {
    path: '/employees/departments', mobile: false, calls: [], toasts: [], genericCreates: 0,
    searchParams: new URLSearchParams(), navigate() {},
    async request(method, path, data) {
      this.calls.push({ method, path, data });
      const value = path.includes('/summary') ? summary
        : path.endsWith('/current') ? { isCheckedIn: false, activeEntry: null }
        : path === '/employees/departments' ? [{ id: 'department-test', name: 'Roofing', code: 'ROOF' }]
        : [];
      return { data: { data: value } };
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
const headerButton = label => renderer.root.findByType('header').findAllByType('button')
  .find(node => text(node).trim() === label);
const dialog = name => renderer.root.findByType(`mock-${name}`);
async function render(Page) {
  await act(async () => {
    renderer = TestRenderer.create(React.createElement(React.Fragment, null,
      React.createElement(WorkspaceTopBar, {
        onCreate: () => employeeHeaderTest.genericCreates++,
        onSave() {}, onExport() {}, onOpenSearch() {},
      }), Page ? React.createElement(Page) : null));
  });
}
async function clickHeader(label) {
  assert.ok(headerButton(label), `Missing header action: ${label}`);
  await act(async () => headerButton(label).props.onClick());
  assert.equal(employeeHeaderTest.genericCreates, 0);
}
const creationRoutes = [
  ['/employees/departments', 'Add Department', 'zodo:departments-create', Departments, 'AddDepartmentDialog'],
  ['/employees/leave-requests', 'Request Leave', 'zodo:leave-requests-create', LeaveRequests, 'AddLeaveRequestDialog'],
  ['/employees', 'Add Employee', 'zodo:employees-create', AllEmployees, 'AddEmployeeDialog'],
];
for (const path of ['/kanban', '/demo/kanban']) {
  test(`${path} header dispatches scoped create and priority events without generic navigation`, async () => {
    employeeHeaderTest.path = path;
    localStorage.setItem('permissions', JSON.stringify(['tasks.view', 'tasks.create']));
    let creates = 0;
    const priorities = [];
    window.addEventListener('zodo:kanban-create', () => creates++);
    window.addEventListener('zodo:kanban-priority', event => priorities.push(event.detail));
    await render();
    await clickHeader('Add Task');
    assert.equal(creates, 1);
    const filter = renderer.root.findByProps({ 'aria-label': 'Priority filter' });
    await act(async () => filter.props.onChange({ target: { value: 'urgent' } }));
    assert.deepEqual(priorities, ['urgent']);
    assert.equal(employeeHeaderTest.calls.length, 0);
  });
}
for (const [path, label, event, Page, dialogName] of creationRoutes) {
  test(`${label} header opens its existing dialog without generic palette or mutation`, async () => {
    employeeHeaderTest.path = path;
    await render(Page);
    assert.equal(dialog(dialogName).props.open, false);
    await clickHeader(label);
    assert.equal(dialog(dialogName).props.open, true);
    assert.ok(employeeHeaderTest.calls.every(call => call.method === 'get'));
    const marker = renderer.root.find(node => typeof node.type === 'string' && node.props['data-workspace-create-event'] === event);
    assert.ok(marker);
    await act(async () => dialog(dialogName).props.onOpenChange(false));
    await clickHeader(label);
    assert.equal(dialog(dialogName).props.open, true);
  });
  test(`${label} demo header uses the scoped event without a generic create`, async () => {
    employeeHeaderTest.path = `/demo${path}`;
    let events = 0;
    window.addEventListener(event, () => events++);
    await render();
    await clickHeader(label);
    assert.equal(events, 1);
    assert.equal(employeeHeaderTest.calls.length, 0);
  });
  test(`${label} page removes its scoped listener on unmount`, async () => {
    employeeHeaderTest.path = path;
    const originalRemove = window.removeEventListener.bind(window);
    const removed = [];
    window.removeEventListener = (name, listener, options) => {
      removed.push(name);
      originalRemove(name, listener, options);
    };
    await render(Page);
    await act(async () => renderer.unmount());
    assert.ok(removed.includes(event));
  });
}
test('Add Department clears an existing edit selection before opening the create form', async () => {
  localStorage.setItem('permissions', JSON.stringify(['employees.view', 'employees.create', 'employees.update']));
  await render(Departments);
  const card = renderer.root.findByType('mock-DepartmentCard');
  await act(async () => card.props.onEdit(card.props.department));
  assert.equal(dialog('AddDepartmentDialog').props.editingDepartment.id, 'department-test');
  await clickHeader('Add Department');
  assert.equal(dialog('AddDepartmentDialog').props.editingDepartment, undefined);
  const values = { name: 'Repairs', code: 'REPAIR', budget: 0, headId: '' };
  await act(async () => dialog('AddDepartmentDialog').props.onSubmit(values));
  assert.deepEqual(employeeHeaderTest.calls.filter(call => call.method !== 'get'), [
    { method: 'post', path: '/employees/departments', data: { ...values, headId: null } },
  ]);
});
for (const [path, label, , Page, dialogName] of creationRoutes.filter(([, label]) => label !== 'Request Leave')) {
  test(`${label} header is hidden for a restricted member`, async () => {
    employeeHeaderTest.path = path;
    localStorage.setItem('employee', JSON.stringify({ id: 'employee-test', role: { name: 'employee' } }));
    localStorage.setItem('permissions', JSON.stringify(['employees.view']));
    await render(Page);
    // Without employees.create the button is not offered at all (the server would refuse it).
    assert.equal(headerButton(label), undefined);
    assert.equal(dialog(dialogName).props.open, false);
    // employees.view may load the list (#100); creating anything must not happen.
    assert.equal(employeeHeaderTest.calls.filter(call => call.method !== 'get').length, 0);
  });
}
test('Request Leave works for a self-service employee and keeps the existing submit endpoint', async () => {
  employeeHeaderTest.path = '/employees/leave-requests';
  localStorage.setItem('employee', JSON.stringify({ id: 'employee-test', role: { name: 'employee' } }));
  localStorage.setItem('permissions', '[]');
  await render(LeaveRequests);
  await clickHeader('Request Leave');
  assert.equal(dialog('AddLeaveRequestDialog').props.open, true);
  assert.ok(employeeHeaderTest.calls.some(call => call.path === '/employees/leave-requests/my'));
  assert.ok(!employeeHeaderTest.calls.some(call => call.path === '/employees/leave-requests'));
  const values = { leaveType: 'annual', startDate: '2026-10-06', endDate: '2026-10-07', reason: 'Synthetic QA' };
  await act(async () => dialog('AddLeaveRequestDialog').props.onSubmit(values));
  assert.deepEqual(employeeHeaderTest.calls.filter(call => call.method !== 'get'), [
    { method: 'post', path: '/employees/leave-requests', data: values },
  ]);
});
test('Request Time Off quick action and mobile creation still open the same leave dialog', async () => {
  employeeHeaderTest.path = '/employees/leave-requests';
  employeeHeaderTest.mobile = true;
  await render(LeaveRequests);
  const quickAction = renderer.root.findAllByType('button').find(node => text(node).trim() === 'Request Time Off');
  await act(async () => quickAction.props.onClick());
  assert.equal(dialog('AddLeaveRequestDialog').props.open, true);
  await act(async () => dialog('AddLeaveRequestDialog').props.onOpenChange(false));
  await act(async () => renderer.root.findAllByType('button').find(node => node.props['aria-label'] === 'Request Leave').props.onClick());
  assert.equal(dialog('AddLeaveRequestDialog').props.open, true);
});
for (const role of ['admin', 'employee']) {
  test(`Attendance Refresh reloads ${role} records, summaries and selected calendar without mutations`, async () => {
    employeeHeaderTest.path = '/employees/attendance';
    localStorage.setItem('employee', JSON.stringify({ id: 'employee-test', role: { name: role } }));
    await render(Attendance);
    const calendar = renderer.root.findAllByType('mock-AttendanceCalendar')[0];
    await act(async () => calendar.props.onMonthChange(new Date(2026, 8, 1)));
    employeeHeaderTest.calls.length = 0;
    await clickHeader('Refresh');
    const calls = employeeHeaderTest.calls;
    assert.ok(calls.every(call => call.method === 'get'));
    assert.ok(calls.some(call => call.path.endsWith('/current')));
    assert.ok(calls.some(call => call.path.includes('/summary')));
    const recordsPath = `/employees/attendance${role === 'admin' ? '' : '/my'}`;
    const records = calls.filter(call => call.path === recordsPath);
    assert.equal(records.length, 2);
    assert.ok(records.some(call => call.data.params.dayFrom?.slice(5, 7) === '09'));
    if (role === 'employee') {
      assert.ok(calls.every(call => call.path.endsWith('/my') || call.path.endsWith('/current')));
    }
    await act(async () => renderer.unmount());
    employeeHeaderTest.calls.length = 0;
    window.dispatchEvent(new Event('zodo:attendance-refresh'));
    assert.equal(employeeHeaderTest.calls.length, 0);
  });
}
for (const [path, label, event] of [...creationRoutes, ['/employees/attendance', 'Refresh', 'zodo:attendance-refresh']]) {
  test(`${path} route actions give the top bar ${label} wired to ${event}`, () => {
    for (const route of [path, `/demo${path}`]) {
      const copy = routeCopy(route);
      assert.equal(copy.action, label);
      assert.equal(copy.primaryEvent, event);
      assert.equal(copy.showPriority, false);
    }
  });
}
// Final QA: top-bar create buttons follow the role's permissions instead of
// being shown and then refused by the server.
const { routeActionPermissions } = await compile('src/components/shell/route-actions.ts');
const anyHeaderButton = label => renderer.root.findByType('header').findAllByType('button')
  .find(node => text(node).includes(label));
for (const [path, label, needed] of [
  ['/leads', 'Add Lead', 'leads.create'],
  ['/client-list', 'Add Client', 'clients.create'],
  ['/contacts', 'Add Client', 'contacts.create'],
  ['/employees', 'Add Employee', 'employees.create'],
  ['/users', 'Add User', 'users.create'],
  ['/roles', 'New Role', 'roles.create'],
  ['/settings/company', 'Save Changes', 'settings.update'],
  ['/dashboard', 'Create Roofing Job', 'projects.create'],
]) {
  test(`${path} hides "${label}" without ${needed} and shows it with it`, async () => {
    assert.equal(routeActionPermissions(path).primary, needed);
    employeeHeaderTest.path = path;
    localStorage.setItem('employee', JSON.stringify({ id: 'viewer-test', role: { name: 'Viewer' } }));
    localStorage.setItem('permissions', JSON.stringify(['leads.view', 'clients.view', 'contacts.view', 'employees.view', 'users.view', 'roles.view', 'settings.view']));
    await render();
    assert.equal(anyHeaderButton(label), undefined);
    await act(async () => renderer.unmount());
    localStorage.setItem('permissions', JSON.stringify([needed]));
    await render();
    assert.ok(anyHeaderButton(label));
  });
}
test('/users hides Invite Users without users.create', async () => {
  employeeHeaderTest.path = '/users';
  localStorage.setItem('permissions', JSON.stringify(['users.view']));
  await render();
  assert.equal(anyHeaderButton('Invite Users'), undefined);
});
test('leave requests stay open to everyone', () => {
  assert.equal(routeActionPermissions('/employees/leave-requests').primary, undefined);
});
// Departments: row edit/delete and the mobile add button follow employees.update/delete/create.
test('Departments hides row edit/delete without employees.update/delete', async () => {
  employeeHeaderTest.path = '/employees/departments';
  await render(Departments);
  const card = renderer.root.findByType('mock-DepartmentCard');
  assert.equal(card.props.onEdit, undefined);
  assert.equal(card.props.onDelete, undefined);
});
test('Departments offers row edit/delete with employees.update and employees.delete', async () => {
  employeeHeaderTest.path = '/employees/departments';
  localStorage.setItem('permissions', JSON.stringify(['employees.view', 'employees.update', 'employees.delete']));
  await render(Departments);
  const card = renderer.root.findByType('mock-DepartmentCard');
  assert.equal(typeof card.props.onEdit, 'function');
  assert.equal(typeof card.props.onDelete, 'function');
});
test('Departments mobile add button needs employees.create', async () => {
  employeeHeaderTest.path = '/employees/departments';
  employeeHeaderTest.mobile = true;
  localStorage.setItem('permissions', JSON.stringify(['employees.view']));
  await render(Departments);
  const fab = () => renderer.root.findAllByType('button').find(node => node.props['aria-label'] === 'Add Department');
  assert.equal(fab(), undefined);
  await act(async () => renderer.unmount());
  localStorage.setItem('permissions', JSON.stringify(['employees.view', 'employees.create']));
  await render(Departments);
  assert.ok(fab());
});
