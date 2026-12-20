import { expect, type Locator, type Page, type TestInfo } from "@playwright/test";

import type { ExpectedModule } from "../utils/module-catalog";
import { capturePageScreenshot } from "../utils/screenshot-reporter";

export class AppShellPage {
  readonly sidebarNav: Locator;

  constructor(private readonly page: Page) {
    // The workspace shell's left rail (components/shell/AppRail.tsx). The old
    // Sidebar.tsx nav is no longer rendered, so the previous selector never matched.
    this.sidebarNav = page.getByRole("navigation", { name: "Main" });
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
    // The rail shows every group as a link; there is nothing to expand.
    await this.waitForShell();
  }

  async discoverModules(): Promise<ExpectedModule[]> {
    await this.openAllSidebarGroups();

    const modules = await this.sidebarNav.locator("a[href]").evaluateAll((elements) =>
      elements
        .map((element) => {
          const href = element.getAttribute("href") || "";
          const label = (element.getAttribute("aria-label") || element.textContent || "").replace(/\s+/g, " ").trim();
          const group = element.getAttribute("data-group") || element.closest("[data-sidebar-section]")?.textContent?.trim() || "Discovered";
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
