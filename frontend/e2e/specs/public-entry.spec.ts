import { expect, test, type Page } from "@playwright/test";

async function visit(page: Page, path: string) {
  await page.goto(path, { waitUntil: "commit" });
}

test.describe("public entry points", () => {
  for (const width of [390, 768, 1440]) {
    test(`updated Roofing artwork and automation fit at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");
      await expect(page.getByRole("heading", { name: "Quote, Plan, and Track in one dashboard" })).toBeVisible();
      for (const name of ["Proudly Canadian company", "Canadian roofing project", "AI roof inspection", "Roofing analytics dashboard"]) {
        const image = page.getByRole("img", { name, exact: true });
        await expect(image).toBeVisible();
        await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true);
      }
      await expect(page.getByRole("heading", { name: "Every handoff, already in motion" })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
      const fits = await page.locator(".hiw-automation-panel").evaluate((element) => {
        const rect = element.getBoundingClientRect();
        return rect.left >= 0 && rect.right <= innerWidth;
      });
      expect(fits).toBe(true);
    });
  }
  test("contact validates, uses the API host, and preserves input after failure", async ({ page }) => {
    let submissions = 0;
    await page.route("**/api/v1/public/contact", async (route) => {
      expect(new URL(route.request().url()).origin).not.toBe(new URL(page.url()).origin);
      expect(route.request().postDataJSON()).toMatchObject({ firstName: "Alex", message: "A roofing demo, please.", consent: "on" });
      submissions += 1;
      await route.fulfill({ status: submissions === 1 ? 503 : 202, contentType: "application/json", body: JSON.stringify(submissions === 1 ? { message: "Delivery is temporarily unavailable. Please try again." } : { success: true }) });
    });
    await page.goto("/contact");
    await page.getByLabel("First Name").fill("Alex");
    await page.getByLabel("Last Name").fill("Example");
    await page.getByLabel("Work Email").fill("alex@example.test");
    await page.getByLabel("What can we help you with?").selectOption("sales");
    await page.getByLabel("Message", { exact: false }).fill("sds");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Send Message" }).click();
    expect(submissions).toBe(0);
    await expect(page.locator('[name="message"]')).toBeFocused();
    await page.locator('[name="message"]').fill("A roofing demo, please.");
    await page.getByRole("button", { name: "Send Message" }).click();
    await expect(page.locator(".cp-form-status")).toHaveText("Delivery is temporarily unavailable. Please try again.");
    await expect(page.getByLabel("First Name")).toHaveValue("Alex");
    await expect(page.locator('[name="message"]')).toHaveValue("A roofing demo, please.");
    await page.getByRole("button", { name: "Send Message" }).click();
    await expect(page.locator(".cp-form-status")).toHaveText("Thanks. Our team will contact you shortly.");
    await expect(page.getByLabel("First Name")).toHaveValue("");
    await expect(page.locator(".cp-char-count")).toHaveText("0/500");
    expect(submissions).toBe(2);
  });
  test("keeps the initial page hidden until the styled application is ready", async ({ page }) => {
    await page.route(/fonts\.googleapis\.com|cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net/, async (route) => {
      await route.fulfill({ status: 200, contentType: "text/css", body: "" });
    });
    await page.route("**/landing/styles.css", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 500));
      await route.continue();
    });

    await page.goto("/", { waitUntil: "commit" });

    const loader = page.getByTestId("app-bootstrap-loader");
    await expect(loader).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-app-shell", "public");
    await expect(page.getByTestId("bootstrap-public-skeleton")).toBeVisible();
    await expect(page.getByTestId("bootstrap-workspace-skeleton")).toBeHidden();
    await expect(page.locator("#root")).toHaveCSS("visibility", "hidden");

    await expect(page.locator(".section-hero")).toBeVisible();
    await expect(loader).toBeHidden();
    await expect(page.locator("html")).toHaveAttribute("data-app-state", "ready");
    await expect(page.locator("#root")).toHaveCSS("visibility", "visible");

    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload({ waitUntil: "commit" });
    await expect(page.getByTestId("app-bootstrap-loader")).toBeVisible();
    await expect(page.locator(".section-hero")).toBeVisible();
    await expect(page.getByTestId("app-bootstrap-loader")).toBeHidden();
    const horizontalOverflow = await page.evaluate(() => document.body.scrollWidth - window.innerWidth);
    expect(horizontalOverflow).toBe(0);
  });

  test("uses the CRM-shaped bootstrap skeleton for direct workspace entry", async ({ page }) => {
    await page.route("**/assets/index-*.js", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 500));
      await route.continue();
    });

    await page.goto("/demo", { waitUntil: "commit" });

    await expect(page.getByTestId("app-bootstrap-loader")).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-app-shell", "workspace");
    await expect(page.getByTestId("bootstrap-workspace-skeleton")).toBeVisible();
    await expect(page.getByTestId("bootstrap-public-skeleton")).toBeHidden();
    await expect(page.locator("#root")).toHaveCSS("visibility", "hidden");

    await expect(page.getByRole("heading", { name: "Choose your demo experience" })).toBeVisible();
    await expect(page.getByTestId("app-bootstrap-loader")).toBeHidden();
    await expect(page.locator("html")).toHaveAttribute("data-app-state", "ready");
  });

  test("login page keeps inputs interactive while typing", async ({ page }) => {
    await visit(page, "/login");
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();

    const emailInput = page.getByRole("textbox", { name: "Email address" });
    const passwordInput = page.getByRole("textbox", { name: "Password" });

    await emailInput.click();
    await emailInput.type("alex@company.com");
    await expect(emailInput).toHaveValue("alex@company.com");
    await expect(emailInput).toBeFocused();

    await passwordInput.click();
    await passwordInput.type("secret123");
    await expect(passwordInput).toHaveValue("secret123");
    await expect(passwordInput).toBeFocused();
  });

  test("signup page first step is reachable", async ({ page }) => {
    await visit(page, "/signup");

    await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
    await expect(page.getByText("Start with your owner login details.", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Continue" })).toBeVisible();
  });
});
