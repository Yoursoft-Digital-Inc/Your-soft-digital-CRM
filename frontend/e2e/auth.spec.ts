import { expect, test, type Page } from "@playwright/test";

async function visit(page: Page, path: string) {
  await page.goto(path, { waitUntil: "commit" });
}

test.describe("authentication entry pages", () => {
  test("login page keeps inputs interactive while typing", async ({ page }) => {
    await visit(page, "/login");
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();

    const emailInput = page.getByPlaceholder("alex@company.com");
    const passwordInput = page.getByPlaceholder("Enter your password");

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
    await expect(page.getByText("Let's start with your personal details", { exact: false })).toBeVisible();
    await expect(page.getByRole("button", { name: "Continue" })).toBeVisible();
  });
});
