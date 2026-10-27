import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '../frontend/node_modules/playwright/index.mjs';

// Pass additional repository roots to exercise every shipped runtime without starting app servers.
const roots = process.argv.length > 2 ? process.argv.slice(2) : [fileURLToPath(new URL('..', import.meta.url))];
const browser = await chromium.launch({ headless: true });
try {
  for (const root of roots) {
    const runtime = await readFile(path.resolve(root, 'frontend/public/legal/privacy-controls.js'), 'utf8');
    const stylesheet = await readFile(path.resolve(root, 'frontend/public/legal/legal.css'), 'utf8');
    const context = await browser.newContext();
    await context.route('http://consent.test/', route => route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html lang="en"><head><title>Consent regression</title><style>${stylesheet}</style></head><body><div id="root"><header><button>Navigation</button></header><main style="min-height:2400px">Main content</main><footer><button id="footer-settings" data-zodo-cookie-settings>Cookie settings</button></footer></div></body></html>`,
    }));
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));

    for (const choice of ['accept', 'reject', 'save']) {
      await page.goto('http://consent.test/');
      await page.evaluate(() => localStorage.clear());
      await page.addScriptTag({ content: runtime });
      await page.locator('.zodo-consent-banner [data-zodo-cookie-settings]').click();
      const beforeChoice = await page.evaluate(() => { window.scrollTo(0, 200); return window.scrollY; });
      await page.locator(`dialog [data-choice="${choice}"]`).click();
      assert.equal(await page.evaluate(() => window.scrollY), beforeChoice,
        `${choice} must not scroll the page to the footer`);
      assert.equal(await page.locator('dialog').isVisible(), false, `${choice} must close settings`);
      assert.equal(await page.locator('.zodo-cookie-launcher').count(), 0,
        `${choice} must not leave a floating privacy button after a choice`);
      assert.equal(await page.locator('#footer-settings').evaluate(element => element === document.activeElement), true,
        `${choice} from the first-visit settings must focus the footer control`);
      await page.reload();
      await page.addScriptTag({ content: runtime });
      assert.equal(await page.locator('.zodo-consent-banner').isVisible(), false,
        `${choice} must remain saved after a reload`);
      assert.equal(await page.locator('.zodo-cookie-launcher').count(), 0);
    }

    for (const choice of ['accept', 'reject']) {
      await page.goto('http://consent.test/');
      await page.evaluate(() => localStorage.clear());
      await page.addScriptTag({ content: runtime });
      const beforeChoice = await page.evaluate(() => { window.scrollTo(0, 200); return window.scrollY; });
      await page.locator(`.zodo-consent-banner [data-choice="${choice}"]`).click();
      assert.equal(await page.evaluate(() => window.scrollY), beforeChoice,
        `${choice} on the banner must not scroll the page to the footer`);
    }

    // The React root precedes main in document order; the skip link must bypass navigation inside it.
    await page.locator('.zodo-skip').focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('main').evaluate(element => element === document.activeElement), true,
      'Keyboard skip link must prioritize the main landmark over its React root ancestor');

    // A visible footer trigger keeps native dialog focus restoration.
    await page.locator('#footer-settings').click();
    await page.locator('dialog [data-choice="save"]').click();
    assert.equal(await page.locator('#footer-settings').evaluate(element => element === document.activeElement), true);

    await page.evaluate(() => {
      window.cleanupCalls = [];
      window.consentChanges = [];
      window.addEventListener('zodo:consent-change', event => window.consentChanges.push(event.detail));
      window.ZodoPrivacy.register('broken-cleanup', 'analytics', () => () => {
        window.cleanupCalls.push('broken');
        throw new Error('Expected regression-test cleanup failure');
      });
      window.ZodoPrivacy.register('later-analytics', 'analytics', () => () => window.cleanupCalls.push('analytics'));
      window.ZodoPrivacy.register('later-marketing', 'marketing', () => () => window.cleanupCalls.push('marketing'));
    });
    await page.locator('#footer-settings').click();
    await page.locator('dialog [data-choice="accept"]').click();
    await page.locator('#footer-settings').click();
    await page.locator('dialog [data-choice="reject"]').click();
    assert.deepEqual(await page.evaluate(() => window.cleanupCalls), ['broken', 'analytics', 'marketing'],
      'One broken provider must not prevent withdrawal cleanup for the remaining providers');
    assert.deepEqual(await page.evaluate(() => window.consentChanges.map(value => [value.analytics, value.marketing])),
      [[true, true], [false, false]], 'Withdrawal must still notify consumers');
    assert.equal(await page.locator('dialog').isVisible(), false, 'Withdrawal must still finish updating the interface');
    assert.deepEqual(await page.evaluate(() => {
      const value = JSON.parse(localStorage.getItem('zodo-consent-v1'));
      return [value.analytics, value.marketing];
    }), [false, false], 'Rejection must remain persisted');
    assert.deepEqual(pageErrors, [], 'Provider cleanup failures must not become unhandled page errors');
    await context.close();
    console.log(`${path.resolve(root)}: first-visit focus, keyboard skip and resilient consent withdrawal passed`);
  }
} finally {
  await browser.close();
}
