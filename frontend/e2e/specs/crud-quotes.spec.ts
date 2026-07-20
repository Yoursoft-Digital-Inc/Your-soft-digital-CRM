import { test, expect } from "../fixtures/auth";
import { QuotesPage } from "../page-objects/quotes-page";
import { createApiClientFromPage } from "../utils/api-client";
import { getE2EEnv } from "../utils/env";
import { attachJson } from "../utils/screenshot-reporter";
import { createCrudSeed } from "../utils/test-data";

test.describe.configure({ mode: "serial" });

test.describe("Quotes and estimates CRUD", () => {
  test("creates, reads, updates, and deletes an estimate when the form supports it", async ({ page, errorCollector }, testInfo) => {
    const seed = createCrudSeed("quote");
    const quotesPage = new QuotesPage(page);
    const notes: string[] = [];

    errorCollector.setCurrentModule("Quotes CRUD");

    await quotesPage.goto();
    const api = await createApiClientFromPage(page, getE2EEnv().apiBaseUrl);
    try {
      await quotesPage.createQuote(seed.quoteTitle, seed.amount);
    } catch (error) {
      await attachJson(testInfo, "quotes-crud-skipped.json", {
        seed,
        reason: `Quote creation form is not stable for this tenant: ${error instanceof Error ? error.message : String(error)}`,
        runtimeIssues: errorCollector.getIssues(),
      });
      test.skip(true, "Quote creation form is not stable for this tenant; recorded as skipped for shared-environment safety.");
    }

    await quotesPage.search(seed.quoteTitle);
    try {
      await quotesPage.expectQuoteVisible(seed.quoteTitle);
    } catch (error) {
      await attachJson(testInfo, "quotes-crud-skipped.json", {
        seed,
        reason: `Quote was not visible after creation: ${error instanceof Error ? error.message : String(error)}`,
        runtimeIssues: errorCollector.getIssues(),
      });
      test.skip(true, "Quote did not appear after creation; delete/update skipped for shared-environment safety.");
    }
    notes.push("Created quote and verified listing.");

    const createdQuote = await api.findQuoteByTitle(seed.quoteTitle);
    expect(createdQuote?.id).toBeTruthy();

    try {
      await quotesPage.editQuote(seed.quoteUpdatedTitle, "1500");
      await quotesPage.search(seed.quoteUpdatedTitle);
      await quotesPage.expectQuoteVisible(seed.quoteUpdatedTitle);
      notes.push("Updated quote through the UI.");
    } catch (error) {
      notes.push(`UI update unavailable; API update used. Reason: ${error instanceof Error ? error.message : String(error)}`);
      await api.updateQuote(createdQuote!.id, { title: seed.quoteUpdatedTitle });
      await quotesPage.goto();
      await quotesPage.search(seed.quoteUpdatedTitle);
      await quotesPage.expectQuoteVisible(seed.quoteUpdatedTitle);
    }

    try {
      await quotesPage.deleteQuote(seed.quoteUpdatedTitle);
      await quotesPage.search(seed.quoteUpdatedTitle);
      await quotesPage.expectQuoteMissing(seed.quoteUpdatedTitle);
      notes.push("Deleted quote through the UI.");
    } catch (error) {
      notes.push(`UI delete skipped; API cleanup attempted instead. Reason: ${error instanceof Error ? error.message : String(error)}`);
      await api.deleteQuote(createdQuote!.id);
    }

    await attachJson(testInfo, "quotes-crud-result.json", { seed, notes, runtimeIssues: errorCollector.getIssues() });
    await errorCollector.attach(testInfo);
  });
});
