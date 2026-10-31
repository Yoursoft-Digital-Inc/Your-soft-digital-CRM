import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const root = new URL("./dist/", import.meta.url);
const slugs = [
  "crm-for-small-business", "sales-pipeline-stages", "lead-follow-up-process",
  "crm-automation-workflows", "customer-communication-playbook", "roofing-estimate-workflow",
  "spreadsheet-to-crm-migration", "crm-data-quality", "sales-to-project-handoff",
  "crm-reports-for-business-owners",
];
const index = await readFile(new URL("blog/index.html", root), "utf8");
const sitemap = await readFile(new URL("sitemap.xml", root), "utf8");
assert.ok(index.includes('aria-label="Search articles"'), "Blog index needs article search");

// Missing generated pages or index links must fail even if the template still builds.
for (const slug of slugs) {
  const route = `/blog/${slug}`;
  assert.ok(index.includes(`href="${route}"`), `Blog index must link to ${route}`);
  const html = await readFile(new URL(`blog/${slug}/index.html`, root), "utf8");
  assert.equal((html.match(/<h1\b/g) || []).length, 1, `${slug}: one article title`);
  assert.ok(html.includes(`rel="canonical" href="https://www.zodo.ca${route}"`));
  assert.ok(html.includes('property="og:type" content="article"'));
  for (const tag of ["og:image", "twitter:image"]) {
    const image = html.match(new RegExp(`<meta (?:property|name)="${tag}" content="([^"]+)"`))?.[1];
    assert.ok(image && /\.(png|jpe?g)$/i.test(image), `${slug}: ${tag} needs a raster preview image`);
    await readFile(new URL(new URL(image).pathname.slice(1), root));
  }
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(schema["@type"], "BlogPosting");
  assert.equal(schema.mainEntityOfPage, `https://www.zodo.ca${route}`);
  assert.ok(schema.headline.length > 15);
  assert.ok(sitemap.includes(`<loc>https://www.zodo.ca${route}</loc>`));
  const body = html.match(/<div class="zb-prose">([\s\S]*?)<\/div>/)[1];
  assert.ok(body.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length >= 400, `${slug}: substantial article body`);
  for (const [, href] of html.matchAll(/href="(\/blog\/[^"#?]+)"/g)) {
    await readFile(new URL(`${href.slice(1)}/index.html`, root), "utf8");
  }
}
await readFile(new URL("blog/roofing-crm/index.html", root), "utf8");
console.log("PASS: ten complete articles, legacy route, index links, metadata, related links, and sitemap");
