import { test, expect, type Page } from "@playwright/test";

const pageUrl = "https://roofing.zodo.ca/settings/general";
const screenshot = { name: "issue.png", mimeType: "image/png", buffer: Buffer.from("local screenshot fixture") };
async function workspace(page: Page, options: { failFirst?: boolean; savedUrl?: boolean; permissions?: string[] } = {}) {
  const writes: { path: string; payload: any; files: string[] }[] = [];
  let ticket: any = { id: "ticket-test", ticketNumber: "LOCAL-1", subject: "Reopening screenshot regression", description: "This issue still needs attention.",
    pageUrl: options.savedUrl ? pageUrl : null, status: "RESOLVED", priority: "MEDIUM", category: "Technical", requesterName: "Test Owner", requesterEmail: "owner@example.test",
    messages: [], attachments: [{ name: "original.png", url: "/original.png" }], activity: [], tags: [], messagesCount: 0, internalNotesCount: 0,
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  await page.addInitScript(permissions => {
    localStorage.setItem("accessToken", "local-test-only");
    localStorage.setItem("tenant", JSON.stringify({ id: "support-test", name: "Test Workspace", plan: "premium", onboardingCompleted: true }));
    localStorage.setItem("user", JSON.stringify({ id: "owner", firstName: "Test", lastName: "Owner", email: "owner@example.test" }));
    localStorage.setItem("employee", JSON.stringify({ id: "employee", role: { name: permissions.includes("*") ? "Admin" : "Custom Viewer" } }));
    localStorage.setItem("permissions", JSON.stringify(permissions));
    localStorage.setItem("onboardingCompleted", "true");
  }, options.permissions || ["*"]);
  await page.route("**/api/**", async route => {
    const req = route.request(), path = new URL(req.url()).pathname;
    if (!path.startsWith("/api/")) { await route.fallback(); return; }
    let payload: any = {}, data: any = {};
    const files: string[] = [];
    if (req.method() !== "GET") {
      if (req.headers()["content-type"]?.startsWith("multipart/")) {
        const form = await new Response(req.postDataBuffer(), { headers: { "Content-Type": req.headers()["content-type"] } }).formData();
        for (const [key, value] of form.entries()) { if (typeof value === "string") payload[key] = value; else files.push(value.name); }
      } else payload = req.postDataJSON();
      if (path.includes("/support-tickets")) writes.push({ path, payload, files });
      if (options.failFirst && path.endsWith("/status") && writes.length === 1) {
        await route.fulfill({ status: 503, json: { message: "Temporary upload failure" } }); return;
      }
    }
    if (path.endsWith("/support-tickets/stream")) { await route.abort(); return; }
    if (path.endsWith("/status") && path.includes("support-tickets")) {
      ticket = { ...ticket, ...payload, attachments: [...ticket.attachments, ...files.map(name => ({ name, url: "/" + name }))],
        messages: [...ticket.messages, { id: "reopen-message", sender: "Test Owner", message: payload.comment + "\nPage URL: " + payload.pageUrl, createdAt: new Date().toISOString(), isStaff: false }] };
      data = ticket;
    } else if (path.endsWith("/support-tickets/with-attachments") || (path.endsWith("/support-tickets") && req.method() === "POST")) {
      ticket = { ...ticket, ...payload, status: "OPEN", attachments: files.map(name => ({ name, url: "/" + name })) }; data = ticket;
    } else if (path.endsWith("/support-tickets/ticket-test")) data = ticket;
    else if (path.endsWith("/support-tickets")) data = [ticket];
    else if (/\/(notifications|employees|roles)$/.test(path)) data = [];
    else if (path.endsWith("/sessions/current-status")) data = { active: true, warning: false, expiresAt: new Date(Date.now() + 3600000).toISOString() };
    else if (path.endsWith("/settings/company/branding")) data = { companyName: "Test Workspace" };
    await route.fulfill({ json: { success: true, data, meta: { page: 1, total: 1, totalPages: 1 } } });
  });
  return writes;
}
test.beforeEach(async ({ context }) => {
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    return url.origin === "http://127.0.0.1:4297" && !url.pathname.startsWith("/api/") && route.request().method() === "GET" ? route.continue() : route.abort();
  });
  await context.routeWebSocket("**/*", socket => socket.close());
});
async function openTicket(page: Page) {
  await page.goto("/support/tickets");
  await expect(page.locator("#app-bootstrap-loader")).toHaveCount(0);
  await page.getByRole("heading", { name: "Reopening screenshot regression", exact: true }).click();
  await page.getByRole("button", { name: "Reopen Ticket", exact: true }).click();
  return page.getByRole("dialog", { name: "Reopen this ticket?" });
}
for (const width of [320, 390, 768, 1440]) {
  test(`create requires page URL and uploads files at ${width}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 844 });
    const writes = await workspace(page);
    await page.goto("/help");
    await page.getByRole("button", { name: "Message Support", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Create Support Ticket" });
    await expect(page.getByTestId("global-ai-fab")).toBeHidden();
    await dialog.getByPlaceholder("Brief description of the issue").fill("A new issue");
    await dialog.getByPlaceholder("Provide details about the issue...").fill("A detailed local test request.");
    const submit = dialog.getByRole("button", { name: "Create Ticket", exact: true });
    await expect(submit).toBeDisabled();
    await dialog.getByLabel("Page URL").fill("javascript:alert(1)");
    await expect(submit).toBeDisabled();
    await dialog.getByLabel("Page URL").fill(pageUrl);
    await dialog.getByLabel("Screenshots / files").setInputFiles(screenshot);
    await dialog.getByRole("button", { name: "Remove issue.png" }).click();
    await dialog.getByLabel("Screenshots / files").setInputFiles(screenshot);
    await submit.scrollIntoViewIfNeeded();
    const box = await dialog.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(-1); expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1);
    expect(box!.height).toBeLessThanOrEqual(844);
    await page.screenshot({ path: info.outputPath(`create-${width}.png`) });
    await submit.click();
    await expect(dialog).toBeHidden();
    expect(writes[0]).toMatchObject({ payload: { pageUrl, subject: "A new issue" }, files: ["issue.png"] });
  });
  test(`reopen retains files on failure and saves the URL at ${width}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 844 });
    const writes = await workspace(page, { failFirst: true });
    const dialog = await openTicket(page);
    await expect(page.getByTestId("global-ai-fab")).toBeHidden();
    await dialog.getByLabel("What still needs to be fixed?").fill("Still broken after the fix.");
    const submit = dialog.getByRole("button", { name: "Reopen Ticket", exact: true });
    await expect(submit).toBeDisabled();
    await dialog.getByLabel("Page URL").fill(pageUrl);
    await dialog.getByLabel("Screenshots / files").setInputFiles(screenshot);
    await submit.click();
    await expect(page.getByText("Temporary upload failure", { exact: true })).toBeVisible();
    await expect(dialog.getByLabel("Page URL")).toHaveValue(pageUrl);
    await expect(dialog.getByText("issue.png", { exact: true })).toBeVisible();
    await page.screenshot({ path: info.outputPath(`reopen-${width}.png`) });
    const box = await dialog.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(-1); expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1);
    await submit.click();
    await expect(dialog).toBeHidden();
    expect(writes).toHaveLength(2);
    expect(writes[1]).toMatchObject({ payload: { status: "OPEN", comment: "Still broken after the fix.", pageUrl }, files: ["issue.png"] });
    await expect(page.getByRole("link", { name: pageUrl, exact: true })).toBeVisible();
    await expect(page.getByRole("link").filter({ hasText: "original.png" })).toBeVisible();
    await expect(page.getByRole("link").filter({ hasText: "issue.png" })).toBeVisible();
  });
}
test("prefills existing page URL and rejects unsafe files and file count", async ({ page }) => {
  await workspace(page, { savedUrl: true });
  const dialog = await openTicket(page);
  await expect(dialog.getByLabel("Page URL")).toHaveValue(pageUrl);
  await dialog.getByLabel("Screenshots / files").setInputFiles({ ...screenshot, name: "script.html" });
  await expect(dialog.getByRole("alert")).toHaveText("Use a screenshot, video, PDF, document or ZIP.");
  await dialog.getByLabel("Screenshots / files").setInputFiles(Array.from({ length: 11 }, (_, i) => ({ ...screenshot, name: `issue-${i}.png` })));
  await expect(dialog.getByRole("alert")).toHaveText("Attach at most 10 files.");
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(dialog).toBeHidden();
});
test("Kanban move opens the same reopening form", async ({ page }) => {
  await workspace(page, { savedUrl: true });
  await page.goto("/support/tickets");
  await page.getByRole("button", { name: "Kanban", exact: true }).click();
  await page.getByRole("button", { name: "Move ticket", exact: true }).click();
  await page.getByRole("menuitem", { name: "Move to Open", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Reopen this ticket?" });
  await expect(dialog.getByLabel("Page URL")).toHaveValue(pageUrl);
  await expect(dialog.getByRole("button", { name: "Add files", exact: true })).toBeVisible();
});
test("view-only requesters cannot reopen tickets", async ({ page }) => {
  const writes = await workspace(page, { permissions: ["support.view"] });
  await page.goto("/support/tickets");
  await page.getByRole("heading", { name: "Reopening screenshot regression", exact: true }).click();
  await expect(page.getByRole("button", { name: "Reopen Ticket", exact: true })).toHaveCount(0);
  expect(writes).toHaveLength(0);
});
