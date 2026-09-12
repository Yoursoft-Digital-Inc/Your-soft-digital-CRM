import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from '../frontend/node_modules/playwright/index.mjs';
import { expect as baseExpect } from '../frontend/node_modules/@playwright/test/index.mjs';
import AxeBuilder from '../frontend/node_modules/@axe-core/playwright/dist/index.mjs';
const expect = baseExpect.configure({ timeout: 20000 });
const base = process.env.ROOFING_URL || 'http://127.0.0.1:5192';
const output = new URL('../output/support-round-three/', import.meta.url);
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const context = await browser.newContext();
const page = await context.newPage();
page.on('pageerror', error => console.error('PAGE ERROR', error.message));
page.setDefaultTimeout(20000);
page.setDefaultNavigationTimeout(30000);
const employee = { id: 'test-admin', firstName: 'Test', lastName: 'Admin', email: 'test@example.test', roleName: 'Admin', role: { name: 'Admin' } };
await page.addInitScript(employee => {
  for (const key of ['accessToken', 'token']) localStorage.setItem(key, 'mock-support-test');
  for (const key of ['employee', 'user']) localStorage.setItem(key, JSON.stringify(employee));
  localStorage.setItem('tenant', JSON.stringify({ id: 'mock-tenant', plan: 'premium', onboardingCompleted: true }));
  for (const key of ['permissions', 'availableFeatures', 'enabledFeatures']) localStorage.setItem(key, JSON.stringify(['support']));
  localStorage.setItem('onboardingCompleted', 'true');
}, employee);
let submission;
await page.route('**/api/**', async route => {
  const request = route.request();
  const path = new URL(request.url()).pathname;
  let data = [];
  if (path.endsWith('/permissions/current')) data = { employee, permissions: ['support.view', 'support.create'] };
  if (path.endsWith('/sessions/current-status')) data = { active: true };
  if (path.endsWith('/employees/me')) data = employee;
  if (path.endsWith('/settings/company/branding')) data = { companyName: 'Test workspace', logoUrl: null };
  if (request.method() === 'POST' && path.includes('/support-tickets')) {
    submission = { path, body: request.postData() };
    data = { id: 'test-ticket', ticketNumber: 'TK-TEST', subject: 'Modal test', description: 'A local-only modal regression test.', status: 'OPEN', priority: 'MEDIUM', category: 'Technical', requesterName: 'Test Admin', requesterEmail: employee.email, messagesCount: 0, internalNotesCount: 0, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), attachments: [], messages: [], activity: [], tags: [] };
  }
  await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data, meta: { total: 0 } }) });
});
try {
  for (const viewport of [{ width: 1366, height: 768 }, { width: 1024, height: 600 }, { width: 768, height: 1024 }, { width: 390, height: 844 }, { width: 320, height: 568 }]) {
    await page.setViewportSize(viewport);
    await page.goto(base + '/support/tickets', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'New Ticket', exact: true }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Create Support Ticket' });
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveCSS('opacity', '1');
    await expect(page.getByTestId('global-ai-fab')).toBeHidden();
    if (viewport.width === 390) {
      const audit = await new AxeBuilder({ page }).include('[role=dialog]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      assert.deepEqual(audit.violations.map(v => ({ id: v.id, targets: v.nodes.map(n => n.target) })), []);
      console.log('PASS scoped ticket modal WCAG A/AA audit');
    }
    const create = dialog.getByRole('button', { name: 'Create Ticket', exact: true });
    await expect(create).toBeDisabled();
    await dialog.getByLabel('Subject *', { exact: true }).fill('ab');
    await expect(dialog.getByText('Subject must be at least 3 characters.')).toBeVisible();
    await dialog.getByLabel('Subject *', { exact: true }).fill('Modal test');
    await dialog.getByLabel('Description *', { exact: true }).fill('A local-only modal regression test.');
    await dialog.getByLabel('Priority', { exact: true }).click();
    await page.getByRole('option', { name: 'High', exact: true }).click();
    await expect(dialog.getByLabel('Priority', { exact: true })).toHaveText('High');
    await dialog.locator('input[type=file]').setInputFiles(Array.from({ length: 10 }, (_, i) => ({ name: `test-${i}.txt`, mimeType: 'text/plain', buffer: Buffer.from('test') })));
    await expect(create).toBeEnabled();
    const fieldDimensions = await dialog.getByTestId('create-ticket-fields').evaluate(el => ({ height: el.clientHeight, scroll: el.scrollHeight }));
    assert.ok(fieldDimensions.scroll > fieldDimensions.height, 'Long form must scroll internally');
    const bounds = await dialog.boundingBox();
    const button = await create.boundingBox();
    assert.ok(bounds.y >= -1 && bounds.y + bounds.height <= viewport.height + 1, 'Dialog clipped');
    assert.ok(button.y >= 0 && button.y + button.height <= viewport.height, 'Create button off-screen');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Page overflow');
    await dialog.screenshot({ path: new URL(`support-modal-${viewport.width}.png`, output).pathname });
    await create.click();
    await expect(dialog).toBeHidden();
    await expect(page.getByTestId('global-ai-fab')).toBeVisible();
    assert.equal(submission.path.endsWith('/support-tickets/with-attachments'), true);
    assert.ok(submission.body.includes('Modal test') && submission.body.includes('test-9.txt'), 'Existing multipart contract changed');
    console.log(`PASS support modal ${viewport.width}x${viewport.height}: validation, attachments, visible footer, mocked submission`);
  }
} catch (error) {
  console.error('Support modal URL:', page.url(), await page.locator('body').innerText());
  await page.screenshot({ path: new URL('support-modal-failure.png', output).pathname });
  throw error;
} finally { await browser.close(); }
