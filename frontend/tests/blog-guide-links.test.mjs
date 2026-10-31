import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { blogPosts } from "../../corporate-site/blog-content.mjs";

test("Roofing blog links to every published ZODO guide", async () => {
  const html = await readFile(new URL("../public/landing/blog.html", import.meta.url), "utf8");
  for (const post of blogPosts) {
    assert.ok(html.includes(`href="/blog/${post.slug}" class="blog-card"`), post.slug);
    assert.ok(html.includes(post.title), post.title);
  }
  assert.ok(!html.includes('href="#" class="blog-card"'), "Blog cards must open real articles");
  assert.ok(!html.includes('class="blog-pagination"'), "Do not show pagination for one complete page of guides");
});
