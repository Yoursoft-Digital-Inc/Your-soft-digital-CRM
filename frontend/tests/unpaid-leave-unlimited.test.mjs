// Unpaid Leave has no cap: it shows "No limit" and never blocks a request.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

test('unpaid balance is marked unlimited and the dialog does not block it', () => {
  assert.match(src('pages/employees/LeaveRequests.tsx'), /unlimited: type === 'unpaid',/);
  const dialog = src('components/employees/AddLeaveRequestDialog.tsx');
  assert.match(dialog, /balance\.unlimited \? 'No limit' : `\$\{balance\.available\} days left`/);
  assert.match(dialog, /disabled=\{isSubmitting \|\| Boolean\(selectedBalance && !selectedBalance\.unlimited && totalDays > selectedBalance\.available\)\}/);
  const card = src('components/employees/LeaveBalanceCard.tsx');
  assert.match(card, /balance\.unlimited \? \(\s*<span className="text-sm font-semibold text-foreground">No limit<\/span>/);
  assert.match(card, /const usedPercentage = balance\.unlimited \|\| !balance\.total \? 0 :/);
});
