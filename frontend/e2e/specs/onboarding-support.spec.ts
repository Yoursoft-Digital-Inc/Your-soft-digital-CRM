import { expect, test, type Page } from "@playwright/test";
import { BILLING_PLANS, normalizePlanKey } from "../../../backend/src/modules/settings/settings.constants";

const tenant = {
  id: "onboarding-test", name: "Mock Roofing", slug: "mock-roofing", plan: "standard",
  onboardingCompleted: false,
  availableModules: ["leads", "finance", "projects", "team"],
  availableFeatures: ["leads", "finance", "projects", "team", "tasks", "calendar"],
  enabledModules: ["leads", "finance", "projects", "team"],
  enabledFeatures: ["leads", "finance", "projects", "team", "tasks", "calendar"],
};
const onboarding = {
  modules: ["leads", "finance", "projects", "team"],
  settings: { currency: "CAD", timezone: "America/Toronto", dateFormat: "YYYY-MM-DD" },
  companyProfile: { companyName: "Mock Roofing", email: "owner@example.test", address: "", domain: "", phone: "", taxId: "" },
  businessProfile: { services: ["repair"], serviceArea: "Test area", primaryRoofMaterial: "Shingles", averageJobDays: 5, emergencyJobs: false },
  invoiceSettings: { invoicePrefix: "INV-", paymentTermsDays: 14, defaultDepositPercent: 30, gstRate: 5, pstRate: 7, enablePst: true },
  teamInvites: [{ email: "", role: "employee" }],
  jobTemplates: [{ name: "Roof replacement", jobType: "REPLACEMENT", defaultTimeline: 5, crewSize: 4, tasks: [
    { title: "First task", offsetDays: 0, estimatedMinutes: 180 },
    { title: "Second task", offsetDays: 0, estimatedMinutes: 120 },
  ] }],
};

type ApiRequest = { path: string; method: string; body: Record<string, any> | null };

async function mockNetwork(page: Page, baseURL: string, options: { signedIn?: boolean; failInvites?: boolean } = {}) {
  expect(new URL(baseURL).hostname).toBe("127.0.0.1");
  const requests: ApiRequest[] = [];
  const forbiddenRequests: string[] = [];
  const pageErrors: string[] = [];
  let savedOnboarding = structuredClone(onboarding);
  let selectedPlan = tenant.plan;
  let completed = false;
  let invitationResults: Array<{ email: string; role: string; sent: boolean; message?: string }> = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  if (options.signedIn) await page.addInitScript(({ tenant }) => {
    if (localStorage.getItem("accessToken")) return;
    localStorage.setItem("accessToken", "mock-local-token");
    localStorage.setItem("tenant", JSON.stringify(tenant));
    localStorage.setItem("user", JSON.stringify({ id: "owner-test", firstName: "Test", lastName: "Owner" }));
    localStorage.setItem("employee", JSON.stringify({ id: "employee-test", role: { name: "Admin" } }));
    localStorage.setItem("permissions", JSON.stringify(["*"]));
    localStorage.setItem("onboardingCompleted", "false");
  }, { tenant });

  // No API request is continued, including unknown endpoints. No remote asset is fetched.
  await page.context().route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.startsWith("/api/")) {
      const method = request.method();
      const body = request.postData() ? request.postDataJSON() : null;
      requests.push({ path: url.pathname, method, body });
      let data: unknown = {};
      if (url.pathname.endsWith("/tenants/onboarding/address-suggestions")) {
        data = [{ description: "123 Test Street, Toronto, ON", placeId: "mock-place" }];
      } else if (url.pathname.endsWith("/tenants/onboarding")) {
        if (method === "PUT") {
          savedOnboarding = body;
          completed = true;
          invitationResults = body.teamInvites.map((invite: { email: string; role: string }) => ({
            ...invite, sent: !options.failInvites,
            ...(options.failInvites ? { message: "Mock delivery unavailable. Use Forgot password." } : {}),
          }));
        }
        data = { tenant: { ...tenant, plan: selectedPlan, onboardingCompleted: completed }, onboarding: savedOnboarding, invitationResults };
      } else if (url.pathname.endsWith("/auth/signup")) {
        selectedPlan = body.plan;
        data = {
          tokens: { accessToken: "mock-local-token" },
          tenant: { ...tenant, plan: selectedPlan },
          user: { id: "owner-test", firstName: "Test", lastName: "Owner" },
          employee: { id: "employee-test", role: { name: "Admin" } }, permissions: ["*"],
        };
      } else if (url.pathname.endsWith("/auth/signup/otp/send")) {
        data = { destination: "+1555***0100", expiresIn: 600 };
      } else if (url.pathname.endsWith("/sessions/current-status")) {
        data = { active: true, warning: false, logoutAt: null, expiresAt: new Date(Date.now() + 3_600_000).toISOString() };
      } else if (url.pathname.endsWith("/sessions/activity")) {
        data = { expiresAt: new Date(Date.now() + 3_600_000).toISOString() };
      } else if (url.pathname.endsWith("/settings/billing")) {
        const plan = BILLING_PLANS[normalizePlanKey(selectedPlan)];
        data = {
          ...plan, billingCycle: "MONTHLY", status: "TRIAL", monthlyRate: plan.monthlyPrice,
          yearlyRate: plan.yearlyPrice, currentRate: plan.monthlyPrice, totalPaid: 0,
          nextBillingDate: null, subscribedSince: null, cancelledAt: null,
          availablePlans: Object.values(BILLING_PLANS).map((item) => ({ ...item, monthlyRate: item.monthlyPrice, yearlyRate: item.yearlyPrice })),
          usage: { users: { used: 1, limit: 10, percent: 10 }, contacts: { used: 0, limit: 1000, percent: 0 },
            storage: { usedBytes: 0, limitBytes: 1024, percent: 0 }, apiCalls: { used: 0, limit: 10000, percent: 0 } },
        };
      } else if (url.pathname.endsWith("/settings/general")) {
        data = { organizationName: tenant.name, language: "en", timezone: "America/Toronto", currency: "CAD", dateFormat: "YYYY-MM-DD", theme: "light" };
      } else if (url.pathname.endsWith("/settings/email")) {
        data = { smtp: {}, imap: {}, templates: [] };
      } else if (url.pathname.endsWith("/settings/company") || url.pathname.endsWith("/settings/company/branding")) {
        data = savedOnboarding.companyProfile;
      } else if (url.pathname.endsWith("/notifications")) {
        data = [];
      }
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true, data }) });
      return;
    }
    if (url.origin !== new URL(baseURL).origin || !["GET", "HEAD"].includes(request.method())) {
      if (!["image", "stylesheet", "font"].includes(request.resourceType())) forbiddenRequests.push(request.url());
      await route.abort();
      return;
    }
    await route.continue();
  });
  await page.context().routeWebSocket("**/*", (socket) => socket.close());
  return { requests, pageErrors, forbiddenRequests };
}

const next = (page: Page) => page.getByRole("button", { name: "Continue", exact: true }).click();
const ready = (page: Page) => expect(page.locator("#app-bootstrap-loader")).toHaveCount(0);

async function dismissToasts(page: Page) {
  for (const close of await page.locator('[data-state="open"] [toast-close]').all()) await close.click();
  await expect(page.locator('[data-state="open"] [toast-close]')).toHaveCount(0);
}

async function reachPlan(page: Page) {
  await page.getByPlaceholder("Alex Morgan").fill("Test Owner");
  await page.getByPlaceholder("alex@company.com").fill("owner@example.test");
  await page.getByPlaceholder("Minimum 6 characters").fill("secret123");
  await page.getByPlaceholder("Re-enter password").fill("secret123");
  await next(page);
  await page.getByPlaceholder("Acme Roofing").fill("Mock Roofing");
  await next(page);
  await page.getByPlaceholder("555 010 2200").fill("5550100100");
  await next(page);
}

test("TK-0085/0086 password reveal, rules and explicit trial gate", async ({ page, baseURL }) => {
  const network = await mockNetwork(page, baseURL!);
  await page.goto("/signup");
  const password = page.getByPlaceholder("Minimum 6 characters");
  const confirm = page.getByPlaceholder("Re-enter password");
  await expect(page.getByText("At least 6 characters. Both passwords must match.")).toBeVisible();
  await password.fill("secret123");
  await page.getByRole("button", { name: "Show password", exact: true }).click();
  await expect(password).toHaveAttribute("type", "text");
  await expect(confirm).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Hide password", exact: true }).click();
  await expect(password).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Show confirm password", exact: true }).click();
  await expect(confirm).toHaveAttribute("type", "text");
  await reachPlan(page);
  const trial = page.getByRole("checkbox", { name: /14-day free trial/ });
  await expect(trial).not.toBeChecked();
  await next(page);
  await expect(page.getByText("Choose the free trial to continue.")).toBeVisible();
  expect(network.requests.some((request) => request.path.endsWith("/otp/send"))).toBe(false);
  await page.getByRole("button", { name: /Enterprise \$399/ }).click();
  await page.getByRole("checkbox", { name: /14-day free trial of Enterprise/ }).check();
  await next(page);
  await expect(page.getByRole("heading", { name: "Verify your phone" })).toBeVisible();
  await expect.poll(() => network.requests.filter((request) => request.path.endsWith("/otp/send")).length).toBe(1);
  expect(network.pageErrors).toEqual([]);
  expect(network.forbiddenRequests).toEqual([]);
});

for (const viewport of [{ width: 1920, height: 1080 }, { width: 1365, height: 768 }, { width: 390, height: 844 }]) {
  test(`TK-0117 signup first/OTP steps do not overlap at ${viewport.width}x${viewport.height}`, async ({ page, baseURL }, testInfo) => {
    const network = await mockNetwork(page, baseURL!);
    await page.setViewportSize(viewport);
    await page.goto("/signup");
    await ready(page);
    for (const step of [1, 5]) {
      if (step === 5) {
        await reachPlan(page);
        await page.getByRole("checkbox", { name: /14-day free trial/ }).check();
        await next(page);
        await expect(page.getByRole("heading", { name: "Verify your phone" })).toBeVisible();
        await expect(page.getByText("SMS OTP sent", { exact: true })).toBeVisible();
        await dismissToasts(page);
      } else {
        await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
      if (viewport.width > 860) {
        const feature = await page.locator(".zodo-feat-row").boundingBox();
        const card = await page.locator(".zodo-start-card").boundingBox();
        expect(card!.y).toBeGreaterThanOrEqual(feature!.y + feature!.height + 12);
      }
      const heading = await page.locator(".zodo-login-heading").boundingBox();
      const form = await page.locator(".zodo-signup-form").boundingBox();
      expect(form!.y).toBeGreaterThanOrEqual(heading!.y + heading!.height);
      await page.screenshot({ path: testInfo.outputPath(`signup-${viewport.width}-step-${step}.png`), fullPage: true });
    }
    expect(network.pageErrors).toEqual([]);
    expect(network.forbiddenRequests).toEqual([]);
  });
}

test("TK-0092/0093/0094/0095/0096/0097/0098 onboarding edit, completion and invitation failure", async ({ page, baseURL }, testInfo) => {
  const network = await mockNetwork(page, baseURL!, { signedIn: true, failInvites: true });
  await page.goto("/onboarding");
  await ready(page);
  await expect(page.getByPlaceholder("Company name", { exact: true })).toHaveValue("Mock Roofing");
  await expect(page.getByPlaceholder("Your website or domain")).toHaveValue("");
  await expect(page.getByPlaceholder(/JJ Roofing|jjroofing\.ca/)).toHaveCount(0);
  const address = page.getByRole("textbox", { name: "Business Address" });
  await address.fill("123 Test");
  await page.getByRole("button", { name: "123 Test Street, Toronto, ON" }).click();
  await expect(address).toHaveValue("123 Test Street, Toronto, ON");
  await next(page);
  await expect(page.getByPlaceholder("Surrey, BC + 50km")).toBeVisible();
  await next(page);
  await page.getByRole("combobox", { name: "Timezone" }).selectOption("America/Vancouver");
  await next(page);
  await expect(page.getByRole("spinbutton", { name: "GST %" })).toHaveValue("5");
  await expect(page.getByRole("spinbutton", { name: "PST %" })).toHaveValue("7");
  await page.getByRole("spinbutton", { name: "Default Deposit %" }).fill("0");
  await page.getByRole("spinbutton", { name: "Payment Terms Days" }).fill("0");
  await expect(page.getByText(/not an additional tax or charge/)).toBeVisible();
  await next(page);
  await page.getByPlaceholder("name@company.com").fill("crew@example.test");
  await page.getByRole("combobox").click();
  await page.getByRole("option", { name: "Manager", exact: true }).click();
  await next(page);
  const name = page.getByRole("textbox", { name: "Template Name" }).first();
  await name.fill("");
  await name.pressSequentially("Custom Roof Template");
  await expect(name).toHaveValue("Custom Roof Template");
  await expect(name).toBeFocused();
  const task = page.getByPlaceholder("Task title").first();
  await task.fill("");
  await task.pressSequentially("Install new roof carefully");
  await expect(task).toHaveValue("Install new roof carefully");
  await expect(task).toBeFocused();
  const days = page.getByRole("spinbutton", { name: "Days after job start" }).first();
  await days.fill("");
  await expect(days).toHaveValue("");
  await days.pressSequentially("1");
  await expect(days).toHaveValue("1");
  await days.fill("01");
  await task.click();
  await expect(days).toHaveValue("1");
  await days.fill("0");
  await task.click();
  await expect(days).toHaveValue("0");
  await page.screenshot({ path: testInfo.outputPath("task-editing.png"), fullPage: true });
  await page.getByRole("button", { name: "Finish Setup" }).click();
  await expect(page.getByRole("heading", { name: "Welcome to Mock Roofing" })).toBeVisible();
  await expect(page).toHaveURL(/\/onboarding$/);
  await expect(page.getByText("Some invitations need attention")).toBeVisible();
  await expect(page.getByText("crew@example.test: Mock delivery unavailable. Use Forgot password.")).toBeVisible();
  const saved = network.requests.find((request) => request.path.endsWith("/tenants/onboarding") && request.method === "PUT")!.body!;
  expect(saved.settings.timezone).toBe("America/Vancouver");
  expect(saved.invoiceSettings).toMatchObject({ paymentTermsDays: 0, defaultDepositPercent: 0, gstRate: 5, pstRate: 7 });
  expect(saved.teamInvites).toEqual([{ email: "crew@example.test", role: "manager" }]);
  expect(saved.jobTemplates[0].tasks.map((task: { offsetDays: number }) => task.offsetDays)).toEqual([0, 0]);
  await page.reload();
  await ready(page);
  await expect(page.getByRole("heading", { name: "Welcome to Mock Roofing" })).toBeVisible();
  await expect(page.getByText("Some invitations need attention")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("completion-invitation-failure.png"), fullPage: true });
  expect(network.pageErrors).toEqual([]);
  expect(network.forbiddenRequests).toEqual([]);
  await page.getByRole("button", { name: "Go to Dashboard" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

for (const plan of [
  { key: "basic", name: "Starter", price: 149 },
  { key: "standard", name: "Professional", price: 249 },
  { key: "premium", name: "Enterprise", price: 399 },
]) {
  test(`TK-0099 ${plan.name} $${plan.price} persists from signup through onboarding to billing`, async ({ page, baseURL }, testInfo) => {
    const network = await mockNetwork(page, baseURL!);
    await page.goto("/signup");
    await ready(page);
    await reachPlan(page);
    const choice = page.getByRole("button", { name: new RegExp(`${plan.name} \\$${plan.price}`) });
    await choice.click();
    await page.getByRole("checkbox", { name: new RegExp(`14-day free trial of ${plan.name}`) }).check();
    await next(page);
    for (let digit = 1; digit <= 6; digit++) await page.getByRole("textbox", { name: `Digit ${digit}`, exact: true }).fill(String(digit));
    await dismissToasts(page);
    await page.getByRole("button", { name: "Verify & Create" }).click();
    await expect(page).toHaveURL(/\/onboarding$/);
    await expect(page.getByText(`${plan.name} Plan`, { exact: true })).toBeVisible();
    expect(network.requests.find((request) => request.path.endsWith("/auth/signup"))?.body?.plan).toBe(plan.key);
    await dismissToasts(page);
    await page.getByRole("textbox", { name: "Business Address" }).fill("123 Test Street");
    for (let step = 0; step < (plan.key === "basic" ? 4 : 5); step++) await next(page);
    await page.getByRole("button", { name: "Finish Setup" }).click();
    await expect(page.getByRole("heading", { name: "Welcome to Mock Roofing" })).toBeVisible();
    await page.reload();
    await ready(page);
    await expect(page.getByText(`${plan.name} Plan`, { exact: true })).toBeVisible();
    await page.goto("/settings/billing");
    await ready(page);
    await expect(page.getByRole("heading", { name: `${plan.name} Plan`, exact: true })).toBeVisible();
    const current = page.getByRole("button", { name: new RegExp(`${plan.name}.*Current`) });
    await expect(current).toContainText(`$${plan.price}`);
    await expect(page.getByText(`${plan.name} monthly plan selected`, { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Confirm plan", exact: true })).toBeVisible();
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("tenant") || "{}").plan)).toBe(plan.key);
    expect(network.requests.filter((request) => request.path.includes("/settings/billing") && request.method !== "GET")).toEqual([]);
    expect(network.pageErrors).toEqual([]);
    expect(network.forbiddenRequests).toEqual([]);
    await page.screenshot({ path: testInfo.outputPath(`billing-${plan.key}.png`), fullPage: true });
  });
}
