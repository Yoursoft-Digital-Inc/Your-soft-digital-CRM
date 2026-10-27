import assert from 'node:assert/strict';
import { chromium } from '../frontend/node_modules/playwright/index.mjs';

const url = process.env.CORPORATE_TEST_URL || 'http://127.0.0.1:8765/';
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 800 } });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.locator('.section-footer .zodo-legal-links').waitFor();
  const placement = await page.locator('.section-footer .zodo-legal-links').evaluate(nav => {
    const footer = nav.closest('.footer-bottom').getBoundingClientRect();
    const items = [...nav.children].map(item => item.getBoundingClientRect());
    const firstRow = items.filter(item => Math.abs(item.top - items[0].top) < 2);
    return {
      navCount: document.querySelectorAll('.zodo-legal-links').length,
      centerError: Math.abs((Math.min(...firstRow.map(item => item.left)) + Math.max(...firstRow.map(item => item.right))) / 2 - (footer.left + footer.right) / 2),
      overflow: document.documentElement.scrollWidth > innerWidth + 1,
    };
  });
  assert.equal(placement.navCount, 1, 'The legal navigation must appear only once in the footer');
  assert.equal(placement.overflow, false, 'The footer must not create mobile horizontal overflow');
  assert.ok(placement.centerError < 10, `The first wrapped link row must be centered; error was ${placement.centerError}px`);
  console.log(`${url}: footer links stay inside the footer and center on mobile`);
} finally {
  await browser.close();
}
