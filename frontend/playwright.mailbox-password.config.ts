import { defineConfig, devices } from "@playwright/test";
import baseConfig from "./playwright.config";

const port = Number(process.env.MAILBOX_TEST_PORT || 4287);
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  ...baseConfig,
  testMatch: /specs\/crm-reference-ui\.spec\.ts/,
  grep: /TK-0100 mailbox password controls/,
  outputDir: "test-results/mailbox-password",
  reporter: [["list"], ["json", { outputFile: "test-results/mailbox-password-results.json" }]],
  retries: 0,
  use: {
    ...baseConfig.use,
    baseURL,
    channel: "chrome",
    serviceWorkers: "block",
    video: "off",
  },
  projects: [{ name: "chromium-mailbox-mocked", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `VITE_API_URL=${baseURL} npm run dev -- --host 127.0.0.1 --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
