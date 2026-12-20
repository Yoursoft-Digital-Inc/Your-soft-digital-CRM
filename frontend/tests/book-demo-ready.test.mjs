// /book-demo showed the loading skeleton forever: it was deferred as a static landing page.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

test('demo-booking routes are not deferred static landing pages', () => {
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const set = app.slice(app.indexOf('const STATIC_LANDING_PATHS = new Set(['), app.indexOf(']);', app.indexOf('const STATIC_LANDING_PATHS')));
  assert.doesNotMatch(set, /"\/book-demo"|"\/roofing\/get-demo"/);
  assert.match(set, /"\/pricing"/);
  assert.match(app, /<Route path="\/book-demo" element=\{<DemoBookingRedirect \/>\} \/>/);
});
