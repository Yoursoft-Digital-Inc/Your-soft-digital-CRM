import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { decide, BASELINE } = require('./check-migration-baseline.cjs');

test('fresh databases pass', () => {
  assert.equal(decide(null).ok, true);
  assert.equal(decide([]).ok, true);
});

test('old history without the baseline stops the release', () => {
  const result = decide([{ migration_name: '20260204165600_init' }]);
  assert.equal(result.ok, false);
  assert.match(result.reason, /MIGRATIONS\.md/);
});

test('a switched database passes', () => {
  assert.equal(decide([{ migration_name: '20260204165600_init' }, { migration_name: BASELINE }]).ok, true);
});

test('the baseline is the only active migration and the old history is archived', () => {
  const dir = new URL('../backend/prisma/migrations/', import.meta.url);
  const active = fs.readdirSync(dir).filter((name) => name !== 'migration_lock.toml').sort();
  assert.equal(active[0], BASELINE, 'the baseline runs first');
  assert.ok(active.slice(1).every((name) => /^\d{14}_/.test(name) && !fs.existsSync(new URL(`../backend/prisma/migrations-archive/${name}`, import.meta.url))));
  assert.ok(fs.readdirSync(new URL('../backend/prisma/migrations-archive/', import.meta.url)).includes('20260204165600_init'));
});

test('the release checks the baseline right before migrating', () => {
  const workflow = fs.readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');
  const check = workflow.indexOf('node "$BUILD_DIR/deployment/check-migration-baseline.cjs"');
  assert.ok(check > workflow.indexOf('node deployment/backup-database.cjs'));
  assert.ok(check < workflow.indexOf('npx prisma migrate deploy'));
});
