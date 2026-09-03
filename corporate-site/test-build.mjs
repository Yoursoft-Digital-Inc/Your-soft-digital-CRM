import assert from "node:assert/strict";
import { access, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const siteDir = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(siteDir, "dist");
const expectedRoutes = [
  "index.html",
  "product/index.html",
  "whats-new/index.html",
  "contact/index.html",
  "about/index.html",
  "blog/index.html",
  "blog/roofing-crm/index.html",
  "pricing/index.html",
  "book-demo/index.html",
  "privacy-policy/index.html",
  "terms-of-service/index.html",
  "about-us/index.html",
  "contact-us/index.html",
  "product.html",
  "pricing.html",
  "book-demo.html",
  "login/index.html",
  "signup/index.html",
  "404.html",
  "favicon.ico",
  "favicon.png",
  "robots.txt",
  "sitemap.xml",
];

for (const route of expectedRoutes) await access(path.join(dist, route));

const favicon = await readFile(path.join(dist, "favicon.ico"));
assert.equal(favicon.readUInt16LE(0), 0);
assert.equal(favicon.readUInt16LE(2), 1);
assert.equal(favicon.readUInt16LE(4), 1);

const htmlFiles = [];
const walk = async (directory) => {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const item = path.join(directory, entry.name);
    if (entry.isDirectory()) await walk(item);
    else if (entry.name.endsWith(".html")) htmlFiles.push(item);
  }
};
await walk(dist);

for (const file of htmlFiles) {
  const html = await readFile(file, "utf8");
  assert.doesNotMatch(html, /(?:href|src)=["'][^"']*pages\/[^"']+\.html/i, `${file} contains a reference-page URL`);
  assert.doesNotMatch(html, /javascript:/i, `${file} contains a javascript URL`);
  assert.doesNotMatch(html, /<div\s+class=["']hamburger["']/i, `${file} contains an inaccessible menu toggle`);
  assert.match(html, /<meta\s+name=["']viewport["']/i, `${file} is missing viewport metadata`);

  for (const match of html.matchAll(/\b(?:href|src|poster)=["'](\/assets\/[^"'?#]+)[^"']*["']/gi)) {
    const assetPath = decodeURIComponent(match[1].replace(/^\/assets\//, ""));
    await access(path.join(dist, "assets", assetPath));
  }
}

const homepage = await readFile(path.join(dist, "index.html"), "utf8");
assert.match(homepage, /Think, Plan, and Track/i);
assert.match(homepage, /\/assets\/site-runtime\.js/);
assert.doesNotMatch(homepage, /The Smart AI Platform for Roofing Contractors/i);

const contact = await readFile(path.join(dist, "contact/index.html"), "utf8");
assert.match(contact, /class="cp-form"/);
assert.match(contact, /<link rel="icon" type="image\/png" href="\/favicon\.png">/);
assert.match(contact, /\/assets\/responsive-overrides\.css/);

const runtime = await readFile(path.join(dist, "assets/site-runtime.js"), "utf8");
assert.match(runtime, /API_ORIGIN = "https:\/\/api\.zodo\.ca"/);
assert.match(runtime, /\/api\/v1\/public\/contact/);
assert.match(runtime, /CRM_ORIGIN = "https:\/\/roofing\.zodo\.ca"/);
assert.match(runtime, /CRM_ORIGIN}\/forgot-password/);

console.log(`Verified ${htmlFiles.length} generated HTML files and ${expectedRoutes.length} required outputs.`);
