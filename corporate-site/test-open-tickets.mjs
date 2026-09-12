import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from '../frontend/node_modules/playwright/index.mjs';
import { expect as baseExpect } from '../frontend/node_modules/@playwright/test/index.mjs';

const expect = baseExpect.configure({ timeout: 20000 });
const roofing = process.env.ROOFING_URL || 'http://127.0.0.1:5188';
const corporate = process.env.CORPORATE_URL || 'http://127.0.0.1:8768';
const output = new URL('../output/support-eleven/', import.meta.url);
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
const page = await browser.newPage({ reducedMotion: 'reduce' });
page.setDefaultTimeout(20000);
page.on('pageerror', error => errors.push(error.message));
await page.route('**/api/v1/**', route => route.abort());
let checks = 0;
const overflow = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Page-level horizontal overflow');
const ready = async (url, selector) => {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await expect(page.locator(selector)).toBeVisible();
  await expect(page.locator('#app-bootstrap-loader')).toHaveCount(0);
};
const decode = async (selector) => page.locator(`${selector} img`).evaluateAll(images => Promise.all(images.map(image => {
  image.loading = 'eager'; return image.decode();
})));
const screenshot = async (selector, name) => {
  await page.locator(selector).scrollIntoViewIfNeeded();
  await decode(selector);
  await page.locator(selector).screenshot({ path: new URL(`${name}.png`, output).pathname, animations: 'disabled' });
};
try {
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [site, base] of [['roofing', roofing], ['corporate', corporate]]) {
      await ready(base, '.section-hero');
      await decode('.section-hero');
      // The latest corporate reference intentionally overlaps the corner artwork.
      // Its positions are covered by test-support-round-three.mjs.
      if (width < 1200 && (site === 'roofing' || width > 768)) {
        const positions = await page.locator('.section-hero').evaluate(hero => {
          const box = hero.getBoundingClientRect();
          const center = hero.querySelector('.hero-center').getBoundingClientRect();
          return [...hero.querySelectorAll('.sticky-group, .reminders-group, .tasks-group-svg, .integrations-svg-group')].map(el => {
            const rect = el.getBoundingClientRect();
            return { inside: rect.left >= box.left && rect.right <= box.right && rect.top >= box.top && rect.bottom <= box.bottom, separate: rect.bottom <= center.top || rect.top >= center.bottom, height: rect.height };
          });
        });
        assert.equal(positions.length, 4);
        assert.ok(positions.every(p => p.inside && p.separate), `${site}: hero artwork clipped or overlapping text`);
        assert.equal(new Set(positions.map(p => p.height)).size, 1, 'Hero graphic frames inconsistent');
        if (site === 'corporate') {
          assert.ok(await page.locator('.hero-wrapper').evaluate(wrapper => {
            const frame = wrapper.getBoundingClientRect();
            const left = ['.sticky-group', '.tasks-group-svg'];
            const right = ['.reminders-group', '.integrations-svg-group'];
            return left.every(selector => wrapper.querySelector(selector).getBoundingClientRect().left - frame.left <= 9)
              && right.every(selector => frame.right - wrapper.querySelector(selector).getBoundingClientRect().right <= 9)
              && getComputedStyle(wrapper.querySelector('.sticky-group > img')).objectPosition === '0% 0%'
              && getComputedStyle(wrapper.querySelector('.reminders-group > img')).objectPosition === '100% 0%';
          }), 'Corporate artwork is not anchored at the hero corners');
        }
      }
      await screenshot('.section-hero', `${site}-hero-${width}`);
      await screenshot('.section-features', `${site}-features-${width}`);
      if (width <= 768) {
        assert.ok(await page.locator('.feat-card-images').first().evaluate(el => [...el.children].every(img => img.clientWidth >= el.clientWidth * .48)), 'Collaboration graphics too small');
        assert.equal(await page.locator('.feat-row2-cards').evaluate(el => getComputedStyle(el).gap), '0px');
        assert.ok(await page.locator('.feat-row2-cards').evaluate(el => [...el.children].every(img => img.getBoundingClientRect().right >= el.getBoundingClientRect().right - 1)), 'Task graphics do not reach the right frame edge');
      }
      await overflow();
      console.log(`PASS ${site} hero and feature graphics ${width}px`); checks++;
    }

    await ready(`${roofing}/contact`, '.cp-methods');
    await expect(page.locator('.cp-method-icon svg')).toHaveCount(4);
    for (const icon of await page.locator('.cp-method-icon svg').all()) {
      const box = await icon.boundingBox(); assert.ok(box.width >= 24 && box.height >= 24);
      assert.ok(await icon.locator('path, circle, rect').count() > 0);
    }
    await screenshot('.cp-methods', `roofing-contact-${width}`);
    await overflow();
    console.log(`PASS TK-0048 contact icons ${width}px`); checks++;

    await ready(`${corporate}/pricing/`, '.pricing-compare-table');
    if (width <= 768) {
      for (const [value, name, users] of [['2', 'Starter', 'Up to 2'], ['3', 'Growth', 'Up to 5'], ['4', 'Pro', 'Up to 10']]) {
        await page.getByLabel('Compare plan', { exact: true }).selectOption(value);
        await expect(page.locator('.pricing-compare-table thead th:visible')).toHaveCount(2);
        await expect(page.locator('.pricing-th-plan:visible')).toHaveText(name);
        await expect(page.locator('.pricing-compare-table tbody tr').first()).toContainText(users);
        assert.ok(await page.locator('.pricing-compare-table').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      }
      await page.getByRole('button', { name: 'Yearly', exact: true }).click();
      await expect(page.locator('#th-price-pro')).toContainText('$4,309');
      await page.getByRole('button', { name: 'Monthly', exact: true }).click();
      await expect(page.locator('#th-price-pro')).toContainText('$399');
    } else {
      await expect(page.locator('.pricing-compare-table thead th:visible')).toHaveCount(4);
      await expect(page.getByLabel('Compare plan', { exact: true })).toBeHidden();
    }
    await screenshot('.pricing-compare-sec', `corporate-pricing-${width}`);
    await overflow();
    console.log(`PASS TK-0010 pricing comparison ${width}px`); checks++;
  }

  const destinations = ['/about', '/contact', '/whats-new', '/blog', '/product', '/solutions', '/#automation', '/pricing'];
  await page.setViewportSize({ width: 390, height: 900 });
  for (const [index, destination] of destinations.entries()) {
    await ready(roofing, '.section-footer');
    const links = page.locator('.footer-nav a');
    assert.deepEqual(await links.evaluateAll(items => items.map(el => el.getAttribute('href'))), destinations);
    await links.nth(index).click();
    await expect(page).toHaveURL(roofing + destination);
    if (destination.includes('#')) {
      await expect(page.locator(destination.slice(1))).toBeVisible();
    } else if (destination === '/solutions') {
      await expect(page.getByRole('heading', { level: 1, name: /Separate solution pages for the roofing businesses/ })).toBeVisible();
      await expect(page.getByRole('link', { name: 'View page', exact: true })).toHaveCount(4);
    } else {
      await expect(page.locator('.static-landing-page')).toBeVisible();
      assert.match(await page.locator('.static-landing-page').innerText(), /roofing/i);
      assert.doesNotMatch(await page.locator('.static-landing-page').innerText(), /page not found/i);
      await expect(page.locator('.section-hero'), `Footer destination ${destination} fell back to the homepage`).toHaveCount(0);
      await expect(page.locator('.footer-nav a')).toHaveCount(8);
    }
    await overflow();
  }
  console.log('PASS TK-0049 all eight footer links navigated on Roofing, no soft 404 or homepage fallback'); checks++;

  await ready(`${roofing}/whats-new`, '.wn-main');
  await page.getByPlaceholder('Search updates...').fill('invoicing');
  await expect(page.locator('.wn-update-card-wrapper:visible')).toHaveCount(1);
  await page.getByPlaceholder('Search updates...').fill('');
  await expect(page.locator('.wn-update-card-wrapper:visible')).toHaveCount(7);
  assert.ok(await page.locator('.wn-update-card').evaluateAll(cards => cards.every(card => {
    const link = card.querySelector('a').getBoundingClientRect();
    const frame = card.getBoundingClientRect();
    return link.left >= frame.left && link.right <= frame.right && card.scrollWidth <= card.clientWidth + 1;
  })), 'Update card links are clipped');
  await screenshot('.section-footer', 'roofing-footer-mobile');
  console.log('PASS Roofing update content and search'); checks++;

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await ready(roofing, '.solution-controls');
  await page.locator('.solutions-features').scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  await expect(page.locator('.solution-position')).toHaveText('2 / 3', { timeout: 6000 });
  await page.getByRole('button', { name: 'Pause solution slideshow' }).click();
  const pausedAt = await page.locator('.solution-position').innerText();
  await page.waitForTimeout(3300);
  await expect(page.locator('.solution-position')).toHaveText(pausedAt);
  await page.getByRole('button', { name: 'Next solution' }).click();
  await expect(page.locator('.solution-position')).toHaveText('3 / 3');
  await page.getByRole('button', { name: 'Next solution' }).click();
  await expect(page.locator('.solution-position')).toHaveText('1 / 3');
  await page.getByRole('button', { name: 'Previous solution' }).click();
  await expect(page.locator('.solution-position')).toHaveText('3 / 3');
  await page.setViewportSize({ width: 768, height: 900 });
  await expect(page.locator('.solution-position')).toHaveText('3 / 3');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await ready(roofing, '.solution-controls');
  await page.locator('.solutions-features').scrollIntoViewIfNeeded();
  await expect(page.getByRole('button', { name: 'Play solution slideshow' })).toBeVisible();
  await page.waitForTimeout(3300);
  await expect(page.locator('.solution-position')).toHaveText('1 / 3');
  await screenshot('.solutions-top', 'roofing-carousel-tablet');
  console.log('PASS TK-0045 auto-advance, pause, previous/next, wrap, resize and reduced motion'); checks++;
  assert.deepEqual(errors, [], 'Browser runtime errors');
  console.log(`PASS ${checks} open-ticket scenarios; zero browser runtime errors`);
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await Promise.race([browser.close(), new Promise(resolve => setTimeout(resolve, 10000))]);
}
process.exit(process.exitCode || 0);
