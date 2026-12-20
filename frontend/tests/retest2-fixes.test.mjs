import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");

test("reports: win rate context counts decided deals and the rep Won column uses deals won", () => {
  const page = read("pages/reports/ReportsPage.tsx");
  assert.match(page, /decided deals \(won vs lost\)/);
  assert.match(page, /rep\.dealsWon \?\? rep\.wonProjects/);
});

test("invoice: default terms quote the workspace deposit percent", () => {
  const form = read("components/invoices/CreateInvoice.tsx");
  assert.match(form, /invoiceSettings\?\.defaultDepositPercent/);
  assert.match(form, /A deposit of \$\{depositPercent\}% is required/);
});
