import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { AppLoadingScreen } from "@/components/AppLoadingScreen";
import { markApplicationReady } from "@/lib/app-readiness";
import { buildApiUrl } from "@/services/api/config";

type StaticLandingPageProps = {
  children?: ReactNode;
  fileName:
    | "index.html"
    | "product.html"
    | "about-us.html"
    | "contact-us.html"
    | "whats-new.html"
    | "blog.html"
    | "pricing.html"
    | "roofing-blog-details.html";
};

type StaticScript = {
  attributes: Array<[string, string]>;
  content: string;
};

const LANDING_BASE_PATH = "/landing/";
// These public files have stable names and a one-hour production cache lifetime.
const LANDING_ASSET_REVISIONS: Record<string, string> = {
  "styles.css": "20261010",
  "ticket-public-updates.css": "20261010",
  "product.css": "20260925",
  "product-layout.css": "20260926b",
  "contact-dialog.css": "20260927",
  "contact-dialog.js": "20260927",
  "workflow-redesign.css": "20261008a",
  "automation-reference.css": "20261008a",
  "hero-graphics/proudly-canadian-company.svg": "20260920",
  "hero-graphics/work-in-progress.svg": "20260923",
};
const LOCAL_STYLESHEET_TIMEOUT_MS = 10_000;
const EXTERNAL_STYLESHEET_TIMEOUT_MS = 3_000;
const CRITICAL_IMAGE_TIMEOUT_MS = 2_500;

const routeByStaticHref: Record<string, string> = {
  "index.html": "/",
  "./index.html": "/",
  "product.html": "/product",
  "./product.html": "/product",
  "/product.html": "/product",
  "about-us.html": "/about",
  "./about-us.html": "/about",
  "contact-us.html": "/contact",
  "./contact-us.html": "/contact",
  "whats-new.html": "/whats-new",
  "./whats-new.html": "/whats-new",
  "blog.html": "/blog",
  "./blog.html": "/blog",
  "pricing.html": "/pricing",
  "./pricing.html": "/pricing",
  "roofing-blog-details.html": "/blog/roofing-crm",
  "./roofing-blog-details.html": "/blog/roofing-crm",
  "sign-in.html": "/login",
  "./sign-in.html": "/login",
  "book-demo.html": "/book-demo",
  "./book-demo.html": "/book-demo",
  "landing/book-demo.html": "/book-demo",
  "/landing/book-demo.html": "/book-demo",
};

const routeByLabel = new Map([
  ["privacy policy", "/privacy-policy"],
  ["cookie policy", "/cookie-policy"],
  ["accessibility", "/accessibility"],
  ["terms of service", "/terms-of-service"],
  ["sign in", "/login"],
  ["get started", "/signup"],
  ["start free trial", "/signup"],
  ["try free for 14 days", "/signup"],
  ["get demo", "/book-demo"],
  ["book a demo", "/book-demo"],
  ["book live demo", "/book-demo"],
  ["schedule a demo", "/book-demo"],
  ["contact sales", "/contact?intent=sales"],
  ["talk to sales", "/contact?intent=sales"],
  ["view all industries", "/solutions"],
  ["all industries", "/solutions"],
  ["view all solutions", "/solutions"],
  ["view all solutions we offer", "/solutions"],
  ["sales crm", "https://sales.zodo.ca"],
  ["roofing crm", "https://roofing.zodo.ca"],
  ["recruiter crm", "https://talentconnectors.ca"],
  ["interior design crm", "/contact?intent=industry&industry=interior-design"],
  ["education crm", "/contact?intent=industry&industry=education"],
  ["integrations", "/integrations"],
  ["view all faqs", "/contact#faq"],
  ["careers", "https://www.zodo.ca/careers"],
]);

const blogRoutes = new Map([
  ["roofing crm", "/blog/roofing-crm"],
  ["estimate", "/blog/faster-roofing-estimates"],
  ["lead", "/blog/faster-lead-response"],
  ["team", "/blog/roofing-team-management"],
]);

const productRoutes = new Map([
  ["customer", "/product/customer-crm"],
  ["lead", "/product/customer-crm"],
  ["job", "/product/job-management"],
  ["project", "/product/job-management"],
  ["proposal", "/product/proposals"],
  ["estimate", "/product/proposals"],
  ["invoice", "/product/invoicing"],
  ["payment", "/product/invoicing"],
  ["mobile", "/product/mobile-app"],
  ["report", "/product/reports"],
]);

const normalizeLabel = (value = "") => value
  .replace(/[→←↑↓✓]/g, " ")
  .replace(/\s+/g, " ")
  .trim()
  .toLowerCase();

const findRouteByKeywords = (value: string, routes: Map<string, string>) => {
  const normalized = normalizeLabel(value);
  for (const [keyword, route] of routes) {
    if (normalized.includes(keyword)) return route;
  }
  return null;
};

const isExternalUrl = (value: string) => /^(https?:|mailto:|tel:|data:|blob:)/i.test(value);

const toLandingAssetUrl = (value: string) => {
  if (!value || (value.startsWith("/") && !value.startsWith(LANDING_BASE_PATH)) || value.startsWith("#") || isExternalUrl(value)) {
    return value;
  }

  const assetUrl = new URL(value, `${window.location.origin}${LANDING_BASE_PATH}`);
  const revision = LANDING_ASSET_REVISIONS[assetUrl.pathname.slice(LANDING_BASE_PATH.length)];
  if (revision) assetUrl.searchParams.set("v", revision);
  return `${assetUrl.pathname}${assetUrl.search}${assetUrl.hash}`;
};

const getRouteForHref = (href: string, label?: string) => {
  const trimmedHref = href.trim();
  const cleanHref = trimmedHref.split("?")[0].split("#")[0];

  if (routeByStaticHref[cleanHref]) {
    return routeByStaticHref[cleanHref];
  }

  if (
    trimmedHref === "/contact" ||
    trimmedHref === "/login" ||
    trimmedHref === "/signin" ||
    trimmedHref === "/sign-in.html" ||
    trimmedHref === "/product" ||
    trimmedHref === "/product.html" ||
    trimmedHref === "/solutions" ||
    trimmedHref === "/integrations" ||
    trimmedHref === "/book-demo" ||
    trimmedHref === "/signup" ||
    trimmedHref === "/privacy-policy" ||
    trimmedHref === "/cookie-policy" ||
    trimmedHref === "/accessibility" ||
    trimmedHref === "/terms-of-service"
  ) {
    return trimmedHref;
  }

  if (trimmedHref === "#" && label) {
    return routeByLabel.get(normalizeLabel(label)) ?? null;
  }

  return null;
};

const inferStaticAnchorRoute = (anchor: HTMLAnchorElement): string | null => {
  const label = normalizeLabel(anchor.textContent || "");
  if (["get demo", "book a demo", "book live demo", "schedule a demo"].includes(label)) return "/roofing/get-demo";
  const existing = getRouteForHref(anchor.getAttribute("href") || "", label);
  if (existing) return existing;

  if (
    anchor.classList.contains("industry-preview-btn") ||
    anchor.classList.contains("explore-link") ||
    Boolean(anchor.closest(".mobile-nav-card"))
  ) {
    const industryText = normalizeLabel(
      anchor.closest("[data-panel], .mobile-nav-industry-card, .mobile-nav-card-item, .mobile-nav-card")?.textContent || label,
    );
    if (industryText.includes("all industries")) return "/solutions";
    if (industryText.includes("sales")) return "https://sales.zodo.ca";
    if (industryText.includes("roofing")) return "https://roofing.zodo.ca";
    if (industryText.includes("recruit")) return "https://talentconnectors.ca";
    if (industryText.includes("interior")) return "/contact?intent=industry&industry=interior-design";
    if (industryText.includes("education")) return "/contact?intent=industry&industry=education";
  }

  if (anchor.classList.contains("pc-learn")) {
    return findRouteByKeywords(anchor.closest("article, section, div")?.textContent || label, productRoutes);
  }

  if (anchor.classList.contains("blog-card") || anchor.classList.contains("blog-related-post")) {
    return findRouteByKeywords(anchor.textContent || "", blogRoutes) || "/blog/roofing-crm";
  }

  if (anchor.classList.contains("cp-map-card-link")) {
    return "https://www.google.com/maps/search/?api=1&query=Surrey%2C%20BC%2C%20Canada";
  }

  if (anchor.classList.contains("cp-method-link") && label.includes("chat")) {
    return "mailto:support@zodo.ca?subject=ZODO%20support%20request";
  }

  if (/subscribe|rss feed/.test(label)) {
    return label.includes("rss") ? "/rss.xml" : "/contact?intent=updates";
  }

  return null;
};

const disablePlaceholderAnchor = (anchor: HTMLAnchorElement, label: string) => {
  anchor.removeAttribute("href");
  anchor.classList.add("static-disabled-link");
  anchor.setAttribute("aria-disabled", "true");
  anchor.setAttribute("tabindex", "-1");
  anchor.style.pointerEvents = "none";
  anchor.style.cursor = "not-allowed";
  anchor.style.opacity = "0.55";
  if (!anchor.getAttribute("title")) {
    anchor.setAttribute("title", label.includes("coming soon") ? "Coming soon" : "Not currently available");
  }
};

const rewriteStaticDocument = (document: Document) => {
  document.querySelectorAll<HTMLLinkElement>("link[href]").forEach((link) => {
    const href = link.getAttribute("href");
    if (!href) return;
    link.setAttribute("href", toLandingAssetUrl(href));
  });

  document.querySelectorAll<HTMLImageElement | HTMLSourceElement>("[src]").forEach((element) => {
    const src = element.getAttribute("src");
    if (!src) return;
    element.setAttribute("src", toLandingAssetUrl(src));
    if (element instanceof HTMLImageElement) {
      element.decoding = "async";
      const isCriticalImage = Boolean(
        element.closest(".nav-logo, .section-hero, .pp-hero, .pricing-hero, .blog-details-hero"),
      );
      if (isCriticalImage) {
        element.loading = "eager";
        element.fetchPriority = "high";
      } else {
        element.loading = "lazy";
      }
    }
  });

  document.querySelectorAll<HTMLScriptElement>("script[src]").forEach((script) => {
    const src = script.getAttribute("src");
    if (!src) return;
    script.setAttribute("src", toLandingAssetUrl(src));
  });

  document.querySelectorAll<HTMLElement>("[srcset]").forEach((element) => {
    const srcset = element.getAttribute("srcset");
    if (!srcset) return;

    element.setAttribute(
      "srcset",
      srcset
        .split(",")
        .map((entry) => {
          const [asset, descriptor] = entry.trim().split(/\s+/, 2);
          return [toLandingAssetUrl(asset), descriptor].filter(Boolean).join(" ");
        })
        .join(", "),
    );
  });

  document.querySelectorAll<HTMLElement>(".nav-logo").forEach((logo) => {
    let home = logo.querySelector<HTMLAnchorElement>("a");
    if (!home) {
      home = document.createElement("a");
      home.append(...Array.from(logo.childNodes));
      logo.append(home);
    }
    home.href = "/";
    home.setAttribute("aria-label", "ZODO Roofing home");
  });

  document.querySelectorAll<HTMLAnchorElement>("a[href]").forEach((anchor) => {
    const href = anchor.getAttribute("href");
    if (!href) {
      return;
    }

    if (isExternalUrl(href)) {
      if (anchor.target === "_blank") anchor.rel = "noopener noreferrer";
      return;
    }

    if (href === "#") {
      const label = normalizeLabel(anchor.textContent || "");
      const inferredRoute = inferStaticAnchorRoute(anchor);
      const industryLabelIsComingSoon = ["real estate crm", "clinic crm", "automotive crm"].includes(label);
      const cardText = normalizeLabel(anchor.closest(".mobile-nav-card-item, .mobile-nav-card")?.textContent || "");
      const comingSoon = label.includes("coming soon") || cardText.includes("coming soon") || industryLabelIsComingSoon || Boolean(anchor.closest(".is-coming-soon"));

      if (comingSoon) {
        disablePlaceholderAnchor(anchor, label);
        return;
      }

      if (anchor.classList.contains("nav-link--dropdown")) {
        anchor.setAttribute("href", "/solutions");
        anchor.setAttribute("role", "button");
        return;
      }

      if (anchor.classList.contains("blog-cat-pill")) {
        anchor.dataset.staticAction = "blog-filter";
        anchor.dataset.filter = label;
        anchor.setAttribute("href", `/blog?category=${encodeURIComponent(label)}`);
        return;
      }

      if (anchor.closest(".wn-filter-list")) {
        anchor.dataset.staticAction = "updates-filter";
        anchor.dataset.filter = label.replace(/\s+\d+$/, "");
        anchor.setAttribute("href", `/whats-new?filter=${encodeURIComponent(anchor.dataset.filter)}`);
        return;
      }

      if (anchor.classList.contains("blog-details-share-btn")) {
        anchor.dataset.staticAction = "share";
        anchor.setAttribute("href", window.location.href);
        return;
      }

      if (inferredRoute) {
        anchor.setAttribute("href", inferredRoute);
        return;
      }

      disablePlaceholderAnchor(anchor, label);
      return;
    }

    if (href.startsWith("#") || href.startsWith("/")) return;

    const route = getRouteForHref(href);
    anchor.setAttribute("href", route ?? toLandingAssetUrl(href));
  });

  document.querySelectorAll<HTMLElement>(".hamburger").forEach((hamburger) => {
    hamburger.setAttribute("role", "button");
    hamburger.setAttribute("tabindex", "0");
    hamburger.setAttribute("aria-label", "Open navigation menu");
    hamburger.setAttribute("aria-expanded", "false");
  });

  document.querySelectorAll<HTMLElement>(".cp-social-links").forEach((links) => {
    if (!links.querySelector("a[href]")) links.remove();
  });

  document.querySelectorAll<HTMLAnchorElement>(".team-social[aria-disabled='true']").forEach((anchor) => anchor.remove());

  document.querySelectorAll<HTMLElement>(".blog-pagination").forEach((pagination) => {
    pagination.setAttribute("hidden", "");
  });

  document.querySelectorAll<HTMLButtonElement>("button").forEach((button) => {
    const label = normalizeLabel(button.textContent || "");
    if (["get demo", "book a demo"].includes(label)) {
      button.dataset.staticRoute = "/roofing/get-demo";
    } else if (label === "get started" || label.includes("try free")) {
      button.dataset.staticRoute = "/signup";
    } else if (label.includes("subscribe")) {
      button.dataset.staticRoute = "/contact?intent=updates";
    } else if (label.includes("load more")) {
      button.dataset.staticAction = "updates-load-more";
    } else if (label === "rss feed") {
      button.dataset.staticRoute = "/rss.xml";
    }
  });

  const contactForm = document.querySelector<HTMLFormElement>(".cp-form");
  if (contactForm) {
    contactForm.id = "publicContactForm";
    contactForm.action = buildApiUrl("/public/contact");
    contactForm.method = "post";

    const fields = Array.from(contactForm.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea"));
    const fieldNames = ["firstName", "lastName", "email", "phone", "company", "topic", "message", "consent"];
    fields.forEach((field, index) => {
      if (!field.name) field.name = fieldNames[index] || `field${index + 1}`;
      if (!field.id) field.id = `contact-${field.name}`;

      const fieldGroup = field.closest<HTMLElement>(".cp-form-group");
      const label = fieldGroup?.querySelector<HTMLLabelElement>("label");
      if (label && !label.contains(field)) label.htmlFor = field.id;

      if (field instanceof HTMLInputElement && field.type === "email") field.autocomplete = "email";
      if (field instanceof HTMLInputElement && field.type === "tel") field.autocomplete = "tel";
      if (field.name === "firstName") field.autocomplete = "given-name";
      if (field.name === "lastName") field.autocomplete = "family-name";
      if (field.name === "company") field.autocomplete = "organization";
      const maxLengths: Record<string, number> = { firstName: 80, lastName: 80, email: 254, phone: 40, company: 160, message: 500 };
      if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
        if (maxLengths[field.name]) field.maxLength = maxLengths[field.name];
        if (field.name === "message") field.minLength = 5;
      }
    });

    const intent = new URLSearchParams(window.location.search).get("intent");
    if (intent === "demo" || intent === "sales") {
      const topic = contactForm.querySelector<HTMLSelectElement>('select[name="topic"]');
      if (topic) {
        topic.querySelectorAll("option").forEach((option) => option.removeAttribute("selected"));
        topic.querySelector<HTMLOptionElement>('option[value="sales"]')?.setAttribute("selected", "");
      }
    }
    if (intent === "demo") {
      const title = document.querySelector<HTMLElement>(".cp-form-title");
      if (title) title.textContent = "Book your product demo";
    }

    const honeypot = document.createElement("div");
    honeypot.setAttribute("aria-hidden", "true");
    honeypot.style.position = "absolute";
    honeypot.style.left = "-10000px";
    honeypot.style.width = "1px";
    honeypot.style.height = "1px";
    honeypot.style.overflow = "hidden";
    honeypot.innerHTML = '<label for="contactWebsite">Website</label><input id="contactWebsite" name="website" type="text" tabindex="-1" autocomplete="off">';
    contactForm.prepend(honeypot);

    const status = document.createElement("p");
    status.className = "cp-form-status";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    contactForm.appendChild(status);
  }
};

const collectHeadElements = (document: Document) => {
  const selectors = [
    'link[rel="stylesheet"]',
    'link[rel="preconnect"]',
  ];

  return selectors.flatMap((selector) =>
    Array.from(document.head.querySelectorAll<HTMLLinkElement | HTMLScriptElement>(selector)),
  );
};

const normalizeSectionLabels = (page: Document) => {
  page.querySelectorAll(".pill-btn, .pp-hero-label, .about-badge, .sol-eyebrow, .wn-hero-label, .pricing-badge, .blog-badge, .blog-hero-label, .cp-label")
    .forEach((label) => label.classList.add("pill-btn", "zodo-section-label"));

  const labels: Record<string, string> = {
    "pp-features-title": "Features",
    "pp-built-title": "Built for your team",
    "pp-integrations-title": "Integrations",
    "pp-cta-title": "Get started",
    "pricing-faq-title": "FAQs",
    "cp-section-title": "Contact options",
    "cp-office-title": "Our location",
    "cp-faq-title": "FAQs",
    "cp-cta-title": "Get started",
    "wn-cta-title": "Stay updated",
    "blog-featured-title": "Featured article",
  };
  for (const [headingClass, text] of Object.entries(labels)) {
    page.querySelectorAll(`.${headingClass}`).forEach((heading) => {
      if (heading.previousElementSibling?.classList.contains("zodo-section-label")) return;
      const label = page.createElement("span");
      label.className = "pill-btn zodo-section-label";
      label.textContent = text;
      heading.before(label);
    });
  }
};

// The Roofing homepage owns the shared navigation, including its mobile menu.
const reuseRoofingNavigation = async (page: Document, includeFooter = false) => {
  const response = await fetch(`${LANDING_BASE_PATH}index.html`, { cache: "no-cache" });
  if (!response.ok) throw new Error("Unable to load Roofing navigation.");
  const homepage = new DOMParser().parseFromString(await response.text(), "text/html");
  const header = homepage.querySelector(".navbar-container");
  const mobileMenu = homepage.querySelector("#mobileNavOverlay");
  const oldHeader = page.querySelector(".navbar-container");
  if (!header || !mobileMenu || !oldHeader) throw new Error("Roofing navigation is incomplete.");

  // Section links must go home instead of looking for sections in the article.
  for (const navigation of [header, mobileMenu]) {
    navigation.querySelectorAll<HTMLAnchorElement>('a[href^="#"]:not([href="#"])').forEach((link) => {
      link.setAttribute("href", `/${link.getAttribute("href")}`);
    });
  }
  oldHeader.replaceWith(page.importNode(header, true));
  page.body.prepend(page.importNode(mobileMenu, true));
  if (includeFooter) {
    const footer = homepage.querySelector(".section-footer");
    if (footer) page.querySelector(".section-footer")?.replaceWith(page.importNode(footer, true));
  }
  homepage.querySelectorAll("script[data-landing-navigation]").forEach((script) => {
    page.body.appendChild(page.importNode(script, true));
  });
  homepage.querySelectorAll("link[data-landing-navigation]").forEach((stylesheet) => {
    page.head.prepend(page.importNode(stylesheet, true));
  });
};

const appendStaticHeadElement = (
  sourceElement: HTMLLinkElement | HTMLScriptElement,
  fileName: StaticLandingPageProps["fileName"],
  injectedHeadElements: HTMLElement[],
) => {
  const clonedElement = sourceElement.cloneNode(true) as HTMLElement;
  clonedElement.setAttribute("data-static-landing-head", fileName);
  injectedHeadElements.push(clonedElement);

  if (!(clonedElement instanceof HTMLLinkElement) || clonedElement.rel.toLowerCase() !== "stylesheet") {
    window.document.head.appendChild(clonedElement);
    return Promise.resolve();
  }

  const stylesheetUrl = new URL(clonedElement.href, window.location.href);
  const isLocalStylesheet = stylesheetUrl.origin === window.location.origin;
  const timeoutMs = isLocalStylesheet
    ? LOCAL_STYLESHEET_TIMEOUT_MS
    : EXTERNAL_STYLESHEET_TIMEOUT_MS;

  return new Promise<void>((resolve, reject) => {
    let settled = false;

    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      clonedElement.onload = null;
      clonedElement.onerror = null;

      if (error) reject(error);
      else resolve();
    };

    const timeoutId = window.setTimeout(() => {
      if (isLocalStylesheet) {
        finish(new Error(`Timed out loading ${stylesheetUrl.pathname}`));
      } else {
        finish();
      }
    }, timeoutMs);

    clonedElement.onload = () => finish();
    clonedElement.onerror = () => {
      if (isLocalStylesheet) {
        finish(new Error(`Unable to load ${stylesheetUrl.pathname}`));
      } else {
        finish();
      }
    };

    window.document.head.appendChild(clonedElement);
  });
};

const waitForCriticalImages = async (container: HTMLDivElement) => {
  const images = Array.from(
    container.querySelectorAll<HTMLImageElement>('img:not([loading="lazy"])'),
  );

  if (images.length === 0) return;

  const imageReadyPromises = images.map((image) => {
    if (image.complete) {
      return image.decode?.().catch(() => undefined) ?? Promise.resolve();
    }

    return new Promise<void>((resolve) => {
      image.addEventListener("load", () => resolve(), { once: true });
      image.addEventListener("error", () => resolve(), { once: true });
    });
  });

  await Promise.race([
    Promise.all(imageReadyPromises),
    new Promise<void>((resolve) => window.setTimeout(resolve, CRITICAL_IMAGE_TIMEOUT_MS)),
  ]);
};

const executeScripts = async (container: HTMLDivElement, scripts: StaticScript[], isCancelled: () => boolean) => {
  for (const script of scripts) {
    if (isCancelled() || !container.isConnected) return;
    await new Promise<void>((resolve) => {
      const executableScript = window.document.createElement("script");

      script.attributes.forEach(([name, value]) => {
        executableScript.setAttribute(name, value);
      });

      if (!executableScript.src) {
        executableScript.textContent = script.content;
      }

      executableScript.onload = () => resolve();
      executableScript.onerror = () => resolve();
      container.appendChild(executableScript);

      if (!executableScript.src) {
        resolve();
      }
    });
  }
};

export default function StaticLandingPage({ fileName, children }: StaticLandingPageProps) {
  const navigate = useNavigate();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [html, setHtml] = useState("");
  const [contentSlot, setContentSlot] = useState<HTMLElement | null>(null);
  const hasContent = children !== undefined;
  const [scripts, setScripts] = useState<StaticScript[]>([]);
  const [bodyClass, setBodyClass] = useState("");
  const [loadedFileName, setLoadedFileName] = useState<StaticLandingPageProps["fileName"] | null>(null);
  const [loadError, setLoadError] = useState<{ fileName: StaticLandingPageProps["fileName"]; message: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    const injectedHeadElements: HTMLElement[] = [];

    const loadPage = async () => {
      setLoadedFileName(null);
      setLoadError(null);
      setHtml("");
      setContentSlot(null);
      setScripts([]);
      setBodyClass("");

      try {
        const response = await fetch(`${LANDING_BASE_PATH}${fileName}`, { cache: "no-cache" });
        if (!response.ok) {
          throw new Error(`Unable to load landing page: ${fileName}`);
        }

        const markup = await response.text();
        const parsedDocument = new DOMParser().parseFromString(markup, "text/html");
        normalizeSectionLabels(parsedDocument);
        const legalNav = parsedDocument.createElement("nav");
        legalNav.className = "zodo-legal-links";
        legalNav.setAttribute("aria-label", "Legal and accessibility");
        legalNav.innerHTML = '<a href="/privacy-policy">Privacy Policy</a><a href="/cookie-policy">Cookie Policy</a><a href="/accessibility">Accessibility</a><button type="button" data-zodo-cookie-settings>Cookie settings</button>';
        parsedDocument.body.appendChild(legalNav);
        if (hasContent) {
          // Use the real homepage chrome while keeping page content in React.
          const header = parsedDocument.querySelector(".navbar-container");
          const menu = parsedDocument.querySelector("#mobileNavOverlay");
          const footer = parsedDocument.querySelector(".section-footer");
          if (!header || !menu || !footer) throw new Error("Unable to load public navigation.");
          const navigationScripts = Array.from(parsedDocument.querySelectorAll("script[data-landing-navigation]"));
          const slot = parsedDocument.createElement("div");
          slot.setAttribute("data-static-content", "");
          parsedDocument.body.replaceChildren(header, menu, slot, footer, legalNav, ...navigationScripts);
          parsedDocument.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach((anchor) => {
            const href = anchor.getAttribute("href");
            if (href && href !== "#") anchor.setAttribute("href", `/${href}`);
          });
        }
        if (fileName === "roofing-blog-details.html" || fileName === "product.html") {
          await reuseRoofingNavigation(parsedDocument, fileName === "product.html");
        }
        rewriteStaticDocument(parsedDocument);

        if (parsedDocument.title) {
          window.document.title = parsedDocument.title;
        }

        await Promise.all(
          collectHeadElements(parsedDocument).map((element) =>
            appendStaticHeadElement(element, fileName, injectedHeadElements),
          ),
        );

        const pageScripts = [
          ...Array.from(parsedDocument.body.querySelectorAll("script[data-landing-navigation]")),
          ...Array.from(parsedDocument.head.querySelectorAll("script")),
          ...Array.from(parsedDocument.body.querySelectorAll("script:not([data-landing-navigation])")),
        ].map((script) => ({
          attributes: Array.from(script.attributes).map((attribute) => [attribute.name, attribute.value] as [string, string]),
          content: script.textContent ?? "",
        }));
        parsedDocument.body.querySelectorAll("script").forEach((script) => script.remove());

        if (!cancelled) {
          setHtml(parsedDocument.body.innerHTML);
          setScripts(pageScripts);
          setBodyClass(parsedDocument.body.className || "");
          setLoadedFileName(fileName);
          window.scrollTo({ top: 0, left: 0 });
        }
      } catch (error) {
        if (!cancelled) {
          setLoadError({
            fileName,
            message: error instanceof Error ? error.message : "Unable to load this page.",
          });
        }
      }
    };

    void loadPage();

    return () => {
      cancelled = true;
      injectedHeadElements.forEach((element) => element.remove());
      window.document.body.style.overflow = "";
    };
  }, [fileName, hasContent]);

  useEffect(() => {
    setContentSlot(containerRef.current?.querySelector<HTMLElement>("[data-static-content]") ?? null);
  }, [html]);

  useEffect(() => {
    if (!bodyClass) return;
    const bodyClasses = bodyClass.split(/\s+/).filter(Boolean);
    bodyClasses.forEach((className) => window.document.body.classList.add(className));
    return () => {
      bodyClasses.forEach((className) => window.document.body.classList.remove(className));
    };
  }, [bodyClass]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || loadedFileName !== fileName || !html || scripts.length === 0) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (!cancelled) {
        void executeScripts(container, scripts, () => cancelled);
      }
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      container.querySelectorAll("script").forEach((script) => script.remove());
    };
  }, [fileName, html, loadedFileName, scripts]);

  useEffect(() => {
    const pageLoaded = loadedFileName === fileName && Boolean(html);
    const pageFailed = loadError?.fileName === fileName;
    if (!pageLoaded && !pageFailed) return;

    let cancelled = false;

    const finishInitialLoad = async () => {
      if (pageLoaded && containerRef.current) {
        await waitForCriticalImages(containerRef.current);
      }

      if (!cancelled) {
        await markApplicationReady();
        if (!cancelled && window.location.hash) {
          const hash = window.location.hash;
          const section = window.document.getElementById(hash.slice(1));
          const container = containerRef.current;
          if (section && container?.contains(section)) {
            // Lazy images above the destination otherwise move it after scrolling.
            const precedingImages = Array.from(container.querySelectorAll("img")).filter((image) =>
              Boolean(image.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING),
            );
            await Promise.all(precedingImages.map((image) => {
              image.loading = "eager";
              return image.decode().catch(() => undefined);
            }));
            if (!cancelled && window.location.hash === hash) section.scrollIntoView({ block: "start" });
          }
        }
      }
    };

    void finishInitialLoad();

    return () => {
      cancelled = true;
    };
  }, [fileName, html, loadError, loadedFileName]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const showInlineStatus = (message: string, isError = false) => {
      const status = container.querySelector<HTMLElement>(".cp-form-status");
      if (!status) return;
      status.textContent = message;
      status.style.color = isError ? "#B91C1C" : "#047857";
    };

    const applyBlogFilter = (filter: string) => {
      const normalizedFilter = normalizeLabel(filter);
      container.querySelectorAll<HTMLElement>(".blog-cat-pill").forEach((pill) => {
        pill.classList.toggle("active", normalizeLabel(pill.textContent || "") === normalizedFilter);
      });
      container.querySelectorAll<HTMLElement>(".blog-card").forEach((card) => {
        const cardText = normalizeLabel(card.textContent || "");
        card.hidden = normalizedFilter !== "all" && !cardText.includes(normalizedFilter);
      });
    };

    const applyUpdatesFilter = () => {
      const search = normalizeLabel(container.querySelector<HTMLInputElement>(".wn-search-input")?.value || "");
      const activeFilters = Array.from(container.querySelectorAll<HTMLElement>(".wn-filter-list li.active a"))
        .map((anchor) => normalizeLabel(anchor.dataset.filter || anchor.textContent || ""))
        .filter((filter) => !filter.startsWith("all "));

      container.querySelectorAll<HTMLElement>(".wn-update-card-wrapper").forEach((card) => {
        const text = normalizeLabel(card.textContent || "");
        card.hidden = Boolean(search && !text.includes(search)) || activeFilters.some((filter) => !text.includes(filter.replace("updates", "").trim()));
      });
    };

    const handleClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.defaultPrevented || target?.closest("[data-static-content]")) return;
      const staticRouteButton = target?.closest<HTMLElement>("[data-static-route]");
      if (staticRouteButton?.dataset.staticRoute) {
        event.preventDefault();
        navigate(staticRouteButton.dataset.staticRoute);
        return;
      }

      const staticAction = target?.closest<HTMLElement>("[data-static-action]");
      if (staticAction?.dataset.staticAction === "blog-filter") {
        event.preventDefault();
        applyBlogFilter(staticAction.dataset.filter || "all");
        return;
      }

      if (staticAction?.dataset.staticAction === "updates-filter") {
        event.preventDefault();
        const item = staticAction.closest("li");
        const list = item?.parentElement;
        list?.querySelectorAll("li").forEach((entry) => entry.classList.remove("active"));
        item?.classList.add("active");
        applyUpdatesFilter();
        return;
      }

      if (staticAction?.dataset.staticAction === "updates-load-more") {
        event.preventDefault();
        staticAction.textContent = "All updates are shown";
        staticAction.setAttribute("disabled", "");
        return;
      }

      if (staticAction?.dataset.staticAction === "share") {
        event.preventDefault();
        const shareUrl = window.location.href;
        const shareTitle = window.document.title;
        if (navigator.share) {
          void navigator.share({ title: shareTitle, url: shareUrl }).catch(() => undefined);
        } else {
          void navigator.clipboard?.writeText(shareUrl);
          staticAction.setAttribute("title", "Article link copied");
        }
        return;
      }

      const heroDemoButton = target?.closest(".getfreedmobile, [data-testid='landing-demo-cta']");

      if (heroDemoButton) {
        event.preventDefault();
        navigate("/roofing/get-demo");
        return;
      }

      const demoButton = target?.closest(".btn-getdemo");

      if (demoButton && /demo/i.test(demoButton.textContent || "")) {
        event.preventDefault();
        navigate("/roofing/get-demo");
        return;
      }

      const anchor = target?.closest("a");
      const href = anchor?.getAttribute("href");
      if (!anchor || !href) return;

      const label = anchor.textContent ?? undefined;
      const appRoute = getRouteForHref(href, label);

      if (appRoute) {
        event.preventDefault();
        navigate(appRoute);
        return;
      }

      if (href === "#") {
        event.preventDefault();
        return;
      }

      if (href.startsWith("#")) {
        const targetElement = container.querySelector(href);

        if (targetElement) {
          event.preventDefault();
          targetElement.scrollIntoView({ behavior: "smooth", block: "start" });
        } else {
          event.preventDefault();
          navigate(`/${href}`);
        }
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const hamburger = target?.closest<HTMLElement>(".hamburger[role='button']");
      if (hamburger && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        hamburger.click();
        hamburger.setAttribute("aria-expanded", hamburger.classList.contains("active") ? "true" : "false");
      }
    };

    const handleInput = (event: Event) => {
      const target = event.target as HTMLInputElement | null;
      if (target?.classList.contains("wn-search-input")) applyUpdatesFilter();
      if (target?.closest("#publicContactForm")) {
        target.setCustomValidity("");
        if (target.name === "message") {
          const counter = container.querySelector(".cp-char-count");
          if (counter) counter.textContent = `${target.value.length}/500`;
        }
      }
    };

    const handleSubmit = async (event: SubmitEvent) => {
      const form = event.target as HTMLFormElement | null;
      if (!form?.matches("#publicContactForm")) return;
      event.preventDefault();
      if (form.dataset.submitting === "true") return;
      for (const name of ["firstName", "lastName", "message"]) {
        const field = form.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement | null;
        if (!field) continue;
        const minimum = name === "message" ? 5 : 1;
        field.setCustomValidity(field.value.trim().length < minimum
          ? (name === "message" ? "Please enter a message of at least 5 characters." : "Please enter your name.")
          : "");
      }
      if (!form.reportValidity()) return;

      const submit = form.querySelector<HTMLButtonElement>("button[type='submit']");
      const payload = Object.fromEntries(Array.from(new FormData(form).entries(), ([key, value]) => [key, typeof value === "string" ? value.trim() : value]));
      form.dataset.submitting = "true";
      submit?.setAttribute("disabled", "");
      showInlineStatus("Sending your message...");

      try {
        const response = await fetch(buildApiUrl("/public/contact"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!response.ok) {
          const result = await response.json().catch(() => null);
          throw new Error(result?.error?.message || result?.message || (response.status === 429
            ? "Too many attempts. Please try again later or email support@zodo.ca."
            : "We could not send your message. Please try again or email support@zodo.ca."));
        }
        form.reset();
        const counter = form.querySelector(".cp-char-count");
        if (counter) counter.textContent = "0/500";
        showInlineStatus("Thanks. Our team will contact you shortly.");
      } catch (error) {
        showInlineStatus(error instanceof Error ? error.message : "We could not send your message. Please try again or email support@zodo.ca.", true);
      } finally {
        delete form.dataset.submitting;
        submit?.removeAttribute("disabled");
      }
    };

    container.addEventListener("click", handleClick);
    container.addEventListener("keydown", handleKeyDown);
    container.addEventListener("input", handleInput);
    container.addEventListener("submit", handleSubmit);

    return () => {
      container.removeEventListener("click", handleClick);
      container.removeEventListener("keydown", handleKeyDown);
      container.removeEventListener("input", handleInput);
      container.removeEventListener("submit", handleSubmit);
    };
  }, [fileName, loadedFileName, navigate]);

  if (loadError?.fileName === fileName) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#F7F7FB] px-5 py-12">
        <section className="w-full max-w-lg rounded-md border border-[#E4E4EE] bg-white p-7 text-center shadow-sm">
          <img src="/assets/zodo-logo.png" alt="ZODO" className="mx-auto h-9 w-auto" />
          <h1 className="mt-6 text-2xl font-bold text-[#17172F]">We could not load this page</h1>
          <p className="mt-2 text-sm leading-6 text-[#62627A]">{loadError.message}</p>
          <button
            type="button"
            className="mt-6 rounded-md bg-[#6637F4] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#5528DC]"
            onClick={() => window.location.reload()}
          >
            Try again
          </button>
        </section>
      </main>
    );
  }

  if (loadedFileName !== fileName || !html) {
    return <AppLoadingScreen variant="public" label="Loading ZODO" />;
  }

  return (
    <>
      <div
        ref={containerRef}
        className={`static-landing-page ${bodyClass}`}
        dangerouslySetInnerHTML={{ __html: html }}
      />
      {contentSlot && createPortal(children, contentSlot)}
    </>
  );
}
