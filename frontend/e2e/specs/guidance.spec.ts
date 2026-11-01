import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const key = "zodo:guidance:v1:workspace-test:user-test";
const features = ["calendar", "tasks", "leads", "clients", "finance", "letterbox", "support", "chat", "projects", "kanban", "files", "team", "roofEstimator", "analytics", "reports"];
type Options = { production?: boolean; welcome?: boolean; permissions?: string[]; run?: { tour: string; step: string }; firstTaskFails?: boolean; board?: boolean; lead?: boolean };
async function prepare(page: Page, baseURL: string, options: Options = {}) {
  expect(new URL(baseURL).hostname).toBe("127.0.0.1");
  const mutations: { path: string; body: Record<string, unknown> }[] = [];
  const errors: string[] = [];
  const external: string[] = [];
  let tasks: Record<string, unknown>[] = [];
  const lead = { id: "lead-test", firstName: "Taylor", lastName: "Morgan", email: "taylor@example.test", phone: "4165550199", status: "QUALIFIED", temperature: "HOT", tags: [], potentialValue: 18750, createdAt: "2026-09-01T12:00:00Z", updatedAt: "2026-09-01T12:00:00Z" };
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(({ options, key, features }) => {
    if (sessionStorage.getItem("guidance-test-seeded")) return;
    sessionStorage.setItem("guidance-test-seeded", "yes");
    if (options.production) {
      localStorage.setItem("accessToken", "guidance-test-token");
      localStorage.setItem("tenant", JSON.stringify({ id: "workspace-test", name: "Test Roofing", plan: "premium", onboardingCompleted: true, availableFeatures: features, enabledFeatures: features }));
      localStorage.setItem("user", JSON.stringify({ id: "user-test", firstName: "Test", lastName: "Owner" }));
      localStorage.setItem("employee", JSON.stringify({ id: "employee-test", role: { name: options.permissions ? "Employee" : "Admin" } }));
      localStorage.setItem("permissions", JSON.stringify(options.permissions || ["*"]));
      localStorage.setItem("onboardingCompleted", "true");
      localStorage.setItem("enabledFeatures", JSON.stringify(features));
      localStorage.setItem("availableFeatures", JSON.stringify(features));
    } else sessionStorage.setItem("zodo-demo-experience", "sales");
    const data = { schema: 1, welcome: options.welcome ? "pending" : "dismissed", checklistDismissed: false, milestones: {}, runs: options.run ? { [options.run.tour]: { version: 1, step: options.run.step, status: "active", outcomes: {} } } : {} };
    (options.production ? localStorage : sessionStorage).setItem(options.production ? key : "zodo:guidance:v1:demo", JSON.stringify(data));
  }, { options, key, features });
  await page.context().route("**/*", async (route) => {
    const req = route.request(), url = new URL(req.url());
    if (url.pathname.startsWith("/api/")) {
      const path = url.pathname.replace(/^\/api\/v1/, "");
      const body = req.postData() ? req.postDataJSON() : {};
      const method = req.method();
      if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
        mutations.push({ path, body });
        if (path === "/tasks" && method === "POST") {
          if (options.firstTaskFails && mutations.filter((item) => item.path === "/tasks").length === 1) return route.fulfill({ status: 500, json: { success: false, message: "Test failure" } });
          const task = { ...body, id: "task-test", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
          tasks = [...tasks, task];
          return route.fulfill({ json: { success: true, data: task } });
        }
        if (options.board && path === "/tasks/board-test" && method === "PUT") {
          if (mutations.filter((item) => item.path === path).length === 1) return route.fulfill({ status: 500, json: { success: false, message: "Test board failure" } });
          return route.fulfill({ json: { success: true, data: { ...body, id: "board-test" } } });
        }
        if (options.lead && path === "/leads/lead-test/convert" && method === "POST") {
          if (mutations.filter((item) => item.path === path).length === 1) return route.fulfill({ status: 500, json: { success: false, message: "Test conversion failure" } });
          return route.fulfill({ json: { success: true, data: { clientId: "client-test" } } });
        }
        if (path !== "/sessions/activity") return route.fulfill({ status: 403, json: { success: false, message: "Unexpected test mutation blocked" } });
      }
      let data: unknown = [];
      if (path === "/sessions/current-status") data = { active: true, warning: false, expiresAt: new Date(Date.now() + 3_600_000).toISOString() };
      if (path === "/settings/company/branding" || path === "/settings/company") data = { companyName: "Test Roofing" };
      if (path === "/settings/general") data = { organizationName: "Test Roofing", language: "en", timezone: "America/Toronto", currency: "CAD", theme: "light" };
      if (path === "/settings/notifications") data = {};
      if (path === "/employees/me") data = { id: "employee-test", user: { firstName: "Test", lastName: "Owner" }, role: { name: "Admin" } };
      if (path === "/tasks") data = tasks;
      if (options.lead && path === "/leads/lead-test") data = lead;
      if (options.lead && path === "/leads") data = [lead];
      if (options.lead && path === "/clients/client-test") data = { ...lead, id: "client-test", clientType: "INDIVIDUAL", status: "ACTIVE", contacts: [], projects: [], invoices: [] };
      if (options.board && path === "/tasks/kanban") data = [{ status: "TODO", tasks: [{ id: "board-test", taskTitle: "Verify roof dimensions", status: "TODO", priority: "MEDIUM" }] }];
      if (path === "/tenants/onboarding") data = { tenant: { id: "workspace-test", name: "Test Roofing", plan: "premium", onboardingCompleted: true, availableFeatures: features, enabledFeatures: features }, onboarding: {} };
      return route.fulfill({ json: { success: true, data, pagination: { total: Array.isArray(data) ? data.length : 1, page: 1, limit: 100, totalPages: 1 } } });
    }
    if (url.origin !== baseURL) { external.push(req.url()); return route.abort(); }
    return route.continue();
  });
  await page.context().routeWebSocket("**/*", (socket) => socket.close());
  return { mutations, errors, external };
}
const card = (page: Page) => page.getByTestId("guidance-card");
async function openCatalog(page: Page, production = false) {
  await page.goto(production ? "/help" : "/demo/help");
  await page.locator('[data-guidance="help-tour"]').click();
  await expect(page.getByTestId("guidance-catalog")).toBeVisible();
  await expect(page.getByTestId("guidance-catalog")).toHaveCSS("opacity", "1");
}

test("Setup offer can be dismissed permanently without blocking normal use", async ({ page, baseURL }) => {
  const network = await prepare(page, baseURL!, { production: true, welcome: true });
  await page.goto("/dashboard");
  await expect(page.getByRole("button", { name: "Start Guided Tour", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Explore on My Own", exact: true }).click();
  await expect(page.getByTestId("guidance-checklist")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Explore on My Own", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Dismiss onboarding checklist" }).click();
  await page.reload();
  await expect(page.getByTestId("guidance-checklist")).toHaveCount(0);
  expect(network.mutations.filter((item) => item.path !== "/sessions/activity")).toEqual([]);
  expect(network.errors).toEqual([]);
});

for (const width of [1440, 768, 390]) test(`Every tour is usable at ${width}px with skip, previous, preview and completion`, async ({ page, baseURL }) => {
  await page.setViewportSize({ width, height: 1000 });
  const network = await prepare(page, baseURL!);
  for (const id of ["getting-started", "sales", "jobs", "finance", "roofing-ai", "admin"]) {
    await openCatalog(page);
    await page.getByTestId(`guidance-start-${id}`).click();
    await expect(card(page)).toBeVisible();
    await card(page).getByRole("button", { name: "Skip step", exact: true }).click();
    await expect(card(page)).toContainText("Step 2 of");
    await card(page).getByRole("button", { name: "Previous", exact: true }).click();
    await expect(card(page)).toContainText("Step 1 of");
    const preview = card(page).getByRole("button", { name: "Preview", exact: true });
    if (await preview.count()) { await preview.click(); await expect(card(page)).toContainText("Preview only"); }
    for (let i = 0; i < 8 && await card(page).count(); i++) {
      await card(page).scrollIntoViewIfNeeded();
      const box = await card(page).boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1);
      await card(page).getByRole("button", { name: "Skip step", exact: true }).click();
    }
    await expect(page.getByTestId("guidance-complete")).toBeVisible();
    await page.getByRole("button", { name: "Back to my workspace" }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  expect(network.mutations).toEqual([]);
  expect(network.errors).toEqual([]);
});

test("Real task save gates progression, failure stays retryable, refresh resumes and checklist records only success", async ({ page, baseURL }) => {
  const network = await prepare(page, baseURL!, { production: true, firstTaskFails: true, run: { tour: "sales", step: "task" } });
  await page.goto("/tasks");
  await expect(card(page).getByRole("button", { name: "Next", exact: true })).toBeDisabled();
  await page.getByTestId("workspace-command-bar").getByRole("button", { name: "Add Task" }).click();
  await page.getByPlaceholder("Enter task title").fill("Guidance test follow-up");
  await page.getByTestId("demo-submit-task").click();
  await expect(card(page)).toContainText("operation failed");
  await expect(card(page).getByRole("button", { name: "Next", exact: true })).toBeDisabled();
  await page.getByTestId("demo-submit-task").click();
  await expect(card(page)).toContainText("Step completed successfully");
  await expect(card(page).getByRole("button", { name: "Next", exact: true })).toBeEnabled();
  await page.reload();
  await expect(card(page)).toContainText("Step completed successfully");
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).milestones["task.created"], key)).toBe(true);
  await card(page).getByRole("button", { name: "Close tour and save progress" }).click();
  await expect(card(page)).toHaveCount(0);
  await openCatalog(page, true);
  await page.getByTestId("guidance-start-sales").click();
  await expect(card(page)).toContainText("Assign a follow-up task");
  await card(page).getByRole("button", { name: "Skip tour", exact: true }).click();
  expect(network.mutations.filter((item) => item.path === "/tasks")).toHaveLength(2);
  expect(network.errors).toEqual([]);
});

test("Permissions hide restricted steps and demo progress never becomes production progress", async ({ page, baseURL }) => {
  const network = await prepare(page, baseURL!, { production: true, permissions: ["tasks.view", "tasks.create"] });
  await openCatalog(page, true);
  await expect(page.getByTestId("guidance-start-admin")).toHaveCount(0);
  await expect(page.getByTestId("guidance-start-finance")).toHaveCount(0);
  await page.getByTestId("guidance-start-sales").click();
  await expect(card(page)).toContainText("Step 1 of 1");
  await expect(card(page)).toContainText("Assign a follow-up task");
  await card(page).getByRole("button", { name: "Preview", exact: true }).click();
  await card(page).getByRole("button", { name: "Finish", exact: true }).click();
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).milestones, key)).toEqual({});
  await page.goto("/demo");
  await page.getByTestId("demo-experience-sales").click();
  await expect(card(page)).toContainText("Capture a lead");
  await card(page).getByRole("button", { name: "Skip tour", exact: true }).click();
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).runs.sales.status, key)).toBe("finished");
  expect(network.mutations.filter((item) => item.path !== "/sessions/activity")).toEqual([]);
});

test("Catalog is keyboard accessible and Escape saves tour progress", async ({ page, baseURL }) => {
  await prepare(page, baseURL!);
  await openCatalog(page);
  const scan = await new AxeBuilder({ page }).include('[data-testid="guidance-catalog"]').analyze();
  expect(scan.violations).toEqual([]);
  await page.getByTestId("guidance-start-getting-started").click();
  await expect(card(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(card(page)).toHaveCount(0);
  await page.reload();
  await expect(card(page)).toHaveCount(0);
});

test("Sales demo completes local lead and task saves, opens details and keeps preview separate", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const network = await prepare(page, baseURL!, { run: { tour: "sales", step: "capture" } });
  await page.goto("/demo/leads");
  await page.getByTestId("demo-create-lead-toolbar").click();
  const form = page.getByRole("dialog").locator("form");
  await form.getByRole("button", { name: "Next", exact: true }).click();
  await expect(card(page).getByRole("button", { name: "Next", exact: true })).toBeDisabled();
  await page.getByPlaceholder("John", { exact: true }).fill("Taylor");
  await page.getByPlaceholder("Doe", { exact: true }).fill("Morgan");
  await page.getByPlaceholder("john@company.com").fill("taylor@example.com");
  await page.getByPlaceholder("+1 (416) 555-0123").fill("416-555-0199");
  for (let index = 0; index < 8 && await form.getByRole("button", { name: "Next", exact: true }).count(); index++) {
    await form.getByRole("button", { name: "Next", exact: true }).click();
  }
  await form.getByRole("button", { name: "Add Lead", exact: true }).click();
  await expect(card(page)).toContainText("Step completed successfully");
  await card(page).getByRole("button", { name: "Next", exact: true }).click();
  await expect(card(page)).toContainText("Review lead details");
  await page.locator('[data-guidance="lead-open"]:visible').filter({ hasText: "Taylor Morgan" }).first().click();
  await expect(page.locator('[data-guidance="lead-details"]')).toBeVisible();
  await expect(card(page)).toContainText("Step completed successfully");
  await page.getByRole("button", { name: "Full Details", exact: true }).click();
  await expect(page).toHaveURL(/\/demo\/leads$/);
  await card(page).getByRole("button", { name: "Next", exact: true }).click();
  await page.getByTestId("workspace-command-bar").getByRole("button", { name: "Add Task" }).click();
  await page.getByPlaceholder("Enter task title").fill("Call Taylor about the roof");
  await page.getByTestId("demo-submit-task").click();
  await expect(card(page)).toContainText("Step completed successfully");
  await card(page).getByRole("button", { name: "Next", exact: true }).click();
  await card(page).getByRole("button", { name: "Preview", exact: true }).click();
  await card(page).getByRole("button", { name: "Next", exact: true }).click();
  await card(page).getByRole("button", { name: "Finish", exact: true }).click();
  const saved = await page.evaluate(() => JSON.parse(sessionStorage.getItem("zodo:guidance:v1:demo")!));
  expect(saved.milestones).toEqual({ "lead.created": true, "task.created": true });
  expect(saved.runs.sales.outcomes.convert).toBe("previewed");
  expect(network.mutations).toEqual([]);
  expect(network.errors).toEqual([]);
});

test("Kanban failed save leaves the card in place and successful retry unlocks guidance", async ({ page, baseURL }) => {
  const network = await prepare(page, baseURL!, { production: true, board: true, run: { tour: "jobs", step: "board" } });
  await page.goto("/kanban");
  await page.getByLabel("Actions for Verify roof dimensions").click();
  await page.getByRole("menuitem", { name: "Move to In Progress" }).click();
  await expect(card(page)).toContainText("operation failed");
  await expect(page.getByTestId("demo-kanban-column-todo").getByTestId("demo-kanban-card-board-test")).toBeVisible();
  await expect(card(page).getByRole("button", { name: "Finish", exact: true })).toBeDisabled();
  await page.getByLabel("Actions for Verify roof dimensions").click();
  await page.getByRole("menuitem", { name: "Move to In Progress" }).click();
  await expect(card(page)).toContainText("Step completed successfully");
  await expect(page.getByTestId("demo-kanban-column-in-progress").getByTestId("demo-kanban-card-board-test")).toBeVisible();
  expect(network.mutations.filter((item) => item.path === "/tasks/board-test").map((item) => item.body.status)).toEqual(["IN_PROGRESS", "IN_PROGRESS"]);
  expect(network.errors).toEqual([]);
});

test("Finance waits for actual estimate and invoice previews without creating financial records", async ({ page, baseURL }) => {
  const network = await prepare(page, baseURL!, { run: { tour: "finance", step: "estimate" } });
  await page.goto("/demo/quotes");
  await expect(card(page).getByRole("button", { name: "Next", exact: true })).toBeDisabled();
  await page.getByRole("row", { name: /EST-1001/ }).click();
  await expect(card(page)).toContainText("Step completed successfully");
  await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).click();
  await card(page).getByRole("button", { name: "Next", exact: true }).click();
  await card(page).getByRole("button", { name: "Preview", exact: true }).click();
  await card(page).getByRole("button", { name: "Next", exact: true }).click();
  await page.getByText("INV-2048", { exact: true }).first().click();
  await expect(card(page)).toContainText("Step completed successfully");
  await card(page).getByRole("button", { name: "Next", exact: true }).click();
  await card(page).getByRole("button", { name: "Finish", exact: true }).click();
  expect(network.mutations).toEqual([]);
  expect(network.errors).toEqual([]);
});

test("Getting Started waits for search and notification UI and can finish normally", async ({ page, baseURL }) => {
  const network = await prepare(page, baseURL!, { run: { tour: "getting-started", step: "dashboard" } });
  await page.goto("/demo");
  await card(page).getByRole("button", { name: "Next", exact: true }).click();
  await card(page).getByRole("button", { name: "Next", exact: true }).click();
  await expect(card(page).getByRole("button", { name: "Next", exact: true })).toBeDisabled();
  await page.getByLabel("Search dashboard").fill("Sarah");
  await expect(card(page)).toContainText("Step completed successfully");
  await page.getByLabel("Search dashboard").fill("");
  await card(page).getByRole("button", { name: "Next", exact: true }).click();
  await page.locator('[data-guidance="notifications"]:visible').first().click();
  await expect(card(page)).toContainText("Step completed successfully");
  await page.locator('[data-guidance="notifications"]:visible').first().click();
  await card(page).getByRole("button", { name: "Next", exact: true }).click();
  await card(page).getByRole("button", { name: "Finish", exact: true }).click();
  await expect(page.getByTestId("guidance-complete")).toBeVisible();
  expect(network.mutations).toEqual([]);
  expect(network.errors).toEqual([]);
});

test("Job, roofing and administration read paths advance through visible controls and safe previews", async ({ page, baseURL }) => {
  const network = await prepare(page, baseURL!);
  for (const id of ["jobs", "roofing-ai", "admin"]) {
    await openCatalog(page);
    await page.getByTestId(`guidance-start-${id}`).click();
    for (let i = 0; i < (id === "admin" ? 4 : 5); i++) {
      await expect(card(page)).toBeVisible();
      if (id === "jobs" && i === 4) {
        await page.getByLabel("Actions for Prepare Johnson Residence proposal").click();
        await page.getByRole("menuitem", { name: "Move to In Progress" }).click();
        await expect(card(page)).toContainText("Step completed successfully");
      } else if (await card(page).getByRole("button", { name: "Preview", exact: true }).count()) {
        await card(page).getByRole("button", { name: "Preview", exact: true }).click();
      }
      const next = card(page).getByRole("button", { name: /^(Next|Finish)$/ });
      await expect(next).toBeEnabled();
      await next.click();
    }
    await expect(page.getByTestId("guidance-complete")).toBeVisible();
    await page.getByRole("button", { name: "Back to my workspace" }).click();
  }
  expect(network.mutations).toEqual([]);
  expect(network.errors).toEqual([]);
});

test("Unavailable controls offer retry and skip; restarting clears only that tour's steps", async ({ page, baseURL }) => {
  await prepare(page, baseURL!, { production: true, run: { tour: "sales", step: "details" } });
  await page.goto("/leads");
  await expect(card(page)).toContainText("This control is not visible yet");
  await card(page).getByRole("button", { name: "Find control / retry", exact: true }).click();
  await expect(card(page).getByRole("button", { name: "Next", exact: true })).toBeDisabled();
  await card(page).getByRole("button", { name: "Skip step", exact: true }).click();
  await expect(card(page)).toContainText("Assign a follow-up task");
  await card(page).getByRole("button", { name: "Close tour and save progress" }).click();
  await openCatalog(page, true);
  await page.getByRole("button", { name: "Restart Sales CRM", exact: true }).click();
  await expect(card(page)).toContainText("Capture a lead");
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).runs.sales.outcomes, key)).toEqual({});
});

test("Workspace switching and logout never restore another workspace's active guidance", async ({ page, baseURL }) => {
  await prepare(page, baseURL!, { production: true, run: { tour: "sales", step: "task" } });
  await page.goto("/tasks");
  await expect(card(page)).toBeVisible();
  await page.evaluate(() => {
    const tenant = JSON.parse(localStorage.getItem("tenant")!);
    localStorage.setItem("tenant", JSON.stringify({ ...tenant, id: "workspace-other" }));
    window.dispatchEvent(new Event("zodo:auth-access-updated"));
  });
  await expect(card(page)).toHaveCount(0);
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).runs.sales.step, key)).toBe("task");
  await page.evaluate(() => localStorage.removeItem("accessToken"));
  await page.goto("/tasks");
  await expect(page).toHaveURL(/\/login$/);
  await expect(card(page)).toHaveCount(0);
});

test("Permission changes remove restricted guidance immediately and focused surfaces pass axe", async ({ page, baseURL }) => {
  await prepare(page, baseURL!, { production: true, permissions: ["tasks.view", "tasks.create"], run: { tour: "sales", step: "task" } });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/tasks");
  await expect(card(page)).toBeVisible();
  expect((await new AxeBuilder({ page }).include('[data-testid="guidance-card"]').analyze()).violations).toEqual([]);
  await page.evaluate(() => {
    localStorage.setItem("permissions", JSON.stringify(["tasks.view"]));
    window.dispatchEvent(new Event("zodo:auth-access-updated"));
  });
  await expect(card(page)).toHaveCount(0);
  await openCatalog(page, true);
  await expect(page.getByTestId("guidance-start-sales")).toHaveCount(0);
  await page.getByRole("button", { name: "Show onboarding checklist" }).click();
  await expect(page.getByTestId("guidance-checklist")).toHaveCount(0);
});

test("Lead conversion waits for the existing confirmation and successful backend response", async ({ page, baseURL }) => {
  const network = await prepare(page, baseURL!, { production: true, lead: true, run: { tour: "sales", step: "convert" } });
  await page.goto("/leads/lead-test");
  await page.locator('[data-guidance="convert-lead"]').click();
  await expect(card(page).getByRole("button", { name: "Next", exact: true })).toBeDisabled();
  expect(network.mutations.filter((item) => item.path.endsWith("/convert"))).toEqual([]);
  await page.getByRole("dialog").getByRole("button", { name: "Convert to Client", exact: true }).click();
  await expect(card(page)).toContainText("operation failed");
  await expect(card(page).getByRole("button", { name: "Next", exact: true })).toBeDisabled();
  await page.getByRole("dialog").getByRole("button", { name: "Convert to Client", exact: true }).click();
  await expect(card(page)).toContainText("Step completed successfully");
  await expect(page).toHaveURL(/\/client-list\/client-test$/);
  await card(page).getByRole("button", { name: "Next", exact: true }).click();
  await card(page).getByRole("button", { name: "Finish", exact: true }).click();
  expect(network.mutations.filter((item) => item.path.endsWith("/convert")).map((item) => item.body)).toEqual([
    { clientType: "INDIVIDUAL", createContact: true }, { clientType: "INDIVIDUAL", createContact: true },
  ]);
  expect(network.errors).toEqual([]);
});
