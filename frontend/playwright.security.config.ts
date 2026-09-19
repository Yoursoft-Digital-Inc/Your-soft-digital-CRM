import { defineConfig, devices } from "@playwright/test";
const port = Number(process.env.SECURITY_TEST_PORT || 4294);
const baseURL = `http://127.0.0.1:${port}`;
export default defineConfig({
  testDir: "./e2e",
  projects: [
    { name: "security-settings", testMatch: /specs\/security-settings\.spec\.ts/ },
    { name: "settings-mail-confirmation", testMatch: /specs\/crm-reference-ui\.spec\.ts/, grep: /TK-0100.*(saves unchanged|cancellation sends)/ },
  ],
  workers: 1, retries: 0, timeout: 60_000, expect: { timeout: 15_000 }, reporter: [["list"]],
  outputDir: "test-results/security-settings",
  use: { ...devices["Desktop Chrome"], baseURL, channel: "chrome", serviceWorkers: "block", video: "off", trace: "off", screenshot: "off" },
  webServer: { command: `VITE_API_URL=${baseURL} npm run dev -- --host 127.0.0.1 --port ${port} --strictPort`, url: baseURL, reuseExistingServer: false, timeout: 120_000 },
});
