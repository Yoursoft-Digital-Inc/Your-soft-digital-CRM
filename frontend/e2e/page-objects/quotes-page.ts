import { expect, type Page } from "@playwright/test";

export class QuotesPage {
  constructor(private readonly page: Page) {}

  async goto(): Promise<void> {
    await this.page.goto("/quotes", { waitUntil: "commit" });
    await expect(this.page.getByRole("heading", { name: "Quotes" })).toBeVisible();
  }

  async createQuote(title: string, amount = "1250"): Promise<void> {
    await this.goto();
    await this.page.getByRole("button", { name: /new quote|create quote/i }).first().click();
    await expect(this.page.getByRole("dialog")).toBeVisible();
    await this.page.getByPlaceholder("e.g. Asphalt Shingle Roof Replacement").fill(title);
    await this.page.getByPlaceholder("Search clients...").fill("Test");
    await this.page.getByPlaceholder("Tear-off, underlayment, shingles, flashing, cleanup").first().fill("Playwright validation line item");
    await this.page.locator("input[type='number']").nth(1).fill(amount);
    await this.page.getByRole("button", { name: /create quote/i }).click();
    await expect(this.page.getByRole("dialog")).toBeHidden();
  }

  async editQuote(title: string, amount = "1500"): Promise<void> {
    await this.search(title);
    const cardOrRow = this.page.locator("tr, [role='row'], article, .group").filter({ hasText: title }).first();
    await cardOrRow.getByRole("button", { name: /edit/i }).first().click();
    await expect(this.page.getByRole("dialog")).toBeVisible();
    await this.page.getByPlaceholder("e.g. Asphalt Shingle Roof Replacement").fill(title);
    await this.page.locator("input[type='number']").nth(1).fill(amount);
    await this.page.getByRole("button", { name: /update quote/i }).click();
    await expect(this.page.getByRole("dialog")).toBeHidden();
  }

  async deleteQuote(title: string): Promise<void> {
    await this.search(title);
    const cardOrRow = this.page.locator("tr, [role='row'], article, .group").filter({ hasText: title }).first();
    await cardOrRow.getByRole("button", { name: /delete/i }).first().click();
    await expect(this.page.getByRole("alertdialog")).toBeVisible();
    await this.page.getByRole("button", { name: /^delete$/i }).click();
    await expect(this.page.getByRole("alertdialog")).toBeHidden();
  }

  async search(title: string): Promise<void> {
    await this.page.getByPlaceholder("Search quotes...").fill(title);
  }

  async expectQuoteVisible(title: string): Promise<void> {
    await expect(this.page.getByText(title, { exact: true }).first()).toBeVisible();
  }

  async expectQuoteMissing(title: string): Promise<void> {
    await expect(this.page.getByText(title, { exact: true })).toHaveCount(0);
  }
}
