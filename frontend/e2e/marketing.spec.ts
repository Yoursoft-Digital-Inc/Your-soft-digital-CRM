import { expect, test, type Page } from "@playwright/test";

async function visit(page: Page, path: string) {
  await page.goto(path, { waitUntil: "commit" });
}

test.describe("public marketing experience", () => {
  test("landing page renders the core product story", async ({ page }) => {
    await visit(page, "/");

    await expect(
      page.getByText("Enter any address and get an instant, AI-powered roof estimate", { exact: false }),
    ).toBeVisible();

    await expect(
      page.getByRole("heading", { name: "From estimate to signed proposal in one clean flow" }),
    ).toBeVisible();

    await expect(
      page.getByRole("button", { name: "Get Estimate" }).first(),
    ).toBeVisible();
  });

  test("primary sign-in navigation reaches the login page", async ({ page }) => {
    await visit(page, "/");

    await page.getByRole("link", { name: "Sign in" }).first().click();

    await expect(page).toHaveURL(/\/signin$/);
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  });
});
