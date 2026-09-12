import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from '../frontend/node_modules/playwright/index.mjs';
import { expect as baseExpect } from '../frontend/node_modules/@playwright/test/index.mjs';

const expect = baseExpect.configure({ timeout: 20000 });
const base = process.env.ROOFING_URL || 'http://127.0.0.1:5193';
const output = new URL('../output/roofing-hamburger/', import.meta.url);
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ reducedMotion: 'reduce' });
page.setDefaultTimeout(20000);
const errors = [];
page.on('pageerror', error => errors.push(error.message));
await page.route('**/api/v1/**', route => route.abort());
let checks = 0;

try {
  for (const width of [320, 390, 462, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    for (const path of ['/', '/contact', '/about', '/product', '/pricing', '/whats-new', '/blog', '/blog/roofing-crm', '/terms-of-service', '/privacy-policy']) {
      await page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await expect(page.locator('.static-landing-page')).toBeVisible();
      await expect(page.locator('#app-bootstrap-loader')).toHaveCount(0);
      const menu = page.getByRole('button', { name: 'Open navigation menu', exact: true });
      if (width > 1024) {
        await expect(menu).toBeHidden();
        await expect(page.locator('.navbar .nav-links')).toBeVisible();
      } else {
        await expect(menu).toBeVisible();
        const geometry = async () => menu.evaluate(button => {
          const rect = button.getBoundingClientRect();
          const bars = [...button.querySelectorAll('span')].map(bar => bar.getBoundingClientRect());
          const top = bars[0].top;
          const bottom = bars[2].bottom;
          return {
            touch: rect.width >= 44 && rect.height >= 44,
            compact: bars.length === 3 && bars.every(bar => Math.abs(bar.width - 22) < 1 && Math.abs(bar.height - 2) < 1),
            centered: bars.every(bar => Math.abs((bar.left + bar.right - rect.left - rect.right) / 2) < 1) && Math.abs((top + bottom - rect.top - rect.bottom) / 2) < 1,
            contained: rect.left >= 0 && rect.right <= innerWidth,
          };
        });
        await expect.poll(geometry).toEqual({ touch: true, compact: true, centered: true, contained: true });
        await menu.hover();
        await expect.poll(geometry).toEqual({ touch: true, compact: true, centered: true, contained: true });
        const overlay = page.locator('#mobileNavOverlay');
        await menu.click();
        await expect(overlay).toHaveAttribute('aria-hidden', 'false');
        await expect(overlay).toBeVisible();
        await overlay.locator('.mobile-nav-close-btn').click();
        await expect(overlay).toBeHidden();
        for (const key of ['Enter', 'Space']) {
          await menu.press(key);
          await expect(overlay).toBeVisible();
          await overlay.locator('.mobile-nav-close-btn').click();
          await expect(overlay).toBeHidden();
        }
        if (path === '/contact') await page.locator('.navbar-container').screenshot({ path: new URL(`contact-${width}.png`, output).pathname });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${path} page overflow at ${width}px`);
      }
      checks++;
      console.log(`PASS ${path} hamburger layout and navigation ${width}px`);
    }
  }
  assert.deepEqual(errors, [], 'Browser runtime errors');
  console.log(`PASS ${checks} responsive route checks; zero browser runtime errors`);
} catch (error) {
  await page.screenshot({ path: new URL('failure.png', output).pathname });
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser.close();
}
