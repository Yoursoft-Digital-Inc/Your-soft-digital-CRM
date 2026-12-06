import { expect, type Page } from "@playwright/test";

export class TasksPage {
  constructor(private readonly page: Page) {}

  async goto(): Promise<void> {
    await this.page.goto("/tasks", { waitUntil: "commit" });
    await expect(this.page.getByRole("heading", { name: "Tasks" })).toBeVisible();
  }

  async createTask(title: string): Promise<void> {
    await this.page.getByRole("button", { name: /add task/i }).click();
    await expect(this.page.getByRole("dialog")).toBeVisible();
    await this.page.getByPlaceholder("Enter task title").fill(title);
    await this.page.getByPlaceholder("Add task description...").fill(`Created by Playwright for ${title}`);
    await this.page.getByRole("button", { name: /create task/i }).click();
    await expect(this.page.getByRole("dialog")).toBeHidden();
  }

  async openTask(title: string): Promise<void> {
    await this.search(title);
    await this.page.getByText(title, { exact: true }).first().click();
    await expect(this.page.getByText(title, { exact: true }).first()).toBeVisible();
  }

  async editOpenTask(title: string, description: string): Promise<void> {
    await this.page.getByRole("button", { name: /edit task|edit/i }).last().click();
    await expect(this.page.getByRole("dialog")).toBeVisible();
    await this.page.getByPlaceholder("Enter task title").fill(title);
    await this.page.getByPlaceholder("Add task description...").fill(description);
    await this.page.getByRole("button", { name: /update task|save/i }).click();
    await expect(this.page.getByRole("dialog")).toBeHidden();
  }

  async deleteOpenTask(): Promise<void> {
    await this.page.getByRole("button", { name: /^delete$/i }).last().click();
    await expect(this.page.getByRole("alertdialog")).toBeVisible();
    await this.page.getByRole("button", { name: /^delete$/i }).last().click();
    await expect(this.page.getByRole("alertdialog")).toBeHidden();
  }

  async search(title: string): Promise<void> {
    await this.page.getByPlaceholder("Search tasks...").fill(title);
  }

  async expectTaskVisible(title: string): Promise<void> {
    await expect(this.page.getByText(title, { exact: true }).first()).toBeVisible();
  }

  async expectTaskMissing(title: string): Promise<void> {
    await expect(this.page.getByText(title, { exact: true })).toHaveCount(0);
  }
}
