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

    // Planora top bar: the search sits after the module tabs and the action
    // cluster is pinned to the right edge, so on every route the search keeps
    // a usable width and the actions end at the same place.
    const slots = await bar.evaluate((element) => {
      const search = element.querySelector(".pl-searchbar")?.getBoundingClientRect();
      const actions = element.querySelector(".pl-top-actions")?.getBoundingClientRect();
      return { searchWidth: Math.round(search?.width || 0), actionsRight: Math.round(actions?.right || 0) };
    });
    expect(slots.searchWidth, `${route} should keep the search usable`).toBeGreaterThanOrEqual(200);
    if (!baseline) baseline = [slots.actionsRight];
    expect(Math.abs(slots.actionsRight - baseline[0]), `${route} should keep the action cluster pinned right`).toBeLessThanOrEqual(4);
  }
});
