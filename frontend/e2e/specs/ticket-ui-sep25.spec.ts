import { test, expect } from "@playwright/test";

test.beforeEach(async ({ context }) => {
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    return url.hostname === "127.0.0.1" ? route.continue() : route.abort();
  });
  await context.routeWebSocket("**/*", socket => socket.close());
});

for (const width of [320, 390, 768, 1440, 1920]) {
  test(`Roofing public layouts at ${width}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const hero = page.locator(".section-hero");
    await expect(hero).toBeVisible();
    await expect(page.locator("#app-bootstrap-loader")).toHaveCount(0);
    await expect(hero.locator(".hero-reminder-svg")).toHaveAttribute("src", /roofing-house\.svg/);
    await expect.poll(() => hero.locator("img").evaluateAll(images => images.every(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0))).toBe(true);
    const geometry = await hero.evaluate(el => {
      const box = (s: string) => el.querySelector(s)!.getBoundingClientRect().toJSON();
      return { hero: el.getBoundingClientRect().toJSON(), cta: box(".btn-cta"), panel: box(".centertext4"), title: box(".hero-title"), tick: box(".bluetick"), overflow: document.documentElement.scrollWidth - innerWidth,
        crewLayer: Number(getComputedStyle(el.querySelector(".sticky-group")!).zIndex), paperLayer: Number(getComputedStyle(el.querySelector(".leftoverlaycard")!).zIndex) };
    });
    expect(geometry.overflow).toBeLessThanOrEqual(1);
    expect(geometry.panel.top).toBeGreaterThan(geometry.cta.bottom);
    expect(geometry.panel.bottom).toBeLessThanOrEqual(geometry.hero.bottom + 1);
    expect(geometry.crewLayer).toBeGreaterThan(geometry.paperLayer);
    if (width < 768) expect(geometry.tick.bottom).toBeLessThanOrEqual(geometry.title.top);
    await hero.screenshot({ path: info.outputPath(`hero-${width}.png`) });

    await page.goto("/privacy-policy");
    await expect(page.locator(".privacy-nav-link").first()).toHaveText("1.Introduction");
    await expect(page.locator(".navbar-container")).toHaveCount(1);
    await expect(page.locator(".section-footer")).toHaveCount(1);
    await expect(page.locator('.privacy-breadcrumb [aria-current="page"]')).toHaveCSS("color", "rgb(1, 114, 255)");
    if (width <= 768) {
      await page.getByRole("button", { name: "Open navigation menu", exact: true }).click();
      await expect(page.locator("#mobileNavOverlay")).toBeVisible();
      await page.getByRole("button", { name: "Close menu", exact: true }).click();
      const accordion = page.locator(".privacy-accordion-button").nth(2);
      await accordion.click();
      await expect(accordion).toHaveAttribute("aria-expanded", "true");
      await expect(accordion).toHaveCSS("color", "rgb(1, 114, 255)");
      await expect(page.locator("#introduction .privacy-section-content")).toBeHidden();
    } else {
      const link = page.locator(".privacy-nav-link").nth(2);
      await link.click();
      await expect(link).toHaveAttribute("aria-current", "location");
      await expect(link.locator(".privacy-nav-index")).toHaveCSS("color", "rgb(1, 114, 255)");
      await expect(page.locator(".privacy-section--active h2")).toHaveCSS("color", "rgb(1, 114, 255)");
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    await page.screenshot({ path: info.outputPath(`privacy-${width}.png`) });

    await page.goto("/product");
    await expect(page.locator(".pp-feature-card")).toHaveCount(6);
    if (width <= 768) {
      await page.getByRole("button", { name: "Open navigation menu", exact: true }).click();
      await expect(page.locator("#mobileNavOverlay")).toBeVisible();
      await page.getByRole("button", { name: "Close menu", exact: true }).click();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    if (width >= 1200) {
      const widths = await page.locator(".pp-hero-inner, .pp-features-grid, .pp-built-inner, .pp-cta-inner").evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().width));
      expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(28);
      await expect(page.locator(".pp-hero")).toHaveCSS("padding-top", "40px");
    }
    await page.screenshot({ path: info.outputPath(`product-${width}.png`), fullPage: true });
  });
}

for (const route of ["/book-demo", "/roofing/get-demo"]) {
  test(`booking uses real scheduling flow: ${route}`, async ({ page }) => {
    await page.route("https://www.zodo.ca/book-demo/**", route => route.fulfill({ contentType: "text/html", body: "<h1>Scheduling destination</h1>" }));
    await page.goto(`${route}?utm_source=roofing&request=sample&next=https://example.com`);
    await expect(page).toHaveURL("https://www.zodo.ca/book-demo/?request=sample&utm_source=roofing&interest=roofing");
  });
}

test("homepage Get demo enters booking while interactive demo remains available", async ({ page }) => {
  await page.route("https://www.zodo.ca/book-demo/**", route => route.fulfill({ contentType: "text/html", body: "<h1>Scheduling destination</h1>" }));
  await page.goto("/");
  await expect(page.getByTestId("landing-demo-cta")).toBeVisible();
  await page.locator(".navbar-container").getByRole("button", { name: "Get demo", exact: true }).click();
  await expect(page).toHaveURL("https://www.zodo.ca/book-demo/?interest=roofing");
});

for (const width of [320, 390]) {
  test(`comparison control has internal spacing without doubled outer padding: ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("http://127.0.0.1:4384/pricing/");
    const select = page.getByRole("combobox", { name: "Compare plan" });
    await expect(select).toHaveValue("starter");
    const spacing = await page.locator(".pricing-mobile-plan-selector").evaluate(el => {
      const parent = el.parentElement!.getBoundingClientRect();
      const dropdown = el.querySelector("select")!.getBoundingClientRect();
      return { left: parent.x, inset: parent.right - dropdown.right, padding: getComputedStyle(el).paddingLeft };
    });
    expect(spacing.left).toBe(16);
    expect(spacing.inset).toBeGreaterThanOrEqual(16);
    expect(spacing.padding).toBe("16px");
    for (const plan of ["growth", "pro", "starter"]) {
      await select.selectOption(plan);
      await expect(page.locator(".pricing-compare-table")).toHaveAttribute("data-selected-plan", plan);
      await expect(page.locator(".pricing-compare-table thead th:visible")).toHaveCount(2);
    }
  });
}
