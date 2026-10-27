import assert from 'node:assert/strict';
import { chromium } from '../frontend/node_modules/playwright/index.mjs';
import AxeBuilder from '../frontend/node_modules/@axe-core/playwright/dist/index.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
const browser = await chromium.launch({headless:true});
const reports=[];
await mkdir('output/privacy-audit',{recursive:true});
try {
for (const [port,name,domain] of [[Number(process.env.CORPORATE_TEST_PORT || 8765),'corporate','zodo.ca'],[Number(process.env.ROOFING_TEST_PORT || 8766),'roofing','roofing.zodo.ca'],[Number(process.env.SALES_TEST_PORT || 8767),'sales','sales.zodo.ca']]) {
 const context=await browser.newContext();
 await context.addInitScript(() => {
  localStorage.setItem('ys_analytics_visitor','legacy-test-visitor');
  sessionStorage.setItem('ys_analytics_session','legacy-test-session');
 });
 const trackingRequests=[];
 await context.route('**/api/v1/public/website-analytics/**', async route => {
  trackingRequests.push(route.request().url());
  await route.abort();
 });
 const page=await context.newPage();
 const errors=[];
 await page.goto(`http://127.0.0.1:${port}/`,{waitUntil:'networkidle'});
 assert.equal(await page.evaluate(()=>localStorage.getItem('ys_analytics_visitor')),null);
 assert.equal(await page.evaluate(()=>sessionStorage.getItem('ys_analytics_session')),null);
 await page.locator('.zodo-consent-banner [data-choice="reject"]').click();
 await page.locator('.zodo-legal-links a[href="/cookie-policy"]').click();
 await page.waitForURL(/\/cookie-policy\/?$/);
 await page.locator('main h1').waitFor();
 await page.locator('.zodo-legal-links [data-zodo-cookie-settings]').click();
 assert.ok(await page.locator('dialog').isVisible());
 await page.keyboard.press('Escape');
 await page.evaluate(()=>localStorage.removeItem('zodo-consent-v1'));

 page.on('pageerror',e=>errors.push(e.message));
 for(const route of ['privacy-policy','cookie-policy','accessibility']) {
  await page.goto(`http://127.0.0.1:${port}/${route}`,{waitUntil:'networkidle'});
  await page.locator('main h1').waitFor();
  assert.equal(await page.evaluate(() => window.scrollY), 0, `${name}: a policy without a fragment must open at its hero`);
  assert.ok((await page.locator('main').innerText()).includes('Yoursoft Digital Inc.'));
  assert.ok((await page.locator('main').innerText()).includes(domain));
  assert.ok(await page.locator('main a[href="mailto:privacy@yoursoftdigital.ca"]').count());
  const audit=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();
  reports.push({name,route,violations:audit.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.map(n=>({html:n.html,summary:n.failureSummary}))}))});
 }
 await page.evaluate(()=>{window.starts=0;window.stops=0;window.ZodoPrivacy.register('test','analytics',()=>{window.starts++;return()=>{window.stops++}})});
 assert.equal(await page.evaluate(()=>window.starts),0,'Must not start before consent');
 await page.locator('.zodo-consent-banner [data-choice="reject"]').click();
 assert.equal(await page.evaluate(()=>window.starts),0,'Reject must not start tracker');
 await page.reload({waitUntil:'networkidle'});
 assert.ok(await page.locator('.zodo-consent-banner').isHidden(),'Rejection must persist');
 assert.equal(await page.locator('.zodo-cookie-launcher').count(),0,'No floating privacy control after rejection');
 await page.evaluate(()=>{window.starts=0;window.stops=0;window.ZodoPrivacy.register('test','analytics',()=>{window.starts++;return()=>{window.stops++}})});
 await page.locator('.zodo-legal-links [data-zodo-cookie-settings]').click();
 await page.locator('dialog [data-choice="accept"]').click();
 assert.equal(await page.evaluate(()=>window.starts),1,'Accept must start integration');
 await page.locator('.zodo-legal-links [data-zodo-cookie-settings]').click();
 await page.locator('dialog [data-choice="reject"]').click();
 assert.equal(await page.evaluate(()=>window.stops),1,'Withdrawal must stop integration');
 await page.locator('.zodo-legal-links [data-zodo-cookie-settings]').click();
 await page.getByRole('checkbox',{name:'Allow optional analytics'}).check();
 await page.locator('dialog [data-choice="save"]').click();
 assert.deepEqual(await page.evaluate(()=>[window.ZodoPrivacy.hasConsent('analytics'),window.ZodoPrivacy.hasConsent('marketing')]),[true,false]);
 await page.locator('.zodo-legal-links [data-zodo-cookie-settings]').click();
 const dialogAudit=await new AxeBuilder({page}).include('dialog').withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();
 assert.equal(dialogAudit.violations.length,0,JSON.stringify(dialogAudit.violations));
 await page.keyboard.press('Escape');
 assert.ok(await page.locator('dialog').isHidden());
 assert.ok(await page.locator('.zodo-legal-links [data-zodo-cookie-settings]').evaluate(e=>e===document.activeElement),'Dialog restores focus');
 await page.evaluate(()=>localStorage.setItem('zodo-consent-v1',JSON.stringify({version:1,analytics:true,marketing:true,savedAt:Date.now()-181*86400000})));
 await page.reload({waitUntil:'networkidle'});
 assert.ok(await page.locator('.zodo-consent-banner').isVisible(),'Expired consent prompts again');
 assert.equal(await page.evaluate(()=>window.ZodoPrivacy.hasConsent('analytics')),false);
 for(const width of [320,390,1440]) {
  await page.setViewportSize({width,height:900});
  await page.goto(`http://127.0.0.1:${port}/cookie-policy`,{waitUntil:'networkidle'});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`${name} overflow at ${width}`);
  await page.screenshot({path:`output/privacy-audit/${name}-${width}.png`,fullPage:true});
 }
 // A separate origin must not inherit this origin's consent.
 const other=await context.newPage();
 await other.goto(`http://localhost:${port}/cookie-policy`,{waitUntil:'networkidle'});
 assert.equal(await other.evaluate(()=>window.ZodoPrivacy.hasConsent('analytics')),false);
 assert.ok(await other.locator('.zodo-consent-banner').isVisible());
 assert.deepEqual(trackingRequests,[],`${name} must not load the tracker without reliable withdrawal support`);
 assert.deepEqual(errors,[],`${name} browser errors`);
 await context.close();
 console.log(`${name}: policy routes, consent lifecycle, dialog, per-origin storage and mobile checks passed`);
}
const blocked=await browser.newContext();
await blocked.addInitScript(()=>{Storage.prototype.setItem=()=>{throw new DOMException('blocked','SecurityError')};Storage.prototype.getItem=()=>{throw new DOMException('blocked','SecurityError')}});
const page=await blocked.newPage();
await page.goto(`http://127.0.0.1:${process.env.CORPORATE_TEST_PORT || '8765'}/cookie-policy`);
await page.locator('.zodo-consent-banner [data-choice="reject"]').click();
assert.equal(await page.evaluate(()=>window.ZodoPrivacy.hasConsent('analytics')),false);
await blocked.close();
await writeFile('output/privacy-audit/axe-results.json',JSON.stringify(reports,null,2));
const failures=reports.filter(r=>r.violations.length);
console.log(JSON.stringify(failures,null,2));
assert.equal(failures.length,0,'Policy accessibility violations need review');
} finally { await browser.close(); }
