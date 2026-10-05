import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

const require = createRequire(import.meta.url);
const frontend = fileURLToPath(new URL('../', import.meta.url));
let state;
let mounted;
const toast = (value) => state.toasts.push(value);
const http = {
  async get(path, options) {
    state.requests.push({ path, params: options?.params });
    if (!(path in state.responses)) throw new Error(`Unmocked HTTP request: ${path}`);
    return { data: await state.responses[path](options?.params) };
  },
};
const Fragment = ({ children }) => children;

function mockedRequire(name) {
  if (name === '@/lib/axios') return http;
  if (name === '@/types/api') return apiTypes;
  if (name === '@/features/dashboard') return dashboardService;
  if (name === '@/features/notifications') return {
    getNotifications: async (params) => (await http.get('/notifications', { params })).data,
    markAllAsRead: async () => { throw new Error('Unexpected notification mutation'); },
  };
  if (name === '@/features/demo/demo-data') return demoData;
  if (name.endsWith('/DemoContext')) return { isDemoPath: (path) => path === '/demo' || path.startsWith('/demo/') };
  if (name.endsWith('/usePermissionAccess')) return {
    useCanPerformAction: (module, action = 'view') => state.permissions.includes(`${module}.${action}`),
  };
  if (name.endsWith('/workspace-branding')) return { useWorkspaceBranding: () => ({ branding: { companyName: 'QA Roofing' } }) };
  if (name.endsWith('/useWorkspaceProfile')) return { useWorkspaceProfile: () => ({ name: 'QA Employee', firstName: 'QA', role: 'Employee', initials: 'QE' }) };
  if (name.endsWith('/use-toast')) return { useToast: () => ({ toast }) };
  if (name.endsWith('/WorkspaceThemeToggle')) return { WorkspaceThemeToggle: () => null };
  if (name.endsWith('/ui/skeleton')) return { Skeleton: () => React.createElement('div', { 'data-testid': 'skeleton' }) };
  if (name === 'react-router-dom') return {
    useNavigate: () => (path) => state.navigations.push(path),
    useLocation: () => ({ pathname: state.pathname }),
  };
  if (name === 'framer-motion') return { motion: new Proxy({}, { get: (_, tag) => tag }), AnimatePresence: Fragment };
  if (name.startsWith('@/')) throw new Error(`Unmocked module: ${name}`);
  return require(name);
}

async function compile(entry) {
  const result = await build({
    absWorkingDir: frontend, entryPoints: [entry], bundle: true, write: false,
    format: 'cjs', platform: 'node', tsconfig: 'tsconfig.app.json', loader: { '.css': 'empty' },
    external: ['react', 'react/jsx-runtime', 'react-router-dom', 'framer-motion', '@/*'],
  });
  const module = { exports: {} };
  new Function('require', 'module', 'exports', 'console', result.outputFiles[0].text)(
    mockedRequire, module, module.exports, { ...console, warn() {}, error() {} },
  );
  return module.exports;
}

const apiTypes = await compile('src/types/api.ts');
const dashboardService = await compile('src/features/dashboard/services/dashboard-service.ts');
const demoData = await compile('src/features/demo/demo-data.ts');
const Dashboard = (await compile('src/pages/Index.tsx')).default;
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
const payload = (overrides = {}) => ({
  leads: [], invoices: [], projects: [{ id: 'project-a', name: 'Allowed Roof Repair', status: 'ACTIVE', budget: 5000, client: { clientName: 'Allowed Client' }, jobSiteAddress: '100 Test Avenue' }],
  quotes: [], inspections: [], clients: [{ id: 'client-a', clientName: 'Allowed Client', primaryPhone: '4165550123' }],
  projectsCount: 7, clientsCount: 1, pendingTasks: 0, totalEarnings: 0, ...overrides,
});
beforeEach(() => {
  state = {
    permissions: ['dashboard.view', 'projects.view', 'clients.view', 'tasks.view'],
    pathname: '/dashboard', requests: [], navigations: [], toasts: [],
    responses: { '/dashboard/summary': () => ({ data: payload() }) },
  };
  globalThis.window = new EventTarget();
});
afterEach(async () => {
  if (mounted) await act(async () => mounted.unmount());
  mounted = undefined;
  if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
  else delete globalThis.window;
});
const mount = async () => act(async () => { mounted = TestRenderer.create(React.createElement(Dashboard)); });
const text = (node) => typeof node === 'string' || typeof node === 'number' ? String(node) : (node.children || []).map(text).join('');
const button = (label) => mounted.root.findAllByType('button').find((node) => text(node) === label);
const click = async (node) => act(async () => node.props.onClick());
const search = async (value) => act(async () => mounted.root.findByProps({ 'aria-label': 'Search dashboard' }).props.onChange({ target: { value } }));
const deferred = () => {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
};

test('restricted Employee sees allowed jobs and clients without financial or inspection sections/actions', async () => {
  await mount();
  assert.match(text(mounted.root), /Allowed Roof Repair|Allowed Client/);
  assert.match(text(mounted.root.findAllByProps({ className: 'zrd-kpi' })[0]), /Total Jobs7/);
  assert.doesNotMatch(text(mounted.root), /Estimate Queue|Pending Payments|Schedule inspection|Send Estimate|Create estimate|Inspections/);
  assert.equal(mounted.root.findAllByProps({ 'aria-label': 'Estimates' }).length, 0);
  assert.equal(mounted.root.findAllByProps({ 'aria-label': 'Open notifications' }).length, 0);
  assert.equal(mounted.root.findAllByProps({ 'aria-label': 'Create Roofing Job' }).length, 0);
  assert.equal(mounted.root.findAllByProps({ 'aria-label': 'Edit Allowed Roof Repair' }).length, 0);
  assert.deepEqual(state.requests, [{ path: '/dashboard/summary', params: {
    includeLeads: 'false', includeTasks: 'false', includeProjects: 'true', includeClients: 'true',
    includeQuotes: 'false', includeInvoices: 'false', includeInspections: 'false',
  } }]);
  await click(button('View Job'));
  assert.deepEqual(state.navigations, ['/projects/project-a']);
  await search('Allowed Client');
  const results = mounted.root.findByProps({ 'data-guidance': 'search-results' });
  assert.equal(results.findAllByType('button').length, 2);
  const profile = mounted.root.findByProps({ className: 'zrd-profile zrd-anchor' });
  await click(profile.findAllByType('button')[0]);
  assert.equal(button('Workspace settings'), undefined);
  assert.ok(button('Profile settings'));
});

test('summary fallback fetches only authorized collections', async () => {
  state.responses['/dashboard/summary'] = () => { throw new Error('Summary unavailable'); };
  state.responses['/projects'] = () => ({ data: payload().projects });
  state.responses['/clients'] = () => ({ data: payload().clients });
  await mount();
  assert.deepEqual(state.requests.map((request) => request.path).sort(), ['/clients', '/dashboard/summary', '/projects']);
  assert.match(text(mounted.root), /Allowed Roof Repair/);
  assert.match(text(mounted.root), /Allowed Client/);
});

test('notification failure never discards successful authorized dashboard data', async () => {
  state.permissions.push('notifications.view');
  state.responses['/notifications'] = () => { throw new Error('Notification access denied'); };
  await mount();
  assert.match(text(mounted.root), /Allowed Roof Repair/);
  assert.match(text(mounted.root), /Allowed Client/);
  assert.match(text(mounted.root.findAllByProps({ className: 'zrd-kpi' })[0]), /Total Jobs7/);
  await click(mounted.root.findByProps({ 'aria-label': 'Open notifications' }));
  assert.match(text(mounted.root), /Notifications are unavailable/);
  assert.equal(state.toasts.length, 0);
});

test('read-only financial and inspection access never offers create, edit, or email commands', async () => {
  state.permissions.push('quotes.view', 'invoices.view', 'leads.view');
  state.responses['/dashboard/summary'] = () => ({ data: payload({ projects: [], clients: [] }) });
  await mount();
  assert.match(text(mounted.root), /Estimate Queue|Inspections|Pending Payments/);
  assert.equal(button('Create estimate'), undefined);
  assert.equal(button('Schedule inspection'), undefined);
  assert.equal(button('Add client'), undefined);
  await click(mounted.root.findByProps({ 'aria-label': 'Estimates' }));
  assert.equal(button('New Estimate'), undefined);
  assert.equal(button('Email Client'), undefined);
  assert.ok(button('Estimate History'));
});

for (const source of ['summary', 'collection fallback']) {
  test(`pending payments show the linked invoice client through ${source}`, async () => {
    state.permissions = ['dashboard.view', 'invoices.view'];
    const invoices = [{
      id: 'invoice-551810', invoiceNumber: 'INV-551810', status: 'SENT',
      total: 1017, amountDue: 517, dueDate: '2099-12-31',
      client: { id: 'client-qa', clientName: 'QA Roof Audit', companyName: null, primaryEmail: 'qa.roof@example.invalid' },
    }];
    state.responses['/dashboard/summary'] = source === 'summary'
      ? () => ({ data: payload({ invoices }) })
      : () => { throw new Error('Summary unavailable'); };
    state.responses['/invoices'] = () => ({ data: invoices });
    await mount();
    const row = mounted.root.findByProps({ className: 'zrd-queue-row' });
    assert.equal(text(row.findAllByType('strong')[0]), 'QA Roof Audit');
    assert.match(text(row), /INV-551810/);
    assert.doesNotMatch(text(row), /Unassigned client/);
    assert.deepEqual(state.requests.map((request) => request.path), source === 'summary'
      ? ['/dashboard/summary'] : ['/dashboard/summary', '/invoices']);
    await click(row);
    assert.deepEqual(state.navigations, ['/invoice/invoice-551810']);
  });
}

test('pending invoice names prefer clientName and retain honest legacy fallbacks', async () => {
  state.permissions = ['dashboard.view', 'invoices.view'];
  const clients = [
    { clientName: ' QA Roof Audit ', companyName: 'Different Company' },
    { clientName: ' ', companyName: 'Actual Company' },
    { firstName: 'Actual', lastName: 'Recipient' },
    null,
  ];
  state.responses['/dashboard/summary'] = () => ({ data: payload({
    invoices: clients.map((client, index) => ({
      id: `invoice-${index}`, invoiceNumber: `INV-${index}`, status: 'SENT',
      total: 100, amountDue: 100, dueDate: '2099-12-31', client,
    })),
  }) });
  await mount();
  const names = mounted.root.findAllByProps({ className: 'zrd-queue-row' })
    .map((row) => text(row.findAllByType('strong')[0]));
  assert.deepEqual(names, ['QA Roof Audit', 'Actual Company', 'Actual Recipient', 'Unassigned client']);
});

test('permitted creation and editing remain available with the existing route permissions', async () => {
  state.permissions.push('projects.create', 'projects.update', 'clients.create', 'quotes.view', 'quotes.create', 'leads.view', 'leads.create', 'emails.send');
  await mount();
  assert.ok(mounted.root.findByProps({ 'aria-label': 'Create Roofing Job' }));
  assert.ok(mounted.root.findByProps({ 'aria-label': 'Edit Allowed Roof Repair' }));
  assert.ok(button('Schedule inspection'));
  assert.ok(button('Create Estimate'));
  await click(mounted.root.findByProps({ 'aria-label': 'Estimates' }));
  assert.ok(button('New Estimate'));
  assert.ok(button('Email Client'));
});

test('unrequested response collections cannot appear in restricted-role search or panels', async () => {
  state.responses['/dashboard/summary'] = () => ({ data: payload({
    quotes: [{ id: 'quote-secret', quoteNumber: 'SECRET QUOTE', total: 10000, client: { clientName: 'Secret Client' } }],
    invoices: [{ id: 'invoice-secret', invoiceNumber: 'SECRET INVOICE', total: 25000, status: 'SENT' }],
  }) });
  await mount();
  await search('SECRET');
  const results = mounted.root.findByProps({ 'data-guidance': 'search-results' });
  assert.equal(results.findAllByType('button').length, 0);
  assert.doesNotMatch(text(mounted.root), /SECRET QUOTE|SECRET INVOICE|Secret Client|Pending Payments/);
});

test('permission changes invalidate earlier dashboard requests and remove restricted sections immediately', async () => {
  const oldRequest = deferred();
  state.permissions.push('quotes.view', 'invoices.view');
  state.responses['/dashboard/summary'] = () => oldRequest.promise;
  await mount();
  state.permissions = ['dashboard.view', 'projects.view', 'clients.view'];
  state.responses['/dashboard/summary'] = () => ({ data: payload() });
  await act(async () => mounted.update(React.createElement(Dashboard)));
  assert.match(text(mounted.root), /Allowed Roof Repair/);
  await act(async () => oldRequest.resolve({ data: payload({ projects: [{ id: 'old', name: 'Old role data' }] }) }));
  assert.doesNotMatch(text(mounted.root), /Old role data|Estimate Queue|Pending Payments/);
  assert.match(text(mounted.root), /Allowed Roof Repair/);
});

test('demo retains its guidance anchors and available workflows without service requests', async () => {
  state.pathname = '/demo';
  state.permissions = [];
  await mount();
  assert.equal(state.requests.length, 0);
  assert.equal(mounted.root.findAllByProps({ className: 'zrd-kpi' }).length, 5);
  assert.ok(mounted.root.findByProps({ 'data-guidance': 'checklist-slot' }));
  assert.ok(mounted.root.findByProps({ 'data-guidance': 'dashboard-search' }));
  assert.ok(mounted.root.findByProps({ 'aria-label': 'Create Roofing Job' }));
});
