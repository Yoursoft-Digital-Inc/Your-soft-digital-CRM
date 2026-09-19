import { expect, test, type Page } from "@playwright/test";

const challenge = { twoStepRequired: true, challengeId: "d32215ef-f8d3-468c-8354-12789c978e5d", destination: "ow***@example.test", expiresIn: 300 };
const tenant = { id: "mock-tenant", name: "Mock Workspace", plan: "premium", onboardingCompleted: true, enabledFeatures: ["team", "letterbox", "leads", "finance"] };
const user = { id: "mock-owner", firstName: "Mock", lastName: "Owner", email: "owner@example.test" };
const employee = { id: "mock-employee", ...user, role: { name: "Admin" } };
const session = { tokens: { accessToken: "verified-mock-token", refreshToken: "verified-mock-refresh" }, user, employee, tenant, permissions: ["*"] };
type RequestRecord = { path: string; method: string; body: any; authorization?: string };

async function mockNetwork(page: Page, baseURL: string, options: { signedIn?: boolean; deliveryFails?: boolean; verificationGate?: Promise<void>; expiresIn?: number } = {}) {
  expect(new URL(baseURL).hostname).toBe("127.0.0.1");
  const requests: RequestRecord[] = [], errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("dialog", (dialog) => { errors.push(`Unexpected native ${dialog.type()}`); void dialog.dismiss(); });
  let security = { enforce2FA: false, passwordMinLength: 8, sessionTimeoutMinutes: 300, ipWhitelist: [] };
  if (options.signedIn) await page.addInitScript(({ user, employee, tenant }) => {
    if (localStorage.getItem("accessToken")) return;
    localStorage.setItem("accessToken", "original-mock-token");
    localStorage.setItem("refreshToken", "original-mock-refresh");
    for (const [key, value] of Object.entries({ user, employee, tenant, permissions: ["*"], enabledFeatures: tenant.enabledFeatures, availableFeatures: tenant.enabledFeatures })) localStorage.setItem(key, JSON.stringify(value));
    localStorage.setItem("onboardingCompleted", "true");
  }, { user, employee, tenant });
  await page.context().route("**/*", async (route) => {
    const req = route.request(), url = new URL(req.url());
    if (url.pathname.startsWith("/api/")) {
      const path = url.pathname, method = req.method(), body = req.postData() ? req.postDataJSON() : null;
      requests.push({ path, method, body, authorization: req.headers().authorization });
      let data: any = [];
      if (path.endsWith("/security/two-step/start")) {
        if (options.deliveryFails) return route.fulfill({ status: 503, json: { success: false, message: "The verification email could not be sent. No security settings were changed." } });
        data = challenge;
      } else if (path.endsWith("/two-step/verify")) {
        await options.verificationGate;
        if (body.code !== "123456") return route.fulfill({ status: 400, json: { success: false, message: "Invalid verification code" } });
        data = session;
      } else if (path.endsWith("/auth/login") || path.endsWith("/auth/oauth/exchange")) {
        data = { ...challenge, expiresIn: options.expiresIn ?? 300 };
      } else if (path.endsWith("/auth/oauth/providers")) data = { google: true, microsoft: false, apple: false };
      else if (path.endsWith("/settings/security")) { if (method === "PUT") security = body; data = security; }
      else if (path.endsWith("/sessions/current-status")) data = { active: true, expiresAt: new Date(Date.now() + 3_600_000).toISOString() };
      else if (path.endsWith("/sessions/activity")) data = { expiresAt: new Date(Date.now() + 3_600_000).toISOString() };
      else if (path.endsWith("/permissions/current")) data = { employee, permissions: ["*"] };
      else if (path.endsWith("/settings/general")) data = method === "PUT" ? body : { organizationName: "Mock Workspace", language: "en", timezone: "America/Toronto", currency: "CAD", dateFormat: "YYYY-MM-DD", theme: "light" };
      else if (path.endsWith("/settings/company") || path.endsWith("/settings/company/branding")) data = { companyName: "Mock Workspace", email: "owner@example.test", phone: "", address: "", domain: "", taxId: "", logoUrl: null };
      else if (path.endsWith("/settings/notifications")) data = { emailNotifications: true, pushNotifications: true, desktopNotifications: false, notificationSound: true, weeklyDigest: true, productUpdates: false };
      else if (path.endsWith("/settings/email") || path.endsWith("/mailbox/settings")) data = {
        smtp: { configured: true, host: "smtp.example.test", username: "owner@example.test", port: 587, encryption: "STARTTLS", passwordMasked: "********", senderName: "Mock", senderEmail: "owner@example.test", signature: "" },
        imap: { configured: true, host: "imap.example.test", port: 993, username: "owner@example.test", passwordMasked: "********", encryption: "SSL/TLS" }, templates: [],
      };
      else if (path.endsWith("/emails/config-status")) data = { smtpConfigured: true, imapConfigured: true, mailboxAddress: "owner@example.test" };
      else if (path.endsWith("/settings/billing")) data = {
        key: "PREMIUM", name: "Premium", billingCycle: "MONTHLY", status: "TRIAL", availablePlans: [], features: [],
        monthlyRate: 0, yearlyRate: 0, currentRate: 0, totalPaid: 0,
        usage: { users: { used: 1, limit: 10, percent: 10 }, contacts: { used: 0, limit: 1000, percent: 0 },
          storage: { usedBytes: 0, limitBytes: 1000, percent: 0 }, apiCalls: { used: 0, limit: 10000, percent: 0 } },
      };
      return route.fulfill({ json: { success: true, data, pagination: { page: 1, total: 0, totalPages: 1 } } });
    }
    if (url.origin !== baseURL || !["GET", "HEAD"].includes(req.method())) return route.abort();
    return route.continue();
  });
  await page.context().routeWebSocket("**/*", (socket) => socket.close());
  return { requests, errors, writes: () => requests.filter((r) => r.path.includes("/settings/") && !["GET", "HEAD", "OPTIONS"].includes(r.method)) };
}

const save = (page: Page) => page.getByRole("button", { name: "Save changes", exact: true }).first();
async function confirm(page: Page, accept: boolean) {
  await save(page).click();
  const dialog = page.getByRole("alertdialog", { name: "Are you sure?" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: accept ? "Confirm changes" : "Cancel", exact: true }).click();
  await expect(dialog).not.toBeVisible();
}

for (const section of ["general", "company", "security", "notifications"]) {
  test(`TK0103 ${section}: Cancel sends nothing; Accept saves once`, async ({ page, baseURL }) => {
    const mock = await mockNetwork(page, baseURL!, { signedIn: true });
    await page.goto(`/settings/${section}`);
    await expect.poll(() => mock.errors).toEqual([]);
    await expect(save(page)).toBeVisible();
    await confirm(page, false);
    expect(mock.writes()).toHaveLength(0);
    await confirm(page, true);
    await expect.poll(() => mock.writes().length).toBe(1);
    await expect(save(page)).toBeEnabled();
    expect(mock.writes()[0]).toMatchObject({ path: `/api/v1/settings/${section}`, method: "PUT" });
    expect(mock.errors).toEqual([]);
  });
}

test("TK0103 Escape cancels and double acceptance saves once", async ({ page, baseURL }) => {
  const mock = await mockNetwork(page, baseURL!, { signedIn: true });
  await page.goto("/settings/general");
  await save(page).click();
  await page.getByRole("alertdialog").press("Escape");
  await expect(page.getByRole("alertdialog")).not.toBeVisible();
  expect(mock.writes()).toHaveLength(0);
  await save(page).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Confirm changes" }).evaluate((button: HTMLButtonElement) => { button.click(); button.click(); });
  await expect.poll(() => mock.writes().length).toBe(1);
  await expect(save(page)).toBeEnabled();
  expect(mock.writes()).toHaveLength(1);
});

test("TK0101 activation requires confirmation, delivery and OTP before one settings write", async ({ page, baseURL }) => {
  const mock = await mockNetwork(page, baseURL!, { signedIn: true });
  await page.goto("/settings/security");
  await page.getByRole("switch", { name: "Require email two-step verification" }).click();
  await confirm(page, false);
  expect(mock.writes()).toHaveLength(0);
  await confirm(page, true);
  const dialog = page.getByRole("dialog", { name: "Enable two-step verification" });
  await expect(dialog).toBeVisible();
  expect(mock.writes().map((r) => r.path)).toEqual(["/api/v1/settings/security/two-step/start"]);
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  expect(mock.writes().filter((r) => r.method === "PUT")).toHaveLength(0);
  await confirm(page, true);
  await dialog.getByLabel("Verification code").fill("000000");
  await dialog.getByRole("button", { name: "Verify", exact: true }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Invalid verification code");
  expect(await page.evaluate(() => localStorage.getItem("accessToken"))).toBe("original-mock-token");
  expect(mock.writes().filter((r) => r.method === "PUT")).toHaveLength(0);
  await dialog.getByLabel("Verification code").fill("123456");
  await dialog.getByRole("button", { name: "Verify", exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect.poll(() => mock.writes().filter((r) => r.method === "PUT").length).toBe(1);
  expect(mock.writes().find((r) => r.method === "PUT")).toMatchObject({ authorization: "Bearer verified-mock-token", body: { enforce2FA: true } });
  expect(mock.errors).toEqual([]);
});

test("TK0101 failed delivery leaves policy and session unchanged", async ({ page, baseURL }) => {
  const mock = await mockNetwork(page, baseURL!, { signedIn: true, deliveryFails: true });
  await page.goto("/settings/security");
  await page.getByRole("switch", { name: "Require email two-step verification" }).click();
  await confirm(page, true);
  await expect(page.getByText("The verification email could not be sent. No security settings were changed.", { exact: true })).toBeVisible();
  expect(mock.writes().filter((r) => r.method === "PUT")).toHaveLength(0);
  expect(await page.evaluate(() => localStorage.getItem("accessToken"))).toBe("original-mock-token");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("TK0101 password sign-in stores no session before OTP and blocks duplicate submission", async ({ page, baseURL }) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const mock = await mockNetwork(page, baseURL!, { verificationGate: gate });
  await page.goto("/login");
  await page.locator('input[type="email"]').fill("owner@example.test");
  await page.locator('input[type="password"]').fill("correct-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Verify your sign-in" });
  await expect(dialog).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("accessToken"))).toBeNull();
  await expect(page.locator('input[type="password"]')).toHaveValue("");
  await dialog.getByLabel("Verification code").fill("123456");
  await dialog.getByRole("button", { name: "Verify", exact: true }).click();
  await dialog.locator("form").evaluate((form: HTMLFormElement) => form.requestSubmit());
  await expect.poll(() => mock.requests.filter((r) => r.path.endsWith("/auth/two-step/verify")).length).toBe(1);
  await expect(dialog.getByRole("button", { name: "Cancel", exact: true })).toBeDisabled();
  release();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("accessToken"))).toBe("verified-mock-token");
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("TK0101 social callback exchanges once and hands off to OTP without a session", async ({ page, baseURL }) => {
  const mock = await mockNetwork(page, baseURL!);
  await page.goto("/auth/callback#code=mock-social-code");
  await expect(page.getByRole("dialog", { name: "Verify your sign-in" })).toBeVisible();
  expect(mock.requests.filter((r) => r.path.endsWith("/auth/oauth/exchange"))).toHaveLength(1);
  expect(await page.evaluate(() => localStorage.getItem("accessToken"))).toBeNull();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("TK0101 expired OTP cannot be submitted", async ({ page, baseURL }) => {
  const mock = await mockNetwork(page, baseURL!, { expiresIn: 1 });
  await page.goto("/auth/callback#code=mock-social-code");
  const dialog = page.getByRole("dialog", { name: "Verify your sign-in" });
  await dialog.getByLabel("Verification code").fill("123456");
  await expect(dialog.getByText(/Code expired/)).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Verify", exact: true })).toBeDisabled();
  expect(mock.requests.filter((r) => r.path.endsWith("/two-step/verify"))).toHaveLength(0);
});

for (const viewport of [{ width: 390, height: 420 }, { width: 1366, height: 500 }]) {
  test(`TK0109 short mailbox viewport ${viewport.width}x${viewport.height}`, async ({ page, baseURL }) => {
    const mock = await mockNetwork(page, baseURL!, { signedIn: true });
    await page.setViewportSize(viewport);
    await page.goto("/letterbox");
    const settings = page.getByRole("button", { name: "Open mailbox settings", exact: true });
    if (await settings.isVisible()) await settings.click();
    else await page.getByRole("button", { name: /My Mailbox|Mailbox Settings/i }).first().click();
    const dialog = page.getByRole("dialog", { name: "My Mailbox" });
    await expect(dialog).toBeVisible();
    const box = (await dialog.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0); expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
    const scrollArea = dialog.locator('[class*="overflow-y-auto"]');
    await expect.poll(() => scrollArea.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeGreaterThan(0);
    await scrollArea.evaluate((el) => { el.scrollTop = el.scrollHeight; });
    await expect(dialog.getByRole("button", { name: "Save Mailbox" })).toBeInViewport();
    await dialog.getByRole("button", { name: "Save Mailbox" }).click({ trial: true });
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(dialog).not.toBeVisible();
    expect(mock.requests.filter((r) => r.path.includes("/mailbox/") && r.method !== "GET")).toHaveLength(0);
  });
}
