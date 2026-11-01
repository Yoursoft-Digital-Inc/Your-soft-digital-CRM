import { expect, test } from "@playwright/test";

const sampleLeads = [
  {
    id: "pipeline-lead-1",
    firstName: "Sarah",
    lastName: "Johnson",
    email: "sarah.johnson@example.com",
    phone: "+1 416-555-0142",
    companyName: "Johnson Residence",
    status: "NEW",
    temperature: "HOT",
    potentialValue: 18750,
    score: 92,
    leadSource: { name: "Website" },
    assignedTo: { user: { firstName: "Demo", lastName: "Admin" } },
    createdAt: "2026-08-25T12:00:00.000Z",
  },
  {
    id: "pipeline-lead-2",
    firstName: "Michael",
    lastName: "Chen",
    email: "michael.chen@example.com",
    phone: "+1 905-555-0186",
    companyName: "Chen Properties Ltd.",
    status: "CONTACTED",
    temperature: "WARM",
    potentialValue: 32400,
    score: 78,
    leadSource: { name: "Referral" },
    assignedTo: { user: { firstName: "Demo", lastName: "Admin" } },
    createdAt: "2026-08-24T12:00:00.000Z",
  },
  {
    id: "pipeline-lead-3",
    firstName: "Priya",
    lastName: "Patel",
    email: "priya.patel@example.com",
    phone: "+1 647-555-0172",
    companyName: "Patel Family Homes",
    status: "WON",
    temperature: "HOT",
    potentialValue: 2850,
    score: 96,
    leadSource: { name: "Social Media" },
    assignedTo: { user: { firstName: "Demo", lastName: "Admin" } },
    createdAt: "2026-08-23T12:00:00.000Z",
  },
];

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const features = ["calendar", "tasks", "leads", "clients", "finance", "projects", "files", "team", "analytics", "reports"];
    localStorage.setItem("accessToken", "e2e-pipeline-token");
    localStorage.setItem("token", "e2e-pipeline-token");
    localStorage.setItem("user", JSON.stringify({ firstName: "Demo", lastName: "Admin", email: "demo@example.com" }));
    localStorage.setItem("employee", JSON.stringify({ id: "employee-1", roleName: "Admin" }));
    localStorage.setItem("tenant", JSON.stringify({ id: "tenant-1", onboardingCompleted: true, enabledFeatures: features }));
    localStorage.setItem("permissions", JSON.stringify(["leads.view", "leads.create", "leads.update", "leads.delete"]));
    localStorage.setItem("enabledFeatures", JSON.stringify(features));
    localStorage.setItem("availableFeatures", JSON.stringify(features));
    localStorage.setItem("onboardingCompleted", "true");
  });

  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.endsWith("/sessions/current-status")) {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true, data: { active: true, warning: false, logoutAt: null } }) });
      return;
    }
    if (url.pathname.endsWith("/permissions/current")) {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true, data: { employee: { id: "employee-1", roleName: "Admin" }, permissions: ["leads.view", "leads.create", "leads.update", "leads.delete"] } }) });
      return;
    }
    if (request.method() === "PATCH" && url.pathname.endsWith("/leads/pipeline-lead-1/status")) {
      const payload = request.postDataJSON() as { status: string };
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true, data: { ...sampleLeads[0], status: payload.status } }) });
      return;
    }
    if (request.method() === "GET" && url.pathname.endsWith("/leads")) {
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

test("matches the sales pipeline reference and preserves stage mutations", async ({ page }) => {
  await page.goto("/leads/pipeline");

  await expect(page.getByTestId("sales-pipeline-page")).toBeVisible();
  await expect(page.getByTestId("workspace-command-bar")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sales Pipeline", exact: true })).toBeVisible();
  await expect(page.getByTestId("pipeline-stage-flow")).toContainText("Proposal Sent");
  await expect(page.getByTestId("pipeline-board").locator("[data-stage-id]")).toHaveCount(7);
  await expect(page.locator('[data-stage-id="new"] [data-lead-id="pipeline-lead-1"]')).toBeVisible();

  const statusMutation = page.waitForRequest((request) =>
    request.method() === "PATCH" && request.url().includes("/leads/pipeline-lead-1/status")
  );
  await page.evaluate(() => {
    const source = document.querySelector<HTMLElement>('[data-lead-id="pipeline-lead-1"]');
    const target = document.querySelector<HTMLElement>('[data-stage-id="contacted"] .pipeline-reference-column-body');
    if (!source || !target) throw new Error("Pipeline drag elements were not rendered");
    const dataTransfer = new DataTransfer();
    source.dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer }));
    target.dispatchEvent(new DragEvent("dragover", { bubbles: true, dataTransfer }));
    target.dispatchEvent(new DragEvent("drop", { bubbles: true, dataTransfer }));
    source.dispatchEvent(new DragEvent("dragend", { bubbles: true, dataTransfer }));
  });
  const mutationRequest = await statusMutation;
  expect(mutationRequest.postDataJSON()).toMatchObject({ status: "CONTACTED" });
  await expect(page.locator('[data-stage-id="contacted"] [data-lead-id="pipeline-lead-1"]')).toBeVisible();

  await page.getByRole("button", { name: "Add Lead", exact: true }).first().click();
  await expect(page.getByRole("dialog", { name: "Add New Lead" })).toBeVisible();
});

test("keeps the mobile pipeline usable without page overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/leads/pipeline");

  await expect(page.getByTestId("sales-pipeline-page")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sales Pipeline", exact: true })).toBeVisible();
  await expect(page.getByTestId("pipeline-board")).toBeVisible();

  const bounds = await page.locator("body").evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
  expect(bounds.scrollWidth).toBeLessThanOrEqual(bounds.clientWidth);
});
