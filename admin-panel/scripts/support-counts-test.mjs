import assert from 'node:assert/strict';

// Runs against a preview or deployed static bundle. Every API request is fulfilled locally.
const { chromium } = await import(process.env.SUPPORT_COUNTS_PLAYWRIGHT_MODULE || new URL('../../frontend/node_modules/playwright/index.mjs', import.meta.url).href);
const origin = new URL(process.env.SUPPORT_COUNTS_TEST_ORIGIN || 'http://localhost:4188').origin;
const requests = [];
const unexpected = [];
const statuses = ['OPEN', 'IN_PROGRESS', 'WAITING', 'RESOLVED', 'CLOSED'];
const distribution = counts => counts.flatMap((count, index) => Array(count).fill(statuses[index]));
const makeTicket = (status, index) => ({
  id: `fixture-${index + 1}`, ticketNumber: `TEST-${index + 1}`,
  subject: `Fixture ticket ${String(index + 1).padStart(4, '0')}`, description: 'Synthetic browser regression fixture',
  status, priority: 'MEDIUM',
  requesterName: 'Fixture User', requesterEmail: 'fixture@example.test',
  assignedTo: null, assignedToName: null, messagesCount: 0, attachments: [], activity: [],
  createdAt: '2026-10-01T00:00:00.000Z', updatedAt: '2026-10-01T00:00:00.000Z', tenant: { name: 'Fixture Workspace' },
});
let fixture = [...distribution([35, 6, 0, 3, 56]), ...distribution([25, 14, 10, 17, 34])].map(makeTicket);
const originalCounts = [60, 20, 10, 20, 90];
const mutations = [];
let delayedQueueRequest = null;
const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block' });
  await context.addInitScript(() => {
    localStorage.setItem('admin_token', 'synthetic-test-token-not-a-credential');
    localStorage.setItem('admin_user', JSON.stringify({ id: 'fixture-admin', firstName: 'Fixture', lastName: 'Admin', email: 'admin@example.test' }));
    sessionStorage.setItem('zodo-admin-crm', 'roofing');
  });
  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const isApi = url.pathname.includes('/api/') || ['fetch', 'xhr', 'eventsource'].includes(request.resourceType());
    if (isApi) {
      const json = data => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data }) });
      if (request.method() === 'GET' && url.pathname.endsWith('/support-tickets')) {
        const page = Number(url.searchParams.get('page') || 1);
        const limit = Number(url.searchParams.get('limit') || 100);
        const status = url.searchParams.get('status');
        const matches = status ? fixture.filter(ticket => ticket.status === status) : fixture;
        const total = matches.length;
        requests.push({ page, limit, status, total });
        if (delayedQueueRequest?.status === status && limit === 100) {
          const delayed = delayedQueueRequest;
          delayedQueueRequest = null;
          delayed.started();
          await delayed.release;
        }
        return json({ data: matches.slice((page - 1) * limit, page * limit), meta: { page, limit, total, totalPages: Math.ceil(total / limit) } });
      }
      const statusId = url.pathname.match(/\/support-tickets\/([^/]+)\/status$/)?.[1];
      if (request.method() === 'PATCH' && statusId) {
        const ticket = fixture.find(ticket => ticket.id === statusId);
        ticket.status = request.postDataJSON().status;
        ticket.updatedAt = new Date().toISOString();
        mutations.push({ type: 'status', id: statusId, status: ticket.status });
        return json(ticket);
      }
      const deleteId = url.pathname.match(/\/support-tickets\/([^/]+)$/)?.[1];
      if (request.method() === 'DELETE' && deleteId) {
        fixture = fixture.filter(ticket => ticket.id !== deleteId);
        mutations.push({ type: 'delete', id: deleteId });
        return route.fulfill({ status: 204, body: '' });
      }
      if (request.method() === 'GET' && url.pathname.endsWith('/support-team')) return json([]);
      if (request.method() === 'GET' && url.pathname.endsWith('/auth/profile')) return json({ id: 'fixture-admin', firstName: 'Fixture', lastName: 'Admin' });
      if (request.method() === 'GET' && url.pathname.endsWith('/support-tickets/stream')) {
        return route.fulfill({ status: 200, contentType: 'text/event-stream', body: 'event: connected\ndata: {}\n\n' });
      }
      unexpected.push(`${request.method()} ${url.pathname}`);
      return route.abort('blockedbyclient');
    }
    // Only fetch the selected app's static resources; never send mutations or external traffic.
    if (request.method() === 'GET' && url.origin === origin) return route.continue();
    return route.abort('blockedbyclient');
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  async function expectCounts(expectedTotal, expectedStatuses, visibleRows) {
    await page.waitForFunction(({ expectedTotal, expectedStatuses, visibleRows }) => {
      const heading = document.querySelector('.support-queue-header h2 span');
      const badges = [...document.querySelectorAll('.support-tabs button span')].map(span => Number(span.textContent));
      return heading?.textContent === String(expectedTotal) && badges[0] === expectedTotal
        && expectedStatuses.every((count, index) => badges[index + 1] === count)
        && badges.slice(1).reduce((sum, count) => sum + count, 0) === expectedTotal
        && document.querySelectorAll('.support-table tbody tr').length === visibleRows;
    }, { expectedTotal, expectedStatuses, visibleRows }, { timeout: 10000 });
  }
  await page.goto(`${origin}/support-tickets`, { waitUntil: 'domcontentloaded' });
  await expectCounts(200, originalCounts, 100);
  assert.ok(requests.some(request => request.page === 1 && request.limit === 100 && !request.status));
  assert.deepEqual(await page.locator('.support-table tbody .support-status').allTextContents().then(labels =>
    ['Open', 'In progress', 'Waiting', 'Resolved', 'Closed'].map(label => labels.filter(value => value === label).length)), [35, 6, 0, 3, 56]);
  await page.getByRole('button', { name: 'Load more tickets' }).click();
  await expectCounts(200, originalCounts, 200);
  assert.ok(requests.some(request => request.page === 2 && request.limit === 100 && !request.status));
  await page.getByRole('textbox', { name: 'Search loaded tickets' }).fill('Fixture ticket 0001');
  await expectCounts(200, originalCounts, 1);
  await page.getByRole('textbox', { name: 'Search loaded tickets' }).fill('');
  let requestStart = requests.length;
  await page.locator('.support-tabs').getByRole('button', { name: /^Waiting/ }).click();
  await expectCounts(200, originalCounts, 10);
  assert.deepEqual(await page.locator('.support-table tbody .support-status').allTextContents(), Array(10).fill('Waiting'));
  assert.ok(requests.slice(requestStart).some(request => request.status === 'WAITING' && request.page === 1 && request.limit === 100));
  assert.ok(!requests.slice(requestStart).some(request => request.status === 'WAITING' && request.page > 1));
  requestStart = requests.length;
  await page.locator('.support-tabs').getByRole('button', { name: /^All tickets/ }).click();
  await expectCounts(200, originalCounts, 100);
  assert.ok(!requests.slice(requestStart).some(request => !request.status && request.page > 1 && request.limit === 100), 'Returning to All must reset server pagination');
  fixture.push(makeTicket('OPEN', 200));
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expectCounts(201, [61, 20, 10, 20, 90], 100);
  await page.locator('.support-ticket-link').first().click();
  await page.getByRole('dialog').locator('.support-detail-fields select').first().selectOption('RESOLVED');
  await expectCounts(201, [60, 20, 10, 21, 90], 100);
  await page.getByRole('dialog').getByRole('button', { name: 'Delete ticket', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete ticket', exact: true }).click();
  await expectCounts(200, originalCounts, 100);
  assert.deepEqual(mutations.map(mutation => mutation.type), ['status', 'delete']);
  fixture.push(...Array.from({ length: 100 }, (_, index) => makeTicket('OPEN', 1000 + index)));
  const largerCounts = [160, 20, 10, 20, 90];
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expectCounts(300, largerCounts, 100);
  await page.locator('.support-tabs').getByRole('button', { name: /^Open/ }).click();
  await expectCounts(300, largerCounts, 100);
  requestStart = requests.length;
  await page.getByRole('button', { name: 'Load more tickets' }).click();
  await expectCounts(300, largerCounts, 160);
  assert.ok(requests.slice(requestStart).some(request => request.status === 'OPEN' && request.page === 2 && request.limit === 100));
  assert.deepEqual(await page.locator('.support-table tbody .support-status').allTextContents(), Array(160).fill('Open'));
  assert.equal(await page.getByRole('button', { name: 'Load more tickets' }).count(), 0, 'Filtered pagination must stop at its status total');
  let releaseClosed;
  let markClosedStarted;
  const closedStarted = new Promise(resolve => { markClosedStarted = resolve; });
  delayedQueueRequest = { status: 'CLOSED', started: markClosedStarted, release: new Promise(resolve => { releaseClosed = resolve; }) };
  await page.locator('.support-tabs').getByRole('button', { name: /^Closed/ }).click();
  await closedStarted;
  requestStart = requests.length;
  await page.locator('.support-tabs').getByRole('button', { name: /^Waiting/ }).click();
  releaseClosed();
  await expectCounts(300, largerCounts, 10);
  assert.equal(await page.locator('.support-tabs').getByRole('button', { name: /^Waiting/ }).getAttribute('aria-pressed'), 'true');
  assert.deepEqual(await page.locator('.support-table tbody .support-status').allTextContents(), Array(10).fill('Waiting'), 'Late Closed response must not replace the latest Waiting selection');
  assert.ok(requests.slice(requestStart).some(request => request.status === 'WAITING' && request.page === 1 && request.limit === 100));
  await page.locator('.support-tabs').getByRole('button', { name: /^All tickets/ }).click();
  await expectCounts(300, largerCounts, 100);
  fixture = [];
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expectCounts(0, [0, 0, 0, 0, 0], 0);
  assert.ok(await page.getByRole('heading', { name: 'You’re all caught up' }).isVisible());
  assert.equal(await page.getByRole('button', { name: 'Load more tickets' }).count(), 0);
  assert.deepEqual(unexpected, [], 'Unexpected API requests were blocked');
  assert.deepEqual(errors, [], 'Browser errors');
  console.log(JSON.stringify({ passed: true, origin, checks: ['all status badges total 200 with only 100 loaded', 'pagination preserves queue/status totals', 'search preserves every badge', 'Waiting loads off-page tickets', 'tab switch resets pagination', 'refresh updates all counts to 201', 'status mutation refreshes totals', 'deletion refreshes totals', 'status pagination loads 160 Open tickets', 'rapid status switching ignores a stale response', 'empty queue zeros every badge'], fixtureRequests: requests.length, mockedMutations: mutations.length, realApiRequests: 0 }));
} finally {
  await browser.close();
}
