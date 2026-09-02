import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const auditRoutes = ["/", "/login", "/contact", "/forgot-password", "/demo"];

test.describe("public accessibility audit", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/api/v1/auth/oauth/providers", (route) => route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: { google: false, microsoft: false, apple: false } }),
    }));
    await page.addInitScript(() => sessionStorage.setItem("zodo-demo-experience", "roofing-ai"));
  });

  for (const route of auditRoutes) {
    test(`${route} has no critical or serious automated accessibility violations`, async ({ page }) => {
      await page.goto(route);
      await page.waitForLoadState("networkidle");
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      const important = results.violations.filter((violation) => violation.impact === "critical" || violation.impact === "serious");
      expect(important, important.map((violation) => `${violation.id}: ${violation.help} (${violation.nodes.length})`).join("\n")).toEqual([]);
    });
  }
});
