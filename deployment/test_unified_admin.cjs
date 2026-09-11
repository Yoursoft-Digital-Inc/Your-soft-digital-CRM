const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { insertOnce, patchConfig, patchRoutes, connectionEnv } = require('./unified_admin_helpers.cjs');

test('fails closed when a live source anchor changes or is duplicated', () => {
  assert.throws(() => insertOnce('other', 'anchor', 'new'));
  assert.throws(() => insertOnce('anchor anchor', 'anchor', 'new'));
});
test('preserves unrelated configuration and is idempotent', () => {
  const before = "  APP_NAME: z.string().default('SaaS CRM'),\n  OTHER: true,\n    jwtExpiry: parsed.data.ADMIN_JWT_EXPIRY,\n";
  const after = patchConfig(before);
  assert.ok(after.includes('  OTHER: true,'));
  assert.equal(patchConfig(after), after);
  assert.equal((after.match(/SALES_ADMIN_API_URL: z/g) || []).length, 1);
});
test('gateway stays after authentication and before protected endpoints', () => {
  const before = "import { adminSystemService } from './admin-system.service';\nrouter.post('/auth/login', login);\nrouter.use(adminAuthenticate);\nrouter.get('/tenants', tenants);\n";
  const after = patchRoutes(before);
  assert.ok(after.indexOf('router.use(adminAuthenticate)') < after.indexOf("router.use('/crm/sales'"));
  assert.equal(patchRoutes(after), after);
  assert.ok(after.includes("router.post('/auth/login', login)"));
});
test('current released config and routes need no further edits', () => {
  for (const [file, patch] of [['config/index.ts', patchConfig], ['modules/super-admin/admin.routes.ts', patchRoutes]]) {
    const source = fs.readFileSync(`${__dirname}/../backend/src/${file}`, 'utf8');
    assert.equal(patch(source), source);
  }
});
test('private env update preserves other values and replaces duplicates', () => {
  const result = connectionEnv('DATABASE_URL="private"\nexport SALES_ADMIN_PASSWORD=old\nSALES_ADMIN_PASSWORD=duplicate\nOTHER=yes\n', 'bridge@example.test', 'new-value');
  assert.ok(result.includes('DATABASE_URL="private"'));
  assert.ok(result.includes('OTHER=yes'));
  assert.equal((result.match(/SALES_ADMIN_PASSWORD=/g) || []).length, 1);
  assert.ok(!result.includes('duplicate'));
});
test('private env update is idempotent', () => {
  const once = connectionEnv('PORT=3001', 'bridge@example.test', 'safe-random-value');
  assert.equal(connectionEnv(once, 'bridge@example.test', 'safe-random-value'), once);
});
