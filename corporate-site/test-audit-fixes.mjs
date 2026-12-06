import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const siteDir = path.dirname(fileURLToPath(import.meta.url));
const page = (route) => readFile(path.join(siteDir, "dist", route), "utf8");

test("annual marketing discounts match the configured prices", async () => {
  const home = await page("index.html");
  const pricing = await page("pricing/index.html");
  for (const html of [home, pricing]) {
    assert.doesNotMatch(html, /20% OFF|Save up to 20%|20% discount/i);
    assert.match(html, /10% OFF/i);
    assert.match(html, /\$2,988/);
    assert.doesNotMatch(html, /\$2,388/);
  }
  assert.match(pricing, /data-monthly="149" data-yearly="1609"/);
  assert.match(pricing, /data-monthly="249" data-yearly="2689"/);
  assert.match(pricing, /data-monthly="399" data-yearly="4309"/);
});

test("public pricing tiers and entitlements match the checkout catalog", async () => {
  const home = await page("index.html");
  const pricing = await page("pricing/index.html");
  const roofingPricing = await readFile(path.join(siteDir, "..", "frontend", "public", "landing", "pricing.html"), "utf8");
  for (const html of [pricing, roofingPricing]) {
    const titles = [...html.matchAll(/<h3 class="pricing-plan-title">([^<]+)<\/h3>/g)].map((match) => match[1]);
    assert.deepEqual(titles, ["Starter", "Professional", "Enterprise"]);
    assert.match(html, /Up to 10 users/);
    assert.match(html, /Up to 50 users/);
    assert.match(html, /Unlimited users/);
    assert.doesNotMatch(html, /Up to 2 users|Up to 5 users|QuickBooks integration|SSO \(Single Sign-On\)|pricing-amount-custom/);
    assert.doesNotMatch(html, /20% OFF|\$2,388/);
    assert.equal((html.match(/<span class="pricing-period">\/month<\/span>/g) || []).length, 3);
    assert.match(html, /id="th-price-starter">\$149<span class="pricing-th-period">\/month/);
  }
  assert.doesNotMatch(home, /All product features|Unlimited file storage|<h3 class="pc-name">Basic plan|<h3 class="pc-name">Pro plan|<h3 class="pc-name">Advanced plan/);
  for (const name of ["Starter", "Professional", "Enterprise"]) assert.match(home, new RegExp(`<h3 class="pc-name">${name}</h3>`));
});

test("sitemap and canonical URLs resolve directly to generated pages", async () => {
  const sitemap = await page("sitemap.xml");
  for (const route of ["product", "solutions", "pricing", "contact", "blog/roofing-crm"]) {
    const html = await page(`${route}/index.html`);
    assert.match(html, new RegExp(`<link rel="canonical" href="https://www\\.zodo\\.ca/${route}/">`));
    assert.match(sitemap, new RegExp(`<loc>https://www\\.zodo\\.ca/${route}/</loc>`));
  }
});

test("contact text fields have associated visible labels", async () => {
  const html = await page("contact/index.html");
  for (const [id, tag] of [
    ["contact-first-name", "input"], ["contact-last-name", "input"],
    ["contact-email", "input"], ["contact-phone", "input"],
    ["contact-company", "input"], ["contact-topic", "select"],
    ["contact-message", "textarea"],
  ]) {
    assert.match(html, new RegExp(`<label[^>]*for="${id}"`), `${id} needs a label`);
    assert.match(html, new RegExp(`<${tag}[^>]*id="${id}"`), `${id} needs a matching field`);
  }
});

test("What's New has one primary heading", async () => {
  const html = await page("whats-new/index.html");
  assert.equal((html.match(/<h1\b/gi) || []).length, 1);
  assert.match(html, /Update archive: the entries below were published in 2024/);
  assert.equal((html.match(/class="wn-update-card-wrapper"/g) || []).length, 7);
  assert.doesNotMatch(html, /wn-count|Search updates\.\.\.|class="wn-sort-dropdown"|Load More Updates/);
});

test("blog lists every published guide and no placeholder content", async () => {
  const index = await page("blog/index.html");
  const article = await page("blog/roofing-crm/index.html");
  const guides = (await readdir(path.join(siteDir, "dist", "blog"), { withFileTypes: true }))
    .filter(entry => entry.isDirectory()).map(entry => entry.name);
  assert.ok(guides.length > 0, "expected published guides");
  for (const slug of guides) {
    assert.ok(index.includes(`href="/blog/${slug}"`), `blog index must link to /blog/${slug}`);
  }
  assert.ok(article.includes("Jul 14, 2025"), "article shows its published date");
  assert.match(article, /<a href="\/blog\/" class="blog-author-link">View all posts/);
  for (const html of [index, article]) {
    assert.ok(!html.includes('class="blog-cat-count"'), "unpublished category counts must be removed");
    assert.ok(!html.includes('class="blog-popular-post"'), "unpublished article links must be removed");
    assert.ok(!html.includes('class="blog-related-post"'), "unpublished related articles must be removed");
  }
  assert.ok(!index.includes('class="blog-card"'), "unpublished teaser cards must be removed");
  assert.ok(!index.includes('class="blog-pagination"'), "pagination must reflect real content");
  if (index.includes('class="blog-search-input"')) {
    assert.match(index, /<script[^>]*src="\/assets\/zodo-blog\/[^"]+\/blog\.js"/, "blog search needs its script");
  }
});

test("homepage illustrations are compact and below-fold images are deferred", async () => {
  const home = await page("index.html");
  const assetDir = path.join(siteDir, "dist", "assets", "svg graphics");
  const sizes = await Promise.all(["notes.svg", "bottomleft.svg"].map(async name => (await stat(path.join(assetDir, name))).size));
  assert.ok(sizes[0] + sizes[1] < 1_000_000, `hero SVGs total ${sizes[0] + sizes[1]} bytes`);
  assert.match(home, /class="hero-notes-svg"(?![^>]*loading="lazy")/);
  const belowFold = home.split("SECTION 2: SOLUTIONS")[1];
  assert.ok(belowFold, "expected solutions section after the hero");
  const images = belowFold.match(/<img\b[^>]*>/gi) || [];
  assert.ok(images.length > 10);
  for (const tag of images) {
    assert.match(tag, /loading="lazy"/, `below-fold image is eager: ${tag.slice(0, 100)}`);
    assert.match(tag, /decoding="async"/);
  }
});

test("primary and footer links have useful destinations in initial HTML", async () => {
  const home = await page("index.html");
  for (const [label, href] of [
    ["View all industries", "/#solutions"], ["Explore Sales CRM", "https://sales.zodo.ca"],
    ["Explore Roofing CRM", "https://roofing.zodo.ca"], ["Privacy Policy", "/privacy-policy"],
    ["Terms of Service", "/terms-of-service"],
  ]) {
    assert.match(home, new RegExp(`<a[^>]*href="${href.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*>[\\s\\S]*?${label}`));
  }
  assert.match(home, /<a[^>]*aria-disabled="true"[^>]*>Explore Real Estate CRM[\s\S]*?<\/a>/);
  assert.equal((home.match(/<a\b[^>]*href="#"/g) || []).length, 0, "homepage must not expose dead placeholder links");
  assert.match(home, /<section id="solutions" class="section-solutions">/);
  assert.match(home, /<section id="integrations" class="section-integrations">/);
});

test("corporate pages expose organization structured data", async () => {
  for (const route of ["index.html", "product/index.html", "pricing/index.html"]) {
    const html = await page(route);
    assert.match(html, /<script type="application\/ld\+json">/);
    assert.match(html, /"@type":"Organization"/);
    assert.match(html, /"url":"https:\/\/www\.zodo\.ca\/"/);
  }
});

test("homepage does not present unverified third-party integrations as available", async () => {
  const home = await page("index.html");
  assert.doesNotMatch(home, /100\+ integrations|connectintegrationsicons\//i);
  assert.match(home, /ask us to confirm availability for your plan/i);
  assert.match(home, /Ask about an integration/);
});
