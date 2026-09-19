import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import React from 'react';
import TestRenderer from 'react-test-renderer';

const result = await build({
  absWorkingDir: fileURLToPath(new URL('../', import.meta.url)),
  entryPoints: ['src/components/billing/BillingPlanSelectionNotice.tsx'],
  bundle: true, write: false, format: 'cjs', platform: 'node', tsconfig: 'tsconfig.app.json',
  external: ['react', 'react/jsx-runtime'],
});
const module = { exports: {} };
new Function('require', 'module', 'exports', result.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
const { BillingPlanSelectionNotice } = module.exports;

test('TK-0099 notice distinguishes current subscription from onboarding without billing controls', () => {
  const view = TestRenderer.create(React.createElement(BillingPlanSelectionNotice, {
    billing: { name: 'Starter', key: 'STARTER', hasPlanMismatch: true, onboardingPlan: { name: 'Enterprise', key: 'ENTERPRISE', monthlyRate: 399 } },
  }));
  const copy = view.root.findAllByType('p').map((node) => node.children.join('')).join(' ');
  assert.match(copy, /Current subscription: Starter/);
  assert.match(copy, /Onboarding selection: Enterprise \(\$399\/month catalog price\)/);
  assert.match(copy, /has not changed your subscription or charges/);
  assert.equal(view.root.findAllByType('button').length, 0);
  view.unmount();
});

test('TK-0099 matching or older API responses do not invent a pending selection', () => {
  for (const billing of [{}, { hasPlanMismatch: false }, { hasPlanMismatch: true, onboardingPlan: null }]) {
    const view = TestRenderer.create(React.createElement(BillingPlanSelectionNotice, { billing }));
    assert.equal(view.toJSON(), null);
    view.unmount();
  }
});

test('TK-0099 stale renewal warning does not claim a charge is due or scheduled', () => {
  const view = TestRenderer.create(React.createElement(BillingPlanSelectionNotice, { billing: { renewalScheduleStatus: 'stale' } }));
  const copy = view.root.findByType('p').children.join('');
  assert.match(copy, /recorded renewal date is in the past/);
  assert.match(copy, /No future renewal is confirmed/);
  view.unmount();
});
