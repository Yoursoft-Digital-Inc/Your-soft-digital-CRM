// Final-A #106: after check-out the card shows the day's check-in, not "No check-in recorded yet".
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

test('Attendance passes the first check-in and last check-out of the day to the card', () => {
  const page = src('pages/employees/Attendance.tsx');
  assert.match(page, /const currentCheckInTime = currentDayRecords\[0\]\?\.checkIn \?\? currentActiveRecord\?\.checkIn;/);
  assert.match(page, /checkOutTime=\{currentCheckOutTime\}/);
  const card = src('components/employees/CheckInOutCard.tsx');
  assert.match(card, /!isCheckedIn && checkOutTime \? `, out at \$\{format\(checkOutTime, 'h:mm a'\)\}`/);
});
