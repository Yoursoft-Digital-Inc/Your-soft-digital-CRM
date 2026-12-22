import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

const require = createRequire(import.meta.url);
const frontend = fileURLToPath(new URL('../', import.meta.url));
const proxy = (get) => new Proxy({}, { get: (_, key) => key === '__esModule' ? true : get(key) });
let state;
let mounted;
// The Planora kit has no app imports of its own, so the real components are bundled in below.
const planoraKit = {};

function mockedRequire(name) {
  if (name === 'framer-motion') return { motion: proxy((tag) => tag), AnimatePresence: ({ children }) => children };
  if (name === 'recharts') return proxy((tag) => `chart-${tag}`);
  if (name === 'react-router-dom') return {
    useLocation: () => ({ pathname: state.path }),
    useNavigate: () => (path) => state.navigations.push(path),
    Link: ({ to, children, ...props }) => React.createElement('a', { href: to, ...props }, children),
  };
  if (name === '@/lib/utils') return { cn: (...parts) => parts.filter(Boolean).join(' ') };
  if (name === '@/hooks/use-toast') return { useToast: () => ({ toast: (message) => state.toasts.push(message) }) };
  if (name === '@/features/demo/demo-safety') return { isDemoPath: (path) => /^\/demo(?:\/|$)/.test(path) };
  if (name === '@/features/guidance/events') return { openProductTour: () => state.tours++ };
  if (name === '@/features/auth/lib/auth-storage') return { getAccessToken: () => (state.signedOut ? null : 'test-token') };
  if (name === '@/components/help/TutorialDialog') return { TutorialDialog: ({ id }) => React.createElement('div', { 'data-tutorial': id }) };
  if (name === '@/features/settings/services/settings-service' || name === '@/features/reports/services/reports-service' || name === '@/features/expenses/services/expenses-service' || name === '@/features/leads/services/lead-sources-service') {
    return proxy((method) => (...args) => {
      state.calls.push({ method, args });
      assert.ok(method in state.api, `Unexpected service call: ${method}`);
      return Promise.resolve().then(() => state.api[method](...args));
    });
  }
  if (name in planoraKit) return planoraKit[name];
  if (name.startsWith('@/')) throw new Error(`Unmocked module: ${name}`);
  return require(name);
}

async function compile(entry, exports = []) {
  const result = await build({
    absWorkingDir: frontend, entryPoints: [entry], bundle: true, write: false,
    format: 'cjs', platform: 'node', tsconfig: 'tsconfig.app.json', loader: { '.css': 'empty' },
    external: ['react', 'react/jsx-runtime', 'react-router-dom', 'framer-motion', 'recharts', '@/*'],
    plugins: [{ name: 'test-only-exports', setup(builder) {
      if (!exports.length) return;
      builder.onLoad({ filter: /HelpCenter\.tsx$/ }, async ({ path }) => ({
        contents: `${await readFile(path, 'utf8')}\nexport { ${exports.join(', ')} };`, loader: 'tsx',
      }));
    } }],
  });
  const module = { exports: {} };
  new Function('require', 'module', 'exports', result.outputFiles[0].text)(mockedRequire, module, module.exports);
  return module.exports;
}

const { default: IntegrationsPage } = await compile('src/pages/integrations/IntegrationsPage.tsx');
const { default: WhatsAppIntegrationPage } = await compile('src/pages/integrations/WhatsAppIntegrationPage.tsx');
const { getIntegrationCatalog, integrations } = await compile('src/pages/integrations/data.ts');
for (const file of ['Icon.tsx', 'ui.tsx', 'Charts.tsx', 'format.ts']) {
  const kit = await compile(`src/components/planora/tpl/${file}`);
  // esbuild hands a default import over as the module itself, so a module with a default export is also that component.
  planoraKit[`@/components/planora/tpl/${file.replace(/\.tsx?$/, '')}`] = kit.default ? Object.assign((props) => kit.default(props), kit) : kit;
}
const { default: ReportsPage } = await compile('src/pages/reports/ReportsPage.tsx');
const help = await compile('src/pages/HelpCenter.tsx', ['kbArticles', 'faqItems', 'quickStartCards', 'keyboardShortcuts', 'roofingWorkflows']);
const emptySummary = { totalProjects: 0, completedProjects: 0, cancelledProjects: 0, openProjects: 0, totalRevenue: 0, winRate: 0, avgDealCycle: 0, avgDealSize: 0 };
const originalGlobals = Object.fromEntries(['window', 'localStorage', 'fetch'].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));

beforeEach(() => {
  mounted = undefined;
  state = {
    path: '/workspace/integrations', calls: [], navigations: [], toasts: [], tours: 0,
    api: {
      getEmailSettings: () => ({ smtp: { configured: false }, imap: { configured: false } }),
      getSalesSummary: () => ({ ...emptySummary }), getSalesRepPerformance: () => [],
      getRevenueOverTime: () => [], getSalesReps: () => [], exportReportCsv: () => undefined,
      getLeadSources: () => [], getGeneralSettings: () => ({ currency: 'CAD' }),
      getCustomReport: () => ({ groupBy: null, area: null, timeZone: 'America/Toronto', from: null, to: null, rows: [], totals: { leadsCreated: 0, jobsCreated: 0, jobsWon: 0, contractValue: 0, revenue: 0, outstanding: 0 } }),
    },
  };
  globalThis.window = new EventTarget();
  const forbidStorage = () => { throw new Error('These pages must not read or write provider credentials in browser storage'); };
  globalThis.localStorage = { getItem: forbidStorage, setItem: forbidStorage, removeItem: forbidStorage };
  window.localStorage = localStorage;
  globalThis.fetch = () => { throw new Error('Real network calls are forbidden in this suite'); };
});

afterEach(async () => {
  if (mounted) await act(async () => mounted.unmount());
  for (const [key, descriptor] of Object.entries(originalGlobals)) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else delete globalThis[key];
  }
});

function textOf(node) {
  if (node == null) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  return textOf(node.children);
}
function content() { return textOf(mounted.toJSON()); }
function button(pattern) {
  const result = mounted.root.findAllByType('button').find((node) => pattern.test(textOf(node)));
  assert.ok(result, `Missing button ${pattern}`);
  return result;
}
async function mount(Component) { await act(async () => { mounted = TestRenderer.create(React.createElement(Component)); }); }
async function click(pattern) { await act(async () => button(pattern).props.onClick()); }
function card(id) { return mounted.root.findByProps({ 'data-integration-id': id }); }
function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

test('catalog never seeds configured providers or synthetic sync details', () => {
  assert.ok(integrations.length > 20);
  assert.ok(integrations.filter((item) => !item.settingsKey && !item.setupPath).every((item) => item.status === 'coming_soon'));
  for (const item of integrations) {
    for (const key of ['lastSync', 'syncStatus', 'connectedAt', 'eventsToday']) assert.equal(item[key], undefined);
  }
});

test('only explicit server booleans determine mailbox configuration', () => {
  const catalog = getIntegrationCatalog({ status: 'loaded', smtp: true, imap: false });
  assert.deepEqual(catalog.filter((item) => item.status === 'configured').map((item) => item.id), ['smtp']);
  assert.equal(catalog.find((item) => item.id === 'imap').status, 'not_configured');
  for (const state of [{ status: 'error' }, { status: 'demo' }, { status: 'loaded' }, { status: 'loaded', smtp: 'true', imap: 1 }]) {
    const mail = getIntegrationCatalog(state).filter((item) => item.settingsKey);
    assert.ok(mail.every((item) => item.status === 'unavailable'));
  }
  assert.ok(getIntegrationCatalog({ status: 'loading' }).filter((item) => item.settingsKey).every((item) => item.status === 'loading'));
});

test('blank tenant shows zero configured email services and unsupported providers cannot connect', async () => {
  await mount(IntegrationsPage);
  assert.match(content(), /0 email services configured/);
  for (const id of ['github', 'openai', 'google-drive', 'whatsapp']) {
    assert.match(textOf(card(id)), /Coming soon/);
    assert.equal(card(id).findAllByType('button').length, 0);
  }
  assert.doesNotMatch(content(), /Synced|events today|99\.9|Force Sync|Notify Me/);
  await click(/^Configured/);
  assert.equal(mounted.root.findAllByType('article').length, 0);
  assert.match(content(), /No integrations match/);
  assert.deepEqual(state.calls.map((call) => call.method), ['getEmailSettings']);
});

test('configured view includes exactly the mailbox services returned by the backend', async () => {
  state.api.getEmailSettings = () => ({ smtp: { configured: true }, imap: { configured: false } });
  await mount(IntegrationsPage);
  assert.match(content(), /1 email services configured/);
  assert.match(content(), /does not confirm delivery or sync health/);
  await click(/^Configured/);
  assert.deepEqual(mounted.root.findAllByType('article').map((node) => node.props['data-integration-id']), ['smtp']);
  await click(/^Email Settings$/);
  assert.deepEqual(state.navigations, ['/settings/email']);
});

test('loading and permission failure never masquerade as zero configured', async () => {
  const pending = deferred();
  state.api.getEmailSettings = () => pending.promise;
  await mount(IntegrationsPage);
  assert.match(textOf(card('smtp')), /Checking configuration/);
  assert.doesNotMatch(content(), /0 configured/);
  await act(async () => pending.resolve({ smtp: { configured: true }, imap: { configured: true } }));
  assert.match(content(), /2 email services configured/);
  state.api.getEmailSettings = () => { throw new Error('Forbidden'); };
  await act(async () => mounted.root.findByProps({ 'aria-label': 'Refresh configuration' }).props.onClick());
  assert.match(textOf(card('smtp')), /Status unavailable/);
  assert.match(content(), /could not be verified/);
  assert.doesNotMatch(content(), /2 configured|0 configured/);
  state.api.getEmailSettings = () => ({ smtp: { configured: false }, imap: { configured: false } });
  await act(async () => mounted.root.findByProps({ 'aria-label': 'Refresh configuration' }).props.onClick());
  assert.match(content(), /0 email services configured/);
});

test('malformed configuration is unavailable instead of an invented disconnected state', async () => {
  state.api.getEmailSettings = () => ({});
  await mount(IntegrationsPage);
  assert.match(textOf(card('smtp')), /Status unavailable/);
  assert.match(textOf(card('imap')), /Status unavailable/);
  assert.doesNotMatch(content(), /0 configured/);
});

test('account changes invalidate late configuration from the old mailbox', async () => {
  const pending = deferred();
  state.api.getEmailSettings = () => pending.promise;
  await mount(IntegrationsPage);
  state.api.getEmailSettings = () => ({ smtp: { configured: false }, imap: { configured: false } });
  await act(async () => window.dispatchEvent(new Event('zodo:auth-access-updated')));
  await act(async () => pending.resolve({ smtp: { configured: true }, imap: { configured: true } }));
  assert.match(content(), /0 email services configured/);
  assert.match(textOf(card('smtp')), /Not configured/);
});

test('demo makes no mailbox request and cannot route to live email setup', async () => {
  state.path = '/demo/workspace/integrations';
  await mount(IntegrationsPage);
  assert.deepEqual(state.calls, []);
  assert.match(content(), /Demo preview does not load/);
  for (const id of ['smtp', 'imap']) assert.equal(card(id).findByType('button').props.disabled, true);
});

test('entering demo ignores a pending live mailbox response', async () => {
  const pending = deferred();
  state.api.getEmailSettings = () => pending.promise;
  await mount(IntegrationsPage);
  state.path = '/demo/workspace/integrations';
  await act(async () => mounted.update(React.createElement(IntegrationsPage)));
  await act(async () => pending.resolve({ smtp: { configured: true }, imap: { configured: true } }));
  assert.match(content(), /Demo preview does not load/);
  assert.match(textOf(card('smtp')), /Status unavailable/);
  assert.equal(state.calls.length, 1);
});

test('search and category filtering preserve honest availability', async () => {
  await mount(IntegrationsPage);
  await act(async () => mounted.root.findByProps({ 'aria-label': 'Search integrations' }).props.onChange({ target: { value: '  github  ' } }));
  assert.deepEqual(mounted.root.findAllByType('article').map((node) => node.props['data-integration-id']), ['github']);
  assert.match(textOf(card('github')), /Coming soon/);
  await act(async () => mounted.root.findByType('select').props.onChange({ target: { value: 'Storage' } }));
  assert.match(content(), /No integrations match/);
});

function assertWhatsAppSetupUnavailable() {
  assert.match(content(), /WhatsApp connection setup unavailable/);
  assert.match(content(), /cannot verify a connected number, sync messages, or send a test message/);
  for (const provider of ['meta', 'twilio']) {
    const card = mounted.root.findByProps({ 'data-whatsapp-provider': provider });
    assert.match(textOf(card), /Coming soon/);
    const connect = card.findByType('button');
    assert.equal(connect.props.disabled, true);
    assert.equal(connect.props.onClick, undefined);
  }
  for (const tag of ['input', 'textarea', 'form']) assert.equal(mounted.root.findAllByType(tag).length, 0);
  assert.doesNotMatch(content(), /WhatsApp connected|Sync refreshed|Ready to connect|Active WhatsApp numbers|Upgrade required|Manual \+ automation/);
  assert.deepEqual(state.calls, []);
  assert.deepEqual(state.toasts, []);
}

for (const path of ['/settings/integrations', '/settings/integrations/whatsapp', '/integrations/whatsapp']) {
  test(`${path} exposes no local-only connect, sync, or credential workflow`, async () => {
    state.path = path;
    await mount(WhatsAppIntegrationPage);
    assertWhatsAppSetupUnavailable();
    assert.match(content(), /Account verification and demo-booking notifications use separate server-managed services when enabled/);
    assert.deepEqual(mounted.root.findAllByType('a').map((link) => link.props.href), ['/workspace/integrations', '/support/tickets']);
  });
}

for (const plan of ['basic', 'standard', 'premium']) {
  test(`legacy local connections on ${plan} never become verified connections or upgrade promises`, async () => {
    const storageCalls = [];
    const legacy = JSON.stringify({ byTenant: { 'qa-tenant': { connections: [{ id: 'local-only', provider: 'twilio', phoneNumber: '+14165550123', status: 'connected', lastSyncTime: '2026-10-05T10:00:00Z' }] } } });
    globalThis.localStorage = {
      getItem(key) {
        storageCalls.push(['get', key]);
        return key === 'tenant' ? JSON.stringify({ id: 'qa-tenant', plan }) : legacy;
      },
      setItem: (...args) => storageCalls.push(['set', ...args]),
      removeItem: (...args) => storageCalls.push(['remove', ...args]),
    };
    window.localStorage = localStorage;
    state.path = '/settings/integrations/whatsapp';
    await mount(WhatsAppIntegrationPage);
    await act(async () => window.dispatchEvent(new Event('zodo:whatsapp-change')));
    assertWhatsAppSetupUnavailable();
    assert.doesNotMatch(content(), /\+14165550123|local-only|1 connected|Upgrade|Premium unlocks/);
    assert.deepEqual(storageCalls, [], 'legacy storage must be ignored, not trusted or deleted');
  });
}

test('WhatsApp setup in demo offers only demo-local navigation with no provider or storage actions', async () => {
  state.path = '/demo/settings/integrations/whatsapp';
  await mount(WhatsAppIntegrationPage);
  assertWhatsAppSetupUnavailable();
  assert.deepEqual(mounted.root.findAllByType('a').map((link) => link.props.href), ['/demo/workspace/integrations', '/demo/support/tickets']);
});

test('switching WhatsApp setup from live to demo removes live navigation targets', async () => {
  state.path = '/settings/integrations/whatsapp';
  await mount(WhatsAppIntegrationPage);
  state.path = '/demo/settings/integrations/whatsapp';
  await act(async () => mounted.update(React.createElement(WhatsAppIntegrationPage)));
  assertWhatsAppSetupUnavailable();
  assert.ok(mounted.root.findAllByType('a').every((link) => link.props.href.startsWith('/demo/')));
});

for (const [label, message] of [
  [/^Webhooks$/, /Outbound webhooks unavailable/],
  [/^API Keys$/, /API key management unavailable/],
  [/^Activity Log$/, /Activity log unavailable/],
]) test(`${label} has no fabricated records or mutation controls`, async () => {
  await mount(IntegrationsPage);
  await click(label);
  assert.match(content(), message);
  assert.doesNotMatch(content(), /Generate Key|Create Webhook|Test Payload|zodo_live_|Notification sent|Payment synced/);
  assert.deepEqual(state.calls.map((call) => call.method), ['getEmailSettings']);
  assert.deepEqual(state.toasts, []);
});

function reportCards() {
  return mounted.root.findAll((node) => node.type === 'div' && String(node.props.className || '').split(' ').includes('reports-reference-stat'));
}

for (const path of ['/reports/sales', '/reports/revenue']) test(`${path} empty data has no invented growth or sparkline`, async () => {
  state.path = path;
  await mount(ReportsPage);
  assert.ok(reportCards().length >= 4);
  assert.doesNotMatch(content(), /vs last period|[↑↓]|(?:22|18|12|8|14)%/);
  assert.equal(mounted.root.findAllByProps({ className: 'reports-reference-sparkline' }).length, 0);
  assert.match(content(), /\$0/);
});

test('sales summary cards display only returned metrics and accurate context', async () => {
  state.path = '/reports/sales';
  state.api.getSalesSummary = () => ({ totalProjects: 9, completedProjects: 3, cancelledProjects: 1, openProjects: 5, totalRevenue: 42000, dealsWon: 3, dealsWonValue: 51000, dealsLost: 1, winRate: 75, avgDealCycle: 17.5, avgDealSize: 17000 });
  await mount(ReportsPage);
  const values = reportCards().map(textOf);
  assert.match(values[0], /9 Total Projects 3 completed/);
  // #119: revenue is money received; deals won is its own figure.
  assert.match(values[1], /\$42\.0K Revenue \(paid\) Deals won: 3 · \$51\.0K/);
  // Retest-2: win rate is deals won vs deals lost.
  assert.match(values[2], /75% Win Rate 4 decided deals \(won vs lost\)/);
  assert.match(values[3], /17\.5 days Avg Deal Cycle/);
  assert.match(values[4], /5 Active Deals/);
  assert.doesNotMatch(content(), /vs last period/);
  await click(/^Last 7 days$/);
  const filters = state.calls.filter((call) => call.method === 'getSalesSummary').at(-1).args[0];
  // Local day bounds are sent as full ISO timestamps (QA #115: today was cut off).
  assert.match(filters.dateFrom, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  assert.ok(new Date(filters.dateTo) >= new Date(new Date().setHours(23, 59, 0, 0)));
  await click(/^Export CSV$/);
  assert.equal(state.calls.at(-1).method, 'exportReportCsv');
  assert.equal(state.calls.at(-1).args[1], 'sales');
});

test('revenue cards are derived from actual series and representatives', async () => {
  state.path = '/reports/revenue';
  state.api.getRevenueOverTime = () => [{ period: '2026-09', revenue: 6000, count: 2 }, { period: '2026-10', revenue: 9000, count: 1 }];
  state.api.getSalesRepPerformance = () => [{ salesRepId: 'qa', name: 'QA Roofer', revenue: 15000, wonProjects: 3, lostProjects: 0, totalProjects: 3, openProjects: 0, pipeline: 0, winRate: 100, avgDealSize: 5000 }];
  state.api.getSalesSummary = () => ({ totalProjects: 3, completedProjects: 3, cancelledProjects: 0, openProjects: 0, totalRevenue: 15000, dealsWon: 3, dealsWonValue: 15000, winRate: 100, avgDealCycle: 10, avgDealSize: 5000 });
  await mount(ReportsPage);
  const values = reportCards().map(textOf);
  assert.match(values[0], /\$15\.0K Revenue \(paid\) 3 payments received/);
  assert.match(values[1], /3 Deals Won \$15\.0K contract value/);
  assert.match(values[2], /\$5\.0K Avg Deal Size/);
  assert.match(values[3], /QA Roofer/);
  assert.equal(mounted.root.findAllByProps({ className: 'reports-reference-sparkline' }).length, 0);
});

test('custom report slices by time and area from the server totals (#114)', async () => {
  state.path = '/reports/custom';
  state.api.getCustomReport = (params) => ({
    groupBy: params.groupBy ?? null, area: params.area ?? null, timeZone: 'America/Toronto', from: null, to: null,
    rows: [
      { period: '2026-11-01', area: 'Ottawa', leadsCreated: 1, jobsCreated: 1, jobsWon: 0, contractValue: 12000, revenue: 0, outstanding: 5000 },
      { period: '2026-11-01', area: 'Toronto', leadsCreated: 3, jobsCreated: 2, jobsWon: 1, contractValue: 30000, revenue: 8000, outstanding: 0 },
    ],
    totals: { leadsCreated: 4, jobsCreated: 3, jobsWon: 1, contractValue: 42000, revenue: 8000, outstanding: 5000 },
  });
  await act(async () => { mounted = TestRenderer.create(React.createElement(ReportsPage)); await new Promise((resolve) => setTimeout(resolve, 300)); });
  const call = state.calls.filter((entry) => entry.method === 'getCustomReport').at(-1);
  assert.ok(call, 'Custom report was not requested');
  assert.equal(call.args[0].groupBy, 'month');
  assert.equal(call.args[0].area, 'city');
  const text = content();
  assert.match(text, /Custom Report/);
  assert.doesNotMatch(text, /Sales Performance/);
  assert.match(text, /Nov 2026 Ottawa/);
  assert.match(text, /Nov 2026 Toronto 3 2 1/);
  assert.match(text, /Total 4 3 1 \$42,000 \$8,000 \$5,000/);
});

test('expense report says the module is off instead of calling the disabled API (QA-1 #114)', async () => {
  state.path = '/reports/expenses';
  await mount(ReportsPage);
  const text = content();
  assert.match(text, /Expenses module is not enabled/);
  assert.doesNotMatch(text, /could not be loaded/);
  assert.equal(state.calls.filter((entry) => /expense/i.test(entry.method)).length, 0);
  assert.ok(mounted.root.findAll((node) => node.props?.href === '/reports/custom').length > 0);
});

test('help content describes roofing, not recruitment or unsupported guarantees', () => {
  const content = JSON.stringify([help.kbArticles, help.faqItems, help.roofingWorkflows]);
  assert.doesNotMatch(content, /recruiter|candidate|resume|SOC 2|AES-256|99\.9|custom model training/i);
  for (const term of [/roof inspection/i, /insurance claim/i, /quote/i, /project/i, /payment/i]) assert.match(content, term);
  assert.ok(help.quickStartCards.every((card) => !('articles' in card)));
});

test('help hides Product Tour from signed-out visitors', async () => {
  state.path = '/help';
  state.signedOut = true;
  try {
    await mount(help.default);
    assert.equal(mounted.root.findAllByProps({ 'data-guidance': 'help-tour' }).length, 0);
  } finally {
    state.signedOut = false;
  }
});

test('help preserves Product Tour and checklist entry points', async () => {
  state.path = '/help';
  await mount(help.default);
  await act(async () => mounted.root.findByProps({ 'data-guidance': 'help-tour' }).props.onClick());
  assert.equal(state.tours, 1);
  assert.ok(mounted.root.findByProps({ 'data-guidance': 'checklist-slot' }));
  await click(/^Roofing$/);
  await click(/^Recording a roof inspection$/);
  assert.match(content(), /roof assessment, damage observations/);
  assert.doesNotMatch(content(), /All Systems Operational|99\.9|What's New/);
});

test('roofing workflow links remain within demo when opened from demo help', async () => {
  state.path = '/demo/help';
  await mount(help.default);
  const paths = mounted.root.findAllByType('a').map((node) => node.props.href);
  for (const workflow of help.roofingWorkflows) assert.ok(paths.includes(`/demo${workflow.route}`));
});

test('documented shortcuts match implemented global handlers and do not promise universal form actions', async () => {
  const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8');
  assert.deepEqual(help.keyboardShortcuts.map((item) => item.keys.at(-1)), ['K', 'P', 'B', '/', 'Esc']);
  for (const key of ['k', 'p', 'b', '/']) assert.ok(app.includes(`key === "${key}"`));
  assert.ok(app.includes('event.key === "Escape"'));
  assert.ok(app.includes('event.metaKey || event.ctrlKey'));
  assert.doesNotMatch(JSON.stringify(help.keyboardShortcuts), /Save current form|Create new item|Export data|Import data|Close modal/);
});
