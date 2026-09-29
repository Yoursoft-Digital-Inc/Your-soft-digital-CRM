import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const tracker = "https://salesapi.zodo.ca/api/v1/public/website-analytics/tracker.js";
const selector = "head > script#zodo-landing-analytics";

test.beforeEach(async ({ page }) => {
  // Never send automated test visitors, recordings, or form data to production.
  await page.route("**/api/v1/**", (route) => route.fulfill({ json: { data: [] } }));
  await page.route(tracker, (route) => route.fulfill({
    contentType: "application/javascript",
    body: "window.__analyticsTestLoads = (window.__analyticsTestLoads || 0) + 1;",
  }));
});

test("homepage head loads the exact async tracker once, including hash navigation", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(selector)).toHaveCount(1);
  await expect(page.locator(selector)).toHaveAttribute("src", tracker);
  await expect(page.locator(selector)).toHaveAttribute("async", "");
  await expect(page.locator(selector)).toHaveAttribute("data-tracking-key", "ys_mLkB5g4k_J7g3f1_z74mf0Cy");
  await expect.poll(() => page.evaluate(() => Reflect.get(window, "__analyticsTestLoads"))).toBe(1);
  await expect(page.locator(".section-hero")).toBeVisible();
  await page.locator(".nav-links a[href='#features']").click();
  await expect(page.locator("#features")).toBeInViewport();
  await page.evaluate(() => { window.location.hash = "features"; });
  await expect(page).toHaveURL(/#features$/);
  await expect(page.locator(selector)).toHaveCount(1);
  expect(await page.evaluate(() => Reflect.get(window, "__analyticsTestLoads"))).toBe(1);
});

test("leaving the homepage clears the tracker before the login page renders", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".section-hero")).toBeVisible();
  await page.locator(".navbar a[href='/login']").click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.locator("input[type='password']")).toBeVisible();
  await expect(page.locator(selector)).toHaveCount(0);
  expect(await page.evaluate(() => Reflect.get(window, "__analyticsTestLoads"))).toBeUndefined();
  await page.goBack();
  await expect(page.locator(".section-hero")).toBeVisible();
  await expect(page.locator(selector)).toHaveCount(1);
});

for (const path of ["/login", "/dashboard", "/demo/leads", "/product"]) {
  test(`direct ${path} access does not load the tracker`, async ({ page }) => {
    const trackerRequests: string[] = [];
    page.on("request", (request) => { if (request.url() === tracker) trackerRequests.push(request.url()); });
    await page.goto(path);
    await expect(page.locator("html")).toHaveAttribute("data-app-state", "ready");
    await expect(page.locator(selector)).toHaveCount(0);
    expect(trackerRequests).toEqual([]);
  });
}

test("a blocked tracker does not prevent the landing page from loading", async ({ page }) => {
  await page.route(tracker, (route) => route.abort());
  await page.goto("/");
  await expect(page.locator(".section-hero")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-app-state", "ready");
});

test("the deployed security policy permits the supplied analytics script", async ({ page }) => {
  const config = readFileSync(new URL("../../../deployment/nginx/zodo-security-headers.conf", import.meta.url), "utf8");
  const policy = config.match(/add_header Content-Security-Policy "([^"]+)"/)?.[1];
  expect(policy).toBeTruthy();
  await page.route("http://127.0.0.1:4297/", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), "content-security-policy": policy! } });
  });
  await page.goto("/");
  await expect.poll(() => page.evaluate(() => Reflect.get(window, "__analyticsTestLoads"))).toBe(1);
});
