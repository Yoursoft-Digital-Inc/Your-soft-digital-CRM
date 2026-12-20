// Final-A #128 / #130: public pages carry customer copy, not internal notes; FAQ matches the 10% yearly saving.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('/ai-estimator and related pages have no internal copywriting notes', () => {
  const pages = ['src/pages/AIEstimatorPage.tsx', 'src/components/site/LeadCaptureForm.tsx', 'src/pages/ContactPage.tsx', 'src/data/compareContent.ts'].map(read).join('\n');
  assert.doesNotMatch(pages, /estimator story|Time-saved story|Capture intent/i);
});

test('/about describes ZODO for roofing, not a generic agency', () => {
  const about = read('public/landing/about-us.html');
  assert.doesNotMatch(about, /mid-sized businesses|software development company|next big thing|powerful digital products/i);
  assert.match(about, /ZODO helps roofing businesses/);
  assert.match(about, /ZODO - Roofing CRM/);
});

test('pricing FAQ states the 10% yearly saving shown on the plans', () => {
  const pricing = read('public/landing/pricing.html');
  assert.doesNotMatch(pricing, /20% discount/);
  assert.match(pricing, /Yearly billing saves about 10%/);
  assert.match(pricing, /data-monthly="149" data-yearly="1609"/);
});
