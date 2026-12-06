import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { build } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const require = createRequire(import.meta.url);
let query = '';
const result = await build({
  absWorkingDir: fileURLToPath(new URL('../', import.meta.url)),
  entryPoints: ['src/pages/PaymentResult.tsx'], bundle: true, write: false,
  tsconfig: 'tsconfig.app.json',
  format: 'cjs', platform: 'node', external: ['react', 'react/jsx-runtime', 'react-router-dom'],
});
const module = { exports: {} };
new Function('require', 'module', 'exports', result.outputFiles[0].text)(name => name === 'react-router-dom' ? {
  useSearchParams: () => [new URLSearchParams(query)],
  Link: ({ to, children, ...props }) => React.createElement('a', { href: to, ...props }, children),
} : require(name), module, module.exports);

for (const value of ['', 'checkout=returned', 'checkout=paid', 'checkout=success']) {
  test(`payment return ${value || 'without query'} never claims successful settlement`, () => {
    query = value;
    const html = renderToStaticMarkup(React.createElement(module.exports.default));
    assert.match(html, /does not confirm that a payment succeeded/);
    assert.doesNotMatch(html, /Payment successful|Payment received|Paid in full|href="\/login"/);
  });
}
test('cancelled checkout has a retry path without claiming no charge can exist', () => {
  query = 'checkout=cancelled';
  const html = renderToStaticMarkup(React.createElement(module.exports.default));
  assert.match(html, /Checkout cancelled/);
  assert.match(html, /payment link in your invoice email/);
  assert.match(html, /unsure whether you were charged/);
});
test('payment return is a public route and survives the Nginx real-404 guard', async () => {
  const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const nginx = await readFile(new URL('../../deployment/nginx/zodo-spa-routes.conf', import.meta.url), 'utf8');
  assert.match(app, /const PUBLIC_SITE_PATHS = new Set\(\[[\s\S]*?"\/payment-result"/);
  assert.match(app, /<Route path="\/payment-result" element=\{<PaymentResultPage \/>\} \/>/);
  assert.ok(nginx.includes('~^/payment-result/?$ 1;'));
});
