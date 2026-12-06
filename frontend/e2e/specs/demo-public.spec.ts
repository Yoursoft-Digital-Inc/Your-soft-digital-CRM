import { expect, test } from "@playwright/test";

const BLOCKED_MESSAGE = "This action is disabled in demo mode. Start a free trial to use it with your real customers.";

test.describe("public CRM demo", () => {
  test("Profile follows the reference layout and opens the edit form", async ({ page }) => {
    await page.setViewportSize({ width: 1470, height: 900 });
    await page.addInitScript(() => sessionStorage.setItem("zodo-demo-experience", "roofing-ai"));
    await page.goto("/demo/profile");
    await expect(page.getByRole("heading", { name: "Demo Admin", exact: true })).toBeVisible();
    await expect(page.locator(".profile-reference-stat-card")).toHaveCount(4);
    const statRows = await page.locator(".profile-reference-stat-card").evaluateAll((cards) => new Set(cards.map((card) => Math.round(card.getBoundingClientRect().top))).size);
    expect(statRows).toBe(1);
    await expect(page.locator(".profile-reference-office-art")).toBeVisible();
    await page.getByRole("button", { name: "Edit Profile" }).click();
    await expect(page.getByRole("dialog", { name: "Edit Employee" })).toBeVisible();
    await page.getByRole("dialog", { name: "Edit Employee" }).getByRole("button", { name: "Close" }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
  });

  test("Lead Sources matches the reference and opens its source form", async ({ page }) => {
    await page.setViewportSize({ width: 1470, height: 900 });
    await page.goto("/demo/leads/sources");
    await page.getByRole("button", { name: "Close" }).click();
    await expect(page.getByRole("heading", { name: "Lead Sources", exact: true })).toBeVisible();
    await expect(page.locator(".lead-sources-stat-card")).toHaveCount(6);
    await expect(page.getByRole("region", { name: "Lead sources overview" }).getByRole("heading", { level: 3 })).toHaveCount(4);
    const statRows = await page.locator(".lead-sources-stat-card").evaluateAll((cards) => new Set(cards.map((card) => Math.round(card.getBoundingClientRect().top))).size);
    expect(statRows).toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
    await page.locator(".lead-sources-filter-bar").getByRole("combobox").first().click();
    await page.getByRole("option", { name: "Manual" }).click();
    await expect(page.getByRole("region", { name: "Lead sources overview" }).getByRole("heading", { level: 3 })).toHaveCount(3);
    await page.getByRole("region", { name: "Lead sources overview" }).getByRole("heading", { name: "Cold Call" }).click();
    await expect(page.getByRole("dialog", { name: "Cold Call" })).toBeVisible();
    await page.getByRole("dialog", { name: "Cold Call" }).getByRole("button", { name: "Close" }).click();
    await expect(page.getByRole("button", { name: "Add Lead Source", exact: true })).toHaveCount(1);
    await page.getByRole("button", { name: "Add Lead Source", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Add Lead Source" })).toBeVisible();
  });

  test("Lead Sources keeps its source cards usable on mobile", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/demo/leads/sources");
    await page.getByRole("button", { name: "Close" }).click();
    await expect(page.getByRole("region", { name: "Lead sources overview" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Add Lead Source", exact: true })).toHaveCount(1);
    const overflow = await page.evaluate(() => document.body.scrollWidth - window.innerWidth);
    expect(overflow).toBe(0);
  });

  test("Tasks has one visible Add Task action", async ({ page }) => {
    await page.goto("/demo/tasks");
    const demoChoice = page.getByRole("button", { name: "Close" });
    await demoChoice.waitFor({ state: "visible" });
    await demoChoice.click();
    await expect(page.getByRole("button", { name: "Add Task", exact: true })).toHaveCount(1);
    await page.getByRole("button", { name: "Add Task", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Create Task" })).toBeVisible();
  });

  test("Tasks keeps five compact summary cards in one desktop row", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/demo/tasks");
    await page.getByRole("dialog", { name: "Choose your demo experience" }).getByRole("button", { name: "Close" }).click();
    await expect(page.locator(".tk-stat-card")).toHaveCount(5);

    for (const width of [1280, 1470]) {
      await page.setViewportSize({ width, height: 900 });
      const layout = await page.locator(".tk-stat-card").evaluateAll((cards) => ({
        rows: new Set(cards.map((card) => (card as HTMLElement).offsetTop)).size,
        tallest: Math.max(...cards.map((card) => card.getBoundingClientRect().height)),
        clipped: cards.some((card) => card.scrollWidth > card.clientWidth),
        pageWidth: document.documentElement.scrollWidth,
        viewportWidth: window.innerWidth,
      }));
      expect(layout.rows, `${width}px row count`).toBe(1);
      expect(layout.tallest, `${width}px card height`).toBeLessThanOrEqual(116);
      expect(layout.clipped, `${width}px card overflow`).toBe(false);
      expect(layout.pageWidth, `${width}px page width`).toBeLessThanOrEqual(layout.viewportWidth);
    }
  });

  test("renders the backend-connected reference dashboard on desktop and mobile", async ({ page }) => {
    await page.goto("/demo");
    await expect(page).toHaveURL(/\/demo$/);
    await page.getByTestId("demo-experience-jobs").click();
    await page.getByTestId("guidance-card").getByRole("button", { name: "Skip tour", exact: true }).click();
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
    await page.getByTestId("guidance-card").getByRole("button", { name: "Skip tour", exact: true }).click();
    await page.goto("/demo");

    const dashboardToggle = page.getByTestId("workspace-theme-toggle");
    await expect(dashboardToggle).toHaveAttribute("aria-label", "Switch to dark mode");
    await dashboardToggle.click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await expect(page.locator("aside.zodo-reference-sidebar")).toHaveClass(/zodo-reference-sidebar-dark/);
    await expect(page.locator("aside.zodo-reference-sidebar")).toHaveCSS("background-color", "rgb(14, 16, 37)"); // Planora --sidebar-background (dark)

    await page.goto("/demo/kanban");
    await expect(page.locator("html")).toHaveClass(/dark/);
    await expect(page.locator("aside.zodo-reference-sidebar")).toHaveClass(/zodo-reference-sidebar-dark/);
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);

    await page.goto("/demo/letterbox");
    await expect(page.locator("html")).toHaveClass(/dark/);
    await expect(page.locator(".zodo-mail-reference .zm-inbox-card")).toHaveCSS("background-color", "rgb(29, 32, 68)");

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

    await page.goto("/demo");
    await expect(page).toHaveURL(/\/demo$/);
    await expect(page.getByTestId("demo-experience-modal")).toBeVisible();
    await expect(page.getByText("Recommended")).toBeVisible();

    await page.getByTestId("demo-experience-roofing-ai").click();
    await expect(page.getByTestId("guidance-card")).toBeVisible();
    await page.getByTestId("guidance-card").getByRole("button", { name: "Skip step", exact: true }).click();
    await page.getByTestId("guidance-card").getByRole("button", { name: "Previous", exact: true }).click();
    await page.getByTestId("guidance-card").getByRole("button", { name: "Skip tour", exact: true }).click();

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
    await page.getByTestId("workspace-command-bar").getByRole("button", { name: "Add Lead" }).click();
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
    await page.getByTestId("workspace-command-bar").getByRole("button", { name: "Add Task" }).click();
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
      { id: "jobs", firstRoute: /\/demo\/projects$/, firstTitle: "Review a job" },
      { id: "finance", firstRoute: /\/demo\/quotes$/, firstTitle: "Review an estimate" },
      { id: "roofing-ai", firstRoute: /\/demo\/roof-estimator$/, firstTitle: "Explore AI estimation" },
      { id: "admin", firstRoute: /\/demo\/employees$/, firstTitle: "Review your team" },
    ] as const;

    await page.goto("/demo");

    for (const experience of experiences) {
      await page.evaluate(() => {
        sessionStorage.removeItem("zodo-demo-experience");
        sessionStorage.removeItem("zodo:guidance:v1:demo");
      });
      await page.reload();
      const modal = page.getByTestId("demo-experience-modal");
      await expect(modal).toBeVisible();
      await expect(modal.locator("[data-testid^='demo-experience-']")).toHaveCount(5);
      await expect(page.getByTestId("demo-experience-roofing-ai")).toContainText("Recommended");

      await page.getByTestId(`demo-experience-${experience.id}`).click();
      await expect(page).toHaveURL(experience.firstRoute);
      const tour = page.getByTestId("guidance-card");
      await expect(tour).toContainText(experience.firstTitle);
      await expect(tour).toContainText("Step 1 of");
      await page.getByTestId("guidance-card").getByRole("button", { name: "Skip step", exact: true }).click();
      await page.getByTestId("guidance-card").getByRole("button", { name: "Previous", exact: true }).click();
      await expect(tour).toContainText(experience.firstTitle);
      await page.getByTestId("guidance-card").getByRole("button", { name: "Skip tour", exact: true }).click();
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
    await page.getByTestId("guidance-card").getByRole("button", { name: "Skip tour", exact: true }).click();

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
    await expect(page.getByText("Demo preview does not load mailbox configuration.", { exact: true })).toBeVisible();
    for (const provider of ["github", "openai", "google-drive", "whatsapp"]) {
      const card = page.locator(`[data-integration-id="${provider}"]`);
      await expect(card.getByText("Coming soon", { exact: true })).toBeVisible();
      await expect(card.getByRole("button")).toHaveCount(0);
    }
    const emailSettingsButtons = page.getByRole("button", { name: "Email Settings", exact: true });
    await expect(emailSettingsButtons).toHaveCount(2);
    await expect(emailSettingsButtons.nth(0)).toBeDisabled();
    await expect(emailSettingsButtons.nth(1)).toBeDisabled();
    await page.getByRole("button", { name: "Configured", exact: true }).click();
    await expect(page.getByText("Configured integrations cannot be verified yet.", { exact: true })).toBeVisible();
    await expect(page.locator("[data-integration-id]")).toHaveCount(0);
    await page.getByRole("button", { name: "API Keys", exact: true }).click();
    await expect(page.getByRole("heading", { name: "API key management unavailable", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: /Generate Key/i })).toHaveCount(0);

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
    await expect(page.getByTestId("guidance-card")).toBeVisible();
    await expect(page.getByTestId("demo-persistent-cta")).toBeVisible();

    const tourBox = await page.getByTestId("guidance-card").boundingBox();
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

    await expect(page.getByTestId("guidance-card")).toBeVisible();
    for (let step = 0; step < 4; step++) {
      await page.getByTestId("guidance-card").getByRole("button", { name: "Skip step", exact: true }).click();
    }
    await page.getByRole("button", { name: "Explore options for your team" }).click();

    await expect(page).toHaveURL(/\/demo\/complete$/);
    const completion = page.getByTestId("demo-complete");
    await expect(completion.getByRole("link", { name: "Start Free Trial" })).toBeVisible();
    await expect(completion.getByRole("link", { name: "Book Live Demo" })).toBeVisible();
    await expect(completion.getByRole("link", { name: "Talk to Sales" })).toBeVisible();
  });

  test("opens the sample calendar event without a production request", async ({ page }) => {
    await page.goto("/demo/calendar");
    await page.getByTestId("demo-experience-sales").click();
    await page.getByTestId("guidance-card").getByRole("button", { name: "Skip tour", exact: true }).click();
    await page.goto("/demo/calendar");
    await page.getByRole("button", { name: "Agenda", exact: true }).click();
    await page.getByRole("heading", { name: "Johnson Residence roof inspection", exact: true }).click();
    await expect(page.getByRole("dialog")).toContainText("Johnson Residence roof inspection");
  });
});
