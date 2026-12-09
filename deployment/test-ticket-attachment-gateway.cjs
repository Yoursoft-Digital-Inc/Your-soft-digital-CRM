'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const publisher = require('./publish-ticket-attachment-gateway.cjs');
const repo = path.resolve(__dirname, '..');
const release = '1111111111111111111111111111111111111111-1-1';
const source = cp.execFileSync('git', ['show', `${publisher.BASE_COMMIT}:backend/${publisher.FILES[0].relative}`], { cwd: repo });
const ts = require(path.join(repo, 'backend/node_modules/typescript'));
const js = ts.transpileModule(source.toString(), { fileName: 'admin-sales-gateway.ts', compilerOptions: {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true,
} }).outputText + '//# sourceMappingURL=admin-sales-gateway.js.map';
function fixture(t) {
  // realpath handles macOS /var -> /private/var without weakening production guards.
  const temp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'gateway-test-')));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const root = path.join(temp, 'backend'); const stage = path.join(temp, 'stage');
  publisher.packageArtifacts(repo, stage, release.slice(0, 40));
  for (const [i, file] of publisher.FILES.entries()) {
    const target = path.join(root, file.relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, i === 0 ? source : js, { mode: 0o640 });
  }
  const protectedFiles = ['.env', 'package.json', 'uploads/tenant/file.pdf', 'dist/another.js', 'src/config/index.ts'];
  for (const file of protectedFiles) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), 'unchanged');
  }
  const calls = { restart: 0, health: 0, verify: 0, preflight: 0 };
  const context = { root, stage, release, backups: path.join(temp, 'backups'), publisher: require.resolve('./publish-ticket-attachment-gateway.cjs'),
    preflight: async () => { calls.preflight++; }, restart: async () => { calls.restart++; },
    health: async () => { calls.health++; }, verify: async () => { calls.verify++; return { readChecks: 8, attachmentChecks: 1 }; } };
  const originals = publisher.FILES.map(file => fs.readFileSync(path.join(root, file.relative)));
  return { context, calls, originals, target: i => path.join(root, publisher.FILES[i].relative),
    assertOriginal: () => publisher.FILES.forEach((_, i) => assert.deepEqual(fs.readFileSync(path.join(root, publisher.FILES[i].relative)), originals[i])),
    assertProtected: () => protectedFiles.forEach(file => assert.equal(fs.readFileSync(path.join(root, file), 'utf8'), 'unchanged')) };
}
test('only two reviewed files publish, preserve metadata and leave every other path unchanged', async t => {
  const f = fixture(t); const stats = publisher.FILES.map((_, i) => fs.statSync(f.target(i)));
  assert.deepEqual(await publisher.publish(f.context), { files: 2, readChecks: 8, attachmentChecks: 1 });
  publisher.FILES.forEach((file, i) => {
    assert.equal(publisher.digest(fs.readFileSync(f.target(i))), file.after);
    const after = fs.statSync(f.target(i));
    assert.deepEqual([after.mode, after.uid, after.gid], [stats[i].mode, stats[i].uid, stats[i].gid]);
  });
  assert.deepEqual(f.calls, { restart: 1, health: 1, verify: 1, preflight: 1 });
  f.assertProtected();
  assert.equal(fs.statSync(path.join(f.context.backups, release)).mode & 0o777, 0o700);
  await publisher.restore(f.context, path.join(f.context.backups, release));
  f.assertOriginal(); f.assertProtected();
});
for (const index of [0, 1]) test(`unexpected live ${index === 0 ? 'source' : 'compiled module'} fails before backup or writes`, async t => {
  const f = fixture(t); fs.appendFileSync(f.target(index), '\n// unrelated change');
  const modified = fs.readFileSync(f.target(index));
  await assert.rejects(publisher.publish(f.context), /LIVE_BASELINE_MISMATCH/);
  assert.deepEqual(fs.readFileSync(f.target(index)), modified);
  assert.equal(f.calls.restart, 0); assert.equal(fs.existsSync(f.context.backups), false); f.assertProtected();
});
test('staged module corruption and wrong commit fail closed', async t => {
  const f = fixture(t); fs.appendFileSync(path.join(f.context.stage, 'gateway.js'), '\n// altered');
  await assert.rejects(publisher.publish(f.context), /ARTIFACT_HASH_MISMATCH/);
  fs.writeFileSync(path.join(f.context.stage, 'manifest.json'), JSON.stringify({ commit: 'wrong' }));
  await assert.rejects(publisher.publish(f.context), /PACKAGE_IDENTITY_MISMATCH/);
  f.assertOriginal(); assert.equal(f.calls.restart, 0);
});
test('symlinked live file is rejected', async t => {
  const f = fixture(t); const original = `${f.target(0)}.original`;
  fs.renameSync(f.target(0), original); fs.symlinkSync(original, f.target(0));
  await assert.rejects(publisher.publish(f.context), /NON_REGULAR_FILE/);
  assert.equal(f.calls.restart, 0); assert.deepEqual(fs.readFileSync(original), source);
});
test('a preflight failure leaves live files untouched', async t => {
  const f = fixture(t); f.context.preflight = async () => { throw new Error('no admin'); };
  await assert.rejects(publisher.publish(f.context), /no admin/);
  f.assertOriginal(); assert.equal(f.calls.restart, 0); assert.equal(fs.existsSync(f.context.backups), false);
});
test('drift after preflight is rejected without overwriting the newer code', async t => {
  const f = fixture(t); f.context.preflight = async () => { fs.appendFileSync(f.target(0), '\n// newer'); };
  await assert.rejects(publisher.publish(f.context), /ROLLBACK_WOULD_OVERWRITE_NEWER_CHANGE/);
  assert.match(fs.readFileSync(f.target(0), 'utf8'), /newer/); assert.equal(f.calls.restart, 0);
});
test('failure on second atomic replacement restores both original files and restarts', async t => {
  const f = fixture(t); let writes = 0;
  f.context.write = (...args) => { if (++writes === 2) throw new Error('disk full'); publisher.atomic(...args); };
  await assert.rejects(publisher.publish(f.context), /PUBLISH_FAILED_ORIGINAL_FILES_RESTORED/);
  f.assertOriginal(); f.assertProtected(); assert.equal(f.calls.restart, 1); assert.equal(f.calls.health, 1);
});
for (const step of ['restart', 'health', 'verify']) test(`${step} failure restores byte-identical source and compiled module`, async t => {
  const f = fixture(t); let calls = 0; const original = f.context[step];
  f.context[step] = async () => { if (++calls === 1) throw new Error('injected'); return original(); };
  await assert.rejects(publisher.publish(f.context), /PUBLISH_FAILED_ORIGINAL_FILES_RESTORED/);
  f.assertOriginal(); f.assertProtected();
});
test('rollback refuses corrupted recovery bytes before restoring either file', async t => {
  const f = fixture(t); await publisher.publish(f.context);
  const backup = path.join(f.context.backups, release);
  fs.appendFileSync(path.join(backup, 'gateway.js.before'), 'corrupt');
  await assert.rejects(publisher.restore(f.context, backup), /BACKUP_HASH_MISMATCH/);
  for (const file of publisher.FILES) assert.equal(publisher.digest(fs.readFileSync(path.join(f.context.root, file.relative))), file.after);
});
test('rollback refuses to overwrite a later deployment', async t => {
  const f = fixture(t); await publisher.publish(f.context);
  fs.appendFileSync(f.target(1), '// later deployment');
  await assert.rejects(publisher.restore(f.context, path.join(f.context.backups, release)), /ROLLBACK_WOULD_OVERWRITE_NEWER_CHANGE/);
  assert.equal(publisher.digest(fs.readFileSync(f.target(0))), publisher.FILES[0].after);
});
test('rollback restart failure is explicit; code is still restored', async t => {
  const f = fixture(t); f.context.restart = async () => { throw new Error('pm2 unavailable'); };
  await assert.rejects(publisher.publish(f.context), /PUBLISH_FAILED_ROLLBACK_FAILED_OPERATOR_RECOVERY_REQUIRED/);
  f.assertOriginal();
});
test('existing backup is never overwritten by a retry', async t => {
  const f = fixture(t); await publisher.publish(f.context); await publisher.restore(f.context, path.join(f.context.backups, release));
  const saved = fs.readFileSync(path.join(f.context.backups, release, 'backup.json'));
  await assert.rejects(publisher.publish(f.context), /EEXIST/);
  assert.deepEqual(fs.readFileSync(path.join(f.context.backups, release, 'backup.json')), saved); f.assertOriginal();
});
test('normalization permits only the expected final source map directive', () => {
  assert.equal(publisher.normalizeJs('code\n//# sourceMappingURL=admin-sales-gateway.js.map'), 'code\n');
  assert.equal(publisher.normalizeJs('code\n//# sourceMappingURL=elsewhere.js.map'), 'code\n//# sourceMappingURL=elsewhere.js.map');
  assert.equal(publisher.normalizeJs('code\n//# sourceMappingURL=admin-sales-gateway.js.map\nmalicious'), 'code\n//# sourceMappingURL=admin-sales-gateway.js.map\nmalicious');
});
test('recovery permits an errored matching PM2 process but rejects a different entrypoint', () => {
  const root = '/var/www/zodo-crm/backend';
  const proc = { name: 'zodo-crm-api', pm2_env: { pm_cwd: root, status: 'errored', pm_exec_path: `${root}/dist/backend/src/server.js` } };
  assert.throws(() => publisher.runningBackend([proc], root, 'zodo-crm-api'), /UNEXPECTED_BACKEND_PROCESS/);
  assert.equal(publisher.runningBackend([proc], root, 'zodo-crm-api', false), proc);
  proc.pm2_env.pm_exec_path = '/different/server.js';
  assert.throws(() => publisher.runningBackend([proc], root, 'zodo-crm-api', false), /UNEXPECTED_BACKEND_ENTRYPOINT/);
});
test('interruption after the first replacement restores both files', async t => {
  const f = fixture(t); let interrupted = false;
  f.context.write = (...args) => { publisher.atomic(...args); interrupted = true; };
  f.context.check = () => { if (interrupted) throw new Error('PUBLICATION_INTERRUPTED'); };
  await assert.rejects(publisher.publish(f.context), /PUBLISH_FAILED_ORIGINAL_FILES_RESTORED/);
  f.assertOriginal(); f.assertProtected(); assert.equal(f.calls.restart, 1);
});
