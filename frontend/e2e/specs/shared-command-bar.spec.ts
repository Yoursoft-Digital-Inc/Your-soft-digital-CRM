import { expect, test } from "@playwright/test";

const routes = [
  ["/demo", "Create Roofing Job"],
  ["/demo/calendar", "Add calendar item"],
  ["/demo/tasks", "Add Task"],
  ["/demo/leads", "Add Lead"],
  ["/demo/leads/pipeline", "Create Roofing Job"],
  ["/demo/client-list", "Add Client"],
  ["/demo/users", "Add User"],
  ["/demo/roles", "New Role"],
  ["/demo/reports", "Export CSV"],
  ["/demo/letterbox", "Compose"],
] as const;

test("workspace command controls stay aligned across modules", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  let baseline: number[] | null = null;

  for (const [route, action] of routes) {
    await page.goto(route, { waitUntil: "domcontentloaded" });
    if (route === "/demo") {
      const welcome = page.getByRole("dialog", { name: "Choose your demo experience" });
      await expect(welcome).toBeVisible();
      await welcome.getByRole("button", { name: "Close" }).click();
    }
    const bar = page.getByTestId("workspace-command-bar");
    await expect(bar).toBeVisible();
    await expect(bar.getByRole("button", { name: action, exact: true })).toHaveCount(1);

    const positions = await bar.evaluate((element) => [
      ".workspace-command-search",
      ".workspace-command-priority",
      ".workspace-command-actions",
      ".workspace-command-date",
      ".workspace-command-user",
    ].flatMap((selector) => {
      const rect = element.querySelector(selector)?.getBoundingClientRect();
      return [Math.round(rect?.x || 0), Math.round(rect?.width || 0)];
    }));

    if (!baseline) baseline = positions;
    expect(positions, `${route} should use the same command bar slots`).toEqual(baseline);
  }
});
