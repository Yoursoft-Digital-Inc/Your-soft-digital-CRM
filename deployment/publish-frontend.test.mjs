import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
const script = new URL('./publish-frontend.sh', import.meta.url).pathname;
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zodo-publish-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const source = path.join(root, 'new');
  const destination = path.join(root, 'live');
  for (const dir of [source, destination]) fs.mkdirSync(path.join(dir, 'assets'), { recursive: true });
  fs.writeFileSync(path.join(source, 'index.html'), 'new-page');
  fs.writeFileSync(path.join(source, 'assets/new.js'), 'new-chunk');
  fs.writeFileSync(path.join(destination, 'index.html'), 'old-page');
  fs.writeFileSync(path.join(destination, 'assets/old.js'), 'old-chunk');
  return { root, source, destination };
}
test('publish retains old chunks and activates new HTML and chunks', t => {
  const { source, destination } = fixture(t);
  const result = spawnSync('bash', [script, source, destination]);
  assert.equal(result.status, 0, result.stderr.toString());
  assert.equal(fs.readFileSync(path.join(destination, 'index.html'), 'utf8'), 'new-page');
  assert.equal(fs.readFileSync(path.join(destination, 'assets/new.js'), 'utf8'), 'new-chunk');
  assert.ok(fs.existsSync(path.join(destination, 'assets/old.js')));
});
test('publish makes owner-only build files readable by the web server', t => {
  const { source, destination } = fixture(t);
  fs.mkdirSync(path.join(source, 'landing'), { mode: 0o700 });
  fs.writeFileSync(path.join(source, 'landing/index.html'), 'landing', { mode: 0o600 });
  fs.chmodSync(path.join(source, 'landing'), 0o700);
  fs.chmodSync(path.join(source, 'landing/index.html'), 0o600);
  fs.chmodSync(path.join(source, 'index.html'), 0o600);
  fs.writeFileSync(path.join(destination, 'assets/stale.js'), 'stale', { mode: 0o600 });
  fs.chmodSync(path.join(destination, 'assets/stale.js'), 0o600);
  const result = spawnSync('bash', [script, source, destination]);
  assert.equal(result.status, 0, result.stderr.toString());
  const mode = file => fs.statSync(path.join(destination, file)).mode & 0o777;
  assert.equal(mode('landing') & 0o055, 0o055);
  assert.equal(mode('landing/index.html') & 0o044, 0o044);
  assert.equal(mode('index.html') & 0o044, 0o044);
  assert.equal(mode('assets/stale.js') & 0o044, 0o044);
});
test('missing build does not replace live HTML', t => {
  const { source, destination } = fixture(t);
  fs.unlinkSync(path.join(source, 'index.html'));
  assert.notEqual(spawnSync('bash', [script, source, destination]).status, 0);
  assert.equal(fs.readFileSync(path.join(destination, 'index.html'), 'utf8'), 'old-page');
});
test('asset-copy failure leaves old HTML active', t => {
  const { root, source, destination } = fixture(t);
  const bin = path.join(root, 'bin');
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'rsync'), '#!/bin/sh\nexit 73\n', { mode: 0o755 });
  const result = spawnSync('bash', [script, source, destination], { env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } });
  assert.equal(result.status, 73);
  assert.equal(fs.readFileSync(path.join(destination, 'index.html'), 'utf8'), 'old-page');
});
test('release builds before backup/migration and publishes only after API health', () => {
  const workflow = fs.readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');
  const commands = ['git -C /var/www/zodo-crm archive', 'cd "$BUILD_DIR/backend"', 'npm ci --include=dev', 'npx tsc --outDir dist.next', 'npx vite build --outDir dist.next', 'node deployment/backup-database.cjs', 'npx prisma migrate deploy', 'bash "$BUILD_DIR/deployment/activate-backend.sh"', 'bash "$BUILD_DIR/deployment/publish-frontend.sh"'];
  let previous = -1;
  for (const command of commands) {
    const current = workflow.indexOf(command);
    assert.ok(current > previous, `${command} is in safe release order`);
    previous = current;
  }
  assert.ok(workflow.includes('npx tsc-alias --outDir dist.next'));
  assert.ok(!workflow.includes('rm -rf node_modules'));
  assert.ok(workflow.includes('https://api.zodo.ca/api/health "$RELEASE_SHA"'));
});

test('production-tree audit is read-only and cannot invoke deployment', () => {
  const workflow = fs.readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');
  const auditStart = workflow.indexOf('  audit-production-tree:');
  const deployStart = workflow.indexOf('  deploy:', auditStart);
  const auditJob = workflow.slice(auditStart, deployStart);
  assert.ok(workflow.includes('auditProductionTree'));
  assert.ok(workflow.includes("github.event_name == 'workflow_dispatch' && inputs.auditProductionTree"));
  assert.ok(workflow.includes("github.event_name != 'workflow_dispatch' || inputs.auditProductionTree != true"));
  assert.ok(auditJob.includes('git diff --binary HEAD'));
  assert.ok(auditJob.includes('actions/upload-artifact@'));
  assert.doesNotMatch(auditJob, /migrate deploy|activate-backend|publish-frontend|rsync -a --delete/);
});

test('release reclaims only abandoned staging directories after taking the lock', () => {
  const workflow = fs.readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');
  const lock = workflow.indexOf('flock -w 900 9');
  const cleanup = workflow.indexOf("find /var/www/zodo-crm -mindepth 1 -maxdepth 1 -type d -name '.release-build.??????'", lock);
  const stage = workflow.indexOf('BUILD_DIR="$(mktemp -d /var/www/zodo-crm/.release-build.XXXXXX)"');
  assert.ok(lock >= 0 && cleanup > lock && stage > cleanup);
  assert.ok(workflow.includes('rm -rf -- "$BUILD_DIR"'));
});

test('release reclaims abandoned staging before uploading the bundle', () => {
  const workflow = fs.readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');
  const remoteCleanup = workflow.indexOf('sshpass -e ssh \\');
  const upload = workflow.indexOf('sshpass -e scp \\');
  assert.ok(remoteCleanup >= 0 && upload > remoteCleanup);
  assert.ok(workflow.slice(remoteCleanup, upload).includes('flock -w 900 /tmp/zodo-roofing-deploy.lock'));
  assert.ok(workflow.slice(remoteCleanup, upload).includes('.release-build.??????'));
});

test('corporate site is published readable by nginx', () => {
  const workflow = fs.readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');
  assert.ok(workflow.includes('rsync -a --chmod=D755,F644 --delete "$BUILD_DIR/corporate-site/dist/" "$WWW_ROOT/"'));
});
