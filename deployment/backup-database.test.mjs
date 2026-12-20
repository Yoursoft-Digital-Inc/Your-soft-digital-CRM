import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import backup from './backup-database.cjs';

const databaseUrl = 'postgresql://qa:synthetic%23pass@localhost:5432/zodo_qa_backup?schema=public&sslmode=require';
const release = 'a'.repeat(40);
const fixture = t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zodo-backup-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
};
test('connection credentials stay in environment, with explicit URL SSL policy', () => {
  const env = backup.connectionEnvironment(databaseUrl, { PATH: '/bin', PGHOST: 'wrong', PGOPTIONS: 'unsafe', DATABASE_URL: 'secret' });
  assert.equal(env.PGHOST, 'localhost');
  assert.equal(env.PGPASSWORD, 'synthetic#pass');
  assert.equal(env.PGSSLMODE, 'require');
  assert.equal(env.PGOPTIONS, undefined);
  assert.equal(env.DATABASE_URL, undefined);
});
test('backup verifies archive and writes private checksum metadata', t => {
  const directory = fixture(t);
  const calls = [];
  const target = backup.backupDatabase({ databaseUrl, release, directory, run(command, args, options) {
    calls.push({ command, args });
    assert.ok(!args.join(' ').includes('synthetic'));
    if (command === 'pg_dump') fs.writeSync(options.stdio[1], 'PGDMP test fixture');
    return { status: 0 };
  } });
  assert.deepEqual(calls.map(call => call.command), ['pg_dump', 'pg_restore']);
  assert.equal(fs.statSync(directory).mode & 0o777, 0o700);
  assert.equal(fs.statSync(target).mode & 0o777, 0o600);
  const manifest = JSON.parse(fs.readFileSync(`${target}.json`));
  assert.equal(manifest.release, release);
  assert.equal(manifest.sha256.length, 64);
  assert.equal(manifest.bytes, 18);
});
for (const failAt of ['pg_dump', 'pg_restore']) test(`${failAt} failure removes incomplete backup and fails closed`, t => {
  const directory = fixture(t);
  assert.throws(() => backup.backupDatabase({ databaseUrl, release, directory, run(command, args, options) {
    if (command === 'pg_dump') fs.writeSync(options.stdio[1], 'PGDMP');
    return { status: command === failAt ? 1 : 0, stderr: 'private provider detail' };
  } }), /Migration was not started/);
  assert.deepEqual(fs.readdirSync(directory), []);
});
test('invalid release, URL and symbolic-link destination are rejected', t => {
  const directory = fixture(t);
  assert.throws(() => backup.backupDatabase({ databaseUrl, release: 'main', directory }), /full release/);
  assert.throws(() => backup.connectionEnvironment('https://example.com/db'), /PostgreSQL/);
  const link = path.join(directory, 'link');
  fs.symlinkSync(directory, link);
  assert.throws(() => backup.backupDatabase({ databaseUrl, release, directory: link }), /symbolic link/);
});

// Final-A #138: retention pruning and optional off-server copy.
const makeBackup = (directory, name, ageDays, now) => {
  const file = path.join(directory, name);
  fs.writeFileSync(file, 'PGDMP');
  fs.writeFileSync(`${file}.json`, '{}');
  const time = new Date(now - ageDays * 86400000);
  fs.utimesSync(file, time, time);
  return file;
};
test('pruning removes backups older than the retention window and keeps the newest and unrelated files', t => {
  const directory = fixture(t);
  const now = Date.UTC(2026, 11, 20);
  const fresh = makeBackup(directory, '2026-12-19T10-00-00-000Z-aaaaaaaaaaaa.dump', 1, now);
  const old = makeBackup(directory, '2026-11-01T10-00-00-000Z-bbbbbbbbbbbb.dump', 49, now);
  fs.writeFileSync(path.join(directory, 'manual-before-upgrade.dump'), 'keep');
  assert.deepEqual(backup.pruneBackups({ directory, days: 14, now }), [path.basename(old)]);
  assert.ok(fs.existsSync(fresh) && fs.existsSync(`${fresh}.json`));
  assert.ok(!fs.existsSync(old) && !fs.existsSync(`${old}.json`));
  assert.ok(fs.existsSync(path.join(directory, 'manual-before-upgrade.dump')));
});
test('pruning never deletes the only (newest) backup, however old', t => {
  const directory = fixture(t);
  const now = Date.UTC(2026, 11, 20);
  const only = makeBackup(directory, '2026-01-01T10-00-00-000Z-cccccccccccc.dump', 350, now);
  assert.deepEqual(backup.pruneBackups({ directory, days: 7, now }), []);
  assert.ok(fs.existsSync(only));
});
test('retention days come from the environment with a safe default', () => {
  assert.equal(backup.retentionDays(undefined), backup.DEFAULT_RETENTION_DAYS);
  assert.equal(backup.retentionDays('30'), 30);
  for (const bad of ['0', '-1', '1.5', 'abc']) assert.throws(() => backup.retentionDays(bad), /RETENTION_DAYS/);
});
test('off-server copy is skipped without a remote and uploads dump and manifest with rclone', () => {
  const calls = [];
  const run = (command, args) => { calls.push([command, ...args]); return { status: 0 }; };
  assert.deepEqual(backup.copyOffServer({ target: '/b/x.dump', remote: undefined, run }), { skipped: true });
  assert.equal(calls.length, 0);
  assert.deepEqual(backup.copyOffServer({ target: '/b/x.dump', remote: 'offsite:zodo-backups', run }), { skipped: false, ok: true });
  assert.deepEqual(calls, [
    ['rclone', 'copyto', '--no-traverse', '/b/x.dump', 'offsite:zodo-backups/x.dump'],
    ['rclone', 'copyto', '--no-traverse', '/b/x.dump.json', 'offsite:zodo-backups/x.dump.json'],
  ]);
  assert.deepEqual(backup.copyOffServer({ target: '/b/x.dump', remote: 'offsite:', run: () => ({ status: 1 }) }), { skipped: false, ok: false });
  assert.throws(() => backup.copyOffServer({ target: '/b/x.dump', remote: '/tmp/local path', run }), /rclone remote/);
});
