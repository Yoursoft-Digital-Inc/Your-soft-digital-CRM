import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

// QA-1: #73/#14 invoice duplicate + one number generator, #9 gross profit,
// #8 roof estimator emails the quote only when asked.

const frontend = fileURLToPath(new URL('../', import.meta.url));
const stub = new Proxy(function () {}, { get: (_, key) => (key === '__esModule' ? true : stub), apply: () => stub });

async function compile(entry) {
  const result = await build({
    absWorkingDir: frontend, entryPoints: [entry], bundle: true, write: false,
    format: 'cjs', platform: 'node', tsconfig: 'tsconfig.app.json', external: ['@/*'],
  });
  const module = { exports: {} };
  new Function('require', 'module', 'exports', result.outputFiles[0].text)(() => stub, module, module.exports);
  return module.exports;
}

const source = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('duplicate invoice: issued today, same payment term, no client-made number (#73, #14)', async () => {
  const { buildDuplicateInvoicePayload } = await compile('src/features/invoices/services/invoice-service.ts');
  const now = new Date('2026-12-20T12:00:00.000Z');
  const payload = buildDuplicateInvoicePayload({
    clientId: 'client-1',
    invoiceDate: '2026-11-16T00:00:00.000Z',
    dueDate: '2026-12-01T00:00:00.000Z', // a 15-day term, already overdue
    currency: 'CAD', taxRate: 13, discountAmount: 10, notes: 'n',
    items: [{ description: 'Roof', quantity: 2, unitPrice: 10, amount: 20 }],
  }, now);
  assert.equal(payload.invoiceNumber, undefined);
  assert.equal(payload.invoiceDate, now.toISOString());
  assert.equal(payload.dueDate, '2027-01-04T12:00:00.000Z');
  assert.deepEqual(payload.items, [{ description: 'Roof', quantity: 2, unitPrice: 10, amount: 20, sortOrder: 0 }]);

  const noTerm = buildDuplicateInvoicePayload({ clientId: 'c', items: [] }, now);
  assert.equal(noTerm.dueDate, '2027-01-19T12:00:00.000Z');
});

test('invoice pages no longer make their own invoice numbers (#14)', async () => {
  const [detail, list, create, dialog] = await Promise.all([
    source('src/pages/InvoiceDetail.tsx'),
    source('src/pages/Invoice.tsx'),
    source('src/components/invoices/CreateInvoice.tsx'),
    source('src/components/invoices/AddInvoiceDialog.tsx'),
  ]);
  assert.match(detail, /buildDuplicateInvoicePayload\(/);
  assert.match(list, /buildDuplicateInvoicePayload\(/);
  for (const text of [detail, list, create, dialog]) {
    assert.doesNotMatch(text, /invoiceNumber:\s*`INV-/);
    assert.doesNotMatch(text, /slice\(-6\)/);
  }
  assert.match(create, /invoiceNumber: data\.invoiceNumber\.trim\(\) \|\| undefined/);
});

test('gross profit never exceeds the contract value (#9)', async () => {
  const { getGrossProfit, getProfitMargin } = await compile('src/features/projects/roofing-operations.ts');
  // Stored figures from before the contract value was lowered.
  const project = { contractValue: 435308, grossProfit: 441675, profitMargin: 101.5, actualCost: 0 };
  assert.equal(getGrossProfit(project), 435308);
  assert.equal(getGrossProfit({ contractValue: 10000, grossProfit: 12000, actualCost: 2500 }), 7500);
  assert.equal(getProfitMargin({ contractValue: 10000, profitMargin: 120, actualCost: 2500 }), 75);
});

test('Generate Estimate emails the quote only when the user ticks it (#8)', async () => {
  const wizard = await source('src/pages/RoofEstimatorWizard.tsx');
  assert.match(wizard, /const \[emailQuoteToClient, setEmailQuoteToClient\] = useState\(false\)/);
  assert.match(wizard, /if \(emailQuoteToClient\) \{\s*try \{\s*const quotePdfBase64[\s\S]*?sendQuoteEmail\(/);
  assert.match(wizard, /Email the quote to the client/);
});
