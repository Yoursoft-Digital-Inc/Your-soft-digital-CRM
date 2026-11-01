import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { defineConfig, devices } from "@playwright/test";

function loadEnvFile(fileName: string): void {
  const filePath = path.resolve(process.cwd(), fileName);
  if (!existsSync(filePath)) return;

  const content = readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    const separatorIndex = line.indexOf("=");
    if (separatorIndex <= 0) continue;

    const key = line.slice(0, separatorIndex).trim();
    if (!key || process.env[key] !== undefined) continue;

    let value = line.slice(separatorIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    process.env[key] = value;
  }
}

loadEnvFile(".env.e2e.local");
loadEnvFile(".env.e2e");

const port = Number(process.env.PLAYWRIGHT_PORT || 4173);
const baseURL = process.env.E2E_BASE_URL || process.env.PLAYWRIGHT_BASE_URL || `http://127.0.0.1:${port}`;
const isExternalServer = Boolean(process.env.E2E_BASE_URL || process.env.PLAYWRIGHT_BASE_URL);
const apiBaseUrl = process.env.E2E_API_BASE_URL || process.env.VITE_API_URL || "https://api.zodo.ca/api/v1";
const apiOrigin = apiBaseUrl.replace(/\/api(?:\/v\d+)?\/?$/i, "").replace(/\/+$/, "");

export default defineConfig({
  testDir: "./e2e",
  testMatch: /specs\/.*\.spec\.ts/,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  timeout: 60 * 1000,
  expect: {
    timeout: 20 * 1000,
  },
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  outputDir: "test-results/artifacts",
  reporter: [
    ["list"],
    ["json", { outputFile: "test-results/results.json" }],
    ["html", { open: "never", outputFolder: "playwright-report" }],
  ],
  use: {
    baseURL,
    channel: process.env.PLAYWRIGHT_CHANNEL,
    navigationTimeout: 30 * 1000,
    actionTimeout: 15 * 1000,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    viewport: { width: 1920, height: 1080 },
  },
  projects: [
    {
      name: "setup",
      testMatch: /specs\/auth\.setup\.ts/,
    },
    {
      name: "chromium-public",
      testMatch: /specs\/(public-entry|demo-public|public-route-integrity|accessibility-public|responsive-route-sweep|shared-command-bar|client-directory-reference)\.spec\.ts/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "chromium-reference-ui",
      testMatch: /specs\/(crm-reference-ui|all-leads-reference|pipeline-reference)\.spec\.ts/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "chromium-authenticated",
      testIgnore: /specs\/(auth\.setup|public-entry\.spec|demo-public\.spec|public-route-integrity\.spec|accessibility-public\.spec|shared-command-bar\.spec|client-directory-reference\.spec|crm-reference-ui\.spec|all-leads-reference\.spec|pipeline-reference\.spec)\.ts/,
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: isExternalServer
    ? undefined
    : {
        command: `VITE_API_URL=${apiOrigin} npm run build && npm run preview -- --host 127.0.0.1 --port ${port}`,
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 180 * 1000,
      },
});
