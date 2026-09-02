import { expect, test, type Page } from "@playwright/test";

async function visit(page: Page, path: string) {
  await page.goto(path, { waitUntil: "commit" });
}

test.describe("public entry points", () => {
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
