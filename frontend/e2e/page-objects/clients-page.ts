import { expect, type Page } from "@playwright/test";

export class ClientsPage {
  constructor(private readonly page: Page) {}

  async createClient(name: string, email: string, phone: string): Promise<void> {
    await this.page.goto("/client-list/add", { waitUntil: "commit" });
    await expect(this.page.getByRole("heading", { name: /add new client|new client/i })).toBeVisible();
    await this.page.locator("#clientName").fill(name);
    await this.page.locator("#primaryEmail").fill(email);
    await this.page.locator("#phone").fill(phone);
    await this.page.getByRole("button", { name: /save client/i }).click();
    await this.page.waitForURL(/\/client-list$/);
  }

  async openDetail(name: string): Promise<void> {
    await this.search(name);
    await this.page.getByText(name, { exact: true }).first().click();
    await expect(this.page.getByRole("heading", { name })).toBeVisible();
  }

  async editClient(id: string | number, name: string, email: string, phone: string): Promise<void> {
    await this.page.goto(`/client-list/${id}/edit`, { waitUntil: "commit" });
    await expect(this.page.getByText(/edit client/i)).toBeVisible();
    await this.page.locator("#clientName").fill(name);
    await this.page.locator("#primaryEmail").fill(email);
    await this.page.locator("#phone").fill(phone);
    await this.page.getByRole("button", { name: /update client|save client/i }).click();
    await this.page.waitForURL(/\/client-list$/);
  }

  async deleteClientFromList(name: string): Promise<void> {
    await this.search(name);
    const row = this.page.locator("tr, [role='row'], article, .group").filter({ hasText: name }).first();
    await row.getByRole("button").last().click();
    await this.page.getByRole("menuitem", { name: /delete/i }).click();
    await expect(this.page.getByRole("alertdialog")).toBeVisible();
    await this.page.getByRole("button", { name: /delete client/i }).click();
    await expect(this.page.getByRole("alertdialog")).toBeHidden();
  }

  async search(name: string): Promise<void> {
    await this.page.goto("/client-list", { waitUntil: "commit" });
    await this.page.getByPlaceholder(/search/i).first().fill(name);
  }

  async expectClientVisible(name: string): Promise<void> {
    await expect(this.page.getByText(name, { exact: true }).first()).toBeVisible();
  }

  async expectClientMissing(name: string): Promise<void> {
    await expect(this.page.getByText(name, { exact: true })).toHaveCount(0);
  }
}
