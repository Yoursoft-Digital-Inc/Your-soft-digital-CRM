import { expect, type Page, type TestInfo } from "@playwright/test";

import type { ExpectedModule } from "./module-catalog";
import type { RuntimeIssue } from "./runtime-issues";
import { capturePageScreenshot } from "./screenshot-reporter";

export type ModuleStatus = "passed" | "failed" | "skipped";

export interface ModuleOutcome {
  module: string;
  group: string;
  href: string;
  status: ModuleStatus;
  reason?: string;
  screenshotPath?: string;
  issues: RuntimeIssue[];
}

const INACCESSIBLE_TEXT = /access denied|you (?:do not|don't) have permission|not authorized|unauthorized|forbidden|upgrade required|feature unavailable/i;
const COMING_SOON_TEXT = /coming soon|stay tuned|javascript:void\(0\)|pro feature/i;
const CRASH_TEXT = /something went wrong|runtime error|application error|not found/i;

export async function verifyModulePage(page: Page): Promise<void> {
  await expect(page.locator("body")).toBeVisible();
  await expect(page.getByText(CRASH_TEXT)).toHaveCount(0);

  const primaryContent = page.locator([
    "main",
    "h1",
    "h2",
    "[role='heading']",
    "table",
    "[role='table']",
    "form",
    "[role='form']",
    "[data-radix-tabs-content]",
    ".grid",
    ".card",
  ].join(", "));

  await expect(primaryContent.first()).toBeVisible();

  const visibleText = await page.locator("body").innerText();
  expect.soft(visibleText.trim().length, "Module rendered a blank body").toBeGreaterThan(20);
}

export async function runModuleVisit(
  page: Page,
  testInfo: TestInfo,
  module: ExpectedModule,
  issues: RuntimeIssue[],
): Promise<ModuleOutcome> {
  if (!module.href.startsWith("/") || module.href.startsWith("javascript:")) {
    return skipped(module, "Disabled, external, or javascript:void(0) link.", issues);
  }

  try {
    await page.goto(module.href, { waitUntil: "commit" });
    await page.waitForLoadState("domcontentloaded");

    const bodyText = await page.locator("body").innerText().catch(() => "");
    const urlPath = new URL(page.url()).pathname;

    if (/\/(login|signin)$/.test(urlPath)) {
      return skipped(module, "Redirected to login; authenticated state is missing or expired.", issues);
    }

    if (INACCESSIBLE_TEXT.test(bodyText)) {
      const screenshotPath = await capturePageScreenshot(page, testInfo, `skipped-${module.label}`);
      return skipped(module, "Current user cannot access this module.", issues, screenshotPath);
    }

    if (COMING_SOON_TEXT.test(bodyText)) {
      const screenshotPath = await capturePageScreenshot(page, testInfo, `skipped-${module.label}`);
      return skipped(module, "Module is disabled, coming soon, or gated as a pro feature.", issues, screenshotPath);
    }

    await verifyModulePage(page);
    const screenshotPath = await capturePageScreenshot(page, testInfo, `module-${module.group}-${module.label}`);

    return {
      module: module.label,
      group: module.group,
      href: module.href,
      status: "passed",
      screenshotPath,
      issues,
    };
  } catch (error) {
    const screenshotPath = await capturePageScreenshot(page, testInfo, `failed-${module.group}-${module.label}`).catch(
      () => undefined,
    );
    return {
      module: module.label,
      group: module.group,
      href: module.href,
      status: "failed",
      reason: error instanceof Error ? error.message : String(error),
      screenshotPath,
      issues,
    };
  }
}

function skipped(
  module: ExpectedModule,
  reason: string,
  issues: RuntimeIssue[],
  screenshotPath?: string,
): ModuleOutcome {
  return {
    module: module.label,
    group: module.group,
    href: module.href,
    status: "skipped",
    reason,
    screenshotPath,
    issues,
  };
}
