import { defineConfig, devices } from "@playwright/test";
import baseConfig from "./playwright.config";

const port = Number(process.env.ONBOARDING_TEST_PORT || 4286);
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  ...baseConfig,
  testMatch: /specs\/onboarding-support\.spec\.ts/,
  outputDir: "test-results/onboarding-support",
  reporter: [["list"], ["json", { outputFile: "test-results/onboarding-support-results.json" }]],
  retries: 0,
  use: {
    ...baseConfig.use,
    baseURL,
    channel: "chrome",
    serviceWorkers: "block",
    video: "off",
    trace: "off",
    screenshot: "off",
  },
  projects: [{ name: "chromium-onboarding-mocked", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `VITE_API_URL=${baseURL} npm run dev -- --host 127.0.0.1 --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
