import { test, expect } from "../fixtures/auth";
import { mergeDiscoveredWithExpected } from "../utils/module-catalog";
import { runModuleVisit, type ModuleOutcome } from "../utils/module-runner";
import { attachJson } from "../utils/screenshot-reporter";

test.describe.configure({ mode: "serial" });

test.describe("authenticated CRM module sweep", () => {
  test("discovers sidebar modules, visits each accessible module sequentially, and records artifacts", async ({
    page,
    appShell,
    errorCollector,
  }, testInfo) => {
    test.setTimeout(10 * 60 * 1000);
    await page.goto("/dashboard", { waitUntil: "commit" });
    await appShell.waitForShell();
    await appShell.dismissUpgradeBanner();

    const discovered = await appShell.discoverModules();
    const modules = mergeDiscoveredWithExpected(discovered);
    const outcomes: ModuleOutcome[] = [];

    await attachJson(testInfo, "discovered-modules.json", discovered);
    await attachJson(testInfo, "planned-modules.json", modules);

    for (const module of modules) {
      errorCollector.setCurrentModule(module.label);
      const beforeCount = errorCollector.getIssues().length;
      const moduleIssues = () => errorCollector.getIssues().slice(beforeCount);
      const outcome = await runModuleVisit(page, testInfo, module, moduleIssues());
      outcomes.push({ ...outcome, issues: moduleIssues() });
    }

    const summary = {
      passed: outcomes.filter((outcome) => outcome.status === "passed").map((outcome) => outcome.module),
      failed: outcomes
        .filter((outcome) => outcome.status === "failed")
        .map((outcome) => ({ module: outcome.module, href: outcome.href, reason: outcome.reason })),
      skipped: outcomes
        .filter((outcome) => outcome.status === "skipped")
        .map((outcome) => ({ module: outcome.module, href: outcome.href, reason: outcome.reason })),
      outcomes,
      runtimeIssues: errorCollector.getIssues(),
    };

    await attachJson(testInfo, "module-results.json", summary);
    await errorCollector.attach(testInfo);

    expect.soft(summary.failed, "Failed CRM modules").toEqual([]);
  });
});
