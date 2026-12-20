import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const calendar = readFileSync(new URL("../src/pages/Calendar.tsx", import.meta.url), "utf8");
const routes = readFileSync(new URL("../../backend/src/modules/calendar/calendar.routes.ts", import.meta.url), "utf8");

test("Edit Event / Reschedule / Delete follow the per-event rights", () => {
  assert.match(calendar, /canEdit=\{canEditEvent\(currentEvent\)\}/);
  assert.match(calendar, /canDelete=\{canDeleteEvent\(currentEvent\)\}/);
  assert.match(calendar, /if \(actions\.reschedule && editable\)/);
  assert.match(calendar, /useHasPermission\("calendar\.manage"\)/);
});

test("calendar.manage can update, complete and delete through the API", () => {
  assert.match(routes, /router\.delete\('\/:id', requireAnyPermission\(\[PERMISSIONS\.CALENDAR_DELETE, PERMISSIONS\.CALENDAR_MANAGE\]\)/);
  assert.match(routes, /router\.patch\('\/:id\/status', requireAnyPermission\(\[PERMISSIONS\.CALENDAR_UPDATE, PERMISSIONS\.CALENDAR_MANAGE\]\)/);
});
