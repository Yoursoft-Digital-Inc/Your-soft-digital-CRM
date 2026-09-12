import assert from 'node:assert/strict';
import { chromium } from '../frontend/node_modules/playwright/index.mjs';
import AxeBuilder from '../frontend/node_modules/@axe-core/playwright/dist/index.mjs';
import { expect } from '../frontend/node_modules/@playwright/test/index.mjs';
const base = process.env.CORPORATE_URL || 'http://127.0.0.1:8772';
const browser = await chromium.launch({ channel: 'chrome' });
const context = await browser.newContext({ reducedMotion: 'reduce' });
const page = await context.newPage();
page.setDefaultTimeout(20000);
try {
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of ['/privacy-policy/', '/terms-of-service/']) {
      await page.goto(base + route, { waitUntil: 'domcontentloaded' });
      await page.locator('[data-active=true] > h2').waitFor();
      let audit = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).include('[aria-label=Breadcrumb]').include('[data-active=true] > h2');
      if (width > 820) {
        await page.locator('.nav-link--dropdown').click();
        await page.locator('.industries-open').waitFor();
        await expect(page.locator('#industriesMegaMenu')).toHaveCSS('opacity', '1');
        audit = audit.include('#industriesMegaMenu');
      }
      const result = await audit.analyze();
      assert.deepEqual(result.violations.map(v => ({ id: v.id, targets: v.nodes.map(n => n.target) })), []);
      console.log(`PASS scoped legal/menu WCAG A/AA audit ${route} ${width}px`);
    }
  }
} finally { await browser.close(); }
