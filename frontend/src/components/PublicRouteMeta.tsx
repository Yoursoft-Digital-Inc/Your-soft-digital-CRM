import { useEffect } from "react";
import { useLocation } from "react-router-dom";

type PageMeta = { title: string; description: string; image?: string };

const DEFAULT_META: PageMeta = {
  title: "ZODO Roofing CRM | Leads, Jobs, Estimates and Payments",
  description: "Run your roofing business from one connected CRM for leads, inspections, estimates, jobs, invoices, payments, and team operations.",
};

const routeMeta: Record<string, PageMeta> = {
  "/": DEFAULT_META,
  "/features": { title: "Roofing CRM Features | ZODO", description: "Explore ZODO tools for roofing sales, job operations, estimating, finance, communication, and reporting." },
  "/resources": { title: "Roofing Business Resources | ZODO", description: "Practical guides and resources for growing and operating a modern roofing company." },
  "/integrations": { title: "ZODO Integrations", description: "Connect ZODO Roofing CRM with the business tools your roofing team already uses." },
  "/product": { title: "ZODO Roofing CRM Product", description: "One roofing CRM for lead capture, project operations, estimates, invoices, payments, and business reporting." },
  "/solutions": { title: "Roofing CRM Solutions | ZODO", description: "ZODO solutions for residential roofers, commercial contractors, storm restoration teams, and multi-location businesses." },
  "/ai-estimator": { title: "AI Roof Estimator | ZODO", description: "Turn property measurements and roofing inputs into a clear, professional sample estimate workflow." },
  "/pricing": { title: "ZODO Roofing CRM Pricing", description: "Compare transparent ZODO plans for roofing teams of every size." },
  "/contact": { title: "Contact ZODO", description: "Contact the ZODO team for product questions, support, partnerships, or a tailored Roofing CRM demo." },
  "/book-demo": { title: "Book a ZODO Roofing CRM Demo", description: "Book a guided ZODO Roofing CRM walkthrough for your roofing business." },
  "/about": { title: "About ZODO", description: "Learn about the team building practical, connected software for growing service businesses." },
  "/whats-new": { title: "What's New at ZODO", description: "See the latest ZODO product updates, improvements, and releases." },
  "/blog": { title: "ZODO Roofing CRM Blog", description: "Roofing sales, estimating, operations, and growth insights from ZODO." },
  "/cookie-policy": { title: "Cookie Policy | ZODO", description: "Browser storage and privacy choices at Yoursoft Digital Inc." },
  "/accessibility": { title: "Accessibility | ZODO", description: "Accessibility support and feedback at Yoursoft Digital Inc." },
  "/privacy-policy": { title: "Privacy Policy | ZODO", description: "Read how ZODO collects, uses, secures, and manages personal information." },
  "/terms-of-service": { title: "Terms of Service | ZODO", description: "Read the terms that govern use of ZODO products and services." },
  "/security": { title: "Security at ZODO", description: "Learn how ZODO protects customer accounts, business data, and application access." },
};

const canonicalAliases: Record<string, string> = {
  "/signin": "/login",
  "/sign-in.html": "/login",
  "/product.html": "/product",
  "/about-us": "/about",
  "/about-us.html": "/about",
  "/contact-us": "/contact",
};

const blogArticlePaths = new Set([
  "/blog/roofing-crm",
  "/blog/faster-roofing-estimates",
  "/blog/faster-lead-response",
  "/blog/roofing-team-management",
]);

const resolveMeta = (pathname: string): PageMeta | null => {
  if (routeMeta[pathname]) return routeMeta[pathname];
  if (pathname.startsWith("/product/")) return { title: "ZODO Roofing CRM Product", description: "Explore a focused ZODO Roofing CRM workflow built for efficient roofing operations." };
  if (pathname.startsWith("/solutions/")) return { title: "Roofing CRM Solution | ZODO", description: "See how ZODO supports this roofing workflow from lead capture through payment." };
  if (pathname.startsWith("/compare/")) return { title: "Compare Roofing CRM Platforms | ZODO", description: "Compare ZODO with other roofing CRM platforms across operations, estimating, and customer management." };
  if (blogArticlePaths.has(pathname)) return { title: "Roofing Business Guide | ZODO", description: "A practical ZODO guide for roofing sales, estimating, customer service, and operations." };
  return null;
};

const upsertMeta = (selector: string, attributes: Record<string, string>) => {
  let element = document.head.querySelector<HTMLMetaElement>(selector);
  if (!element) { element = document.createElement("meta"); document.head.appendChild(element); }
  Object.entries(attributes).forEach(([name, value]) => element!.setAttribute(name, value));
};

export function PublicRouteMeta() {
  const location = useLocation();

  useEffect(() => {
    const pathname = canonicalAliases[location.pathname] || location.pathname;
    const meta = resolveMeta(pathname);
    const host = window.location.hostname === "zodo.ca" || window.location.hostname === "www.zodo.ca"
      ? "https://www.zodo.ca"
      : "https://roofing.zodo.ca";
    const canonicalUrl = `${host}${pathname === "/" ? "/" : pathname}`;
    const socialImage = `${host}/social/zodo-roofing-og.jpg`;
    const isIndexable = Boolean(meta) && !["/login", "/signup", "/forgot-password", "/reset-password", "/auth/callback"].includes(pathname);
    const activeMeta = meta || DEFAULT_META;

    const canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]') || document.createElement("link");
    canonical.rel = "canonical";
    canonical.href = canonicalUrl;
    if (!canonical.parentNode) document.head.appendChild(canonical);

    document.title = activeMeta.title;
    upsertMeta('meta[name="description"]', { name: "description", content: activeMeta.description });
    upsertMeta('meta[name="robots"]', { name: "robots", content: isIndexable ? "index,follow,max-image-preview:large" : "noindex,nofollow" });
    upsertMeta('meta[property="og:type"]', { property: "og:type", content: pathname.startsWith("/blog/") ? "article" : "website" });
    upsertMeta('meta[property="og:title"]', { property: "og:title", content: activeMeta.title });
    upsertMeta('meta[property="og:description"]', { property: "og:description", content: activeMeta.description });
    upsertMeta('meta[property="og:url"]', { property: "og:url", content: canonicalUrl });
    upsertMeta('meta[property="og:image"]', { property: "og:image", content: activeMeta.image || socialImage });
    upsertMeta('meta[property="og:image:width"]', { property: "og:image:width", content: "1200" });
    upsertMeta('meta[property="og:image:height"]', { property: "og:image:height", content: "514" });
    upsertMeta('meta[name="twitter:card"]', { name: "twitter:card", content: "summary_large_image" });
    upsertMeta('meta[name="twitter:title"]', { name: "twitter:title", content: activeMeta.title });
    upsertMeta('meta[name="twitter:description"]', { name: "twitter:description", content: activeMeta.description });
    upsertMeta('meta[name="twitter:image"]', { name: "twitter:image", content: activeMeta.image || socialImage });
  }, [location.pathname]);

  return null;
}
