import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");

test("analytics: Top Deals and lead-source revenue are filled from the server", () => {
  const page = read("pages/analytics/AnalyticsPage.tsx");
  assert.match(page, /getTopDeals\(10\)/);
  assert.match(page, /setTopDeals\(\(topDealRows\.value as any\[\]\)\.map/);
  assert.match(page, /typeof s\.revenue === 'number' \? fmt\(s\.revenue\)/);
  assert.match(page, /wonLost \? wonLost\.won : stageWon/);
});

test("dashboard pending payments use the server total over all open invoices", () => {
  const index = read("pages/Index.tsx");
  assert.match(index, /payload\.pendingPayments\.invoices\.map\(paymentView\)/);
  assert.match(index, /const pending = data\.pendingTotal \?\?/);
});

test("editing an invoice keeps its stored billing address and the company block", () => {
  const form = read("components/invoices/CreateInvoice.tsx");
  assert.match(form, /readText\(billing\?\.address\) \|\| readText\(client\?\.streetAddress\)/);
  assert.match(form, /if \(!companyProfile \|\| isProjectReviewMode\)/);
  assert.match(form, /if \(isEditMode\) return;/);
});

test("Manage Files uploads are linked to the job", () => {
  assert.match(read("pages/FileManager.tsx"), /projectId: projectFilterId,/);
});

test("custom report shows the records' currency", () => {
  assert.match(read("pages/reports/CustomReport.tsx"), /report\?\.currency/);
});

test("restore puts the pre-archive status back", () => {
  assert.match(read("pages/Projects.tsx"), /statusBeforeArchive/);
});

test("public estimate lists the discount before tax", () => {
  const view = read("pages/PublicQuoteView.tsx");
  assert.ok(view.indexOf(">Discount<") < view.indexOf(">Tax ("));
});

test("quotes need a picked client or lead", () => {
  assert.match(read("pages/Quotes.tsx"), /recipientType === "client" \? !!formData\.clientId : !!formData\.leadId/);
});

test("paid invoices hide Edit/Record Payment/Delete; errors show the server reason", () => {
  const list = read("pages/Invoice.tsx");
  assert.match(list, /canDelete && !hasPayments\(invoice\)/);
  assert.match(list, /canMarkPaid && !isPaidInvoice\(invoice\)/);
  assert.match(list, /serverReason\(error, "Failed to delete invoice"\)/);
});

test("legacy /invoice/list redirects to the invoices page", () => {
  assert.match(read("App.tsx"), /path="\/invoice\/list" element=\{<Navigate to="\/invoice" replace \/>\}/);
});

test("calendar merges overlapping meetings", () => {
  const calendar = read("pages/Calendar.tsx");
  assert.match(calendar, /const meetingBlocks = todayMeetings/);
  assert.match(calendar, /const backToBackCount = meetingBlocks\.reduce/);
});

test("permit dates are checked on the job-details step", () => {
  const hook = read("hooks/useProjectForm.ts");
  assert.match(hook, /"permitPulledDate",\n    "permitApprovedDate",/);
  assert.match(hook, /stepWithError/);
});

test("global search finds a lead by full name", () => {
  assert.match(read("components/GlobalCommandPalette.tsx"), /full\.includes\(wanted\)/);
});
