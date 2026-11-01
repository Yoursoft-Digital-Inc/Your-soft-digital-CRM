import { expect, test } from "@playwright/test";

test("client directory shows the reference sections with live demo records", async ({ page }) => {
  await page.setViewportSize({ width: 1470, height: 900 });
  await page.goto("/demo/client-list", { waitUntil: "domcontentloaded" });

  const welcome = page.getByRole("dialog", { name: "Choose your demo experience" });
  await expect(welcome).toBeVisible();
  await welcome.getByRole("button", { name: "Close" }).click();

  await expect(page.getByRole("heading", { name: "Client Directory" })).toBeVisible();
  await expect(page.locator(".client-directory-stat")).toHaveCount(6);
  await expect(page.locator(".cd-analytics-card")).toHaveCount(4);
  await expect(page.getByRole("heading", { name: "Clients by Status" })).toBeVisible();
  await expect(page.getByText("Prospect", { exact: true })).toBeVisible();
  await expect(page.getByText("Closed", { exact: true })).toBeVisible();
  await expect(page.getByText("Cold Call", { exact: true })).toBeVisible();
  await expect(page.getByText("Email Campaign", { exact: true })).toBeVisible();
  await expect(page.getByText("Google Ads", { exact: true })).toBeVisible();
  await expect(page.getByText("Referral", { exact: true })).toBeVisible();
  await expect(page.getByRole("img", { name: /Revenue by weekday/ })).toBeVisible();
  await expect(page.getByTitle("Reference sample trend")).toHaveCount(4);
  await expect(page.getByRole("row").filter({ hasText: "Sarah Johnson" })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Sarah Johnson" }).getByRole("button", { name: "Edit Sarah Johnson" })).toBeVisible();
  await expect(page.getByTestId("workspace-command-bar").getByRole("button", { name: "Add Client" })).toHaveCount(1);

  await expect.poll(async () => {
    const positions = await page.locator(".client-directory-stat, .cd-analytics-card").evaluateAll((elements) =>
      elements.map((element) => (element as HTMLElement).offsetTop),
    );
    return [new Set(positions.slice(0, 6)).size, new Set(positions.slice(6)).size];
  }).toEqual([1, 1]);

  await page.getByRole("row").filter({ hasText: "Sarah Johnson" }).getByRole("button", { name: "Edit Sarah Johnson" }).click();
  await expect(page.getByText("Sign in with client edit access to change this record.", { exact: true })).toBeVisible();

  await page.getByPlaceholder("Search clients...").fill("Sarah");
  await expect(page.getByRole("row").filter({ hasText: "Sarah Johnson" })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Northview Plaza" })).toHaveCount(0);
});

test("client directory scrolls its table without widening the page", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/demo/client-list", { waitUntil: "domcontentloaded" });
  await page.getByRole("dialog", { name: "Choose your demo experience" }).getByRole("button", { name: "Close" }).click();
  await page.locator(".client-directory-results .responsive-table").waitFor();
  await expect(page.getByRole("row").filter({ hasText: "Sarah Johnson" })).toBeVisible();

  for (const width of [1280, 1470]) {
    await page.setViewportSize({ width, height: 900 });
    const widths = await page.evaluate(() => {
      const tableScroller = document.querySelector<HTMLElement>(".client-directory-results .responsive-table")!;
      return {
        viewport: window.innerWidth,
        document: document.documentElement.scrollWidth,
        tableViewport: tableScroller.clientWidth,
        tableContent: tableScroller.scrollWidth,
      };
    });
    expect(widths.document).toBeLessThanOrEqual(widths.viewport);
    expect(widths.tableContent).toBeGreaterThan(widths.tableViewport);
  }
});
