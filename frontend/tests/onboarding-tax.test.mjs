import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const result = await build({
  absWorkingDir: fileURLToPath(new URL('../', import.meta.url)),
  entryPoints: ['src/lib/invoice-tax.ts'], bundle: true, write: false, format: 'cjs', platform: 'node',
});
const module = { exports: {} };
new Function('require', 'module', 'exports', result.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
const { canadianProvinces, getInvoiceTaxDefaults, getRecordedInvoiceTaxRate } = module.exports;

test('TK-0094 Canadian reference contains labels, not automatic rates', () => {
  assert.equal(canadianProvinces.length, 13);
  for (const [code, taxType] of [['BC', 'GST+PST'], ['QC', 'GST+QST'], ['ON', 'HST'], ['NS', 'HST'], ['AB', 'GST']]) {
    const province = canadianProvinces.find((entry) => entry.code === code);
    assert.equal(province.taxType, taxType);
    assert.equal('gst' in province || 'pst' in province || 'hst' in province, false);
  }
});

test('TK-0094 missing/default taxes remain zero regardless of location', () => {
  assert.deepEqual(getInvoiceTaxDefaults({}), { gst: 0, pst: 0, hst: 0 });
  assert.deepEqual(getInvoiceTaxDefaults({ taxCountry: 'CA', taxRegion: 'BC' }), { gst: 0, pst: 0, hst: 0 });
});

test('TK-0094 invoice defaults retain decimal QST and explicit zero', () => {
  assert.deepEqual(getInvoiceTaxDefaults({ gstRate: 5, pstRate: 9.975, enablePst: true }), { gst: 5, pst: 9.975, hst: 0 });
  assert.deepEqual(getInvoiceTaxDefaults({ gstRate: 0, pstRate: 7, enablePst: false }), { gst: 0, pst: 0, hst: 0 });
});

test('TK-0094 HST invoice defaults never double-charge GST/PST', () => {
  assert.deepEqual(getInvoiceTaxDefaults({ hstRate: 14, gstRate: 5, pstRate: 7, enablePst: true }), { gst: 0, pst: 0, hst: 14 });
});

test('TK-0094 existing invoices retain their recorded aggregate rate, including zero', () => {
  assert.equal(getRecordedInvoiceTaxRate({ taxRate: '7.25', taxAmount: 7.25 }), 7.25);
  assert.equal(getRecordedInvoiceTaxRate({ taxRate: 0, taxAmount: 0 }), 0);
  assert.equal(getRecordedInvoiceTaxRate({ taxRate: null, taxAmount: 0 }), 0);
});

test('TK-0094 missing or invalid historical rates never become a provincial guess', () => {
  assert.equal(getRecordedInvoiceTaxRate({ taxRate: null, taxAmount: 15 }), null);
  assert.equal(getRecordedInvoiceTaxRate({ taxRate: 'not-a-rate', taxAmount: 15 }), null);
  assert.equal(getRecordedInvoiceTaxRate({ taxRate: -1 }), null);
});
