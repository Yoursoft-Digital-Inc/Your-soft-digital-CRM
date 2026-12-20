// Lead CSV/JSON import accepts camelCase, snake_case and spaced headers alike.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const page = readFileSync(new URL('../src/pages/Leads/AllLeads.tsx', import.meta.url), 'utf8');
const key = (value) => value.toLowerCase().replace(/[\s_-]+/g, '');

test('import headers are canonicalised before lookup', () => {
  assert.match(page, /const canonicalImportKey = \(value: string\) => value\.toLowerCase\(\)\.replace\(\/\[\\s_-\]\+\/g, ""\);/);
  assert.match(page, /const headers = rawHeaders\.map\(\(header\) => canonicalImportKey\(header\)\);/);
  for (const header of ['firstName', 'first_name', 'First Name', 'FIRSTNAME']) assert.equal(key(header), 'firstname');
  for (const header of ['potentialValue', 'leadSourceId', 'propertyAddress', 'zipCode']) {
    assert.ok(page.includes(`row["${key(header)}"]`), header);
  }
  assert.doesNotMatch(page, /row\["[^"]*[A-Z _][^"]*"\]/);
});
