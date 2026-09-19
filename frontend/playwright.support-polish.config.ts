import { defineConfig, devices } from "@playwright/test";

const port = 4289;
const baseURL = `http://127.0.0.1:${port}`;
export default defineConfig({
  testDir: "./e2e",
  testMatch: /specs\/support-polish\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  retries: 0,
  reporter: "list",
  outputDir: "test-results/support-polish",
  use: { baseURL, channel: "chrome", serviceWorkers: "block", trace: "off", video: "off", screenshot: "only-on-failure" },
  projects: [{ name: "support-polish-local", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `VITE_API_URL=${baseURL} npm run dev -- --host 127.0.0.1 --port ${port} --strictPort`,
    url: baseURL, reuseExistingServer: false,
  },
});
