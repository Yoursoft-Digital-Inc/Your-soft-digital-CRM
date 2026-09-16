import { expect, test } from "@playwright/test";

test.use({ video: "off" });

const mockDemoBookingDestination = async (page: import("@playwright/test").Page) => {
  await page.route("https://www.zodo.ca/book-demo/**", (route) => route.fulfill({
    status: 200,
    contentType: "text/html",
    body: "<main><h1>Tell us about your team</h1></main>",
  }));
};

test.describe("Roofing article navigation and responsive regression", () => {
  test.beforeEach(async ({ page }) => mockDemoBookingDestination(page));

  test("reuses the homepage navbar and keeps section, login and booking links working", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto("/");
    const labels = await page.locator(".navbar .nav-links a").allTextContents();
    await page.goto("/blog/roofing-crm");
    await expect(page.locator(".navbar .nav-links a")).toHaveText(labels);
    await expect(page.locator(".navbar .nav-signin")).toHaveAttribute("href", "/login");
    await page.getByRole("button", { name: "Industries", exact: true }).click();
    await expect(page.locator("#industriesMegaMenu")).toBeVisible();
    await page.getByRole("button", { name: "Industries", exact: true }).press("Escape");
    await expect(page.locator("#industriesMegaMenu")).toBeHidden();
    for (const label of ["Solution", "Features", "Automation"]) {
      await page.locator(".navbar").getByRole("link", { name: label, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/#[a-z]+$`));
      await expect(page.locator(new URL(page.url()).hash)).toBeVisible();
      await expect.poll(async () => page.locator(new URL(page.url()).hash).evaluate(
        (section) => Math.abs(section.getBoundingClientRect().top),
      )).toBeLessThan(100);
      await page.goto("/blog/roofing-crm");
    }
    await page.locator(".navbar .btn-getdemo").click();
    await expect(page).toHaveURL("https://www.zodo.ca/book-demo/?interest=roofing");
    await expect(page.getByRole("heading", { name: "Tell us about your team" })).toBeVisible();
    await page.goto("/blog/roofing-crm");
    await page.locator(".blog-cta-btn").click();
    await expect(page).toHaveURL("https://www.zodo.ca/book-demo/?interest=roofing");
  });

  for (const width of [320, 390, 768, 820, 1024, 1280, 1440]) {
    test(`fits article, footer, and menu at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 1000 });
      await page.goto("/blog/roofing-crm");
      await expect(page.locator('html[data-app-state="ready"]')).toHaveCount(1);
      await expect(page.locator(".blog-details-title")).toBeVisible();
      const overflow = await page.evaluate(() => [...document.querySelectorAll(
        ".navbar, .blog-details-page h1, .blog-details-page h2, .blog-content-inner, .blog-feature-item, .footer-top, .footer-heading, .footer-nav, .footer-col a, .footer-bottom",
      )].filter((element) => {
        const rect = element.getBoundingClientRect();
        return rect.width > 0 && (rect.left < -1 || rect.right > innerWidth + 1);
      }).map((element) => element.className));
      expect(overflow).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      for (const image of await page.locator(".blog-details-page img, .section-footer img").all()) {
        await image.scrollIntoViewIfNeeded();
        await expect(image).toHaveJSProperty("complete", true);
        expect(await image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
      }
      if (width <= 1024) {
        await page.evaluate(() => window.scrollTo(0, 0));
        const trigger = page.getByRole("button", { name: "Open navigation menu" });
        await trigger.click();
        const menu = page.getByRole("dialog", { name: "Navigation menu" });
        await expect(menu).toBeVisible();
        await expect(trigger).toHaveAttribute("aria-expanded", "true");
        await page.getByRole("textbox", { name: "Search industries" }).fill("roofing");
        await expect(menu.locator(".mobile-nav-card-item:not(.hidden)")).toHaveCount(1);
        await page.getByRole("button", { name: "Close menu" }).press("Escape");
        await expect(menu).toBeHidden();
        await expect(trigger).toBeFocused();
        await trigger.press("Enter");
        await expect(menu).toBeVisible();
        await page.setViewportSize({ width: 1440, height: 1000 });
        await expect(menu).toBeHidden();
        await expect(page.locator("body")).not.toHaveCSS("overflow", "hidden");
        await page.setViewportSize({ width, height: 1000 });
        await trigger.click();
        await expect(menu).toBeVisible();
        await menu.getByRole("button", { name: "Get demo", exact: true }).click();
        await expect(page).toHaveURL("https://www.zodo.ca/book-demo/?interest=roofing");
        await expect(page.locator("body")).not.toHaveCSS("overflow", "hidden");
      }
    });
  }
});

const publicRoutes = [
  "/",
  "/login",
  "/signup",
  "/forgot-password",
  "/privacy-policy",
  "/terms-of-service",
  "/security",
  "/product",
  "/product/reports",
  "/solutions",
  "/pricing",
  "/about",
  "/contact",
  "/whats-new",
  "/blog",
  "/blog/roofing-crm",
];

test.describe("public route and link integrity", () => {
  test.beforeEach(async ({ page }) => {
    await mockDemoBookingDestination(page);
    await page.route("**/api/v1/auth/oauth/providers", (route) => route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: { google: false, microsoft: false, apple: false } }),
    }));
  });

  test("serves every public route without a homepage fallback or app 404", async ({ page }) => {
    await page.goto("/");
    const homeHeading = (await page.locator("h1:visible").first().innerText()).trim();

    for (const route of publicRoutes) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await expect(page.getByTestId("not-found-page"), `${route} rendered the app 404`).toHaveCount(0);
      await expect(page.locator("body"), `${route} fell back to an empty shell`).not.toHaveText(/^\s*$/);
      if (route !== "/") {
        await expect(page).not.toHaveURL(/\/$/);
        await expect(page.locator("h1:visible").first(), `${route} fell back to the homepage`).not.toHaveText(homeHeading);
      }
    }
  });

  test("booking, legal, product, login, and demo employee routes resolve correctly", async ({ page }) => {
    await page.goto("/book-demo?utm_source=roofing-site");
    await expect(page).toHaveURL("https://www.zodo.ca/book-demo/?utm_source=roofing-site&interest=roofing");
    await expect(page.getByRole("heading", { name: "Tell us about your team" })).toBeVisible();

    await page.goto("/privacy-policy");
    await expect(page.getByRole("heading", { name: /Privacy Policy/i }).first()).toBeVisible();
    await page.goto("/terms-of-service");
    await expect(page.getByRole("heading", { name: /Terms of Service/i }).first()).toBeVisible();
    await page.goto("/product/reports");
    await expect(page.getByText("Reports and analytics", { exact: true })).toBeVisible();
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Welcome back!" })).toBeVisible();

    const apiRequests: string[] = [];
    page.on("request", (request) => {
      if (new URL(request.url()).pathname.startsWith("/api/")) apiRequests.push(request.url());
    });
    await page.addInitScript(() => sessionStorage.setItem("zodo-demo-experience", "admin"));
    await page.goto("/demo/employees");
    await expect(page).toHaveURL(/\/demo\/employees$/);
    await expect(page.getByText("Employees", { exact: true }).first()).toBeVisible();
    await page.goto("/demo/employees/departments");
    await expect(page).toHaveURL(/\/demo\/employees\/departments$/);
    await expect(page.getByText("Departments", { exact: true }).first()).toBeVisible();
    expect(apiRequests).toEqual([]);
  });

  test("contains no active hash or javascript links and internal links do not soft-404", async ({ page }) => {
    const crawlPages = ["/", "/about", "/contact", "/product", "/pricing", "/whats-new", "/blog"];
    const internalRoutes = new Set<string>();

    for (const route of crawlPages) {
      await page.goto(route);
      if (await page.locator(".static-landing-page").count()) await expect(page.locator(".static-landing-page")).not.toBeEmpty();
      const invalidLinks = page.locator('a[href="#"], a[href^="javascript:"]');
      await expect(invalidLinks, `${route} contains an active placeholder link`).toHaveCount(0);

      const disabledLinks = page.locator("a[aria-disabled='true']");
      for (let index = 0; index < await disabledLinks.count(); index += 1) {
        await expect(disabledLinks.nth(index)).toHaveCSS("pointer-events", "none");
      }

      const hrefs = await page.locator("a[href]").evaluateAll((anchors) => anchors.map((anchor) => anchor.getAttribute("href") || ""));
      hrefs.filter((href) => href.startsWith("/") && !href.startsWith("//") && !/\.(xml|png|jpg|webp|svg|pdf)(\?|$)/i.test(href))
        .forEach((href) => internalRoutes.add(href.split("#")[0]));
    }

    for (const route of internalRoutes) {
      await page.goto(route);
      await expect(page.getByTestId("not-found-page"), `${route} is a soft 404 from a public link`).toHaveCount(0);
    }
  });

  test("repairs About and Contact styling and keeps the anti-spam field invisible", async ({ page }) => {
    await page.goto("/about");
    await expect(page.locator(".about-page-wrapper")).toBeVisible();
    await expect(page.getByTestId("global-ai-fab")).toHaveCount(0);

    await page.goto("/contact");
    await expect(page.locator("body.contact-page")).toHaveCount(1);
    await expect(page.locator(".cp-hero-form")).toBeVisible();
    const trapParent = page.locator('input[name="website"]').locator("..");
    const box = await trapParent.boundingBox();
    expect(box && box.x < -1000 && box.width <= 1 && box.height <= 1).toBeTruthy();
  });

  test("renders canonical, social, robots, sitemap, and explicit app 404 metadata", async ({ page, request, baseURL }) => {
    await page.goto("/product/reports");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/product\/reports$/);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /zodo-roofing-og\.jpg$/);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /index,follow/);

    expect((await request.get("/robots.txt")).status()).toBe(200);
    expect((await request.get("/sitemap.xml")).status()).toBe(200);
    expect((await request.get("/sitemap-roofing.xml")).status()).toBe(200);

    const response = await page.goto("/definitely-not-a-zodo-route-20260902");
    await expect(page.getByTestId("not-found-page")).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex,nofollow");
    if (baseURL?.startsWith("https://")) expect(response?.status()).toBe(404);

    await page.goto("/blog/not-a-real-article");
    await expect(page.getByTestId("not-found-page")).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex,nofollow");
  });

  test("password recovery submits safely and social controls expose configuration state", async ({ page }) => {
    await page.route("**/api/v1/auth/forgot-password", (route) => route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, message: "If an account exists, a password reset email has been sent" }),
    }));
    await page.goto("/forgot-password");
    await page.getByLabel("Email address").fill("owner@example.com");
    await page.getByRole("button", { name: "Send reset link" }).click();
    await expect(page.getByTestId("password-reset-requested")).toBeVisible();

    await page.goto("/login");
    await expect(page.getByRole("link", { name: "Forgot password?" })).toHaveAttribute("href", "/forgot-password");
    await expect(page.getByRole("button", { name: "Continue with Google" })).toBeDisabled();
    await expect(page.getByText(/Social sign-in is unavailable/)).toBeVisible();
  });

  test("keeps the production CRM behind authentication while demo routes remain public", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login$/);

    await page.addInitScript(() => sessionStorage.setItem("zodo-demo-experience", "sales"));
    await page.goto("/demo/leads");
    await expect(page).toHaveURL(/\/demo\/leads$/);
    await expect(page.getByText("Demo Mode · Sample data only", { exact: true })).toBeVisible();
  });
});
