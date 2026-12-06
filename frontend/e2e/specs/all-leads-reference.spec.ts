import { expect, test } from "@playwright/test";

const sampleLeads = [
  {
    id: "lead-1",
    firstName: "Sarah",
    lastName: "Johnson",
    email: "sarah.johnson@example.com",
    phone: "+1 416-555-0142",
    companyName: "",
    status: "NEW",
    temperature: "HOT",
    potentialValue: 18750,
    leadScore: 9,
    leadSource: { name: "Website" },
    assignedTo: { user: { firstName: "Demo", lastName: "Admin" } },
    createdAt: "2026-08-25T12:00:00.000Z",
  },
  {
    id: "lead-2",
    firstName: "Michael",
    lastName: "Chen",
    email: "michael.chen@example.com",
    phone: "+1 905-555-0186",
    companyName: "Chen Properties Ltd.",
    status: "QUALIFIED",
    temperature: "WARM",
    potentialValue: 32400,
    leadScore: 8,
    leadSource: { name: "Referral" },
    assignedTo: { user: { firstName: "Demo", lastName: "Admin" } },
    createdAt: "2026-08-24T12:00:00.000Z",
  },
  {
    id: "lead-3",
    firstName: "Priya",
    lastName: "Patel",
    email: "priya.patel@example.com",
    phone: "+1 647-555-0172",
    companyName: "Patel Family Homes",
    status: "WON",
    temperature: "HOT",
    potentialValue: 2850,
    leadScore: 10,
    leadSource: { name: "Social Media" },
    assignedTo: { user: { firstName: "Demo", lastName: "Admin" } },
    createdAt: "2026-08-23T12:00:00.000Z",
  },
];

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const features = ["calendar", "tasks", "leads", "clients", "finance", "projects", "files", "team", "analytics", "reports"];
    localStorage.setItem("accessToken", "e2e-reference-token");
    localStorage.setItem("token", "e2e-reference-token");
    localStorage.setItem("user", JSON.stringify({ firstName: "Demo", lastName: "Admin", email: "demo@example.com" }));
    localStorage.setItem("employee", JSON.stringify({ id: "employee-1", roleName: "Admin" }));
    localStorage.setItem("tenant", JSON.stringify({ id: "tenant-1", onboardingCompleted: true, enabledFeatures: features }));
    localStorage.setItem("permissions", JSON.stringify(["leads.view", "leads.create", "leads.update", "leads.delete"]));
    localStorage.setItem("enabledFeatures", JSON.stringify(features));
    localStorage.setItem("availableFeatures", JSON.stringify(features));
    localStorage.setItem("onboardingCompleted", "true");
  });

  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/sessions/current-status")) {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true, data: { active: true, warning: false, logoutAt: null } }) });
      return;
    }
    if (url.pathname.endsWith("/permissions/current")) {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true, data: { employee: { id: "employee-1", roleName: "Admin" }, permissions: ["leads.view", "leads.create", "leads.update", "leads.delete"] } }) });
      return;
    }
    if (url.pathname.endsWith("/leads")) {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true, data: sampleLeads }) });
      return;
    }
    if (url.pathname.includes("/lead-sources")) {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true, data: [] }) });
      return;
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true, data: [] }) });
  });
});

test("matches the reference leads workspace and keeps lead controls functional", async ({ page }) => {
  await page.goto("/leads");

  await expect(page.getByTestId("all-leads-page")).toBeVisible();
  await expect(page.getByTestId("all-leads-command-bar")).toBeVisible();
  await expect(page.getByRole("heading", { name: "All Leads", exact: true })).toBeVisible();
  await expect(page.getByText("Total Leads", { exact: true })).toBeVisible();
  await expect(page.getByText("Hot Leads", { exact: true })).toBeVisible();
  await expect(page.getByText("Leads by Source", { exact: true })).toBeVisible();
  const leadsTable = page.getByTestId("demo-leads-table");
  await expect(leadsTable.getByText("Sarah Johnson", { exact: true })).toBeVisible();

  const filterRail = page.getByRole("complementary", { name: "Lead filters and source summary" });
  await filterRail.getByRole("button", { name: /^Hot 2$/ }).click();
  await expect(leadsTable.getByText("Michael Chen", { exact: true })).toHaveCount(0);
  await expect(leadsTable.getByText("Sarah Johnson", { exact: true })).toBeVisible();

  await expect(page.getByTestId("all-leads-command-bar").getByRole("button", { name: /Add Lead/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add Lead", exact: true })).toHaveCount(1);
  // On desktop the workspace header owns "Add Lead"; the page button is mobile-only.
  await expect(page.getByTestId("demo-create-lead-toolbar")).toBeHidden();
  await page.getByTestId("workspace-command-bar").getByRole("button", { name: "Add Lead", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Add New Lead" })).toBeVisible();
});

test("keeps the critical leads surface within a mobile viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/leads");

  await expect(page.getByTestId("all-leads-page")).toBeVisible();
  await expect(page.getByRole("heading", { name: "All Leads", exact: true })).toBeVisible();
  await expect(page.getByLabel("Search leads, clients, companies")).toBeVisible();
  await expect(page.getByTestId("demo-create-lead-toolbar")).toBeVisible();
  await expect(page.getByTestId("all-leads-page").getByRole("button", { name: "Add Lead", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add", exact: true })).toHaveCount(1);

  const bounds = await page.locator("body").evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
  expect(bounds.scrollWidth).toBeLessThanOrEqual(bounds.clientWidth);
});
