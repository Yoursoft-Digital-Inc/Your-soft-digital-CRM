import { defineConfig, devices } from "@playwright/test";

const port = 4298;
const baseURL = `http://127.0.0.1:${port}`;
export default defineConfig({
  testDir: "./e2e",
  testMatch: /specs\/(guidance|demo-public)\.spec\.ts/,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  outputDir: "test-results/guidance",
  use: { ...devices["Desktop Chrome"], baseURL, channel: "chrome", serviceWorkers: "block", trace: "off", video: "off", screenshot: "off" },
  webServer: { command: `VITE_API_URL=${baseURL} npm run dev -- --host 127.0.0.1 --port ${port} --strictPort`, url: baseURL, reuseExistingServer: true, timeout: 120_000 },
});
