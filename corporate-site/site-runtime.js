(() => {
  "use strict";

  const CRM_ORIGIN = "https://roofing.zodo.ca";
  const API_ORIGIN = "https://api.zodo.ca";
  const disabledIndustries = new Set(["real estate crm", "clinic crm", "automotive crm", "interior design crm", "education crm"]);
  const industryRoutes = new Map([
    ["sales crm", "https://sales.zodo.ca"],
    ["roofing crm", "https://roofing.zodo.ca"],
    ["recruiter crm", "https://talentconnectors.ca"],
  ]);
  const labelRoutes = new Map([
    ["about us", "/about"],
    ["contact", "/contact"],
    ["contact us", "/contact"],
    ["what's new", "/whats-new"],
    ["blog", "/blog"],
    ["product", "/product"],
    ["solutions", "/#solutions"],
    ["view all solutions", "/#solutions"],
    ["view all solutions we offer", "/#solutions"],
    ["integrations", "/#integrations"],
    ["automation", "/#automation"],
    ["price", "/pricing"],
    ["pricing", "/pricing"],
    ["privacy policy", "/privacy-policy"],
    ["terms of service", "/terms-of-service"],
    ["careers", "/contact?intent=careers"],
    ["view all industries", "/#solutions"],
    ["all industries", "/#solutions"],
  ]);

  const normalize = (value = "") => value
    .replace(/[→←↑↓✓]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

  const setStatus = (form, message, isError = false) => {
    let status = form.querySelector("[data-form-status]");
    if (!status) {
      status = document.createElement("p");
      status.dataset.formStatus = "true";
      status.setAttribute("role", "status");
      status.setAttribute("aria-live", "polite");
      form.append(status);
    }
    status.textContent = message;
    status.style.marginTop = "12px";
    status.style.color = isError ? "#b91c1c" : "#047857";
    status.style.fontWeight = "600";
  };

  const postContact = async (form, payload) => {
    const submit = form.querySelector('button[type="submit"]');
    if (submit) submit.disabled = true;
    setStatus(form, "Sending...");
    try {
      const response = await fetch(`${API_ORIGIN}/api/v1/public/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error("Contact request failed");
      form.reset();
      setStatus(form, "Thanks. Our team will contact you shortly.");
    } catch {
      setStatus(form, "We could not send the form. Please email support@zodo.ca.", true);
    } finally {
      if (submit) submit.disabled = false;
    }
  };

  const addHoneypot = (form) => {
    if (form.elements.website) return;
    const field = document.createElement("input");
    field.type = "text";
    field.name = "website";
    field.tabIndex = -1;
    field.autocomplete = "off";
    field.setAttribute("aria-hidden", "true");
    field.style.position = "absolute";
    field.style.left = "-10000px";
    field.style.width = "1px";
    field.style.height = "1px";
    form.prepend(field);
  };

  const wireContactForm = () => {
    const form = document.querySelector(".cp-form");
    if (!form) return;
    const fields = form.querySelectorAll("input, select, textarea");
    const names = ["firstName", "lastName", "email", "phone", "company", "topic", "message", "consent"];
    fields.forEach((field, index) => {
      if (!field.name) field.name = names[index] || `field${index + 1}`;
    });
    addHoneypot(form);
    form.addEventListener("submit", (event) => {
      event.stopImmediatePropagation();
      event.preventDefault();
      if (!form.reportValidity()) return;
      const data = Object.fromEntries(new FormData(form).entries());
      void postContact(form, {
        firstName: String(data.firstName || ""),
        lastName: String(data.lastName || ""),
        email: String(data.email || ""),
        phone: String(data.phone || ""),
        company: String(data.company || ""),
        topic: String(data.topic || "other"),
        message: String(data.message || ""),
        consent: data.consent || true,
        website: String(data.website || ""),
      });
    }, { capture: true });
  };

  const wireDemoForm = () => {
    const form = document.querySelector("#bookDemoForm");
    if (!form) return;
    addHoneypot(form);
    form.addEventListener("submit", (event) => {
      event.stopImmediatePropagation();
      event.preventDefault();
      if (!form.reportValidity()) return;
      const data = Object.fromEntries(new FormData(form).entries());
      const fullName = String(data.fullname || "ZODO Visitor").trim().split(/\s+/);
      const message = [
        "Demo request",
        `Role: ${data.role || "Not provided"}`,
        `Interest: ${data.interest || "General ZODO"}`,
        `Preferred date: ${data.date || "Not provided"}`,
        `Preferred time: ${data.time || "Not provided"}`,
        `Source: ${data.source || "Not provided"}`,
        `Notes: ${data.notes || "Please contact me to arrange a demo."}`,
      ].join("\n");
      void postContact(form, {
        firstName: fullName.shift() || "ZODO",
        lastName: fullName.join(" ") || "Visitor",
        email: String(data.email || ""),
        phone: String(data.phone || ""),
        company: String(data.company || ""),
        topic: "sales",
        message: message.slice(0, 500),
        consent: true,
        website: String(data.website || ""),
      });
    }, { capture: true });
  };

  const wireNewsletter = () => {
    document.querySelectorAll(".blog-nl-form").forEach((form) => {
      addHoneypot(form);
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        if (!form.reportValidity()) return;
        const data = Object.fromEntries(new FormData(form).entries());
        const email = String(data.email || form.querySelector('input[type="email"]')?.value || "");
        void postContact(form, {
          firstName: "Newsletter",
          lastName: "Subscriber",
          email,
          phone: "",
          company: "",
          topic: "other",
          message: "Please subscribe me to ZODO product and business updates.",
          consent: true,
          website: String(data.website || ""),
        });
      });
    });
  };

  const disableLink = (anchor, label) => {
    anchor.removeAttribute("href");
    anchor.setAttribute("aria-disabled", "true");
    anchor.setAttribute("title", `${label || "This option"} is coming soon`);
    anchor.classList.add("zodo-link-disabled");
  };

  const prepareSections = () => {
    const sections = [
      [".section-solutions", "solutions"],
      [".section-features", "features"],
      [".section-integrations", "integrations"],
      [".section-how-it-works", "automation"],
      [".section-pricing", "pricing"],
    ];
    sections.forEach(([selector, id]) => {
      const section = document.querySelector(selector);
      if (section && !section.id) section.id = id;
    });
  };

  const prepareLinks = () => {
    document.querySelectorAll("a").forEach((anchor) => {
      const label = normalize(anchor.textContent);
      const cardText = normalize(anchor.closest("[data-panel], .mobile-nav-card-item, .mobile-nav-card")?.textContent || "");
      const industry = [...disabledIndustries, ...industryRoutes.keys()].find((name) => label.includes(name) || cardText.includes(name));

      if (anchor.classList.contains("nav-link--dropdown")) {
        if (document.querySelector("#industriesMegaMenu")) {
          anchor.removeAttribute("href");
          anchor.setAttribute("role", "button");
          anchor.tabIndex = 0;
        } else {
          anchor.href = "/#solutions";
          anchor.removeAttribute("aria-haspopup");
          anchor.removeAttribute("aria-expanded");
        }
        return;
      }

      if (industry && disabledIndustries.has(industry)) {
        disableLink(anchor, industry.replace(/\b\w/g, (letter) => letter.toUpperCase()));
        return;
      }

      if (industry && industryRoutes.has(industry) && (anchor.getAttribute("href") === "#" || anchor.classList.contains("industry-preview-btn"))) {
        anchor.href = industryRoutes.get(industry);
        return;
      }

      if (anchor.getAttribute("href") !== "#") return;

      const route = labelRoutes.get(label);
      if (route) {
        anchor.href = route;
        return;
      }

      if (anchor.classList.contains("pc-learn")) {
        anchor.href = "/product";
        return;
      }
      if (anchor.classList.contains("cp-method-link") && label.includes("chat")) {
        anchor.href = "mailto:support@zodo.ca?subject=ZODO%20support%20request";
        return;
      }
      if (anchor.classList.contains("forgot-link")) {
        anchor.href = `${CRM_ORIGIN}/forgot-password`;
        return;
      }
      if (anchor.classList.contains("blog-details-share-btn")) {
        anchor.href = location.href;
        anchor.dataset.shareLink = "true";
        return;
      }
      if (anchor.closest(".blog-pagination, .blog-categories, .blog-sidebar-categories, .wn-filter-list")) {
        anchor.removeAttribute("href");
        anchor.setAttribute("role", "button");
        anchor.tabIndex = 0;
        return;
      }

      disableLink(anchor, label);
    });
  };

  const markComingSoon = () => {
    document.querySelectorAll(".industry-list-item, .mobile-nav-card-item").forEach((item) => {
      const label = normalize(item.textContent);
      const industry = [...disabledIndustries].find((name) => label.includes(name));
      if (!industry || item.querySelector(".zodo-coming-soon")) return;
      const badge = document.createElement("span");
      badge.className = "zodo-coming-soon";
      badge.textContent = "Coming soon";
      item.append(badge);
      item.classList.add("is-coming-soon");
    });
  };

  const createMobileMenu = () => {
    const overlay = document.createElement("div");
    overlay.id = "zodoMobileMenu";
    overlay.className = "zodo-mobile-menu";
    overlay.setAttribute("aria-hidden", "true");
    overlay.innerHTML = `
      <div class="zodo-mobile-menu__panel" role="dialog" aria-modal="true" aria-label="Main navigation">
        <div class="zodo-mobile-menu__top">
          <a class="zodo-mobile-menu__brand" href="/" aria-label="ZODO home">
            <img src="/assets/zodofavicon512by512.svg" alt="ZODO">
          </a>
          <button class="zodo-mobile-menu__close" type="button" aria-label="Close menu">&times;</button>
        </div>
        <nav class="zodo-mobile-menu__links" aria-label="Mobile navigation">
          <a href="/product">Product</a>
          <a href="/whats-new">What's New</a>
          <a href="/contact">Contact Us</a>
          <a href="/#solutions">Industries</a>
        </nav>
        <div class="zodo-mobile-menu__actions">
          <a class="zodo-mobile-menu__demo" href="/book-demo">Get demo</a>
        </div>
      </div>`;
    document.body.append(overlay);
    return overlay;
  };

  const wireMobileNavigation = () => {
    const toggle = document.querySelector(".hamburger");
    if (!toggle) return;
    document.querySelector("#mobileNavOverlay")?.remove();
    const overlay = createMobileMenu();
    const close = overlay.querySelector(".mobile-nav-close, .zodo-mobile-menu__close");

    toggle.setAttribute("role", "button");
    toggle.setAttribute("aria-label", "Open menu");
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-controls", overlay.id);

    const setOpen = (open) => {
      overlay.classList.toggle("active", open);
      overlay.setAttribute("aria-hidden", String(!open));
      toggle.setAttribute("aria-expanded", String(open));
      document.documentElement.classList.toggle("zodo-menu-open", open);
      if (open) close?.focus();
      else toggle.focus();
    };

    toggle.addEventListener("click", () => setOpen(true));
    close?.addEventListener("click", () => setOpen(false));
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay || event.target.closest("a")) setOpen(false);
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && overlay.classList.contains("active")) setOpen(false);
    });
  };

  const wireGlobalActions = () => {
    document.addEventListener("click", (event) => {
      const origin = event.target instanceof Element ? event.target : null;
      const target = origin?.closest("button, a");
      if (!target) return;

      if (target.matches(".btn-getdemo, .getfreedmobile, .bd-cta-btn")) {
        event.preventDefault();
        location.href = "/book-demo";
        return;
      }
      if (target.matches(".btn-getstarted, .btn-start-trial, .cp-cta-btn")) {
        event.preventDefault();
        location.href = `${CRM_ORIGIN}/signup`;
        return;
      }
      if (target.dataset.shareLink) {
        event.preventDefault();
        if (navigator.share) void navigator.share({ title: document.title, url: location.href }).catch(() => {});
        else void navigator.clipboard?.writeText(location.href);
      }
    });
  };

  const improveImages = () => {
    document.querySelectorAll("img").forEach((image, index) => {
      image.decoding = "async";
      if (index > 4 && !image.closest(".section-hero, .nav-logo, .pp-hero, .cp-hero")) image.loading = "lazy";
    });
  };

  prepareSections();
  markComingSoon();
  prepareLinks();
  wireContactForm();
  wireDemoForm();
  wireNewsletter();
  wireMobileNavigation();
  wireGlobalActions();
  improveImages();
})();
