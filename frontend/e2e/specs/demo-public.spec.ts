import { expect, test } from "@playwright/test";

const BLOCKED_MESSAGE = "This action is disabled in demo mode. Start a free trial to use it with your real customers.";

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

  test("keeps the selected light or dark sidebar theme on every route", async ({ page }) => {
    await page.goto("/demo");
    await page.getByTestId("demo-experience-jobs").click();
    await page.getByTestId("demo-tour-skip").click();
    await page.goto("/demo");

    const dashboardToggle = page.getByTestId("workspace-theme-toggle");
    await expect(dashboardToggle).toHaveAttribute("aria-label", "Switch to dark mode");
    await dashboardToggle.click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await expect(page.locator("aside.zodo-reference-sidebar")).toHaveClass(/zodo-reference-sidebar-dark/);
    await expect(page.locator("aside.zodo-reference-sidebar")).toHaveCSS("background-color", "rgb(30, 30, 63)");

    await page.goto("/demo/kanban");
    await expect(page.locator("html")).toHaveClass(/dark/);
    await expect(page.locator("aside.zodo-reference-sidebar")).toHaveClass(/zodo-reference-sidebar-dark/);
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);

    await page.goto("/demo/letterbox");
    await expect(page.locator("html")).toHaveClass(/dark/);
    await expect(page.locator(".zodo-mail-reference .zm-inbox-card")).toHaveCSS("background-color", "rgb(28, 27, 45)");

    await page.goto("/demo/kanban");
    const kanbanToggle = page.getByTestId("workspace-theme-toggle");
    await expect(kanbanToggle).toHaveAttribute("aria-label", "Switch to light mode");
    await kanbanToggle.click();
    await expect(page.locator("html")).toHaveClass(/light/);
    await expect(page.locator("aside.zodo-reference-sidebar")).toHaveClass(/zodo-reference-sidebar-light/);
    await expect(page.locator("aside.zodo-reference-sidebar")).toHaveCSS("background-color", "rgb(255, 255, 255)");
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
    await expect(page.getByText(BLOCKED_MESSAGE).first()).toBeVisible();

    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login$/);
    expect(mutationRequests).toEqual([]);
  });

  test("configures a distinct guided tour for every experience", async ({ page }) => {
    test.setTimeout(90_000);
    const experiences = [
      { id: "sales", firstRoute: /\/demo\/leads$/, firstTitle: "Capture a lead" },
      { id: "jobs", firstRoute: /\/demo\/projects$/, firstTitle: "Review active jobs" },
      { id: "finance", firstRoute: /\/demo\/quotes$/, firstTitle: "Review estimates" },
      { id: "roofing-ai", firstRoute: /\/demo\/leads$/, firstTitle: "Start with a roofing lead" },
      { id: "admin", firstRoute: /\/demo\/employees$/, firstTitle: "Review employees" },
    ] as const;

    await page.goto("/demo");

    for (const experience of experiences) {
      await page.evaluate(() => sessionStorage.removeItem("zodo-demo-experience"));
      await page.reload();
      const modal = page.getByTestId("demo-experience-modal");
      await expect(modal).toBeVisible();
      await expect(modal.locator("[data-testid^='demo-experience-']")).toHaveCount(5);
      await expect(page.getByTestId("demo-experience-roofing-ai")).toContainText("Recommended");

      await page.getByTestId(`demo-experience-${experience.id}`).click();
      await expect(page).toHaveURL(experience.firstRoute);
      const tour = page.getByTestId("demo-tour-card");
      await expect(tour).toContainText(experience.firstTitle);
      await expect(tour).toContainText("Step 1 of");
      await page.getByTestId("demo-tour-next").click();
      await page.getByTestId("demo-tour-prev").click();
      await expect(tour).toContainText(experience.firstTitle);
      await page.getByTestId("demo-tour-skip").click();
      await expect(tour).toBeHidden();
    }
  });

  test("previews customer records and blocks every audited dangerous action", async ({ page }) => {
    test.setTimeout(120_000);
    const mutationRequests: Array<{ method: string; url: string }> = [];
    page.on("request", (request) => {
      if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method()) && request.url().includes("/api/")) {
        mutationRequests.push({ method: request.method(), url: request.url() });
      }
    });

    await page.goto("/demo");
    await page.getByTestId("demo-experience-sales").click();
    await page.getByTestId("demo-tour-skip").click();

    await page.goto("/demo/quotes");
    await page.getByRole("row", { name: /EST-1001/ }).click();
    const estimateDialog = page.getByRole("dialog");
    await expect(estimateDialog.getByRole("heading", { name: "EST-1001" })).toBeVisible();
    await expect(estimateDialog).toContainText("$18,750");
    await estimateDialog.getByRole("button", { name: "Close" }).click();

    await page.goto("/demo/letterbox");
    await expect(page.getByTestId("zodo-mail-workspace")).toBeVisible();
    await expect(page.getByTestId("zodo-mail-header")).toBeVisible();
    await expect(page.getByTestId("zodo-mail-row")).toHaveCount(6);
    await page.getByText("Storm damage photos attached", { exact: true }).first().click();
    await expect(page.getByRole("heading", { name: "Storm damage photos attached" })).toBeVisible();
    await page.getByRole("button", { name: "Delete email" }).click();
    await expect(page.getByText(BLOCKED_MESSAGE).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Storm damage photos attached" })).toBeVisible();
    await page.getByRole("button", { name: "Compose" }).click();
    const composeDialog = page.getByRole("dialog", { name: "New Message" });
    await composeDialog.getByPlaceholder("recipient@email.com").fill("sarah.johnson@example.com");
    await composeDialog.getByPlaceholder("Email subject").fill("Demo inspection follow-up");
    await composeDialog.getByRole("button", { name: "Send", exact: true }).click();
    await expect(page.getByText(BLOCKED_MESSAGE).first()).toBeVisible();

    await page.goto("/demo/chats?conversationId=chat-johnson");
    const chatInput = page.getByPlaceholder("Type a message...");
    await chatInput.fill("This message must stay inside the demo.");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByText(BLOCKED_MESSAGE).first()).toBeVisible();

    await page.goto("/demo/leads");
    const sarahRow = page.getByRole("row", { name: /Sarah Johnson/ });
    await sarahRow.getByRole("button").last().click();
    await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
    const deleteDialog = page.getByRole("alertdialog");
    await deleteDialog.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByText(BLOCKED_MESSAGE).first()).toBeVisible();
    await expect(sarahRow).toBeVisible();

    await page.goto("/demo/users");
    await page.getByRole("button", { name: "Invite Users" }).first().click();
    const inviteDialog = page.getByRole("dialog", { name: "Invite Team Members" });
    await inviteDialog.getByPlaceholder(/one@company\.com/).fill("crew.member@example.com");
    await inviteDialog.getByRole("button", { name: "Send Invitations" }).click();
    await expect(page.getByText(BLOCKED_MESSAGE).first()).toBeVisible();

    await page.goto("/demo/workspace/integrations");
    await page.getByTestId("demo-block-integration").first().click();
    await expect(page.getByText(BLOCKED_MESSAGE).first()).toBeVisible();
    await expect(page.getByText("10 connected", { exact: false }).first()).toBeVisible();

    await page.goto("/demo/payments");
    await page.getByTestId("demo-block-payment").click();
    await expect(page.getByText(BLOCKED_MESSAGE).first()).toBeVisible();

    expect(mutationRequests).toEqual([]);
  });

  test("keeps critical demo surfaces usable on mobile", async ({ page }) => {
    test.setTimeout(90_000);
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

    for (const viewport of [
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(viewport);
      for (const route of ["/demo/letterbox", "/demo/payments", "/demo/profile", "/demo/support/faq"]) {
        await page.goto(route);
        await expect(page.getByTestId("crm-reference-workspace")).toBeVisible();
        if (route === "/demo/letterbox") {
          await expect(page.getByTestId("zodo-mail-workspace")).toBeVisible();
          await expect(page.getByText("Sarah Johnson", { exact: true }).first()).toBeVisible();
        }
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow, `${route} should fit ${viewport.width}px`).toBeLessThanOrEqual(2);
        await expect(page.getByTestId("demo-mode-badge")).toBeVisible();
      }
    }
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
