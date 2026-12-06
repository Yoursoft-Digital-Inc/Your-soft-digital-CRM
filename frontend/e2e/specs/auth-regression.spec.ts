import { test, expect } from "../fixtures/auth";
import { LoginPage } from "../page-objects/login-page";
import { getE2EEnv } from "../utils/env";

test.describe("authentication regression", () => {
  test("session persists after refresh and in a new tab", async ({ page, context }) => {
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await expect(page).not.toHaveURL(/\/(login|signin)$/);

    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page).not.toHaveURL(/\/(login|signin)$/);

    const secondTab = await context.newPage();
    await secondTab.goto("/dashboard", { waitUntil: "domcontentloaded" });
    await expect(secondTab).not.toHaveURL(/\/(login|signin)$/);
    await secondTab.close();
  });

  test("logout terminates the session and login works again", async ({ page }) => {
    await page.goto("/dashboard", { waitUntil: "domcontentloaded" });

    const accountButton = page.locator("button:has(img[alt])").last();
    await expect(accountButton).toBeVisible();
    await accountButton.click();
    await page.getByText("Log out", { exact: true }).click();

    await expect.soft(page, "Logout should redirect to the login page").toHaveURL(/\/(login|signin)$/, {
      timeout: 5_000,
    });

    await page.evaluate(() => localStorage.clear());
    const loginPage = new LoginPage(page);
    const env = getE2EEnv();
    await loginPage.login(env.email, env.password);
    await loginPage.expectLoggedIn();
  });
});
