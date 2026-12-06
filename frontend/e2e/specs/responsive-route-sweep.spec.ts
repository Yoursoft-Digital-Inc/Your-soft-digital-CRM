import { expect, test, type Page, type TestInfo } from "@playwright/test";

type RouteExpectation = {
  path: string;
  text: RegExp;
};

const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 1000 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "mobile", width: 390, height: 844 },
] as const;

const PUBLIC_ROUTES: RouteExpectation[] = [
  { path: "/", text: /Quote, Plan, and Track/i },
  { path: "/features", text: /Features/i },
  { path: "/resources", text: /Resources/i },
  { path: "/integrations", text: /Integrations/i },
  { path: "/product", text: /roofing/i },
  { path: "/product/ai-roof-estimator", text: /AI Roof Estimator/i },
  { path: "/product/job-management", text: /Job Management/i },
  { path: "/product/customer-crm", text: /Customer CRM/i },
  { path: "/product/proposals", text: /Proposals/i },
  { path: "/product/invoicing", text: /Invoicing/i },
  { path: "/product/mobile-app", text: /Mobile App/i },
  { path: "/product/reports", text: /Reports and analytics/i },
  { path: "/solutions", text: /Solutions/i },
  { path: "/solutions/residential-roofers", text: /Residential Roofers/i },
  { path: "/solutions/commercial-roofing", text: /Commercial Roofing/i },
  { path: "/solutions/storm-restoration", text: /Storm Restoration/i },
  { path: "/solutions/multi-location", text: /Multi-location/i },
  { path: "/ai-estimator", text: /AI Estimator/i },
  { path: "/pricing", text: /pricing/i },
  { path: "/contact", text: /Contact|Book your product demo/i },
  { path: "/about", text: /About/i },
  { path: "/whats-new", text: /What.?s New/i },
  { path: "/blog", text: /Blog|Insights/i },
  { path: "/blog/roofing-crm", text: /Roofing CRM/i },
  { path: "/privacy-policy", text: /Privacy Policy/i },
  { path: "/terms-of-service", text: /Terms of Service/i },
  { path: "/security", text: /Security/i },
  { path: "/compare/jobnimbus", text: /JobNimbus/i },
  { path: "/compare/acculynx", text: /AccuLynx/i },
  { path: "/compare/roofr", text: /Roofr/i },
  { path: "/compare/jobprogress", text: /JobProgress/i },
  { path: "/compare/leap", text: /Leap/i },
  { path: "/login", text: /Welcome back/i },
  { path: "/signup", text: /Create your account/i },
  { path: "/forgot-password", text: /Reset your password/i },
  { path: "/reset-password?token=responsive-audit", text: /Choose a new password/i },
];

// Template page headings join words with a non-breaking space, so match any whitespace.
const DEMO_ROUTES: RouteExpectation[] = [
  { path: "/demo", text: /Hi,\sDemo!/i },
  { path: "/demo/calendar", text: /Calendar/i },
  { path: "/demo/tasks", text: /Tasks/i },
  { path: "/demo/leads", text: /All\sLeads/i },
  { path: "/demo/leads/pipeline", text: /Sales\sPipeline/i },
  { path: "/demo/leads/sources", text: /Lead\sSources/i },
  { path: "/demo/client-list", text: /Clients/i },
  { path: "/demo/contacts", text: /Client\sContacts/i },
  { path: "/demo/clients/groups", text: /Client\sGroups/i },
  { path: "/demo/projects", text: /Jobs|Projects/i },
  { path: "/demo/projects/active", text: /Jobs|Projects/i },
  { path: "/demo/projects/archived", text: /Jobs|Projects/i },
  { path: "/demo/projects/templates", text: /Jobs|Projects/i },
  { path: "/demo/kanban", text: /Kanban/i },
  { path: "/demo/filemanager", text: /File\sManager/i },
  { path: "/demo/invoice", text: /Invoices/i },
  { path: "/demo/invoice/create", text: /Create\sInvoice/i },
  { path: "/demo/quotes", text: /Estimates/i },
  { path: "/demo/payments", text: /Payments/i },
  { path: "/demo/roof-estimator", text: /AI\sRoof\sEstimator/i },
  { path: "/demo/inspections", text: /Inspections/i },
  { path: "/demo/inspections/new", text: /Inspection/i },
  { path: "/demo/insurance-claims", text: /Insurance\sClaims/i },
  { path: "/demo/letterbox", text: /Zodo\sMail|Inbox/i },
  { path: "/demo/chats", text: /Chats|Messages/i },
  { path: "/demo/notifications", text: /Notifications/i },
  { path: "/demo/support/tickets", text: /Support|Tickets/i },
  { path: "/demo/support/knowledge-base", text: /Knowledge\sBase|Support/i },
  { path: "/demo/support/faq", text: /FAQ|Support/i },
  { path: "/demo/employees", text: /Employees/i },
  { path: "/demo/employees/departments", text: /Departments/i },
  { path: "/demo/employees/attendance", text: /Attendance/i },
  { path: "/demo/employees/leave-requests", text: /Leave\sRequests/i },
  { path: "/demo/users", text: /Users/i },
  { path: "/demo/roles", text: /Roles/i },
  { path: "/demo/reports", text: /Reports/i },
  { path: "/demo/reports/sales", text: /Reports/i },
  { path: "/demo/reports/revenue", text: /Reports/i },
  { path: "/demo/reports/expenses", text: /Reports/i },
  { path: "/demo/reports/custom", text: /Reports/i },
  { path: "/demo/analytics", text: /Analytics/i },
  { path: "/demo/settings/general", text: /Settings/i },
  { path: "/demo/settings/company", text: /Settings/i },
  { path: "/demo/settings/billing", text: /Settings/i },
  { path: "/demo/settings/email", text: /Settings/i },
  { path: "/demo/settings/security", text: /Settings/i },
  { path: "/demo/settings/notifications", text: /Settings/i },
  { path: "/demo/settings/team", text: /Settings/i },
  { path: "/demo/settings/integrations/whatsapp", text: /Settings|WhatsApp/i },
  { path: "/demo/workspace/integrations", text: /Integrations/i },
  { path: "/demo/help", text: /Help\sCenter/i },
  { path: "/demo/profile", text: /Profile/i },
  { path: "/demo/complete", text: /Ready\sto\srun\sthis\swith\syour\sown\scustomers/i },
];

async function preparePage(page: Page) {
  await page.addInitScript(() => {
    sessionStorage.setItem("zodo-demo-experience", "jobs");
    localStorage.setItem("zodo-workspace-theme", "light");
  });
  await page.route(/fonts\.googleapis\.com|fonts\.gstatic\.com|cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net/, (route) =>
    route.fulfill({ status: 200, contentType: "text/css", body: "" }),
  );
  await page.route("**/api/v1/auth/oauth/providers", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: { google: false, microsoft: false, apple: false } }),
    }),
  );
}

async function collectResponsiveIssues(page: Page, route: string, viewportName: string): Promise<string[]> {
  const metrics = await page.evaluate(() => {
    const isVisible = (element: Element) => {
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return style.display !== "none" && style.visibility !== "hidden" && Number(style.opacity) > 0 && rect.width > 1 && rect.height > 1;
    };

    const fixedOverflow = Array.from(document.querySelectorAll("a, button, input, select, textarea, [role='dialog'], [data-testid='demo-persistent-cta']"))
      .filter(isVisible)
      .filter((element) => {
        const position = getComputedStyle(element).position;
        if (position !== "fixed" && position !== "sticky" && element.getAttribute("role") !== "dialog") return false;
        const rect = element.getBoundingClientRect();
        if (rect.bottom <= 0 || rect.top >= window.innerHeight) return false;
        return rect.left < -2 || rect.right > window.innerWidth + 2;
      })
      .map((element) => {
        const rect = element.getBoundingClientRect();
        const name = element.getAttribute("aria-label") || element.getAttribute("data-testid") || element.textContent?.trim().slice(0, 40) || element.tagName;
        return `${name} (${Math.round(rect.left)}..${Math.round(rect.right)})`;
      });

    const brokenImages = Array.from(document.images)
      .filter(isVisible)
      .filter((image) => {
        const rect = image.getBoundingClientRect();
        const intersectsViewport = rect.right > 0 && rect.left < window.innerWidth && rect.bottom > 0 && rect.top < window.innerHeight;
        return intersectsViewport && image.complete && image.naturalWidth === 0 && Boolean(image.currentSrc || image.src);
      })
      .map((image) => image.alt || image.currentSrc || image.src);

    return {
      appState: document.documentElement.dataset.appState,
      bodyTextLength: document.body.innerText.trim().length,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      fixedOverflow,
      brokenImages,
    };
  });

  const issues: string[] = [];
  if (metrics.appState !== "ready") issues.push(`${route} (${viewportName}): application never became ready`);
  if (metrics.bodyTextLength < 20) issues.push(`${route} (${viewportName}): page is effectively blank`);
  if (metrics.overflow > 2) issues.push(`${route} (${viewportName}): page-level overflow ${metrics.overflow}px`);
  if (metrics.fixedOverflow.length) issues.push(`${route} (${viewportName}): viewport-clipped controls ${metrics.fixedOverflow.join(", ")}`);
  if (metrics.brokenImages.length) issues.push(`${route} (${viewportName}): visible broken images ${metrics.brokenImages.join(", ")}`);
  if (await page.getByTestId("not-found-page").count()) issues.push(`${route} (${viewportName}): rendered the app 404`);
  return issues;
}

async function visitAndAudit(
  page: Page,
  route: RouteExpectation,
  viewportName: string,
  issues: string[],
) {
  await page.goto(route.path, { waitUntil: "domcontentloaded" });
  await expect(page.locator("html"), `${route.path} should finish loading`).toHaveAttribute("data-app-state", "ready", { timeout: 25_000 });
  await expect(page.locator("body"), `${route.path} should render its expected module`).toContainText(route.text, { timeout: 20_000 });
  await page.waitForTimeout(120);
  issues.push(...await collectResponsiveIssues(page, route.path, viewportName));
}

async function attachRepresentativeScreenshot(page: Page, testInfo: TestInfo, family: string, viewportName: string) {
  await expect(page.getByTestId("route-loading-skeleton")).toHaveCount(0, { timeout: 10_000 });
  await expect(page.locator("#app-bootstrap-loader")).toHaveCount(0, { timeout: 10_000 });
  await expect(page.locator("#root")).toHaveCSS("opacity", "1", { timeout: 5_000 });
  await testInfo.attach(`${family}-${viewportName}.png`, {
    body: await page.screenshot({ fullPage: false }),
    contentType: "image/png",
  });
}

test.describe("responsive route sweep", () => {
  test.beforeEach(async ({ page }) => {
    await preparePage(page);
  });

  test("every public page fits desktop, tablet, and mobile", async ({ page }, testInfo) => {
    test.setTimeout(8 * 60 * 1000);
    const issues: string[] = [];
    let currentRoute = "startup";
    page.on("pageerror", (error) => issues.push(`${currentRoute}: uncaught error ${error.message}`));

    for (const viewport of VIEWPORTS) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      for (const route of PUBLIC_ROUTES) {
        currentRoute = `${route.path} (${viewport.name})`;
        await visitAndAudit(page, route, viewport.name, issues);
      }
      await page.goto("/", { waitUntil: "domcontentloaded" });
      await expect(page.locator("html")).toHaveAttribute("data-app-state", "ready");
      await attachRepresentativeScreenshot(page, testInfo, "public", viewport.name);
    }

    expect(issues, issues.join("\n")).toEqual([]);
  });

  test("every demo module fits desktop, tablet, and mobile without API access", async ({ page }, testInfo) => {
    test.setTimeout(10 * 60 * 1000);
    const issues: string[] = [];
    const apiRequests: string[] = [];
    let currentRoute = "startup";
    page.on("pageerror", (error) => issues.push(`${currentRoute}: uncaught error ${error.message}`));
    page.on("request", (request) => {
      if (new URL(request.url()).pathname.startsWith("/api/")) apiRequests.push(`${request.method()} ${request.url()}`);
    });

    for (const viewport of VIEWPORTS) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      for (const route of DEMO_ROUTES) {
        currentRoute = `${route.path} (${viewport.name})`;
        await visitAndAudit(page, route, viewport.name, issues);
        await expect(page.getByTestId("demo-mode-badge"), `${route.path} should keep the demo badge visible`).toBeVisible();
        if (viewport.name === "mobile") {
          // Mobile navigation is the shell's bottom dock.
          await expect(page.locator(".pl-rail").getByRole("navigation", { name: "Main" })).toBeVisible();
        }
      }
      await page.goto("/demo", { waitUntil: "domcontentloaded" });
      await expect(page.locator("html")).toHaveAttribute("data-app-state", "ready");
      await attachRepresentativeScreenshot(page, testInfo, "demo", viewport.name);
    }

    expect(apiRequests, "demo route sweep must not call production APIs").toEqual([]);
    expect(issues, issues.join("\n")).toEqual([]);
  });
});
