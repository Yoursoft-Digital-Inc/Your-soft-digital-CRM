import { defineConfig, devices } from "@playwright/test";
import baseConfig from "./playwright.config";

export default defineConfig({
  ...baseConfig,
  testMatch: /specs\/public-support-tickets\.spec\.ts/,
  outputDir: "test-results/public-support",
  reporter: [["list"], ["json", { outputFile: "test-results/public-support-results.json" }]],
  retries: 0,
  use: {
    ...baseConfig.use,
    baseURL: "http://127.0.0.1:4287",
    channel: "chrome",
    serviceWorkers: "block",
    video: "off",
  },
  projects: [{ name: "public-support-local", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "VITE_API_URL=http://127.0.0.1:4287 npm run dev -- --host 127.0.0.1 --port 4287 --strictPort",
      url: "http://127.0.0.1:4287",
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: "python3 -m http.server 4383 --bind 127.0.0.1 --directory ../corporate-site/dist",
      url: "http://127.0.0.1:4383",
      stderr: "ignore",
      reuseExistingServer: false,
      timeout: 30_000,
    },
  ],
});
