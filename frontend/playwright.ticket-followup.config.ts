import { defineConfig } from '@playwright/test';
import base from './playwright.support-queue.config';

const salesDirectory = process.env.SALES_PUBLIC_DIR;
export default defineConfig({
  ...base,
  testMatch: /specs\/ticket-followup-sep26\.spec\.ts/,
  outputDir: 'test-results/ticket-followup',
  webServer: [
    ...(Array.isArray(base.webServer) ? base.webServer : []),
    ...(salesDirectory ? [{ command: `python3 -m http.server 4385 --bind 127.0.0.1 --directory '${salesDirectory.replaceAll("'", "'\\''")}'`, url: 'http://127.0.0.1:4385', stderr: 'ignore' as const, reuseExistingServer: false }] : []),
  ],
});
