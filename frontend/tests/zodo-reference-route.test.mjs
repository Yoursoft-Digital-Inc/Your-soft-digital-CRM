import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const result = await build({
  entryPoints: [fileURLToPath(new URL('../src/lib/zodo-reference-route.ts', import.meta.url))],
  bundle: true,
  write: false,
  format: 'cjs',
  platform: 'node',
});
const module = { exports: {} };
new Function('module', 'exports', result.outputFiles[0].text)(module, module.exports);
const { usesZodoReferenceDesign } = module.exports;

test('keeps existing dashboard and lead source layouts outside the new design scope', () => {
  for (const route of ['/dashboard', '/leads/sources', '/lead-sources/organic']) {
    assert.equal(usesZodoReferenceDesign(route), false, route);
  }
});

test('enables the new design for Chandan’s Tasks and client pages', () => {
  for (const route of ['/tasks', '/client-list', '/contacts']) {
    assert.equal(usesZodoReferenceDesign(route), true, route);
  }
});
