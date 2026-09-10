import assert from "node:assert/strict";
import { chromium } from "../frontend/node_modules/playwright/index.mjs";

const baseUrl = process.env.CORPORATE_SITE_URL || "http://127.0.0.1:8765";
const whatsappEnabled = process.env.ZODO_WHATSAPP_ENABLED === "true";
const routes = [
  ["/", "ZODO - Think, plan, and track all in one place"],
  ["/product/", "Product - ZODO"],
  ["/whats-new/", "What's New - ZODO"],
  ["/contact/", "Contact Us - ZODO"],
  ["/about/", "About Us - ZODO"],
  ["/blog/", "ZODO Blog"],
  ["/blog/roofing-crm/", "How Roofing CRM Helps Contractors Close More Deals - ZODO"],
  ["/pricing/", "Pricing - ZODO"],
  ["/book-demo/", "Book a Demo - ZODO"],
  ["/privacy-policy/", "Privacy Policy - ZODO"],
  ["/terms-of-service/", "Terms of Service - ZODO"],
];

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const pageErrors = [];
const missingLocalAssets = [];
const expectedNavLabels = ["Product", "What's New", "Contact Us", "Industries"];
const expectedMobileNavLabels = ["Get demo", "Product", "What's New", "Contact Us"];
const textLabels = (locator) => locator.evaluateAll((nodes) => nodes.map((node) => node.textContent.replace(/\s+/g, " ").trim()));

const assertHeroCorners = async () => {
  const layout = await page.evaluate(() => {
    const hero = document.querySelector(".section-hero").getBoundingClientRect();
    const copy = [...document.querySelectorAll(".hero-center-logo-card, .hero-title, .hero-sub, .hero-center .btn-cta")]
      .map((element) => element.getBoundingClientRect().toJSON());
    const groups = [".sticky-group", ".reminders-group", ".tasks-group-svg", ".integrations-svg-group"];
    return {
      hero: hero.toJSON(),
      copy,
      artwork: groups.map((selector) => {
        const group = document.querySelector(selector);
        const img = group.querySelector("img:not(.clock)");
        return { selector, rect: group.getBoundingClientRect().toJSON(), loaded: img.complete && img.naturalWidth > 0 };
      }),
    };
  });
  for (const [index, artwork] of layout.artwork.entries()) {
    const { rect } = artwork;
    assert.ok(artwork.loaded && rect.width > 0 && rect.height > 0, `${artwork.selector} is missing`);
    const horizontalEdge = index % 2 === 0 ? rect.left - layout.hero.left : rect.right - layout.hero.right;
    const verticalEdge = index < 2 ? rect.top - layout.hero.top : rect.bottom - layout.hero.bottom;
    assert.ok(Math.abs(horizontalEdge) <= 48, `${artwork.selector} has drifted from its horizontal corner`);
    assert.ok(Math.abs(verticalEdge) <= 48, `${artwork.selector} has drifted from its vertical corner`);
    for (const content of layout.copy) {
      assert.ok(
        rect.bottom <= content.top || rect.top >= content.bottom || rect.right <= content.left || rect.left >= content.right,
        `${artwork.selector} overlaps the hero content at ${page.viewportSize().width}px`,
      );
    }
  }
};

const assertMobileFeatureArtwork = async () => {
  const artwork = await page.locator(".feat-card-images > img, .feat-row2-cards > img").evaluateAll(async (images) => {
    await Promise.all(images.map((image) => image.decode()));
    return images.map((image) => {
      const card = image.closest(".feat-card, .feat-card2, .feat-row2-left");
      return {
        name: image.className,
        rect: image.getBoundingClientRect().toJSON(),
        frame: image.parentElement.getBoundingClientRect().toJSON(),
        card: card.getBoundingClientRect().toJSON(),
        text: card.querySelector(".feat-card-text, .feat-card-text2, .feat-row2-text").getBoundingClientRect().toJSON(),
      };
    });
  });
  assert.equal(artwork.length, 7, "A mobile feature illustration is missing");
  for (const image of artwork) {
    const { rect } = image;
    assert.ok(rect.width > 0 && rect.height > 0, `${image.name} is hidden`);
    for (const bounds of [image.frame, image.card]) {
      assert.ok(
        rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1 && rect.top >= bounds.top - 1 && rect.bottom <= bounds.bottom + 1,
        `${image.name} is clipped at ${page.viewportSize().width}px`,
      );
    }
    assert.ok(rect.bottom <= image.text.top || rect.top >= image.text.bottom, `${image.name} overlaps its feature description`);
  }
};

const assertSolutionsReadability = async () => {
  const layout = await page.locator(".solutions-features").evaluate((container) => ({
    width: container.clientWidth,
    scrollWidth: container.scrollWidth,
    items: [...container.querySelectorAll(".sol-feature")].map((item) => ({
      rect: item.getBoundingClientRect().toJSON(),
      icon: item.querySelector(".sol-icon").getBoundingClientRect().toJSON(),
      heading: item.querySelector("h3").getBoundingClientRect().toJSON(),
      paragraph: item.querySelector("p").getBoundingClientRect().toJSON(),
      fontSize: parseFloat(getComputedStyle(item.querySelector("p")).fontSize),
    })),
  }));
  assert.equal(layout.items.length, 3, "A solution benefit is missing");
  assert.ok(layout.scrollWidth <= layout.width + 1, "Solutions require horizontal scrolling");
  for (const [index, item] of layout.items.entries()) {
    assert.ok(item.fontSize >= 15, "Solution text is too small to read");
    assert.ok(item.icon.right <= item.heading.left && item.icon.right <= item.paragraph.left, "Solution icon overlaps its copy");
    assert.ok(item.heading.bottom <= item.paragraph.top, "Solution heading overlaps its description");
    assert.ok(item.paragraph.right <= item.rect.right + 1 && item.paragraph.bottom <= item.rect.bottom + 1, "Solution text is clipped");
    if (index > 0 && page.viewportSize().width <= 768) {
      assert.ok(item.rect.top >= layout.items[index - 1].rect.bottom, "Mobile solutions should be separate rows");
    }
  }
};

const assertCompactPricingBenefits = async () => {
  const layout = await page.locator(".pricing-benefits-sec").evaluate((section) => {
    const cards = [...section.querySelectorAll(".pricing-benefit-card")];
    return {
      section: section.getBoundingClientRect().toJSON(),
      columns: getComputedStyle(section.querySelector(".pricing-benefits-grid")).gridTemplateColumns.split(" ").length,
      cards: cards.map((card) => ({
        card: card.getBoundingClientRect().toJSON(),
        icon: card.querySelector(".pricing-benefit-icon").getBoundingClientRect().toJSON(),
        heading: card.querySelector("h4").getBoundingClientRect().toJSON(),
        description: card.querySelector("p").getBoundingClientRect().toJSON(),
      })),
    };
  });
  assert.equal(layout.cards.length, 4, "A pricing benefit is missing");
  assert.equal(layout.columns, 2, "Mobile pricing benefits should use two columns");
  assert.ok(
    layout.section.height <= 280,
    `Mobile pricing benefits are too tall (${layout.section.height}px at ${page.viewportSize().width}px)`,
  );
  for (const item of layout.cards) {
    assert.ok(item.icon.right <= item.heading.left, "A pricing benefit icon overlaps its heading");
    assert.ok(item.icon.right <= item.description.left, "A pricing benefit icon overlaps its description");
    assert.ok(item.heading.bottom <= item.description.top, "Pricing benefit copy overlaps");
    assert.ok(item.card.right <= layout.section.right && item.card.bottom <= layout.section.bottom, "A pricing benefit is clipped");
  }
};

page.on("pageerror", (error) => pageErrors.push(error.message));
page.on("response", (response) => {
  const url = new URL(response.url());
  if (url.origin === baseUrl && response.status() >= 400) {
    missingLocalAssets.push(`${response.status()} ${url.pathname}`);
  }
});

for (const [route, title] of routes) {
  const response = await page.goto(`${baseUrl}${route}`, { waitUntil: "domcontentloaded" });
  assert.equal(response?.status(), 200, `${route} did not return 200`);
  assert.equal(await page.title(), title, `${route} has the wrong title`);
  await page.waitForSelector('script[src^="/assets/site-runtime.js?v="]', { state: "attached" });
  assert.equal(await page.locator('link[rel="icon"][href="/favicon.png"]').count(), 1, `${route} is missing the production favicon`);
  assert.equal(await page.locator('a[href="#"]').count(), 0, `${route} contains an active placeholder link`);
  assert.equal(await page.locator('div.hamburger').count(), 0, `${route} has an inaccessible menu toggle`);
  assert.equal(await page.locator('button.hamburger[aria-label="Open menu"]').count(), 1, `${route} is missing its menu button`);
  assert.deepEqual(
    await textLabels(page.locator(".navbar .nav-links > a, .navbar .nav-links > .nav-item")),
    expectedNavLabels,
    `${route} has the wrong primary navigation`,
  );
  assert.equal(await page.locator(".navbar .nav-signin").count(), 0, `${route} still exposes Sign in in the navbar`);
  assert.equal(await page.locator(".navbar .btn-getdemo").count(), 1, `${route} is missing its Get demo action`);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 1440, `${route} overflows at desktop width`);
}

await page.goto(`${baseUrl}/`);
await page.getByRole("button", { name: "Get demo", exact: true }).click();
await page.waitForURL("**/book-demo/");
assert.equal(await page.title(), "Book a Demo - ZODO");

await page.goto(`${baseUrl}/`);
await page.getByRole("link", { name: "Product", exact: true }).click();
await page.waitForURL("**/product/");
assert.equal(await page.title(), "Product - ZODO");

await page.setViewportSize({ width: 1920, height: 1080 });
await page.goto(`${baseUrl}/`, { waitUntil: "domcontentloaded" });
const largeDesktopLayout = await page.evaluate(() => {
  const navLink = document.querySelector(".nav-links a");
  const hero = document.querySelector(".section-hero");
  const heroCenter = document.querySelector(".hero-center");
  const heroTitle = document.querySelector(".hero-title-dark");
  const extraPanel = document.querySelector(".hero-center-textai5");
  const titleRect = heroTitle.getBoundingClientRect();
  const centerRect = heroCenter.getBoundingClientRect();
  return {
    centerOffset: Math.abs((centerRect.left + centerRect.width / 2) - window.innerWidth / 2),
    extraPanelDisplay: getComputedStyle(extraPanel).display,
    heroBottom: hero.getBoundingClientRect().bottom,
    navFontSize: Number.parseFloat(getComputedStyle(navLink).fontSize),
    pageWidth: document.documentElement.scrollWidth,
    titleFontSize: Number.parseFloat(getComputedStyle(heroTitle).fontSize),
    titleLeft: titleRect.left,
    titleRight: titleRect.right,
    viewportHeight: window.innerHeight,
    viewportWidth: window.innerWidth,
  };
});
assert.ok(largeDesktopLayout.navFontSize <= 14, "The 24-inch navbar scale is too large");
assert.ok(largeDesktopLayout.titleFontSize <= 88, "The reference hero heading exceeds its desktop scale cap");
assert.equal(largeDesktopLayout.extraPanelDisplay, "none", "The non-reference hero panel is visible");
assert.ok(largeDesktopLayout.centerOffset <= 1, "The 24-inch hero is not centered");
assert.ok(largeDesktopLayout.titleLeft >= 0 && largeDesktopLayout.titleRight <= largeDesktopLayout.viewportWidth, "The hero title is clipped");
assert.ok(largeDesktopLayout.heroBottom <= largeDesktopLayout.viewportHeight, "The hero exceeds the first viewport");
assert.equal(largeDesktopLayout.pageWidth, largeDesktopLayout.viewportWidth, "Homepage overflows at 1920px");
assert.equal(await page.locator(".hero-integrations-svg").isVisible(), true, "The integrations roadmap artwork is hidden on desktop");
assert.equal(await page.locator(".hero-integration-roadmap-badge").innerText(), "PLANNED");

await page.goto(`${baseUrl}/product/`, { waitUntil: "domcontentloaded" });
assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 1920, "Product page overflows at 1920px");
assert.ok(
  await page.locator(".pp-hero-title").evaluate((title) => Number.parseFloat(getComputedStyle(title).fontSize) <= 52.1),
  "The 24-inch product heading scale is too large",
);

for (const viewport of [
  { width: 1920, height: 1080 },
  { width: 1440, height: 900 },
  { width: 1280, height: 900 },
  { width: 1024, height: 900 },
  { width: 820, height: 1180 },
  { width: 768, height: 1024 },
  { width: 430, height: 932 },
  { width: 390, height: 844 },
  { width: 375, height: 812 },
  { width: 360, height: 800 },
  { width: 320, height: 700 },
]) {
  await page.setViewportSize(viewport);
  for (const [route] of routes) {
    await page.goto(`${baseUrl}${route}`, { waitUntil: "domcontentloaded" });
    const layout = await page.evaluate(() => ({
      bodyWidth: document.body.scrollWidth,
      pageWidth: document.documentElement.scrollWidth,
      viewportWidth: window.innerWidth,
    }));
    assert.equal(layout.pageWidth, viewport.width, `${route} overflows at ${viewport.width}px`);
    assert.ok(layout.bodyWidth <= viewport.width, `${route} body overflows at ${viewport.width}px`);

    if (route === "/") {
      await assertHeroCorners();
      await assertSolutionsReadability();
      if (viewport.width <= 768) await assertMobileFeatureArtwork();
    }

    if (route === "/pricing/" && viewport.width <= 768) {
      await assertCompactPricingBenefits();
    }

    if (route !== "/") {
      const heading = page.locator("h1:visible").first();
      assert.equal(await heading.count(), 1, `${route} has no visible page title at ${viewport.width}px`);
      const headingLayout = await heading.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        return {
          fontSize: Number.parseFloat(getComputedStyle(element).fontSize),
          left: rect.left,
          right: rect.right,
        };
      });
      const maxTitleSize = viewport.width <= 768 ? 40.1 : 52.1;
      assert.ok(headingLayout.fontSize <= maxTitleSize, `${route} title is too large at ${viewport.width}px`);
      assert.ok(headingLayout.left >= -0.5, `${route} title is clipped on the left at ${viewport.width}px`);
      assert.ok(headingLayout.right <= viewport.width + 0.5, `${route} title is clipped on the right at ${viewport.width}px`);

      if (viewport.width === 390) {
        assert.ok(Math.abs(headingLayout.left - 16) <= 0.5, `${route} does not use the 16px mobile gutter`);
      }

      if (viewport.width === 768 && !["/product/", "/whats-new/"].includes(route)) {
        assert.ok(Math.abs(headingLayout.left - 24) <= 0.5, `${route} does not use the 24px tablet gutter`);
      }
    }
  }
}

await page.setViewportSize({ width: 390, height: 844 });
await page.goto(`${baseUrl}/`);
await assertHeroCorners();
const hamburger = await page.locator(".hamburger").evaluate((button) => ({
  rect: button.getBoundingClientRect().toJSON(),
  lines: [...button.querySelectorAll("span")].map((line) => line.getBoundingClientRect().toJSON()),
}));
assert.ok(hamburger.rect.width >= 44 && hamburger.rect.height >= 44, "Mobile menu tap target is too small");
assert.equal(hamburger.lines.length, 3);
assert.ok(hamburger.lines[1].top - hamburger.lines[0].bottom >= 4, "Hamburger lines are merged");
assert.ok(hamburger.lines[2].top - hamburger.lines[1].bottom >= 4, "Hamburger lines are merged");
await page.getByRole("button", { name: "Open menu" }).click();
assert.equal(await page.locator("#zodoMobileMenu.active").count(), 1, "Homepage mobile menu did not open");
assert.equal(await page.locator("#zodoMobileMenu").getAttribute("aria-hidden"), "false");
assert.deepEqual(
  await textLabels(page.locator("#zodoMobileMenu .zodo-mobile-menu__quick-links a, #zodoMobileMenu .zodo-mobile-menu__header-actions a")),
  expectedMobileNavLabels,
  "Homepage mobile navigation has the wrong items",
);
await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Close menu");
assert.equal(await page.getByRole("heading", { name: "All Industries" }).count(), 1, "Industry explorer title is missing");
assert.equal(await page.locator("[data-mobile-industry-card]").count(), 8, "Industry explorer has the wrong number of cards");
assert.equal(await page.locator("[data-mobile-industry-card].is-coming-soon").count(), 5, "Coming-soon industries are not marked consistently");
const mobileMenuLayout = await page.locator(".zodo-mobile-menu__panel").evaluate((panel) => {
  const rect = panel.getBoundingClientRect();
  return {
    bottom: rect.bottom,
    height: rect.height,
    htmlOverflow: getComputedStyle(document.documentElement).overflow,
    left: rect.left,
    width: rect.width,
  };
});
assert.equal(mobileMenuLayout.left, 0, "Mobile menu does not start at the viewport edge");
assert.equal(mobileMenuLayout.width, 390, "Mobile menu is not full width");
assert.equal(mobileMenuLayout.bottom, 844, "Mobile menu is not anchored to the viewport bottom");
assert.ok(mobileMenuLayout.height >= 790, "Mobile menu is shorter than the Roofing-style sheet");
assert.equal(mobileMenuLayout.htmlOverflow, "hidden", "Opening the menu does not lock page scrolling");
assert.equal(await page.locator(".section-hero").getAttribute("inert"), "", "The page behind the mobile dialog remains interactive");

await page.getByRole("searchbox", { name: "Search industries" }).fill("roofing");
assert.equal(await page.locator("[data-mobile-industry-card]:visible").count(), 1, "Industry search did not filter the cards");
assert.equal(await page.locator("[data-mobile-industry-card]:visible h3").innerText(), "Roofing CRM");
assert.equal(await page.getByRole("heading", { name: "Search results" }).count(), 1, "Search state title was not updated");

await page.getByRole("searchbox", { name: "Search industries" }).fill("");
await page.locator('[data-mobile-industry-tab="sales"]').click();
assert.equal(await page.locator("[data-mobile-industry-card]:visible").count(), 1, "Industry tab did not filter the cards");
assert.equal(await page.locator("[data-mobile-industry-card]:visible h3").innerText(), "Sales CRM");
assert.equal(await page.locator('[data-mobile-industry-tab="sales"]').getAttribute("aria-pressed"), "true");

await page.keyboard.press("Escape");
assert.equal(await page.locator("#zodoMobileMenu.active").count(), 0, "Homepage mobile menu did not close");
assert.equal(await page.getByRole("button", { name: "Open menu" }).evaluate((node) => node === document.activeElement), true);
assert.equal(await page.locator(".section-hero").getAttribute("inert"), null, "Closing the mobile dialog did not restore page interaction");
assert.notEqual(await page.evaluate(() => document.body.style.overflow), "hidden", "Closing the mobile dialog left the page scroll-locked");
await page.evaluate(() => window.scrollTo(0, 200));
await page.waitForFunction(() => window.scrollY > 0);

await page.goto(`${baseUrl}/contact/`);
await page.getByRole("button", { name: "Open menu" }).click();
assert.equal(await page.locator("#zodoMobileMenu.active").count(), 1, "Inner-page mobile menu did not open");
assert.deepEqual(
  await textLabels(page.locator("#zodoMobileMenu .zodo-mobile-menu__quick-links a, #zodoMobileMenu .zodo-mobile-menu__header-actions a")),
  expectedMobileNavLabels,
  "Inner-page mobile navigation has the wrong items",
);
await page.getByRole("button", { name: "Close menu" }).click();

await page.setViewportSize({ width: 768, height: 1024 });
await page.goto(`${baseUrl}/product/`);
await page.getByRole("button", { name: "Open menu" }).click();
await page.waitForFunction(() => {
  const panel = document.querySelector(".zodo-mobile-menu__panel");
  return panel && Math.abs(panel.getBoundingClientRect().bottom - window.innerHeight) < 1;
});
const tabletMenuLayout = await page.locator(".zodo-mobile-menu__panel").evaluate((panel) => {
  const rect = panel.getBoundingClientRect();
  return { bottom: rect.bottom, left: rect.left, right: rect.right, width: rect.width };
});
assert.ok(Math.abs(tabletMenuLayout.bottom - 1024) < 1.1, "Tablet menu is not anchored to the viewport bottom");
assert.ok(Math.abs(tabletMenuLayout.left) < 0.5, "Tablet menu is clipped on the left");
assert.ok(Math.abs(tabletMenuLayout.right - 768) < 0.5, "Tablet menu is clipped on the right");
assert.ok(Math.abs(tabletMenuLayout.width - 768) < 0.5, "Tablet menu is not full width");
assert.equal(await page.locator("[data-mobile-industry-card]:visible").count(), 8, "Tablet menu does not show the complete industry list");
await page.getByRole("button", { name: "Close menu" }).click();

await page.setViewportSize({ width: 390, height: 844 });
await page.goto(`${baseUrl}/contact/`);
const requests = [];
await page.route("https://api.zodo.ca/api/v1/public/contact", async (route) => {
  requests.push(route.request().postDataJSON());
  await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
});

await page.locator('[name="firstName"]').fill("Browser");
await page.locator('[name="lastName"]').fill("QA");
await page.locator('[name="email"]').fill("browser.qa@example.com");
await page.locator('[name="topic"]').selectOption("support");
await page.locator('[name="message"]').fill("Local contact form verification");
await page.locator('[data-zodo-honeypot]').evaluate((input) => {
  input.value = "https://browser-autofill.example";
});
await page.locator('[name="consent"]').evaluate((checkbox) => {
  checkbox.checked = true;
  checkbox.dispatchEvent(new Event("change", { bubbles: true }));
});
await page.getByRole("button", { name: /Send Message/i }).click();
await page.getByText("Thanks. Our team will contact you shortly.").waitFor();
assert.equal(requests.length, 1, "Contact form did not make exactly one request");
assert.equal(requests[0].topic, "support");
assert.equal(requests[0].website, "", "Browser autofill leaked into the contact honeypot");
assert.equal(await page.locator('[data-zodo-honeypot]').getAttribute("aria-hidden"), "true");
assert.equal(await page.locator('[data-zodo-honeypot]').getAttribute("name"), null);

const demoToken = "11111111-1111-4111-8111-111111111111";
const demoSlot = {
  start: "2030-09-10T13:30:00.000Z",
  end: "2030-09-10T14:00:00.000Z",
};
const demoLeads = [];
const demoSchedules = [];
const scheduledSummary = {
  requestToken: demoToken,
  status: "SCHEDULED",
  firstName: "Browser",
  interest: "sales",
  interestLabel: "Sales CRM",
  timezone: "UTC",
  scheduledStart: demoSlot.start,
  scheduledEnd: demoSlot.end,
  meetingLocation: "Online video call - meeting link follows by email",
  resumeUrl: `${baseUrl}/book-demo?request=${demoToken}`,
  calendarUrl: `https://api.zodo.ca/api/v1/public/demo-requests/${demoToken}/calendar`,
  emailDelivery: { visitor: true, sales: true },
  smsDelivery: { eligible: true, sent: true, status: "queued" },
  whatsappDelivery: { eligible: whatsappEnabled, sent: whatsappEnabled, status: whatsappEnabled ? "queued" : undefined },
};

await page.route("https://api.zodo.ca/api/v1/public/demo-requests", async (route) => {
  if (route.request().method() !== "POST") return route.fallback();
  demoLeads.push(route.request().postDataJSON());
  await route.fulfill({
    status: 201,
    contentType: "application/json",
    body: JSON.stringify({
      success: true,
      data: {
        ...scheduledSummary,
        status: "NEW",
        scheduledStart: null,
        scheduledEnd: null,
        calendarUrl: null,
      },
    }),
  });
});
await page.route("https://api.zodo.ca/api/v1/public/demo-requests/availability", async (route) => {
  await route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      success: true,
      data: { durationMinutes: 30, salesTimezone: "America/Toronto", slots: [demoSlot] },
    }),
  });
});
await page.route(`https://api.zodo.ca/api/v1/public/demo-requests/${demoToken}/schedule`, async (route) => {
  demoSchedules.push(route.request().postDataJSON());
  await route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ success: true, data: scheduledSummary }),
  });
});
await page.route(`https://api.zodo.ca/api/v1/public/demo-requests/${demoToken}`, async (route) => {
  await route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ success: true, data: scheduledSummary }),
  });
});

await page.goto(`${baseUrl}/book-demo/`);
await page.locator('[name="firstName"]').fill("Browser");
await page.locator('[name="lastName"]').fill("QA");
await page.locator('[name="email"]').fill("browser.qa@example.com");
await page.locator('[name="phone"]').fill("416 555 0100");
await page.locator('[name="company"]').fill("ZODO QA");
await page.locator('[data-zodo-honeypot]').evaluate((input) => {
  input.value = "https://browser-autofill.example";
});
await page.locator('[name="role"]').selectOption("owner-founder");
await page.locator('[name="teamSize"]').selectOption("6-15");
await page.locator('[name="notes"]').fill("Local demo booking verification");
await page.getByRole("radio", { name: "Sales CRM" }).click();
await page.locator('[name="contactConsent"]').check();
await page.locator('[name="smsConsent"]').check();
if (whatsappEnabled) await page.locator('[name="whatsappConsent"]').check();
await page.locator('[name="marketingConsent"]').check();
await page.getByRole("button", { name: /Continue to scheduling/i }).click();
await page.getByRole("heading", { name: "Choose a time" }).waitFor();
assert.equal(demoLeads.length, 1, "Demo details did not create exactly one lead");
assert.equal(demoLeads[0].interest, "sales");
assert.equal(demoLeads[0].teamSize, "6-15");
assert.equal(demoLeads[0].contactConsent, true);
assert.equal(demoLeads[0].smsConsent, true);
assert.equal(demoLeads[0].whatsappConsent, whatsappEnabled);
assert.equal(demoLeads[0].phone, "+1 416 555 0100");
assert.equal(demoLeads[0].marketingConsent, true);
assert.equal(demoLeads[0].website, "", "Browser autofill leaked into the booking honeypot");
assert.equal(requests.length, 1, "Demo details were incorrectly sent through the generic contact endpoint");
assert.match(page.url(), new RegExp(`request=${demoToken}`));

await page.locator(".bd-slot-button").click();
await page.getByRole("button", { name: /Confirm this time/i }).click();
await page.getByRole("heading", { name: "Your demo is booked" }).waitFor();
assert.equal(demoSchedules.length, 1, "The selected demo time was not submitted exactly once");
assert.equal(demoSchedules[0].slotStart, demoSlot.start);
assert.equal(await page.locator("#demoCalendarLink").getAttribute("href"), scheduledSummary.calendarUrl);
assert.equal(await page.locator('[data-demo-progress="confirmed"].is-active').count(), 1);
assert.match(
  await page.locator("#demoConfirmedDelivery").innerText(),
  whatsappEnabled ? /email, text message, and WhatsApp/i : /email and a ZODO confirmation text/i,
);

await page.goto(`${baseUrl}/book-demo/?request=${demoToken}`);
await page.getByRole("heading", { name: "Your demo is booked" }).waitFor();
assert.equal(await page.locator("#demoConfirmedProduct").innerText(), "Sales CRM demo");

await page.setViewportSize({ width: 390, height: 844 });
await page.goto(`${baseUrl}/book-demo/`);
assert.equal(await page.locator(".bd-booking-progress").isVisible(), true, "Demo booking progress is hidden on mobile");
assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390, "Demo form overflows on mobile");

await page.setViewportSize({ width: 768, height: 1024 });
await page.goto(`${baseUrl}/`);
assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 768, "Homepage overflows at tablet width");
await assertHeroCorners();

assert.deepEqual(pageErrors, [], `Browser errors: ${pageErrors.join("; ")}`);
assert.deepEqual([...new Set(missingLocalAssets)], [], `Missing local assets: ${[...new Set(missingLocalAssets)].join("; ")}`);

await browser.close();
console.log(`Verified ${routes.length} corporate routes, responsive navigation, and both public forms.`);
