import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from '../frontend/node_modules/playwright/index.mjs';
import AxeBuilder from '../frontend/node_modules/@axe-core/playwright/dist/index.mjs';

// These are implemented public routes, not the wildcard 404 or authenticated CRM.
const sites = [
  [Number(process.env.CORPORATE_TEST_PORT || 8765), 'corporate', ['/about', '/pricing', '/terms-of-service']],
  [Number(process.env.ROOFING_TEST_PORT || 8766), 'roofing', ['/signup', '/forgot-password', '/reset-password', '/contact', '/pricing', '/features', '/integrations', '/solutions', '/terms-of-service', '/security']],
  [Number(process.env.SALES_TEST_PORT || 8767), 'sales', ['/signup', '/reset-password', '/pricing', '/terms-of-service', '/security']],
];
const reports = [];
const browser = await chromium.launch({ headless: true });
await mkdir('output/privacy-audit', { recursive: true });

async function revealPage(page) {
  // Exercise sections revealed by IntersectionObserver before checking their text.
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight * 0.8) {
      scrollTo({ top: y, behavior: 'instant' });
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }
    scrollTo({ top: 0, behavior: 'instant' });
  });
  await page.waitForTimeout(650);
}

async function audit(page, name, route, state = 'desktop') {
  // Framer Motion uses JS animation even with CSS reduced motion. Wait for the
  // current wizard step to finish fading in before measuring text contrast.
  await page.waitForFunction(() => [...document.querySelectorAll('h1')].every(heading => {
    for (let element = heading; element; element = element.parentElement) {
      if (Number(getComputedStyle(element).opacity) < 1) return false;
    }
    return true;
  }));
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  reports.push({ name, route, state, violations: result.violations.map(v => ({
    id: v.id, impact: v.impact,
    nodes: v.nodes.map(n => ({ target: n.target, html: n.html, summary: n.failureSummary })),
  })) });
  console.log(`${name} ${route} (${state}): ${result.violations.map(v => `${v.id}(${v.nodes.length})`).join(', ') || 'passed'}`);
}

try {
  await Promise.all(sites.map(async ([port, name, routes]) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    for (const route of routes) {
      try {
        const response = await page.goto(`http://127.0.0.1:${port}${route}`, { waitUntil: 'networkidle' });
        assert.equal(response.status(), 200, 'Expected implemented public route');
        assert.ok(!(await page.locator('h1').allTextContents()).includes('404'), 'Must not audit fallback 404');
        const reject = page.locator('.zodo-consent-banner [data-choice="reject"]');
        if (await reject.isVisible()) await reject.click();
        await revealPage(page);
        await audit(page, name, route);
      } catch (error) {
        reports.push({ name, route, error: error.message, violations: [] });
      }
    }
    if (name === 'sales') {
      await page.setViewportSize({ width: 320, height: 700 });
      await page.goto(`http://127.0.0.1:${port}/reset-password`, { waitUntil: 'networkidle' });
      await page.getByLabel('New password', { exact: true }).fill('Example!234');
      await page.getByLabel('Confirm password', { exact: true }).fill('Example!234');
      const toggle = page.getByRole('button', { name: 'Show password', exact: true });
      await toggle.focus(); await page.keyboard.press('Enter');
      assert.equal(await page.getByLabel('New password', { exact: true }).getAttribute('type'), 'text');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await audit(page, name, '/reset-password', 'mobile filled');
      await page.goto(`http://127.0.0.1:${port}/signup`, { waitUntil: 'networkidle' });
      for (const [label, value] of [['Full Name', 'Accessibility Test'], ['Work Email', 'accessibility@example.invalid'], ['Password', 'Example!234'], ['Confirm Password', 'Example!234']]) {
        await page.getByLabel(label, { exact: true }).fill(value);
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await audit(page, name, '/signup', 'mobile filled');
      await page.getByRole('button', { name: 'Continue', exact: true }).click();
      await page.getByLabel('Company Name', { exact: true }).fill('Accessibility Test');
      await audit(page, name, '/signup', 'company step');
      await page.getByRole('button', { name: 'Continue', exact: true }).click();
      await page.getByLabel('Country', { exact: true }).selectOption('CA');
      await page.getByLabel('Phone Number', { exact: true }).fill('4165550100');
      await audit(page, name, '/signup', 'contact step');
      // Stop here: the next steps can send an OTP. This test never submits accounts or messages.
    }
    await context.close();
  }));
} finally {
  await writeFile('output/privacy-audit/expanded-public-axe.json', JSON.stringify(reports, null, 2));
  await browser.close();
}
assert.ok(reports.every(r => !r.error && r.violations.length === 0), JSON.stringify(reports.filter(r => r.error || r.violations.length), null, 2));
