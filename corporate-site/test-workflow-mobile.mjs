import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "../frontend/node_modules/playwright/index.mjs";

const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL || "chrome" });
const baseURL = process.env.CORPORATE_SITE_URL || "http://127.0.0.1:8766";
const output = new URL("../output/workflow-mobile/", import.meta.url);
await mkdir(output, { recursive: true });

try {
  const page = await browser.newPage();
  for (const width of [320, 360, 390, 430, 600, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(baseURL);
    await page.locator(".hiw-flow-card").scrollIntoViewIfNeeded();
    await page.evaluate(() => document.fonts.ready);
    const layout = await page.locator(".hiw-flow-card").evaluate(async (card) => {
      const images = [...card.querySelectorAll("img")];
      await Promise.all(images.map((img) => img.decode()));
      const steps = [...card.querySelectorAll(".hiw-step-box")];
      return {
        height: card.getBoundingClientRect().height,
        overflow: document.documentElement.scrollWidth - innerWidth,
        rows: [...card.querySelectorAll(".hiw-flow-row")].map((row) => getComputedStyle(row).display),
        clipped: steps.some((el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1),
        stepCount: steps.length,
        allImagesLoaded: images.every((img) => img.naturalWidth > 0),
      };
    });
    await page.locator(".hiw-flow-card").screenshot({ path: new URL(`workflow-${width}.png`, output).pathname });
    assert.equal(layout.stepCount, 9);
    assert.equal(layout.allImagesLoaded, true);
    assert.equal(layout.clipped, false, `Clipped step labels at ${width}px`);
    assert.ok(layout.overflow <= 1, `Page overflow at ${width}px`);
    if (width <= 600) {
      assert.deepEqual(layout.rows, ["grid", "grid", "grid"]);
      const heightBudget = width === 320 ? 460 : 440;
      assert.ok(layout.height <= heightBudget, `Workflow too tall at ${width}px: ${layout.height}`);
    } else {
      assert.deepEqual(layout.rows, ["flex", "flex", "flex"], "Desktop/tablet layout must remain unchanged");
    }
    console.log(`PASS ${width}px: ${Math.round(layout.height)}px high, all 9 steps and graphics visible, no horizontal overflow`);
  }
} finally {
  await browser.close();
}
