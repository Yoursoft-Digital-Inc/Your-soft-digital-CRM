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
