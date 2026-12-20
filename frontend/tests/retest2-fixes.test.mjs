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

test("retest-3: rep table counts deals, the pipeline donut says jobs, analytics win rate is won vs decided", () => {
  const reports = read("pages/reports/ReportsPage.tsx");
  assert.match(reports, /key: "totalProjects", label: "Deals"/);
  assert.match(reports, /Win rate = won ÷ \(won \+ lost\)/);
  assert.match(reports, /name: "Completed jobs"/);
  assert.doesNotMatch(reports, /\{ name: "Won", v: summary\.completedProjects \}/);
  const analytics = read("pages/analytics/AnalyticsPage.tsx");
  assert.match(analytics, /const decided = wonCount \+ lostCount \|\| 1;/);
  assert.match(analytics, /winPct = Math\.round\(\(wonCount \/ decided\) \* 1000\) \/ 10/);
});
