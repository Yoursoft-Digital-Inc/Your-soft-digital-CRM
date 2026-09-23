import { defineConfig, devices } from "@playwright/test";
const baseURL = "http://127.0.0.1:4291";
export default defineConfig({
  testDir: "./e2e", testMatch: /specs\/crm-reference-ui\.spec\.ts/,
  grep: /TK-0100|TK-0107|support regression: chat/, workers: 1, retries: 0,
  timeout: 60_000, expect: { timeout: 15_000 }, reporter: "list", outputDir: "test-results/reopened",
  use: { baseURL, channel: "chrome", launchOptions: { args: ["--disable-gpu"] }, serviceWorkers: "block", trace: "off", video: "off", screenshot: "only-on-failure" },
  projects: [{ name: "reopened-local", use: { ...devices["Desktop Chrome"] } }],
  webServer: { command: `VITE_API_URL=${baseURL} npm run dev -- --host 127.0.0.1 --port 4291 --strictPort`, url: baseURL, reuseExistingServer: false },
});
