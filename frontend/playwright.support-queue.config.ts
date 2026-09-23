import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e", testMatch: /specs\/support-(queue|public-ui)\.spec\.ts/,
  workers: 1, fullyParallel: false, timeout: 45_000, expect: { timeout: 12_000 }, retries: 0,
  reporter: "list", outputDir: "test-results/support-queue",
  use: { baseURL: "http://127.0.0.1:4290", channel: "chrome", launchOptions: { args: ["--disable-gpu"] }, serviceWorkers: "block", trace: "off", video: "off", screenshot: "only-on-failure" },
  projects: [{ name: "support-queue", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    { command: "VITE_API_URL=http://127.0.0.1:4290 npm run dev -- --host 127.0.0.1 --port 4290 --strictPort", url: "http://127.0.0.1:4290", reuseExistingServer: false },
    { command: "python3 -m http.server 4384 --bind 127.0.0.1 --directory ../corporate-site/dist", url: "http://127.0.0.1:4384", stderr: "ignore", reuseExistingServer: false },
  ],
});
