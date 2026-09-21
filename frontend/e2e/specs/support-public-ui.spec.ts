import { test, expect } from "@playwright/test";

const corporate = "http://127.0.0.1:4384";
test.beforeEach(async ({ context }) => {
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    return url.hostname === "127.0.0.1" && ["4290", "4384"].includes(url.port) ? route.continue() : route.abort();
  });
  await context.routeWebSocket("**/*", socket => socket.close());
  await context.route("**/api/v1/auth/oauth/providers", route => route.fulfill({ json: { success: true, data: [] } }));
});

for (const route of ["/", "/product/", "/solutions/", "/whats-new/", "/contact/", "/about/", "/blog/", "/blog/roofing-crm/", "/pricing/", "/book-demo/", "/privacy-policy/", "/terms-of-service/"]) {
  test(`shared desktop Industries menu on ${route}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(corporate + route);
    const trigger = page.locator(".nav-link--dropdown");
    const menu = page.locator("#industriesMegaMenu");
    await trigger.hover();
    await expect(menu).toBeVisible();
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await menu.locator('[data-industry="sales"]').hover();
    await expect(menu.locator('[data-panel="sales"]')).toBeVisible();
    await expect(menu.locator('[data-panel="sales"] a').first()).toHaveAttribute("href", /sales\.zodo\.ca/);
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(trigger).toBeFocused();
    await trigger.press("ArrowDown");
    await expect(menu.locator(".industry-list-item").first()).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(menu).toHaveAttribute("inert", "");
  });
}

for (const width of [320, 390, 768, 1440]) {
  test(`public UI regressions at ${width}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(corporate);
    const styles = await page.locator(".section-solutions .pill-btn, .section-features .pill-btn").evaluateAll(nodes => nodes.map(node => {
      const style = getComputedStyle(node);
      return ["padding", "border", "borderRadius", "boxShadow", "backgroundColor", "color", "fontSize", "fontWeight", "letterSpacing"].map(key => style.getPropertyValue(key.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)));
    }));
    expect(styles).toHaveLength(2);
    expect(styles[0]).toEqual(styles[1]);
    await page.locator(".solutions-top").screenshot({ path: info.outputPath(`solutions-${width}.png`) });
    await page.goto(corporate + "/pricing/");
    if (width < 768) {
      const selector = page.locator(".pricing-mobile-plan-selector");
      expect(await selector.evaluate(node => getComputedStyle(node).padding)).toBe("16px");
      const box = await page.locator(".pricing-compare-container").boundingBox();
      const select = page.getByRole("combobox", { name: "Compare plan" });
      const control = await select.boundingBox();
      expect(box!.x + box!.width - control!.x - control!.width).toBeGreaterThanOrEqual(16);
      for (const plan of ["starter", "growth", "pro"]) {
        await select.selectOption(plan);
        await expect(page.locator(".pricing-compare-table")).toHaveAttribute("data-selected-plan", plan);
        await expect(page.locator(".pricing-compare-table thead th:visible")).toHaveCount(2);
      }
      await selector.screenshot({ path: info.outputPath(`pricing-selector-${width}.png`) });
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    await page.goto(corporate + "/privacy-policy/");
    if (width <= 768) {
      await page.getByRole("button", { name: "Open menu", exact: true }).click();
      await expect(page.locator("#zodoMobileMenu")).toHaveAttribute("aria-hidden", "false");
      await page.keyboard.press("Escape");
      await expect(page.locator("#zodoMobileMenu")).toHaveAttribute("aria-hidden", "true");
      await page.locator("#text-messaging-privacy .privacy-accordion-button").click();
      await expect(page.locator("#text-messaging-privacy")).toHaveClass(/privacy-section--active/);
      await expect(page.locator("#text-messaging-privacy .privacy-accordion-button")).toHaveAttribute("aria-expanded", "true");
      await expect(page.locator("#introduction-content")).toHaveAttribute("inert", "");
      await expect(page.locator("#text-messaging-privacy-content")).not.toHaveAttribute("inert", "");
    } else {
      await page.locator('a.privacy-nav-link[href="#data-security"]').click();
      await expect(page.locator("#data-security")).toHaveClass(/privacy-section--active/);
      await expect(page.locator('a.privacy-nav-link[href="#data-security"]')).toHaveAttribute("aria-current", "location");
      await expect(page.locator("#data-security h2")).toHaveCSS("color", "rgb(37, 99, 235)");
      await expect.poll(async () => Math.abs((await page.locator("#data-security").boundingBox())!.y - 100)).toBeLessThan(2);
      const rights = await page.locator("#your-rights-choices").boundingBox();
      await page.mouse.move(1200, 500);
      await page.mouse.wheel(0, rights!.y - 110);
      await expect(page.locator('a.privacy-nav-link[href="#your-rights-choices"]')).toHaveAttribute("aria-current", "location");
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    await page.screenshot({ path: info.outputPath(`privacy-${width}.png`) });
  });
}

test("Roofing uses one compact Z favicon across public and auth pages", async ({ page, request }) => {
  const icon = await request.get("/favicon.png?v=zodo-mark-20260921");
  expect(icon.ok()).toBe(true);
  const bytes = await icon.body();
  expect(bytes.readUInt32BE(16)).toBe(256);
  expect(bytes.readUInt32BE(20)).toBe(256);
  for (const route of ["/login", "/", "/privacy-policy"]) {
    await page.goto(route);
    await expect(page.locator("#app-bootstrap-loader")).toHaveCount(0);
    await expect(page.locator('head link[rel="icon"]')).toHaveCount(1);
    await expect(page.locator('head link[rel="icon"]')).toHaveAttribute("href", "/favicon.png?v=zodo-mark-20260921");
  }
});

for (const site of ["corporate", "roofing"]) {
  for (const width of [320, 390, 768, 1440]) {
    test(`${site} refreshed workflow preserves content at ${width}`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(site === "corporate" ? corporate : "/");
      const section = page.locator(".section-how-it-works.hiw-layout-connected");
      await expect(section).toBeVisible();
      const labels = ["Lead created", "Lead qualified", site === "corporate" ? "Scope / estimate" : "Inspection / AI estimate", "Reports ready", "Proposal generated", "Proposal sent", "Accepted / declined", "Project", "Invoice"];
      await expect(section.locator(".hiw-step-box > span:last-child")).toHaveText(labels);
      await expect(section.locator(".hiw-stage-copy h3")).toHaveText(["Lead intake", "Qualification", "Estimation", "Proposal", "Acceptance", "Execution", "completion"]);
      await section.scrollIntoViewIfNeeded();
      await expect.poll(async () => section.locator("img").evaluateAll(nodes => nodes.every(node => (node as HTMLImageElement).complete && (node as HTMLImageElement).naturalWidth > 0))).toBe(true);
      const layout = await section.evaluate(el => ({
        overflow: document.documentElement.scrollWidth - innerWidth,
        clipped: [...el.querySelectorAll(".hiw-step-box, .hiw-stage-copy, .hiw-automation-node")].some(node => node.scrollWidth > node.clientWidth + 1),
        rows: [...el.querySelectorAll(".hiw-flow-row")].map(node => getComputedStyle(node).display),
        flowHeight: el.querySelector(".hiw-flow-card")!.getBoundingClientRect().height,
      }));
      expect(layout.overflow).toBeLessThanOrEqual(1);
      expect(layout.clipped).toBe(false);
      expect(layout.rows).toEqual(["grid", "grid", "grid"]);
      if (width <= 768) expect(layout.flowHeight).toBeLessThan(1050);
      await section.screenshot({ path: info.outputPath(`${site}-workflow-${width}.png`) });
    });
  }
}
