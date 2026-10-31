import { blogPosts, legacyPost, readMinutes } from "./blog-content.mjs";

export const escapeHtml = value => String(value).replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
const url = post => `/blog/${post.slug}`;
const imageUrl = post => `/assets/${post.image}`;
const dateLabel = post => post.date ? `<time datetime="${post.date}">October 27, 2026</time> &middot; ` : "";
const card = post => `<article class="zb-card" data-blog-category="${escapeHtml(post.category)}">
  <a href="${url(post)}" class="zb-card-link">
    <img src="${imageUrl(post)}" alt="${escapeHtml(post.imageAlt)}" width="640" height="360" loading="lazy">
    <div class="zb-card-copy"><p class="zb-category">${escapeHtml(post.category)}</p>
      <h2>${escapeHtml(post.title)}</h2><p>${escapeHtml(post.description)}</p>
      <p class="zb-meta">${dateLabel(post)}${readMinutes(post)} min read</p>
    </div>
  </a>
</article>`;

export function renderBlogIndex() {
  const posts = [...blogPosts, legacyPost];
  const categories = ["All", ...new Set(posts.map(post => post.category))];
  return `<section class="zb-index" data-blog-list aria-label="Blog articles">
    <label class="zb-search">Search articles<input class="blog-search-input" type="search" aria-label="Search articles" placeholder="Search guides by topic"></label>
    <div class="zb-filters" role="group" aria-label="Filter articles by category">
      ${categories.map(category => `<button type="button" data-blog-filter="${escapeHtml(category)}" aria-pressed="${category === "All"}">${escapeHtml(category)}</button>`).join("")}
    </div>
    <p class="zb-result-count" role="status" aria-live="polite">${posts.length} articles</p>
    <div class="zb-grid">${posts.map(card).join("\n")}</div>
    <div class="zb-empty" hidden><h2>No matching articles</h2><p>Try another search or category.</p><button type="button" data-blog-clear>Clear filters</button></div>
  </section>`;
}

export function renderBlogArticle(post) {
  const related = [...blogPosts.filter(other => other.slug !== post.slug && other.category === post.category), ...blogPosts.filter(other => other.slug !== post.slug && other.category !== post.category)].slice(0, 3);
  return `<main class="zb-article" id="zodo-main">
    <header class="zb-article-heading">
      <nav aria-label="Breadcrumb"><a href="/">Home</a><span aria-hidden="true"> / </span><a href="/blog">Blog</a><span aria-hidden="true"> / </span><span>${escapeHtml(post.category)}</span></nav>
      <p class="zb-category">${escapeHtml(post.category)}</p>
      <h1>${escapeHtml(post.title)}</h1><p class="zb-deck">${escapeHtml(post.description)}</p>
      <p class="zb-meta">${escapeHtml(post.author)} &middot; ${dateLabel(post)}${readMinutes(post)} min read</p>
      <img class="zb-cover" src="${imageUrl(post)}" alt="${escapeHtml(post.imageAlt)}" width="960" height="400" fetchpriority="high">
    </header>
    <div class="zb-reading-layout">
      <aside class="zb-toc"><nav aria-label="On this page"><h2>On this page</h2>${post.sections.map((section, index) => `<a href="${url(post)}/#section-${index + 1}">${escapeHtml(section.heading)}</a>`).join("")}</nav></aside>
      <article aria-label="Article content"><div class="zb-prose"><p class="zb-intro">${escapeHtml(post.intro)}</p>
        ${post.sections.map((section, index) => `<section id="section-${index + 1}"><h2>${escapeHtml(section.heading)}</h2>${section.paragraphs.map(paragraph => `<p>${escapeHtml(paragraph)}</p>`).join("")}${section.items ? `<h3>Put it into practice</h3><ul>${section.items.map(item => `<li>${escapeHtml(item)}</li>`).join("")}</ul>` : ""}</section>`).join("\n")}
      </div>
      <footer class="zb-article-cta"><h2>Explore your workflow with ZODO</h2><p>Bring a real example from your business. Discuss how ZODO fits your process and confirm the features available for your team.</p><a href="/book-demo">Book a demo</a><a href="/product">Explore ZODO</a></footer></article>
    </div>
    <section class="zb-related" aria-labelledby="zb-related-heading"><h2 id="zb-related-heading">Keep reading</h2><div class="zb-grid">${related.map(card).join("")}</div><a class="zb-back" href="/blog">Back to all articles</a></section>
  </main>`;
}

export function articleSchema(post) {
  return JSON.stringify({
    "@context": "https://schema.org", "@type": "BlogPosting", headline: post.title,
    description: post.description, image: `https://www.zodo.ca/assets/${post.socialImage || post.image}`,
    datePublished: post.date, dateModified: post.date, inLanguage: "en-CA",
    author: { "@type": "Organization", name: post.author, url: "https://www.zodo.ca/about" },
    publisher: { "@type": "Organization", name: "ZODO", url: "https://www.zodo.ca/" },
    mainEntityOfPage: `https://www.zodo.ca${url(post)}`, articleSection: post.category,
  }).replace(/</g, "\\u003c");
}
