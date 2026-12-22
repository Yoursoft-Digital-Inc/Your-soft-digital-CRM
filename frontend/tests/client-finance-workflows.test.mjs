import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { build } from 'esbuild';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

const require = createRequire(import.meta.url);
const frontend = fileURLToPath(new URL('../', import.meta.url));
const baseline = process.env.WORKFLOW_QA_BASELINE === '1';
let state;
let mounted;
const ui = new Map();
const toast = (message) => state.toasts.push(message);
const Presence = ({ children }) => children;
const component = (name) => {
  if (!ui.has(name)) {
    const tags = { Button: 'button', Input: 'input', Textarea: 'textarea', Label: 'label' };
    const Stub = ({ children, ...props }) => {
      if (['Dialog', 'AlertDialog', 'Drawer'].includes(name) && !props.open) return null;
      return React.createElement(tags[name] || `mock-${name}`, props, children);
    };
    Stub.displayName = name;
    ui.set(name, Stub);
  }
  return ui.get(name);
};
const moduleProxy = (get) => new Proxy({}, { get: (_, key) => key === '__esModule' ? true : get(key) });
const api = (name, ...args) => {
  state.calls.push({ name, args });
  if (!(name in state.api)) throw new Error(`Unmocked API: ${name}`);
  return Promise.resolve().then(() => state.api[name](...args));
};
const quoteHttp = Object.fromEntries(['get', 'post', 'put'].map((method) => [method, async (path, value) => {
  state.httpCalls.push({ method, path, value });
  const respond = state.httpResponses[`${method} ${path}`];
  if (!respond) throw new Error(`Unmocked HTTP request: ${method} ${path}`);
  return { data: await respond(value) };
}]));

function mockedRequire(name) {
  if (name === '@/features/billing/components/InvoicePaymentLink') return { InvoicePaymentLink: () => null };
  if (name === '@/lib/axios') return quoteHttp;
  if (name === '@/types/api') return apiTypes;
  if (name === '@/services/api/pagination') return pagination;
  if (name === '@/features/quotes') return moduleProxy((key) => (...args) => state.useQuoteHttp ? quoteService[key](...args) : api(key, ...args));
  if (name === '@/features/clients/services/clients-service') return moduleProxy((key) => (...args) => state.useQuoteHttp ? clientService[key](...args) : api(key, ...args));
  if (name === 'framer-motion') return { motion: moduleProxy((tag) => tag), AnimatePresence: Presence };
  if (name === 'react-router-dom') return {
    Link: component('Link'),
    useNavigate: () => (path) => state.navigations.push(path),
    useParams: () => state.params,
    useLocation: () => ({ pathname: '/invoice' }),
    useSearchParams: () => [state.searchParams, (next) => { state.searchParams = next; }],
  };
  if (name.endsWith('/use-toast')) return { useToast: () => ({ toast }) };
  if (name.includes('/components/ui/')) return moduleProxy(component);
  if (name.endsWith('/useIsMobile')) return { useIsMobile: () => ({ isMobile: Boolean(state.isMobile), isTablet: false }) };
  if (name.endsWith('/usePermissionAccess')) return { useCanPerformAction: () => true, useHasPermission: () => true };
  if (name.endsWith('/useWorkspaceProfile')) return { useWorkspaceProfile: () => ({ name: 'QA', role: 'Admin', initials: 'QA' }) };
  if (name.endsWith('/responsive-helpers')) return moduleProxy((key) => key === 'usePullToRefresh'
    ? () => ({ handlers: {}, pullDistance: state.pullDistance ?? 0, isRefreshing: state.isRefreshing ?? false }) : component(key));
  if (name.endsWith('/roofing-operations')) return roofingOperations;
  if (name.endsWith('/RoofingStageRail')) return { RoofingStageRail: component('RoofingStageRail') };
  if (name.endsWith('/AiInsightBadge')) return { AiInsightBadge: () => null, getClientInsights: () => [] };
  if (name.endsWith('/NotificationBell')) return { NotificationBell: () => null };
  if (name === '@/components/forms/FormIllustration') return { FormIllustration: component('FormIllustration') };
  if (name === '@/components/forms/FormShell') return moduleProxy(component);
  if (name.endsWith('/WorkspaceThemeToggle')) return { WorkspaceThemeToggle: () => null };
  if (name.endsWith('/AddressAutocompleteInput')) return () => null;
  if (name.endsWith('/invoice-tax')) return { canadianProvinces: [], getInvoiceTaxDefaults: () => ({}), getRecordedInvoiceTaxRate: () => 0 };
  if (name.endsWith('/ActivityTimeline')) return { ActivityTimeline: () => null };
  if (name.endsWith('/InspectionEditor')) return (props) => state.renderInspectionEditor ? React.createElement(inspectionEditor.default, props) : null;
  if (name.endsWith('/InspectionPhotoSection')) return component('InspectionPhotoSection');
  if (name.endsWith('/ComposeEmailSheet')) return { ComposeEmailSheet: () => null };
  if (name.endsWith('/WhatsAppActionButton')) return { WhatsAppActionButton: () => null };
  if (name.endsWith('/DemoContext')) return { isDemoPath: () => false, BLOCKED_MESSAGE: 'Mock demo block' };
  if (name === '@/lib/utils') return { cn: (...parts) => parts.filter(Boolean).join(' ') };
  // All services are intercepted, including mutation functions. No HTTP client is loaded.
  // The duplicate payload builder is pure: use the real one (QA-1 #73).
  if (name.startsWith('@/features/') || name.startsWith('@/services/')) return moduleProxy((key) => key === 'buildDuplicateInvoicePayload' ? invoiceServiceReal.buildDuplicateInvoicePayload : (...args) => api(key, ...args));
  // Planora template kit (the dashboard's cards): presentational only, never rendered here.
  // Page headings: the finance and Planora page frames fall back to their own titles.
  if (name === '@/config/crm-pages') return { resolveCrmPage: () => undefined, CRM_PAGE_META: [] };
  // esbuild hands a default import over as the module itself, so the stub module is also a component.
  if (name.startsWith('@/components/planora/')) return new Proxy(component('PlanoraDefault'), {
    get: (target, key) => key === '__esModule' ? false : key in target ? target[key] : component(String(key)),
  });
  if (name.startsWith('@/')) throw new Error(`Unmocked module: ${name}`);
  return require(name);
}

async function compile(page, exports = [], directory = 'pages', extension = 'tsx') {
  const entry = `src/${directory}/${page}.${extension}`;
  const result = await build({
    absWorkingDir: frontend, entryPoints: [entry], bundle: true,
    write: false, format: 'cjs', platform: 'node', tsconfig: 'tsconfig.app.json',
    loader: { '.css': 'empty' },
    external: ['react', 'react/jsx-runtime', 'react-router-dom', 'framer-motion', '@/*'],
    plugins: [{ name: 'test-only-exports', setup(builder) {
      builder.onLoad({ filter: new RegExp(`/${directory}/${page}\\.${extension}$`) }, async ({ path }) => {
        const source = baseline
          ? execFileSync('git', ['show', `HEAD:frontend/${entry}`], { cwd: frontend, encoding: 'utf8' })
          : await readFile(path, 'utf8');
        return { contents: source + (exports.length ? `\nexport { ${exports.join(', ')} };` : ''), loader: 'tsx' };
      });
    } }],
  });
  const module = { exports: {} };
  new Function('require', 'module', 'exports', result.outputFiles[0].text)(mockedRequire, module, module.exports);
  return module.exports;
}

const apiTypes = await compile('api', [], 'types', 'ts');
const pagination = await compile('pagination', [], 'services/api', 'ts');
const quoteService = await compile('quotes-service', [], 'features/quotes/services', 'ts');
const clientService = await compile('clients-service', [], 'features/clients/services', 'ts');
const invoiceServiceReal = await compile('invoice-service', [], 'features/invoices/services', 'ts');
const roofingOperations = await compile('roofing-operations', [], 'features/projects', 'ts');
const quotes = await compile('Quotes', ['QuoteFormDialog', 'QuoteRow', 'MobileQuoteCard', 'mapApiQuote', 'StatCard']);
const clients = await compile('ClientList', ['ClientRow', 'MobileClientCard']);
const groups = await compile('ClientGroups', ['GroupCard']);
const inspectionEditor = await compile('InspectionEditor', ['BasicField'], 'components/inspections');
const inspectionForm = await compile('InspectionForm', [], 'pages/Inspections');
const clientDetail = await compile('ClientDetail');
const invoices = await compile('Invoice', ['InvoiceRow', 'MobileInvoiceCard', 'normalizeInvoice', 'StatCard']);
const detail = await compile('InvoiceDetail');
const payments = await compile('Payments', ['PaymentCreateWorkspace']);
const dashboard = await compile('Index', ['projectView']);
const projects = await compile('Projects', ['EmptyState', 'ProjectCard', 'ProjectRow']);
const projectDetail = await compile('ProjectDetail', ['StatCard']);
const invoiceForm = await compile('CreateInvoice', ['mapInvoiceItemsToFormItems', 'LineItemRow', 'mapApiClientToInvoiceClient', 'getInvoiceContactFields', 'invoiceSchema'], 'components/invoices');
const addInvoice = await compile('AddInvoiceDialog', [], 'components/invoices');
const invoiceContracts = await compile('invoice', [], '../../packages/contracts', 'ts');
const quoteData = await compile('quotes-data', [], 'pages', 'ts');
const invoiceMath = await compile('invoice-form-calculations', [], 'components/invoices', 'ts');
const originals = Object.fromEntries(['window', 'localStorage', 'requestAnimationFrame', 'document', 'URL'].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));

beforeEach(() => {
  state = {
    calls: [], toasts: [], navigations: [], downloads: [], blobs: [], timers: [], revoked: [], params: { id: 'invoice-a' }, searchParams: new URLSearchParams(),
    httpCalls: [], httpResponses: {},
    api: {
      getGroups: () => [], getClients: () => [], getLeads: () => [], getEstimates: () => [], getQuotes: () => ({ data: [] }), getInvoices: () => [],
      getTasks: () => [], getProjects: () => [], getFiles: () => [], getEmails: () => [], getAllInspections: () => [],
      getAllQuotes: async () => (await state.api.getQuotes()).data,
      getAllInvoices: (...args) => state.api.getInvoices(...args),
      getAllProjects: (...args) => state.api.getProjects(...args),
    },
  };
  globalThis.window = Object.assign(new EventTarget(), { navigator: { onLine: true }, setTimeout: (callback) => state.timers.push(callback) });
  globalThis.localStorage = { getItem: () => null };
  globalThis.requestAnimationFrame = () => 0;
  globalThis.URL = class extends originals.URL.value {
    static createObjectURL(blob) { state.blobs.push(blob); return 'blob:mock-csv'; }
    static revokeObjectURL(url) { state.revoked.push(url); }
  };
  globalThis.document = {
    body: { appendChild() {} },
    createElement: () => ({ click() { state.downloads.push({ href: this.href, filename: this.download }); }, remove() {} }),
  };
});
afterEach(async () => {
  if (mounted) await act(async () => mounted.unmount());
  mounted = undefined;
  for (const [key, descriptor] of Object.entries(originals)) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else delete globalThis[key];
  }
});
const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
const mount = async (Component, props = {}) => {
  await act(async () => { mounted = TestRenderer.create(React.createElement(Component, props)); });
  return mounted;
};
const update = async (Component, props = {}) => {
  await act(async () => mounted.update(React.createElement(Component, props)));
};
const text = (node) => typeof node === 'string' || typeof node === 'number' ? String(node) : (node.children || []).map(text).join('');
const button = (label) => mounted.root.findAllByType('button').find((node) => text(node) === label);
const change = async (node, value) => act(async () => node.props.onChange({ target: { value } }));
const submit = async () => act(async () => mounted.root.findByType('form').props.onSubmit({ preventDefault() {} }));
const quote = (overrides = {}) => ({
  id: 'quote-a', quoteNumber: 'Q-A', title: 'Roof A', clientId: 'client-a', clientName: 'Client A',
  items: [{ id: 'item-a', description: 'Roof', quantity: 1, rate: 1000, amount: 1000 }],
  subtotal: 1000, tax: 130, taxRate: 13, discount: 0, total: 1130, status: 'draft', priority: 'medium',
  currency: 'USD', validUntil: '2026-12-01', createdAt: '2026-10-01', ...overrides,
});
const invoice = (id = 'invoice-a', overrides = {}) => ({
  id, invoiceNumber: id.toUpperCase(), client: { id: 'client-a', clientName: 'Client A' },
  status: 'DRAFT', currency: 'CAD', subtotal: 1000, taxAmount: 130, taxRate: 13,
  discountAmount: 0, total: 1130, amountPaid: 0, amountDue: 1130,
  issueDate: '2026-10-01', dueDate: '2026-12-01', createdAt: '2026-10-01',
  items: [{ id: 'item-a', description: 'Roof', quantity: 1, unitPrice: 1000, amount: 1000 }], ...overrides,
});

test('quote editor loads each selected record and resets when reopened for create', async () => {
  const props = { isOpen: false, quote: null, onClose() {}, onSubmit: async () => true };
  await mount(quotes.QuoteFormDialog, props);
  await update(quotes.QuoteFormDialog, { ...props, isOpen: true, quote: quote() });
  const title = () => mounted.root.findAllByType('input').find((node) => node.props.placeholder?.startsWith('e.g. Asphalt'));
  assert.equal(title().props.value, 'Roof A');
  await update(quotes.QuoteFormDialog, { ...props, isOpen: true, quote: quote({ id: 'quote-b', title: 'Roof B' }) });
  assert.equal(title().props.value, 'Roof B');
  await update(quotes.QuoteFormDialog, props);
  await update(quotes.QuoteFormDialog, { ...props, isOpen: true });
  assert.equal(title().props.value, '');
});

test('quote editor submits the recorded rate separately from tax amount and retains currency', async () => {
  let payload;
  await mount(quotes.QuoteFormDialog, { isOpen: true, quote: quote(), onClose() {}, onSubmit: async (data) => { payload = data; return true; } });
  assert.equal(mounted.root.findAllByType('input').find((node) => node.props.max === 100).props.value, 13);
  await submit();
  assert.equal(payload.taxRate, 13);
  assert.equal(payload.tax, 130);
  assert.equal(payload.total, 1130);
  assert.equal(payload.currency, 'USD');
});

test('quote form keeps inputs available after save failure and blocks dismissal while pending', async () => {
  let closes = 0;
  const pending = deferred();
  await mount(quotes.QuoteFormDialog, { isOpen: true, quote: quote(), onClose: () => closes++, onSubmit: () => pending.promise });
  let saving;
  await act(async () => { saving = mounted.root.findByType('form').props.onSubmit({ preventDefault() {} }); });
  assert.equal(closes, 0);
  assert.equal(mounted.root.findAllByType('button').find((node) => node.props.type === 'submit').props.disabled, true);
  await act(async () => mounted.root.findByType(component('Dialog')).props.onOpenChange(false));
  assert.equal(closes, 0);
  await act(async () => { pending.resolve(false); await saving; });
  assert.equal(closes, 0);
  assert.equal(mounted.root.findAllByType('input').find((node) => node.props.max === 100).props.value, 13);
});

test('No attachment never submits the Select sentinel as a roof-estimate UUID', async () => {
  let payload;
  state.api.getEstimates = () => [{ id: 'estimate-a', clientId: 'client-a', address: 'Roof', roofAreaSqft: 1000, totalEstimate: 5000 }];
  await mount(quotes.QuoteFormDialog, { isOpen: true, quote: quote({ roofEstimateId: 'estimate-a' }), onClose() {}, onSubmit: async (data) => { payload = data; return true; } });
  const select = mounted.root.findAllByType(component('Select')).find((node) => node.props.value === 'estimate-a');
  await act(async () => select.props.onValueChange('none'));
  await submit();
  assert.equal(payload.roofEstimateId, undefined);
});

test('quote mapping preserves zero and fractional API rates', () => {
  for (const rate of [0, 7.25]) {
    assert.equal(quotes.mapApiQuote({ ...quote(), status: 'DRAFT', taxAmount: 72.5, taxRate: rate, discountAmount: 0 }).taxRate, rate);
  }
});

test('create and edit quote handlers forward edited tax rates', async () => {
  const apiQuote = { ...quote(), status: 'DRAFT', taxAmount: 130, taxRate: 13, discountAmount: 0, client: { id: 'client-a', clientName: 'Client A' } };
  state.api.getQuotes = () => ({ data: [apiQuote] });
  state.api.createQuote = () => ({});
  state.api.updateQuote = () => ({});
  await mount(quotes.default);
  let saved;
  await act(async () => { saved = await mounted.root.findByType(quotes.QuoteFormDialog).props.onSubmit(quote({ taxRate: 0 })); });
  assert.equal(saved, true);
  assert.equal(state.calls.find((call) => call.name === 'createQuote').args[0].taxRate, 0);
  await act(async () => mounted.root.findByType(quotes.QuoteRow).props.onEdit());
  await act(async () => { saved = await mounted.root.findByType(quotes.QuoteFormDialog).props.onSubmit(quote({ taxRate: 7.25 })); });
  assert.equal(saved, true);
  assert.equal(state.calls.find((call) => call.name === 'updateQuote').args[1].taxRate, 7.25);
});

test('editing quote line items cannot mutate the displayed record before saving', async () => {
  const original = quote();
  await mount(quotes.QuoteFormDialog, { isOpen: true, quote: original, onClose() {}, onSubmit: async () => true });
  await change(mounted.root.findByProps({ placeholder: 'Tear-off, underlayment, shingles, flashing, cleanup' }), 'Unsaved edit');
  assert.equal(original.items[0].description, 'Roof');
  await change(mounted.root.findAllByType('input').find((node) => node.props.value === 1000), '2000');
  assert.equal(original.items[0].rate, 1000);
  assert.equal(original.items[0].amount, 1000);
});

test('duplicating quotes retains the recipient and actual tax rate', async () => {
  state.api.getQuotes = () => ({ data: [{ ...quote(), status: 'DRAFT', taxAmount: 72.5, taxRate: 7.25, discountAmount: 0, client: { id: 'client-a', clientName: 'Client A' } }] });
  state.api.createQuote = () => ({});
  await mount(quotes.default);
  await act(async () => mounted.root.findByType(quotes.QuoteRow).props.onDuplicate());
  const payload = state.calls.find((call) => call.name === 'createQuote').args[0];
  assert.equal(payload.clientId, 'client-a');
  assert.equal(payload.taxRate, 7.25);
});

test('quote list recovers its page after deleting the last quote on that page', async () => {
  state.api.getQuotes = () => ({ data: Array.from({ length: 11 }, (_, index) => ({ ...quote({ id: `quote-${index}` }), status: 'DRAFT', taxAmount: 130, taxRate: 13, discountAmount: 0 })) });
  state.api.deleteQuote = () => undefined;
  await mount(quotes.default);
  await act(async () => button('2').props.onClick());
  await act(async () => mounted.root.findByType(quotes.QuoteRow).props.onDelete());
  await act(async () => mounted.root.findByType(component('AlertDialogAction')).props.onClick());
  assert.equal(mounted.root.findAllByType(quotes.QuoteRow).length, 10);
});

test('client search from page two returns matching first-page rows', async () => {
  state.api.getClients = () => Array.from({ length: 11 }, (_, index) => ({ id: `client-${index}`, clientName: `Client ${index}`, primaryEmail: '', status: 'ACTIVE' }));
  await mount(clients.default);
  await act(async () => button('2').props.onClick());
  assert.equal(mounted.root.findAllByType(clients.ClientRow).length, 1);
  await change(mounted.root.findByProps({ placeholder: 'Search clients...' }), ' Client 0 ');
  assert.deepEqual(mounted.root.findAllByType(clients.ClientRow).map((node) => node.props.client.clientName), ['Client 0']);
});

test('client filters reset pagination even when the matching page count stays the same', async () => {
  state.api.getClients = () => Array.from({ length: 24 }, (_, index) => ({ id: `client-${index}`, clientName: `Client ${index}`, primaryEmail: '', status: index < 21 ? 'ACTIVE' : 'INACTIVE' }));
  await mount(clients.default);
  await act(async () => button('3').props.onClick());
  const status = mounted.root.findAllByType(component('Select')).find((node) => node.props.value === 'all');
  await act(async () => status.props.onValueChange('Active'));
  assert.equal(mounted.root.findAllByType(clients.ClientRow)[0].props.client.clientName, 'Client 0');
});

test('invoice list recovers its page after the last row is deleted', async () => {
  state.api.getInvoices = () => Array.from({ length: 11 }, (_, index) => invoice(`invoice-${index}`));
  state.api.deleteInvoice = () => undefined;
  await mount(invoices.default);
  await act(async () => button('2').props.onClick());
  await act(async () => mounted.root.findByType(invoices.InvoiceRow).props.onDelete());
  await act(async () => mounted.root.findByType(component('AlertDialogAction')).props.onClick());
  assert.equal(mounted.root.findAllByType(invoices.InvoiceRow).length, 10);
});

test('invoice list duplication preserves the recorded tax rate', async () => {
  state.api.getInvoices = () => [invoice()];
  state.api.createInvoice = () => invoice('invoice-copy');
  await mount(invoices.default);
  await act(async () => mounted.root.findByType(invoices.InvoiceRow).props.onDuplicate());
  assert.equal(state.calls.find((call) => call.name === 'createInvoice').args[0].taxRate, 13);
});

test('invoice detail duplication preserves the recorded tax rate', async () => {
  state.api.getInvoiceById = () => invoice();
  state.api.createInvoice = () => invoice('invoice-copy');
  await mount(detail.default);
  await act(async () => button('Duplicate').props.onClick());
  assert.equal(state.calls.find((call) => call.name === 'createInvoice').args[0].taxRate, 13);
});

test('invoice detail ignores an earlier route response arriving after the current invoice', async () => {
  const first = deferred();
  state.api.getInvoiceById = (id) => id === 'invoice-a' ? first.promise : invoice('invoice-b');
  await mount(detail.default);
  state.params = { id: 'invoice-b' };
  await update(detail.default);
  await act(async () => first.resolve(invoice('invoice-a')));
  assert.match(text(mounted.root), /INVOICE-B/);
  assert.doesNotMatch(text(mounted.root), /INVOICE-A/);
});

test('failed invoice navigation cannot retain the previous customer invoice', async () => {
  state.api.getInvoiceById = () => invoice();
  await mount(detail.default);
  state.api.getInvoiceById = () => Promise.reject(new Error('Mock missing invoice'));
  state.params = { id: 'missing' };
  await update(detail.default);
  assert.doesNotMatch(text(mounted.root), /INVOICE-A/);
  assert.equal(button('Duplicate'), undefined);
});

test('payment amount can be cleared and a new record has no fabricated reference', async () => {
  await mount(payments.PaymentCreateWorkspace, { invoices: [invoice()], payments: [], demoMode: false, canCreate: true, onRecorded() {}, onShowHistory() {} });
  const amount = () => mounted.root.findByProps({ inputMode: 'decimal' });
  assert.equal(amount().props.value, '1130');
  const reference = mounted.root.findAllByType('input').find((node) => !node.props.type && !node.props.inputMode);
  assert.equal(reference.props.value, '');
  await change(amount(), '');
  assert.equal(amount().props.value, '');
  assert.equal(state.calls.length, 0);
});

const recentPayment = (id, status) => ({
  id, status, amount: 500, paymentMethod: 'CREDIT_CARD', paymentDate: '2026-10-05',
  createdAt: '2026-10-05', updatedAt: '2026-10-05',
  client: { id: `client-${id}`, clientName: id },
  invoice: { id: `invoice-${id}`, invoiceNumber: id, currency: 'CAD', status: 'SENT' },
});

test('recent demo payments show pending Johnson/Northview separately from completed Patel', async () => {
  let historyOpens = 0;
  await mount(payments.PaymentCreateWorkspace, {
    invoices: [],
    payments: [recentPayment('Patel', 'COMPLETED'), recentPayment('Johnson', 'PENDING'), recentPayment('Northview', 'PENDING')],
    demoMode: true, canCreate: true, onRecorded() {}, onShowHistory: () => historyOpens++,
  });
  const rows = mounted.root.findAllByProps({ className: 'cp-recent-item' });
  assert.equal(rows.length, 3);
  assert.match(text(rows[0]), /Payment received/);
  assert.equal(text(rows[0].findByProps({ className: 'cp-status paid' })), 'Paid');
  for (const row of rows.slice(1)) {
    assert.match(text(row), /Payment pending/);
    assert.doesNotMatch(text(row), /Payment received|Paid/);
    assert.equal(row.findAllByProps({ className: 'cp-status paid' }).length, 0);
    assert.equal(text(row.findAllByType('span').find((node) => node.props.className?.startsWith('cp-status '))), 'Pending');
    await act(async () => row.props.onClick());
  }
  assert.equal(historyOpens, 2);
  assert.equal(state.calls.length, 0);
});

test('recent production payments without a status retain received and Paid semantics', async () => {
  await mount(payments.PaymentCreateWorkspace, {
    invoices: [], payments: [recentPayment('recorded', undefined), recentPayment('completed', 'COMPLETED'), recentPayment('paid', 'PAID')],
    demoMode: false, canCreate: true, onRecorded() {}, onShowHistory() {},
  });
  const rows = mounted.root.findAllByProps({ className: 'cp-recent-item' });
  assert.equal(rows.length, 3);
  for (const row of rows) {
    assert.match(text(row), /Payment received/);
    assert.equal(text(row.findByProps({ className: 'cp-status paid' })), 'Paid');
  }
  assert.equal(state.calls.length, 0);
});

test('recent payments never turn other explicit statuses into received payments', async () => {
  await mount(payments.PaymentCreateWorkspace, {
    invoices: [], payments: [recentPayment('pending', ' pending '), recentPayment('failed', 'FAILED'), recentPayment('refunded', 'REFUNDED')],
    demoMode: false, canCreate: true, onRecorded() {}, onShowHistory() {},
  });
  const rows = mounted.root.findAllByProps({ className: 'cp-recent-item' });
  for (const [index, status] of ['pending', 'failed', 'refunded'].entries()) {
    assert.match(text(rows[index]), new RegExp(`Payment ${status}`));
    assert.doesNotMatch(text(rows[index]), /Payment received|Paid/);
    assert.equal(rows[index].findAllByProps({ className: 'cp-status paid' }).length, 0);
  }
  assert.equal(state.calls.length, 0);
});

const client = (id = 'client-a') => ({ id, clientName: id.toUpperCase(), primaryEmail: '', primaryPhone: '', status: 'ACTIVE', clientType: 'BUSINESS', currency: 'CAD' });

test('client outstanding amount uses amountDue without subtracting payments twice', async () => {
  state.params = { id: 'client-a' };
  state.api.getClientById = () => client();
  state.api.getInvoices = () => [
    invoice('partial', { status: 'PARTIALLY_PAID', total: 1000, amountPaid: 400, amountDue: 600 }),
    invoice('settled', { status: 'SENT', total: 1000, amountPaid: 900, amountDue: 0 }),
    invoice('legacy', { status: 'SENT', total: 100, amountPaid: 20, amountDue: undefined }),
  ];
  await mount(clientDetail.default);
  assert.match(text(mounted.root), /Outstanding Amount\$680\.00/);
});

test('client navigation isolates related records from delayed responses for the previous client', async () => {
  const first = deferred();
  state.params = { id: 'client-a' };
  state.api.getClientById = (id) => id === 'client-a' ? first.promise : client('client-b');
  await mount(clientDetail.default);
  state.params = { id: 'client-b' };
  await update(clientDetail.default);
  await act(async () => first.resolve(client('client-a')));
  assert.match(text(mounted.root), /CLIENT-B/);
  assert.doesNotMatch(text(mounted.root), /CLIENT-A/);
});

test('missing client shows a retryable error instead of a blank page', async () => {
  state.params = { id: 'missing' };
  state.api.getClientById = () => null;
  await mount(clientDetail.default);
  assert.match(text(mounted.root), /Unable to load this client/);
  state.api.getClientById = () => client();
  await act(async () => button('Retry').props.onClick());
  assert.match(text(mounted.root), /CLIENT-A/);
});

test('client CSV export downloads all filtered rows, escapes text, and neutralizes formulas', async () => {
  state.api.getClients = () => [
    { id: 'client-a', clientName: 'Roof "A", Inc.\nNorth', primaryEmail: 'a@example.test', primaryPhone: '+15551234567', status: 'ACTIVE', tags: '=1+1' },
    { id: 'client-b', clientName: 'Excluded', primaryEmail: 'b@example.test', status: 'ACTIVE' },
  ];
  await mount(clients.default);
  await change(mounted.root.findByProps({ placeholder: 'Search clients...' }), 'Roof');
  const action = mounted.root.findAllByType(component('DropdownMenuItem')).find((node) => text(node).includes('Export as CSV'));
  await act(async () => action.props.onClick());
  assert.deepEqual(state.downloads, [{ href: 'blob:mock-csv', filename: 'clients.csv' }]);
  assert.match(state.blobs[0].type, /^text\/csv/);
  const csv = await state.blobs[0].text();
  assert.match(csv, /"Client","Company","Contact","Email"/);
  assert.match(csv, /"Roof ""A"", Inc\.\nNorth"/);
  assert.match(csv, /"'\+15551234567"/);
  assert.match(csv, /"'=1\+1"/);
  assert.doesNotMatch(csv, /Excluded/);
  state.timers.forEach((callback) => callback());
  assert.deepEqual(state.revoked, ['blob:mock-csv']);
});

test('empty client CSV export still contains headers and offers no fake Excel/PDF exports', async () => {
  await mount(clients.default);
  const menu = mounted.root.findAllByType(component('DropdownMenuItem'));
  assert.equal(menu.some((node) => /Export as (Excel|PDF)/.test(text(node))), false);
  await act(async () => menu.find((node) => text(node).includes('Export as CSV')).props.onClick());
  assert.match(await state.blobs[0].text(), /^"Client","Company"/);
});

test('client rows do not require forwarded refs from popLayout transitions', async () => {
  state.api.getClients = () => [client()];
  await mount(clients.default);
  assert.equal(mounted.root.findAllByType(clients.ClientRow).length, 1);
  const transitions = mounted.root.findAllByType(Presence);
  assert.ok(transitions.length > 0);
  assert.ok(transitions.every((node) => node.props.mode !== 'popLayout'));
});

test('dashboard projects use the converted client name and job site address', () => {
  const result = dashboard.projectView({ id: 'project-qa', name: 'QA Roof Audit', client: { clientName: 'QA Client' }, jobSiteAddress: '100 Test Avenue', jobSiteCity: 'Toronto', jobSiteState: 'ON' });
  assert.equal(result.name, 'QA Roof Audit');
  assert.equal(result.client, 'QA Client');
  assert.equal(result.address, '100 Test Avenue, Toronto, ON');
});

test('dashboard project adapter retains legacy names and location fallbacks', () => {
  assert.equal(dashboard.projectView({ id: 'a', client: { companyName: 'Legacy Client' }, location: 'Ottawa' }).client, 'Legacy Client');
  assert.equal(dashboard.projectView({ id: 'a', location: 'Ottawa' }).address, 'Ottawa');
  assert.equal(dashboard.projectView({ id: 'a', clientName: 'Direct Client' }).client, 'Direct Client');
  assert.equal(dashboard.projectView({ id: 'a' }).address, 'Address pending');
});

test('templates empty state offers Create Template and respects create permissions', async () => {
  let created = 0;
  const props = { canCreate: true, isTemplate: true, onCreate: () => created++ };
  await mount(projects.EmptyState, props);
  assert.equal(button('Create Roofing Job'), undefined);
  await act(async () => button('Create Template').props.onClick());
  assert.equal(created, 1);
  await update(projects.EmptyState, { ...props, canCreate: false });
  assert.equal(button('Create Template'), undefined);
  await update(projects.EmptyState, { ...props, isTemplate: false });
  assert.ok(button('Create Roofing Job'));
});

test('empty invoices display honest activity and methods with no fabricated trends', async () => {
  await mount(invoices.default);
  const content = text(mounted.root);
  assert.match(content, /No invoice activity recorded\./);
  assert.match(content, /No payment methods recorded\./);
  assert.doesNotMatch(content, /INV001|INV002|INV003|15,000|\+12%|45%|30%|15%|10%/);
  assert.ok(mounted.root.findAllByType(invoices.StatCard).every((node) => node.props.trend == null));
});

for (const amountPaid of [0, 250]) {
  test(`invoice metric cards retain their layout without invented historical bars (paid=${amountPaid})`, async () => {
    state.api.getInvoices = () => amountPaid ? [invoice('actual-invoice', { amountPaid })] : [];
    await mount(invoices.default);
    const cards = mounted.root.findAllByType(invoices.StatCard);
    assert.ok(cards.length > 0);
    for (const card of cards) {
      assert.equal(card.findAllByType('i').length, 0);
      assert.ok(card.findAllByType('div').some((node) => node.props.className === 'mt-4 h-8' && node.props['aria-hidden'] === 'true'));
    }
  });
}

test('invoice activity, payment methods, and collected total derive from real records', async () => {
  state.api.getInvoices = () => [invoice('actual-invoice', { status: 'PARTIAL', amountPaid: 250, payments: [
    { id: 'p1', paymentMethod: 'CREDIT_CARD', paymentDate: '2026-10-02', amount: 100 },
    { id: 'p2', paymentMethod: 'BANK_TRANSFER', paymentDate: '2026-10-03', amount: 150 },
  ] })];
  await mount(invoices.default);
  const content = text(mounted.root);
  assert.match(content, /Payment received/);
  assert.match(content, /ACTUAL-INVOICE/);
  assert.match(content, /CREDIT CARD50%/);
  assert.match(content, /BANK TRANSFER50%/);
  assert.doesNotMatch(content, /No invoice activity|No payment methods|INV001/);
  const paid = mounted.root.findAllByType(invoices.StatCard).find((node) => node.props.title === 'Paid');
  assert.equal(paid.props.value, '$250.00');
});

test('quote statistics have no fabricated period trends', async () => {
  await mount(quotes.default);
  const cards = mounted.root.findAllByType(quotes.StatCard);
  assert.ok(cards.length > 0);
  assert.ok(cards.every((node) => node.props.trend == null));
});

test('unsupported payment actions are disabled and missing email is honest', async () => {
  await mount(payments.PaymentCreateWorkspace, { invoices: [invoice()], payments: [], demoMode: false, canCreate: true, onRecorded() {}, onShowHistory() {} });
  for (const label of ['Email Receipt Unavailable', 'Custom Allocation Unavailable', 'Upload Unavailable', 'PDF Receipts Unavailable']) {
    const action = mounted.root.findAllByType('button').find((node) => text(node).trim() === label);
    assert.equal(action?.props.disabled, true, label);
    assert.equal(action?.props.onClick, undefined, label);
  }
  const emailOption = mounted.root.findAllByType('button').find((node) => text(node).startsWith('Email Receipts Unavailable'));
  assert.equal(emailOption.props.disabled, true);
  assert.match(text(mounted.root), /No email on file/);
  assert.doesNotMatch(text(mounted.root), /client@example\.com/);
  assert.equal(state.calls.length, 0);
});

test('recording a payment sends only supported fields and never claims receipt delivery', async () => {
  let recorded = 0;
  state.api.createPayment = () => ({ id: 'mock-payment' });
  await mount(payments.PaymentCreateWorkspace, { invoices: [invoice()], payments: [], demoMode: false, canCreate: true, onRecorded() { recorded++; }, onShowHistory() {} });
  await change(mounted.root.findByType('textarea'), 'Customer transfer');
  await act(async () => button(' Record Payment').props.onClick());
  const payload = state.calls.find((call) => call.name === 'createPayment').args[0];
  assert.deepEqual(Object.keys(payload).sort(), ['amount', 'invoiceId', 'notes', 'paymentDate', 'paymentMethod', 'reference']);
  assert.equal(payload.notes, 'Customer transfer');
  assert.equal(payload.reference, null);
  assert.equal(recorded, 1);
  assert.deepEqual(state.toasts.at(-1), { title: 'Payment recorded', description: 'The invoice balance was updated.' });
});

test('invoice preview discounts before tax for fixed and percentage discounts', () => {
  for (const [discount, discountType] of [[100, 'fixed'], [10, 'percentage']]) {
    assert.deepEqual(invoiceMath.invoiceFormTotals([{ amount: 1000 }], discount, discountType, { gst: 0, pst: 0, hst: 13 }), {
      subtotal: 1000, discount: 100, invalidDiscount: false, gst: 0, pst: 0, hst: 117, total: 1017,
    });
  }
});

test('invoice amounts retain recorded zero or adjusted line totals and round half-up cents', () => {
  assert.equal(invoiceMath.invoiceLineAmount({ amount: 0, quantity: 2, unitPrice: 100 }), 0);
  assert.equal(invoiceMath.invoiceLineAmount({ lineTotal: 75, quantity: 2, unitPrice: 100 }), 75);
  assert.equal(invoiceMath.invoiceLineAmount({ quantity: 3, unitPrice: 0.335 }), 1.01);
  assert.equal(invoiceMath.invoiceLineAmount({ amount: 1.005 }), 1.01);
  assert.equal(invoiceMath.invoiceFormTotals([{ amount: 1.005 }, { amount: 1.005 }], 0, 'fixed', { gst: 0, pst: 0, hst: 0 }).subtotal, 2.02);
});

test('invoice tax splits preserve the backend aggregate rounding and validate discounts', () => {
  const totals = invoiceMath.invoiceFormTotals([{ amount: 0.05 }], 0, 'fixed', { gst: 5, pst: 8, hst: 0 });
  assert.deepEqual([totals.gst, totals.pst, totals.total], [0, 0.01, 0.06]);
  for (const discount of [-1, 1000.01]) {
    assert.equal(invoiceMath.invoiceFormTotals([{ amount: 1000 }], discount, 'fixed', { gst: 0, pst: 0, hst: 13 }).invalidDiscount, true);
  }
  const fullDiscount = invoiceMath.invoiceFormTotals([{ amount: 1000 }], 100, 'percentage', { gst: 0, pst: 0, hst: 13 });
  assert.equal(fullDiscount.invalidDiscount, false);
  assert.equal(fullDiscount.total, 0);
});

test('loading invoice items preserves reported line amounts and zero quantities', () => {
  const rows = invoiceForm.mapInvoiceItemsToFormItems([
    { id: 'a', quantity: 2, unitPrice: 100, amount: 75 },
    { id: 'b', quantity: 0, unitPrice: 100, amount: 0 },
    { id: 'c', quantity: 2, unitPrice: 100, lineTotal: 50 },
  ], { gst: 0, pst: 0, hst: 13 });
  assert.deepEqual(rows.map((row) => row.amount), [75, 0, 50]);
  assert.equal(rows[1].quantity, 0);
});

test('line row only recalculates a preserved amount when quantity or rate changes', async () => {
  const values = { quantity: 2, rate: 100, amount: 75 };
  const writes = [];
  const props = { index: 0, item: {}, register: () => ({}), control: {}, watch: (key) => values[key.split('.').at(-1)], setValue: (key, value) => writes.push([key, value]), remove() {}, errors: {}, taxRates: { gst: 0, pst: 0, hst: 13 }, products: [], onSelectProduct() {} };
  await mount(invoiceForm.LineItemRow, props);
  assert.equal(writes.some(([key]) => key.endsWith('.amount')), false);
  await update(invoiceForm.LineItemRow, { ...props, taxRates: { gst: 5, pst: 0, hst: 0 } });
  assert.equal(writes.some(([key]) => key.endsWith('.amount')), false);
  values.quantity = 3;
  await update(invoiceForm.LineItemRow, props);
  assert.deepEqual(writes.find(([key]) => key.endsWith('.amount')), ['items.0.amount', 300]);
});

test('quote title and project name survive create, API refetch, remount, and edit', async () => {
  let stored;
  state.api.getQuotes = () => ({ data: stored ? [structuredClone(stored)] : [] });
  state.api.createQuote = (payload) => {
    stored = { ...payload, id: 'quote-persisted', quoteNumber: 'QT-00001', status: 'DRAFT', client: { id: payload.clientId, clientName: 'QA Roof Audit', primaryEmail: 'qa@example.test' }, subtotal: 1000, taxAmount: 130, total: 1130, createdAt: '2026-10-05' };
    return structuredClone(stored);
  };
  state.api.updateQuote = (_id, payload) => {
    stored = { ...stored, ...payload };
    return structuredClone(stored);
  };
  await mount(quotes.default);
  const original = quote({ title: 'QA roof repair estimate', projectName: 'Roofing \u2014 QA Roof Audit' });
  await act(async () => mounted.root.findByType(quotes.QuoteFormDialog).props.onSubmit(original));
  assert.equal(stored.title, original.title);
  assert.equal(stored.projectName, original.projectName);
  assert.equal(stored.taxRate, 13);
  await act(async () => mounted.unmount());
  await mount(quotes.default);
  const row = mounted.root.findByType(quotes.QuoteRow);
  assert.equal(row.props.quote.title, original.title);
  assert.equal(row.props.quote.projectName, original.projectName);
  assert.equal(row.props.quote.quoteNumber, 'QT-00001');
  assert.equal(row.props.quote.clientEmail, 'qa@example.test');
  await act(async () => row.props.onEdit());
  const titleInput = mounted.root.findByProps({ placeholder: 'e.g. Asphalt Shingle Roof Replacement' });
  assert.equal(titleInput.props.value, original.title);
  await change(titleInput, 'Revised roof repair estimate');
  await change(mounted.root.findByProps({ placeholder: 'e.g. Johnson Residence Roof Replacement' }), '');
  await submit();
  assert.equal(stored.title, 'Revised roof repair estimate');
  assert.equal(stored.projectName, null);
  assert.equal(mounted.root.findByType(quotes.QuoteRow).props.quote.title, 'Revised roof repair estimate');
});

test('quote duplication preserves persisted title and project name', async () => {
  state.api.getQuotes = () => ({ data: [{ ...quote(), projectName: 'Roofing Project', status: 'DRAFT', taxAmount: 130, taxRate: 13, discountAmount: 0 }] });
  state.api.createQuote = () => ({});
  await mount(quotes.default);
  await act(async () => mounted.root.findByType(quotes.QuoteRow).props.onDuplicate());
  const payload = state.calls.find((call) => call.name === 'createQuote').args[0];
  assert.equal(payload.title, 'Roof A');
  assert.equal(payload.projectName, 'Roofing Project');
});

test('legacy quotes do not invent a persisted title from the quote number', async () => {
  state.api.getQuotes = () => ({ data: [{ ...quote(), title: null, projectName: null, quoteNumber: 'QT-00001', status: 'DRAFT' }] });
  await mount(quotes.default);
  const row = mounted.root.findByType(quotes.QuoteRow);
  assert.equal(row.props.quote.title, '');
  assert.equal(row.props.quote.projectName, undefined);
  assert.equal(text(row).split('QT-00001').length - 1, 1);
  assert.match(text(row), /Untitled estimate/);
});

test('quote response mapping retains real client and lead recipient emails', () => {
  const base = { ...quote(), status: 'DRAFT' };
  assert.equal(quotes.mapApiQuote({ ...base, client: { primaryEmail: ' primary@example.test ', contacts: [{ email: 'contact@example.test' }] } }).clientEmail, 'primary@example.test');
  assert.equal(quotes.mapApiQuote({ ...base, client: { contacts: [{ email: 'contact@example.test' }] } }).clientEmail, 'contact@example.test');
  assert.equal(quotes.mapApiQuote({ ...base, client: null, lead: { email: 'lead@example.test' } }).clientEmail, 'lead@example.test');
  assert.equal(quotes.mapApiQuote({ ...base, client: null, lead: null }).clientEmail, undefined);
});

for (const isMobile of [false, true]) {
  test(`quote HTTP service -> page -> create/reload/edit form retains client email on ${isMobile ? 'mobile' : 'desktop'}`, async () => {
    state.isMobile = isMobile;
    state.useQuoteHttp = true;
    const client = { id: 'client-a', clientName: 'QA Roof Audit', primaryEmail: 'qa@example.test', contacts: [] };
    let directoryEmail = client.primaryEmail;
    let stored;
    state.httpResponses = {
      'get /clients': () => ({ data: [{ ...client, primaryEmail: directoryEmail }], meta: { page: 1, totalPages: 1 } }),
      'get /quotes': () => ({ data: stored ? [structuredClone(stored)] : [], meta: { page: 1, totalPages: 1 } }),
      'post /quotes': (payload) => {
        stored = { ...payload, id: 'quote-persisted', quoteNumber: 'QT-00001', status: 'DRAFT', client, subtotal: 1000, taxAmount: 130, total: 1130, createdAt: '2026-10-05' };
        return { data: structuredClone(stored) };
      },
      'put /quotes/quote-persisted': (payload) => {
        stored = { ...stored, ...payload };
        return { data: structuredClone(stored) };
      },
    };
    state.searchParams = new URLSearchParams('action=create');
    await mount(quotes.default);
    await change(mounted.root.findByProps({ placeholder: 'e.g. Asphalt Shingle Roof Replacement' }), 'QA roof repair estimate');
    await change(mounted.root.findByProps({ placeholder: 'Search clients...' }), 'QA Roof');
    await act(async () => button('QA Roof Auditqa@example.test').props.onClick());
    assert.equal(mounted.root.findByProps({ placeholder: 'homeowner@example.com' }).props.value, client.primaryEmail);
    await change(mounted.root.findByProps({ placeholder: 'Tear-off, underlayment, shingles, flashing, cleanup' }), 'Roof repair');
    const rate = mounted.root.findAllByType('input').find((node) => node.props.type === 'number' && node.props.value === 0);
    await change(rate, '1000');
    await submit();
    assert.equal(stored.clientId, client.id);
    assert.equal(stored.total, 1130);
    directoryEmail = 'directory@example.test';
    await act(async () => mounted.unmount());
    await mount(quotes.default);
    const record = mounted.root.findByType(isMobile ? quotes.MobileQuoteCard : quotes.QuoteRow);
    assert.equal(record.props.quote.clientEmail, client.primaryEmail);
    if (isMobile) {
      await act(async () => record.props.onTap());
      await act(async () => button('Edit').props.onClick());
    } else {
      const edit = record.findAllByType(component('DropdownMenuItem')).find((node) => text(node) === 'Edit Quote');
      await act(async () => edit.props.onClick());
    }
    assert.equal(mounted.root.findByType(quotes.QuoteFormDialog).props.quote.clientEmail, client.primaryEmail);
    assert.equal(mounted.root.findByProps({ placeholder: 'homeowner@example.com' }).props.value, client.primaryEmail);
    await change(mounted.root.findByProps({ placeholder: 'e.g. Asphalt Shingle Roof Replacement' }), 'Revised repair');
    await submit();
    assert.equal(stored.title, 'Revised repair');
    assert.equal(state.httpCalls.filter((call) => call.method === 'post').length, 1);
    assert.equal(state.httpCalls.filter((call) => call.method === 'put').length, 1);
    assert.equal(state.calls.some((call) => ['getAllQuotes', 'createQuote', 'updateQuote', 'getClients'].includes(call.name)), false);
  });
}

for (const enteredEmail of [undefined, 'billing@example.test', '']) {
  test(`quote edit hydrates missing relation email from current client without overwriting ${JSON.stringify(enteredEmail)}`, async () => {
    const pending = deferred();
    state.useQuoteHttp = true;
    state.httpResponses = {
      'get /quotes': () => ({ data: [{ ...quote(), status: 'DRAFT', client: { id: 'client-a', clientName: 'QA Roof Audit' } }], meta: { page: 1, totalPages: 1 } }),
      'get /clients': () => pending.promise,
    };
    await mount(quotes.default);
    await act(async () => mounted.root.findByType(quotes.QuoteRow).props.onEdit());
    const email = () => mounted.root.findByProps({ placeholder: 'homeowner@example.com' });
    assert.equal(email().props.value, '');
    if (enteredEmail !== undefined) await change(email(), enteredEmail);
    await act(async () => pending.resolve({ data: [{ id: 'client-a', clientName: 'QA Roof Audit', primaryEmail: 'current@example.test' }], meta: { page: 1, totalPages: 1 } }));
    assert.equal(email().props.value, enteredEmail ?? 'current@example.test');
  });
}

test('quote edit ignores a closed form lookup and only hydrates the current selected client', async () => {
  const previous = deferred();
  const current = deferred();
  let requests = 0;
  state.api.getClients = () => (++requests === 1 ? previous.promise : current.promise);
  state.api.getQuotes = () => ({ data: ['a', 'b'].map((id) => ({ ...quote({ id: `quote-${id}` }), status: 'DRAFT', client: { id: `client-${id}`, clientName: `Client ${id}` } })) });
  await mount(quotes.default);
  await act(async () => mounted.root.findAllByType(quotes.QuoteRow)[0].props.onEdit());
  await act(async () => mounted.root.findByType(quotes.QuoteFormDialog).props.onClose());
  await act(async () => mounted.root.findAllByType(quotes.QuoteRow)[1].props.onEdit());
  const email = () => mounted.root.findByProps({ placeholder: 'homeowner@example.com' }).props.value;
  await act(async () => previous.resolve([{ id: 'client-b', primaryEmail: 'stale@example.test' }]));
  assert.equal(email(), '');
  await act(async () => current.resolve([
    { id: 'client-a', primaryEmail: 'wrong-client@example.test' },
    { id: 'client-b', primaryEmail: 'correct-client@example.test' },
  ]));
  assert.equal(email(), 'correct-client@example.test');
});

for (const [status, linkedProjectId, label] of [
  ['draft', undefined, 'Send'],
  ['accepted', undefined, 'Convert'],
  ['accepted', 'project-a', 'View'],
]) {
  test(`mobile quote ${status}/${label} uses separate native controls and independent actions`, async () => {
    let opens = 0;
    let actions = 0;
    await mount(quotes.MobileQuoteCard, { quote: quote({ status, linkedProjectId }), isSelected: false, onTap: () => opens++, onQuickAction: () => actions++ });
    const group = mounted.root.findByProps({ role: 'group' });
    assert.equal(group.type, 'div');
    assert.equal(group.props.onClick, undefined);
    assert.equal(group.props.tabIndex, undefined);
    const controls = mounted.root.findAllByType('button');
    assert.equal(controls.length, 2);
    for (const control of controls) {
      assert.equal(control.props.type, 'button');
      assert.notEqual(control.props.tabIndex, -1);
      for (let ancestor = control.parent; ancestor; ancestor = ancestor.parent) {
        assert.notEqual(ancestor.type, 'button');
        assert.notEqual(ancestor.props.role, 'button');
      }
    }
    const primary = controls.find((control) => control.props['aria-label'] === 'View quote Q-A for Client A');
    assert.ok(primary);
    assert.match(primary.props.className, /focus-visible:ring-2/);
    await act(async () => primary.props.onClick());
    assert.equal(opens, 1);
    assert.equal(actions, 0);
    await act(async () => button(label).props.onClick({ stopPropagation() {} }));
    assert.equal(opens, 1);
    assert.equal(actions, 1);
    assert.equal(state.calls.length, 0);
  });
}

for (const [field, fields, expected] of [
  ['primary', { primaryEmail: 'primary@example.test', contacts: [{ email: 'contact@example.test' }] }, 'primary@example.test'],
  ['legacy contact', { primaryEmail: ' ', contactEmail: 'contact@example.test' }, 'contact@example.test'],
  ['primary contact relation', { contacts: [{ email: 'relation@example.test' }] }, 'relation@example.test'],
]) {
  test(`quote client selection fills the ${field} email and clears it for a recipient without email`, async () => {
    state.api.getClients = () => [{ id: 'client-a', clientName: 'QA Roof Audit', ...fields }, { id: 'client-b', clientName: 'No Email' }];
    await mount(quotes.QuoteFormDialog, { isOpen: true, quote: null, onClose() {}, onSubmit: async () => true });
    const search = () => mounted.root.findByProps({ placeholder: 'Search clients...' });
    await change(search(), 'QA Roof');
    const selectClient = mounted.root.findAllByType('button').find((node) => text(node).startsWith('QA Roof Audit'));
    await act(async () => selectClient.props.onClick());
    assert.equal(mounted.root.findByProps({ placeholder: 'homeowner@example.com' }).props.value, expected);
    await change(search(), 'No Email');
    await act(async () => button('No Email').props.onClick());
    assert.equal(mounted.root.findByProps({ placeholder: 'homeowner@example.com' }).props.value, '');
  });
}

test('invoice client mapping fills real primary, legacy, and contact-only details', () => {
  const relation = { contacts: [{ email: 'contact@example.test', mobilePhone: '4165550123' }] };
  for (const [fields, email, phone] of [
    [{ ...relation, primaryEmail: 'primary@example.test', primaryPhone: '4165550001' }, 'primary@example.test', '4165550001'],
    [{ primaryEmail: ' ', contactEmail: 'legacy@example.test', directPhone: '4165550002' }, 'legacy@example.test', '4165550002'],
    [relation, 'contact@example.test', '4165550123'],
    [{}, '', ''],
  ]) {
    const result = invoiceForm.mapApiClientToInvoiceClient({ id: 'client-a', clientName: 'QA Roof Audit', ...fields });
    assert.equal(result.email, email);
    assert.equal(result.phone, phone);
  }
});

test('invoice edit/review contact mapping preserves saved document contacts before client fallbacks', () => {
  const client = { primaryEmail: 'client@example.test', primaryPhone: '4165550123' };
  assert.deepEqual(invoiceForm.getInvoiceContactFields({ clientEmail: 'billing@example.test', clientPhone: '4165550001' }, client), { email: 'billing@example.test', phone: '4165550001' });
  assert.deepEqual(invoiceForm.getInvoiceContactFields({}, client), { email: 'client@example.test', phone: '4165550123' });
});

test('unpaid invoice amount cells do not render a stray zero and partial invoices retain amount due', async () => {
  const props = { invoice: invoices.normalizeInvoice(invoice('INV-2026-0662', { total: 1017, amountPaid: 0 })), isSelected: false };
  await mount(invoices.InvoiceRow, props);
  const amountCell = () => mounted.root.findAllByType('td').find((node) => node.props.className.includes('text-right'));
  assert.equal(text(amountCell()), '$1,017.00');
  await update(invoices.InvoiceRow, { ...props, invoice: { ...props.invoice, amountPaid: 100 } });
  assert.equal(text(amountCell()), '$1,017.00Due: $917.00');
});

for (const [status, canSend, canMarkPaid, label] of [
  ['DRAFT', true, true, 'Send'],
  ['SENT', true, true, 'Record Payment'],
  ['PAID', true, true, 'View'],
  ['DRAFT', false, false, 'View'],
]) {
  test(`mobile invoice ${status}/${label} uses independent native buttons, never nested controls`, async () => {
    let opens = 0;
    let quickActions = 0;
    let stopped = 0;
    await mount(invoices.MobileInvoiceCard, {
      invoice: invoices.normalizeInvoice(invoice('mobile-inv', { status })),
      isSelected: false,
      onTap: () => opens++,
      onQuickAction: () => quickActions++,
      canSend,
      canMarkPaid,
    });
    const group = mounted.root.findByProps({ role: 'group' });
    assert.equal(group.type, 'div');
    assert.equal(group.props['aria-label'], 'Invoice MOBILE-INV');
    assert.equal(group.props.onClick, undefined);
    assert.equal(group.props.tabIndex, undefined);
    const controls = mounted.root.findAllByType('button');
    assert.equal(controls.length, 2);
    for (const control of controls) {
      // Native buttons retain Enter/Space activation and default tab order.
      assert.equal(control.props.type, 'button');
      assert.notEqual(control.props.tabIndex, -1);
      for (let ancestor = control.parent; ancestor; ancestor = ancestor.parent) {
        assert.notEqual(ancestor.type, 'button');
        assert.notEqual(ancestor.props.role, 'button');
      }
    }
    const primary = controls.find((control) => control.props['aria-label'] === 'View invoice MOBILE-INV for Client A');
    assert.ok(primary);
    assert.match(primary.props.className, /focus-visible:ring-2/);
    await act(async () => primary.props.onClick());
    assert.equal(opens, 1);
    assert.equal(quickActions, 0);
    await act(async () => button(label).props.onClick({ stopPropagation() { stopped++; } }));
    assert.equal(opens, 1);
    assert.equal(quickActions, 1);
    assert.equal(stopped, 1);
    assert.equal(state.calls.length, 0);
  });
}

const openInvoicePayment = async () => act(async () => button('Record Payment').props.onClick());
const confirmInvoicePayment = async () => act(async () => {
  const drawer = mounted.root.findByType(component('Drawer'));
  return drawer.findAllByType('button').find((node) => text(node).trim() === 'Record Payment').props.onClick();
});

test('invoice detail blocks overpayment before the API call and keeps the entered amount', async () => {
  state.api.getInvoiceById = () => invoice('invoice-a', { total: 1017, amountPaid: 500, amountDue: 517, status: 'PARTIAL' });
  await mount(detail.default);
  await openInvoicePayment();
  await change(mounted.root.findByProps({ inputMode: 'decimal' }), '2000');
  await confirmInvoicePayment();
  assert.equal(state.calls.some((call) => call.name === 'recordInvoicePayment'), false);
  assert.equal(mounted.root.findByType(component('Drawer')).props.open, true);
  assert.equal(mounted.root.findByProps({ inputMode: 'decimal' }).props.value, '2000');
  assert.equal(state.toasts.at(-1).title, 'Payment exceeds outstanding balance');
  assert.match(state.toasts.at(-1).description, /517/);
});

for (const amount of ['0', '-1', 'NaN', 'Infinity', '']) {
  test(`invoice detail rejects non-positive/non-finite payment input ${JSON.stringify(amount)}`, async () => {
    state.api.getInvoiceById = () => invoice();
    await mount(detail.default);
    await openInvoicePayment();
    await change(mounted.root.findByProps({ inputMode: 'decimal' }), amount);
    await confirmInvoicePayment();
    assert.equal(state.calls.some((call) => call.name === 'recordInvoicePayment'), false);
    assert.equal(state.toasts.at(-1).title, 'Invalid payment amount');
    assert.equal(mounted.root.findByType(component('Drawer')).props.open, true);
  });
}

test('invoice detail validates against total minus paid when amountDue is absent', async () => {
  state.api.getInvoiceById = () => invoice('invoice-a', { total: 1017, amountPaid: 500, amountDue: undefined, status: 'PARTIAL' });
  await mount(detail.default);
  await openInvoicePayment();
  await change(mounted.root.findByProps({ inputMode: 'decimal' }), '518');
  await confirmInvoicePayment();
  assert.equal(state.calls.some((call) => call.name === 'recordInvoicePayment'), false);
  assert.match(state.toasts.at(-1).description, /517/);
});

test('invoice detail allows partial payment followed by the exact remaining balance', async () => {
  let stored = invoice('invoice-a', { total: 1017, amountPaid: 0, amountDue: 1017, status: 'SENT' });
  state.api.getInvoiceById = () => structuredClone(stored);
  state.api.recordInvoicePayment = (_id, { amount }) => {
    stored = { ...stored, amountPaid: stored.amountPaid + amount, amountDue: stored.amountDue - amount, status: amount === stored.amountDue ? 'PAID' : 'PARTIAL' };
    return structuredClone(stored);
  };
  await mount(detail.default);
  await openInvoicePayment();
  await change(mounted.root.findByProps({ inputMode: 'decimal' }), '500');
  await confirmInvoicePayment();
  assert.equal(stored.amountDue, 517);
  assert.equal(mounted.root.findByType(component('Drawer')).props.open, false);
  await openInvoicePayment();
  assert.equal(mounted.root.findByProps({ inputMode: 'decimal' }).props.value, '517');
  await confirmInvoicePayment();
  assert.equal(stored.amountDue, 0);
  assert.equal(stored.status, 'PAID');
  assert.equal(mounted.root.findByType(component('Drawer')).props.open, false);
  assert.deepEqual(state.calls.filter((call) => call.name === 'recordInvoicePayment').map((call) => call.args[1].amount), [500, 517]);
});

test('invoice detail preserves a meaningful backend rejection when the balance changes concurrently', async () => {
  state.api.getInvoiceById = () => invoice();
  state.api.recordInvoicePayment = () => { throw { response: { data: { message: 'Payment exceeds the updated outstanding balance.' } } }; };
  await mount(detail.default);
  await openInvoicePayment();
  await confirmInvoicePayment();
  assert.equal(state.toasts.at(-1).description, 'Payment exceeds the updated outstanding balance.');
  assert.equal(mounted.root.findByType(component('Drawer')).props.open, true);
});

const mountInspectionForm = async () => {
  state.renderInspectionEditor = true;
  state.api.getLeads = () => [{ id: 'lead-qa', firstName: 'QA', lastName: 'Roof Audit' }];
  state.api.getClients = () => [{ id: 'client-qa', clientName: 'QA Client' }];
  await mount(inspectionForm.default);
};
const inspectionSummary = () => Object.fromEntries(mounted.root.findByType('aside').findAllByType('dt')
  .map((node) => [text(node), text(node.parent.findByType('dd'))]));
const inspectionSource = () => mounted.root.findAllByType('select').find((node) => node.findAllByType('optgroup').length);
const inspectionProgress = () => mounted.root.findByProps({ role: 'progressbar' });

test('inspection summary follows selected lead, inspector, date, and type instead of fixed values', async () => {
  await mountInspectionForm();
  assert.equal(inspectionSummary().Inspector, 'Not set');
  assert.equal(inspectionSummary().Lead, 'Not selected');
  assert.equal(inspectionProgress().props['aria-valuenow'], 2);
  assert.equal(inspectionProgress().findByType('span').props.style.width, '50%');
  await change(inspectionSource(), 'lead:lead-qa');
  await change(mounted.root.findAllByType('input').find((node) => node.props.placeholder === 'Inspector name'), 'John Owner');
  await change(mounted.root.findAllByType('input').find((node) => node.props.type === 'date'), '2026-11-12');
  await change(mounted.root.findAllByType('select').find((node) => node.props.value === 'Initial'), 'Follow-up');
  assert.deepEqual(inspectionSummary(), {
    'Inspection ID': 'DRAFT', Lead: 'QA Roof Audit', 'Inspection Date': '2026-11-12',
    Type: 'Follow-up', Inspector: 'John Owner', 'Photos Attached': '0 files',
  });
  assert.equal(inspectionProgress().props['aria-valuenow'], 4);
  assert.equal(inspectionProgress().props['aria-valuemax'], 4);
  assert.equal(inspectionProgress().findByType('span').props.style.width, '100%');
  assert.match(text(mounted.root.findByType('aside')), /4 of 4 basics filled/);
  assert.doesNotMatch(text(mounted.root.findByType('aside')), /20%|Demo Admin/);
});

test('inspection summary switches between lead, client, and manual names and clears stale selections', async () => {
  await mountInspectionForm();
  await change(inspectionSource(), 'lead:lead-qa');
  await change(inspectionSource(), 'client:client-qa');
  assert.equal(inspectionSummary().Client, 'QA Client');
  assert.equal(inspectionSummary().Lead, undefined);
  await change(inspectionSource(), 'manual');
  assert.equal(inspectionSummary().Client, 'Not selected');
  assert.equal(inspectionProgress().props['aria-valuenow'], 2);
  const manualName = mounted.root.findAllByType(inspectionEditor.BasicField).find((node) => node.props.field === 'manualClientName');
  await change(manualName.findByType('input'), 'Manual Roof Client');
  assert.equal(inspectionSummary().Client, 'Manual Roof Client');
  assert.equal(inspectionProgress().props['aria-valuenow'], 3);
  await change(inspectionSource(), '');
  assert.equal(inspectionSummary().Lead, 'Not selected');
  assert.equal(inspectionProgress().props['aria-valuenow'], 2);
});

test('inspection progress decreases when previously completed basic fields are cleared', async () => {
  await mountInspectionForm();
  await change(inspectionSource(), 'lead:lead-qa');
  const inspector = () => mounted.root.findAllByType('input').find((node) => node.props.placeholder === 'Inspector name');
  await change(inspector(), 'John Owner');
  assert.equal(inspectionProgress().props['aria-valuenow'], 4);
  await change(inspector(), '   ');
  await change(mounted.root.findAllByType('input').find((node) => node.props.type === 'date'), '');
  await change(mounted.root.findAllByType('select').find((node) => node.props.value === 'Initial'), '');
  await change(inspectionSource(), '');
  assert.equal(inspectionProgress().props['aria-valuenow'], 0);
  assert.equal(inspectionProgress().findByType('span').props.style.width, '0%');
  assert.equal(inspectionSummary().Inspector, 'Not set');
  assert.equal(inspectionSummary()['Inspection Date'], 'Not set');
  assert.equal(inspectionSummary().Type, 'Not set');
});

test('inspection summary counts added and removed image files without saving or uploading', async () => {
  await mountInspectionForm();
  await change(inspectionSource(), 'lead:lead-qa');
  await act(async () => button('Damage').props.onClick());
  const photos = () => mounted.root.findByType(component('InspectionPhotoSection'));
  await act(async () => photos().props.onAddFiles([
    { name: 'roof.jpg', type: 'image/jpeg' }, { name: 'damage.png', type: 'image/png' }, { name: 'notes.txt', type: 'text/plain' },
  ]));
  assert.equal(inspectionSummary()['Photos Attached'], '2 files');
  await act(async () => photos().props.onRemove(photos().props.items[0].id));
  assert.equal(inspectionSummary()['Photos Attached'], '1 file');
  await act(async () => photos().props.onRemove(photos().props.items[0].id));
  assert.equal(inspectionSummary()['Photos Attached'], '0 files');
  assert.deepEqual(state.calls.map((call) => call.name).sort(), ['getClients', 'getLeads']);
});

test('inspection summary counts loaded existing photos together with pending photos', async () => {
  let summary;
  state.api.getFileById = () => ({ originalName: 'existing-roof.jpg' });
  state.api.fetchFileBlob = () => 'blob:existing-photo';
  await mount(inspectionEditor.default, {
    initialInspection: { id: 'inspection-a', leadId: 'lead-qa', photoFileIds: ['photo-a'] },
    onSummaryChange: (value) => { summary = value; },
  });
  assert.equal(summary.photoCount, 1);
  await act(async () => button('Damage').props.onClick());
  const photos = () => mounted.root.findByType(component('InspectionPhotoSection'));
  await act(async () => photos().props.onAddFiles([{ name: 'new-roof.jpg', type: 'image/jpeg' }]));
  assert.equal(summary.photoCount, 2);
  await act(async () => photos().props.onRemove('photo-a'));
  assert.equal(summary.photoCount, 1);
  assert.equal(state.calls.some((call) => ['deleteFile', 'uploadFile', 'updateInspection'].includes(call.name)), false);
});

test('GroupCard forwards its animation ref to the root element', async () => {
  const ref = React.createRef();
  const root = { nodeType: 1 };
  await act(async () => {
    mounted = TestRenderer.create(React.createElement(groups.GroupCard, {
      ref, group: { id: 'group-a', name: 'QA Group', type: 'custom', icon: 'Users', color: '#0891B2',
        members: [], memberCount: 0, totalRevenue: 0, avgRevenue: 0, createdAt: new Date(), isAutomatic: true },
    }), { createNodeMock: () => root });
  });
  assert.equal(ref.current, root);
  const autoIcon = mounted.root.findAllByType('svg').find((node) => node.props['aria-label'] === 'Auto-updated');
  assert.equal(autoIcon.props.title, undefined);
  assert.equal(text(autoIcon.findByType('title')), 'Auto-updated');
});

for (const canDelete of [true, false]) {
  test(`MobileClientCard forwards its root ref with canDelete=${canDelete}`, async () => {
    const ref = React.createRef();
    const root = { nodeType: 1 };
    await act(async () => {
      mounted = TestRenderer.create(React.createElement(clients.MobileClientCard, {
        ref, client: { ...client(), status: 'Active', totalRevenue: 0, outstandingBalance: 0 }, canDelete,
      }), { createNodeMock: () => root });
    });
    assert.equal(ref.current, root);
  });
}

test('ClientGroups failed load renders its error icon and allows retry', async () => {
  state.api.getGroups = () => { throw new Error('Mock group load failure'); };
  const originalError = console.error;
  try {
    console.error = () => {};
    await mount(groups.default);
  } finally {
    console.error = originalError;
  }
  assert.match(text(mounted.root), /Couldn't load client groups/);
  assert.ok(mounted.root.findAllByType('svg').some((node) => node.props.size === 28 || node.props.width === 28));
  state.api.getGroups = () => [];
  await act(async () => button('Retry').props.onClick());
  assert.match(text(mounted.root), /No groups found/);
  assert.doesNotMatch(text(mounted.root), /Couldn't load client groups/);
});

for (const isMobile of [true, false]) {
  test(`ClientGroups uses supported skeleton and refresh props on ${isMobile ? 'mobile' : 'desktop'}`, async () => {
    const pending = deferred();
    state.isMobile = isMobile;
    state.pullDistance = 80;
    state.isRefreshing = true;
    state.api.getGroups = () => pending.promise;
    await mount(groups.default);
    const skeleton = mounted.root.findByType(component('ListCardSkeleton'));
    assert.equal(skeleton.props.rows, isMobile ? 4 : 6);
    assert.equal(skeleton.props.count, undefined);
    const refresh = mounted.root.findAllByType(component('PullToRefreshIndicator'));
    assert.equal(refresh.length, isMobile ? 1 : 0);
    if (isMobile) {
      assert.equal(refresh[0].props.pullDistance, 80);
      assert.equal(refresh[0].props.isRefreshing, true);
      assert.equal(refresh[0].props.distance, undefined);
      assert.equal(refresh[0].props.visible, undefined);
    }
    await act(async () => pending.resolve([]));
    assert.equal(mounted.root.findAllByType(component('ListCardSkeleton')).length, 0);
  });
}

for (const view of ['ProjectCard', 'ProjectRow']) {
  test(`${view} uses ON_HOLD status and the normalized high-priority label`, async () => {
    const project = { id: 'project-a', name: 'Roof A', stage: { id: 'stage-production', name: 'Production' }, status: 'ON_HOLD', priority: 'URGENT' };
    await mount(projects[view], { project });
    const dot = () => mounted.root.findAllByType('div').find((node) => node.props.className?.includes('absolute -bottom-0.5'));
    assert.match(dot().props.className, /bg-warning\b/);
    const priority = mounted.root.findAllByType('span').find((node) => text(node) === 'High');
    assert.match(priority.props.className, /bg-red-100/);
    await update(projects[view], { project: { ...project, status: 'IN_PROGRESS', priority: 'EMERGENCY' } });
    assert.match(dot().props.className, /bg-\[#0891B2\]/);
    assert.ok(mounted.root.findAllByType('span').some((node) => text(node) === 'High'));
  });
}

test('ProjectDetail retains typed task details, deduplicated counts, and linked file fields', async () => {
  state.params = { id: 'project-a' };
  const completed = { id: 'task-a', title: 'Inspect roof', status: 'DONE', priority: 'HIGH', description: 'Roof checked', dueDate: '2026-10-09', assignedTo: { user: { firstName: 'John', lastName: 'Owner' } } };
  state.api.getProjectById = () => ({ id: 'project-a', name: 'QA Roofing Project', projectTasks: [completed] });
  state.api.getTasks = () => [completed, { id: 'task-b', title: 'Order shingles', status: 'TODO', priority: 'MEDIUM' }];
  state.api.getFiles = () => [{ id: 'file-a', name: 'stored.pdf', originalName: 'Roof inspection.pdf', createdAt: '2026-10-01', path: '/uploads/qa-roof-inspection.pdf' }];
  state.api.getEmployees = () => [];
  state.api.getProjectStages = () => [];
  await mount(projectDetail.default);
  const stats = Object.fromEntries(mounted.root.findAllByType(projectDetail.StatCard).map((node) => [node.props.label, node.props.value]));
  assert.equal(stats['Open Tasks'], '1');
  assert.equal(stats.Completed, '1');
  assert.match(text(mounted.root), /Roof checked/);
  assert.match(text(mounted.root), /John Owner/);
  assert.equal(mounted.root.findAllByType('h3').filter((node) => text(node) === 'Inspect roof').length, 1);
  assert.match(text(mounted.root), /Roof inspection\.pdf/);
  assert.ok(mounted.root.findAllByType('a').some((node) => node.props.href === '/uploads/qa-roof-inspection.pdf'));
});

test('InvoiceDetail formats all payment-method separators with ES2020-compatible string replacement', async () => {
  state.api.getInvoiceById = () => invoice('invoice-a', { payments: [{ id: 'payment-a', paymentMethod: 'BANK_WIRE_TRANSFER', paymentDate: '2026-10-01', amount: 100 }] });
  await mount(detail.default);
  assert.match(text(mounted.root), /BANK WIRE TRANSFER/);
});

test('InvoiceDetail accepts canonical backend line items without IDs and nullable response fields', async () => {
  state.api.getInvoiceById = () => invoice('invoice-a', {
    client: null, taxRate: null, notes: null, terms: null, sentAt: null, viewedAt: null, paidAt: null,
    items: [
      { description: 'Roof preparation', quantity: 1, unitPrice: 500, amount: 450, taxRate: null, sortOrder: 0 },
      { description: 'Roof installation', quantity: 1, unitPrice: 550, amount: 550, taxRate: 13, sortOrder: 1 },
    ],
    payments: [],
  });
  await mount(detail.default);
  assert.match(text(mounted.root), /Roof preparation/);
  assert.match(text(mounted.root), /Roof installation/);
  assert.match(text(mounted.root), /450\.00/);
  assert.equal(state.toasts.length, 0);
});

test('CreateInvoice currency validation uses the supported backend currency enum', () => {
  const schema = invoiceForm.invoiceSchema.shape.currency;
  for (const currency of ['CAD', 'USD', 'EUR', 'GBP', 'AUD', 'INR', 'JPY', 'CNY']) {
    assert.equal(schema.parse(currency), currency);
  }
  for (const currency of ['', 'INVALID', 'cad']) {
    assert.equal(schema.safeParse(currency).success, false);
  }
});

test('AddInvoiceDialog preserves client UUIDs and submits canonical amounts with ISO dates', async () => {
  const clientId = '550e8400-e29b-41d4-a716-446655440000';
  let payload;
  let saves = 0;
  state.api.getClients = () => [{ id: clientId, clientName: 'QA Roof Client' }];
  state.api.createInvoice = (value) => { payload = value; return invoice(); };
  await mount(addInvoice.AddInvoiceDialog, { onSuccess: () => saves++ });
  await act(async () => button('+ Add Invoice').props.onClick());
  await change(mounted.root.findByType('select'), clientId);
  await change(mounted.root.findByProps({ placeholder: 'Item' }), 'Roof repair');
  const numbers = mounted.root.findAllByType('input').filter((node) => node.props.type === 'number');
  await change(numbers[0], '2');
  await change(numbers[1], '500');
  assert.match(text(mounted.root), /Total: \$1,000\.00/);
  await act(async () => button('Save Invoice').props.onClick());
  assert.equal(payload.clientId, clientId);
  // The server assigns the number (QA-1 #14).
  assert.equal(payload.invoiceNumber, undefined);
  assert.equal(typeof payload.invoiceDate, 'string');
  assert.equal(typeof payload.dueDate, 'string');
  assert.equal(new Date(payload.invoiceDate).toISOString(), payload.invoiceDate);
  assert.equal(new Date(payload.dueDate).toISOString(), payload.dueDate);
  assert.deepEqual(payload.items, [{ description: 'Roof repair', quantity: 2, unitPrice: 500, amount: 1000 }]);
  assert.equal(payload.currency, 'CAD');
  assert.equal(invoiceContracts.CreateInvoiceSchema.safeParse(payload).success, true);
  assert.equal(saves, 1);
});

test('quote conversion insight excludes accepted quotes already linked to an invoice', () => {
  const ready = quote({ status: 'accepted', linkedInvoiceId: null });
  const converted = quote({ id: 'quote-b', status: 'accepted', linkedInvoiceId: 'invoice-b' });
  assert.equal(quoteData.getAiInsights([converted]).some((insight) => insight.id === 'convert'), false);
  assert.match(quoteData.getAiInsights([ready, converted]).find((insight) => insight.id === 'convert').message, /^1 accepted quote /);
});
