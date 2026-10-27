import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import routeMetaJson from "../../seo/public-route-meta.json";

type PageMeta = { title: string; description: string; image?: string };

const routeMeta: Record<string, PageMeta> = routeMetaJson;
const DEFAULT_META = routeMeta["/"];

const canonicalAliases: Record<string, string> = {
  "/signin": "/login",
  "/sign-in.html": "/login",
  "/product.html": "/product",
  "/about-us": "/about",
  "/about-us.html": "/about",
  "/contact-us": "/contact",
};

const resolveMeta = (pathname: string): PageMeta | null => {
  if (routeMeta[pathname]) return routeMeta[pathname];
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
    const normalizedPath = location.pathname.replace(/\/+$/, "") || "/";
    const pathname = canonicalAliases[normalizedPath] || normalizedPath;
    const meta = resolveMeta(pathname);
    const host = window.location.hostname === "zodo.ca" || window.location.hostname === "www.zodo.ca"
      ? "https://www.zodo.ca"
      : "https://roofing.zodo.ca";
    const canonicalUrl = `${host}${pathname === "/" ? "/" : `${pathname}/`}`;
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
