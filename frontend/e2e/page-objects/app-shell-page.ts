import { expect, type Locator, type Page, type TestInfo } from "@playwright/test";

import type { ExpectedModule } from "../utils/module-catalog";
import { capturePageScreenshot } from "../utils/screenshot-reporter";

export class AppShellPage {
  readonly sidebarNav: Locator;

  constructor(private readonly page: Page) {
    this.sidebarNav = page.locator("nav.relative.flex-1.overflow-y-auto");
  }

  async waitForShell(): Promise<void> {
    await expect(this.sidebarNav).toBeVisible();
    await expect(this.page).not.toHaveURL(/\/(login|signin)$/);
  }

  async dismissUpgradeBanner(): Promise<void> {
    const upgradeButton = this.page.getByRole("button", { name: /upgrade now/i });
    if (await upgradeButton.isVisible().catch(() => false)) {
      await this.page.keyboard.press("Escape").catch(() => {});
    }
  }

  async openAllSidebarGroups(): Promise<void> {
    await this.waitForShell();
    const buttons = this.sidebarNav.getByRole("button");
    const count = await buttons.count();

    for (let index = 0; index < count; index += 1) {
      const button = buttons.nth(index);
      const text = (await button.innerText().catch(() => "")).trim();
      if (!text) continue;
      await button.click().catch(() => {});
    }
  }

  async discoverModules(): Promise<ExpectedModule[]> {
    await this.openAllSidebarGroups();

    const modules = await this.sidebarNav.locator("a[href]").evaluateAll((elements) =>
      elements
        .map((element) => {
          const href = element.getAttribute("href") || "";
          const label = (element.textContent || "").replace(/\s+/g, " ").trim();
          const group = element.closest("[data-sidebar-section]")?.textContent?.trim() || "Discovered";
          return { href, label, group };
        })
        .filter((item) => item.href.startsWith("/") && item.href !== "/" && item.label && !item.href.startsWith("javascript:")),
    );

    const unique = new Map<string, ExpectedModule>();
    for (const module of modules) {
      if (!unique.has(module.href)) unique.set(module.href, { ...module, group: module.group || "Discovered" });
    }

    return [...unique.values()];
  }

  async goToModule(module: ExpectedModule): Promise<void> {
    await this.page.goto(module.href, { waitUntil: "commit" });
    await this.page.waitForLoadState("domcontentloaded");
    await expect(this.page).not.toHaveURL(/\/(login|signin)$/);
  }

  async assertModuleLoaded(): Promise<void> {
    await expect(this.page.locator("h1, h2, [role='heading']").first()).toBeVisible();
    await expect(this.page.getByText("Not Found")).toHaveCount(0);
  }

  async captureModuleScreenshot(module: ExpectedModule, testInfo: TestInfo): Promise<void> {
    await capturePageScreenshot(this.page, testInfo, `module-${module.group}-${module.label}`);
  }
}
