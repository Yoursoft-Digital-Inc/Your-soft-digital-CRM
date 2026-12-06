import { defineConfig } from '@playwright/test';
import base from './playwright.support-queue.config';
const adminDirectory = process.env.ADMIN_UI_DIR || '../../zodo-website-chat-admin-sep27/admin-panel';
export default defineConfig({ ...base, testMatch: /specs\/ticket-sep27\.spec\.ts/, outputDir: 'test-results/ticket-sep27',
  webServer: [...(Array.isArray(base.webServer) ? base.webServer : []),
    { command: `npm run dev --prefix '${adminDirectory.replaceAll("'", "'\\''")}' -- --host 127.0.0.1 --port 4386 --strictPort`, url:'http://127.0.0.1:4386',reuseExistingServer:false }],
});
