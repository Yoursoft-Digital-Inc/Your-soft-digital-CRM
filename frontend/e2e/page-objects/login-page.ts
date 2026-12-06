import { expect, type Page } from "@playwright/test";

export class LoginPage {
  constructor(private readonly page: Page) {}

  async goto(): Promise<void> {
    await this.page.goto("/login", { waitUntil: "commit" });
    await expect(this.page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  }

  async login(email: string, password: string): Promise<void> {
    await this.goto();
    await this.page.getByPlaceholder("alex@company.com").or(this.page.locator("input[type='email']")).fill(email);
    await this.page.getByPlaceholder("Enter your password").or(this.page.locator("input[type='password']")).fill(password);
    await this.page.getByRole("button", { name: /^Sign in$/i }).click();
    await this.page.waitForURL((url) => !/\/(login|signin)$/.test(url.pathname), { timeout: 30_000 });
  }

  async expectLoggedIn(): Promise<void> {
    await expect(this.page).not.toHaveURL(/\/(login|signin)$/);
    await expect(this.page.locator("nav, aside, main").first()).toBeVisible();
    const hasToken = await this.page.evaluate(() =>
      Boolean(
        localStorage.getItem("accessToken")
          || localStorage.getItem("token")
          || localStorage.getItem("authToken"),
      ),
    );
    expect(hasToken).toBe(true);
  }
}
