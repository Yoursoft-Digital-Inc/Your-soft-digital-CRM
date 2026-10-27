import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { renderPublicShell } from "../scripts/generate-public-shells.mjs";

const frontendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const metadata = JSON.parse(await readFile(path.join(frontendDir, "seo/public-route-meta.json"), "utf8"));

test("every public route has a slash canonical in the Roofing sitemap", async () => {
  const sitemap = await readFile(path.join(frontendDir, "public/sitemap-roofing.xml"), "utf8");
  const actual = [...sitemap.matchAll(/<loc>(https:\/\/roofing\.zodo\.ca[^<]+)<\/loc>/g)].map((match) => match[1]);
  const expected = Object.keys(metadata).map((route) => `https://roofing.zodo.ca${route === "/" ? "/" : `${route}/`}`);
  assert.deepEqual(actual.sort(), expected.sort());
});

test("public shell renders distinct metadata in the initial HTML", () => {
  const template = `<html><head><title>Default</title><meta name="description" content="Default" /><link rel="canonical" href="https://roofing.zodo.ca/" /><meta property="og:title" content="Default" /><meta property="og:description" content="Default" /><meta property="og:url" content="https://roofing.zodo.ca/" /><meta property="og:type" content="website" /><meta name="twitter:title" content="Default" /><meta name="twitter:description" content="Default" /></head></html>`;
  const route = "/product/customer-crm";
  const html = renderPublicShell(template, route, metadata[route]);
  assert.match(html, /<title>Roofing Customer CRM/);
  assert.match(html, /href="https:\/\/roofing\.zodo\.ca\/product\/customer-crm\/"/);
  assert.match(html, /property="og:url" content="https:\/\/roofing\.zodo\.ca\/product\/customer-crm\/"/);
  assert.match(html, /name="description" content="[^"]+"/);
  assert.doesNotMatch(html, /<title>Default<\/title>/);
});
