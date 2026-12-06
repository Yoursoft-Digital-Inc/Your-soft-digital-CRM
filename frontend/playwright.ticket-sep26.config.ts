import { defineConfig } from "@playwright/test";
import base from "./playwright.support-queue.config";

export default defineConfig({
  ...base,
  testMatch: /specs\/ticket-sep26\.spec\.ts/,
  outputDir: "test-results/ticket-sep26",
});
