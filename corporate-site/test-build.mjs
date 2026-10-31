import assert from "node:assert/strict";
import { access, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { productDetails } from "./product-pages.mjs";

const siteDir = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(siteDir, "dist");
const expectedRoutes = [
  "careers/index.html",
  ...productDetails.map(({slug}) => `product/${slug}/index.html`),
  "index.html",
  "product/index.html",
  "solutions/index.html",
  "solution/index.html",
  "solution.html",
  "solutions.html",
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
const primaryPageRoutes = [
  "careers/index.html",
  ...productDetails.map(({slug}) => `product/${slug}/index.html`),
  "index.html",
  "product/index.html",
  "solutions/index.html",
  "whats-new/index.html",
  "contact/index.html",
  "about/index.html",
  "blog/index.html",
  "blog/roofing-crm/index.html",
  "pricing/index.html",
  "book-demo/index.html",
  "privacy-policy/index.html",
  "terms-of-service/index.html",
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

for (const route of primaryPageRoutes) {
  const html = await readFile(path.join(dist, route), "utf8");
  const navbar = html.match(/<nav\b[^>]*class=["'][^"']*\bnavbar\b[^"']*["'][^>]*>[\s\S]*?<\/nav>/i)?.[0];
  assert.ok(navbar, `${route} is missing the primary navbar`);
  assert.equal((html.match(/id="industriesMegaMenu"/g) || []).length, 1, `${route} must share the homepage mega menu`);
  assert.match(html, /\/assets\/js\/script\.js\?v=[a-f0-9]{12}/, `${route} must invalidate stale policy interactions`);
  assert.match(navbar, /href=["']\/product["'][^>]*>Product<\/a>/i, `${route} is missing Product`);
  assert.match(navbar, /href=["']\/whats-new["'][^>]*>What's New<\/a>/i, `${route} is missing What's New`);
  assert.match(navbar, /href=["']\/contact["'][^>]*>Contact Us<\/a>/i, `${route} is missing Contact Us`);
  assert.match(navbar, />\s*Industries\s*<svg/i, `${route} is missing Industries`);
  assert.match(navbar, /class=["'][^"']*\bbtn-getdemo\b[^"']*["']/i, `${route} is missing Get demo`);
  assert.doesNotMatch(navbar, /\bnav-signin\b|>\s*(?:About Us|Blog(?: details?)?|Sign in|Pricing)\s*</i, `${route} contains an excluded navbar item`);
  const footer = html.match(/<section\b[^>]*class="section-footer"[\s\S]*?<\/section>/i)?.[0];
  assert.match(footer || "", /href="\/solutions"[^>]*>\s*→ Solutions<\/a>/, `${route} footer must link to the Solutions page`);
  assert.match(footer || "", /<nav\b[^>]*class="[^"]*\bzodo-legal-links\b[^"]*"[\s\S]*?<\/nav>/,
    `${route} must put legal links inside the existing footer`);
  assert.equal((html.match(/class="[^"]*\bzodo-legal-links\b/g) || []).length, 1,
    `${route} must not add another legal link strip outside the footer`);
  for (const href of ['/privacy-policy', '/cookie-policy', '/accessibility']) {
    assert.match(footer || "", new RegExp(`href="${href}"`), `${route} footer must link to ${href}`);
  }
  assert.match(footer || "", /data-zodo-cookie-settings/, `${route} footer must contain Cookie settings`);
  assert.match(footer || "", /href="\/terms-of-service"/, `${route} footer must retain Terms of Service`);
}

const primaryPagesHtml = (
  await Promise.all(primaryPageRoutes.map((route) => readFile(path.join(dist, route), "utf8")))
).join("\n");
const unsupportedProof = [
  /Trusted by mid-sized businesses/i,
  /Trusted by businesses across industries/i,
  /Trusted by roofing companies/i,
  /NORTHSTAR(?:\s|<)[\s\S]{0,80}ROOFING/i,
  /PEAK(?:\s|<)[\s\S]{0,80}CONSTRUCTION/i,
  /SUMMIT(?:\s|<)[\s\S]{0,80}CONTRACTING/i,
  /BRIGHTLINE(?:\s|<)[\s\S]{0,80}SOLUTIONS/i,
  /CLEARVIEW(?:\s|<)[\s\S]{0,80}EXTERIORS/i,
  /NORTHERN PEAK/i,
  /Happy Clients/i,
  /Join thousands of mid-sized businesses/i,
  /Projects Delivered/i,
  /Countries Served/i,
  /Client Rating/i,
  /Save 8\+ hours per job/i,
  /99\.9% uptime guarantee/i,
  /Real Results from Roofing Companies/i,
];

for (const claim of unsupportedProof) {
  assert.doesNotMatch(primaryPagesHtml, claim, `Generated pages contain unsupported proof: ${claim}`);
}

assert.match(primaryPagesHtml, /One connected workspace from first lead to final payment/i);
assert.match(primaryPagesHtml, /One connected platform for the work that keeps business moving/i);
assert.match(primaryPagesHtml, /A workflow-first product tour/i);
assert.match(primaryPagesHtml, /Reduce repetitive admin/i);

const homepage = await readFile(path.join(dist, "index.html"), "utf8");
assert.match(homepage, /Think, Plan, and Track/i);
assert.match(homepage, /class="pill-btn">Solutions<\/span>/);
assert.doesNotMatch(homepage, /function setActiveIndustry/);
assert.match(homepage, /Ask about an integration/);
assert.doesNotMatch(homepage, /class="hero-integration-roadmap-badge">Planned</i);
assert.match(homepage, /\/assets\/site-runtime\.js/);
assert.match(homepage, /\/assets\/site-runtime\.js\?v=[a-f0-9]{12}/);
assert.doesNotMatch(homepage, /The Smart AI Platform for Roofing Contractors/i);
assert.match(homepage, /class="hiw-automation-panel"/);
assert.match(homepage, /<b>9<\/b> connected stages/);
assert.doesNotMatch(homepage, /a roofing sales opportunity|Choose physical inspection/);
assert.match(homepage, /\/assets\/automation-reference\.css/);
assert.match(homepage, /\/assets\/workflow-redesign\.css/);
assert.match(homepage, /section-how-it-works hiw-layout-connected/);
assert.equal(
  await readFile(path.join(siteDir, "reference/workflow-redesign.css"), "utf8"),
  await readFile(path.join(siteDir, "../frontend/public/landing/workflow-redesign.css"), "utf8"),
  "Roofing and corporate must keep the same refreshed workflow design",
);

const about = await readFile(path.join(dist, "about/index.html"), "utf8");
assert.match(about, /<a href="\/book-demo" class="pp-cta-btn">Get Demo/);
assert.match(about, /class="pp-cta about-demo-cta"/);

const solutions = await readFile(path.join(dist, "solutions/index.html"), "utf8");
assert.match(solutions, /Smart CRM solutions/);
assert.match(solutions, /id="industry-solutions"/);
assert.match(solutions, /\/assets\/zododashboard\.svg/);
assert.match(solutions, /\/assets\/solutions-reference\.css/);
assert.match(solutions, /href="https:\/\/roofing\.zodo\.ca" class="sol-card-link"/);
assert.match(solutions, /href="https:\/\/sales\.zodo\.ca" class="sol-card-link"/);
assert.doesNotMatch(solutions, /http-equiv="refresh"|href="#" class="sol-card-link"/);
assert.match(solutions, /<link rel="canonical" href="https:\/\/www\.zodo\.ca\/solutions\/">/);
assert.match(await readFile(path.join(dist, "sitemap.xml"), "utf8"), /<loc>https:\/\/www\.zodo\.ca\/solutions\/<\/loc>/);

const contact = await readFile(path.join(dist, "contact/index.html"), "utf8");
assert.match(contact, /class="cp-form"/);
assert.match(contact, /<link rel="icon" type="image\/png" href="\/favicon\.png">/);
assert.match(contact, /\/assets\/responsive-overrides\.css\?v=[a-f0-9]{12}/);

const bookDemo = await readFile(path.join(dist, "book-demo/index.html"), "utf8");
assert.match(bookDemo, /Tell us about your team/i);
assert.match(bookDemo, /name="contactConsent" required/i);
assert.match(bookDemo, /name="marketingConsent"/i);
if (process.env.ZODO_WHATSAPP_ENABLED === "true") {
  assert.match(bookDemo, /name="whatsappConsent"/i);
} else {
  assert.doesNotMatch(bookDemo, /name="whatsappConsent"/i);
}
assert.match(bookDemo, /data-value="roofing"/i);
assert.match(bookDemo, /data-value="sales"/i);
assert.match(bookDemo, /data-value="recruiter"/i);
assert.match(bookDemo, /id="demoScheduleStep"/i);
assert.match(bookDemo, /id="demoConfirmedStep"/i);

const runtime = await readFile(path.join(dist, "assets/site-runtime.js"), "utf8");
assert.match(runtime, /API_ORIGIN = "https:\/\/api\.zodo\.ca"/);
assert.match(runtime, /\/api\/v1\/public\/contact/);
assert.match(runtime, /\/api\/v1\/public\/demo-requests/);
assert.match(runtime, /CRM_ORIGIN = "https:\/\/roofing\.zodo\.ca"/);
assert.match(runtime, /CRM_ORIGIN}\/forgot-password/);
assert.match(runtime, /data-mobile-industry-search-input/);
assert.match(runtime, /data-mobile-industry-card/);
assert.match(runtime, /window\.matchMedia\("\(min-width: 769px\)"\)/);

const productPage = await readFile(path.join(dist, "product/index.html"), "utf8");
for (const {slug, title} of productDetails) {
  assert.ok(productPage.includes(`href="/product/${slug}"`));
  const detail = await readFile(path.join(dist, `product/${slug}/index.html`), "utf8");
  assert.ok(detail.includes(title.replaceAll('&', '&amp;')) || detail.includes(title));
  assert.ok(detail.includes(`href="https://www.zodo.ca/product/${slug}/"`));
  assert.ok(detail.includes('class="detail-capabilities"'));
}
assert.match(contact, /data-contact-dialog/);
assert.match(contact, /\/assets\/contact-dialog.js\?v=/);
assert.doesNotMatch(contact, /100 University Ave|647.123.4567/);
assert.match(productPage, /href="\/book-demo" class="pp-btn-primary"/);
assert.match(productPage, /href="#pp-features" class="pp-btn-secondary"/);
assert.doesNotMatch(productPage, /href="#" class="pp-(?:btn-primary|btn-secondary|cta-btn)"/);
const pricingPage = await readFile(path.join(dist, "pricing/index.html"), "utf8");
assert.match(pricingPage, /id="compare-plan" aria-label="Compare plan"/);
assert.match(pricingPage, /option value="starter" selected/);
assert.match(pricingPage, /data-selected-plan="starter"/);
assert.match(pricingPage, /aria-label="Included"/);
assert.doesNotMatch(pricingPage, /href="#" class="pricing-(?:btn|footer-link)/);
assert.equal((pricingPage.match(/href="https:\/\/roofing\.zodo\.ca\/signup"/g) || []).length, 6);
assert.equal((pricingPage.match(/href="\/book-demo\?interest=roofing"/g) || []).length, 0);
const heroPage = await readFile(path.join(dist, 'index.html'), 'utf8');
assert.match(heroPage, /class="hero-brand-pair"/);
assert.doesNotMatch(heroPage, /proudly-canadian-90px\.svg" alt="Proudly a Canadian company"/);
assert.equal((heroPage.match(/class="hero-center-logo-card"/g) || []).length, 1);
assert.match(heroPage, /100plusintegrations\.svg" alt="100 plus integrations" class="hero-integrations-svg"/);
assert.match(heroPage, /class="canadian-topbar"[\s\S]*?canada-leaf-red\.svg[\s\S]*?Proudly Canadian/);
assert.match(await readFile(path.join(dist, 'about/index.html'), 'utf8'), /roofing-dashboard-20260926\.jpg/);

console.log(`Verified ${htmlFiles.length} generated HTML files and ${expectedRoutes.length} required outputs.`);
