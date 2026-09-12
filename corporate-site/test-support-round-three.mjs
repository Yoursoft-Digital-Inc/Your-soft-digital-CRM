import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from '../frontend/node_modules/playwright/index.mjs';
import { expect as baseExpect } from '../frontend/node_modules/@playwright/test/index.mjs';

const expect = baseExpect.configure({ timeout: 15000 });
const base = process.env.CORPORATE_URL || 'http://127.0.0.1:8772';
const output = new URL(`../output/support-round-three/${base.startsWith('https:') ? 'live/' : ''}`, import.meta.url);
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ reducedMotion: 'reduce' });
page.setDefaultTimeout(20000);
page.setDefaultNavigationTimeout(30000);
const errors = [];
page.on('pageerror', error => errors.push(error.message));
await page.route('**/api/**', route => route.abort());
let checks = 0;
const ready = async path => {
  console.log('Checking', path, page.viewportSize().width);
  await page.goto(base + path, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('.navbar-container')).toBeVisible();
  await expect(page.locator('#industriesMegaMenu')).toHaveAttribute('aria-hidden', 'true');
};
const overflow = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Horizontal page overflow');
const capture = async (selector, name) => {
  const el = page.locator(selector);
  await el.scrollIntoViewIfNeeded();
  await el.locator('img').evaluateAll(images => Promise.all(images.map(img => { img.loading = 'eager'; return img.decode(); })));
  await el.screenshot({ path: new URL(name + '.png', output).pathname, animations: 'disabled' });
};
const box = async selector => page.locator(selector).boundingBox();
try {
  for (const width of (process.env.TEST_WIDTHS || '320,390,768,1440').split(',').map(Number)) {
    await page.setViewportSize({ width, height: 900 });
    await ready('/');
    await expect(page.locator('.hero-center-textai5')).toBeVisible();
    assert.equal(await page.locator('.centertext3555').evaluate(el => getComputedStyle(el, '::before').backgroundColor), 'rgb(253, 224, 71)');
    await capture('.section-hero', `hero-${width}`);
    if (width <= 768) {
      const wrapper = await box('.hero-wrapper');
      const left = await box('.sticky-group');
      const right = await box('.reminders-group');
      const logo = await box('.hero-center-logo-card');
      const heading = await box('.hero-title');
      assert.ok(left.x <= wrapper.x + 1 && right.x + right.width >= wrapper.x + wrapper.width - 1, 'Hero art not anchored at edges');
      assert.ok(logo.y < heading.y && logo.x > left.x, 'Logo not centered above headline');
      for (const selector of ['.bluetick', '.clock', '.leftoverlaycard', '.rightoverlaycard']) await expect(page.locator(selector)).toBeVisible();
      await capture('.features-row-1', `features-${width}`);
      const workspace = await box('.feat-img-workspace');
      const team = await box('.feat-img-marketing');
      assert.ok(team.y > workspace.y && team.x > workspace.x && team.y < workspace.y + workspace.height, 'Collaboration artwork does not overlap');
      const time = await box('.feat-time-images');
      const weekly = await box('.feat-img-weekly');
      const percent = await box('.feat-img-percent');
      assert.ok(weekly.x < time.x && percent.x + percent.width > time.x + time.width, 'Time graphics not flush to card edges');
      await expect(page.locator('.feat-img-meetings')).toBeHidden();
      await capture('.feat-row2-left', `task-${width}`);
      const timeline = await box('.feat-img-timeline');
      const tasks = await box('.feat-img-tasks');
      assert.ok(tasks.y > timeline.y && tasks.y < timeline.y + timeline.height, 'Task graphics do not overlap');
    }
    assert.equal(await page.locator('.solns').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(243, 244, 246)');
    assert.ok(await page.locator('.solns').evaluate(el => {
      const rect = el.getBoundingClientRect();
      const parent = el.parentElement.getBoundingClientRect();
      return Math.abs(rect.left + rect.width / 2 - parent.left - parent.width / 2) < 1;
    }), 'Solutions label is not centered');
    const pillStyle = el => { const css = getComputedStyle(el); return ['padding', 'fontWeight', 'fontSize', 'borderRadius', 'boxShadow'].map(key => css[key]); };
    assert.deepEqual(await page.locator('.solns').evaluate(pillStyle), await page.locator('.section-features > .pill-btn').evaluate(pillStyle));
    await overflow();
    console.log(`PASS hero yellow badge, corners and feature references ${width}px`); checks++;

    for (const route of ['/privacy-policy/', '/terms-of-service/']) {
      await ready(route);
      const sections = page.locator('.privacy-section, .terms-section');
      const links = page.locator('.privacy-nav-link, .terms-nav-link');
      const id = await sections.nth(1).getAttribute('id');
      if (width > 820) {
        const trigger = page.locator('.nav-link--dropdown');
        await trigger.hover();
        await expect(trigger).toHaveAttribute('aria-expanded', 'true');
        await expect(page.locator('#industriesMegaMenu')).toBeVisible();
        await page.locator('[data-industry=sales]').hover();
        await expect(page.locator('[data-panel=sales]')).toHaveClass(/active/);
        await trigger.press('Escape');
        await expect(trigger).toHaveAttribute('aria-expanded', 'false');
        await trigger.press('ArrowDown');
        await expect(trigger).toHaveAttribute('aria-expanded', 'true');
        await page.keyboard.press('Escape');
        await links.nth(1).click();
        await expect(sections.nth(1)).toHaveAttribute('data-active', 'true');
        await sections.nth(2).evaluate(el => window.scrollTo({ top: scrollY + el.getBoundingClientRect().top - 100, behavior: 'instant' }));
        await expect(sections.nth(2)).toHaveAttribute('data-active', 'true');
      } else {
        await sections.nth(1).getByRole('button').click();
        await expect(sections.nth(1).getByRole('button')).toHaveAttribute('aria-expanded', 'true');
        await expect(sections.nth(1)).toHaveAttribute('data-active', 'true');
        await expect(page.locator(`a[href="#${id}"][aria-current=location]`)).toHaveCount(1);
      }
      const heading = page.locator('[data-active=true] > h2');
      assert.equal(await heading.evaluate(el => getComputedStyle(el).color), 'rgb(37, 99, 235)');
      const active = page.locator('.privacy-nav-link[aria-current], .terms-nav-link[aria-current]');
      await expect(active).toHaveCount(1);
      assert.equal(await page.locator('[aria-label=Breadcrumb] [aria-current]').evaluate(el => getComputedStyle(el).color), 'rgb(37, 99, 235)');
      await capture('.privacy-container, .terms-container', `legal-${route.split('/')[1]}-${width}`);
      await overflow();
      console.log(`PASS legal menu, keyboard, breadcrumb, section sync ${route} ${width}px`); checks++;
    }
    await ready('/product/');
    await page.getByRole('link', { name: 'Explore Features', exact: true }).click();
    await expect(page).toHaveURL(/#pp-features$/);
    await expect(page.locator('#pp-features')).toBeInViewport();
    assert.ok(await page.locator('.pp-cta-inner').evaluate(el => getComputedStyle(el, '::after').backgroundImage.includes('radial-gradient')));
    await capture('.pp-cta-inner', `product-cta-${width}`);
    await page.locator('.pp-cta-btn').click();
    await expect(page).toHaveURL(/\/book-demo\/?$/);
    await ready('/product/');
    await page.locator('.pp-btn-primary').first().click();
    await expect(page).toHaveURL(/\/book-demo\/?$/);
    await ready('/contact/');
    await page.locator('.cp-cta-card .cp-btn-primary').click();
    await expect(page).toHaveURL(/\/book-demo\/?$/);
    await ready('/pricing/');
    const signups = page.getByRole('link', { name: 'Get started', exact: true });
    await expect(signups).toHaveCount(3);
    for (const link of await signups.all()) await expect(link).toHaveAttribute('href', 'https://roofing.zodo.ca/signup');
    await expect(page.getByRole('link', { name: /^Contact sales$/i })).toHaveAttribute('href', '/contact?intent=sales');
    if (width <= 768) {
      const switcher = page.locator('.pricing-plan-switcher');
      const padding = await switcher.evaluate(el => [getComputedStyle(el).paddingLeft, getComputedStyle(el).paddingRight]);
      assert.deepEqual(padding, ['16px', '16px']);
      await switcher.locator('select').selectOption({ label: 'Pro' });
      await capture('.pricing-compare-sec', `pricing-${width}`);
    }
    await overflow();
    await page.getByRole('link', { name: /^Contact sales$/i }).click();
    await expect(page).toHaveURL(/\/contact\/?\?intent=sales$/);
    console.log(`PASS product/contact/pricing CTA navigation and plan toolbar ${width}px`); checks++;
  }
  assert.deepEqual(errors, []);
  console.log(`PASS ${checks} support round-three scenarios; no JavaScript errors`);
} finally { await browser.close(); }
