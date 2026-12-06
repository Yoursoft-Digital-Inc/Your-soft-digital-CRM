import { readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const frontendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const metadata = JSON.parse(await readFile(path.join(frontendDir, "seo", "public-route-meta.json"), "utf8"));
const outputDir = path.resolve(frontendDir, process.argv[2] || "dist");

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[character]);

const replaceRequired = (html, pattern, replacement, label) => {
  if (!pattern.test(html)) throw new Error(`Missing ${label} in built frontend HTML`);
  return html.replace(pattern, replacement);
};

export function renderPublicShell(baseHtml, route, page) {
  const canonical = `https://roofing.zodo.ca${route === "/" ? "/" : `${route}/`}`;
  const title = escapeHtml(page.title);
  const description = escapeHtml(page.description);
  const url = escapeHtml(canonical);
  let html = replaceRequired(baseHtml, /<title>[\s\S]*?<\/title>/i, `<title>${title}</title>`, "title");
  html = replaceRequired(html, /<meta name="description"[^>]*>/i, `<meta name="description" content="${description}" />`, "description");
  html = replaceRequired(html, /<link rel="canonical"[^>]*>/i, `<link rel="canonical" href="${url}" />`, "canonical");
  for (const [property, value] of [
    ["og:title", title], ["og:description", description], ["og:url", url],
    ["og:type", route.startsWith("/blog/") ? "article" : "website"],
  ]) {
    html = replaceRequired(html, new RegExp(`<meta property="${property}"[\\s\\S]*?/>`, "i"), `<meta property="${property}" content="${value}" />`, property);
  }
  for (const [name, value] of [["twitter:title", title], ["twitter:description", description]]) {
    html = replaceRequired(html, new RegExp(`<meta name="${name}"[\\s\\S]*?/>`, "i"), `<meta name="${name}" content="${value}" />`, name);
  }
  return html;
}

async function main() {
  const baseHtml = await readFile(path.join(outputDir, "index.html"), "utf8");
  let count = 0;
  for (const [route, page] of Object.entries(metadata)) {
    if (route !== "/" && !/^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(route)) {
      throw new Error(`Unsafe public route: ${route}`);
    }
    const file = route === "/" ? path.join(outputDir, "index.html") : path.join(outputDir, route.slice(1), "index.html");
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, renderPublicShell(baseHtml, route, page));
    count += 1;
  }
  console.log(`Generated ${count} route-specific Roofing HTML shells in ${outputDir}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
