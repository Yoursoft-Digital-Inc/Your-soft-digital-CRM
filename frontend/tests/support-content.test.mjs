import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import ts from 'typescript';

const read = file => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
function load(source, require, globals = {}) {
  const module = { exports: {} };
  const code = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText;
  new Function('module', 'exports', 'require', ...Object.keys(globals), code)(module, module.exports, require, ...Object.values(globals));
  return module.exports;
}
const content = load(read('components/support/help-content.ts'));
const pageSource = read('pages/Support.tsx');

test('empty ticket metrics remain zero; every real workflow status is counted', () => {
  assert.deepEqual(content.getSupportTicketCounts([]), { open: 0, inProgress: 0, waiting: 0, resolved: 0 });
  assert.deepEqual(content.getSupportTicketCounts(['open', 'in-progress', 'waiting', 'closed', 'resolved'].map(status => ({ status }))),
    { open: 1, inProgress: 1, waiting: 1, resolved: 2 });
});

test('FAQ counts match searchable local content and article links point to implemented routes', () => {
  const routes = read('App.tsx');
  assert.equal(content.supportFaqCategories[0].count, content.supportFaqs.length);
  for (const category of content.supportFaqCategories.slice(1)) {
    assert.equal(category.count, content.supportFaqs.filter(faq => faq.category === category.label).length);
    assert.ok(category.count > 0);
  }
  for (const article of content.supportArticles) {
    assert.ok(routes.includes(`path="${article.route}"`), article.route);
    assert.ok(article.content.length > 30);
    for (const field of ['author', 'views', 'helpful', 'notHelpful', 'createdAt']) assert.equal(field in article, false);
  }
  assert.doesNotMatch(JSON.stringify(content), /App Store|Google Play|20\+|12K views|Sarah Chen/);
  assert.doesNotMatch(pageSource, /2\.4h|Avg Response|123-4567|Phone Support|\.helpful|\.views|\.author|Opening this sample|AI Insights|above target/);
});

function pageHarness(pathname, { tickets, canUpdateTickets = true, detailOpen = false, detailTicket = null } = {}) {
  const state = [];
  if (tickets) state[1] = tickets;
  state[11] = detailOpen;
  state[12] = detailTicket;
  let cursor = 0;
  const navigation = [];
  const notices = [];
  const stubComponents = new Proxy({}, { get: (_target, name) => name === '__esModule' ? true : String(name) });
  const page = load(pageSource, id => {
    if (id === 'react') return { ...React,
      useState: initial => {
        const slot = cursor++;
        if (!(slot in state)) state[slot] = typeof initial === 'function' ? initial() : initial;
        return [state[slot], value => { state[slot] = typeof value === 'function' ? value(state[slot]) : value; }];
      }, useMemo: fn => fn(), useCallback: fn => fn, useEffect: () => {},
    };
    if (id === 'react/jsx-runtime') return jsxRuntime;
    if (id === 'react-router-dom') return { useLocation: () => ({ pathname, search: '' }), useNavigate: () => url => navigation.push(url) };
    if (id === 'framer-motion') return { motion: new Proxy({}, { get: (_target, name) => name }), AnimatePresence: React.Fragment };
    if (id.endsWith('/help-content')) return content;
    if (id.endsWith('/useIsMobile')) return { default: () => ({ isMobile: false }) };
    if (id.endsWith('/usePermissionAccess')) return { useCanPerformAction: (_module, action) => action === 'update' ? canUpdateTickets : true };
    if (id.endsWith('/use-toast')) return { useToast: () => ({ toast: notice => notices.push(notice) }) };
    if (id.endsWith('/utils')) return { cn: (...values) => values.filter(value => typeof value === 'string').join(' ') };
    if (id.endsWith('/support-ticket-url')) return { isValidTicketPageUrl: () => false };
    return stubComponents;
  }, { localStorage: { getItem: () => null } }).default;
  return { render: () => { cursor = 0; return page(); }, navigation, notices };
}
function nodes(tree) {
  if (!tree || typeof tree !== 'object') return [];
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  return [tree, ...nodes(tree.props?.children)];
}
function textOf(tree) {
  if (tree == null || typeof tree === 'boolean') return '';
  if (typeof tree !== 'object') return String(tree);
  if (Array.isArray(tree)) return tree.map(textOf).join(' ');
  return textOf(tree.props?.children);
}

test('knowledge-base article buttons open readable local guides and navigate to the real page', () => {
  const page = pageHarness('/support/knowledge-base');
  const article = content.supportArticles[0];
  const button = nodes(page.render()).find(node => node.type === 'button' && textOf(node).includes(article.title));
  assert.equal(typeof button?.props.onClick, 'function');
  button.props.onClick();
  const dialog = nodes(page.render()).find(node => node.type === 'Dialog' && node.props.open && textOf(node).includes(article.title));
  assert.ok(dialog);
  assert.ok(textOf(dialog).includes(article.content));
  nodes(dialog).find(node => node.type === 'Button' && textOf(node).includes('Open Page')).props.onClick();
  assert.deepEqual(page.navigation, [article.route]);
});

test('FAQ topics open the same local guides instead of a sample toast', () => {
  const page = pageHarness('/support/faq');
  const article = content.supportArticles[0];
  nodes(page.render()).find(node => node.type === 'button' && textOf(node).includes(article.title)).props.onClick();
  assert.ok(nodes(page.render()).some(node => node.type === 'Dialog' && node.props.open && textOf(node).includes(article.content)));
});

function kanbanHarness(status, canUpdateTickets = true) {
  const page = pageHarness('/support/tickets', { canUpdateTickets, tickets: [{
    id: 'local-ticket', ticketNumber: 'TK-TEST', subject: 'Synthetic ticket', description: 'Synthetic issue details',
    status, priority: 'medium', requester: 'QA User', requesterEmail: 'qa@example.test', category: 'Technical',
    messagesCount: 0, internalNotesCount: 0, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    pageUrl: 'http://localhost:4305/tasks', messages: [], activity: [], attachments: [], tags: [],
  }] });
  nodes(page.render()).find(node => node.type === 'button' && textOf(node).trim() === 'Kanban').props.onClick();
  return page;
}

for (const available of [true, false]) {
  test(`ticket detail dialog has an accessible title and description when ${available ? 'loaded' : 'unavailable'}`, () => {
    const ticket = {
      id: 'local-ticket', ticketNumber: 'TK-TEST', subject: 'Synthetic ticket', description: 'Synthetic issue details',
      status: 'open', priority: 'medium', requester: 'QA User', requesterEmail: 'qa@example.test',
      createdAt: '2026-01-01T00:00:00Z', messages: [], activity: [], attachments: [], tags: [],
    };
    const page = pageHarness('/support/tickets', { detailOpen: true, detailTicket: available ? ticket : null });
    const dialog = nodes(page.render()).find(node => node.type === 'Dialog' && node.props.open);
    assert.ok(dialog);
    const titles = nodes(dialog).filter(node => node.type === 'DialogTitle');
    const descriptions = nodes(dialog).filter(node => node.type === 'DialogDescription');
    assert.equal(titles.length, 1);
    assert.equal(descriptions.length, 1);
    assert.equal(textOf(titles[0]), available ? ticket.subject : 'Ticket details unavailable');
    assert.equal(textOf(descriptions[0]), available ? ticket.description : 'Pick a ticket again to load its full conversation.');
  });
}

for (const [status, actions] of [
  ['open', ['Close Ticket']], ['in-progress', ['Close Ticket']], ['waiting', ['Close Ticket']],
  ['resolved', ['Reopen Ticket', 'Close Ticket']], ['closed', ['Reopen Ticket']],
]) test(`customer ${status} ticket menu offers only supported transitions and keeps all columns`, () => {
  const tree = kanbanHarness(status).render();
  assert.deepEqual(nodes(tree).filter(node => node.type === 'DropdownMenuItem').map(node => textOf(node).trim()), actions);
  assert.equal(nodes(tree).filter(node => typeof node.props?.onDrop === 'function').length, 5);
});

test('customers without update permission have no Move menu', () => {
  const tree = kanbanHarness('open', false).render();
  assert.equal(nodes(tree).some(node => node.type === 'button' && textOf(node).trim() === 'Move ticket'), false);
  assert.equal(nodes(tree).filter(node => typeof node.props?.onDrop === 'function').length, 5);
});

test('unsupported column drops still reach the customer transition guard', () => {
  for (const status of ['in-progress', 'waiting', 'resolved']) {
    const page = kanbanHarness('open');
    nodes(page.render()).find(node => node.type === 'article').props.onDragStart();
    nodes(page.render()).find(node => typeof node.props?.onDrop === 'function' && node.key === status)
      .props.onDrop({ preventDefault() {} });
    assert.equal(page.notices.at(-1)?.title, 'Status managed by support');
    assert.equal(nodes(page.render()).some(node => node.type === 'Dialog' && node.props.open), false);
  }
});

for (const [status, action, title] of [['open', 'Close Ticket', 'Close this ticket?'], ['closed', 'Reopen Ticket', 'Reopen this ticket?']]) {
  test(`${action} from Kanban opens the existing confirmation flow`, () => {
    const page = kanbanHarness(status);
    nodes(page.render()).find(node => node.type === 'DropdownMenuItem' && textOf(node).trim() === action).props.onClick();
    assert.ok(nodes(page.render()).some(node => node.type === 'Dialog' && node.props.open && textOf(node).includes(title)));
    assert.equal(page.notices.length, 0);
  });
}

function downloadHarness() {
  const requests = [], clicks = [], revoked = [], appended = [];
  let removed = 0;
  const api = { defaults: { baseURL: 'https://api.example.test/api/v1' },
    get: async (...args) => { requests.push(args); return { data: new Blob(['fixture']) }; } };
  class MockURL extends URL {
    static createObjectURL = () => 'blob:local-download';
    static revokeObjectURL = value => revoked.push(value);
  }
  const service = load(read('services/supportTicketsService.ts'), () => ({ default: api }), {
    URL: MockURL,
    window: { location: { origin: 'https://crm.example.test' }, setTimeout: fn => fn() },
    document: { body: { appendChild: link => appended.push(link) },
      createElement: () => ({ click() { clicks.push({ href: this.href, name: this.download }); }, remove() { removed++; } }) },
  });
  return { ...service, api, requests, clicks, revoked, appended, removed: () => removed };
}

test('support downloads use the authenticated API client and release their local blob', async () => {
  for (const url of ['/uploads/tenant/file.pdf?token=discarded', 'https://api.example.test/uploads/tenant/file.pdf']) {
    const harness = downloadHarness();
    await harness.downloadTicketAttachment({ name: 'report.pdf', url });
    assert.deepEqual(harness.requests, [['https://api.example.test/uploads/tenant/file.pdf', { responseType: 'blob' }]]);
    assert.deepEqual(harness.clicks, [{ href: 'blob:local-download', name: 'report.pdf' }]);
    assert.deepEqual(harness.revoked, ['blob:local-download']);
    assert.equal(harness.removed(), 1);
  }
  assert.doesNotMatch(pageSource, /href=\{attachment\.url\}/);
  assert.match(pageSource, /handleAttachmentDownload\(attachment\)/);
});

test('support downloads never send bearer credentials to external or non-upload addresses', async () => {
  for (const url of ['https://outside.example.test/uploads/a/file', '//outside.example.test/uploads/a/file',
    'javascript:alert(1)', 'https://user:password@api.example.test/uploads/a/file', '/api/v1/users', '/uploads/../../api/v1/users']) {
    const harness = downloadHarness();
    await assert.rejects(harness.downloadTicketAttachment({ name: 'report.pdf', url }), /not supported/);
    assert.equal(harness.requests.length, 0);
    assert.equal(harness.clicks.length, 0);
  }
});

test('failed attachment responses do not create downloads', async () => {
  const harness = downloadHarness();
  harness.api.get = async () => { throw new Error('Access denied'); };
  await assert.rejects(harness.downloadTicketAttachment({ name: 'report.pdf', url: '/uploads/tenant/file.pdf' }), /Access denied/);
  assert.equal(harness.clicks.length, 0);
  assert.equal(harness.appended.length, 0);
});
