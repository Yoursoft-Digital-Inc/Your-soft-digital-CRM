import { writeFile } from "node:fs/promises";
import { legalContent, legalMain } from "./legal-content.mjs";
const pages = legalContent("roofing");
for (const page of Object.values(pages)) page.main = legalMain(page, "/landing/");
await writeFile(new URL("../frontend/src/data/legal-pages.json", import.meta.url), JSON.stringify(pages, null, 2) + "\n");
