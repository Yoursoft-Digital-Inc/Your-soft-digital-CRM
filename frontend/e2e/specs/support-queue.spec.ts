import { test, expect, type Page } from "@playwright/test";

async function mockWorkspace(page: Page, permissions = ["*"]) {
  const writes: { path: string; body: any }[] = [];
  await page.addInitScript((permissions) => {
    localStorage.setItem("accessToken", "local-test-only");
    localStorage.setItem("tenant", JSON.stringify({ id: "queue-test", name: "Test Workspace", plan: "premium", onboardingCompleted: true }));
    localStorage.setItem("user", JSON.stringify({ id: "test-user", firstName: "Test", lastName: "Owner" }));
    localStorage.setItem("employee", JSON.stringify({ id: "test-employee", role: { name: permissions.includes("*") ? "Admin" : "Custom Viewer" } }));
    localStorage.setItem("permissions", JSON.stringify(permissions));
    localStorage.setItem("onboardingCompleted", "true");
  }, permissions);
  await page.route("**/api/**", async route => {
    const req = route.request(), path = new URL(req.url()).pathname;
    if (!path.startsWith("/api/")) { await route.fallback(); return; }
    let data: any = {}, meta: any;
    if (req.method() !== "GET") writes.push({ path, body: req.postData() ? req.postDataJSON() : null });
    if (/\/(roles|employees)$/.test(path)) { data = []; meta = { page: 1, limit: 100, total: 0 }; }
    if (path.endsWith("/permissions")) data = [{ id: "view-leads", module: "leads", action: "view", code: "leads.view", name: "View leads" }];
    if (path.endsWith("/notifications")) data = [];
    if (path.endsWith("/emails") || path.endsWith("/emails/labels") || path.endsWith("/mailbox/messages")) data = [];
    if (path.endsWith("/emails/config-status")) data = { smtpConfigured: true, imapConfigured: true, mailboxAddress: "owner@example.test" };
    if (path.endsWith("/mailbox/settings")) data = { smtp: { configured: true }, imap: { configured: true } };
    if (path.endsWith("/sessions/current-status")) data = { active: true, warning: false, expiresAt: new Date(Date.now() + 3600000).toISOString() };
    if (path.endsWith("/settings/company/branding")) data = { companyName: "Test Workspace", logoUrl: "/assets/zodo-crm-mark.svg" };
    if (path.endsWith("/support-tickets")) data = req.method() === "GET" ? [] : {
      ...req.postDataJSON(), id: "ticket-test", ticketNumber: "LOCAL-1", status: "OPEN", priority: "MEDIUM",
      requesterName: "Test Owner", requesterEmail: "owner@example.test", messages: [], attachments: [],
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), messagesCount: 0, internalNotesCount: 0,
    };
    await route.fulfill({ json: { success: true, data, meta } });
  });
  return writes;
}

test.beforeEach(async ({ context }) => {
  await context.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.hostname === "127.0.0.1" && ["4290", "4384"].includes(url.port)) await route.continue();
    else await route.abort();
  });
  await context.routeWebSocket("**/*", socket => socket.close());
});

const ready = async (page: Page) => expect(page.locator("#app-bootstrap-loader")).toHaveCount(0);
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);

for (const width of [320, 390, 768, 1440]) {
  test(`support controls and aligned tabs at ${width}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    const writes = await mockWorkspace(page);
    await page.goto("/help"); await ready(page);
    await expect(page.getByRole("link", { name: "Send Email" })).toHaveAttribute("href", "mailto:support@zodo.ca");
    await page.getByRole("button", { name: "Message Support", exact: true }).click();
    await expect(page).toHaveURL(/\/support\/tickets$/);
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: /Create Ticket/ })).toBeDisabled();
    await dialog.getByPlaceholder("Brief description of the issue").fill("Local support regression");
    await dialog.getByPlaceholder("Provide details about the issue...").fill("This is a local mocked support message, not a production request.");
    await dialog.getByLabel("Page URL").fill("https://roofing.zodo.ca/dashboard");
    await dialog.getByRole("button", { name: /Create Ticket/ }).click();
    await expect(dialog).toBeHidden();
    expect(writes.some(item => item.path.endsWith("/support-tickets") && item.body.subject === "Local support regression")).toBe(true);
    const tabs = page.getByRole("tablist", { name: "Support sections" });
    const boxes = await tabs.getByRole("tab").evaluateAll(nodes => nodes.map(node => { const b = node.getBoundingClientRect(); return { y: b.y, h: b.height }; }));
    expect(new Set(boxes.map(b => b.y)).size).toBe(1);
    expect(new Set(boxes.map(b => b.h)).size).toBe(1);
    await noOverflow(page);
    await page.screenshot({ path: info.outputPath(`support-${width}.png`) });
    await page.goto("/help");
    await page.getByRole("button", { name: "Request a Callback" }).click();
    await expect(page.getByPlaceholder("Brief description of the issue")).toHaveValue("Support callback request");
  });

  test(`role creation stays on roles at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const writes = await mockWorkspace(page);
    await page.goto("/roles"); await ready(page);
    await expect(page.locator(".roles-reference-page")).toBeVisible();
    // Exercise the shared mobile/keyboard create dispatcher, not a direct form injection.
    await page.evaluate(async () => { const { triggerCreateUiAction } = await import("/src/lib/app-shortcuts.ts"); await triggerCreateUiAction(); });
    await expect(page.getByRole("heading", { name: "Create New Role" })).toBeVisible();
    await expect(page).toHaveURL(/\/roles$/);
    await page.getByPlaceholder("e.g. Account Executive").fill("Local role");
    await page.getByRole("button", { name: "Create Role", exact: true }).click();
    await expect.poll(() => writes.filter(item => item.path.endsWith("/roles")).length).toBe(1);
    expect(writes.find(item => item.path.endsWith("/roles"))?.body).toEqual({ name: "Local role", permissionIds: ["view-leads"] });
    await noOverflow(page);
  });

  test(`product CTAs and mobile plan selection at ${width}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("http://127.0.0.1:4384/product/");
    const explore = page.getByRole("link", { name: "Explore Features", exact: true });
    await expect(explore).toBeEnabled();
    await explore.click();
    await expect.poll(async () => (await page.locator("#pp-features").boundingBox())!.y).toBeLessThan(200);
    await page.locator(".pp-hero").getByRole("link", { name: "Get Demo", exact: true }).click();
    await expect(page).toHaveURL(/\/book-demo\/?$/);
    await expect(page.getByText("Tell us about your team", { exact: true })).toBeVisible();
    await page.goto("http://127.0.0.1:4384/pricing/");
    const select = page.getByRole("combobox", { name: "Compare plan" });
    if (width < 768) {
      await expect(select).toHaveValue("starter");
      for (const [plan, users] of [["starter", "Up to 2"], ["growth", "Up to 5"], ["pro", "Up to 10"]]) {
        await select.selectOption(plan);
        await expect(page.locator(".pricing-compare-table").getByText(users, { exact: true })).toBeVisible();
        await expect(page.locator(".pricing-compare-table thead th:visible")).toHaveCount(2);
      }
    } else {
      await expect(select).toBeHidden();
      await expect(page.locator(".pricing-compare-table thead th:visible")).toHaveCount(4);
    }
    await noOverflow(page);
    await page.locator(".pricing-compare-sec").screenshot({ path: info.outputPath(`pricing-${width}.png`) });
  });
}

test("all six tutorials have usable steps, back, completion and close", async ({ page }) => {
  await mockWorkspace(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/help"); await ready(page);
  const cards = page.getByRole("button", { name: /^Open tutorial:/ });
  await expect(cards).toHaveCount(6);
  for (let index = 0; index < 6; index++) {
    await cards.nth(index).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Step 1 of 4")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Previous" })).toBeDisabled();
    await dialog.getByRole("button", { name: "Next" }).click();
    await dialog.getByRole("button", { name: "Previous" }).click();
    for (let step = 0; step < 3; step++) await dialog.getByRole("button", { name: "Next" }).click();
    const routes = ["/settings/general", "/leads/pipeline", "/dashboard", "/invoice", "/employees", "/reports"];
    await expect(dialog.getByRole("link", { name: "Open module" })).toHaveAttribute("href", routes[index]);
    const box = await dialog.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0); expect(box!.x + box!.width).toBeLessThanOrEqual(390);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  }
});

test("read-only role access cannot open or submit role creation", async ({ page }) => {
  const writes = await mockWorkspace(page, ["roles.view"]);
  await page.goto("/roles"); await ready(page);
  await expect(page.locator(".roles-reference-page")).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("zodo:roles-create")));
  await expect(page.getByText("You do not have permission to create roles.", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Create New Role" })).toBeHidden();
  expect(writes.filter(item => item.path.endsWith("/roles"))).toHaveLength(0);
});

test("role drafts survive unchanged access checks but close when permissions change", async ({ page }) => {
  await mockWorkspace(page);
  await page.goto("/roles"); await ready(page);
  await page.getByRole("button", { name: "Add role", exact: true }).click();
  const name = page.getByPlaceholder("e.g. Account Executive");
  await name.fill("Unsaved role draft");
  await page.evaluate(() => {
    window.dispatchEvent(new Event("zodo:auth-access-updated"));
    window.dispatchEvent(new StorageEvent("storage", { key: "permissions" }));
  });
  await expect(name).toHaveValue("Unsaved role draft");
  await page.evaluate(() => {
    localStorage.setItem("employee", JSON.stringify({ id: "test-employee", role: { name: "Custom Viewer" } }));
    localStorage.setItem("permissions", JSON.stringify(["roles.view"]));
    window.dispatchEvent(new Event("zodo:auth-access-updated"));
  });
  await expect(page.getByRole("heading", { name: "Create New Role" })).toBeHidden();
  await page.evaluate(() => window.dispatchEvent(new Event("zodo:roles-create")));
  await expect(page.getByText("You do not have permission to create roles.")).toBeVisible();
});

test("mail uses one AI launcher and retains the mobile fallback", async ({ page }, info) => {
  await mockWorkspace(page);
  await page.setViewportSize({ width: 1440, height: 1080 });
  await page.goto("/letterbox"); await ready(page);
  await expect(page.locator("[data-inline-ai-launcher]")).toBeVisible();
  await expect(page.getByTestId("global-ai-fab")).toBeHidden();
  await page.getByRole("button", { name: "Ask ZodoBot", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Ask Zodo AI", exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath("mail-assistant-1440.png") });
  await page.reload(); await ready(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator("[data-inline-ai-launcher]")).toBeHidden();
  await expect(page.getByTestId("global-ai-fab")).toBeVisible();
  await noOverflow(page);
});

test("expanded tenant logo has readable width without clipping the brand", async ({ page }, info) => {
  await mockWorkspace(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/help"); await ready(page);
  const logo = page.locator(".zodo-sidebar-logo-custom");
  await expect(logo).toBeVisible();
  const box = await logo.boundingBox();
  expect(box!.width).toBe(64); expect(box!.height).toBe(36);
  await expect(logo.locator("img")).toHaveCSS("padding", "0px");
  await expect(logo.locator("img")).toHaveCSS("object-fit", "contain");
  await page.locator(".zodo-sidebar-brand").screenshot({ path: info.outputPath("tenant-logo.png") });
});
