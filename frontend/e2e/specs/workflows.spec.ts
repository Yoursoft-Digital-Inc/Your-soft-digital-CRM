import { test, expect } from "../fixtures/auth";
import { verifyModulePage } from "../utils/module-runner";
import { capturePageScreenshot, attachJson } from "../utils/screenshot-reporter";

test.describe.configure({ mode: "serial" });

const smokePages = [
  { label: "Leads list", href: "/leads", content: /leads|pipeline|source|no leads/i },
  { label: "Leads pipeline", href: "/leads/pipeline", content: /pipeline|leads|stage|no leads/i },
  { label: "Inspections list", href: "/inspections", content: /inspection|new inspection|no inspections/i },
  { label: "New inspection form", href: "/inspections/new", content: /inspection|client|property|save/i },
  { label: "AI roof estimator", href: "/roof-estimator", content: /roof|estimator|estimate|address/i },
  { label: "AI roof estimator form", href: "/roof-estimator/new", content: /address|roof|estimate|property/i },
  { label: "Invoice list", href: "/invoice", content: /invoice|draft|paid|total/i },
  { label: "Create invoice form", href: "/invoice/create", content: /create invoice|invoice details|save draft|billed/i },
  { label: "File manager", href: "/filemanager", content: /file|folder|upload|documents/i },
  { label: "Letterbox", href: "/letterbox", content: /mail|inbox|letterbox|empty/i },
  { label: "Chats", href: "/chats", content: /chat|message|conversation|empty/i },
  { label: "Notifications", href: "/notifications", content: /notification|empty|read/i },
  { label: "Settings general", href: "/settings/general", content: /settings|general|company|save/i },
  { label: "Settings company", href: "/settings/company", content: /settings|company|profile|save/i },
  { label: "Settings billing", href: "/settings/billing", content: /billing|invoice|subscription|payment/i },
  { label: "Settings email", href: "/settings/email", content: /email|smtp|mail|save/i },
  { label: "Settings security", href: "/settings/security", content: /security|password|session|authentication/i },
  { label: "Team employees", href: "/employees", content: /employee|team|department/i },
  { label: "Team departments", href: "/employees/departments", content: /department|team|employee/i },
  { label: "Team attendance", href: "/employees/attendance", content: /attendance|check|employee/i },
  { label: "Team leave requests", href: "/employees/leave-requests", content: /leave|request|employee/i },
] as const;

const ACCESS_DENIED_TEXT = /access denied|you (?:do not|don't) have permission|not authorized|unauthorized|forbidden/i;

test.describe("representative module workflows", () => {
  for (const pageSpec of smokePages) {
    test(`${pageSpec.label} loads primary UI`, async ({ page, errorCollector }, testInfo) => {
      errorCollector.setCurrentModule(pageSpec.label);

      await page.goto(pageSpec.href, { waitUntil: "commit" });
      await page.waitForLoadState("domcontentloaded");

      const bodyText = await page.locator("body").innerText();
      test.skip(ACCESS_DENIED_TEXT.test(bodyText), "Current user cannot access this module.");

      await verifyModulePage(page);
      await expect(page.locator("body")).toContainText(pageSpec.content);
      const screenshotPath = await capturePageScreenshot(page, testInfo, `workflow-${pageSpec.label}`);

      await attachJson(testInfo, `${pageSpec.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-workflow.json`, {
        href: pageSpec.href,
        screenshotPath,
        runtimeIssues: errorCollector.getIssues(),
      });
    });
  }

  test("AI roof estimator accepts a sample address when the address field is available", async ({ page }, testInfo) => {
    await page.goto("/roof-estimator/new", { waitUntil: "commit" });
    const bodyText = await page.locator("body").innerText();
    test.skip(ACCESS_DENIED_TEXT.test(bodyText), "Current user cannot access roof estimator creation.");

    const addressInput = page.getByPlaceholder(/address|property/i).or(page.getByLabel(/address|property/i)).first();
    if ((await addressInput.count()) === 0 || !(await addressInput.isVisible().catch(() => false))) {
      await capturePageScreenshot(page, testInfo, "ai-roof-estimator-address-unavailable");
      test.skip(true, "Estimator address field is not available until earlier wizard steps are completed.");
    }

    await addressInput.fill("123 Test St, Toronto, ON");
    await expect(addressInput).toHaveValue(/123 Test St/i);
    await capturePageScreenshot(page, testInfo, "ai-roof-estimator-sample-address");
  });

  test("invoice create form can be prepared without sending", async ({ page }, testInfo) => {
    await page.goto("/invoice/create", { waitUntil: "commit" });
    const bodyText = await page.locator("body").innerText();
    test.skip(ACCESS_DENIED_TEXT.test(bodyText), "Current user cannot create invoices.");

    await expect(page.getByText(/create invoice|invoice details/i).first()).toBeVisible();
    await expect(page.getByRole("button", { name: /save draft|save invoice/i }).first()).toBeVisible();
    await capturePageScreenshot(page, testInfo, "invoice-create-form-ready");
  });
});
