import assert from 'node:assert/strict';

// Runs against a preview or deployed static bundle. Every API request is fulfilled locally.
const { chromium } = await import(process.env.SUPPORT_COUNTS_PLAYWRIGHT_MODULE || new URL('../../frontend/node_modules/playwright/index.mjs', import.meta.url).href);
const origin = new URL(process.env.SUPPORT_COUNTS_TEST_ORIGIN || 'http://localhost:4188').origin;
let total = 200;
const requests = [];
const unexpected = [];
const fixture = Array.from({ length: 201 }, (_, index) => ({
  id: `fixture-${index + 1}`, ticketNumber: `TEST-${index + 1}`,
  subject: `Fixture ticket ${String(index + 1).padStart(4, '0')}`, description: 'Synthetic browser regression fixture',
  status: index % 2 ? 'CLOSED' : 'OPEN', priority: 'MEDIUM',
  requesterName: 'Fixture User', requesterEmail: 'fixture@example.test',
  assignedTo: null, assignedToName: null, messagesCount: 0, attachments: [], activity: [],
  createdAt: '2026-10-01T00:00:00.000Z', updatedAt: '2026-10-01T00:00:00.000Z', tenant: { name: 'Fixture Workspace' },
}));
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
        const page = Number(url.searchParams.get('page'));
        const limit = Number(url.searchParams.get('limit'));
        requests.push({ page, limit, total });
        return json({ data: fixture.slice((page - 1) * limit, Math.min(page * limit, total)), meta: { page, limit, total, totalPages: Math.ceil(total / limit) } });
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
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  async function expectCounts(expectedTotal, visibleRows) {
    await page.waitForFunction(({ expectedTotal, visibleRows }) => {
      const heading = document.querySelector('.support-queue-header h2 span');
      const all = [...document.querySelectorAll('.support-tabs button')].find(button => button.textContent.startsWith('All tickets'));
      return heading?.textContent === String(expectedTotal) && all?.querySelector('span')?.textContent === String(expectedTotal)
        && document.querySelectorAll('.support-table tbody tr').length === visibleRows;
    }, { expectedTotal, visibleRows }, { timeout: 10000 });
  }
  await page.goto(`${origin}/support-tickets`, { waitUntil: 'domcontentloaded' });
  await expectCounts(200, 100);
  assert.ok(requests.some(request => request.page === 1 && request.limit === 100));
  await page.getByRole('button', { name: 'Load more tickets' }).click();
  await expectCounts(200, 200);
  assert.ok(requests.some(request => request.page === 2 && request.limit === 100));
  await page.locator('.support-tabs').getByRole('button', { name: /^Open/ }).click();
  await expectCounts(200, 100);
  await page.getByRole('textbox', { name: 'Search loaded tickets' }).fill('Fixture ticket 0001');
  await expectCounts(200, 1);
  total = 201;
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expectCounts(201, 1);
  await page.getByRole('textbox', { name: 'Search loaded tickets' }).fill('');
  await page.locator('.support-tabs').getByRole('button', { name: /^All tickets/ }).click();
  await expectCounts(201, 200);
  total = 0;
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expectCounts(0, 0);
  assert.ok(await page.getByRole('heading', { name: 'You’re all caught up' }).isVisible());
  assert.equal(await page.getByRole('button', { name: 'Load more tickets' }).count(), 0);
  assert.deepEqual(unexpected, [], 'Unexpected API requests were blocked');
  assert.deepEqual(errors, [], 'Browser errors');
  console.log(JSON.stringify({ passed: true, origin, checks: ['100 loaded / 200 total', '200 loaded / 200 total', 'status filter preserves total', 'search preserves total', 'refresh updates both badges to 201', 'empty queue shows zero'], fixtureRequests: requests.length, realApiRequests: 0 }));
} finally {
  await browser.close();
}
