// Final-A #87: leading icons must not cover placeholders in .zf-scope dialogs (Add Lead, Add Contact).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const css = readFileSync(new URL('../src/styles/zform-system.css', import.meta.url), 'utf8');

test('icon gutter rules come after the standardizer padding and match its specificity', () => {
  const standardizer = css.indexOf('padding: 0 14px;');
  const gutter = css.indexOf('.zf-scope .relative > input.pl-10:not([type="checkbox"]):not([type="radio"]) { padding-left: 2.5rem; }');
  assert.ok(standardizer > 0 && gutter > standardizer);
  for (const n of [7, 8, 9, 11, 12]) assert.match(css, new RegExp(`\\.zf-scope \\.relative > input\\.pl-${n}:not`));
});

test('Add Lead and Add Contact icon inputs use pl-10 inside a relative wrapper', () => {
  const leads = readFileSync(new URL('../src/pages/Leads/AllLeads.tsx', import.meta.url), 'utf8');
  const contacts = readFileSync(new URL('../src/pages/ClientContactList.tsx', import.meta.url), 'utf8');
  for (const placeholder of ['enterprise, priority, tech', 'VP of Sales', 'https://company.com']) {
    assert.match(leads, new RegExp(`<div className="relative">\\s*<\\w+ size=\\{16\\}[^>]*/>\\s*<Input[\\s\\S]{0,200}placeholder="${placeholder.replace(/[.]/g, '\\.')}"[\\s\\S]{0,120}pl-10`));
  }
  assert.match(contacts, /placeholder="John Doe"[\s\S]{0,60}className=\{cn\(\s*"h-11 pl-10/);
});
