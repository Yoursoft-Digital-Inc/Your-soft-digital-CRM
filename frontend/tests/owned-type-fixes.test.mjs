import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import React from 'react';
import { act, create } from 'react-test-renderer';
import ts from 'typescript';

const require = createRequire(import.meta.url);

function evaluate(source, stubs = {}, globals = {}) {
  const module = { exports: {} };
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020,
      jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
    },
  }).outputText;
  const mockRequire = (name) => {
    if (Object.hasOwn(stubs, name)) return stubs[name];
    assert.ok(!name.startsWith('@/'), `Unexpected app dependency: ${name}`);
    return require(name);
  };
  new Function('require', 'module', 'exports', ...Object.keys(globals), compiled)(
    mockRequire, module, module.exports, ...Object.values(globals),
  );
  return module.exports;
}

const readSource = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');

// Evaluate the actual pure page adapters without loading UI, auth, or API modules.
function loadPageFunctions(path, names, globals = {}) {
  const source = readSource(path);
  const ast = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const declarations = [];
  const visit = (node) => {
    if (ts.isVariableStatement(node) && node.declarationList.declarations.some((declaration) => (
      ts.isIdentifier(declaration.name) && names.includes(declaration.name.text)
    ))) declarations.push(node);
    ts.forEachChild(node, visit);
  };
  visit(ast);
  assert.equal(declarations.length, names.length);
  return evaluate(`${declarations.map((declaration) => declaration.getText(ast)).join('\n')}\nexport { ${names.join(', ')} };`, {}, globals);
}

const { buildInspectionReportSnapshot } = evaluate(
  readSource('features/leads/utils/generate-inspection-report-pdf.ts'),
  { '@/features/files/services/files-service': {} },
);

const numericFields = [
  'numberOfLayers', 'skylightCount', 'warrantyYears', 'materialCost', 'laborCost', 'tearOffCost',
  'permitCost', 'dumpsterCost', 'miscCost', 'subtotal', 'overheadPercent', 'profitPercent',
  'customerPrice', 'depositRequired', 'crewSize',
];
const textFields = [
  'customerFeedback', 'internalNotes', 'roofStyle', 'deckingType', 'underlaymentType',
  'skylightCondition', 'chimneyCondition', 'soffitFasciaCondition', 'dripEdgeCondition',
  'testSquareResults', 'interiorDamageDetails', 'proposedMaterial', 'shingleBrand', 'shingleLine',
  'shingleColor', 'underlaymentChoice', 'ridgeCapType', 'ventilationPlan', 'dripEdgeColor',
  'warrantyType', 'paymentMethod', 'tentativeStartDate', 'estimatedDuration', 'crewLeadName',
  'materialsDeliveryDate', 'permitNumber', 'dumpsterDeliveryDate',
];
const booleanFields = [
  'chimneyPresent', 'dripEdgePresent', 'iceWaterShieldPresent', 'interiorDamageFound',
  'depositCollected', 'materialsOrdered', 'permitPulled', 'dumpsterOrdered',
];
const fieldsWithValue = (fields, value) => Object.fromEntries(fields.map((field) => [field, value]));
const snapshot = (fields = {}, overrides = {}) => buildInspectionReportSnapshot({ id: 'inspection-1', ...fields }, overrides);

test('inspection numeric fields preserve finite numbers and parse numeric strings', () => {
  for (const [value, expected] of [[0, 0], [125.5, 125.5], [' 125.50 ', 125.5], ['0', 0]]) {
    const result = snapshot(fieldsWithValue(numericFields, value));
    for (const field of numericFields) assert.equal(result[field], expected, field);
  }
});

test('inspection numeric fields reject empty, nonfinite, and nonnumeric data', () => {
  for (const value of [null, undefined, '', ' ', '12 dollars', 'Infinity', NaN, Infinity, -Infinity, true, false, [], {}, { valueOf: () => 10 }]) {
    const result = snapshot(fieldsWithValue(numericFields, value));
    for (const field of numericFields) assert.equal(result[field], null, field);
  }
});

test('inspection text fields never expose objects or numbers to PDF string methods', () => {
  for (const value of ['Recorded', '', null, undefined, 123, false, [], {}]) {
    const result = snapshot(fieldsWithValue(textFields, value));
    for (const field of textFields) assert.equal(result[field], typeof value === 'string' ? value : null, field);
  }
});

test('inspection boolean fields preserve false and do not coerce truthy strings', () => {
  for (const value of [true, false, 'false', 'true', 0, 1, null, undefined, [], {}]) {
    const result = snapshot(fieldsWithValue(booleanFields, value));
    for (const field of booleanFields) assert.equal(result[field], typeof value === 'boolean' ? value : null, field);
  }
});

test('inspection overrides preserve explicit empty text, zero, and false', () => {
  const result = snapshot(
    { roofStyle: 'Gable', materialCost: 500, chimneyPresent: true, estimateStatus: 'Replace' },
    { roofStyle: '', materialCost: 0, chimneyPresent: false },
  );
  assert.equal(result.roofStyle, '');
  assert.equal(result.materialCost, 0);
  assert.equal(result.chimneyPresent, false);
  assert.equal(result.recommendation, 'full_replacement');
});

test('inspection contact fallback and measurements are preserved', () => {
  const result = snapshot({
    client: { clientName: 'Roof Owner', primaryEmail: 'owner@example.test', streetAddress: '123 Main St', city: 'Austin' },
    totalSquares: 0, ridgeLength: 12, valleyLength: 0, eaveLength: 30, rakeLength: 20,
  });
  assert.equal(result.customerName, 'Roof Owner');
  assert.equal(result.customerEmail, 'owner@example.test');
  assert.equal(result.propertyAddress, '123 Main St, Austin');
  assert.equal(result.measurements.totalSquares, '0');
  assert.equal(result.measurements.valley, '0');
  assert.equal(result.measurements.eavesRakes, '50');
});

test('file previews use string MIME headers and safely fall back for other Axios header values', async () => {
  const blobInputs = [];
  let contentType;
  const { fetchFileBlob } = evaluate(readSource('features/files/services/files-service.ts'), {
    '@/lib/axios': {
      get: async (url, options) => {
        assert.equal(url, '/files/file-1/preview');
        assert.deepEqual(options, { responseType: 'blob' });
        return { data: new Blob(['preview']), headers: { 'content-type': contentType } };
      },
    },
  }, { window: { URL: { createObjectURL: (blob) => { blobInputs.push(blob); return 'blob:mock-preview'; } } } });
  for (const header of ['application/pdf', ' image/png ', undefined, null, '', ' ', false, true, 123, ['application/pdf'], {}]) {
    contentType = header;
    assert.equal(await fetchFileBlob('file-1'), 'blob:mock-preview');
    const blob = blobInputs.at(-1);
    assert.equal(blob.type, typeof header === 'string' && header.trim() ? header.trim() : 'application/octet-stream');
    assert.equal(await blob.text(), 'preview');
  }
});

for (const page of ['Attendance', 'LeaveRequests']) {
  test(`${page} retains attendance minute totals including explicit zeros`, () => {
    const { toAttendanceRecord } = loadPageFunctions(`pages/employees/${page}.tsx`, ['toAttendanceRecord']);
    for (const minutes of [0, 481]) {
      const result = toAttendanceRecord({
        id: 'attendance-1', employeeId: 'employee-1', employeeName: 'Employee', date: '2026-10-05',
        status: 'present', workHours: 8.02, workMinutes: minutes, overtime: 0.02,
        overtimeMinutes: minutes === 0 ? 0 : 1, breakMinutes: 30, isRemote: false,
        clockInLat: 0, clockInLng: 0,
      });
      assert.equal(result.workMinutes, minutes);
      assert.equal(result.overtimeMinutes, minutes === 0 ? 0 : 1);
      assert.equal(result.breakMinutes, 30);
      assert.equal(result.clockInLat, 0);
      assert.equal(result.clockInLng, 0);
    }
  });
}

test('attendance leave detection keeps regular and missing records distinct', () => {
  const { isLeaveAttendanceRecord } = loadPageFunctions('pages/employees/Attendance.tsx', ['isLeaveAttendanceRecord']);
  assert.equal(isLeaveAttendanceRecord({ status: 'on-leave' }), true);
  for (const record of [null, undefined, { status: 'present' }, { status: 'late' }]) {
    assert.equal(isLeaveAttendanceRecord(record), false);
  }
});

test('generated attendance includes rounded work and overtime minutes for every day', () => {
  const { generateAttendanceRecords, mockEmployees } = evaluate(readSource('components/employees/data.ts'));
  const records = generateAttendanceRecords();
  assert.equal(records.length, mockEmployees.length * 30);
  assert.ok(records.some((record) => record.status === 'weekend'));
  assert.ok(records.some((record) => record.workMinutes > 0));
  for (const record of records) {
    assert.equal(record.workMinutes, Math.round(record.workHours * 60));
    assert.equal(record.overtimeMinutes, Math.round(record.overtime * 60));
  }
});

test('booking selection and bulk cancellation preserve mixed ID types', async () => {
  let bookings = [{ id: 'booking-uuid', status: 'Confirmed' }, { id: 42, status: 'Confirmed' }, { id: '42', status: 'Confirmed' }];
  let selected = [];
  const setSelectedBookings = (next) => { selected = typeof next === 'function' ? next(selected) : next; };
  const { handleSelectAll, handleSelectBooking } = loadPageFunctions('pages/Bookings.tsx', ['handleSelectAll', 'handleSelectBooking'], {
    paginatedBookings: bookings, setSelectedBookings,
  });
  handleSelectAll(true);
  assert.deepEqual(selected, ['booking-uuid', 42, '42']);
  handleSelectBooking('42', false);
  assert.deepEqual(selected, ['booking-uuid', 42]);
  handleSelectBooking('other-uuid', true);
  assert.deepEqual(selected, ['booking-uuid', 42, 'other-uuid']);
  handleSelectBooking('other-uuid', false);
  const cancelled = [];
  const { handleBulkCancel } = loadPageFunctions('pages/Bookings.tsx', ['handleBulkCancel'], {
    selectedBookings: selected, setSelectedBookings,
    setBookings: (update) => { bookings = update(bookings); },
    cancelBooking: async (id) => { cancelled.push(id); }, toast: () => {},
  });
  await handleBulkCancel();
  assert.deepEqual(cancelled, ['booking-uuid', 42]);
  assert.deepEqual(bookings.map((booking) => booking.status), ['Cancelled', 'Cancelled', 'Confirmed']);
  assert.deepEqual(selected, []);
  handleSelectAll(true);
  handleSelectAll(false);
  assert.deepEqual(selected, []);
});

test('contact selection and favorites retain UUID and numeric-looking string IDs', () => {
  let contacts = [{ id: 'contact-uuid', isFavorite: false }, { id: '007', isFavorite: false }];
  let selected = [];
  let favoriteIds = [];
  const { handleSelectAll, handleSelectContact, handleToggleFavorite } = loadPageFunctions(
    'pages/ClientContactList.tsx', ['handleSelectAll', 'handleSelectContact', 'handleToggleFavorite'], {
      paginatedContacts: contacts,
      setSelectedContacts: (next) => { selected = typeof next === 'function' ? next(selected) : next; },
      setContacts: (update) => { contacts = update(contacts); },
      readFavoriteContactIds: () => new Set(favoriteIds),
      writeFavoriteContactIds: (ids) => { favoriteIds = [...ids]; },
    },
  );
  handleSelectAll(true);
  assert.deepEqual(selected, ['contact-uuid', '007']);
  handleSelectContact('007', false);
  assert.deepEqual(selected, ['contact-uuid']);
  handleSelectContact('007', true);
  assert.deepEqual(selected, ['contact-uuid', '007']);
  handleToggleFavorite('007');
  assert.deepEqual(contacts.map((contact) => contact.isFavorite), [false, true]);
  assert.deepEqual(favoriteIds, ['007']);
  handleSelectAll(false);
  assert.deepEqual(selected, []);
});

test('booking dialog renders a disabled, nonempty other-clients select item', () => {
  const stubs = { '@/lib/utils': { cn: (...classes) => classes.filter(Boolean).join(' ') } };
  for (const [module, components] of Object.entries({
    dialog: ['Dialog', 'DialogContent', 'DialogHeader', 'DialogTitle', 'DialogDescription', 'DialogFooter'],
    button: ['Button'], input: ['Input'], label: ['Label'], textarea: ['Textarea'],
    select: ['Select', 'SelectContent', 'SelectItem', 'SelectTrigger', 'SelectValue'],
    popover: ['Popover', 'PopoverContent', 'PopoverTrigger'], calendar: ['Calendar'],
  })) stubs[`@/components/ui/${module}`] = Object.fromEntries(components.map((name) => [name, name]));
  stubs['@/components/forms/FormShell'] = Object.fromEntries(
    ['FormField', 'FormActions', 'FormSecondaryButton', 'FormPrimaryButton', 'FormAside'].map((name) => [name, name]),
  );
  const { AddBookingDialog } = evaluate(readSource('components/booking/AddBookingDialog.tsx'), stubs);
  let renderer;
  try {
    act(() => { renderer = create(React.createElement(AddBookingDialog, { isOpen: true, onOpenChange: () => {}, onBookingCreate: () => {} })); });
    const items = renderer.root.findAllByType('SelectItem');
    assert.equal(items.length, 4);
    for (const item of items) {
      assert.equal(typeof item.props.value, 'string');
      assert.ok(item.props.value.length > 0);
    }
    assert.equal(items.at(-1).props.disabled, true);
    assert.equal('value_disabled' in items.at(-1).props, false);
  } finally {
    if (renderer) act(() => renderer.unmount());
  }
});

const attendanceTime = evaluate(readFileSync(new URL('../../packages/contracts/attendance-time.ts', import.meta.url), 'utf8'));
const employeeUtils = evaluate(readSource('components/employees/utils.ts'), { '@contracts/attendance-time': attendanceTime });
const { getRecordedMonthlySummary } = loadPageFunctions('pages/employees/Attendance.tsx', ['getRecordedMonthlySummary'], {
  attendanceDateKey: attendanceTime.attendanceDateKey,
  getAttendanceDayKey: employeeUtils.getAttendanceDayKey,
});
const emptyAttendanceSummary = {
  totalEmployees: 4, presentCount: 0, absentCount: 12, lateCount: 0, halfDayCount: 0,
  onLeaveCount: 0, totalWorkingDays: 12, averageCheckIn: null, averageWorkHours: 0, overtimeHours: 0,
};

test('empty October 5 attendance does not present weekday/headcount estimates as recorded days or absences', () => {
  const result = getRecordedMonthlySummary(emptyAttendanceSummary, [], undefined, new Date(2026, 9, 5, 12));
  assert.equal(result.totalWorkingDays, 0);
  assert.equal(result.absentCount, 0);
  assert.equal(result.totalEmployees, 4);
  assert.equal(result.averageCheckIn, null);
});

test('monthly summary counts actual employee-days and only distinct explicit absences', () => {
  const now = new Date(2026, 9, 5, 12);
  const summary = { ...emptyAttendanceSummary, presentCount: 1, lateCount: 1, halfDayCount: 1, averageWorkHours: 6, overtimeHours: 2 };
  const record = (employeeId, day, status, month = 9) => ({ employeeId, date: new Date(2026, month, day, 9), status });
  const records = [
    record('a', 1, 'absent'), record('a', 1, 'absent'), record('b', 1, 'absent'),
    record('b', 2, 'absent'), record('b', 2, 'present'),
    record('a', 2, 'absent'), record('a', 2, 'on-leave'),
    record('a', 30, 'absent', 8), record('a', 6, 'absent'),
  ];
  const result = getRecordedMonthlySummary(summary, records, undefined, now, Intl.DateTimeFormat().resolvedOptions().timeZone);
  assert.equal(result.absentCount, 2);
  assert.equal(result.totalWorkingDays, 5);
  assert.equal(result.averageWorkHours, 6);
  assert.equal(result.overtimeHours, 2);
  const personal = getRecordedMonthlySummary({ ...summary, lateCount: 0, halfDayCount: 0 }, records, 'a', now, Intl.DateTimeFormat().resolvedOptions().timeZone);
  assert.equal(personal.absentCount, 1);
  assert.equal(personal.totalWorkingDays, 2);
});

const attendanceStats = evaluate(readSource('components/employees/AttendanceStats.tsx'), {
  '@/components/ui/progress': { Progress: (props) => React.createElement('progress', props) },
  'framer-motion': { motion: { div: ({ children }) => React.createElement('div', null, children) } },
});
const renderedText = (node) => {
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(renderedText).join(' ');
  return node?.children ? node.children.map(renderedText).join(' ') : '';
};

test('empty team monthly card identifies recorded employee-days and does not fabricate a rate', () => {
  let renderer;
  try {
    act(() => { renderer = create(React.createElement(attendanceStats.AttendanceSummaryCard, {
      totalWorkingDays: 0, presentDays: 0, absentDays: 0, lateDays: 0, halfDays: 0,
      averageWorkHours: 0, totalOvertime: 0, isTeamSummary: true,
    })); });
    const text = renderedText(renderer.toJSON());
    assert.match(text, /Month-to-Date Summary/);
    assert.match(text, /No records/);
    assert.match(text, /Recorded Absences/);
    assert.match(text, /Recorded Days\s+0\s+employee-days/);
    assert.doesNotMatch(text, /Working Days|12 employee-days/);
  } finally {
    if (renderer) act(() => renderer.unmount());
  }
});

test('today cards have no fabricated trend or default check-in time and include late arrivals in the rate', () => {
  let renderer;
  try {
    act(() => { renderer = create(React.createElement(attendanceStats.AttendanceStatsCards, {
      presentToday: 1, lateToday: 1, absentToday: 0, onLeaveToday: 0, totalEmployees: 2,
    })); });
    const text = renderedText(renderer.toJSON());
    assert.match(text, /100% attendance rate/);
    assert.doesNotMatch(text, /from yesterday|9:05 AM|5%/);
    const page = readSource('pages/employees/Attendance.tsx');
    assert.doesNotMatch(page, /5% from yesterday|2,27 24,21 44,23|<small><i>0<\/i>/);
    assert.match(page, /checkedInTodayCount\} of \{todaySummary\.totalEmployees\} checked in/);
  } finally {
    if (renderer) act(() => renderer.unmount());
  }
});
