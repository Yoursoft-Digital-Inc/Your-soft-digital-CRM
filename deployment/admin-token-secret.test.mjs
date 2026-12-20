// The activation smoke test signs a short-lived admin token. It must use the
// same key the API verifies with, or every release is rolled back (run #786).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('verify-admin-workspaces signs with the same admin key as the API config', () => {
  const config = read('backend/src/config/index.ts');
  const script = read('backend/scripts/verify-admin-workspaces.cjs');
  const label = config.match(/createHmac\('sha256', parsed\.data\.JWT_ACCESS_SECRET\)\.update\('([^']+)'\)/);
  assert.ok(label, 'config derives the admin key from JWT_ACCESS_SECRET');
  assert.ok(script.includes(`.update('${label[1]}')`), 'script uses the same derivation label');
  assert.ok(script.includes('process.env.ADMIN_JWT_SECRET'), 'script prefers ADMIN_JWT_SECRET like the config');
  assert.ok(!/ADMIN_JWT_SECRET \|\| process\.env\.JWT_ACCESS_SECRET/.test(script), 'script no longer signs with the CRM secret');
});
