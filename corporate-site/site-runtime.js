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

  const requestJson = async (url, options = {}) => {
    const headers = { ...(options.headers || {}) };
    if (options.body) headers["Content-Type"] = "application/json";
    const response = await fetch(url, {
      ...options,
      headers,
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(payload.message || "The request could not be completed.");
      error.code = payload.code;
      throw error;
    }
    return payload.data;
  };

  const honeypotValue = (form) => String(
    form.querySelector("[data-zodo-honeypot]")?.value || "",
  );

  const addHoneypot = (form) => {
    if (form.querySelector("[data-zodo-honeypot]")) return;
    const field = document.createElement("input");
    field.type = "text";
    field.tabIndex = -1;
    field.autocomplete = "off";
    field.dataset.zodoHoneypot = "true";
    field.setAttribute("aria-hidden", "true");
    field.setAttribute("data-1p-ignore", "true");
    field.setAttribute("data-lpignore", "true");
    field.setAttribute("data-bwignore", "true");
    field.setAttribute("data-form-type", "other");
    field.style.position = "absolute";
    field.style.left = "-10000px";
    field.style.width = "1px";
    field.style.height = "1px";
    form.prepend(field);

    const clearAccidentalAutofill = (event) => {
      if (event.isTrusted && event.target !== field) field.value = "";
    };
    form.addEventListener("pointerdown", clearAccidentalAutofill, true);
    form.addEventListener("keydown", clearAccidentalAutofill, true);
    form.addEventListener("input", clearAccidentalAutofill, true);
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
        website: honeypotValue(form),
      });
    }, { capture: true });
  };

  const wireDemoForm = () => {
    const form = document.querySelector("#bookDemoForm");
    if (!form) return;

    const scheduleStep = document.querySelector("#demoScheduleStep");
    const confirmedStep = document.querySelector("#demoConfirmedStep");
    const slotsContainer = document.querySelector("#demoSlots");
    const timezoneSelect = document.querySelector("#demoTimezone");
    const confirmButton = document.querySelector("#confirmDemoSlot");
    const retryButton = document.querySelector("#retryDemoSlots");
    const submitButton = form.querySelector('#submitBtn');
    const phoneInput = form.querySelector('input[name="phone"]');
    const smsConsentInput = form.querySelector('input[name="smsConsent"]');
    const whatsappConsentInput = form.querySelector('input[name="whatsappConsent"]');
    const progressSteps = [...document.querySelectorAll("[data-demo-progress]")];
    let requestToken = "";
    let selectedSlot = null;
    let availableSlots = [];

    const detectedTimezone = (() => {
      try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Toronto";
      } catch {
        return "America/Toronto";
      }
    })();

    const timezoneLabels = new Map([
      ["America/Toronto", "Eastern Time (Toronto)"],
      ["America/Vancouver", "Pacific Time (Vancouver)"],
      ["America/Edmonton", "Mountain Time (Edmonton)"],
      ["America/Winnipeg", "Central Time (Winnipeg)"],
      ["America/Halifax", "Atlantic Time (Halifax)"],
      ["America/St_Johns", "Newfoundland Time"],
      ["America/New_York", "Eastern Time (New York)"],
      ["America/Chicago", "Central Time (Chicago)"],
      ["America/Denver", "Mountain Time (Denver)"],
      ["America/Los_Angeles", "Pacific Time (Los Angeles)"],
      ["Europe/London", "London"],
      ["Asia/Kolkata", "India Standard Time"],
      ["Australia/Sydney", "Sydney"],
      ["UTC", "UTC"],
    ]);

    if (!timezoneLabels.has(detectedTimezone)) {
      timezoneLabels.set(detectedTimezone, detectedTimezone.replaceAll("_", " "));
    }
    if (timezoneSelect) {
      [...timezoneLabels].forEach(([value, label]) => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = label;
        option.selected = value === detectedTimezone;
        timezoneSelect.append(option);
      });
    }

    const setProgress = (step) => {
      const order = ["details", "schedule", "confirmed"];
      const current = order.indexOf(step);
      progressSteps.forEach((element) => {
        const index = order.indexOf(element.dataset.demoProgress);
        element.classList.toggle("is-active", index === current);
        element.classList.toggle("is-complete", index < current);
      });
    };

    const showStep = (step) => {
      form.hidden = step !== "details";
      if (scheduleStep) scheduleStep.hidden = step !== "schedule";
      if (confirmedStep) confirmedStep.hidden = step !== "confirmed";
      setProgress(step);
      const active = step === "details" ? form : step === "schedule" ? scheduleStep : confirmedStep;
      active?.querySelector("h2")?.focus?.({ preventScroll: true });
    };

    const formatMeeting = (iso, options) => new Intl.DateTimeFormat(undefined, {
      timeZone: timezoneSelect?.value || detectedTimezone,
      ...options,
    }).format(new Date(iso));

    const renderSlots = () => {
      if (!slotsContainer) return;
      selectedSlot = null;
      if (confirmButton) confirmButton.disabled = true;
      slotsContainer.replaceChildren();

      if (!availableSlots.length) {
        const empty = document.createElement("div");
        empty.className = "bd-slots-empty";
        empty.innerHTML = "<strong>No times are currently available.</strong><span>Please refresh shortly or email support@zodo.ca.</span>";
        slotsContainer.append(empty);
        if (retryButton) retryButton.hidden = false;
        return;
      }

      const groups = new Map();
      availableSlots.forEach((slot) => {
        const groupKey = formatMeeting(slot.start, { year: "numeric", month: "2-digit", day: "2-digit" });
        if (!groups.has(groupKey)) groups.set(groupKey, []);
        groups.get(groupKey).push(slot);
      });

      groups.forEach((slots) => {
        const day = document.createElement("section");
        day.className = "bd-slot-day";
        const heading = document.createElement("h3");
        heading.textContent = formatMeeting(slots[0].start, { weekday: "long", month: "short", day: "numeric" });
        const grid = document.createElement("div");
        grid.className = "bd-slot-grid";

        slots.forEach((slot) => {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "bd-slot-button";
          button.dataset.slotStart = slot.start;
          button.setAttribute("aria-pressed", "false");
          button.textContent = formatMeeting(slot.start, { hour: "numeric", minute: "2-digit" });
          button.addEventListener("click", () => {
            slotsContainer.querySelectorAll(".bd-slot-button").forEach((candidate) => {
              candidate.classList.remove("is-selected");
              candidate.setAttribute("aria-pressed", "false");
            });
            button.classList.add("is-selected");
            button.setAttribute("aria-pressed", "true");
            selectedSlot = slot;
            if (confirmButton) confirmButton.disabled = false;
          });
          grid.append(button);
        });

        day.append(heading, grid);
        slotsContainer.append(day);
      });
      if (retryButton) retryButton.hidden = true;
    };

    const loadAvailability = async () => {
      if (!slotsContainer) return;
      slotsContainer.innerHTML = '<div class="bd-slots-loading"><span class="bd-spinner" aria-hidden="true"></span> Finding available times...</div>';
      if (retryButton) retryButton.hidden = true;
      try {
        const availability = await requestJson(`${API_ORIGIN}/api/v1/public/demo-requests/availability`);
        availableSlots = availability?.slots || [];
        renderSlots();
      } catch (error) {
        slotsContainer.innerHTML = `<div class="bd-slots-empty"><strong>We could not load available times.</strong><span>${error.message}</span></div>`;
        if (retryButton) retryButton.hidden = false;
      }
    };

    const updateUrlWithToken = (token) => {
      const url = new URL(location.href);
      url.searchParams.set("request", token);
      history.replaceState(null, "", `${url.pathname}${url.search}`);
    };

    const showSchedule = async (summary) => {
      requestToken = summary.requestToken;
      updateUrlWithToken(requestToken);
      showStep("schedule");
      await loadAvailability();
    };

    const showConfirmed = (summary) => {
      requestToken = summary.requestToken;
      updateUrlWithToken(requestToken);
      const product = document.querySelector("#demoConfirmedProduct");
      const time = document.querySelector("#demoConfirmedTime");
      const location = document.querySelector("#demoConfirmedLocation");
      const calendar = document.querySelector("#demoCalendarLink");
      const deliveryMessage = document.querySelector("#demoConfirmedDelivery");
      if (product) product.textContent = `${summary.interestLabel || "ZODO CRM"} demo`;
      if (time && summary.scheduledStart) {
        time.textContent = formatMeeting(summary.scheduledStart, {
          weekday: "long",
          month: "long",
          day: "numeric",
          year: "numeric",
          hour: "numeric",
          minute: "2-digit",
          timeZoneName: "short",
        });
      }
      if (location) location.textContent = summary.meetingLocation || "Online video call";
      if (calendar && summary.calendarUrl) calendar.href = summary.calendarUrl;
      if (deliveryMessage) {
        const smsSent = summary.smsDelivery?.sent;
        const whatsappSent = summary.whatsappDelivery?.sent;
        const smsDelayed = summary.smsDelivery?.eligible && !smsSent;
        const whatsappDelayed = summary.whatsappDelivery?.eligible && !whatsappSent;

        if (smsSent && whatsappSent) {
          deliveryMessage.textContent = "We sent the meeting details by email, text message, and WhatsApp.";
        } else if (whatsappSent) {
          deliveryMessage.textContent = "We sent the meeting details by email and WhatsApp.";
        } else if (smsSent) {
          deliveryMessage.textContent = "We sent the meeting details by email and a ZODO confirmation text to your phone.";
        } else if (smsDelayed || whatsappDelayed) {
          const channel = smsDelayed && whatsappDelayed
            ? "text and WhatsApp confirmations are"
            : smsDelayed
              ? "text confirmation is"
              : "WhatsApp confirmation is";
          deliveryMessage.textContent = `We sent the meeting details by email. Your ${channel} temporarily delayed.`;
        }
      }
      showStep("confirmed");

      if (summary.emailDelivery && !summary.emailDelivery.visitor && confirmedStep) {
        setStatus(confirmedStep, "Your meeting is reserved, but the confirmation email is delayed. Please keep this page or add the event to your calendar.", true);
      }
    };

    const validateMessagingConsent = () => {
      if (!phoneInput) return;
      phoneInput.setCustomValidity(
        (smsConsentInput?.checked || whatsappConsentInput?.checked) && !phoneInput.value.trim()
          ? "Enter a phone number to receive the requested confirmation and reminders."
          : "",
      );
    };
    phoneInput?.addEventListener("input", validateMessagingConsent);
    smsConsentInput?.addEventListener("change", validateMessagingConsent);
    whatsappConsentInput?.addEventListener("change", validateMessagingConsent);

    addHoneypot(form);
    form.addEventListener("submit", (event) => {
      event.stopImmediatePropagation();
      event.preventDefault();
      validateMessagingConsent();
      if (!form.reportValidity()) return;
      const data = Object.fromEntries(new FormData(form).entries());
      const query = new URLSearchParams(location.search);
      const rawPhone = String(data.phone || "").trim();
      const callingCode = form.querySelector(".bd-country-code")?.textContent?.trim() || "+1";
      const phone = rawPhone && !rawPhone.startsWith("+") ? `${callingCode} ${rawPhone}` : rawPhone;
      const payload = {
        firstName: String(data.firstName || ""),
        lastName: String(data.lastName || ""),
        email: String(data.email || ""),
        phone,
        company: String(data.company || ""),
        role: String(data.role || ""),
        teamSize: String(data.teamSize || ""),
        interest: String(data.interest || "roofing"),
        source: String(data.source || ""),
        notes: String(data.notes || ""),
        timezone: timezoneSelect?.value || detectedTimezone,
        contactConsent: data.contactConsent === "on",
        marketingConsent: data.marketingConsent === "on",
        smsConsent: data.smsConsent === "on",
        whatsappConsent: data.whatsappConsent === "on",
        sourcePage: `${location.origin}${location.pathname}`,
        utmSource: query.get("utm_source") || "",
        utmMedium: query.get("utm_medium") || "",
        utmCampaign: query.get("utm_campaign") || "",
        website: honeypotValue(form),
      };

      if (submitButton) {
        submitButton.disabled = true;
        submitButton.innerHTML = '<span>Saving your details...</span><i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i>';
      }
      setStatus(form, "Saving your demo request...");

      void requestJson(`${API_ORIGIN}/api/v1/public/demo-requests`, {
        method: "POST",
        body: JSON.stringify(payload),
      }).then((summary) => {
        if (!summary?.requestToken) throw new Error("The scheduling link was not returned. Please try again.");
        return showSchedule(summary);
      }).catch((error) => {
        setStatus(form, error.message || "We could not save your request. Please email support@zodo.ca.", true);
      }).finally(() => {
        if (submitButton) {
          submitButton.disabled = false;
          submitButton.innerHTML = '<span>Continue to scheduling</span><i class="fa-solid fa-arrow-right" aria-hidden="true"></i>';
        }
      });
    }, { capture: true });

    timezoneSelect?.addEventListener("change", renderSlots);
    retryButton?.addEventListener("click", () => void loadAvailability());
    confirmButton?.addEventListener("click", () => {
      if (!requestToken || !selectedSlot) return;
      confirmButton.disabled = true;
      confirmButton.innerHTML = '<span>Reserving your time...</span><i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i>';
      setStatus(scheduleStep, "Confirming your meeting...");
      void requestJson(`${API_ORIGIN}/api/v1/public/demo-requests/${encodeURIComponent(requestToken)}/schedule`, {
        method: "POST",
        body: JSON.stringify({
          slotStart: selectedSlot.start,
          timezone: timezoneSelect?.value || detectedTimezone,
        }),
      }).then(showConfirmed).catch((error) => {
        setStatus(scheduleStep, error.message || "We could not reserve that time. Please choose another slot.", true);
        if (error.code === "DEMO_SLOT_UNAVAILABLE") void loadAvailability();
      }).finally(() => {
        confirmButton.disabled = !selectedSlot;
        confirmButton.innerHTML = '<span>Confirm this time</span><i class="fa-regular fa-calendar-check" aria-hidden="true"></i>';
      });
    });

    const existingToken = new URLSearchParams(location.search).get("request");
    if (existingToken) {
      setStatus(form, "Opening your saved demo request...");
      void requestJson(`${API_ORIGIN}/api/v1/public/demo-requests/${encodeURIComponent(existingToken)}`)
        .then((summary) => {
          if (summary.status === "SCHEDULED") showConfirmed(summary);
          else void showSchedule(summary);
        })
        .catch(() => {
          setStatus(form, "That scheduling link is invalid or has expired. Please submit a new request.", true);
          history.replaceState(null, "", location.pathname);
        });
    }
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
          website: honeypotValue(form),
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
