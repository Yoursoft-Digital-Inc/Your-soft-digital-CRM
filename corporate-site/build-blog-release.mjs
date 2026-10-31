import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { blogPosts, legacyPost } from "./blog-content.mjs";
import { renderBlogIndex, renderBlogArticle, articleSchema, escapeHtml } from "./blog-render.mjs";

// Use the deployed shell, not this checkout's older homepage/runtime/styles.
const [sourceRoot, outputRoot] = process.argv.slice(2);
assert.ok(sourceRoot && outputRoot, "Usage: node build-blog-release.mjs LIVE_ROOT OUTPUT_ROOT");
const here = path.dirname(fileURLToPath(import.meta.url));
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const baseline = {};
const files = {};
async function live(relative) {
  const bytes = await readFile(path.join(sourceRoot, relative));
  baseline[relative] = digest(bytes);
  return bytes;
}
const index = (await live("blog/index.html")).toString();
const shell = (await live("blog/roofing-crm/index.html")).toString();
const css = await readFile(path.join(here, "blog-content.css"));
const runtime = await readFile(path.join(here, "blog-runtime.js"));
const policyCss = await readFile(path.join(here, "policy-layout.css"));
const prefix = `assets/zodo-blog/${digest(Buffer.concat([css, runtime, policyCss])).slice(0, 16)}`;
files[`${prefix}/blog.css`] = css;
files[`${prefix}/blog.js`] = runtime;
files[`${prefix}/policy-layout.css`] = policyCss;
const imagePaths = new Map();
for (const image of new Set([...blogPosts, legacyPost].flatMap(post => [post.image, post.socialImage].filter(Boolean)))) {
  const bytes = await live(`assets/${image}`);
  const target = `${prefix}/${digest(bytes).slice(0, 12)}-${image}`;
  files[target] = bytes;
  imagePaths.set(`/assets/${image}`, `/${target}`);
}
function assets(html) {
  for (const [original, target] of imagePaths) html = html.replaceAll(original, target);
  return html.replace(/<\/head>/i, `<link rel="stylesheet" href="/${prefix}/blog.css"></head>`);
}
assert.match(index, /<section class="(?:blog-main-layout|zb-index)"/);
files["blog/index.html"] = Buffer.from(assets(index
  .replace(/<section class="(?:blog-main-layout|zb-index)"[\s\S]*?<\/main>/i, `${renderBlogIndex()}</main>`)
  .replace('class="blog-search-input"', 'class="blog-search-input" aria-label="Search articles"')
  .replace(/<\/body>/i, `<script defer src="/${prefix}/blog.js"></script></body>`)));
for (const post of blogPosts) {
  const canonical = `https://www.zodo.ca/blog/${post.slug}`;
  const title = `${post.title} - ZODO`;
  const image = `https://www.zodo.ca/assets/${post.socialImage || post.image}`;
  const meta = [
    `<meta name="description" content="${escapeHtml(post.description)}">`,
    `<link rel="canonical" href="${canonical}">`,
    ...Object.entries({ "og:type": "article", "og:site_name": "ZODO", "og:title": title, "og:description": post.description, "og:url": canonical, "og:image": image })
      .map(([key, value]) => `<meta property="${key}" content="${escapeHtml(value)}">`),
    ...Object.entries({ "twitter:card": "summary_large_image", "twitter:title": title, "twitter:description": post.description, "twitter:image": image })
      .map(([key, value]) => `<meta name="${key}" content="${escapeHtml(value)}">`),
    `<script type="application/ld+json">${articleSchema(post)}</script>`,
  ].join("\n");
  assert.match(shell, /<main\b/);
  const html = shell.replace(/<main\b[^>]*>[\s\S]*?<\/main>/i, renderBlogArticle(post))
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`)
    .replace(/\s*<meta\s+(?:property|name)=["'](?:description|og:[^"']*|twitter:[^"']*)["'][^>]*>/gi, "")
    .replace(/\s*<link\s+rel=["']canonical["'][^>]*>/gi, "")
    .replace(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<\/head>/i, `${meta}</head>`);
  files[`blog/${post.slug}/index.html`] = Buffer.from(assets(html));
}
for (const route of ["privacy-policy", "terms-of-service", "cookie-policy", "accessibility"]) {
  const relative = `${route}/index.html`;
  const html = (await live(relative)).toString();
  const mainClass = html.match(/<main\b[^>]*class="([^"]*)"/i)?.[1].split(/\s+/) || [];
  assert.ok(mainClass.includes("zodo-legal") || (route === "terms-of-service" && mainClass.includes("terms-page")), `${route}: expected deployed policy layout`);
  files[relative] = Buffer.from(html.replace(/<\/head>/i, `<link rel="stylesheet" href="/${prefix}/policy-layout.css"></head>`));
}
await live("sitemap.xml");
for (const [relative, bytes] of Object.entries(files)) {
  await mkdir(path.dirname(path.join(outputRoot, relative)), { recursive: true });
  await writeFile(path.join(outputRoot, relative), bytes);
}
await writeFile(path.join(outputRoot, "release-manifest.json"), JSON.stringify({
  version: 1, baseline, files: Object.fromEntries(Object.entries(files).map(([name, bytes]) => [name, digest(bytes)])),
  slugs: blogPosts.map(post => post.slug), date: "2026-10-27",
}, null, 2));
console.log(`Built a scoped release with ${blogPosts.length} new articles and ${Object.keys(files).length} files`);
