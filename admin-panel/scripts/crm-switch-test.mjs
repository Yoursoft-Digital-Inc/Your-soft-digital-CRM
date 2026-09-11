import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from '../../frontend/node_modules/playwright/index.mjs';
import { expect } from '../../frontend/node_modules/@playwright/test/index.mjs';

const origin = 'http://127.0.0.1:4184';
const fixture = 'http://127.0.0.1:4185';
const identity = await fetch(fixture).then(response => response.json());
assert.equal(identity.data.productionConnection, false);
assert.equal(identity.fixture, true);
const requests = [];
let expireSales = false;
const browser = await chromium.launch({ headless: true, channel: 'chrome' });
await mkdir(new URL('../../output/admin-crm/', import.meta.url), { recursive: true });
try {
  const context = await browser.newContext();
  // Never forward a browser request to a production system.
  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === origin) return route.continue();
    assert.notEqual(url.hostname, 'salesapi.zodo.ca', 'Browser must not contact the Sales admin API');
    if (url.hostname !== 'api.zodo.ca' || !url.pathname.startsWith('/api/v1/admin/')) return route.abort();
    const crm = url.pathname.startsWith('/api/v1/admin/crm/sales/') ? 'sales' : 'roofing';
    const path = url.pathname.slice((crm === 'sales' ? '/api/v1/admin/crm/sales' : '/api/v1/admin').length);
    const token = request.headers().authorization;
    requests.push({ crm, path, method: request.method(), token });
    const reply = (status, data, message = 'Synthetic test only') => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ success: status === 200, data, message }) });
    if (path === '/auth/login') {
      assert.equal(token, undefined, 'Never send an existing bearer token with credentials');
      if (request.postDataJSON().password !== 'ui-review-only') return reply(401, null, 'Invalid fixture credentials');
      assert.equal(crm, 'roofing');
      return reply(200, { token: 'test-platform', admin: { firstName: 'Platform', lastName: 'Admin', email: 'review@example.test' } });
    }
    assert.equal(token, 'Bearer test-platform', 'Both workspaces require the same platform session');
    if (crm === 'sales' && expireSales) return reply(502, null, 'Sales connection unavailable');
    if (path.endsWith('/stream')) return route.fulfill({ contentType: 'text/event-stream', body: 'event: connected\ndata: {}\n\n' });
    if (request.method() !== 'GET') return reply(200, {});
    const response = await fetch(`${fixture}/api/v1/admin${path}${url.search}`, { headers: { Authorization: 'Bearer local-ui-fixture-session-not-production' }, redirect: 'error' });
    assert.equal(response.headers.get('x-ui-fixture'), 'synthetic-local-only');
    const payload = await response.json();
    if (path === '/dashboard-metrics' && crm === 'sales') {
      payload.data.tenants.total = 23;
      payload.data.tenants.active += 4;
    }
    const prefixNames = value => {
      if (Array.isArray(value)) return value.forEach(prefixNames);
      if (value && typeof value === 'object') {
        for (const [key, item] of Object.entries(value)) {
          if (['name', 'subject'].includes(key) && typeof item === 'string') value[key] = `${crm.toUpperCase()} ${item}`;
          else prefixNames(item);
        }
      }
    };
    prefixNames(payload.data);
    return reply(response.status, payload.data);
  });
  const page = await context.newPage();
  const selector = page.getByRole('combobox', { name: 'CRM workspace' });
  const signIn = async () => {
    await page.getByLabel('Email address').fill('review@example.test');
    await page.getByLabel('Password', { exact: true }).fill('ui-review-only');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Workspace overview' })).toBeVisible();
  };
  const overview = async crm => {
    await expect(page.locator('.dashboard-kpi-number').first()).toHaveText(crm === 'roofing' ? '19' : '23');
    await expect(page.getByRole('main')).toContainText(crm.toUpperCase());
    await expect(page.getByRole('main')).not.toContainText(crm === 'roofing' ? 'SALES ' : 'ROOFING ');
  };

  await page.goto(origin);
  await expect(page).toHaveURL(`${origin}/login`);
  await expect(selector).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Sign in to Zodo Admin' })).toBeVisible();
  await page.getByLabel('Email address').fill('review@example.test');
  await page.getByLabel('Password', { exact: true }).fill('wrong');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Invalid fixture credentials');
  await signIn(); await overview('roofing');
  await expect(selector).toHaveValue('roofing');
  await expect(page.locator('.sidebar').getByRole('combobox', { name: 'CRM workspace' })).toHaveCount(1);
  await expect(page.getByRole('banner').getByRole('combobox')).toHaveCount(0);
  console.log('PASS one login without CRM dropdown; failed login, protected route, default Roofing');

  await selector.selectOption('sales');
  await overview('sales');
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toHaveCount(0);
  await selector.selectOption('roofing'); await overview('roofing');
  await selector.selectOption('sales'); await overview('sales');
  await page.reload(); await overview('sales');
  assert.equal(requests.filter(r => r.path === '/auth/login').length, 2, 'Switching must never log in again');
  console.log('PASS seamless Sales/Roofing switching without another login; selection persists on refresh');

  for (const [path, endpoint] of [['/tenants', '/tenants'], ['/revenue', '/revenue'], ['/subscriptions', '/subscriptions'], ['/system', '/system-health'], ['/support-tickets', '/support-tickets']]) {
    let requestStart = requests.length;
    await page.goto(`${origin}${path}`);
    for (const crm of ['sales', 'roofing']) {
      if (crm === 'roofing') {
        requestStart = requests.length;
        await selector.selectOption(crm);
      }
      await expect(selector).toHaveValue(crm);
      await expect.poll(() => requests.slice(requestStart).some(r => r.crm === crm && r.path === endpoint)).toBe(true);
      await expect(page.getByRole('heading', { name: 'This view couldn’t be loaded' })).toHaveCount(0);
    }
    await selector.selectOption('sales');
  }
  await expect.poll(() => requests.some(r => r.crm === 'sales' && r.path === '/support-tickets/stream')).toBe(true);
  console.log('PASS all module APIs and support streams follow the selected CRM');

  await page.goto(`${origin}/tenants/fixture-account-01?view=users`);
  await expect(page.getByRole('main')).toContainText('SALES Northline Roofing');
  await selector.selectOption('roofing');
  await expect(page).toHaveURL(`${origin}/tenants`);
  await page.goto(`${origin}/tenants/fixture-account-01`);
  await expect(page.getByRole('main')).toContainText('ROOFING Northline Roofing');
  await page.getByRole('button', { name: 'Suspend account', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Suspend account', exact: true }).click();
  await expect.poll(() => requests.some(r => r.crm === 'roofing' && r.path.endsWith('/suspend') && r.method === 'PUT')).toBe(true);
  console.log('PASS detail IDs and filters reset on switch; mutation stays with its originating CRM (mocked)');

  await page.goto(origin); await selector.selectOption('sales'); await overview('sales');
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.locator('.sidebar').evaluate(async sidebar => {
      for (const animation of sidebar.getAnimations()) await animation.finished.catch(() => {});
    });
    if (width < 768) {
      await expect(selector).not.toBeVisible();
      await page.getByRole('button', { name: 'Open navigation', exact: true }).click();
      await expect.poll(async () => (await page.locator('.sidebar').boundingBox())?.x).toBe(0);
    }
    await expect(selector).toBeVisible();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `Overflow at ${width}`);
    const bounds = await page.locator('.topbar').evaluate(header => {
      const h = header.getBoundingClientRect();
      return [...header.querySelectorAll('button, select')].filter(el => el.getClientRects().length).every(el => {
        const b = el.getBoundingClientRect();
        return b.top >= h.top && b.bottom <= h.bottom + 1 && b.right <= innerWidth;
      });
    });
    assert.equal(bounds, true, `Header controls overflow at ${width}`);
    await expect.poll(async () => {
      const bounds = await selector.boundingBox();
      return bounds && bounds.x >= 0 && bounds.x + bounds.width <= width;
    }, { message: `Sidebar selector overflow at ${width}` }).toBeTruthy();
    await page.screenshot({ path: new URL(`../../output/admin-crm/selector-${width}.png`, import.meta.url).pathname });
    if (width < 768) {
      await selector.selectOption('roofing'); await overview('roofing');
      await expect(page.getByRole('button', { name: 'Open navigation', exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Open navigation', exact: true }).click();
      await selector.selectOption('sales'); await overview('sales');
      await page.getByRole('button', { name: 'Open navigation', exact: true }).click();
      await selector.focus();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('button', { name: 'Open navigation', exact: true })).toBeFocused();
      await expect(selector).not.toBeVisible();
    }
  }
  await page.getByRole('button', { name: 'Collapse sidebar', exact: true }).click();
  await expect(selector).toBeVisible();
  await selector.selectOption('roofing'); await overview('roofing');
  await expect(page.getByRole('button', { name: 'Expand sidebar', exact: true })).toBeVisible();
  await selector.selectOption('sales'); await overview('sales');
  await page.getByRole('button', { name: 'Expand sidebar', exact: true }).click();
  console.log('PASS sidebar-only selector at 320, 390, 768, 1440px; mobile switching and focus; collapsed sidebar switching');

  const secondTab = await context.newPage();
  await secondTab.goto(origin);
  await expect(secondTab.getByRole('combobox', { name: 'CRM workspace' })).toHaveValue('roofing');
  await expect(selector).toHaveValue('sales');
  await secondTab.close();
  expireSales = true; await page.reload();
  await expect(page.getByRole('heading', { name: 'Overview unavailable' })).toBeVisible();
  await expect(selector).toHaveValue('sales');
  await selector.selectOption('roofing'); await overview('roofing');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page).toHaveURL(`${origin}/login`);
  await expect(selector).toHaveCount(0);
  assert.deepEqual(await page.evaluate(() => [localStorage.getItem('admin_token'), localStorage.getItem('sales_admin_token')]), [null, null]);
  await page.evaluate(() => sessionStorage.setItem('zodo-admin-crm', 'unknown'));
  await page.reload();
  await signIn();
  await expect(selector).toHaveValue('roofing');
  console.log('PASS per-tab selection, Sales outage preserves platform login, unified logout, invalid preference fallback');
  console.log(`PASS ${requests.length} mocked API requests; zero requests forwarded to production`);
} finally { await browser.close(); }
