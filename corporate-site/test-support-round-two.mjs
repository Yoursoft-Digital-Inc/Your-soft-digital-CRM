import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from '../frontend/node_modules/playwright/index.mjs';
import { expect as baseExpect } from '../frontend/node_modules/@playwright/test/index.mjs';

const expect = baseExpect.configure({ timeout: 20000 });
const base = process.env.ROOFING_URL || 'http://127.0.0.1:5190';
const output = new URL('../output/support-round-two/', import.meta.url);
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ reducedMotion: 'reduce' });
page.setDefaultTimeout(20000);
const errors = [];
page.on('pageerror', error => errors.push(error.message));
await page.route('**/api/v1/**', route => route.abort());
let checks = 0;
const ready = async path => {
  await page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await expect(page.locator('.static-landing-page')).toBeVisible();
  await expect(page.locator('#app-bootstrap-loader')).toHaveCount(0);
};
const overflow = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Page overflows horizontally');
const footerSnapshot = async () => page.locator('.section-footer').evaluate(footer => ({
  text: footer.textContent.replace(/\s+/g, ' ').trim(),
  links: [...footer.querySelectorAll('a')].map(a => a.getAttribute('href')),
  images: [...footer.querySelectorAll('img')].map(img => img.getAttribute('src')),
  styles: [...footer.querySelectorAll('.footer-top, .footer-heading, .footer-nav, .footer-icons-section, .footer-bottom')].map(el => {
    const css = getComputedStyle(el);
    return [css.display, css.fontSize, css.gap, css.gridTemplateColumns, css.marginTop, css.marginBottom];
  }),
}));
const capture = async (selector, name) => {
  const target = page.locator(selector);
  await target.scrollIntoViewIfNeeded();
  await target.locator('img').evaluateAll(images => Promise.all(images.map(image => {
    image.loading = 'eager'; return image.decode();
  })));
  await target.screenshot({ path: new URL(name + '.png', output).pathname, animations: 'disabled' });
};

try {
  for (const width of (process.env.TEST_WIDTHS || '320,390,768,1440').split(',').map(Number)) {
    await page.setViewportSize({ width, height: 1000 });
    await ready('/blog');
    if (width <= 1024) {
      await page.getByRole('button', { name: 'Open navigation menu', exact: true }).click();
      await expect(page.getByRole('dialog', { name: 'Navigation menu' })).toBeVisible();
      await page.getByRole('button', { name: 'Close menu', exact: true }).press('Escape');
      await expect(page.getByRole('dialog', { name: 'Navigation menu' })).toBeHidden();
    }
    for (const category of ['Roofing CRM', 'Estimates', 'Team Management', 'Sales & Marketing', 'All']) {
      await page.getByRole('button', { name: category, exact: true }).click();
      await expect(page.locator('.blog-card:visible')).toHaveCount(category === 'All' ? 4 : 1);
      await expect(page.getByRole('button', { name: category, exact: true })).toHaveAttribute('aria-pressed', 'true');
      if (category !== 'All') await expect(page.locator('.blog-card:visible .blog-card-badge')).toHaveText(category);
    }
    await page.goBack();
    await expect(page.locator('.blog-card:visible .blog-card-badge')).toHaveText('Sales & Marketing');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.blog-card:visible .blog-card-badge')).toHaveText('Sales & Marketing');
    const pagination = page.getByRole('navigation', { name: 'Blog pagination' });
    await expect(pagination).toHaveText('1');
    await expect(pagination.locator('[aria-current=page]')).toHaveCount(1);
    await expect(pagination.locator('a, button')).toHaveCount(0);
    await page.getByRole('button', { name: 'Estimates', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.blog-card:visible .blog-card-badge')).toHaveText('Estimates');
    await overflow();
    await capture('.blog-grid-section', `blog-filter-${width}`);
    console.log(`PASS blog exact filters, keyboard, history, refresh and pagination ${width}px`); checks++;

    await ready('/');
    const homeFooter = await footerSnapshot();
    await ready('/blog/roofing-crm');
    await expect(page.locator('.blog-feature-icon-wrap [data-lucide] > svg')).toHaveCount(4);
    const missing = await page.locator('[data-lucide]').evaluateAll(icons => icons.filter(icon => !icon.querySelector('svg')).map(icon => icon.dataset.lucide));
    assert.deepEqual(missing, [], 'Unrendered article icons');
    assert.ok(await page.locator('.blog-feature-icon-wrap svg').evaluateAll(icons => icons.every(icon => icon.getBoundingClientRect().width >= 36 && icon.getBoundingClientRect().height >= 36)));
    assert.deepEqual(await footerSnapshot(), homeFooter, 'Article footer differs from homepage');
    await capture('.blog-feature-grid', `article-icons-${width}`);
    await capture('.section-footer', `article-footer-${width}`);
    await overflow();
    console.log(`PASS article icon rendering and exact shared footer ${width}px`); checks++;

    for (const route of ['/privacy-policy', '/terms-of-service']) {
      await ready(route);
      const sections = page.locator('.public-legal-section');
      const id = await sections.nth(1).getAttribute('id');
      if (width <= 820) {
        await sections.nth(1).getByRole('button').click();
        await expect(sections.nth(1)).toHaveAttribute('data-active', 'true');
        await expect(sections.nth(1).getByRole('button')).toHaveAttribute('aria-expanded', 'true');
        await page.getByRole('button', { name: /^(Privacy|Terms) navigation$/ }).click();
        await expect(page.locator('#legal-navigation [aria-current]')).toHaveAttribute('href', '#' + id);
        await page.locator('#legal-navigation a').first().click();
        await expect(sections.first()).toHaveAttribute('data-active', 'true');
        await expect(sections.first().getByRole('button')).toHaveAttribute('aria-expanded', 'true');
      } else {
        await page.locator('#legal-navigation a').nth(1).click();
        await expect(sections.nth(1)).toHaveAttribute('data-active', 'true');
        await expect(page.locator('#legal-navigation [aria-current]')).toHaveAttribute('href', '#' + id);
        assert.ok(await page.locator('.public-legal-sidebar').evaluate(sidebar => sidebar.getBoundingClientRect().top >= 0), 'Legal sidebar is off-screen');
        const thirdId = await sections.nth(2).getAttribute('id');
        await sections.nth(2).evaluate(el => window.scrollTo({ top: scrollY + el.getBoundingClientRect().top - 96, behavior: 'instant' }));
        await expect(sections.nth(2)).toHaveAttribute('data-active', 'true');
        await expect(page.locator('#legal-navigation [aria-current]')).toHaveAttribute('href', '#' + thirdId);
      }
      const headingColor = await page.locator('.public-legal-section[data-active=true] h2').evaluate(h => getComputedStyle(h).color);
      const navColor = await page.locator('#legal-navigation [aria-current]').evaluate(a => getComputedStyle(a).color);
      assert.equal(headingColor, navColor);
      await overflow();
      await capture('.public-legal-grid', `${route.slice(1)}-${width}`);
      console.log(`PASS ${route} synchronized heading/navigation and responsive controls ${width}px`); checks++;
    }

    await ready('/');
    if (width >= 1024) {
      await expect(page.locator('.solution-controls')).toHaveCount(0);
      assert.ok(await page.locator('.sol-feature').evaluateAll(cards => {
        const rects = cards.map(card => card.getBoundingClientRect());
        return rects.length === 3 && rects.every(rect => Math.abs(rect.top - rects[0].top) < 1 && rect.left >= 0 && rect.right <= innerWidth);
      }), 'Desktop solution cards are not one horizontal row');
    } else {
      await page.getByRole('button', { name: 'Next solution', exact: true }).click();
      await expect(page.locator('.solution-position')).toHaveText('2 / 3');
      await page.getByRole('button', { name: 'Previous solution', exact: true }).click();
      await expect(page.locator('.solution-position')).toHaveText('1 / 3');
    }
    await capture('.solutions-top', `solutions-${width}`);
    await page.locator('.footer-nav').getByRole('link', { name: /Solutions/ }).click();
    await expect(page).toHaveURL(base + '/solutions');
    await expect(page.getByRole('heading', { level: 1, name: /Separate solution pages for the roofing businesses/ })).toBeVisible();
    await expect(page.getByRole('link', { name: 'View page', exact: true })).toHaveCount(4);
    await expect(page.locator('.section-hero')).toHaveCount(0);
    await overflow();
    console.log(`PASS solutions row/carousel and dedicated destination ${width}px`); checks++;
  }
  assert.deepEqual(errors, [], 'Browser runtime errors');
  console.log(`PASS ${checks} support round-two scenarios; zero browser runtime errors`);
} catch (error) {
  await page.screenshot({ path: new URL('failure.png', output).pathname });
  console.error(error);
  process.exitCode = 1;
} finally {
  await Promise.race([browser.close(), new Promise(resolve => setTimeout(resolve, 10000))]);
}
process.exit(process.exitCode || 0);
