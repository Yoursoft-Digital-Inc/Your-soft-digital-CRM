import { expect, test, type Page, type Route } from "@playwright/test";

test.use({ video: "off" });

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
  // Planora shell: dock rail beside (desktop) or under (mobile) the page.
  await expect(page.locator(".pl-rail")).toBeVisible();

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
      // Planora shell: the phone top bar (search + module tabs) sits above the page head,
      // and the page head scrolls with the page; it must open inside the first screen.
      const title = page.getByRole("heading", { name: /^Tasks$/ });
      await expect.poll(async () => Math.round((await title.boundingBox())?.y || 0)).toBeGreaterThanOrEqual(56);
      await expect.poll(async () => Math.round((await title.boundingBox())?.y || 0)).toBeLessThanOrEqual(viewport.height / 2);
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

  // The Home group's modules are tabs in the shell's top bar.
  const tabs = page.getByTestId("workspace-command-bar").getByRole("navigation");
  await expect(tabs.getByRole("link", { name: "Dashboard" })).not.toHaveAttribute("aria-current", "page");
  await expect(tabs.getByRole("link", { name: "Tasks" })).toHaveAttribute("aria-current", "page");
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

  await tabs.getByRole("link", { name: "Calendar" }).click();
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

const employeeDepartments = [
  { id: "dept-operations", name: "Roofing Operations", employeeCount: 1 },
  { id: "dept-sales", name: "Sales", employeeCount: 1 },
];
const directoryEmployees = [
  { id: "employee-alex", employeeNumber: "EMP-101", user: { firstName: "Alex", lastName: "Morgan", email: "alex@example.test" }, phone: "+14165550123", department: "Roofing Operations", position: "Crew Supervisor", employmentStatus: "active", employmentType: "full-time", hireDate: "2026-01-12", salary: 65000 },
  { id: "employee-jordan", employeeNumber: "EMP-102", user: { firstName: "Jordan", lastName: "Lee", email: "jordan@example.test" }, phone: "+14165550124", department: "Sales", position: "Sales Representative", employmentStatus: "on-leave", employmentType: "full-time", hireDate: "2026-02-10", salary: 60000 },
];

async function seedEmployeeDirectory(page: Page) {
  const mutations: Array<{ method: string; path: string; payload: Record<string, unknown> }> = [];
  await page.route("**/api/v1/employees**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() !== "GET") {
      mutations.push({ method: request.method(), path, payload: request.postDataJSON() });
      await route.fulfill({ json: success({ id: "employee-created" }) });
      return;
    }
    if (path.endsWith("/departments")) {
      await route.fulfill({ json: success(employeeDepartments) });
    } else if (path.endsWith("/employees")) {
      await route.fulfill({ json: success(directoryEmployees) });
    } else {
      await route.fallback();
    }
  });
  return mutations;
}

test("employee create actions open the form instead of Calendar and retain submission validation", async ({ page }) => {
  const mutations = await seedEmployeeDirectory(page);
  await page.goto("/employees");
  await expect(page.getByRole("heading", { name: "Alex Morgan" })).toBeVisible();
  await page.getByTestId("workspace-command-bar").getByRole("button", { name: "Add Employee", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Add New Employee" });
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL(/\/employees$/);
  await dialog.getByRole("button", { name: "Next", exact: true }).click();
  await expect(dialog.getByText("First name must be at least 2 characters")).toBeVisible();
  expect(mutations).toHaveLength(0);
  await dialog.getByLabel("First Name", { exact: true }).fill("Taylor");
  await dialog.getByLabel("Last Name", { exact: true }).fill("Smith");
  await dialog.getByLabel("Email", { exact: true }).fill("taylor@example.test");
  await dialog.getByLabel("Phone", { exact: true }).fill("4165550125");
  await dialog.getByRole("button", { name: "Next", exact: true }).click();
  await dialog.getByLabel("Position", { exact: true }).fill("Crew Member");
  await dialog.getByRole("combobox", { name: "Department", exact: true }).click();
  await page.getByRole("option", { name: "Roofing Operations", exact: true }).click();
  await dialog.getByLabel("Annual Salary", { exact: true }).fill("65000");
  await dialog.getByRole("button", { name: "Next", exact: true }).click();
  await dialog.getByRole("button", { name: "Next", exact: true }).click();
  await dialog.getByRole("button", { name: "Next", exact: true }).click();
  await dialog.getByLabel("Portal Email", { exact: true }).fill("taylor-test@zodo.ca");
  await dialog.getByLabel("Portal Password", { exact: true }).fill("Mock-only-password-123!");
  await dialog.getByRole("button", { name: "Add Employee", exact: true }).click();
  await expect(dialog).not.toBeVisible();
  expect(mutations).toHaveLength(1);
  expect(mutations[0]).toMatchObject({ method: "POST", path: "/api/v1/employees/create-portal-access", payload: { firstName: "Taylor", lastName: "Smith", email: "taylor-test@zodo.ca", position: "Crew Member", department: "Roofing Operations", salary: 65000, employmentStatus: "active" } });
  await page.keyboard.press("ControlOrMeta+n");
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL(/\/employees$/);
  await expect(dialog.getByLabel("First Name", { exact: true })).toHaveValue("");
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
});

test("employee directory search, departments, table, edit and delete confirmation remain functional", async ({ page }) => {
  const mutations = await seedEmployeeDirectory(page);
  await page.goto("/employees/all");
  await expect(page.getByRole("heading", { name: "Alex Morgan" })).toBeVisible();
  await page.getByRole("textbox", { name: "Search employees" }).fill("Jordan");
  await expect(page.getByRole("heading", { name: "Alex Morgan" })).not.toBeVisible();
  await expect(page.getByRole("heading", { name: "Jordan Lee" })).toBeVisible();
  await page.getByRole("textbox", { name: "Search employees" }).fill("");
  await page.getByRole("complementary", { name: "Employee overview" }).getByRole("button", { name: "Sales 1 employees" }).click();
  await expect(page.getByRole("heading", { name: "Alex Morgan" })).not.toBeVisible();
  await page.getByRole("button", { name: "Clear filters", exact: true }).click();
  await page.getByRole("button", { name: "Table view", exact: true }).click();
  await expect(page.getByRole("table").getByText("Alex Morgan")).toBeVisible();
  await page.getByRole("button", { name: "Grid view", exact: true }).click();
  await page.getByRole("button", { name: "Actions for Alex Morgan" }).click();
  await page.getByRole("menuitem", { name: "Edit Employee" }).click();
  await expect(page.getByRole("dialog", { name: "Edit Employee" }).getByLabel("First Name", { exact: true })).toHaveValue("Alex");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("button", { name: "Actions for Alex Morgan" }).click();
  await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
  expect(mutations).toHaveLength(0);
  await page.getByRole("complementary", { name: "Employee overview" }).getByRole("button", { name: "View All" }).click();
  await expect(page).toHaveURL(/\/employees\/departments$/);
});

for (const width of [390, 640, 768, 1280, 1440]) {
  test(`employee directory and create dialog fit ${width}px screens`, async ({ page }, testInfo) => {
    await seedEmployeeDirectory(page);
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/employees");
    await expect(page.getByRole("heading", { name: "Alex Morgan" })).toBeVisible();
    const cards = page.getByTestId("employee-card-grid");
    await expect(cards).toBeVisible();
    expect(await cards.locator(":scope > *").first().evaluate((el) => el.getBoundingClientRect().width)).toBeGreaterThanOrEqual(240);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);
    await testInfo.attach(`employees-${width}.png`, { body: await page.screenshot(), contentType: "image/png" });
    const add = width < 768
      ? page.getByTestId("employees-page").getByRole("button", { name: "Add Employee", exact: true }).filter({ visible: true })
      : page.getByTestId("workspace-command-bar").getByRole("button", { name: "Add Employee", exact: true });
    await add.click();
    const dialog = page.getByRole("dialog", { name: "Add New Employee" });
    await expect(dialog).toBeVisible();
    await expect.poll(async () => Math.round((await dialog.boundingBox())!.x)).toBeGreaterThanOrEqual(0);
    const bounds = await dialog.boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width + 1);
    expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(2);
    await testInfo.attach(`employee-form-${width}.png`, { body: await page.screenshot(), contentType: "image/png" });
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    if (width === 390) {
      await page.getByRole("button", { name: "Filters", exact: true }).click();
      await expect(page.getByRole("dialog", { name: "Employee Filters" })).toBeVisible();
      await page.getByRole("checkbox", { name: "On Leave", exact: true }).check();
      await page.getByRole("dialog", { name: "Employee Filters" }).getByRole("button", { name: "Close", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Alex Morgan" })).not.toBeVisible();
    }
  });
}

test("employee directory stays protected for unauthenticated and non-admin users", async ({ page }) => {
  await page.goto("/login");
  await page.evaluate(() => {
    sessionStorage.setItem("disable-reference-ui-seed", "true");
    localStorage.clear();
  });
  await page.goto("/employees");
  await expect(page).toHaveURL(/\/login/);
  await seedWorkspace(page);
  await page.evaluate(() => {
    const member = { id: "ui-member", roleName: "Member", role: { name: "Member" } };
    localStorage.setItem("accessToken", "reference-ui-token");
    localStorage.setItem("token", "reference-ui-token");
    localStorage.setItem("employee", JSON.stringify(member));
    localStorage.setItem("user", JSON.stringify(member));
    localStorage.setItem("permissions", "[]");
    localStorage.setItem("onboardingCompleted", "true");
  });
  await page.goto("/employees");
  await expect(page).not.toHaveURL(/\/employees$/);
  await expect(page.getByRole("dialog", { name: "Add New Employee" })).not.toBeVisible();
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

test("support regression: notification audio unlocks, announces once and respects local mute", async ({ page }) => {
  await page.clock.install();
  await page.addInitScript(() => {
    const Original = window.AudioContext;
    (window as any).notificationOscillators = 0;
    window.AudioContext = class extends Original {
      createOscillator() {
        (window as any).notificationOscillators += 1;
        return super.createOscillator();
      }
    };
  });
  const items = [{ id: "history", title: "Existing notification", message: "Old history stays silent", isRead: false, createdAt: new Date().toISOString(), type: "task" }];
  let settingsWrites = 0;
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/notifications")) return route.fulfill({ json: success(items) });
    if (path.endsWith("/settings/notifications")) {
      if (route.request().method() !== "GET") settingsWrites++;
      return route.fulfill({ json: success({ notificationSound: true, desktopNotifications: false }) });
    }
    return route.fallback();
  });
  await page.goto("/tasks");
  await page.getByRole("button", { name: "Open notifications", exact: true }).first().click();
  await expect(page.getByText("Existing notification", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => (window as any).notificationOscillators)).toBe(0);
  items.push({ ...items[0], id: "new-1", title: "New notification" });
  await page.clock.fastForward(16000);
  await expect.poll(() => page.evaluate(() => (window as any).notificationOscillators)).toBe(2);
  await page.clock.fastForward(16000);
  expect(await page.evaluate(() => (window as any).notificationOscillators)).toBe(2);
  await page.getByRole("button", { name: "Turn notification sound off", exact: true }).click();
  items.push({ ...items[0], id: "new-2", title: "Muted notification" });
  await page.clock.fastForward(16000);
  await expect(page.getByText("Muted notification", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => (window as any).notificationOscillators)).toBe(2);
  await page.reload();
  await page.getByRole("button", { name: "Open notifications", exact: true }).first().click();
  await expect(page.getByRole("button", { name: "Turn notification sound on", exact: true })).toBeVisible();
  expect(settingsWrites).toBe(0);
});

test("support regression: server idle expiry clears the session and redirects to sign in", async ({ page }) => {
  await page.clock.install();
  let active = true;
  let polls = 0;
  await page.route("**/api/v1/sessions/current-status", async (route) => {
    polls++;
    await route.fulfill({ json: success({ active, warning: false, logoutAt: null, expiresAt: new Date(Date.now() + 2000).toISOString() }) });
  });
  await page.goto("/tasks");
  await expect(page.getByTestId("crm-reference-workspace")).toBeVisible();
  await page.evaluate(() => sessionStorage.setItem("disable-reference-ui-seed", "true"));
  active = false;
  await page.clock.fastForward(6000);
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
  expect(await page.evaluate(() => localStorage.getItem("accessToken"))).toBeNull();
  expect(polls).toBeGreaterThanOrEqual(2);
});

test("support regression: chat retains failed drafts and sends once with readable receipts", async ({ page, context, baseURL }, testInfo) => {
  await context.route("**/*", route => new URL(route.request().url()).origin === baseURL ? route.fallback() : route.abort());
  await context.routeWebSocket("**/*", socket => socket.close());
  const participant = (id: string, name: string) => ({ id, employeeId: id, userId: id, name, email: `${id}@example.test`, status: "online", role: "Staff" });
  const conversation = { id: "support-chat", name: null, isGroup: false, participants: [participant("ui-admin", "UI Admin"), participant("crew", "Roofing Crew")], unreadCount: 0, createdAt: "2026-09-19T08:00:00Z", updatedAt: "2026-09-19T08:00:00Z" };
  const messages = [{ id: "message-1", roomId: "support-chat", senderId: "crew", senderName: "Roofing Crew", content: "The inspection is ready for review.", status: "read", attachments: [], createdAt: "2026-09-19T08:00:00Z" }];
  let sends = 0;
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/employees/me")) return route.fulfill({ json: success({ id: "ui-admin", user: { id: "ui-admin", firstName: "UI", lastName: "Admin", email: "ui-admin@example.test" } }) });
    if (path.endsWith("/chat/directory")) return route.fulfill({ json: success([]) });
    if (path.endsWith("/employees")) return route.fulfill({ status: 403, json: { success: false, message: "Employee administration is restricted" } });
    if (path.endsWith("/chat/conversations")) return route.fulfill({ json: success([conversation]) });
    if (path.endsWith("/chat/conversations/support-chat")) return route.fulfill({ json: success(conversation) });
    if (path.endsWith("/support-chat/messages")) {
      if (route.request().method() === "POST") {
        sends += 1;
        if (sends === 1) return route.fulfill({ status: 503, json: { success: false, message: "Temporary test failure" } });
        const message = { ...messages[0], id: "message-2", senderId: "ui-admin", senderName: "UI Admin", content: route.request().postDataJSON().content, status: "sent" };
        messages.push(message);
        return route.fulfill({ json: success(message) });
      }
      return route.fulfill({ json: success(messages) });
    }
    return route.fallback();
  });
  await page.goto("/chats?conversationId=support-chat");
  const message = page.getByLabel("Message", { exact: true });
  await expect(message).toBeEnabled();
  await expect(page.getByText("The inspection is ready for review.", { exact: true })).toBeVisible();
  await message.fill("Mock reply for the support regression");
  await page.getByRole("button", { name: "Send message", exact: true }).click();
  await expect(page.getByText("Temporary test failure", { exact: true })).toBeVisible();
  await expect(message).toHaveValue("Mock reply for the support regression");
  await page.getByRole("button", { name: "Send message", exact: true }).click();
  await expect(message).toHaveValue("");
  await expect(page.getByText("Sent", { exact: true })).toBeVisible();
  expect(sends).toBe(2);
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(page.getByText("Mock reply for the support regression", { exact: true })).toBeVisible();
    await expect(page.getByText("Mock reply for the support regression", { exact: true })).toHaveCSS("color", "rgb(255, 255, 255)");
    const text = page.getByText("The inspection is ready for review.", { exact: true });
    await expect(text).toHaveCSS("font-size", "15px");
    await expect(message).toHaveCSS("font-size", "16px");
    await message.click({ trial: true });
    await message.fill("Unsent mobile layout check");
    await page.getByRole("button", { name: "Send message", exact: true }).click({ trial: true });
    await message.fill("");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);
    await page.screenshot({ path: testInfo.outputPath(`chat-${width}.png`) });
  }
});

for (const width of [390, 768, 1366]) {
  test(`support regression: mailbox controls fit ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 768 });
    const mailbox = { smtp: { configured: true, host: "smtp.example.test", username: "test@example.test", port: 587, senderEmail: "test@example.test", passwordMasked: "********" }, imap: { configured: true, host: "imap.example.test", port: 993, username: "test@example.test", passwordMasked: "********" } };
    const email = { id: "support-email", fromName: "Roofing Customer", fromAddress: "customer@example.test", toAddresses: ["test@example.test"], subject: "Inspection schedule", bodyText: "Please confirm the inspection schedule.", direction: "INBOUND", status: "RECEIVED", folder: "INBOX", isRead: true, createdAt: "2026-09-19T08:00:00Z", receivedAt: "2026-09-19T08:00:00Z", attachments: [], labels: [] };
    await page.route("**/api/v1/**", async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith("/emails/config-status")) return route.fulfill({ json: success({ smtpConfigured: true, imapConfigured: true, mailboxAddress: "test@example.test" }) });
      if (path.endsWith("/mailbox/settings")) return route.fulfill({ json: success(mailbox) });
      if (path.endsWith("/emails")) return route.fulfill({ json: success([email]) });
      if (path.endsWith("/emails/support-email")) return route.fulfill({ json: success(email) });
      return route.fallback();
    });
    await page.goto("/letterbox");
    // On phones the first-visit privacy banner covers the lower part of the screen; answer it first.
    const rejectOptional = page.getByRole("button", { name: "Reject optional" });
    if (await rejectOptional.isVisible({ timeout: 3000 }).catch(() => false)) await rejectOptional.click();
    await page.getByText("Inspection schedule", { exact: true }).first().click();
    for (const name of ["Reply", "Reply All", "Forward"]) {
      const button = page.getByRole("button", { name, exact: true }).filter({ visible: true }).first();
      await expect(button).toBeVisible();
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(32);
    }
    await page.screenshot({ path: testInfo.outputPath(`mail-reader-${width}.png`) });
    await page.goto("/letterbox");
    const settings = page.getByRole("button", { name: "Open mailbox settings", exact: true });
    if (await settings.isVisible()) await settings.click();
    else await page.getByRole("button", { name: /My Mailbox|Mailbox Settings/i }).first().click();
    const dialog = page.getByRole("dialog", { name: "My Mailbox" });
    await expect(dialog).toBeVisible();
    const box = (await dialog.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y + box.height).toBeLessThanOrEqual(768);
    await expect(dialog.getByRole("button", { name: "Save Mailbox" })).toBeInViewport();
    await expect(page.getByTestId("global-ai-fab")).not.toBeVisible();
    await dialog.getByRole("button", { name: "Save Mailbox" }).click({ trial: true });
    await expect(dialog.getByRole("button", { name: "Cancel", exact: true })).toBeInViewport();
    await page.screenshot({ path: testInfo.outputPath(`mailbox-dialog-${width}.png`) });
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(dialog).not.toBeVisible();
  });
}

for (const width of [390, 1440]) {
  test(`TK-0107 suspension requires reason and retains the directory record at ${width}`, async ({ page, context, baseURL }) => {
    await context.route("**/*", route => new URL(route.request().url()).origin === baseURL ? route.fallback() : route.abort());
    await context.routeWebSocket("**/*", socket => socket.close());
    const writes: { method: string; path: string; body: any }[] = [];
    let suspended = false;
    const user = { id: "target-user", firstName: "Test", lastName: "Member", fullName: "Test Member", email: "member@example.test", status: "ACTIVE", membershipStatus: "active", role: { id: "staff", name: "Staff" } };
    await page.route("**/api/v1/users**", async route => {
      const request = route.request(), path = new URL(request.url()).pathname;
      if (request.method() !== "GET") {
        writes.push({ method: request.method(), path, body: request.postDataJSON() });
        suspended = true;
      }
      const row = { ...user, status: suspended ? "SUSPENDED" : "ACTIVE", membershipStatus: suspended ? "suspended" : "active" };
      return route.fulfill({ json: success(request.method() === "GET" ? [row] : row) });
    });
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/settings/team");
    await expect(page.getByText("Test Member", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Remove", exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Suspend", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Suspend Test Member?" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Suspend access" })).toBeDisabled();
    await dialog.getByLabel("Reason for suspension").fill("  ");
    await expect(dialog.getByRole("button", { name: "Suspend access" })).toBeDisabled();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    expect(writes).toEqual([]);
    await page.getByRole("button", { name: "Suspend", exact: true }).click();
    await dialog.getByLabel("Reason for suspension").fill("Contract ended");
    const box = (await dialog.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(width);
    await dialog.getByRole("button", { name: "Suspend access" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("Test Member", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Suspended", exact: true })).toBeDisabled();
    expect(writes).toEqual([{ method: "POST", path: "/api/v1/users/target-user/suspend", body: { reason: "Contract ended" } }]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  });
}

test("TK-0107 bulk deactivation uses reasoned suspension, never DELETE", async ({ page, context, baseURL }) => {
  await context.route("**/*", route => new URL(route.request().url()).origin === baseURL ? route.fallback() : route.abort());
  await context.routeWebSocket("**/*", socket => socket.close());
  const writes: Array<{ method: string; path: string; body: unknown }> = [];
  const user = { id: "target-user", firstName: "Test", lastName: "Member", fullName: "Test Member", email: "member@example.test", status: "ACTIVE", membershipStatus: "active", role: { id: "staff", name: "Staff" }, createdAt: "2026-09-01T12:00:00Z" };
  await page.route("**/api/v1/users**", route => {
    const request = route.request();
    if (request.method() !== "GET") writes.push({ method: request.method(), path: new URL(request.url()).pathname, body: request.postDataJSON() });
    return route.fulfill({ json: success(request.method() === "GET" ? [user] : user) });
  });
  await page.goto("/users");
  await expect(page.getByText("Test Member", { exact: true })).toBeVisible();
  await page.getByRole("checkbox", { name: "Select all visible users" }).check();
  await page.getByRole("button", { name: "Actions", exact: true }).click();
  await page.getByRole("menuitem", { name: "Deactivate", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Suspend Test Member?" });
  await expect(dialog.getByRole("button", { name: "Suspend access" })).toBeDisabled();
  expect(writes).toEqual([]);
  await dialog.getByLabel("Reason for suspension").fill("Contract ended");
  await dialog.getByRole("button", { name: "Suspend access" }).click();
  await expect(dialog).toBeHidden();
  expect(writes).toEqual([{ method: "POST", path: "/api/v1/users/target-user/suspend", body: { reason: "Contract ended" } }]);
});

test.describe("TK-0100 mailbox password controls", () => {
  const masked = "\u2022".repeat(8);
  const protocols = ["SMTP", "IMAP"] as const;

  async function openMailboxSettings(page: Page) {
    const settings = {
      mailboxAddress: "mailbox@example.test",
      smtp: {
        configured: true, host: "smtp.example.test", port: 587,
        username: "mailbox@example.test", passwordMasked: masked, encryption: "TLS",
        senderName: "Mock Mailbox", senderEmail: "mailbox@example.test", signature: "",
      },
      imap: {
        configured: true, host: "imap.example.test", port: 993,
        username: "mailbox@example.test", passwordMasked: masked, encryption: "SSL",
      },
      templates: [],
    };
    const writes: Array<{ path: string; method: string; body: Record<string, unknown> }> = [];
    await page.route("**/api/v1/**", async (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      if (path.includes("/settings/") && !["GET", "HEAD", "OPTIONS"].includes(request.method())) {
        writes.push({ path, method: request.method(), body: request.postDataJSON() });
      }
      if (["/settings/email", "/settings/email/smtp", "/settings/email/imap"].some((suffix) => path.endsWith(suffix))) {
        return route.fulfill({ json: success(settings) });
      }
      return route.fallback();
    });
    await page.goto("/settings/email");
    for (const protocol of protocols) {
      await expect(page.getByLabel(`${protocol} password`, { exact: true })).toHaveValue(masked);
    }
    return writes;
  }

  function saveButton(page: Page, protocol: typeof protocols[number]) {
    return page.locator("div.rounded-md.border.bg-card.p-6")
      .filter({ has: page.getByRole("heading", { name: `Personal ${protocol} Configuration`, exact: true }) })
      .getByRole("button", { name: "Save changes", exact: true });
  }

  test.beforeEach(async ({ context, baseURL }) => {
    const origin = new URL(baseURL!).origin;
    expect(["127.0.0.1", "localhost"]).toContain(new URL(origin).hostname);
    await context.route("**/*", (route) => {
      if (new URL(route.request().url()).origin !== origin) return route.abort("blockedbyclient");
      return route.fallback();
    });
  });

  for (const width of [1440, 390]) {
    test(`new SMTP and IMAP secrets reveal independently at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const writes = await openMailboxSettings(page);
      const smtp = page.getByLabel("SMTP password", { exact: true });
      const imap = page.getByLabel("IMAP password", { exact: true });
      await smtp.fill("Mock-only-SMTP-secret-100!");
      await imap.fill("Mock-only-IMAP-secret-100!");
      await expect(smtp).toHaveAttribute("type", "password");
      await expect(imap).toHaveAttribute("type", "password");

      await page.getByRole("button", { name: "Show SMTP password", exact: true }).click();
      await expect(smtp).toHaveAttribute("type", "text");
      await expect(page.getByRole("button", { name: "Hide SMTP password", exact: true })).toHaveAttribute("aria-pressed", "true");
      await expect(imap).toHaveAttribute("type", "password");

      await page.getByRole("button", { name: "Show IMAP password", exact: true }).click();
      await expect(imap).toHaveAttribute("type", "text");
      await expect(smtp).toHaveAttribute("type", "text");
      await expect(page.getByRole("button", { name: "Hide IMAP password", exact: true })).toHaveAttribute("aria-pressed", "true");

      await page.getByRole("button", { name: "Hide SMTP password", exact: true }).click();
      await expect(smtp).toHaveAttribute("type", "password");
      await expect(imap).toHaveAttribute("type", "text");
      await page.getByRole("button", { name: "Hide IMAP password", exact: true }).click();
      await expect(imap).toHaveAttribute("type", "password");
      await expect(smtp).toHaveValue("Mock-only-SMTP-secret-100!");
      await expect(imap).toHaveValue("Mock-only-IMAP-secret-100!");
      for (const protocol of protocols) {
        await expect(page.getByRole("button", { name: `Show ${protocol} password`, exact: true })).toHaveAttribute("aria-pressed", "false");
      }
      expect(writes).toEqual([]);
    });

    test(`stored masks and empty passwords cannot be revealed at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const writes = await openMailboxSettings(page);
      for (const protocol of protocols) {
        const input = page.getByLabel(`${protocol} password`, { exact: true });
        const reveal = page.getByRole("button", { name: `Show ${protocol} password`, exact: true });
        await expect(input).toHaveAttribute("type", "password");
        await expect(reveal).toBeEnabled();
        await expect(reveal).toHaveAttribute("aria-pressed", "false");
        await reveal.click();
        await expect(page.getByRole("status").filter({ hasText: "Saved passwords are not returned by the server." })).toBeVisible();
        await expect(input).toHaveValue(masked);
        await page.getByRole("button", { name: `Replace ${protocol} password`, exact: true }).click();
        await expect(input).toHaveValue("");
        await expect(reveal).toBeDisabled();
        await expect(input).toHaveAttribute("type", "password");
      }
      expect(writes).toEqual([]);
    });
  }

  for (const protocol of protocols) {
    const confirmation = protocol === "SMTP"
      ? "Save your outgoing mailbox settings and test the connection?"
      : "Save your incoming mailbox settings?";

    test(`${protocol} saves unchanged configuration without submitting the masked password`, async ({ page }) => {
      const writes = await openMailboxSettings(page);
      const save = saveButton(page, protocol);
      await save.click();
      const confirmationDialog = page.getByRole("alertdialog", { name: "Are you sure?" });
      await expect(confirmationDialog).toContainText(confirmation);
      expect(writes).toEqual([]);
      await confirmationDialog.getByRole("button", { name: "Confirm changes" }).click();
      await expect.poll(() => writes.length).toBe(1);
      await expect(page.getByText(`${protocol} settings updated`, { exact: true })).toBeVisible();
      expect(writes[0]).toMatchObject({
        path: `/api/v1/settings/email/${protocol.toLowerCase()}`, method: "POST",
        body: { host: `${protocol.toLowerCase()}.example.test`, username: "mailbox@example.test" },
      });
      expect(writes[0].body).not.toHaveProperty("password");
      expect(writes[0].body).not.toHaveProperty("passwordMasked");
      expect(JSON.stringify(writes[0].body)).not.toContain(masked);
      for (const field of protocols) {
        await expect(page.getByLabel(`${field} password`, { exact: true })).toHaveValue(masked);
        await expect(page.getByRole("button", { name: `Show ${field} password`, exact: true })).toBeEnabled();
      }
      expect(writes).toHaveLength(1);
    });

    test(`${protocol} cancellation sends nothing; accepting sends only the new secret once`, async ({ page }) => {
      const writes = await openMailboxSettings(page);
      const input = page.getByLabel(`${protocol} password`, { exact: true });
      const otherProtocol = protocol === "SMTP" ? "IMAP" : "SMTP";
      const newSecret = `Mock-only-${protocol}-replacement-100!`;
      await input.fill(newSecret);
      await page.getByRole("button", { name: `Show ${protocol} password`, exact: true }).click();
      const save = saveButton(page, protocol);
      await save.click();
      const confirmationDialog = page.getByRole("alertdialog", { name: "Are you sure?" });
      await expect(confirmationDialog).toContainText(confirmation);
      expect(writes).toEqual([]);
      await confirmationDialog.getByRole("button", { name: "Cancel", exact: true }).click();
      await expect(save).toBeEnabled();
      await expect(input).toHaveValue(newSecret);
      await expect(input).toHaveAttribute("type", "text");
      expect(writes).toEqual([]);

      await save.click();
      await expect(confirmationDialog).toContainText(confirmation);
      expect(writes).toEqual([]);
      await confirmationDialog.getByRole("button", { name: "Confirm changes" }).click();
      await expect.poll(() => writes.length).toBe(1);
      await expect(page.getByText(`${protocol} settings updated`, { exact: true })).toBeVisible();
      expect(writes[0]).toMatchObject({ path: `/api/v1/settings/email/${protocol.toLowerCase()}`, method: "POST", body: { password: newSecret } });
      expect(writes[0].body).not.toHaveProperty("passwordMasked");
      expect(JSON.stringify(writes[0].body)).not.toContain(masked);
      await expect(input).toHaveValue(masked);
      await expect(input).toHaveAttribute("type", "password");
      await expect(page.getByRole("button", { name: `Show ${protocol} password`, exact: true })).toBeEnabled();
      await expect(page.getByRole("button", { name: `Show ${protocol} password`, exact: true })).toHaveAttribute("aria-pressed", "false");
      await expect(page.getByLabel(`${otherProtocol} password`, { exact: true })).toHaveValue(masked);
      await expect(page.getByRole("button", { name: `Show ${otherProtocol} password`, exact: true })).toBeEnabled();
      expect(writes).toHaveLength(1);
    });
  }
});
