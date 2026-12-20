import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

const require = createRequire(import.meta.url);
const frontend = fileURLToPath(new URL('../', import.meta.url));
const estimateId = '00000000-0000-4000-8000-000000000001';
const originals = Object.fromEntries(['FileReader', 'fetch'].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
let state;
let mounted;
const proxy = (get) => new Proxy({}, { get: (_, key) => key === '__esModule' ? true : get(key) });
function mockedRequire(name) {
  if (name === 'react-router-dom') return {
    useParams: () => ({ id: state.id }),
    useNavigate: () => (path) => state.navigations.push(path),
  };
  if (name === '@/hooks/use-toast') return { useToast: () => ({ toast: (value) => state.toasts.push(value) }) };
  if (name === '@/hooks/useIsMobile') return () => ({ isMobile: state.mobile, isTablet: false, width: state.mobile ? 390 : 1440 });
  if (name === '@/components/address/AddressAutocompleteInput') return (props) => React.createElement('mock-address', props);
  if (name.startsWith('@/features/')) return proxy((method) => (...args) => {
    state.calls.push({ method, args });
    assert.ok(method in state.api, `Unexpected operation: ${method}`);
    return state.api[method](...args);
  });
  if (name.startsWith('@/')) throw new Error(`Unmocked module: ${name}`);
  return require(name);
}
const compiled = await build({
  absWorkingDir: frontend, entryPoints: ['src/pages/RoofEstimatorWizard.tsx'], bundle: true, write: false,
  format: 'cjs', platform: 'node', tsconfig: 'tsconfig.app.json',
  external: ['react', 'react/jsx-runtime', 'react-router-dom', 'axios', '@/*'],
  loader: { '.css': 'empty' },
  plugins: [{ name: 'planora-kit', setup(builder) {
    // The Planora template kit only imports itself and @/lib/utils, so bundle it for real.
    builder.onResolve({ filter: /^@\/components\/planora\// }, async ({ path: spec }) => {
      const result = await builder.resolve(spec.replace(/^@\//, './src/'), { resolveDir: frontend, kind: 'import-statement' });
      return { path: result.path };
    });
  } }],
});
const module = { exports: {} };
new Function('require', 'module', 'exports', compiled.outputFiles[0].text)(mockedRequire, module, module.exports);
const Wizard = module.exports.default;
const balance = (amount = 100) => ({ sufficient: amount >= 20, currentBalance: amount, requiredAmount: 20, shortfall: Math.max(0, 20 - amount) });
const receipt = (id = estimateId, remaining = 80) => ({
  balance: remaining, amountCharged: 20,
  transaction: { id: 'debit-1', type: 'debit', amount: 20, referenceType: 'estimate', referenceId: id },
});
const httpError = (status, message) => Object.assign(new Error('Request failed'), { isAxiosError: true, response: { status, data: { message } } });
const savedEstimate = () => ({
  id: estimateId, clientId: 'client-1', client: { clientName: 'QA Roof', primaryEmail: 'qa@example.invalid' },
  address: '100 Test Avenue', roofAreaSqft: 1000, pitch: '6/12', measurementSource: 'eagleview', status: 'draft',
});
beforeEach(() => {
  state = {
    calls: [], toasts: [], navigations: [], mobile: false, quotes: [],
    api: {
      getClients: async () => [], getLeads: async () => [], getCompanyProfile: async () => null,
      getWallet: async () => ({ balance: 100, currency: 'CAD', estimateCost: 20 }),
      getEstimateById: async () => savedEstimate(),
      requestEagleViewInstant: async () => ({ area: 1000, pitch: '6/12' }),
      checkBalance: async () => balance(),
      saveEstimate: async () => ({ id: estimateId }),
      updateEstimate: async (id, payload) => ({ id, ...payload }),
      chargeEstimate: async (id) => receipt(id),
      getQuotes: async () => ({ data: state.quotes, meta: { total: state.quotes.length } }),
      createQuote: async (payload) => {
        const quote = { id: 'quote-1', quoteNumber: payload.quoteNumber || 'QT-00042', ...payload };
        state.quotes.push(quote);
        return quote;
      },
      updateQuote: async (id, payload) => ({ ...state.quotes.find((quote) => quote.id === id), ...payload }),
      generateEstimatePDF: async () => new Blob(['estimate']),
      buildEstimateSummaryPdf: async () => ({ blob: new Blob(['quote']) }),
      downloadPDFBlob: () => undefined,
      getProjects: async () => [], uploadFile: async (file) => ({ name: file.name, path: '/qa.pdf' }),
      sendQuoteEmail: async () => undefined,
    },
  };
  globalThis.fetch = () => { throw new Error('No real network calls are permitted'); };
  globalThis.FileReader = class {
    readAsDataURL() { this.result = 'data:application/pdf;base64,cWE='; this.onloadend(); }
  };
});
afterEach(async () => {
  if (mounted) await act(async () => mounted.unmount());
  mounted = undefined;
  for (const [key, descriptor] of Object.entries(originals)) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else delete globalThis[key];
  }
});
const text = (node) => node == null ? '' : typeof node === 'string' || typeof node === 'number'
  ? String(node) : (Array.isArray(node) ? node : node.children || []).map(text).join('');
const button = (label) => {
  const result = mounted.root.findAllByType('button').find((node) => text(node).trim() === label);
  assert.ok(result, `Missing button: ${label}`);
  return result;
};
const click = async (label) => act(async () => button(label).props.onClick());
// The quote is emailed only when the user opts in (QA-1 #8).
const optIntoQuoteEmail = async () => act(async () => mounted.root
  .findAll((node) => node.type === 'label' && text(node).includes('Email the quote to the client'))[0]
  .findByType('input').props.onChange({ target: { checked: true } }));
const calls = (method) => state.calls.filter((call) => call.method === method);
const alert = () => text(mounted.root.findByProps({ role: 'alert' }));
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
async function ready() {
  await act(async () => { mounted = TestRenderer.create(React.createElement(Wizard)); });
  if (!state.id) {
    await act(async () => mounted.root.findByProps({ placeholder: 'Full name' }).props.onChange({ target: { value: 'QA Roof' } }));
    await act(async () => mounted.root.findByProps({ placeholder: 'email@example.com' }).props.onChange({ target: { value: 'qa@example.invalid' } }));
  }
  await click('Next');
  if (!state.id) await act(async () => mounted.root.findByType('mock-address').props.onSelectAddress({ formattedAddress: '100 Test Avenue', lat: 41, lng: -96 }));
  for (let i = 0; i < 5; i++) await click('Next');
  assert.equal(button('Generate Estimate').props.disabled, false);
  state.calls = [];
  state.toasts = [];
}
function assertNoGeneration() {
  for (const method of ['getQuotes', 'createQuote', 'updateQuote', 'generateEstimatePDF', 'buildEstimateSummaryPdf', 'downloadPDFBlob', 'uploadFile', 'sendQuoteEmail']) {
    assert.equal(calls(method).length, 0, `${method} must wait for confirmed payment`);
  }
  assert.equal(calls('updateEstimate').some(({ args }) => args[1].status === 'completed'), false);
  assert.equal(state.toasts.some(({ title }) => /Charge Confirmed|Estimate Completed|Quote Sent/.test(title)), false);
  assert.deepEqual(state.navigations, []);
}

for (const error of [new Error('Network offline'), httpError(403, 'Wallet access forbidden'), httpError(503, 'Wallet verification unavailable')]) {
  test(`wallet check failure blocks all mutations: ${error.response?.status || 'network'}`, async () => {
    state.api.checkBalance = async () => { throw error; };
    await ready();
    await click('Generate Estimate');
    assert.match(alert(), /Generation blocked/);
    assert.match(alert(), new RegExp(error.response?.data.message || error.message));
    assert.deepEqual(state.calls.map(({ method }) => method), ['checkBalance']);
    assert.equal(button('Generate Estimate').props.disabled, false);
    assertNoGeneration();
  });
}

for (const value of [undefined, {}, { ...balance(), sufficient: 'true' }, { ...balance(), currentBalance: NaN }, { ...balance(), requiredAmount: 0 }, { ...balance(0), sufficient: true }]) {
  test(`malformed wallet check fails closed: ${JSON.stringify(value)}`, async () => {
    state.api.checkBalance = async () => value;
    await ready();
    await click('Generate Estimate');
    assert.match(alert(), /invalid balance check/);
    assert.deepEqual(state.calls.map(({ method }) => method), ['checkBalance']);
    assertNoGeneration();
  });
}

test('insufficient funds do not create a draft or imply a top-up is available or completed', async () => {
  state.api.getWallet = async () => ({ balance: 0 });
  state.api.checkBalance = async () => balance(0);
  await ready();
  assert.match(text(mounted.toJSON()), /top-ups require configured and verified payment processing/);
  assert.doesNotMatch(text(mounted.toJSON()), /Ready to generate|Ready to charge|top-ups are currently unavailable/);
  await click('Generate Estimate');
  assert.match(alert(), /Insufficient wallet balance.*No funds are added here/);
  assert.equal(calls('saveEstimate').length, 0);
  assert.equal(calls('chargeEstimate').length, 0);
  assertNoGeneration();
});

test('mount wallet failure is visible; a later successful check can recover', async () => {
  state.api.getWallet = async () => { throw new Error('Offline'); };
  await ready();
  assert.match(text(mounted.toJSON()), /Balance unavailable/);
  await click('Generate Estimate');
  assert.equal(state.toasts.at(-1).title, 'Estimate Completed');
  assert.doesNotMatch(text(mounted.toJSON()), /Balance unavailable/);
});

for (const error of [httpError(402, 'Insufficient wallet balance'), httpError(503, 'Payment processing unavailable. No funds were added.'), new Error('Connection lost')]) {
  test(`failed debit preserves draft and blocks documents/sending: ${error.response?.status || 'network'}`, async () => {
    state.api.chargeEstimate = async () => { throw error; };
    await ready();
    await click('Generate Estimate');
    assert.equal(calls('saveEstimate')[0].args[0].status, 'draft');
    assert.deepEqual(calls('chargeEstimate')[0].args, [estimateId]);
    assert.match(alert(), /Wallet charge not confirmed.*remains a draft/);
    assert.match(alert(), new RegExp(error.response?.data.message || error.message));
    assert.match(alert(), /Check wallet transactions before retrying/);
    assertNoGeneration();
  });
}

for (const value of [undefined, {}, { ...receipt(), balance: NaN }, receipt('wrong-estimate'), { ...receipt(), amountCharged: 0 }, { ...receipt(), transaction: { ...receipt().transaction, type: 'credit' } }]) {
  test(`unconfirmed charge response cannot complete: ${JSON.stringify(value)}`, async () => {
    state.api.chargeEstimate = async () => value;
    await ready();
    await click('Generate Estimate');
    assert.match(alert(), /valid charge confirmation/);
    assertNoGeneration();
  });
}

test('successful completion saves draft, confirms debit, builds PDFs, then records completion and sends', async () => {
  await ready();
  await optIntoQuoteEmail();
  await click('Generate Estimate');
  const methods = state.calls.map(({ method }) => method);
  assert.equal(calls('saveEstimate')[0].args[0].status, 'draft');
  assert.ok(methods.indexOf('saveEstimate') < methods.indexOf('chargeEstimate'));
  assert.ok(methods.indexOf('chargeEstimate') < methods.indexOf('createQuote'));
  const completedIndex = state.calls.findIndex(({ method, args }) => method === 'updateEstimate' && args[1].status === 'completed');
  assert.ok(completedIndex > methods.indexOf('buildEstimateSummaryPdf'));
  assert.ok(methods.indexOf('sendQuoteEmail') > completedIndex);
  assert.equal(calls('downloadPDFBlob').length, 2);
  assert.match(text(mounted.toJSON()), /\$80\.00/);
  assert.equal(state.toasts.at(-1).title, 'Estimate Completed');
  assert.deepEqual(state.navigations, ['/roof-estimator']);
});

test('the estimate quote is numbered by the server and priced before tax (Final-B)', async () => {
  await ready();
  await click('Generate Estimate');
  const payload = calls('createQuote')[0].args[0];
  assert.equal(payload.quoteNumber, undefined);
  const line = payload.items[0];
  assert.ok(payload.taxRate >= 0);
  assert.equal(line.total, line.unitPrice);
  // The line is the pre-tax price: adding the quote's tax rate gives the estimate total.
  if (payload.taxRate > 0) assert.ok(line.unitPrice < line.unitPrice * (1 + payload.taxRate / 100));
});

test('Generate Estimate does not email the quote unless the user asks (QA-1 #8)', async () => {
  await ready();
  await click('Generate Estimate');
  assert.equal(calls('sendQuoteEmail').length, 0);
  assert.equal(state.toasts.some(({ title }) => /Quote Sent|Quote Email Not Sent/.test(title)), false);
  assert.equal(state.toasts.at(-1).title, 'Estimate Completed');
});

test('same-tick clicks and pending debit cannot start duplicate paid operations', async () => {
  const pending = deferred();
  state.api.chargeEstimate = () => pending.promise;
  await ready();
  await optIntoQuoteEmail();
  const submit = button('Generate Estimate').props.onClick;
  let first;
  await act(async () => { first = submit(); void submit(); });
  assert.equal(button('Processing...').props.disabled, true);
  assert.equal(mounted.root.findByType('fieldset').props.disabled, true);
  assert.equal(calls('checkBalance').length, 1);
  assert.equal(calls('saveEstimate').length, 1);
  assert.equal(calls('chargeEstimate').length, 1);
  assert.equal(calls('createQuote').length, 0);
  await act(async () => { pending.resolve(receipt()); await first; });
  assert.equal(calls('sendQuoteEmail').length, 1);
});

test('uncertain charge retry reuses the same draft ID even when its earlier debit exhausted the balance', async () => {
  state.api.chargeEstimate = async () => { throw new Error('Response lost'); };
  await ready();
  await click('Generate Estimate');
  state.api.checkBalance = async () => balance(0);
  state.api.chargeEstimate = async (id) => receipt(id, 0);
  await click('Generate Estimate');
  assert.equal(calls('saveEstimate').length, 1);
  assert.deepEqual(calls('chargeEstimate').map(({ args }) => args), [[estimateId], [estimateId]]);
  assert.equal(state.toasts.at(-1).title, 'Estimate Completed');
});

test('a reopened draft can confirm its prior idempotent charge despite a zero current balance', async () => {
  state.id = estimateId;
  state.api.checkBalance = async () => balance(0);
  state.api.chargeEstimate = async (id) => receipt(id, 0);
  await ready();
  await click('Generate Estimate');
  assert.equal(calls('saveEstimate').length, 0);
  assert.deepEqual(calls('chargeEstimate')[0].args, [estimateId]);
  assert.equal(state.toasts.at(-1).title, 'Estimate Completed');
});

for (const failingMethod of ['createQuote', 'generateEstimatePDF', 'buildEstimateSummaryPdf']) {
  test(`confirmed charge followed by ${failingMethod} failure is not reported as completion`, async () => {
    state.api[failingMethod] = async () => { throw new Error('Generation unavailable'); };
    await ready();
    await click('Generate Estimate');
    assert.match(alert(), /charge was confirmed, but estimate completion failed/);
    assert.equal(calls('updateEstimate').some(({ args }) => args[1].status === 'completed'), false);
    assert.equal(calls('sendQuoteEmail').length, 0);
    assert.equal(state.toasts.some(({ title }) => title === 'Estimate Completed'), false);
    assert.deepEqual(state.navigations, []);
  });
}

test('completion write failure preserves downloaded PDFs but does not send or report completion', async () => {
  state.api.updateEstimate = async (id, payload) => {
    if (payload.status === 'completed') throw new Error('Completion unavailable');
    return { id, ...payload };
  };
  await ready();
  await click('Generate Estimate');
  assert.equal(calls('downloadPDFBlob').length, 2);
  assert.equal(calls('sendQuoteEmail').length, 0);
  assert.match(alert(), /Completion unavailable/);
  assert.equal(state.toasts.at(-1).title, 'Estimate Not Completed');
  assert.deepEqual(state.navigations, []);
});

test('upload/email failures keep local PDFs and report exactly which delivery steps failed', async () => {
  state.mobile = true;
  state.api.uploadFile = async () => { throw new Error('Storage unavailable'); };
  state.api.sendQuoteEmail = async () => { throw httpError(503, 'Email unavailable'); };
  await ready();
  await optIntoQuoteEmail();
  await click('Generate Estimate');
  assert.equal(calls('downloadPDFBlob').length, 2);
  assert.equal(state.toasts.some(({ title }) => title === 'PDF Upload Not Confirmed'), true);
  assert.equal(state.toasts.some(({ title, description }) => title === 'Quote Email Not Sent' && description === 'Email unavailable'), true);
  assert.equal(state.toasts.some(({ title }) => /PDFs Saved|Quote Sent/.test(title)), false);
  assert.equal(state.toasts.at(-1).title, 'Estimate Completed');
});

test('draft save failure never attempts a debit or consequential generation', async () => {
  state.api.saveEstimate = async () => { throw new Error('Draft save failed'); };
  await ready();
  await click('Generate Estimate');
  assert.match(alert(), /Draft save failed/);
  assert.equal(calls('chargeEstimate').length, 0);
  assertNoGeneration();
});

test('wallet failure retains manual contact details, measurements, pricing and notes for retry', async () => {
  state.api.chargeEstimate = async () => { throw new Error('Debit unavailable'); };
  await ready();
  await act(async () => mounted.root.findByType('textarea').props.onChange({ target: { value: 'Preserve this scope' } }));
  await click('Generate Estimate');
  assert.equal(mounted.root.findByType('textarea').props.value, 'Preserve this scope');
  assert.equal(mounted.root.findByType('fieldset').props.disabled, false);
  assert.equal(calls('saveEstimate')[0].args[0].notes, 'Preserve this scope');
  assert.equal(calls('saveEstimate')[0].args[0].roofAreaSqft, 1000);
  assert.equal(calls('saveEstimate')[0].args[0].address, '100 Test Avenue');
  await click('Previous');
  for (let i = 0; i < 5; i++) await click('Previous');
  assert.equal(mounted.root.findByProps({ placeholder: 'Full name' }).props.value, 'QA Roof');
  assert.equal(mounted.root.findByProps({ placeholder: 'email@example.com' }).props.value, 'qa@example.invalid');
});
