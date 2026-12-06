import type { ConsoleMessage, Page, Response, TestInfo } from "@playwright/test";

export interface RuntimeIssue {
  type: "console" | "pageerror" | "requestfailed" | "response";
  message: string;
  url?: string;
  method?: string;
  status?: number;
  moduleLabel?: string;
  timestamp: string;
}

function shouldCaptureConsole(message: ConsoleMessage): boolean {
  return message.type() === "error" || message.type() === "warning";
}

export class ErrorCollector {
  private readonly issues: RuntimeIssue[] = [];
  private currentModuleLabel = "setup";
  private bound = false;

  constructor(private readonly page: Page) {}

  setCurrentModule(label: string): void {
    this.currentModuleLabel = label;
  }

  getIssues(moduleLabel?: string): RuntimeIssue[] {
    if (!moduleLabel) return [...this.issues];
    return this.issues.filter((issue) => issue.moduleLabel === moduleLabel);
  }

  bind(): void {
    if (this.bound) return;
    this.bound = true;

    this.page.on("console", (message) => {
      if (!shouldCaptureConsole(message)) return;
      this.issues.push({
        type: "console",
        message: message.text(),
        url: this.page.url(),
        moduleLabel: this.currentModuleLabel,
        timestamp: new Date().toISOString(),
      });
    });

    this.page.on("pageerror", (error) => {
      this.issues.push({
        type: "pageerror",
        message: error.message,
        url: this.page.url(),
        moduleLabel: this.currentModuleLabel,
        timestamp: new Date().toISOString(),
      });
    });

    this.page.on("requestfailed", (request) => {
      this.issues.push({
        type: "requestfailed",
        message: request.failure()?.errorText || "Request failed",
        url: request.url(),
        method: request.method(),
        moduleLabel: this.currentModuleLabel,
        timestamp: new Date().toISOString(),
      });
    });

    this.page.on("response", (response) => {
      if (!this.isServerError(response)) return;
      this.issues.push({
        type: "response",
        message: `HTTP ${response.status()}`,
        url: response.url(),
        method: response.request().method(),
        status: response.status(),
        moduleLabel: this.currentModuleLabel,
        timestamp: new Date().toISOString(),
      });
    });
  }

  async attach(testInfo: TestInfo, name = "runtime-issues.json"): Promise<void> {
    await testInfo.attach(name, {
      body: JSON.stringify(this.issues, null, 2),
      contentType: "application/json",
    });
  }

  private isServerError(response: Response): boolean {
    return response.status() >= 500;
  }
}
