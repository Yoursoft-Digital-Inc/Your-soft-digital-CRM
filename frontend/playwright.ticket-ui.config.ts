import { defineConfig } from "@playwright/test";
import base from "./playwright.support-queue.config";

export default defineConfig({
  ...base,
  testMatch: /specs\/ticket-ui-sep25\.spec\.ts/,
  outputDir: "test-results/ticket-ui-sep25",
});
