import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from '../frontend/node_modules/playwright/index.mjs';
import { expect as baseExpect } from '../frontend/node_modules/@playwright/test/index.mjs';

const expect = baseExpect.configure({ timeout: 20000 });

const roofing = process.env.ROOFING_URL || 'http://127.0.0.1:5187';
const corporate = process.env.CORPORATE_URL || 'http://127.0.0.1:8767';
const output = new URL('../output/support-eight/', import.meta.url);
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const errors = [];
let checks = 0;
const page = await browser.newPage();
page.on('pageerror', error => errors.push(error.message));
await page.route('**/api/v1/**', route => route.abort());
const noOverflow = async () => {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Document overflows horizontally');
};
try {
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of ['terms-of-service', 'privacy-policy']) {
      await page.goto(`${roofing}/${route}`);
      await expect(page.locator('.public-legal')).toBeVisible();
      await expect(page.locator('#app-bootstrap-loader')).toHaveCount(0);
      await noOverflow();
      const breadcrumb = await page.locator('.public-legal-breadcrumb li > :last-child').evaluateAll(items => items.map(el => {
        const range = document.createRange(); range.selectNodeContents(el);
        const box = range.getBoundingClientRect(); return box.y + box.height / 2;
      }));
      assert.ok(Math.max(...breadcrumb) - Math.min(...breadcrumb) < 2, 'Breadcrumb is misaligned');
      assert.equal(await page.locator('.public-legal-section').count(), route === 'privacy-policy' ? 12 : 6);
      if (width <= 820) {
        for (const section of await page.locator('.public-legal-section').all()) {
          const button = section.getByRole('button');
          await expect(section.getByRole('heading')).toHaveCount(1);
          if (await button.getAttribute('aria-expanded') !== 'true') await button.click();
          await expect(button).toHaveAttribute('aria-expanded', 'true');
          const panel = section.locator('.public-legal-section-content');
          await expect(panel).toBeVisible();
          assert.ok(await panel.evaluate(el => el.scrollHeight <= el.clientHeight + 1), 'Legal text is clipped');
          assert.ok(await button.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'Heading is clipped');
          await button.click();
          await expect(panel).toBeHidden();
        }
        await page.locator('.public-legal-nav-toggle').click();
        await page.locator('#legal-navigation a').last().click();
        await expect(page.locator('.public-legal-section-content').last()).toBeVisible();
        await page.locator('.hamburger').click();
        await expect(page.getByRole('dialog', { name: 'Navigation menu' })).toBeVisible();
        await page.getByRole('button', { name: 'Close menu', exact: true }).click();
        await expect(page.getByRole('dialog', { name: 'Navigation menu' })).toBeHidden();
      } else {
        for (const panel of await page.locator('.public-legal-section-content').all()) await expect(panel).toBeVisible();
      }
      const footer = page.locator('.section-footer');
      assert.equal(await footer.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(248, 249, 250)');
      assert.equal(await footer.locator('.footer-nav a').count(), 8);
      for (const link of await footer.locator('.footer-nav a').all()) {
        assert.match(await link.getAttribute('href'), /^\/(?:about|contact|whats-new|blog|product|#solutions|#automation|pricing)$/);
      }
      await footer.scrollIntoViewIfNeeded();
      await noOverflow();
      await page.screenshot({ path: new URL(`roofing-${route}-footer-${width}.png`, output).pathname });
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      await page.screenshot({ path: new URL(`roofing-${route}-${width}.png`, output).pathname });
      console.log(`PASS Roofing ${route} ${width}px: headings, text, breadcrumb, menu, footer`);
      checks++;
    }
    for (const [route, prefix, id] of [
      ['terms-of-service', 'terms', 'text-messaging-terms'],
      ['privacy-policy', 'privacy', 'text-messaging-privacy'],
    ]) {
      await page.goto(`${corporate}/${route}/`);
      const section = page.locator(`#${id}`);
      if (width <= 820) {
        assert.equal(await page.locator(`.${prefix}-accordion-button`).count(), await page.locator(`.${prefix}-section`).count());
        await section.getByRole('button').click();
        const panel = section.locator(`.${prefix}-section-content`);
        await expect(section.getByRole('button')).toHaveAttribute('aria-expanded', 'true');
        assert.ok(await panel.evaluate(el => el.scrollHeight <= el.clientHeight + 1), 'SMS terms are clipped');
        assert.ok(await panel.evaluate(el => parseFloat(getComputedStyle(el).paddingLeft) + parseFloat(getComputedStyle(el.firstElementChild).paddingLeft) >= 16));
        await section.screenshot({ path: new URL(`corporate-${route}-${width}.png`, output).pathname });
      } else {
        await page.locator(`a.${prefix}-nav-link[href="#${id}"]`).click();
        await expect.poll(() => section.evaluate(el => Math.abs(el.getBoundingClientRect().top))).toBeLessThan(200);
      }
      await noOverflow();
      console.log(`PASS ZODO ${route} ${width}px: SMS accordion, navigation, wrapping`);
      checks++;
    }
  }
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto(`${corporate}/product/`);
  const cards = page.locator('.pp-integrations .pp-integration-item');
  await expect(cards).toHaveCount(6);
  await expect(cards.filter({ hasText: 'Gmail' })).toBeVisible();
  for (const card of await cards.all()) {
    await card.scrollIntoViewIfNeeded();
    if (await card.locator('img').count()) {
      await expect.poll(() => card.locator('img').evaluate(img => img.complete && img.naturalWidth > 0)).toBeTruthy();
    } else {
      await expect(card.locator('svg')).toBeVisible();
    }
  }
  const boxes = await cards.evaluateAll(items => items.map(el => el.getBoundingClientRect().toJSON()));
  assert.ok(Math.abs(boxes[4].y - boxes[5].y) < 2, 'Last integration row is not balanced');
  await page.locator('.pp-integrations').screenshot({ path: new URL('integration-grid-mobile.png', output).pathname });
  await noOverflow();
  console.log('PASS TK-0007: six loaded icons in a balanced mobile grid');
  checks++;
  await page.goto(`${roofing}/login`);
  await expect(page.locator('link[rel=icon]')).toHaveAttribute('href', '/assets/zodo-crm-mark.svg?v=20260911');
  const icon = await page.request.get(`${roofing}/assets/zodo-crm-mark.svg?v=20260911`);
  assert.equal(icon.status(), 200);
  assert.match(await icon.text(), /<svg/);
  await page.goto(`${roofing}/dashboard`);
  await expect(page).toHaveURL(/\/login/);
  console.log('PASS TK-0054: CRM Z favicon loads; protected routes still require login');
  checks++;
  assert.deepEqual(errors, [], 'Browser runtime errors');
  console.log(`PASS: ${checks} support regression scenarios; zero browser runtime errors`);
} finally {
  await browser.close();
}
