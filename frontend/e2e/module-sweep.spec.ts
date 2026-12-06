import { expect, test, type Page, type TestInfo } from "@playwright/test";

import { AppShellPage, type DiscoveredModule } from "./page-objects/app-shell-page";
import { ClientsPage } from "./page-objects/clients-page";
import { LoginPage } from "./page-objects/login-page";
import { QuotesPage } from "./page-objects/quotes-page";
import { TasksPage } from "./page-objects/tasks-page";
import { ZodoApiClient } from "./support/api-client";
import { ErrorCollector } from "./support/error-collector";
import { getE2EEnv, hasE2ELoginEnv } from "./support/env";
import { createCrudSeed } from "./support/test-data";

interface ModuleOutcome {
  module: string;
  href: string;
  status: "passed" | "failed";
  notes: string[];
}

test.describe("authenticated module sweep", () => {
  test("logs in, discovers modules, visits them in sequence, and runs representative CRUD flows", async ({
    page,
  }, testInfo) => {
    test.skip(!hasE2ELoginEnv(), "Set E2E_LOGIN_EMAIL and E2E_LOGIN_PASSWORD to run authenticated module coverage.");

    const env = getE2EEnv();
    const seed = createCrudSeed();
    const loginPage = new LoginPage(page);
    const appShell = new AppShellPage(page);
    const tasksPage = new TasksPage(page);
    const clientsPage = new ClientsPage(page);
    const quotesPage = new QuotesPage(page);
    const errorCollector = new ErrorCollector(page);
    const outcomes: ModuleOutcome[] = [];
    const failures: string[] = [];

    errorCollector.bind();

    await loginPage.login(env.email, env.password);
    await appShell.waitForShell();
    await appShell.dismissUpgradeBanner();

    const token = await page.evaluate(() => localStorage.getItem("accessToken") || localStorage.getItem("token"));
    expect(token).toBeTruthy();

    const api = new ZodoApiClient(String(token), env.apiBaseUrl);
    const modules = await appShell.discoverModules();

    await testInfo.attach("discovered-modules.json", {
      body: JSON.stringify(modules, null, 2),
      contentType: "application/json",
    });

    for (const module of modules) {
      const notes: string[] = [];
      errorCollector.setCurrentModule(module.label);

      try {
        await appShell.goToModule(module);
        await appShell.assertModuleLoaded();
        await appShell.captureModuleScreenshot(module, testInfo);

        if (module.href === "/tasks") {
          await runTaskCrud(tasksPage, api, seed, notes);
        } else if (module.href === "/client-list") {
          await runClientCrud(clientsPage, api, seed, notes);
        } else if (module.href === "/quotes") {
          await runQuoteCrud(quotesPage, api, seed, notes);
        } else {
          notes.push("Loaded module successfully and captured a screenshot.");
        }

        outcomes.push({ module: module.label, href: module.href, status: "passed", notes });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        failures.push(`${module.label} (${module.href}): ${message}`);
        outcomes.push({ module: module.label, href: module.href, status: "failed", notes: [...notes, message] });
        await captureFailedModule(page, module, testInfo);
      }
    }

    await testInfo.attach("module-outcomes.json", {
      body: JSON.stringify(outcomes, null, 2),
      contentType: "application/json",
    });
    await errorCollector.attach(testInfo);

    expect.soft(failures, failures.join("\n")).toEqual([]);
  });
});

async function runTaskCrud(
  tasksPage: TasksPage,
  api: ZodoApiClient,
  seed: ReturnType<typeof createCrudSeed>,
  notes: string[],
): Promise<void> {
  await tasksPage.goto();
  await tasksPage.createTask(seed.taskTitle);
  await tasksPage.search(seed.taskTitle);
  await tasksPage.expectTaskVisible(seed.taskTitle);
  notes.push(`Created task ${seed.taskTitle} in the UI.`);

  const createdTask = await api.findTaskByTitle(seed.taskTitle);
  expect(createdTask?.id).toBeTruthy();

  await api.updateTask(createdTask!.id, { title: seed.taskUpdatedTitle });
  await tasksPage.search(seed.taskUpdatedTitle);
  await tasksPage.expectTaskVisible(seed.taskUpdatedTitle);
  notes.push(`Updated task to ${seed.taskUpdatedTitle} through the authenticated API.`);

  await api.deleteTask(createdTask!.id);
  await tasksPage.search(seed.taskUpdatedTitle);
  await tasksPage.expectTaskMissing(seed.taskUpdatedTitle);
  notes.push("Deleted task and confirmed it disappeared from the UI.");
}

async function runClientCrud(
  clientsPage: ClientsPage,
  api: ZodoApiClient,
  seed: ReturnType<typeof createCrudSeed>,
  notes: string[],
): Promise<void> {
  await clientsPage.createClient(seed.clientName, seed.email, seed.phone);
  await clientsPage.search(seed.clientName);
  await clientsPage.expectClientVisible(seed.clientName);
  notes.push(`Created client ${seed.clientName} in the UI.`);

  const createdClient = await api.findClientByName(seed.clientName);
  expect(createdClient?.id).toBeTruthy();

  await api.updateClient(createdClient!.id!, { clientName: seed.clientUpdatedName });
  await clientsPage.search(seed.clientUpdatedName);
  await clientsPage.expectClientVisible(seed.clientUpdatedName);
  notes.push(`Updated client to ${seed.clientUpdatedName} through the authenticated API.`);

  await api.deleteClient(createdClient!.id!);
  await clientsPage.search(seed.clientUpdatedName);
  await clientsPage.expectClientMissing(seed.clientUpdatedName);
  notes.push("Deleted client and confirmed it disappeared from the UI.");
}

async function runQuoteCrud(
  quotesPage: QuotesPage,
  api: ZodoApiClient,
  seed: ReturnType<typeof createCrudSeed>,
  notes: string[],
): Promise<void> {
  await quotesPage.createQuote(seed.quoteTitle);
  await quotesPage.search(seed.quoteTitle);
  await quotesPage.expectQuoteVisible(seed.quoteTitle);
  notes.push(`Created quote ${seed.quoteTitle} in the UI.`);

  const createdQuote = await api.findQuoteByTitle(seed.quoteTitle);
  expect(createdQuote?.id).toBeTruthy();

  await api.updateQuote(createdQuote!.id, { title: seed.quoteUpdatedTitle });
  await quotesPage.search(seed.quoteUpdatedTitle);
  await quotesPage.expectQuoteVisible(seed.quoteUpdatedTitle);
  notes.push(`Updated quote to ${seed.quoteUpdatedTitle} through the authenticated API.`);

  await api.deleteQuote(createdQuote!.id);
  await quotesPage.search(seed.quoteUpdatedTitle);
  await quotesPage.expectQuoteMissing(seed.quoteUpdatedTitle);
  notes.push("Deleted quote and confirmed it disappeared from the UI.");
}

async function captureFailedModule(
  page: Page,
  module: DiscoveredModule,
  testInfo: TestInfo,
): Promise<void> {
  const safeName = module.label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  const screenshotPath = testInfo.outputPath(`failed-${safeName || "module"}.png`);
  await page.screenshot({ path: screenshotPath, fullPage: true }).catch(() => {});
  await testInfo.attach(`failed-${safeName || "module"}`, {
    path: screenshotPath,
    contentType: "image/png",
  }).catch(() => {});
}
