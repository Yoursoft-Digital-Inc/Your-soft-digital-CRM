import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { blogPosts } from "../../corporate-site/blog-content.mjs";

test("Roofing blog links to every published ZODO guide", async () => {
  const html = await readFile(new URL("../public/landing/blog.html", import.meta.url), "utf8");
  for (const post of blogPosts) {
    assert.ok(html.includes(`href="https://www.zodo.ca/blog/${post.slug}/"`), post.slug);
    assert.ok(html.includes(post.title), post.title);
  }
});
