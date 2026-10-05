import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const source = readFileSync(new URL('../src/pages/Leads/lead-search.ts', import.meta.url), 'utf8');
const mod = { exports: {} };
new Function('module', 'exports', ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(mod, mod.exports);
const { matchesLeadSearch } = mod.exports;
const lead = { firstName: 'QA', lastName: 'Roof Audit', email: 'qa.roof@example.invalid', phone: '+14165550123' };

test('Search matches a full name, case and normalized whitespace', () => {
  assert.equal(matchesLeadSearch(lead, '  qa   ROOF Audit '), true);
  assert.equal(matchesLeadSearch(lead, 'Roof'), true);
});
test('Search handles optional fields, email, phone and empty filters', () => {
  assert.equal(matchesLeadSearch(lead, 'example.invalid'), true);
  assert.equal(matchesLeadSearch(lead, '4165550123'), true);
  assert.equal(matchesLeadSearch(lead, 'missing customer'), false);
  assert.equal(matchesLeadSearch({}, 'something'), false);
  assert.equal(matchesLeadSearch({}, ' '), true);
});
test('Production lead metrics never supply fabricated growth or sparkline data', () => {
  const page = readFileSync(new URL('../src/pages/Leads/AllLeads.tsx', import.meta.url), 'utf8');
  const cards = page.slice(page.indexOf('{/* Stats Cards */}'), page.indexOf('className="all-leads-workspace-grid"'));
  assert.doesNotMatch(cards, /change:\s*\d|sparklineData:\s*\[/);
  assert.doesNotMatch(page, /aria-label="Open profile">DA<\/Link>/);
});
