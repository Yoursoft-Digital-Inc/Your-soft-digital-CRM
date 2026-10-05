import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import readiness from './verify-readiness.cjs';

const release = 'a'.repeat(40);
const script = new URL('./activate-backend.sh', import.meta.url).pathname;
for (const body of [{ success: true }, { success: true, services: { database: 'unhealthy' } },
  { success: true, services: { database: 'healthy' }, release: 'b'.repeat(40) }]) {
  test('readiness rejects liveness-only, unavailable DB, or wrong release: ' + JSON.stringify(body), async () => {
    await assert.rejects(readiness.verifyReadiness('https://api.invalid/api/health', release,
      async () => ({ ok: true, json: async () => body }), 1), /readiness/);
  });
}
test('readiness validates both the database and release', async () => {
  await readiness.verifyReadiness('https://api.invalid/api/health', release,
    async () => ({ ok: true, json: async () => ({ success: true, services: { database: 'healthy' }, release }) }), 1);
});
function fixture(t, failure = '') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zodo-activation-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const source = path.join(root, 'source'), live = path.join(root, 'live'), bin = path.join(root, 'bin');
  fs.mkdirSync(bin);
  for (const [dir, dist, value] of [[source, 'dist.next', 'new'], [live, 'dist', 'old']]) {
    fs.mkdirSync(path.join(dir, dist, 'backend/src'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'node_modules/.prisma/client'), { recursive: true });
    fs.writeFileSync(path.join(dir, dist, 'backend/src/server.js'), value);
    fs.writeFileSync(path.join(dir, 'node_modules/.prisma/client/index.js'), value);
    fs.writeFileSync(path.join(dir, '.env'), value, { mode: 0o600 });
  }
  fs.writeFileSync(path.join(bin, 'pm2'), '#!/bin/sh\nif [ "$1" = restart ] && [ "$FAIL_AT" = restart ] && [ ! -e "$ROOT/failed-once" ]; then touch "$ROOT/failed-once"; exit 73; fi\nexit 0\n', { mode: 0o755 });
  fs.writeFileSync(path.join(bin, 'node'), '#!/bin/sh\ncase "$1" in *verify-readiness.cjs) if [ "$FAIL_AT" = health ] && [ -n "$3" ]; then exit 74; fi;; *verify-admin-workspaces.cjs) if [ "$FAIL_AT" = smoke ]; then exit 75; fi;; esac\nexit 0\n', { mode: 0o755 });
  const run = () => spawnSync('bash', [script, source, live, 'https://api.invalid/api/health', release],
    { env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, FAIL_AT: failure, ROOT: root } });
  return { source, live, run };
}
test('activation replaces matching code and dependencies after checks', t => {
  const { live, run } = fixture(t); const result = run(); assert.equal(result.status, 0, result.stderr.toString());
  assert.equal(fs.readFileSync(path.join(live, 'dist/backend/src/server.js'), 'utf8'), 'new');
  assert.equal(fs.readFileSync(path.join(live, 'node_modules/.prisma/client/index.js'), 'utf8'), 'new');
  assert.equal(fs.readFileSync(path.join(live, '.env'), 'utf8'), 'new');
});
for (const failure of ['restart', 'health', 'smoke']) test(`${failure} failure restores matching previous code and dependencies`, t => {
  const { live, run } = fixture(t, failure); assert.notEqual(run().status, 0);
  assert.equal(fs.readFileSync(path.join(live, 'dist/backend/src/server.js'), 'utf8'), 'old');
  assert.equal(fs.readFileSync(path.join(live, 'node_modules/.prisma/client/index.js'), 'utf8'), 'old');
  assert.equal(fs.readFileSync(path.join(live, '.env'), 'utf8'), 'old');
});
test('missing artifacts leave the running installation untouched', t => {
  const { source, live, run } = fixture(t); fs.unlinkSync(path.join(source, 'dist.next/backend/src/server.js'));
  assert.notEqual(run().status, 0); assert.equal(fs.readFileSync(path.join(live, 'dist/backend/src/server.js'), 'utf8'), 'old');
});
