import type { Page, TestInfo } from "@playwright/test";

export function toSafeArtifactName(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "artifact";
}

export async function capturePageScreenshot(
  page: Page,
  testInfo: TestInfo,
  label: string,
): Promise<string> {
  const safeName = toSafeArtifactName(label);
  const screenshotPath = testInfo.outputPath(`${safeName}.png`);
  await page.screenshot({ path: screenshotPath, fullPage: true });
  await testInfo.attach(`screenshot-${safeName}`, {
    path: screenshotPath,
    contentType: "image/png",
  });
  return screenshotPath;
}

export async function attachJson(testInfo: TestInfo, name: string, payload: unknown): Promise<void> {
  await testInfo.attach(name, {
    body: JSON.stringify(payload, null, 2),
    contentType: "application/json",
  });
}
