import assert from "node:assert/strict";
import { chromium } from "../frontend/node_modules/playwright/index.mjs";

const base = process.env.CORPORATE_SITE_URL || "http://127.0.0.1:8765";
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  for (const width of [768, 390, 320, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of ["privacy-policy", "terms-of-service", "cookie-policy", "accessibility"]) {
      const response = await page.goto(`${base}/${route}/`);
      assert.equal(response.status(), 200);
      const layout = await page.locator("h1").evaluate(element => ({
        size: parseFloat(getComputedStyle(element).fontSize),
        spacing: parseFloat(getComputedStyle(element).letterSpacing) || 0,
        left: element.getBoundingClientRect().left,
        right: element.getBoundingClientRect().right,
        pageWidth: document.documentElement.scrollWidth,
      }));
      assert.ok(layout.size <= (width <= 768 ? 40 : 52), `${route}: oversized heading at ${width}px (${layout.size}px)`);
      assert.equal(layout.spacing, 0, `${route}: heading letter spacing`);
      assert.ok(layout.pageWidth <= width && layout.right <= width, `${route}: horizontal overflow`);
      if (width <= 600) assert.equal(layout.left, 16, `${route}: mobile gutter`);
      if (width === 768) assert.equal(layout.left, 24, `${route}: tablet gutter`);
    }
  }
  console.log("PASS: four policy pages at mobile, tablet, and desktop sizes");
} finally {
  await browser.close();
}
