import assert from 'node:assert/strict';
import { chromium } from '../frontend/node_modules/playwright/index.mjs';
import AxeBuilder from '../frontend/node_modules/@axe-core/playwright/dist/index.mjs';

const base = process.env.ROOFING_URL || 'http://127.0.0.1:5190';
const browser = await chromium.launch({ channel: 'chrome' });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
const page = await context.newPage();
try {
  for (const [route, selectors] of [
    ['/blog', ['.blog-categories-section', '.blog-pagination']],
    ['/blog/roofing-crm', ['.blog-feature-grid']],
    ['/privacy-policy', ['.public-legal-grid']],
  ]) {
    await page.goto(base + route, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.locator(selectors[0]).waitFor({ state: 'visible', timeout: 20000 });
    let audit = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
    for (const selector of selectors) audit = audit.include(selector);
    const result = await audit.analyze();
    assert.deepEqual(result.violations.map(v => ({ id: v.id, help: v.help, targets: v.nodes.map(n => n.target) })), []);
    console.log(`PASS scoped WCAG A/AA audit ${route}`);
  }
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await Promise.race([browser.close(), new Promise(resolve => setTimeout(resolve, 10000))]);
}
process.exit(process.exitCode || 0);
