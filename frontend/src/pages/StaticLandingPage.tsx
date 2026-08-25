import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

type StaticLandingPageProps = {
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
  "sign-in.html": "/sign-in.html",
  "./sign-in.html": "/sign-in.html",
};

const routeByLabel = new Map([
  ["privacy policy", "/privacy-policy"],
  ["terms of service", "/terms-of-service"],
]);

const isExternalUrl = (value: string) => /^(https?:|mailto:|tel:|data:|blob:)/i.test(value);

const toLandingAssetUrl = (value: string) => {
  if (!value || value.startsWith("/") || value.startsWith("#") || isExternalUrl(value)) {
    return value;
  }

  return `${LANDING_BASE_PATH}${value.replace(/^\.\//, "")}`;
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
    trimmedHref === "/privacy-policy" ||
    trimmedHref === "/terms-of-service"
  ) {
    return trimmedHref;
  }

  if (trimmedHref === "#" && label) {
    return routeByLabel.get(label.trim().toLowerCase()) ?? null;
  }

  return null;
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

  document.querySelectorAll<HTMLAnchorElement>("a[href]").forEach((anchor) => {
    const href = anchor.getAttribute("href");
    if (!href || isExternalUrl(href) || href.startsWith("#") || href.startsWith("/")) {
      return;
    }

    const route = getRouteForHref(href);
    anchor.setAttribute("href", route ?? toLandingAssetUrl(href));
  });
};

const collectHeadElements = (document: Document) => {
  const selectors = [
    'link[rel="stylesheet"]',
    'link[rel="preconnect"]',
    'link[rel="icon"]',
  ];

  return selectors.flatMap((selector) =>
    Array.from(document.head.querySelectorAll<HTMLLinkElement | HTMLScriptElement>(selector)),
  );
};

const executeScripts = async (container: HTMLDivElement, scripts: StaticScript[]) => {
  for (const script of scripts) {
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

export default function StaticLandingPage({ fileName }: StaticLandingPageProps) {
  const navigate = useNavigate();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [html, setHtml] = useState("");
  const [scripts, setScripts] = useState<StaticScript[]>([]);
  const [bodyClass, setBodyClass] = useState("");

  useEffect(() => {
    let cancelled = false;
    const injectedHeadElements: HTMLElement[] = [];

    const loadPage = async () => {
      const response = await fetch(`${LANDING_BASE_PATH}${fileName}`);
      if (!response.ok) {
        throw new Error(`Unable to load landing page: ${fileName}`);
      }

      const markup = await response.text();
      const parsedDocument = new DOMParser().parseFromString(markup, "text/html");
      rewriteStaticDocument(parsedDocument);

      if (parsedDocument.title) {
        window.document.title = parsedDocument.title;
      }

      collectHeadElements(parsedDocument).forEach((element) => {
        const clonedElement = element.cloneNode(true) as HTMLElement;
        clonedElement.setAttribute("data-static-landing-head", fileName);
        window.document.head.appendChild(clonedElement);
        injectedHeadElements.push(clonedElement);
      });

      const scripts = [
        ...Array.from(parsedDocument.head.querySelectorAll("script")),
        ...Array.from(parsedDocument.body.querySelectorAll("script")),
      ].map((script) => ({
        attributes: Array.from(script.attributes).map((attribute) => [attribute.name, attribute.value] as [string, string]),
        content: script.textContent ?? "",
      }));
      parsedDocument.body.querySelectorAll("script").forEach((script) => script.remove());

      if (!cancelled) {
        setHtml(parsedDocument.body.innerHTML);
        setScripts(scripts);
        setBodyClass(parsedDocument.body.className || "");
        window.scrollTo({ top: 0, left: 0 });
      }
    };

    void loadPage();

    return () => {
      cancelled = true;
      injectedHeadElements.forEach((element) => element.remove());
      window.document.body.style.overflow = "";
    };
  }, [fileName]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !html || scripts.length === 0) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (!cancelled) {
        void executeScripts(container, scripts);
      }
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      container.querySelectorAll("script").forEach((script) => script.remove());
    };
  }, [fileName, html, scripts]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const publicDemoButton = target?.closest(".getfreedmobile, [data-testid='landing-demo-cta']");

      if (publicDemoButton) {
        event.preventDefault();
        navigate("/demo");
        return;
      }

      const demoButton = target?.closest(".btn-getdemo");

      if (demoButton) {
        event.preventDefault();
        navigate("/contact");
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

    container.addEventListener("click", handleClick);

    return () => {
      container.removeEventListener("click", handleClick);
    };
  }, [navigate]);

  return (
    <div
      ref={containerRef}
      className={`static-landing-page ${bodyClass}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
