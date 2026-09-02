import { expect, test, type Page, type Route } from "@playwright/test";

const FEATURES = [
  "calendar",
  "tasks",
  "leads",
  "clients",
  "finance",
  "letterbox",
  "support",
  "chat",
  "projects",
  "kanban",
  "timeTracking",
  "files",
  "team",
  "roofEstimator",
  "analytics",
  "reports",
  "aiAssistant",
];

const ROUTES = [
  "/dashboard",
  "/tasks",
  "/calendar",
  "/leads",
  "/leads/pipeline",
  "/leads/sources",
  "/leads/lead-sarah",
  "/lead-sources/source-referral",
  "/client-list",
  "/client-list/add",
  "/client-list/client-sarah",
  "/client-list/client-sarah/edit",
  "/client-contact-list",
  "/contacts",
  "/clients/groups",
  "/crm",
  "/projects",
  "/projects/active",
  "/projects/archived",
  "/projects/templates",
  "/projects/add",
  "/projects/project-johnson",
  "/projects/project-johnson/edit",
  "/jobs",
  "/jobs/active",
  "/jobs/archived",
  "/jobs/templates",
  "/kanban",
  "/time-tracking",
  "/filemanager",
  "/inspections",
  "/inspections/new",
  "/inspections/inspection-johnson",
  "/insurance-claims",
  "/invoice",
  "/invoice/list",
  "/invoice/create",
  "/invoice/invoice-johnson",
  "/invoice/invoice-johnson/edit",
  "/payments",
  "/quotes",
  "/documents",
  "/employees",
  "/employees/all",
  "/employees/departments",
  "/employees/attendance",
  "/employees/leave-requests",
  "/users",
  "/roles",
  "/reports",
  "/reports/sales",
  "/reports/revenue",
  "/reports/expenses",
  "/reports/custom",
  "/analytics",
  "/notifications",
  "/letterbox",
  "/chats",
  "/support/tickets",
  "/support/knowledge-base",
  "/support/faq",
  "/help",
  "/profile",
  "/settings",
  "/settings/general",
  "/settings/company",
  "/settings/billing",
  "/settings/email",
  "/settings/security",
  "/settings/notifications",
  "/settings/team",
  "/settings/profile",
  "/settings/integrations",
  "/settings/integrations/whatsapp",
  "/integrations/whatsapp",
  "/workspace/integrations",
  "/roof-estimator",
  "/roof-estimator/new",
  "/roof-estimator/estimate-johnson/edit",
  "/roof-estimator/editor",
  "/construction-estimator",
  "/construction-estimator/estimate-johnson",
] as const;

const RESPONSIVE_ROUTES = ROUTES;

const REDIRECT_TARGETS: Partial<Record<(typeof ROUTES)[number], string>> = {
  "/client-contact-list": "/contacts",
  "/settings/profile": "/profile",
};

function success(data: unknown = []) {
  return {
    success: true,
    data,
    pagination: { page: 1, limit: 200, total: 0, totalPages: 1 },
    meta: { page: 1, limit: 200, total: 0, totalPages: 1 },
  };
}

function fixtureFor(pathname: string): unknown {
  if (pathname.endsWith("/permissions/current")) {
    return success({
      employee: { id: "ui-admin", role: { name: "Admin" } },
      permissions: [],
    });
  }

  if (pathname.endsWith("/settings/general")) {
    return success({
      timezone: "America/Toronto",
      dateFormat: "MM/DD/YYYY",
      currency: "CAD",
      language: "en",
      theme: "light",
    });
  }

  if (pathname.endsWith("/settings/company/branding")) {
    return success({ companyName: "ZODO Roofing CRM", logoUrl: null });
  }

  if (pathname.endsWith("/settings/company")) {
    return success({
      name: "ZODO Roofing CRM",
      email: "workspace@example.test",
      phone: "+1 416 555 0100",
      address: "Toronto, ON",
      taxNumber: "",
    });
  }

  if (pathname.endsWith("/settings/billing")) {
    return success({
      key: "PROFESSIONAL",
      name: "Professional",
      description: "Growing roofing teams",
      billingCycle: "MONTHLY",
      status: "ACTIVE",
      monthlyRate: 99,
      yearlyRate: 990,
      currentRate: 99,
      totalPaid: 0,
      nextBillingDate: null,
      subscribedSince: null,
      cancelledAt: null,
      features: [],
      availablePlans: [],
      usage: {
        users: { used: 1, limit: 10, percent: 10, remaining: 9 },
        contacts: { used: 0, limit: 1000, percent: 0, remaining: 1000 },
        storage: { usedBytes: 0, limitBytes: 10737418240, percent: 0, remainingBytes: 10737418240 },
        apiCalls: { used: 0, limit: 10000, percent: 0, remaining: 10000 },
      },
    });
  }

  if (pathname.endsWith("/settings/email")) {
    return success({
      smtp: { configured: false },
      imap: { configured: false },
      templates: [],
    });
  }

  if (pathname.endsWith("/settings/security")) {
    return success({ enforce2FA: false, passwordMinLength: 8, sessionTimeoutMinutes: 60, ipWhitelist: [] });
  }

  if (pathname.endsWith("/settings/notifications")) {
    return success({
      emailNotifications: true,
      pushNotifications: true,
      desktopNotifications: false,
      weeklyDigest: true,
      productUpdates: true,
    });
  }

  if (pathname.endsWith("/sessions/current-status")) {
    return success({ active: true });
  }

  if (pathname.endsWith("/employees/attendance/current")) {
    return success(null);
  }

  if (pathname.endsWith("/employees/attendance/summary") || pathname.endsWith("/employees/attendance/summary/my")) {
    return success({
      totalEmployees: 0,
      presentCount: 0,
      absentCount: 0,
      lateCount: 0,
      halfDayCount: 0,
      onLeaveCount: 0,
      totalWorkingDays: 0,
      averageCheckIn: null,
      averageWorkHours: 0,
      overtimeHours: 0,
    });
  }

  if (pathname.endsWith("/files/storage")) {
    return success({
      totalUsed: 0,
      totalLimit: 10 * 1024 * 1024 * 1024,
      fileCount: 0,
      breakdown: { documents: 0, images: 0, videos: 0, audio: 0, other: 0 },
    });
  }

  if (pathname.endsWith("/projects/stats/summary")) {
    return success({ total: 0, active: 0, completed: 0, onHold: 0, archived: 0 });
  }

  if (pathname.endsWith("/projects/kanban")) {
    return success({ stages: [], projects: [] });
  }

  if (pathname.endsWith("/tasks/kanban")) {
    return success([
      {
        status: "TODO",
        tasks: [
          {
            id: "kanban-task-1",
            title: "Schedule Johnson roof inspection",
            description: "Confirm access with the homeowner",
            status: "TODO",
            priority: "HIGH",
            tags: ["inspection"],
            dueDate: "2026-09-02T14:00:00.000Z",
            createdAt: "2026-08-30T12:00:00.000Z",
          },
        ],
      },
    ]);
  }

  if (pathname.endsWith("/tasks")) {
    return success([
      {
        id: "task-1",
        title: "Inspect Johnson Residence",
        description: "Document storm damage before preparing the estimate.",
        status: "TODO",
        priority: "HIGH",
        category: "inspection",
        tags: ["roofing", "inspection"],
        createdAt: "2026-08-30T12:00:00.000Z",
        updatedAt: "2026-08-30T12:00:00.000Z",
      },
    ]);
  }

  if (pathname.endsWith("/lead-sources/statistics")) {
    return success({
      totalSources: 0,
      activeSources: 0,
      totalLeads: 0,
      totalConverted: 0,
      totalRevenue: 0,
      avgConversionRate: 0,
    });
  }

  if (pathname.endsWith("/lead-sources/stats/summary")) {
    return success({
      totalSources: 4,
      activeSources: 3,
      totalLeads: 42,
      totalConverted: 11,
      totalRevenue: 84500,
      avgConversionRate: 26.2,
    });
  }

  if (pathname.endsWith("/lead-sources")) {
    return success([
      {
        id: "source-referral",
        name: "Referral",
        sourceType: "REFERRAL",
        category: "MANUAL",
        integrationStatus: "CONNECTED",
        status: "ACTIVE",
        totalLeads: 18,
        convertedLeads: 7,
        totalRevenue: 46750,
        autoAssign: true,
        sendWelcomeEmail: true,
        createFollowupTask: true,
        createdAt: "2026-06-01T12:00:00.000Z",
      },
      {
        id: "source-google",
        name: "Google Ads",
        sourceType: "GOOGLE_ADS",
        category: "DIGITAL",
        integrationStatus: "CONNECTED",
        status: "ACTIVE",
        totalLeads: 12,
        convertedLeads: 2,
        totalRevenue: 18750,
        autoAssign: true,
        sendWelcomeEmail: true,
        createFollowupTask: true,
        createdAt: "2026-06-02T12:00:00.000Z",
      },
      {
        id: "source-website",
        name: "Website",
        sourceType: "WEBSITE",
        category: "DIGITAL",
        integrationStatus: "CONNECTED",
        status: "ACTIVE",
        totalLeads: 9,
        convertedLeads: 2,
        totalRevenue: 19000,
        autoAssign: true,
        sendWelcomeEmail: true,
        createFollowupTask: true,
        createdAt: "2026-06-03T12:00:00.000Z",
      },
      {
        id: "source-trade-show",
        name: "Trade Show",
        sourceType: "TRADE_SHOW",
        category: "MANUAL",
        integrationStatus: "DISCONNECTED",
        status: "PAUSED",
        totalLeads: 3,
        convertedLeads: 0,
        totalRevenue: 0,
        autoAssign: false,
        sendWelcomeEmail: false,
        createFollowupTask: false,
        createdAt: "2026-06-04T12:00:00.000Z",
      },
    ]);
  }

  if (pathname.endsWith("/leads/insurance-claims")) {
    return success([
      {
        id: "claim-johnson",
        leadId: "lead-sarah",
        tenantId: "tenant-reference",
        claimNumber: "CLM-2026-1842",
        insuranceEstimateACV: 15400,
        recoverableDepreciation: 3350,
        fullRCVAmount: 18750,
        deductibleAmount: 1500,
        supplementNeeded: false,
        supplementAmount: null,
        supplementStatus: null,
        mortgageCompanyName: null,
        mortgageCompanyAddress: null,
        mortgageLoanNumber: null,
        claimStatus: "In Review",
        claimNotes: "Adjuster inspection completed.",
        createdById: "ui-admin",
        createdAt: "2026-08-20T12:00:00.000Z",
        updatedAt: "2026-08-30T12:00:00.000Z",
        lead: {
          id: "lead-sarah",
          firstName: "Sarah",
          lastName: "Johnson",
          companyName: null,
          email: "sarah.johnson@example.test",
          phone: "+1 416 555 0142",
          propertyAddress: "114 Cedar Avenue",
          city: "Toronto",
          state: "ON",
          zipCode: "M4B 1B3",
        },
      },
      {
        id: "claim-wilson",
        leadId: "lead-wilson",
        tenantId: "tenant-reference",
        claimNumber: "CLM-2026-1730",
        insuranceEstimateACV: 27800,
        recoverableDepreciation: 4600,
        fullRCVAmount: 32400,
        deductibleAmount: 2500,
        supplementNeeded: true,
        supplementAmount: 2800,
        supplementStatus: "Submitted",
        mortgageCompanyName: "Northshore Commercial Lending",
        mortgageCompanyAddress: null,
        mortgageLoanNumber: null,
        claimStatus: "Approved",
        claimNotes: null,
        createdById: "ui-admin",
        createdAt: "2026-07-14T12:00:00.000Z",
        updatedAt: "2026-08-28T12:00:00.000Z",
        lead: {
          id: "lead-wilson",
          firstName: "David",
          lastName: "Wilson",
          companyName: "Wilson Property Group",
          email: "david.wilson@example.test",
          phone: "+1 905 555 0131",
          propertyAddress: "480 Lakeshore Road East",
          city: "Oakville",
          state: "ON",
          zipCode: "L6J 1H6",
        },
      },
    ]);
  }

  if (pathname.endsWith("/clients")) {
    return success([
      {
        id: "client-sarah",
        clientName: "Sarah Johnson",
        clientType: "RESIDENTIAL",
        contactName: "Sarah Johnson",
        primaryEmail: "sarah.johnson@example.test",
        primaryPhone: "+1 416 555 0142",
        city: "Toronto",
        province: "ON",
        status: "ACTIVE",
        totalRevenue: 18750,
        outstandingBalance: 5625,
        leadSource: "Website",
        tags: ["storm damage"],
        createdAt: "2026-07-10T12:00:00.000Z",
      },
      {
        id: "client-northview",
        clientName: "Northview Plaza Management",
        companyName: "Northview Plaza Management",
        clientType: "COMMERCIAL",
        contactName: "Michael Chen",
        primaryEmail: "facilities@northview.example.test",
        primaryPhone: "+1 905 555 0186",
        city: "Mississauga",
        province: "ON",
        status: "ACTIVE",
        totalRevenue: 32400,
        outstandingBalance: 12960,
        leadSource: "Referral",
        tags: ["commercial"],
        createdAt: "2026-06-20T12:00:00.000Z",
      },
      {
        id: "client-patel",
        clientName: "Patel Family Homes",
        clientType: "RESIDENTIAL",
        contactName: "Priya Patel",
        primaryEmail: "priya.patel@example.test",
        primaryPhone: "+1 647 555 0172",
        city: "Brampton",
        province: "ON",
        status: "ACTIVE",
        totalRevenue: 2850,
        outstandingBalance: 0,
        leadSource: "Emergency call",
        tags: ["repair"],
        createdAt: "2026-08-05T12:00:00.000Z",
      },
    ]);
  }

  if (pathname.endsWith("/wallet")) {
    return success({ balance: 0, currency: "CAD" });
  }

  if (pathname.endsWith("/notifications/counts")) {
    return success({ unread: 0, total: 0 });
  }

  if (pathname.endsWith("/support-tickets/stats")) {
    return success({ total: 0, open: 0, inProgress: 0, resolved: 0 });
  }

  if (pathname.includes("/analytics/")) {
    return success({});
  }

  if (pathname.endsWith("/reports/sales-summary")) {
    return success({
      totalProjects: 0,
      completedProjects: 0,
      cancelledProjects: 0,
      openProjects: 0,
      totalRevenue: 0,
      winRate: 0,
      avgDealCycle: 0,
      avgDealSize: 0,
    });
  }

  if (pathname.includes("/reports/")) {
    return success([]);
  }

  if (pathname.endsWith("/permissions/modules")) {
    return success([]);
  }

  return success([]);
}

async function seedWorkspace(page: Page) {
  await page.addInitScript(({ features }) => {
    if (sessionStorage.getItem("disable-reference-ui-seed") === "true") {
      return;
    }

    const employee = {
      id: "ui-admin",
      firstName: "UI",
      lastName: "Admin",
      email: "ui-admin@example.test",
      role: { id: "admin", name: "Admin" },
      roleName: "Admin",
    };

    localStorage.setItem("accessToken", "reference-ui-token");
    localStorage.setItem("token", "reference-ui-token");
    localStorage.setItem("user", JSON.stringify(employee));
    localStorage.setItem("employee", JSON.stringify(employee));
    localStorage.setItem("permissions", JSON.stringify([]));
    localStorage.setItem("tenant", JSON.stringify({ plan: "premium", onboardingCompleted: true }));
    localStorage.setItem("availableFeatures", JSON.stringify(features));
    localStorage.setItem("enabledFeatures", JSON.stringify(features));
    localStorage.setItem("onboardingCompleted", "true");
  }, { features: FEATURES });

  await page.route("**/api/v1/**", async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());

    if (request.method() === "POST" && url.pathname.endsWith("/tasks")) {
      const payload = request.postDataJSON() as Record<string, unknown>;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(success({
          id: "task-created",
          ...payload,
          createdAt: "2026-08-30T13:00:00.000Z",
          updatedAt: "2026-08-30T13:00:00.000Z",
        })),
      });
      return;
    }

    if (request.method() === "PUT" && url.pathname.endsWith("/tasks/kanban-task-1")) {
      const payload = request.postDataJSON() as Record<string, unknown>;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(success({
          id: "kanban-task-1",
          title: "Schedule Johnson roof inspection",
          priority: "HIGH",
          tags: ["inspection"],
          createdAt: "2026-08-30T12:00:00.000Z",
          ...payload,
        })),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(fixtureFor(url.pathname)),
    });
  });
}

async function expectReferenceShell(page: Page, route: string) {
  await page.goto(route, { waitUntil: "domcontentloaded" });
  const expectedRoute = REDIRECT_TARGETS[route as (typeof ROUTES)[number]] || route;
  await expect(page).toHaveURL(new RegExp(`${expectedRoute.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:[/?#]|$)`));
  await expect(page.getByTestId("crm-reference-workspace")).toBeVisible();
  await expect(page.getByTestId("not-found-page"), `${route} should render its CRM module`).toHaveCount(0);
  await expect(page.locator("aside.zodo-reference-sidebar")).toBeVisible();
  await expect(page.locator("aside.zodo-reference-sidebar")).toHaveCSS("width", "240px");

  await expect.poll(async () => page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))).toEqual(expect.objectContaining({ clientWidth: page.viewportSize()?.width }));

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `${route} should not create page-level horizontal overflow`).toBeLessThanOrEqual(2);
}

test.beforeEach(async ({ page }) => {
  await seedWorkspace(page);
});

test("every mapped production module uses the reference CRM shell", async ({ page }, testInfo) => {
  test.setTimeout(7 * 60 * 1000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  for (const route of ROUTES) {
    await expectReferenceShell(page, route);
    if (route === "/insurance-claims") {
      const claimsTable = page.getByRole("table");
      await expect(claimsTable.getByText("Sarah Johnson", { exact: true })).toBeVisible();
      await expect(claimsTable.getByText("CLM-2026-1842", { exact: true })).toBeVisible();
    }
    if (["/leads/sources", "/client-list", "/invoice", "/employees", "/workspace/integrations"].includes(route)) {
      await page.waitForTimeout(650);
      await testInfo.attach(`${route.replaceAll("/", "-").slice(1)}-desktop.png`, {
        body: await page.screenshot({ fullPage: false }),
        contentType: "image/png",
      });
    }
  }

  expect(pageErrors, "mapped CRM modules should not raise uncaught browser errors").toEqual([]);
});

test("critical modules remain contained at tablet and mobile widths", async ({ page }, testInfo) => {
  test.setTimeout(8 * 60 * 1000);

  for (const viewport of [
    { name: "tablet", width: 768, height: 1024 },
    { name: "mobile", width: 390, height: 844 },
  ]) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });

    for (const route of RESPONSIVE_ROUTES) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await expect(page.getByTestId("crm-reference-workspace")).toBeVisible();
      await page.waitForTimeout(450);

      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${route} should fit the ${viewport.name} viewport`).toBeLessThanOrEqual(2);
    }

    await page.goto("/tasks", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(900);

    if (viewport.name === "mobile") {
      const title = page.getByRole("heading", { name: "Tasks", exact: true });
      await expect.poll(async () => Math.round((await title.boundingBox())?.y || 0)).toBeGreaterThanOrEqual(56);
      await expect.poll(async () => Math.round((await title.boundingBox())?.y || 0)).toBeLessThanOrEqual(76);

      await page.evaluate(() => window.scrollTo(0, 620));
      await expect.poll(async () => Math.round((await title.boundingBox())?.y || 0)).toBeGreaterThanOrEqual(56);
      await expect.poll(async () => Math.round((await title.boundingBox())?.y || 0)).toBeLessThanOrEqual(76);
      await page.evaluate(() => window.scrollTo(0, 0));
    }

    await testInfo.attach(`tasks-${viewport.name}.png`, {
      body: await page.screenshot({ fullPage: false }),
      contentType: "image/png",
    });

    await page.goto("/insurance-claims", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("insurance-claims-page")).toBeVisible();
    await expect(page.locator(".animate-pulse")).toHaveCount(0);
    await testInfo.attach(`insurance-claims-${viewport.name}.png`, {
      body: await page.screenshot({ fullPage: false }),
      contentType: "image/png",
    });
  }
});

test("normal protected routes still redirect visitors without a session", async ({ page }) => {
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  await page.evaluate(() => {
    sessionStorage.setItem("disable-reference-ui-seed", "true");
    localStorage.clear();
  });
  await page.goto("/tasks", { waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(/\/login$/);
});

test("shared navigation and task CRUD keep their production API contracts", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/tasks", { waitUntil: "domcontentloaded" });

  const sidebar = page.locator("aside.zodo-reference-sidebar");
  await expect(sidebar.getByRole("link", { name: "Dashboard" })).not.toHaveAttribute("aria-current", "page");
  await expect(sidebar.getByRole("link", { name: "Tasks" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByText("Inspect Johnson Residence", { exact: true }).first()).toBeVisible();

  await page.getByRole("button", { name: "Add Task" }).first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Create Task" })).toBeVisible();

  const createButton = dialog.getByRole("button", { name: "Create Task" });
  await expect(createButton).toBeDisabled();
  await dialog.getByPlaceholder("Enter task title").fill("Call Sarah with inspection window");
  await expect(createButton).toBeEnabled();

  const createRequestPromise = page.waitForRequest((request) =>
    request.method() === "POST" && new URL(request.url()).pathname.endsWith("/api/v1/tasks")
  );
  await createButton.click();
  const createRequest = await createRequestPromise;
  expect(createRequest.postDataJSON()).toMatchObject({
    title: "Call Sarah with inspection window",
    status: "TODO",
    priority: "MEDIUM",
  });

  await expect(page.getByText("Task Created", { exact: true })).toBeVisible();
  const createdTask = page.getByText("Call Sarah with inspection window", { exact: true }).first();
  await expect(createdTask).toBeVisible();

  const search = page.getByPlaceholder("Search tasks...");
  await search.fill("no matching task");
  await expect(createdTask).toBeHidden();
  await search.fill("");
  await expect(createdTask).toBeVisible();

  await createdTask.click();
  const details = page.getByRole("dialog");
  await details.getByRole("button", { name: "Delete" }).click();
  const confirmation = page.getByRole("alertdialog");
  await expect(confirmation.getByRole("heading", { name: "Delete Task" })).toBeVisible();

  const deleteRequestPromise = page.waitForRequest((request) =>
    request.method() === "DELETE" && new URL(request.url()).pathname.endsWith("/api/v1/tasks/task-created")
  );
  await confirmation.getByRole("button", { name: "Delete", exact: true }).click();
  await deleteRequestPromise;
  await expect(page.getByText("Task Deleted", { exact: true })).toBeVisible();
  await expect(createdTask).toBeHidden();

  await sidebar.getByRole("link", { name: "Calendar" }).click();
  await expect(page).toHaveURL(/\/calendar$/);
  await expect(page.getByTestId("crm-reference-workspace")).toBeVisible();
});

test("Kanban movement updates through the existing task mutation", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/kanban", { waitUntil: "domcontentloaded" });

  const taskCard = page.locator('[draggable="true"]').filter({ hasText: "Schedule Johnson roof inspection" });
  await expect(taskCard).toBeVisible();
  await taskCard.hover();
  await taskCard.getByRole("button").click();

  const mutationPromise = page.waitForRequest((request) =>
    request.method() === "PUT" && new URL(request.url()).pathname.endsWith("/api/v1/tasks/kanban-task-1")
  );
  await page.getByRole("menuitem", { name: "Move to In Progress" }).click();
  const mutation = await mutationPromise;
  expect(mutation.postDataJSON()).toMatchObject({ status: "IN_PROGRESS" });

  const inProgressColumn = page.locator("section, div").filter({ has: page.getByText("In Progress", { exact: true }) });
  await expect(inProgressColumn.filter({ hasText: "Schedule Johnson roof inspection" }).first()).toBeVisible();
});

test("loading and API error states remain stable", async ({ page }) => {
  let failTasks = false;
  await page.route("**/api/v1/tasks", async (route) => {
    if (!failTasks) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(fixtureFor("/tasks")),
      });
      return;
    }

    await route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ success: false, message: "Test failure" }),
    });
  });

  await page.goto("/tasks", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".animate-pulse").first()).toBeVisible();
  await expect(page.getByText("Inspect Johnson Residence", { exact: true }).first()).toBeVisible();

  failTasks = true;
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.getByText("Failed to load tasks. Please login.", { exact: true })).toBeVisible();
  await expect(page.getByText("No tasks found", { exact: true })).toBeVisible();
});

test("permission guards remain enforced for non-admin users", async ({ page }) => {
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  await page.evaluate(() => {
    sessionStorage.setItem("disable-reference-ui-seed", "true");
    const member = {
      id: "ui-member",
      firstName: "UI",
      lastName: "Member",
      email: "ui-member@example.test",
      role: { id: "member", name: "Member" },
      roleName: "Member",
    };
    localStorage.setItem("user", JSON.stringify(member));
    localStorage.setItem("employee", JSON.stringify(member));
    localStorage.setItem("permissions", JSON.stringify([]));
  });

  await page.goto("/users", { waitUntil: "domcontentloaded" });
  await expect(page).not.toHaveURL(/\/users$/);
});
