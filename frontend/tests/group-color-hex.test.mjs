// Client group colours are saved as hex, and legacy CSS-variable values are read as hex.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const page = readFileSync(new URL('../src/pages/ClientGroups.tsx', import.meta.url), 'utf8');

test('palette and saved colours are hex', () => {
  const palette = page.slice(page.indexOf('{ id: "blue"'), page.indexOf('{ id: "gray"') + 80);
  assert.doesNotMatch(palette, /var\(--/);
  assert.equal((page.match(/color: toGroupHexColor\(data\.color\),/g) || []).length, 2);
  assert.match(page, /color: toGroupHexColor\(g\.color\),/);
});

test('toGroupHexColor maps legacy values', () => {
  const start = page.indexOf('const DEFAULT_GROUP_COLOR');
  const end = page.indexOf('};', page.indexOf('export const toGroupHexColor')) + 2;
  const js = page.slice(start, end).replace(/: Record<string, string>/, '').replace(/export const/, 'const').replace(/\(color\?: string \| null\): string/, '(color)');
  const toHex = new Function(`${js}; return toGroupHexColor;`)();
  assert.equal(toHex('hsl(var(--info-ink))'), '#3B82F6');
  assert.equal(toHex('#22c55e'), '#22C55E');
  assert.equal(toHex('var(--whatever)'), '#3B82F6');
  assert.equal(toHex(null), '#3B82F6');
});
