import { legalContent, legalMain, legalLinks } from "./legal-content.mjs";
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { access, cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { blogPosts } from "./blog-content.mjs";
import { productDetails, renderProductDetail, renderCareers } from "./product-pages.mjs";
import { renderFeed } from './updates-feed.mjs';

const siteDir = path.dirname(fileURLToPath(import.meta.url));
const referenceDir = path.join(siteDir, "reference");
const outputDir = path.join(siteDir, "dist");
const assetsDir = path.join(outputDir, "assets");
const legalAssetVersion = createHash("sha256")
  .update(await readFile(path.join(siteDir, "../frontend/public/legal/legal.css")))
  .update(await readFile(path.join(siteDir, "../frontend/public/legal/privacy-controls.js")))
  .digest("hex").slice(0, 12);
const runtimeSource = await readFile(path.join(siteDir, "site-runtime.js"));
const updatesRuntime = await readFile(path.join(siteDir, "updates-runtime.js"));
const responsiveSource = await readFile(path.join(siteDir, "responsive-overrides.css"));
const interactionsSource = await readFile(path.join(referenceDir, "js/script.js"));
const workflowSource = await readFile(path.join(referenceDir, "workflow-redesign.css"));
const productLayoutSource = await readFile(path.join(siteDir, "../frontend/public/landing/product-layout.css"));
const contactDialogSource = await readFile(path.join(siteDir, "../frontend/public/landing/contact-dialog.js"));
const contactDialogStyle = await readFile(path.join(siteDir, "../frontend/public/landing/contact-dialog.css"));
const sharedAssetVersion = createHash("sha256")
  .update(runtimeSource)
  .update(updatesRuntime)
  .update(responsiveSource)
  .update(interactionsSource)
  .update(workflowSource)
  .update(await readFile(path.join(referenceDir, "automation-reference.css")))
  .update(productLayoutSource)
  .update(contactDialogSource).update(contactDialogStyle)
  .digest("hex")
  .slice(0, 12);
const whatsappEnabled = process.env.ZODO_WHATSAPP_ENABLED === "true";
const runFile = promisify(execFile);

const policies = legalContent("corporate");
const pages = [
  { source: "pages/privacy-policy.html", output: "cookie-policy/index.html", route: "/cookie-policy" },
  { source: "pages/privacy-policy.html", output: "accessibility/index.html", route: "/accessibility" },
  { source: "index.html", output: "index.html", route: "/" },
  { source: "pages/product.html", output: "product/index.html", route: "/product" },
  { source: "pages/solution.html", output: "solutions/index.html", route: "/solutions" },
  { source: "pages/whats-new.html", output: "whats-new/index.html", route: "/whats-new" },
  { source: "pages/contact-us.html", output: "contact/index.html", route: "/contact" },
  { source: "pages/about-us.html", output: "about/index.html", route: "/about" },
  { source: "pages/blog.html", output: "blog/index.html", route: "/blog" },
  { source: "pages/roofin-blog-details.html", output: "blog/roofing-crm/index.html", route: "/blog/roofing-crm" },
  { source: "pages/pricing.html", output: "pricing/index.html", route: "/pricing" },
  { source: "pages/book-demo.html", output: "book-demo/index.html", route: "/book-demo" },
  { source: "pages/privacy-policy.html", output: "privacy-policy/index.html", route: "/privacy-policy" },
  { source: "pages/terms-of-service.html", output: "terms-of-service/index.html", route: "/terms-of-service" },
  ...productDetails.map((detail) => ({ source: "pages/product.html", output: `product/${detail.slug}/index.html`, route: `/product/${detail.slug}`, detail })),
  { source: "pages/product.html", output: "careers/index.html", route: "/careers" },
];

const routeByHtmlName = new Map([
  ["index.html", "/"],
  ["product.html", "/product"],
  ["solution.html", "/solutions"],
  ["solutions.html", "/solutions"],
  ["whats-new.html", "/whats-new"],
  ["contact-us.html", "/contact"],
  ["about-us.html", "/about"],
  ["blog.html", "/blog"],
  ["roofin-blog-details.html", "/blog/roofing-crm"],
  ["roofing-blog-details.html", "/blog/roofing-crm"],
  ["pricing.html", "/pricing"],
  ["book-demo.html", "/book-demo"],
  ["privacy-policy.html", "/privacy-policy"],
  ["terms-of-service.html", "/terms-of-service"],
  ["sign-in.html", "https://roofing.zodo.ca/login"],
]);

const pageMeta = new Map([
  ["/cookie-policy", ["Cookie Policy - ZODO", "Browser storage and privacy choices at Yoursoft Digital Inc."]],
  ["/accessibility", ["Accessibility - ZODO", "Accessibility support and feedback at Yoursoft Digital Inc."]],
  ["/", ["ZODO - Think, plan, and track all in one place", "ZODO brings leads, projects, invoices, payments, and automation into one business operating system."]],
  ["/product", ["Product - ZODO", "Explore the ZODO business operating system for leads, projects, invoicing, automation, and collaboration."]],
  ["/solutions", ["Smart CRM Solutions for Every Industry | ZODO CRM", "Explore ZODO CRM solutions for roofing, sales, service businesses, and operations, with connected workflows and automation."]],
  ["/whats-new", ["What's New - ZODO", "See the latest ZODO product updates, improvements, and releases."]],
  ["/contact", ["Contact Us - ZODO", "Talk with the ZODO team about your business, support needs, or partnership ideas."]],
  ["/about", ["About Us - ZODO", "Learn about ZODO and the team building practical operating software for growing businesses."]],
  ["/blog", ["ZODO Blog", "Read ZODO guides about CRM, automation, sales, operations, and business growth."]],
  ["/blog/roofing-crm", ["How Roofing CRM Helps Contractors Close More Deals - ZODO", "Learn how roofing contractors use CRM workflows to manage leads, estimates, jobs, and customer communication."]],
  ["/pricing", ["Pricing - ZODO", "Compare ZODO plans for teams that want one connected business operating system."]],
  ["/book-demo", ["Book a Demo - ZODO", "Book a personalized ZODO product demonstration with our team."]],
  ["/privacy-policy", ["Privacy Policy - ZODO", "Read how ZODO collects, uses, stores, and protects information."]],
  ["/terms-of-service", ["Terms of Service - ZODO", "Review the terms that apply when using ZODO products and services."]],
  ...productDetails.map((detail) => [`/product/${detail.slug}`, [`${detail.title} - ZODO`, detail.summary]]),
  ["/careers", ["Careers at ZODO", "Learn about working on ZODO CRM products and introduce yourself to the team."]],
]);

const exists = async (filePath) => {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
};

const encodeAssetPath = (assetPath) => assetPath
  .split("/")
  .map((segment) => encodeURIComponent(segment))
  .join("/");

const splitUrl = (value) => {
  const match = value.match(/^([^?#]*)([?#].*)?$/);
  return { pathname: match?.[1] ?? value, suffix: match?.[2] ?? "" };
};

const isExternal = (value) => /^(?:[a-z]+:|\/\/)/i.test(value);

const resolveAssetPath = async (sourceFile, rawPath) => {
  const decodedPath = decodeURIComponent(rawPath).replace(/^\/+/, "");
  const sourceDirectory = path.posix.dirname(sourceFile);
  const candidates = rawPath.startsWith("/")
    ? [decodedPath]
    : [path.posix.normalize(path.posix.join(sourceDirectory, decodedPath)), decodedPath.replace(/^(?:\.\.\/)+/, "")];

  for (const candidate of candidates) {
    if (candidate.startsWith("..")) continue;
    if (await exists(path.join(referenceDir, candidate))) return candidate;
  }

  const basename = path.posix.basename(decodedPath);
  if (await exists(path.join(referenceDir, basename))) return basename;

  return null;
};

const rewriteUrl = async (sourceFile, attribute, value) => {
  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith("#") || isExternal(trimmed)) return value;

  const { pathname: urlPath, suffix } = splitUrl(trimmed);
  const htmlName = path.posix.basename(urlPath).toLowerCase();
  if (routeByHtmlName.has(htmlName)) return `${routeByHtmlName.get(htmlName)}${suffix}`;

  if (attribute === "href" && !path.posix.extname(urlPath) && urlPath.startsWith("/")) {
    return trimmed;
  }

  const assetPath = await resolveAssetPath(sourceFile, urlPath);
  return assetPath ? `/assets/${encodeAssetPath(assetPath)}${suffix}` : value;
};

const rewriteAttributes = async (markup, sourceFile) => {
  const pattern = /\b(href|src|poster)=(['"])(.*?)\2/gi;
  let result = "";
  let cursor = 0;

  for (const match of markup.matchAll(pattern)) {
    const index = match.index ?? 0;
    const [fullMatch, attribute, quote, value] = match;
    result += markup.slice(cursor, index);
    const rewritten = await rewriteUrl(sourceFile, attribute.toLowerCase(), value);
    result += `${attribute}=${quote}${rewritten}${quote}`;
    cursor = index + fullMatch.length;
  }

  return result + markup.slice(cursor);
};

const deferBelowFoldHomepageImages = (markup) => {
  const marker = "SECTION 2: SOLUTIONS";
  const sectionStart = markup.indexOf(marker);
  if (sectionStart < 0) throw new Error("Homepage solutions section is missing.");
  return markup.slice(0, sectionStart) + markup.slice(sectionStart).replace(/<img\b[^>]*>/gi, (tag) => {
    const loading = /\bloading=/.test(tag) ? "" : ' loading="lazy"';
    const decoding = /\bdecoding=/.test(tag) ? "" : ' decoding="async"';
    return tag.replace(/\s*\/?>(?=$)/, (close) => `${loading}${decoding}${close}`);
  });
};

const initialAnchorRoutes = new Map([
  ["about us", "/about/"], ["contact", "/contact/"], ["contact us", "/contact/"],
  ["what's new", "/whats-new/"], ["blog", "/blog/"], ["product", "/product/"],
  ["solutions", "/solutions/"], ["view all solutions", "/solutions/"],
  ["view all solutions we offer", "/solutions/"], ["integrations", "/#integrations"],
  ["price", "/pricing/"], ["pricing", "/pricing/"],
  ["privacy policy", "/privacy-policy/"], ["terms of service", "/terms-of-service/"],
  ["careers", "/careers/"], ["view all industries", "/#solutions"],
  ["all industries", "/#solutions"], ["get demo", "/book-demo/"],
  ["sales crm", "https://sales.zodo.ca"], ["roofing crm", "https://roofing.zodo.ca"],
  ["recruiter crm", "https://talentconnectors.ca"],
]);
const comingSoonIndustries = ["real estate crm", "clinic crm", "automotive crm", "interior design crm", "education crm"];

const resolveInitialAnchorLinks = (markup) => markup.replace(/<a\b[^>]*href=["']#["'][^>]*>[\s\S]*?<\/a>/gi, (anchor) => {
  const label = anchor.replace(/<[^>]*>/g, " ").replace(/[→←↑↓✓]/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
  if (comingSoonIndustries.some((name) => label.includes(name))) {
    return anchor.replace(/\s*href=["']#["']/, "").replace(/<a\b/, '<a aria-disabled="true" tabindex="-1"');
  }
  const industry = ["sales crm", "roofing crm", "recruiter crm"].find((name) => label.includes(name));
  const route = initialAnchorRoutes.get(industry || label) || (/\bpc-learn\b/.test(anchor) ? "/product/" : null);
  return route ? anchor.replace(/href=["']#["']/, `href="${route}"`) : anchor;
});

const findDivElement = (markup, openingPattern) => {
  const opening = openingPattern.exec(markup);
  if (!opening || opening.index === undefined) return null;

  const divPattern = /<\/?div\b[^>]*>/gi;
  divPattern.lastIndex = opening.index + opening[0].length;
  let depth = 1;
  let match;

  while ((match = divPattern.exec(markup))) {
    depth += /^<\/div/i.test(match[0]) ? -1 : 1;
    if (depth === 0) {
      return { start: opening.index, end: divPattern.lastIndex, html: markup.slice(opening.index, divPattern.lastIndex) };
    }
  }

  return null;
};

const replaceDivElement = (markup, openingPattern, replacement) => {
  const element = findDivElement(markup, openingPattern);
  return element ? `${markup.slice(0, element.start)}${replacement}${markup.slice(element.end)}` : markup;
};

const headerPattern = /<div\b[^>]*class=(["'])navbar-container\1[^>]*>/i;
const homepageSource = await readFile(path.join(referenceDir, "index.html"), "utf8");
const homepageHeader = findDivElement(homepageSource, headerPattern);
if (!homepageHeader) throw new Error("The shared ZODO header is missing.");
const sharedHeader = await rewriteAttributes(homepageHeader.html, "index.html");

const normalizePrimaryNavigation = (markup, route) => {
  const navLink = (href, label) => {
    const activeClass = route === href ? ' class="active-nav"' : "";
    return `        <a href="${href}"${activeClass}>${label}</a>`;
  };
  const navigation = [
    '      <div class="nav-links">',
    navLink("/product", "Product"),
    navLink("/whats-new", "What's New"),
    navLink("/contact", "Contact Us"),
    '        <div class="nav-item nav-item--industries">',
    '          <a href="/#solutions" class="nav-link nav-link--dropdown" aria-haspopup="true" aria-expanded="false">',
    "            Industries",
    '            <svg class="nav-chevron" width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">',
    '              <path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />',
    "            </svg>",
    "          </a>",
    "        </div>",
    "      </div>",
  ].join("\n");

  let updated = replaceDivElement(
    markup,
    /<div\b[^>]*class=(['"])[^'"]*\bnav-links\b[^'"]*\1[^>]*>/i,
    navigation,
  );
  updated = updated.replace(/\s*<a\b[^>]*class=(['"])[^'"]*\bnav-signin\b[^'"]*\1[^>]*>[\s\S]*?<\/a>/gi, "");
  return updated;
};

const upsertMeta = (markup, route) => {
  const [title, description] = pageMeta.get(route);
  const canonical = `https://www.zodo.ca${route === "/" ? "/" : `${route}/`}`;
  const image = "https://www.zodo.ca/assets/zodolaptopniphonegkk.png";
  const escapedDescription = description.replace(/"/g, "&quot;");
  const organization = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "ZODO",
    url: "https://www.zodo.ca/",
    logo: "https://www.zodo.ca/favicon.png",
  });
  const meta = [
    `<meta name="description" content="${escapedDescription}">`,
    `<link rel="canonical" href="${canonical}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="ZODO">`,
    `<meta property="og:title" content="${title.replace(/"/g, "&quot;")}">`,
    `<meta property="og:description" content="${escapedDescription}">`,
    `<meta property="og:url" content="${canonical}">`,
    `<meta property="og:image" content="${image}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${title.replace(/"/g, "&quot;")}">`,
    `<meta name="twitter:description" content="${escapedDescription}">`,
    `<meta name="twitter:image" content="${image}">`,
  ].join("\n  ");

  let updated = markup
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${title}</title>`)
    .replace(/\s*<link\s+rel=["'](?:shortcut\s+)?icon["'][^>]*>/gi, "")
    .replace(/\s*<meta\s+name=["']description["'][^>]*>/gi, "")
    .replace(/\s*<link\s+rel=["']canonical["'][^>]*>/gi, "")
    .replace(/\s*<meta\s+(?:property|name)=["'](?:og:|twitter:)[^>]*>/gi, "");

  return updated.replace(/<\/head>/i, `  ${meta}\n  <script type="application/ld+json">${organization}</script>\n  <link rel="icon" type="image/png" href="/favicon.png">\n  <link rel="stylesheet" href="/assets/responsive-overrides.css?v=${sharedAssetVersion}">\n</head>`);
};

const transformPage = async ({ source, output, route, detail }) => {
  let markup = await readFile(path.join(referenceDir, source), "utf8");
  if (detail || route === "/careers") {
    markup = markup.replace(/<main\b[^>]*>[\s\S]*?<\/main>/i, detail ? renderProductDetail(detail) : renderCareers());
  }
  if (route === "/product") {
    let featureIndex = 0;
    markup = markup.replace(/href="#" class="pp-feature-link"/g, () => `href="/product/${productDetails[featureIndex++].slug}" class="pp-feature-link"`);
  }
  markup = markup.replace(/href="(?:#|\/contact\?intent=careers)"([^>]*>\s*(?:→\s*)?Careers\s*<\/a>)/gi, 'href="/careers"$1');
  markup = replaceDivElement(markup, headerPattern, sharedHeader);
  markup = markup
    .replace(/\s+onclick=(['"])window\.location\.href=[\s\S]*?\1/gi, "")
    .replace(/<div\s+class=(['"])hamburger\1([^>]*)>([\s\S]*?)<\/div>/gi, '<button type="button" class="hamburger"$2 aria-label="Open menu" aria-expanded="false">$3</button>')
    .replace(/<link\s+rel=(['"])script\1\s+href=(['"])(.*?)\2\s*\/?\s*>/gi, '<script defer src="$3"></script>');
  if (policies[route.slice(1)]) {
    markup = markup.replace(/<main\b[^>]*>[\s\S]*?<\/main>/i, legalMain(policies[route.slice(1)]));
  }
  markup = markup.replace(/<\/head>/i, `<link rel="stylesheet" href="/assets/zodo-legal/legal.css?v=${legalAssetVersion}"><script defer src="/assets/zodo-legal/privacy-controls.js?v=${legalAssetVersion}"></script></head>`);
  if (!/<div class="footer-legal">[\s\S]*?<\/div>/i.test(markup)) {
    throw new Error(`${source} is missing its footer legal links`);
  }
  markup = markup.replace(/<div class="footer-legal">[\s\S]*?<\/div>/i, legalLinks);
  markup = normalizePrimaryNavigation(markup, route);
  markup = markup.replace(/(<a\b[^>]*href=["'])#(["'][^>]*>\s*(?:→\s*)?Solutions\s*<\/a>)/gi, "$1/solutions$2");
  if (!whatsappEnabled) {
    markup = markup.replace(/\s*<label\b[^>]*data-whatsapp-opt-in[^>]*>[\s\S]*?<\/label>/gi, "");
  }
  markup = await rewriteAttributes(markup, source);
  markup = resolveInitialAnchorLinks(markup);
  if (route === "/") markup = deferBelowFoldHomepageImages(markup);
  markup = upsertMeta(markup, route);
  if (route === "/contact") {
    markup = markup.replace("</head>", `<link rel="stylesheet" href="/assets/contact-dialog.css?v=${sharedAssetVersion}"></head>`);
    markup = markup.replace("</body>", `<script defer src="/assets/contact-dialog.js?v=${sharedAssetVersion}"></script></body>`);
  }
  if (route === "/product") markup = markup.replace("</head>", `<link rel="stylesheet" href="/assets/product-layout.css?v=${sharedAssetVersion}"></head>`);
  markup = markup.replace('href="/assets/automation-reference.css"', `href="/assets/automation-reference.css?v=${sharedAssetVersion}"`);
  markup = markup.replace('href="/assets/workflow-redesign.css"', `href="/assets/workflow-redesign.css?v=${sharedAssetVersion}"`);

  if (!markup.includes('/assets/js/script.js')) {
    markup = markup.replace(/<\/body>/i, '  <script defer src="/assets/js/script.js"></script>\n</body>');
  }
  markup = markup.replace(/src="\/assets\/js\/script\.js"/g, `src="/assets/js/script.js?v=${sharedAssetVersion}"`);
  markup = markup.replace(/<\/body>/i, `  <script defer src="/assets/site-runtime.js?v=${sharedAssetVersion}"></script>\n</body>`);

  if (route === '/whats-new') {
    markup = markup.replace(/<\/head>/i, `<link rel="alternate" type="application/rss+xml" title="ZODO updates" href="https://www.zodo.ca/rss.xml"><link rel="stylesheet" href="/assets/contact-dialog.css?v=${sharedAssetVersion}"></head>`);
    markup = markup.replace(/<\/body>/i, `<script defer src="/assets/updates-runtime.js?v=${sharedAssetVersion}"></script></body>`);
  }
  const outputPath = path.join(outputDir, output);
  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, markup);
};

const redirectPage = (destination, title = "Opening ZODO") => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title><meta name="robots" content="noindex"><link rel="icon" href="/assets/zodofavicon512by512gg.svg">
<meta http-equiv="refresh" content="0;url=${destination}"><link rel="canonical" href="${destination}">
<style>body{font-family:Inter,system-ui,sans-serif;display:grid;min-height:100vh;place-items:center;margin:0;color:#111827}a{color:#2563eb}</style></head>
<body><p>Opening <a href="${destination}">ZODO</a>...</p><script>location.replace(${JSON.stringify(destination)});</script></body></html>`;

const writeRedirect = async (output, destination, title) => {
  const outputPath = path.join(outputDir, output);
  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, redirectPage(destination, title));
};

await rm(outputDir, { recursive: true, force: true });
await mkdir(assetsDir, { recursive: true });
await cp(path.join(siteDir, "../frontend/public/legal"), path.join(assetsDir, "zodo-legal"), { recursive: true });
await cp(referenceDir, assetsDir, {
  recursive: true,
  filter: (source) => {
    const relative = path.relative(referenceDir, source);
    if (!relative) return true;
    return !relative.endsWith(".html") && !relative.endsWith(".zip") && !relative.endsWith("debug.log");
  },
});
await cp(path.join(siteDir, "site-runtime.js"), path.join(assetsDir, "site-runtime.js"));
await cp(path.join(siteDir, "responsive-overrides.css"), path.join(assetsDir, "responsive-overrides.css"));
await writeFile(path.join(assetsDir, "product-layout.css"), productLayoutSource);
await writeFile(path.join(assetsDir, "contact-dialog.js"), contactDialogSource);
await writeFile(path.join(assetsDir, "contact-dialog.css"), contactDialogStyle);
await writeFile(path.join(assetsDir, "updates-runtime.js"), updatesRuntime);

const faviconPng = await readFile(path.join(referenceDir, "favicon.png"));
const faviconHeader = Buffer.alloc(22);
faviconHeader.writeUInt16LE(0, 0);
faviconHeader.writeUInt16LE(1, 2);
faviconHeader.writeUInt16LE(1, 4);
faviconHeader.writeUInt8(0, 6);
faviconHeader.writeUInt8(0, 7);
faviconHeader.writeUInt8(0, 8);
faviconHeader.writeUInt8(0, 9);
faviconHeader.writeUInt16LE(1, 10);
faviconHeader.writeUInt16LE(32, 12);
faviconHeader.writeUInt32LE(faviconPng.length, 14);
faviconHeader.writeUInt32LE(faviconHeader.length, 18);
await cp(path.join(referenceDir, "favicon.png"), path.join(outputDir, "favicon.png"));
await writeFile(path.join(outputDir, "favicon.ico"), Buffer.concat([faviconHeader, faviconPng]));

for (const page of pages) await transformPage(page);
await writeFile(path.join(outputDir, 'rss.xml'), renderFeed());

const redirects = [
  ["login/index.html", "https://roofing.zodo.ca/login", "Sign in to ZODO"],
  ["signin/index.html", "https://roofing.zodo.ca/login", "Sign in to ZODO"],
  ["sign-in.html", "https://roofing.zodo.ca/login", "Sign in to ZODO"],
  ["about-us/index.html", "/about", "About ZODO"],
  ["about-us.html", "/about", "About ZODO"],
  ["contact-us/index.html", "/contact", "Contact ZODO"],
  ["contact-us.html", "/contact", "Contact ZODO"],
  ["product.html", "/product", "ZODO Product"],
  ["solution.html", "/solutions", "ZODO Solutions"],
  ["solutions.html", "/solutions", "ZODO Solutions"],
  ["solution/index.html", "/solutions", "ZODO Solutions"],
  ["pricing.html", "/pricing", "ZODO Pricing"],
  ["book-demo.html", "/book-demo", "Book a ZODO Demo"],
  ["signup/index.html", "https://roofing.zodo.ca/signup", "Start with ZODO"],
  ["demo/index.html", "https://roofing.zodo.ca/demo", "Explore ZODO"],
  ["features/index.html", "/#features", "ZODO Features"],
  ["integrations/index.html", "/#integrations", "ZODO Integrations"],
  ["automation/index.html", "/#automation", "ZODO Automation"],
  ["security/index.html", "https://roofing.zodo.ca/security", "ZODO Security"],
];
for (const [output, destination, title] of redirects) await writeRedirect(output, destination, title);

await writeFile(path.join(outputDir, "robots.txt"), `User-agent: *\nAllow: /\nDisallow: /login\nDisallow: /signin\nDisallow: /signup\nSitemap: https://www.zodo.ca/sitemap.xml\n`);
await writeFile(path.join(outputDir, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[...pages.map(({ route }) => ({ route, date: "2026-09-04", article: false })), ...blogPosts.map(({ slug, date }) => ({ route: `/blog/${slug}`, date, article: true }))].map(({ route, date, article }) => `  <url><loc>https://www.zodo.ca${route === "/" ? "/" : `${route}${article ? "" : "/"}`}</loc><lastmod>${date}</lastmod></url>`).join("\n")}
</urlset>\n`);
await writeFile(path.join(outputDir, "404.html"), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Page not found - ZODO</title><meta name="robots" content="noindex"><link rel="icon" href="/assets/zodofavicon512by512gg.svg"><style>body{font-family:Inter,system-ui,sans-serif;background:#f8fafc;color:#111827;display:grid;min-height:100vh;place-items:center;margin:0;text-align:center}.box{max-width:32rem;padding:2rem}img{width:9rem}h1{font-size:2rem}p{color:#64748b;line-height:1.6}a{display:inline-block;margin-top:1rem;padding:.75rem 1.15rem;border-radius:10px;background:#2563eb;color:white;text-decoration:none;font-weight:700}</style></head><body><main class="box"><img src="/assets/zodofavicon512by512.svg" alt="ZODO"><h1>Page not found</h1><p>The page you requested is not available.</p><a href="/">Return home</a></main></body></html>`);

// Keep articles in the normal build: a full deployment syncs this directory with --delete.
const blogStage = await mkdtemp(path.join(tmpdir(), "zodo-blog-build-"));
try {
  await runFile(process.execPath, [path.join(siteDir, "build-blog-release.mjs"), outputDir, blogStage]);
  const manifest = JSON.parse(await readFile(path.join(blogStage, "release-manifest.json"), "utf8"));
  for (const relative of Object.keys(manifest.files)) {
    const target = path.join(outputDir, relative);
    await mkdir(path.dirname(target), { recursive: true });
    await cp(path.join(blogStage, relative), target);
  }
} finally {
  await rm(blogStage, { recursive: true, force: true });
}

console.log(`Built ${pages.length} ZODO pages in ${outputDir}`);
