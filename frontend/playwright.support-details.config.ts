import { defineConfig, devices } from "@playwright/test";
const baseURL = "http://127.0.0.1:4297";
export default defineConfig({
  testDir: "./e2e", testMatch: /specs\/support-details\.spec\.ts/,
  workers: 1, retries: 0, timeout: 45_000, expect: { timeout: 12_000 },
  reporter: "list", outputDir: "test-results/support-details",
  use: { baseURL, channel: "chrome", launchOptions: { args: ["--disable-gpu"] }, serviceWorkers: "block", trace: "off", video: "off", screenshot: "only-on-failure" },
  projects: [{ name: "support-details", use: { ...devices["Desktop Chrome"] } }],
  webServer: { command: `VITE_API_URL=${baseURL} npm run dev -- --host 127.0.0.1 --port 4297 --strictPort`, url: baseURL, reuseExistingServer: false },
});
