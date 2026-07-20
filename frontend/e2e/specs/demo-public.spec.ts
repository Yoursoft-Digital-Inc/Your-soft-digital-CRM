import { expect, test } from "@playwright/test";

test.describe("public CRM demo", () => {
  test("opens publicly, supports local interactions, and blocks production mutations", async ({ page }) => {
    const mutationRequests: Array<{ method: string; url: string }> = [];
    page.on("request", (request) => {
      const method = request.method();
      const url = request.url();
      if (!["GET", "HEAD", "OPTIONS"].includes(method) && url.includes("/api/")) {
        mutationRequests.push({ method, url });
      }
    });

    await page.goto("/");
    await page.getByTestId("landing-demo-cta").click();
    await expect(page).toHaveURL(/\/demo$/);
    await expect(page.getByTestId("demo-experience-modal")).toBeVisible();
    await expect(page.getByText("Recommended")).toBeVisible();

    await page.getByTestId("demo-experience-roofing-ai").click();
    await expect(page.getByTestId("demo-tour-card")).toBeVisible();
    await page.getByTestId("demo-tour-next").click();
    await page.getByTestId("demo-tour-prev").click();
    await page.getByTestId("demo-tour-skip").click();

    await page.goto("/demo");
    await expect(page.getByTestId("demo-mode-badge")).toHaveText("Demo Mode · Sample data only");
    await expect(page.locator("[data-testid^='demo-metric-']")).toHaveCount(10);
    await expect(page.getByTestId("demo-metric-active-leads")).toContainText("42");
    await expect(page.getByTestId("demo-metric-pipeline")).toContainText("$84,500");

    await page.goto("/demo/leads");
    await expect(page.locator("[data-testid='demo-leads-table'] tbody tr")).toHaveCount(4);
    await page.getByTestId("demo-create-lead").click();
    await expect(page.locator("[data-testid='demo-leads-table'] tbody tr")).toHaveCount(5);

    await page.goto("/demo/kanban");
    await page.getByTestId("demo-move-job-job-wilson").selectOption("Inspection");
    await expect(page.getByTestId("demo-kanban-card-job-wilson")).toContainText("Wilson Commercial Inspection");

    await page.goto("/demo/roof-estimator");
    await page.getByTestId("demo-generate-roof-estimate").click();
    await expect(page.getByText("$18,750")).toBeVisible();

    await page.goto("/demo/payments");
    await page.getByTestId("demo-block-payment").first().click();
    await expect(page.getByText("This action is disabled in demo mode. Start a free trial to use it with your real customers.")).toBeVisible();

    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login$/);
    expect(mutationRequests).toEqual([]);
  });

  test("keeps critical demo surfaces usable on mobile", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/demo");
    await expect(page.getByTestId("demo-experience-modal")).toBeVisible();
    await page.getByTestId("demo-experience-roofing-ai").click();
    await expect(page.getByTestId("demo-tour-card")).toBeVisible();
    await expect(page.getByTestId("demo-persistent-cta")).toBeVisible();

    const tourBox = await page.getByTestId("demo-tour-card").boundingBox();
    const ctaBox = await page.getByTestId("demo-persistent-cta").boundingBox();
    expect(tourBox && ctaBox && tourBox.y + tourBox.height <= ctaBox.y).toBeTruthy();

    await page.goto("/demo/kanban");
    await expect(page.getByTestId("demo-kanban")).toBeVisible();
  });
});
