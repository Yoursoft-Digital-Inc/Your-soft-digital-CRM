import { expect, test, type Page } from "@playwright/test";

const corporate = "http://127.0.0.1:4383";
const roofing = "http://127.0.0.1:4287";

test.beforeEach(async ({ context }) => {
  // Only local GET assets can reach a server. API and form traffic must be mocked.
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if ([corporate, roofing].includes(url.origin) && ["GET", "HEAD"].includes(request.method()) && !url.pathname.startsWith("/api/")) {
      await route.continue();
    } else if (request.resourceType() === "stylesheet") {
      await route.fulfill({ status: 200, contentType: "text/css", body: "" });
    } else {
      await route.abort();
    }
  });
  await context.routeWebSocket("**/*", (socket) => socket.close());
});

async function assertNoOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
}

for (const width of [320, 390, 768, 1440, 1920]) {
  test(`TK-0116 Roofing hero panel and artwork at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 1080 });
    await page.goto(roofing);
    await expect(page.locator("#app-bootstrap-loader")).toHaveCount(0);
    const panel = page.locator(".section-hero .centertext4");
    await expect(panel).toBeVisible();
    const layout = await panel.evaluate(element => {
      const rect = element.getBoundingClientRect();
      return {
        width: rect.width,
        inside: rect.left >= 0 && rect.right <= innerWidth,
        background: getComputedStyle(element).backgroundColor,
        clipped: [...element.querySelectorAll("div")].some(child => child.scrollWidth > child.clientWidth + 1),
      };
    });
    expect(layout.inside).toBe(true);
    expect(layout.clipped).toBe(false);
    expect(layout.background).toBe("rgb(255, 247, 204)");
    if (width >= 1440) expect(layout.width).toBeGreaterThanOrEqual(680);
    for (const name of ["Proudly Canadian company", "Canadian roofing project", "AI roof inspection", "Roofing analytics dashboard"]) {
      const artwork = page.getByRole("img", { name, exact: true });
      await expect(artwork).toBeVisible();
      await expect.poll(() => artwork.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
    }
    await assertNoOverflow(page);
    await page.locator(".section-hero").screenshot({ path: testInfo.outputPath(`hero-${width}.png`) });
  });
}

for (const width of [390, 1440]) {
  test(`TK-0082/0083 corporate About CTA and real Solutions footer at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${corporate}/about/`);
    const cta = page.locator(".pp-cta-btn");
    await expect(cta).toHaveAttribute("href", "/book-demo");
    await cta.scrollIntoViewIfNeeded();
    expect(await cta.evaluate((element) => {
      const box = element.getBoundingClientRect();
      return [[2, box.height / 2], [box.width - 2, box.height / 2], [box.width / 2, 2], [box.width / 2, box.height - 2], [box.width / 2, box.height / 2]]
        .every(([x, y]) => element.contains(document.elementFromPoint(box.left + x, box.top + y)));
    })).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`about-cta-${width}.png`) });
    const ctaBox = await cta.boundingBox();
    await cta.click({ position: { x: 2, y: ctaBox!.height / 2 } });
    await expect(page).toHaveURL(/\/book-demo\/$/);
    await page.goto(`${corporate}/about/`);
    const solutions = page.getByRole("link", { name: /Solutions$/, exact: false }).filter({ hasText: "→ Solutions" });
    await expect(solutions).toHaveAttribute("href", "/solutions");
    await solutions.click();
    await expect(page).toHaveURL(/\/solutions\/$/);
    await expect(page.getByRole("heading", { name: /Smart CRM solutions/ })).toBeVisible();
    await expect(page.locator("#industry-solutions")).toBeVisible();
    await assertNoOverflow(page);
    const heroImage = page.locator('img[src*="solution-dashboard.png"]');
    await expect.poll(() => heroImage.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`solutions-${width}.png`) });
  });
}

for (const site of [{ name: "Roofing", url: roofing }, { name: "Corporate", url: corporate }]) {
  for (const width of [390, 768, 1440]) {
    test(`TK-0047/0059 ${site.name} supplied nine-stage automation at ${width}px`, async ({ page }, testInfo) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.setViewportSize({ width, height: 900 });
      await page.goto(site.url);
      await expect(page.locator("#app-bootstrap-loader")).toHaveCount(0);
      const workflow = page.locator(".hiw-flow-card");
      await workflow.scrollIntoViewIfNeeded();
      await expect(workflow.locator(".hiw-step-box")).toHaveCount(9);
      await expect(workflow.locator(".hiw-automation-node-icon")).toHaveText(["01", "06", "09"]);
      await expect(workflow.getByRole("heading", { name: "Every handoff, already in motion" })).toBeVisible();
      const layout = await workflow.evaluate(async (element) => {
        const images = [...element.querySelectorAll("img")];
        await Promise.all(images.map((img) => img.decode()));
        const rect = element.getBoundingClientRect();
        return {
          loaded: images.every((img) => img.naturalWidth > 0),
          clipped: [...element.querySelectorAll(".hiw-step-box, .hiw-automation-node, .hiw-automation-heading")]
            .filter((item) => item.scrollWidth > item.clientWidth + 1 || item.scrollHeight > item.clientHeight + 1)
            .map((item) => item.textContent?.trim()),
          inside: rect.left >= 0 && rect.right <= innerWidth,
        };
      });
      expect(layout).toEqual({ loaded: true, clipped: [], inside: true });
      await assertNoOverflow(page);
      expect(errors).toEqual([]);
      await workflow.screenshot({ path: testInfo.outputPath(`automation-${site.name.toLowerCase()}-${width}.png`) });
    });
  }
}

test("TK-0084 Roofing Contact validates, suppresses duplicate submits, retains failure data, retries successfully", async ({ page }, testInfo) => {
  const requests: Record<string, unknown>[] = [];
  let releaseFailure!: () => void;
  const failureGate = new Promise<void>((resolve) => { releaseFailure = resolve; });
  await page.route("**/api/v1/public/contact", async (route) => {
    requests.push(route.request().postDataJSON());
    if (requests.length === 1) await failureGate;
    await route.fulfill({ status: requests.length === 1 ? 503 : 202, contentType: "application/json",
      body: JSON.stringify(requests.length === 1 ? { message: "Mock delivery temporarily unavailable." } : { success: true }) });
  });
  await page.goto(`${roofing}/contact`);
  await expect(page.locator("#app-bootstrap-loader")).toHaveCount(0);
  await page.getByLabel("First Name").fill("Alex");
  await page.getByLabel("Last Name").fill("Example");
  await page.getByLabel("Work Email").fill("alex@example.test");
  await page.getByLabel("What can we help you with?").selectOption("sales");
  const message = page.locator('[name="message"]');
  const submit = page.getByRole("button", { name: "Send Message" });
  await message.fill("x");
  await page.getByRole("checkbox").check();
  await submit.click();
  expect(requests).toHaveLength(0);
  await expect(message).toBeFocused();
  await message.fill("A roofing demo, please.");
  await submit.click();
  await expect(submit).toBeDisabled();
  await expect(page.locator(".cp-form-status")).toHaveText("Sending your message...");
  await page.locator("#publicContactForm").dispatchEvent("submit");
  await expect.poll(() => requests.length).toBe(1);
  releaseFailure();
  await expect(page.locator(".cp-form-status")).toHaveText("Mock delivery temporarily unavailable.");
  await expect(submit).toBeEnabled();
  await expect(message).toHaveValue("A roofing demo, please.");
  await expect(page.getByLabel("First Name")).toHaveValue("Alex");
  await submit.click();
  await expect(page.locator(".cp-form-status")).toHaveText("Thanks. Our team will contact you shortly.");
  await expect(message).toHaveValue("");
  await expect(page.locator(".cp-char-count")).toHaveText("0/500");
  expect(requests).toHaveLength(2);
  expect(requests[1]).toMatchObject({ firstName: "Alex", lastName: "Example", email: "alex@example.test", message: "A roofing demo, please.", consent: "on" });
  await page.locator(".cp-form-card").screenshot({ path: testInfo.outputPath("contact-success.png") });
});
