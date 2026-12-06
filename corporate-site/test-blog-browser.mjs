import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "../frontend/node_modules/playwright/index.mjs";
import { blogPosts } from "./blog-content.mjs";

const baseUrl = process.env.CORPORATE_SITE_URL || "http://127.0.0.1:8765";
const output = new URL("../output/zodo-blog-2026-10-27/", import.meta.url).pathname;
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
const errors = [];
try {
  const context = await browser.newContext();
  await context.addInitScript(() => localStorage.setItem("zodo-consent-v1", JSON.stringify({ version: 1, analytics: false, marketing: false, savedAt: Date.now() })));
  const page = await context.newPage();
  page.on("pageerror", error => errors.push(error.message));
  page.on("response", response => {
    if (new URL(response.url()).origin === baseUrl && response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of ["/blog/", ...blogPosts.map(post => `/blog/${post.slug}/`), "/blog/roofing-crm/"]) {
      const response = await page.goto(`${baseUrl}${route}`, { waitUntil: "networkidle" });
      assert.equal(response.status(), 200, route);
      assert.equal(await page.locator("h1").count(), 1, `${route} needs one heading`);
      const layout = await page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth }));
      assert.ok(layout.scroll <= layout.width, `${route} overflows at ${width}px`);
      for (const image of await page.locator(".zb-cover, .zb-card img").all()) {
        await image.scrollIntoViewIfNeeded();
        await image.evaluate(async element => { await element.decode(); });
        assert.ok(await image.evaluate(element => element.naturalWidth > 0), `Broken image in ${route}`);
      }
      const clipping = await page.locator(".zb-article h1, .zb-prose, .zb-card-copy, .zb-toc").evaluateAll(elements => elements.filter(element => element.scrollWidth > element.clientWidth + 1).map(element => element.className || element.tagName));
      assert.deepEqual(clipping, [], `${route} clips content at ${width}px`);
      if (route === "/blog/" || route === `/blog/${blogPosts[0].slug}/`) {
        await page.evaluate(() => scrollTo(0, 0));
        await page.screenshot({ path: `${output}${route === "/blog/" ? "index" : "article"}-${width}.png`, fullPage: true });
      }
    }
  }
  await page.goto(`${baseUrl}/blog/`);
  const visibleCards = page.locator(".zb-card:visible");
  assert.equal(await visibleCards.count(), 11);
  for (const [category, count] of [["CRM", 3], ["Sales", 2], ["Automation", 1], ["Best Practices", 3], ["Roofing CRM", 2]]) {
    await page.getByRole("button", { name: category, exact: true }).click();
    assert.equal(await visibleCards.count(), count, category);
    assert.equal(await page.getByRole("button", { name: category, exact: true }).getAttribute("aria-pressed"), "true");
  }
  await page.getByRole("button", { name: "All", exact: true }).click();
  await page.getByRole("searchbox", { name: "Search articles" }).fill("SPREADSHEETS");
  assert.equal(await visibleCards.count(), 1);
  await page.getByRole("button", { name: "Sales", exact: true }).click();
  assert.equal(await visibleCards.count(), 0);
  assert.ok(await page.getByRole("heading", { name: "No matching articles" }).isVisible());
  await page.getByRole("button", { name: "Clear filters" }).click();
  assert.equal(await visibleCards.count(), 11);
  await page.locator(`.zb-card a[href="/blog/${blogPosts[0].slug}"]`).click();
  await page.waitForURL(`**/blog/${blogPosts[0].slug}/`);
  assert.equal(await page.locator("h1").innerText(), blogPosts[0].title);
  await page.locator('.zb-toc a[href$="#section-2"]').click();
  await page.waitForURL("**/#section-2");
  assert.equal(await page.locator("#section-2").count(), 1);
  const noScript = await browser.newContext({ javaScriptEnabled: false });
  const plain = await noScript.newPage();
  await plain.goto(`${baseUrl}/blog/`);
  assert.equal(await plain.locator(".zb-card").count(), 11);
  await plain.goto(`${baseUrl}/blog/${blogPosts[0].slug}/`);
  assert.ok((await plain.locator(".zb-prose").innerText()).split(/\s+/).length >= 400);
  assert.deepEqual(errors, [], "Browser errors or missing local assets");
  console.log("PASS: 12 blog pages at 320/390/768/1440px; images, filters, navigation, no-JS content, and screenshots");
} finally {
  await browser.close();
}
