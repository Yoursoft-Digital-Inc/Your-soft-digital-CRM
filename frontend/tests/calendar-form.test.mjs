import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';
const mod = { exports: {} };
const source = readFileSync(new URL('../src/features/calendar/calendar-form.ts', import.meta.url), 'utf8');
new Function('require', 'module', 'exports', ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(createRequire(import.meta.url), mod, mod.exports);
const { calendarInputDate, calendarRangeError } = mod.exports;
for (const tz of ['Asia/Kolkata', 'America/Toronto', 'Pacific/Auckland']) test(`Local calendar dates never shift in ${tz}`, () => {
  const previous = process.env.TZ;
  try {
    process.env.TZ = tz;
    assert.equal(calendarInputDate(new Date(2026, 9, 7, 0, 0)), '2026-10-07');
    assert.equal(calendarInputDate(new Date(2026, 9, 7, 23, 59)), '2026-10-07');
  } finally { if (previous === undefined) delete process.env.TZ; else process.env.TZ = previous; }
});
test('Invalid, equal, and reversed event ranges are rejected', () => {
  const start = new Date('2026-10-07T09:00:00');
  assert.ok(calendarRangeError(start, start));
  assert.ok(calendarRangeError(start, new Date('2026-10-06T10:00:00')));
  assert.ok(calendarRangeError(new Date('invalid'), start));
  assert.equal(calendarRangeError(start, new Date('2026-10-07T10:00:00')), null);
});
