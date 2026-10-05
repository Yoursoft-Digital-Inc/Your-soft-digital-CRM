import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

const require = createRequire(import.meta.url);
const result = await build({
  absWorkingDir: fileURLToPath(new URL('../', import.meta.url)),
  entryPoints: ['src/components/employees/StatsCards.tsx'],
  bundle: true, write: false, format: 'cjs', platform: 'node', target: 'node20',
  tsconfig: 'tsconfig.app.json', external: ['react', 'react/jsx-runtime'],
  plugins: [{ name: 'static-motion', setup(builder) {
    builder.onResolve({ filter: /^framer-motion$/ }, () => ({ path: 'motion', namespace: 'mock' }));
    builder.onLoad({ filter: /.*/, namespace: 'mock' }, () => ({
      contents: 'export const motion = { div: "div" };', loader: 'js',
    }));
  } }],
});
const module = { exports: {} };
new Function('require', 'module', 'exports', result.outputFiles[0].text)(require, module, module.exports);
const { DepartmentStats } = module.exports;

for (const [totalBudget, expected] of [
  [0, '$0'],
  [0.01, '$0.01'],
  [250, '$250'],
  [999.99, '$999.99'],
  [1000, '$1K'],
  [25000, '$25K'],
  [125500, '$125.5K'],
  [1000000, '$1M'],
  [1250000, '$1.25M'],
]) {
  test(`department total budget ${totalBudget} displays ${expected} in CAD`, async () => {
    let renderer;
    try {
      await act(async () => {
        renderer = TestRenderer.create(React.createElement(DepartmentStats, {
          totalDepartments: 2, totalEmployees: 7, totalBudget, activeManagers: 1,
        }));
      });
      const title = renderer.root.findAllByType('p').find(node => node.children.join('') === 'Total Budget');
      assert.deepEqual(title.parent.findAllByType('p').map(node => node.children.join('')), [
        'Total Budget', expected, 'CAD',
      ]);
      const values = renderer.root.findAllByType('p').map(node => node.children.join(''));
      assert.ok(values.includes('2') && values.includes('7') && values.includes('1'));
    } finally {
      if (renderer) await act(async () => renderer.unmount());
    }
  });
}
