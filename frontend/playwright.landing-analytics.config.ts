import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e/specs",
  testMatch: "landing-analytics.spec.ts",
  workers: 1,
  timeout: 45_000,
  expect: { timeout: 15_000 },
  reporter: "list",
  outputDir: "test-results/landing-analytics",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: "http://127.0.0.1:4297",
    channel: "chrome",
    serviceWorkers: "block",
    trace: "off",
  },
  webServer: {
    command: "VITE_API_URL=http://127.0.0.1:4297 npm run dev -- --host 127.0.0.1 --port 4297 --strictPort",
    url: "http://127.0.0.1:4297",
    reuseExistingServer: false,
  },
});
