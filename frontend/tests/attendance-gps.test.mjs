import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('../', import.meta.url));
const compile = async (entry, mocks = {}) => {
  const result = await build({ absWorkingDir: root, entryPoints: [entry], bundle: true, write: false,
    format: 'cjs', platform: 'node', target: 'node20', tsconfig: 'tsconfig.app.json', loader: { '.css': 'empty' },
    external: ['react', 'react/jsx-runtime'], plugins: [{ name: 'synthetic-attendance', setup(builder) {
      builder.onResolve({ filter: /.*/ }, ({ path }) => path in mocks ? { path, namespace: 'mock' } : undefined);
      builder.onLoad({ filter: /.*/, namespace: 'mock' }, ({ path }) => ({ contents: mocks[path], loader: 'js', resolveDir: root }));
    } }],
  });
  const module = { exports: {} };
  new Function('require', 'module', 'exports', result.outputFiles[0].text)(require, module, module.exports);
  return module.exports;
};
const gps = await compile('src/pages/employees/attendance-location.ts');
const now = Date.parse('2026-10-05T12:00:00Z');
const position = (values = {}) => ({ coords: { latitude: 0, longitude: 0, accuracy: 10, ...values }, timestamp: now });
const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
const originalNow = Date.now;
const originalSetTimeout = globalThis.setTimeout;
const originalClearTimeout = globalThis.clearTimeout;
let timers;
let cleared;
let callbacks;
let renderer;
const setGeolocation = value => Object.defineProperty(globalThis, 'navigator', {
  configurable: true, value: value ? { geolocation: value } : {},
});
const geolocation = () => ({
  watchPosition(success, failure, options) { callbacks = { success, failure, options }; return 42; },
  clearWatch(id) { cleared.push(id); },
});
beforeEach(() => {
  Date.now = () => now;
  timers = new Map(); cleared = []; callbacks = undefined;
  let timerId = 0;
  globalThis.setTimeout = (callback) => { const id = ++timerId; timers.set(id, callback); return id; };
  globalThis.clearTimeout = id => timers.delete(id);
  setGeolocation(geolocation());
});
afterEach(async () => {
  if (renderer) await act(async () => renderer.unmount());
  renderer = undefined;
  Date.now = originalNow;
  globalThis.setTimeout = originalSetTimeout;
  globalThis.clearTimeout = originalClearTimeout;
  if (originalNavigator) Object.defineProperty(globalThis, 'navigator', originalNavigator);
  else delete globalThis.navigator;
  if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
  else delete globalThis.window;
  delete globalThis.attendanceGpsTest;
});
const expire = () => [...timers.values()].forEach(callback => callback());

test('accepts a fresh synthetic fix including zero coordinates and cleans up watch/timer', async () => {
  const pending = gps.getCurrentCoordinates(true);
  assert.deepEqual(callbacks.options, { enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 });
  callbacks.success(position());
  assert.deepEqual(await pending, { lat: 0, lng: 0, accuracy: 10, capturedAt: new Date(now).toISOString() });
  assert.deepEqual(cleared, [42]);
  assert.equal(timers.size, 0);
});

for (const [label, value] of [
  ['stale', { ...position(), timestamp: now - 10_001 }],
  ['future', { ...position(), timestamp: now + 1 }],
  ['invalid timestamp', { ...position(), timestamp: NaN }],
  ['out-of-range latitude', position({ latitude: 91 })],
  ['nonfinite longitude', position({ longitude: Infinity })],
  ['negative accuracy', position({ accuracy: -1 })],
  ['nonfinite accuracy', position({ accuracy: NaN })],
]) {
  test(`rejects ${label} without accepting it as a live fix`, async () => {
    assert.equal(gps.readAttendancePosition(value), null);
    const pending = gps.getCurrentCoordinates(true);
    callbacks.success(value);
    expire();
    await assert.rejects(pending, /stale or invalid/);
    assert.deepEqual(cleared, [42]);
    assert.equal(timers.size, 0);
  });
}

test('waits for precise coordinates and never reuses an inaccurate timeout fallback', async () => {
  const pending = gps.getCurrentCoordinates(true);
  callbacks.success(position({ accuracy: 80 }));
  assert.equal(cleared.length, 0);
  expire();
  await assert.rejects(pending, /accuracy is too weak/);
  const optional = gps.getCurrentCoordinates(false);
  callbacks.success(position({ accuracy: 80 }));
  expire();
  assert.equal(await optional, null);
});

test('a fresh accurate fix can replace earlier stale or inaccurate readings', async () => {
  const pending = gps.getCurrentCoordinates(true);
  callbacks.success({ ...position(), timestamp: now - 60_000 });
  callbacks.success(position({ accuracy: 100 }));
  callbacks.success(position({ accuracy: 35 }));
  assert.equal((await pending).accuracy, 35);
});

for (const code of [1, 2, 3]) {
  test(`handles synthetic geolocation error ${code} and preserves GPS-optional checkout`, async () => {
    const pending = gps.getCurrentCoordinates(true);
    callbacks.failure({ code });
    if (code !== 1) expire();
    await assert.rejects(pending, code === 1 ? /permission is blocked/ : code === 3 ? /timed out/ : /Unable to read/);
    assert.equal(timers.size, 0);
    const optional = gps.getCurrentCoordinates(false);
    callbacks.failure({ code });
    if (code !== 1) expire();
    assert.equal(await optional, null);
  });
}

test('unavailable browser and synchronous security errors fail check-in but do not block checkout', async () => {
  for (const adapter of [undefined, { ...geolocation(), watchPosition() { throw new Error('SecurityError'); } }]) {
    setGeolocation(adapter);
    await assert.rejects(gps.getCurrentCoordinates(true), /unavailable/);
    assert.equal(await gps.getCurrentCoordinates(false), null);
    assert.equal(timers.size, 0);
  }
});

test('cleans up even when an adapter invokes callbacks synchronously', async () => {
  setGeolocation({ ...geolocation(), watchPosition(success) { success(position()); return 7; } });
  assert.ok(await gps.getCurrentCoordinates(true));
  assert.deepEqual(cleared, [7]);
  assert.equal(timers.size, 0);
});

test('cancelling a pending capture prevents optional checkout from continuing and removes the watch', async () => {
  const controller = new AbortController();
  const pending = gps.getCurrentCoordinates(false, { signal: controller.signal });
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  assert.deepEqual(cleared, [42]);
  assert.equal(timers.size, 0);
  callbacks.success(position());
  assert.equal(timers.size, 0);
});

test('accuracy and freshness boundaries reject invalid and future cache entries', () => {
  for (const value of [-Infinity, Infinity, NaN, -1, 35.1, undefined, null]) assert.equal(gps.isLocationAccurate(value), false);
  assert.equal(gps.isLocationAccurate(0), true);
  assert.equal(gps.isLocationAccurate(35), true);
  assert.equal(gps.isFreshAttendanceCapture(new Date(now - 10_000)), true);
  for (const value of [new Date(now - 10_001), new Date(now + 1), new Date(NaN), null]) {
    assert.equal(gps.isFreshAttendanceCapture(value), false);
  }
});

const components = names => `import React from 'react'; ${names.map(name =>
  `export const ${name} = props => React.createElement('mock-${name}', props, props.children);`).join('\n')}`;
const names = ['Badge', 'Button', 'Input', 'Label', 'Textarea', 'Dialog', 'DialogContent', 'DialogDescription',
  'DialogFooter', 'DialogHeader', 'DialogTitle', 'Select', 'SelectContent', 'SelectItem', 'SelectTrigger', 'SelectValue',
  'Tabs', 'TabsContent', 'TabsList', 'TabsTrigger'];
const uiMocks = Object.fromEntries(['badge', 'button', 'input', 'label', 'textarea', 'dialog', 'select', 'tabs']
  .map(name => [`@/components/ui/${name}`, components(names)]));
const serviceNames = ['checkInAttendance', 'checkOutAttendance', 'endAttendanceBreak', 'getAttendanceRecords',
  'getMyAttendanceRecords', 'getMyAttendanceSummary', 'getAttendanceSummary', 'getCurrentAttendance', 'getEmployees',
  'syncAttendanceLocation', 'startAttendanceBreak', 'updateAttendanceRecord'];
const Attendance = (await compile('src/pages/employees/Attendance.tsx', {
  ...uiMocks,
  '@/hooks/useIsMobile': 'export const useIsMobile = () => ({ isMobile: false });',
  '@/features/auth/lib/auth-storage': `export const getStoredEmployee = () => ({ id: 'synthetic-employee' });
    export const isStoredEmployeeAdmin = () => false;`,
  '@/features/users': serviceNames.map(name => `export const ${name} = (...args) => globalThis.attendanceGpsTest.call('${name}', ...args);`).join('\n'),
  '@/components/employees': components(['AttendanceStatsCards', 'AttendanceSummaryCard', 'AttendanceTable', 'AttendanceCalendar', 'CheckInOutCard'])
    + '\nexport * from "@/components/employees/utils";',
  sonner: `export const toast = Object.fromEntries(['error','success','info'].map(kind => [kind,
    message => globalThis.attendanceGpsTest.toasts.push({ kind, message })]));`,
})).default;

const mountPage = async (adapter, status = { isCheckedIn: false, isOnBreak: false, breakMinutes: 0, activeEntry: null }, records = []) => {
  setGeolocation(adapter);
  globalThis.window = new EventTarget();
  window.setInterval = () => 1;
  window.clearInterval = () => {};
  window.setTimeout = () => 0;
  window.clearTimeout = () => {};
  globalThis.attendanceGpsTest = { calls: [], toasts: [], async call(name, data) {
    this.calls.push({ name, data });
    if (name.includes('Summary')) return { totalEmployees: 0, presentCount: 0, absentCount: 0, lateCount: 0,
      halfDayCount: 0, onLeaveCount: 0, totalWorkingDays: 0, averageCheckIn: null, averageWorkHours: 0, overtimeHours: 0 };
    if (name.includes('Records')) return records;
    if (name === 'getEmployees') return [];
    return status;
  } };
  await act(async () => { renderer = TestRenderer.create(React.createElement(Attendance)); });
  return () => renderer.root.findAllByType('mock-CheckInOutCard')[0];
};

test('page denies check-in without GPS, while checkout and break handlers keep their existing endpoints', async () => {
  const card = await mountPage(undefined);
  assert.equal(card().props.locationState.status, 'error');
  await act(async () => card().props.onCheckIn(false));
  assert.equal(attendanceGpsTest.calls.some(call => call.name === 'checkInAttendance'), false);
  assert.match(attendanceGpsTest.toasts.at(-1).message, /unavailable/);
  await act(async () => card().props.onCheckOut());
  const checkout = attendanceGpsTest.calls.find(call => call.name === 'checkOutAttendance');
  assert.ok(checkout);
  assert.ok(Object.values(checkout.data).every(value => value === undefined));
  await act(async () => card().props.onBreakStart());
  await act(async () => card().props.onBreakEnd());
  assert.ok(attendanceGpsTest.calls.some(call => call.name === 'startAttendanceBreak'));
  assert.ok(attendanceGpsTest.calls.some(call => call.name === 'endAttendanceBreak'));
});

test('page sends only a fresh synthetic fix on check-in and exposes permission denial', async () => {
  const adapter = { ...geolocation(), watchPosition(success, failure, options) {
    if (options.maximumAge === 0) success(position());
    else failure({ code: 1 });
    return 23;
  } };
  const card = await mountPage(adapter);
  assert.match(card().props.locationState.errorMessage, /permission is blocked/);
  await act(async () => card().props.onCheckIn(true));
  assert.deepEqual(attendanceGpsTest.calls.find(call => call.name === 'checkInAttendance').data, {
    isRemote: true, lat: 0, lng: 0, accuracy: 10, capturedAt: new Date(now).toISOString(),
  });
});

test('unmount cancels an in-flight action before any attendance write', async () => {
  const card = await mountPage(geolocation());
  let pending;
  await act(async () => { pending = card().props.onCheckOut(); });
  await act(async () => { renderer.unmount(); await pending; });
  assert.equal(attendanceGpsTest.calls.some(call => call.name === 'checkOutAttendance'), false);
  assert.equal(timers.size, 0);
});

test('an overnight open shift keeps its recorded workday totals instead of resetting at midnight', async () => {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  yesterday.setHours(23, 0, 0, 0);
  const card = await mountPage(undefined, { isCheckedIn: true, isOnBreak: true, breakMinutes: 15, activeEntry: {
    id: 'overnight', employeeId: 'synthetic-employee', employeeName: 'Synthetic QA', date: yesterday.toISOString(),
    checkIn: yesterday.toISOString(), status: 'present', workMinutes: 121, workHours: 2, breakMinutes: 15,
  } });
  assert.equal(card().props.workedMinutes, 121);
  assert.equal(card().props.breakMinutes, 15);
  assert.equal(card().props.workDate.getTime(), yesterday.getTime());
});

const time = await compile('../packages/contracts/attendance-time.ts');
const employeeUtils = await compile('src/components/employees/utils.ts');

test('tenant calendar boundaries span 23/25-hour DST days and positive-offset date rollover', () => {
  for (const [zone, day, start, hours] of [
    ['America/Toronto', '2026-03-08', '2026-03-08T05:00:00.000Z', 23],
    ['America/Toronto', '2026-11-01', '2026-11-01T04:00:00.000Z', 25],
    ['Asia/Kolkata', '2026-10-05', '2026-10-04T18:30:00.000Z', 24],
    ['Pacific/Kiritimati', '2026-10-05', '2026-10-04T10:00:00.000Z', 24],
  ]) {
    const from = time.attendanceDayStart(day, zone);
    const to = time.attendanceDayEnd(day, zone);
    assert.equal(from.toISOString(), start);
    assert.equal(to.getTime() - from.getTime() + 1, hours * 3_600_000);
    assert.equal(time.attendanceDateKey(from, zone), day);
    assert.equal(time.attendanceDateKey(to, zone), day);
  }
});

test('calendar arithmetic validates dates and does not depend on the browser timezone', () => {
  assert.equal(time.addAttendanceDays('2026-03-01', -1), '2026-02-28');
  assert.equal(time.addAttendanceDays('2028-02-28', 1), '2028-02-29');
  assert.equal(time.isAttendanceCalendarDay('2026-02-30'), false);
  assert.throws(() => time.attendanceDayStart('2026-02-30', 'UTC'));
  assert.equal(time.attendanceTimeZone('invalid/zone'), 'UTC');
  assert.equal(time.attendanceTimeZone(null), 'UTC');
});

test('tenant clock edits reject nonexistent DST times and retain the original repeated-time offset', () => {
  assert.throws(() => time.attendanceWallTimeToInstant('2026-03-08', '02:30', 'America/Toronto'), /does not exist/);
  assert.equal(time.attendanceWallTimeToInstant('2026-11-01', '01:30', 'America/Toronto').toISOString(), '2026-11-01T05:30:00.000Z');
  const later = new Date('2026-11-01T06:30:25.123Z');
  assert.equal(time.attendanceWallTimeToInstant('2026-11-01', '01:30', 'America/Toronto', later).toISOString(), later.toISOString());
  assert.equal(time.attendanceWallTimeToInstant('2026-10-05', '09:00', 'Asia/Kolkata').toISOString(), '2026-10-05T03:30:00.000Z');
});

test('daily totals and display clocks use the same tenant day on either side of UTC midnight', () => {
  const records = ['2026-09-30T23:00:00Z', '2026-10-01T02:00:00Z'].map((value, index) => ({
    id: String(index), employeeId: 'synthetic', date: new Date(value), checkIn: new Date(value),
    workMinutes: 60, breakMinutes: 5, status: 'present',
  }));
  const totals = employeeUtils.buildAttendanceDailyTotals(records, 'America/Toronto');
  assert.equal(totals.size, 1);
  assert.equal(totals.get('synthetic:2026-09-30').workMinutes, 120);
  assert.equal(time.formatAttendanceDate(records[1].date, 'yyyy-MM-dd HH:mm:ss', 'America/Toronto'), '2026-09-30 22:00:00');
  assert.equal(time.formatAttendanceDate(records[1].date, 'h:mm a', 'Asia/Kolkata'), '7:30 AM');
});

test('page requests tenant calendar days and initializes the calendar to tenant month at a browser month boundary', async () => {
  const ActualDate = Date;
  const boundary = ActualDate.parse('2026-10-01T02:00:00Z');
  globalThis.Date = class extends ActualDate {
    constructor(...args) { super(...(args.length ? args : [boundary])); }
    static now() { return boundary; }
  };
  try {
    const card = await mountPage(undefined, { timeZone: 'America/Toronto', isCheckedIn: false, activeEntry: null });
    assert.equal(card().props.timeZone, 'America/Toronto');
    const queries = attendanceGpsTest.calls.filter(call => call.name.includes('Summary') || call.name.includes('Records'));
    assert.ok(queries.some(call => call.data.dayFrom === '2026-09-01' && call.data.dayTo === '2026-09-30'));
    assert.ok(queries.every(call => !('dateFrom' in call.data) && !('dateTo' in call.data)));
    for (const calendar of renderer.root.findAllByType('mock-AttendanceCalendar')) {
      assert.equal(calendar.props.timeZone, 'America/Toronto');
      assert.equal(calendar.props.month.getMonth(), 8);
    }
    await act(async () => renderer.unmount());
    renderer = undefined;
  } finally { globalThis.Date = ActualDate; }
});

const displayMocks = {
  ...uiMocks,
  '@/components/ui/tooltip': components(['Tooltip', 'TooltipContent', 'TooltipProvider', 'TooltipTrigger']),
  '@/components/ui/avatar': components(['Avatar', 'AvatarFallback', 'AvatarImage']),
  '@/components/ui/table': components(['Table', 'TableBody', 'TableCell', 'TableHead', 'TableHeader', 'TableRow']),
  '@/components/ui/dropdown-menu': components(['DropdownMenu', 'DropdownMenuContent', 'DropdownMenuItem', 'DropdownMenuTrigger']),
  'framer-motion': 'export const motion = new Proxy({}, { get: (_, tag) => tag });',
};
const { AttendanceCalendar } = await compile('src/components/employees/AttendanceCalendar.tsx', displayMocks);
const { AttendanceTable } = await compile('src/components/employees/AttendanceTable.tsx', displayMocks);
const nodeText = node => typeof node === 'string' ? node : (node?.children || []).map(nodeText).join('');
const calendarRecord = { id: 'month-boundary', employeeId: 'synthetic', employeeName: 'Synthetic QA',
  date: new Date('2026-10-01T02:00:00Z'), checkIn: new Date('2026-10-01T02:00:00Z'),
  checkOut: new Date('2026-10-01T03:00:00Z'), status: 'present', workMinutes: 60, workHours: 1,
  breakMinutes: 0, overtime: 0, overtimeMinutes: 0 };

test('the real calendar selects the tenant day and shows tenant check-in/out clocks', async () => {
  let selection;
  await act(async () => { renderer = TestRenderer.create(React.createElement(AttendanceCalendar, {
    records: [calendarRecord], month: new Date(2026, 8, 1), timeZone: 'America/Toronto',
    onDateClick: (day, record) => { selection = { day, record }; },
  })); });
  const day = renderer.root.findAllByType('button').find(button => nodeText(button) === '30'
    && button.props.className.includes('text-foreground'));
  assert.ok(day);
  await act(async () => day.props.onClick());
  assert.equal(selection.record.id, calendarRecord.id);
  assert.equal(selection.day.getMonth(), 8);
  assert.match(nodeText(renderer.toJSON()), /In: 10:00 PM/);
  assert.match(nodeText(renderer.toJSON()), /Out: 11:00 PM/);
});

test('the real attendance table displays the tenant date rather than the browser date', async () => {
  await act(async () => { renderer = TestRenderer.create(React.createElement(AttendanceTable, {
    records: [calendarRecord], timeZone: 'America/Toronto',
  })); });
  const text = nodeText(renderer.toJSON());
  assert.match(text, /Sep 30, 2026/);
  assert.match(text, /10:00 PM/);
  assert.match(text, /11:00 PM/);
  assert.doesNotMatch(text, /Oct 1, 2026/);
});
