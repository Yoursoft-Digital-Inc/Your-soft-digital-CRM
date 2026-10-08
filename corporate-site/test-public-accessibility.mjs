import { chromium } from '../frontend/node_modules/playwright/index.mjs';
import AxeBuilder from '../frontend/node_modules/@axe-core/playwright/dist/index.mjs';
import {writeFile,mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
await mkdir('output/privacy-audit',{recursive:true});
const browser=await chromium.launch({headless:true});
const results=[];
for(const [port,name,routes] of [[Number(process.env.CORPORATE_TEST_PORT || 8765),'corporate',['/','/contact','/book-demo']],[Number(process.env.ROOFING_TEST_PORT || 8766),'roofing',['/','/login']],[Number(process.env.SALES_TEST_PORT || 8767),'sales',['/','/login']]]) {
 const context=await browser.newContext(); const page=await context.newPage();
 for(const route of routes) {
 try{
 await page.goto(`http://127.0.0.1:${port}${route}`,{waitUntil:'networkidle'});
 if(await page.locator('.zodo-consent-banner').isVisible()) await page.locator('[data-choice="reject"]').first().click();
 const r=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();
 results.push({name,route,violations:r.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.map(n=>({target:n.target,html:n.html,summary:n.failureSummary}))}))});
 console.log(name,route,`${r.violations.length} accessibility violations`);
 }catch(e){results.push({name,route,error:e.message,violations:[]});}
 }
 await context.close();
}
await writeFile('output/privacy-audit/public-axe.json',JSON.stringify(results,null,2));
await browser.close();
assert.ok(results.every(r=>!r.error && r.violations.length===0),JSON.stringify(results.filter(r=>r.error || r.violations.length),null,2));
