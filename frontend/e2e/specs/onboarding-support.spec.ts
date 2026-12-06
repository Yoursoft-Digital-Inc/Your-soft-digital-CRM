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

async function mockNetwork(page: Page, baseURL: string, options: {
  signedIn?: boolean; failInvites?: boolean; otpGate?: Promise<void>; completed?: boolean; storedCompleted?: boolean;
  billingMismatch?: boolean; companyGate?: Promise<void>; recordedTaxRate?: number | null;
} = {}) {
  expect(new URL(baseURL).hostname).toBe("127.0.0.1");
  const requests: ApiRequest[] = [];
  const forbiddenRequests: string[] = [];
  const pageErrors: string[] = [];
  let savedOnboarding = structuredClone(onboarding);
  let selectedPlan = options.billingMismatch ? "premium" : tenant.plan;
  let completed = options.completed === true;
  let invitationResults: Array<{ email: string; role: string; sent: boolean; message?: string }> = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  if (options.signedIn) await page.addInitScript(({ tenant, storedCompleted }) => {
    if (localStorage.getItem("accessToken")) return;
    localStorage.setItem("accessToken", "mock-local-token");
    localStorage.setItem("tenant", JSON.stringify({ ...tenant, onboardingCompleted: storedCompleted }));
    localStorage.setItem("user", JSON.stringify({ id: "owner-test", firstName: "Test", lastName: "Owner" }));
    localStorage.setItem("employee", JSON.stringify({ id: "employee-test", role: { name: "Admin" } }));
    localStorage.setItem("permissions", JSON.stringify(["*"]));
    localStorage.setItem("onboardingCompleted", String(storedCompleted));
  }, { tenant: { ...tenant, plan: selectedPlan }, storedCompleted: options.storedCompleted === true });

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
        await options.otpGate;
        data = { destination: "+1555***0100", expiresIn: 600 };
      } else if (url.pathname.endsWith("/sessions/current-status")) {
        data = { active: true, warning: false, logoutAt: null, expiresAt: new Date(Date.now() + 3_600_000).toISOString() };
      } else if (url.pathname.endsWith("/sessions/activity")) {
        data = { expiresAt: new Date(Date.now() + 3_600_000).toISOString() };
      } else if (url.pathname.endsWith("/settings/billing")) {
        const plan = BILLING_PLANS[normalizePlanKey(options.billingMismatch ? "basic" : selectedPlan)];
        data = {
          ...plan, billingCycle: "MONTHLY", status: "TRIAL", monthlyRate: plan.monthlyPrice,
          yearlyRate: plan.yearlyPrice, currentRate: plan.monthlyPrice, totalPaid: 0,
          nextBillingDate: null, subscribedSince: null, cancelledAt: null,
          availablePlans: Object.values(BILLING_PLANS).map((item) => ({ ...item, monthlyRate: item.monthlyPrice, yearlyRate: item.yearlyPrice })),
          usage: { users: { used: 1, limit: 10, percent: 10 }, contacts: { used: 0, limit: 1000, percent: 0 },
            storage: { usedBytes: 0, limitBytes: 1024, percent: 0 }, apiCalls: { used: 0, limit: 10000, percent: 0 } },
          ...(options.billingMismatch ? {
            status: "ACTIVE", hasSubscription: true, hasPlanMismatch: true, rateSource: "catalog",
            onboardingPlan: { ...BILLING_PLANS.ENTERPRISE, monthlyRate: 399, yearlyRate: BILLING_PLANS.ENTERPRISE.yearlyPrice },
            recordedMonthlyRate: 149, subscribedSince: "2026-03-24T00:00:00Z",
            recordedNextBillingDate: "2026-05-18T00:00:00Z", renewalScheduleStatus: "stale",
          } : {}),
        };
      } else if (url.pathname.endsWith("/settings/invoices")) {
        // Matches the backend regression fixture: stale renewals produce no UPCOMING record.
        data = [];
      } else if (url.pathname.endsWith("/settings/general")) {
        data = { organizationName: tenant.name, language: "en", timezone: "America/Toronto", currency: "CAD", dateFormat: "YYYY-MM-DD", theme: "light" };
      } else if (url.pathname.endsWith("/settings/email")) {
        data = { smtp: {}, imap: {}, templates: [] };
      } else if (url.pathname.endsWith("/settings/company") || url.pathname.endsWith("/settings/company/branding")) {
        await options.companyGate;
        data = { ...savedOnboarding.companyProfile, invoiceSettings: savedOnboarding.invoiceSettings };
      } else if (url.pathname.endsWith("/clients")) {
        data = [{ id: "client-bc", clientName: "BC Client", primaryEmail: "bc@example.test", province: "BC" }];
      } else if (url.pathname.endsWith("/invoices/history-test") || url.pathname.endsWith("/projects/project-test")) {
        const client = { id: "client-ns", clientName: "Historical Client", primaryEmail: "history@example.test", province: "NS" };
        const invoice = {
          id: "history-test", invoiceNumber: "HISTORY-1", issueDate: "2026-01-01", dueDate: "2026-01-31",
          status: "DRAFT", currency: "CAD", client, taxRate: options.recordedTaxRate,
          taxAmount: options.recordedTaxRate ?? 7.25, discountAmount: 0,
          items: [{ id: "item-test", description: "Recorded roof work", quantity: 1, unitPrice: 100 }],
        };
        data = url.pathname.includes("/projects/") ? { id: "project-test", name: "Recorded Project", client, invoices: [invoice] } : invoice;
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
const screenshot = (page: Page, path: string) => process.env.ONBOARDING_SCREENSHOTS === "1" ? page.screenshot({ path, fullPage: true }) : Promise.resolve();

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

test("Signup waits for OTP delivery before accepting digits", async ({ page, baseURL }) => {
  let releaseOtp!: () => void;
  const otpGate = new Promise<void>((resolve) => { releaseOtp = resolve; });
  const network = await mockNetwork(page, baseURL!, { otpGate });
  await page.goto("/signup");
  await reachPlan(page);
  await page.getByRole("checkbox", { name: /14-day free trial/ }).check();
  await next(page);
  await expect(page.getByRole("textbox", { name: "Digit 1", exact: true })).toBeDisabled();
  releaseOtp();
  await expect(page.getByText("SMS OTP sent", { exact: true })).toBeVisible();
  for (let digit = 1; digit <= 6; digit++) await page.getByRole("textbox", { name: `Digit ${digit}`, exact: true }).fill(String(digit));
  await expect(page.getByRole("button", { name: "Verify & Create" })).toBeEnabled();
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
      await screenshot(page, testInfo.outputPath(`signup-${viewport.width}-step-${step}.png`));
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
  await expect(page.getByLabel("Company Email", { exact: true })).toHaveValue("owner@example.test");
  await expect(page.getByLabel("Company Email", { exact: true })).toHaveAttribute("placeholder", "Your business email address");
  await expect(page.getByLabel("Company Phone", { exact: true })).toHaveValue("");
  await expect(page.getByLabel("GST/HST Number", { exact: true })).toHaveValue("");
  await expect(page.getByPlaceholder(/office@company|000.*000|123456789/)).toHaveCount(0);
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
  await screenshot(page, testInfo.outputPath("task-editing.png"));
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
  await screenshot(page, testInfo.outputPath("completion-invitation-failure.png"));
  expect(network.pageErrors).toEqual([]);
  expect(network.forbiddenRequests).toEqual([]);
  await page.getByRole("button", { name: "Go to Dashboard" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

for (const storedCompleted of [false, true]) {
  test(`TK-0098 read-only completed tenant exits welcome on mobile, initial stored completion ${storedCompleted}`, async ({ page, baseURL }) => {
    const network = await mockNetwork(page, baseURL!, { signedIn: true, completed: true, storedCompleted });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/onboarding");
    await ready(page);
    await expect(page.getByRole("heading", { name: "Welcome to Mock Roofing" })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("onboardingCompleted"))).toBe("true");
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("tenant") || "{}").onboardingCompleted)).toBe(true);
    await page.getByRole("button", { name: "Go to Dashboard", exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole("button", { name: "Go to Dashboard", exact: true })).toHaveCount(0);
    await page.reload();
    await ready(page);
    await expect(page).toHaveURL(/\/dashboard$/);
    expect(network.requests.filter((request) => request.path.endsWith("/tenants/onboarding") && request.method !== "GET")).toEqual([]);
    expect(network.pageErrors).toEqual([]);
    expect(network.forbiddenRequests).toEqual([]);
  });
}

test("TK-0094 country/province tax components persist into new invoice defaults", async ({ page, baseURL }, testInfo) => {
  const network = await mockNetwork(page, baseURL!, { signedIn: true });
  await page.goto("/onboarding");
  await ready(page);
  await page.getByRole("textbox", { name: "Business Address" }).fill("123 Test Street");
  for (let step = 0; step < 3; step++) await next(page);
  await page.getByRole("combobox", { name: "Tax Country", exact: true }).selectOption("CA");
  const province = page.getByRole("combobox", { name: "Province / Territory" });
  for (const [region, components] of [
    ["BC", "GST + PST"], ["QC", "GST + QST"], ["MB", "GST + RST"], ["ON", "HST"], ["AB", "GST"], ["NS", "HST"],
  ]) {
    await province.selectOption(region);
    await expect(page.getByText(`Tax components: ${components}`, { exact: true })).toBeVisible();
    await expect(page.getByRole("spinbutton", { name: "GST %", exact: true })).toHaveValue("5");
    await expect(page.getByRole("spinbutton", { name: region === "QC" ? "QST %" : region === "MB" ? "RST %" : "PST %", exact: true })).toHaveValue("7");
    await expect(page.getByRole("spinbutton", { name: "HST %", exact: true })).toHaveValue("0");
  }
  await province.selectOption("QC");
  await page.getByRole("spinbutton", { name: "QST %", exact: true }).fill("9.975");
  await page.getByRole("spinbutton", { name: "GST %", exact: true }).click();
  await expect(page.getByRole("spinbutton", { name: "QST %", exact: true })).toHaveValue("9.975");
  await page.getByRole("combobox", { name: "Tax Country", exact: true }).selectOption("US");
  await page.getByRole("textbox", { name: "State / Region" }).fill("Oregon");
  await expect(page.getByRole("button", { name: "Apply provincial rates" })).toHaveCount(0);
  await expect(page.getByRole("spinbutton", { name: "HST %", exact: true })).toHaveCount(0);
  await expect(page.getByRole("spinbutton", { name: "Primary tax %", exact: true })).toHaveValue("5");
  await expect(page.getByRole("spinbutton", { name: "Regional tax %", exact: true })).toHaveValue("9.975");
  await page.getByRole("combobox", { name: "Tax Country", exact: true }).selectOption("CA");
  await expect(province).toHaveValue("");
  await province.selectOption("NS");
  await page.getByRole("spinbutton", { name: "HST %", exact: true }).fill("14");
  await page.getByRole("spinbutton", { name: "Default Deposit %" }).fill("0");
  await screenshot(page, testInfo.outputPath("tax-components.png"));
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  await expect(page.getByRole("spinbutton", { name: "HST %", exact: true })).toHaveValue("14");
  await screenshot(page, testInfo.outputPath("tax-components-mobile.png"));
  await page.setViewportSize({ width: 1280, height: 720 });
  await next(page);
  await next(page);
  await page.getByRole("button", { name: "Finish Setup" }).click();
  await expect(page.getByRole("heading", { name: "Welcome to Mock Roofing" })).toBeVisible();
  const saved = network.requests.find((request) => request.path.endsWith("/tenants/onboarding") && request.method === "PUT")!.body!;
  expect(saved.invoiceSettings).toMatchObject({ taxCountry: "CA", taxRegion: "NS", hstRate: 14, gstRate: 0, pstRate: 0, enablePst: false, defaultDepositPercent: 0 });
  await page.reload();
  await expect(page.getByRole("heading", { name: "Welcome to Mock Roofing" })).toBeVisible();
  await page.goto("/invoice/create");
  await ready(page);
  await expect(page.locator('input[name="hstRate"]')).toHaveValue("14");
  await expect(page.locator('input[name="hstRate"]')).toBeEnabled();
  await expect(page.locator('input[name="gstRate"]')).toHaveValue("0");
  await expect(page.locator('input[name="gstRate"]')).toBeDisabled();
  await expect(page.locator('input[name="pstRate"]')).toHaveValue("0");
  await expect(page.locator('input[name="pstRate"]')).toBeDisabled();
  await expect(page.getByRole("combobox", { name: "Tax Province", exact: true })).toContainText("Ontario");
  await page.getByRole("button", { name: "Select Client", exact: true }).click();
  await page.getByRole("menuitem", { name: /BC Client/ }).click();
  await expect(page.getByRole("combobox", { name: "Tax Province", exact: true })).toContainText("British Columbia");
  await expect(page.locator('input[name="hstRate"]')).toHaveValue("14");
  await page.locator('input[name="hstRate"]').fill("6.25");
  await page.getByRole("combobox", { name: "Tax Province", exact: true }).click();
  await page.getByRole("option", { name: /Nova Scotia/ }).click();
  await expect(page.locator('input[name="hstRate"]')).toHaveValue("6.25");
  expect(network.requests.filter((request) => request.path.includes("/invoices") && request.method !== "GET")).toEqual([]);
  expect(network.pageErrors).toEqual([]);
  expect(network.forbiddenRequests).toEqual([]);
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
    await expect(page.getByText("SMS OTP sent", { exact: true })).toBeVisible();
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
    await screenshot(page, testInfo.outputPath(`billing-${plan.key}.png`));
  });
}

test("TK-0099 active Starter and premium onboarding mismatch with stale renewal at desktop/mobile widths", async ({ page, baseURL }) => {
  const network = await mockNetwork(page, baseURL!, { signedIn: true, completed: true, storedCompleted: true, billingMismatch: true });
  await page.goto("/settings/billing");
  await ready(page);
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.getByRole("heading", { name: "Starter Plan", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: /Starter.*Current/ })).toContainText("$149");
    await expect(page.getByText("Onboarding selection differs from your subscription", { exact: true })).toBeVisible();
    await expect(page.getByText("Current subscription: Starter. Onboarding selection: Enterprise ($399/month catalog price).", { exact: true })).toBeVisible();
    await expect(page.getByText(/The recorded renewal date is in the past/)).toBeVisible();
    await expect(page.getByText("Catalog rate", { exact: true })).toBeVisible();
    await expect(page.getByText("Not scheduled", { exact: true })).toBeVisible();
    await expect(page.getByText("No billing invoices are available yet for this workspace.", { exact: true })).toBeVisible();
    await expect(page.getByText("UPCOMING", { exact: true })).toHaveCount(0);
    await expect(page.getByText(/Next renewal scheduled for/)).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  }
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("tenant") || "{}").plan)).toBe("premium");
  expect(network.requests.filter((request) => request.method === "PUT")).toEqual([]);
  expect(network.requests.filter((request) => request.path.includes("/settings/billing") && request.method !== "GET")).toEqual([]);
  expect(network.pageErrors).toEqual([]);
  expect(network.forbiddenRequests).toEqual([]);
});

test("TK-0094 slow company defaults do not overwrite explicit invoice tax edits", async ({ page, baseURL }) => {
  let releaseCompany!: () => void;
  const companyGate = new Promise<void>((resolve) => { releaseCompany = resolve; });
  const network = await mockNetwork(page, baseURL!, { signedIn: true, completed: true, storedCompleted: true, companyGate });
  await page.goto("/invoice/create");
  await ready(page);
  await page.getByRole("checkbox", { name: "Enable GST", exact: true }).check();
  await page.locator('input[name="gstRate"]').fill("7.25");
  const companyResponse = page.waitForResponse((response) => new URL(response.url()).pathname.endsWith("/settings/company/branding"));
  releaseCompany();
  await companyResponse;
  await expect(page.locator('input[name="billedBy.businessName"]')).toHaveValue("Mock Roofing");
  await expect(page.locator('input[name="gstRate"]')).toHaveValue("7.25");
  await expect(page.locator('input[name="pstRate"]')).toHaveValue("0");
  await expect(page.getByRole("checkbox", { name: "Enable GST", exact: true })).toBeChecked();
  expect(network.requests.filter((request) => request.path.includes("/invoices") && request.method !== "GET")).toEqual([]);
  expect(network.pageErrors).toEqual([]);
  expect(network.forbiddenRequests).toEqual([]);
});

for (const mode of ["invoice", "project"] as const) {
  for (const rate of [7.25, 0, null]) {
    test(`TK-0094 ${mode} review preserves recorded tax ${rate ?? "missing"} without province inference`, async ({ page, baseURL }) => {
      const network = await mockNetwork(page, baseURL!, { signedIn: true, completed: true, storedCompleted: true, recordedTaxRate: rate });
      await page.goto(mode === "invoice" ? "/invoice/history-test/edit" : "/invoice/create?projectId=project-test&invoiceId=history-test");
      await ready(page);
      await expect(page.locator('input[name="invoiceNumber"]')).toHaveValue("HISTORY-1");
      await expect(page.getByRole("combobox", { name: "Tax Province", exact: true })).toContainText("Nova Scotia");
      await expect(page.getByText("Recorded Tax", { exact: true })).toBeVisible();
      await expect(page.locator('input[name="gstRate"]')).toHaveValue(String(rate ?? 0));
      await expect(page.locator('input[name="hstRate"]')).toHaveValue("0");
      await expect(page.locator('input[name="pstRate"]')).toHaveValue("0");
      await page.getByRole("combobox", { name: "Tax Province", exact: true }).click();
      await page.getByRole("option", { name: /British Columbia/ }).click();
      await expect(page.locator('input[name="gstRate"]')).toHaveValue(String(rate ?? 0));
      await expect(page.locator('input[name="pstRate"]')).toHaveValue("0");
      if (rate === null) {
        await expect(page.getByRole("alert").filter({ hasText: "Saving is blocked" })).toBeVisible();
        await page.getByRole("button", { name: mode === "project" ? "Save Draft" : "Save Changes", exact: true }).click();
        await expect(page.getByText("Invoice tax needs review", { exact: true })).toBeVisible();
      } else {
        await expect(page.getByRole("checkbox", { name: "Enable recorded tax", exact: true })).toBeChecked({ checked: rate > 0 });
      }
      expect(network.requests.filter((request) => /\/(invoices|projects|clients)(\/|$)/.test(request.path) && request.method !== "GET")).toEqual([]);
      expect(network.pageErrors).toEqual([]);
      expect(network.forbiddenRequests).toEqual([]);
    });
  }
}
