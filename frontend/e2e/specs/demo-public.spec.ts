import { expect, test } from "@playwright/test";

test.describe("public CRM demo", () => {
  test("renders the backend-connected reference dashboard on desktop and mobile", async ({ page }) => {
    await page.goto("/");
    await page.getByTestId("landing-demo-cta").click();
    await expect(page).toHaveURL(/\/demo$/);
    await page.getByTestId("demo-experience-jobs").click();
    await page.getByTestId("demo-tour-skip").click();
    await page.goto("/demo");

    await expect(page.getByTestId("roofing-dashboard")).toBeVisible();
    await expect(page.locator(".zrd-kpi")).toHaveCount(5);
    await expect(page.getByText("Active Jobs", { exact: true })).toBeVisible();
    await expect(page.getByText("Recent Clients", { exact: true })).toBeVisible();
    await page.getByLabel("Search dashboard").fill("Sarah");
    await expect(page.getByText("Sarah Johnson", { exact: true }).first()).toBeVisible();
    await page.getByLabel("Search dashboard").fill("");
    await page.getByLabel("Filter jobs by priority").selectOption("at-risk");
    await expect(page.locator(".zrd-job")).toHaveCount(1);

    const protectedPage = await page.context().newPage();
    await protectedPage.goto("/dashboard");
    await expect(protectedPage).toHaveURL(/\/login$/);
    await protectedPage.close();

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByRole("heading", { name: /Good (Morning|Afternoon|Evening), Demo/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "Create Roofing Job" })).toBeVisible();
    const overflow = await page.evaluate(() => document.body.scrollWidth - window.innerWidth);
    expect(overflow).toBe(0);
  });

  test("opens publicly, supports local interactions, and blocks production mutations", async ({ page }) => {
    test.setTimeout(90_000);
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
    await expect(page.getByTestId("roofing-dashboard")).toBeVisible();
    await expect(page.locator(".zrd-kpi")).toHaveCount(5);
    await page.getByLabel("Search dashboard").fill("Sarah");
    await expect(page.getByText("Sarah Johnson", { exact: true }).first()).toBeVisible();
    await page.getByLabel("Search dashboard").fill("");
    await page.getByLabel("Filter jobs by priority").selectOption("at-risk");
    await expect(page.locator(".zrd-job")).toHaveCount(1);

    await page.goto("/demo/leads");
    await expect(page.locator("[data-testid='demo-leads-table'] tbody tr")).toHaveCount(4);
    await page.getByTestId("demo-create-lead").click();
    await page.getByPlaceholder("John", { exact: true }).fill("Taylor");
    await page.getByPlaceholder("Doe", { exact: true }).fill("Morgan");
    await page.getByPlaceholder("john@company.com").fill("taylor.morgan@example.com");
    await page.getByPlaceholder("+1 (416) 555-0123").fill("416-555-0199");
    for (let index = 0; index < 5; index += 1) {
      const nextButton = page.getByRole("button", { name: "Next" });
      if (await nextButton.isVisible().catch(() => false)) await nextButton.click();
    }
    await page.getByRole("button", { name: "Add Lead", exact: true }).last().click();
    await expect(page.locator("[data-testid='demo-leads-table'] tbody tr")).toHaveCount(5);

    await page.goto("/demo/tasks");
    await page.getByTestId("demo-add-task").click();
    await page.getByPlaceholder("Enter task title").fill("Confirm Johnson material delivery");
    await page.getByTestId("demo-submit-task").click();
    await expect(page.getByText("Confirm Johnson material delivery", { exact: true }).first()).toBeVisible();

    await page.goto("/demo/kanban");
    await page.getByLabel("Actions for Prepare Johnson Residence proposal").click();
    await page.getByRole("menuitem", { name: "Move to In Progress" }).click();
    await expect(page.getByTestId("demo-kanban-column-in-progress").getByTestId("demo-kanban-card-demo-k-1").last()).toContainText("Prepare Johnson Residence proposal");

    await page.goto("/demo/roof-estimator");
    await page.getByTestId("demo-generate-roof-estimate").click();
    await expect(page.getByTestId("demo-roof-analysis").getByText("$18,750", { exact: true })).toBeVisible();

    await page.goto("/demo/invoice");
    await page.getByText("INV-2048", { exact: true }).first().click();
    await expect(page.getByTestId("demo-invoice-preview")).toBeVisible();

    await page.goto("/demo/payments");
    await page.getByTestId("demo-block-payment").first().click();
    await expect(page.getByText("This action is disabled in demo mode. Start a free trial to use it with your real customers.").first()).toBeVisible();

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

  test("finishes a configured tour on the conversion screen", async ({ page }) => {
    await page.goto("/demo");
    await page.getByTestId("demo-experience-finance").click();

    while ((await page.getByTestId("demo-tour-next").textContent())?.includes("Next")) {
      await page.getByTestId("demo-tour-next").click();
    }
    await page.getByTestId("demo-tour-next").click();

    await expect(page).toHaveURL(/\/demo\/complete$/);
    const completion = page.getByTestId("demo-complete");
    await expect(completion.getByRole("link", { name: "Start Free Trial" })).toBeVisible();
    await expect(completion.getByRole("link", { name: "Book Live Demo" })).toBeVisible();
    await expect(completion.getByRole("link", { name: "Talk to Sales" })).toBeVisible();
  });

  test("opens the sample calendar event without a production request", async ({ page }) => {
    await page.goto("/demo/calendar");
    await page.getByTestId("demo-experience-sales").click();
    await page.getByTestId("demo-tour-skip").click();
    await page.goto("/demo/calendar");
    await page.getByRole("button", { name: "agenda" }).click();
    await page.getByRole("heading", { name: "Johnson Residence roof inspection", exact: true }).click();
    await expect(page.getByRole("dialog")).toContainText("Johnson Residence roof inspection");
  });
});
