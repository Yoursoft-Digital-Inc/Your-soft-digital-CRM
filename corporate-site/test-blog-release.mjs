import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { blogPosts } from "./blog-content.mjs";

const [input = "output/blog-live-input", output = "output/blog-release-preview"] = process.argv.slice(2);
const manifest = JSON.parse(await readFile(path.join(output, "release-manifest.json"), "utf8"));
assert.equal(manifest.slugs.length, 10);
for (const [name, expected] of Object.entries(manifest.files)) {
  assert.equal(createHash("sha256").update(await readFile(path.join(output, name))).digest("hex"), expected, name);
}
for (const route of ["privacy-policy", "terms-of-service", "cookie-policy", "accessibility"]) {
  const original = await readFile(path.join(input, route, "index.html"), "utf8");
  const updated = await readFile(path.join(output, route, "index.html"), "utf8");
  assert.equal(updated.replace(/<link rel="stylesheet" href="\/assets\/zodo-blog\/[^"<>]+\/policy-layout\.css">/, ""), original, `${route}: existing policy text and shell must remain untouched`);
}
for (const post of blogPosts) {
  const html = await readFile(path.join(output, "blog", post.slug, "index.html"), "utf8");
  assert.equal((html.match(/<h1\b/g) || []).length, 1);
  assert.ok(html.includes(`rel="canonical" href="https://www.zodo.ca/blog/${post.slug}"`));
  assert.ok(html.includes(post.title));
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(schema.mainEntityOfPage, `https://www.zodo.ca/blog/${post.slug}`);
  assert.match(schema.image, /\/assets\/zodo-blog\/.+\.(png|jpg)$/);
  assert.equal((html.match(/property="og:type" content="article"/g) || []).length, 1);
  for (const [, asset] of html.matchAll(/(?:src|href)="(\/assets\/zodo-blog\/[^"?]+)"/g)) {
    assert.ok(manifest.files[asset.slice(1)], `Missing content-addressed asset: ${asset}`);
  }
}
console.log("PASS: scoped release metadata, content-addressed assets, and byte-preserved policy pages");
