#!/usr/bin/env node

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "@playwright/test";

const baseURL = process.env.E2E_BASE_URL || "https://roofing.zodo.ca";
const storageState = process.env.E2E_STORAGE_STATE || "e2e/.auth/user.json";
const outputPath = process.env.AUDIT_OUTPUT || "test-results/network-performance-audit.json";
const routes = (process.env.AUDIT_ROUTES || "/settings/email,/chats,/settings/billing")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);
const settleMs = Number(process.env.AUDIT_SETTLE_MS || 5000);

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  storageState,
  viewport: { width: 1920, height: 1080 },
});
const page = await context.newPage();
const cdp = await context.newCDPSession(page);
await cdp.send("Network.enable");

const requests = new Map();
const consoleMessages = [];
const pageErrors = [];
let activeRoute = "setup";

page.on("console", (message) => {
  if (["warning", "error"].includes(message.type())) {
    consoleMessages.push({
      route: activeRoute,
      type: message.type(),
      text: message.text(),
      url: page.url(),
      timestamp: new Date().toISOString(),
    });
  }
});
page.on("pageerror", (error) => {
  pageErrors.push({ route: activeRoute, message: error.message, timestamp: new Date().toISOString() });
});

cdp.on("Network.requestWillBeSent", (event) => {
  requests.set(event.requestId, {
    requestId: event.requestId,
    route: activeRoute,
    url: event.request.url,
    method: event.request.method,
    resourceType: event.type,
    startTimestamp: event.timestamp,
    wallTime: event.wallTime,
    initiator: event.initiator,
    redirectedFrom: event.redirectResponse?.url,
  });
});
cdp.on("Network.responseReceived", (event) => {
  const request = requests.get(event.requestId);
  if (!request) return;
  Object.assign(request, {
    status: event.response.status,
    statusText: event.response.statusText,
    mimeType: event.response.mimeType,
    protocol: event.response.protocol,
    responseTimestamp: event.timestamp,
    ttfbMs: Math.round((event.timestamp - request.startTimestamp) * 1000),
    fromDiskCache: event.response.fromDiskCache,
    fromServiceWorker: event.response.fromServiceWorker,
  });
});
cdp.on("Network.loadingFinished", (event) => {
  const request = requests.get(event.requestId);
  if (!request) return;
  Object.assign(request, {
    endTimestamp: event.timestamp,
    durationMs: Math.round((event.timestamp - request.startTimestamp) * 1000),
    encodedDataLength: event.encodedDataLength,
  });
});
cdp.on("Network.loadingFailed", (event) => {
  const request = requests.get(event.requestId);
  if (!request) return;
  Object.assign(request, {
    endTimestamp: event.timestamp,
    durationMs: Math.round((event.timestamp - request.startTimestamp) * 1000),
    failed: true,
    errorText: event.errorText,
    canceled: event.canceled,
    blockedReason: event.blockedReason,
  });
});

const pages = [];
for (const route of routes) {
  activeRoute = route;
  const startedAt = Date.now();
  const response = await page.goto(new URL(route, baseURL).href, { waitUntil: "commit", timeout: 30000 });
  const commitMs = Date.now() - startedAt;
  await page.waitForLoadState("domcontentloaded", { timeout: 30000 });
  const domContentLoadedMs = Date.now() - startedAt;

  const primary = page.locator("main, h1, h2, [role='heading'], table, form, [data-radix-tabs-content]");
  let primaryContentMs = null;
  try {
    await primary.first().waitFor({ state: "visible", timeout: 30000 });
    primaryContentMs = Date.now() - startedAt;
  } catch {
    // Captured as null so a missing readiness signal remains visible in the artifact.
  }

  await page.waitForTimeout(settleMs);
  pages.push({
    route,
    finalURL: page.url(),
    documentStatus: response?.status() ?? null,
    commitMs,
    domContentLoadedMs,
    primaryContentMs,
    observedWindowMs: Date.now() - startedAt,
  });
}

const result = {
  generatedAt: new Date().toISOString(),
  baseURL,
  routes,
  settleMs,
  pages,
  requests: [...requests.values()],
  consoleMessages,
  pageErrors,
};

await mkdir(path.dirname(outputPath), { recursive: true });
await writeFile(outputPath, `${JSON.stringify(result, null, 2)}\n`);
await browser.close();

console.log(`Wrote ${result.requests.length} requests to ${outputPath}`);
