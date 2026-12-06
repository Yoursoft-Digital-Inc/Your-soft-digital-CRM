import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Controller, FormProvider } from 'react-hook-form';
import ts from 'typescript';

const require = createRequire(import.meta.url);
let mobile = false;
let mounted;
const originalFetch = globalThis.fetch;
const components = new Map();
function ui(name) {
  if (name === 'Form') return FormProvider;
  if (name === 'FormField') return Controller;
  if (!components.has(name)) {
    const tags = { Button: 'button', Input: 'input', Textarea: 'textarea' };
    components.set(name, React.forwardRef(({ children, ...props }, ref) => {
      if (name === 'Dialog' && !props.open) return null;
      return React.createElement(tags[name] || `mock-${name}`, { ...props, ref }, children);
    }));
  }
  return components.get(name);
}
const source = readFileSync(new URL('../src/components/employees/AddLeaveRequestDialog.tsx', import.meta.url), 'utf8');
const code = ts.transpileModule(source, { compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
} }).outputText;
const module = { exports: {} };
new Function('require', 'module', 'exports', code)(name => {
  if (name.startsWith('@/components/ui/')) return new Proxy({}, { get: (_, key) => key === '__esModule' ? true : ui(key) });
  if (name === '@/hooks/useIsMobile') return { useIsMobile: () => ({ isMobile: mobile }) };
  if (name === './utils') return { getLeaveTypeConfig: type => ({ label: type, icon: '' }) };
  if (name.startsWith('@/')) throw new Error(`Unmocked module: ${name}`);
  return require(name);
}, module, module.exports);
const { AddLeaveRequestDialog } = module.exports;
const text = node => typeof node === 'string' ? node : (node?.children || []).map(text).join(' ');

beforeEach(() => {
  mobile = false;
  globalThis.fetch = () => { throw new Error('Network is forbidden in leave dialog tests'); };
});
afterEach(async () => {
  if (mounted) await act(async () => mounted.unmount());
  mounted = undefined;
  globalThis.fetch = originalFetch;
});
async function mount(props = {}) {
  const submissions = [], openChanges = [];
  await act(async () => {
    mounted = TestRenderer.create(React.createElement(AddLeaveRequestDialog, {
      open: true, leaveBalances: [], onSubmit: value => submissions.push(value),
      onOpenChange: value => openChanges.push(value), ...props,
    }));
  });
  return { submissions, openChanges };
}
async function change(name, value) {
  const field = mounted.root.findAll(node => typeof node.type === 'string' && node.props.name === name)[0];
  assert.ok(field, `Missing field ${name}`);
  await act(async () => field.props.onChange({ target: { name, value } }));
}
async function submit() {
  await act(async () => mounted.root.findByType('form').props.onSubmit({ preventDefault() {}, persist() {} }));
}

for (const isMobile of [false, true]) {
  test(`${isMobile ? 'mobile' : 'desktop'} leave form does not advertise unsupported document uploads`, async () => {
    mobile = isMobile;
    await mount();
    assert.doesNotMatch(text(mounted.toJSON()), /drag and drop|supporting documents|PDF, DOC|5MB/i);
    assert.equal(mounted.root.findAll(node => typeof node.type === 'string' && (
      node.props.type === 'file' || node.props.onDrop || node.props.onDragOver
    )).length, 0);
    assert.equal(mounted.root.findAll(node => typeof node.type === 'string' && /border-dashed|cursor-pointer/.test(node.props.className || '')).length, 0);
    assert.equal(mounted.root.findAllByType('input').filter(node => node.props.type === 'date').length, 2);
    assert.equal(mounted.root.findAllByType('textarea').length, 1);
  });
}

test('leave request submits the existing JSON fields without attachment data', async () => {
  const { submissions, openChanges } = await mount();
  await change('startDate', '2027-01-04');
  await change('endDate', '2027-01-05');
  await change('reason', 'Synthetic leave request for QA');
  await submit();
  assert.deepEqual(submissions, [{
    leaveType: 'annual', startDate: '2027-01-04', endDate: '2027-01-05', reason: 'Synthetic leave request for QA',
  }]);
  assert.deepEqual(openChanges, [false]);
});

test('cancel closes the dialog without submitting a request', async () => {
  const { submissions, openChanges } = await mount();
  const cancel = mounted.root.findAllByType('button').find(node => text(node) === 'Cancel');
  await act(async () => cancel.props.onClick());
  assert.deepEqual(submissions, []);
  assert.deepEqual(openChanges, [false]);
});
