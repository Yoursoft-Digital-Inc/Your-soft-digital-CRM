import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const script = fileURLToPath(new URL('./prepare-release.sh', import.meta.url));
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'zodo-release-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const origin = join(root, 'origin');
  const server = join(root, 'server');
  mkdirSync(origin);
  git(origin, 'init', '-b', 'main');
  git(origin, 'config', 'user.name', 'Release Test');
  git(origin, 'config', 'user.email', 'release@example.test');
  writeFileSync(join(origin, 'app.txt'), 'baseline\n');
  writeFileSync(join(origin, '.gitignore'), 'ignored.txt\n');
  git(origin, 'add', '.');
  git(origin, 'commit', '-m', 'baseline');
  git(root, 'clone', origin, server);
  git(server, 'config', 'user.name', 'Release Test');
  git(server, 'config', 'user.email', 'release@example.test');
  const base = git(server, 'rev-parse', 'HEAD');
  writeFileSync(join(origin, 'app.txt'), 'release\n');
  git(origin, 'add', '.');
  git(origin, 'commit', '-m', 'release');
  const release = git(origin, 'rev-parse', 'HEAD');
  git(server, 'fetch', 'origin', 'main');
  return { origin, server, base, release, run: (sha = release) => spawnSync('bash', [script, server, sha], { encoding: 'utf8' }) };
}

test('fast-forwards to the exact reviewed release, not a later main commit', t => {
  const f = fixture(t);
  writeFileSync(join(f.origin, 'later.txt'), 'later');
  git(f.origin, 'add', '.');
  git(f.origin, 'commit', '-m', 'later');
  git(f.server, 'fetch', 'origin', 'main');
  const result = f.run();
  assert.equal(result.status, 0, result.stderr);
  assert.equal(git(f.server, 'rev-parse', 'HEAD'), f.release);
});

for (const staged of [false, true]) {
  test(`accepts ${staged ? 'staged' : 'unstaged'} server edits already identical to the release`, t => {
    const f = fixture(t);
    writeFileSync(join(f.server, 'app.txt'), 'release\n');
    if (staged) git(f.server, 'add', 'app.txt');
    assert.equal(f.run().status, 0);
    assert.equal(git(f.server, 'rev-parse', 'HEAD'), f.release);
    assert.equal(git(f.server, 'status', '--porcelain'), '');
    assert.equal(readFileSync(join(f.server, 'app.txt'), 'utf8'), 'release\n');
  });

  test(`preserves ${staged ? 'staged' : 'unstaged'} server edits`, t => {
    const f = fixture(t);
    writeFileSync(join(f.server, 'app.txt'), 'server edit');
    if (staged) git(f.server, 'add', 'app.txt');
    assert.notEqual(f.run().status, 0);
    assert.equal(readFileSync(join(f.server, 'app.txt'), 'utf8'), 'server edit');
    assert.equal(git(f.server, 'rev-parse', 'HEAD'), f.base);
  });
}

test('accepts an untracked server file only when its bytes and mode match the release', t => {
  const f = fixture(t);
  writeFileSync(join(f.origin, 'new.txt'), 'release file\n');
  git(f.origin, 'add', 'new.txt');
  git(f.origin, 'commit', '-m', 'add release file');
  const release = git(f.origin, 'rev-parse', 'HEAD');
  git(f.server, 'fetch', 'origin', 'main');
  writeFileSync(join(f.server, 'new.txt'), 'release file\n');

  const result = f.run(release);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(git(f.server, 'rev-parse', 'HEAD'), release);
  assert.equal(git(f.server, 'status', '--porcelain'), '');
  assert.equal(readFileSync(join(f.server, 'new.txt'), 'utf8'), 'release file\n');
});

test('preserves server-only commits', t => {
  const f = fixture(t);
  writeFileSync(join(f.server, 'local.txt'), 'local');
  git(f.server, 'add', '.');
  git(f.server, 'commit', '-m', 'local');
  const before = git(f.server, 'rev-parse', 'HEAD');
  assert.notEqual(f.run().status, 0);
  assert.equal(git(f.server, 'rev-parse', 'HEAD'), before);
});

for (const filename of ['untracked.txt', 'ignored.txt']) {
  test(`protects colliding ${filename}`, t => {
    const f = fixture(t);
    writeFileSync(join(f.server, filename), 'server file');
    writeFileSync(join(f.origin, filename), 'release file');
    git(f.origin, 'add', '-f', filename);
    git(f.origin, 'commit', '-m', 'new file');
    git(f.server, 'fetch', 'origin', 'main');
    const sha = git(f.origin, 'rev-parse', 'HEAD');
    assert.notEqual(f.run(sha).status, 0);
    assert.equal(readFileSync(join(f.server, filename), 'utf8'), 'server file');
    assert.equal(git(f.server, 'rev-parse', 'HEAD'), f.base);
  });
}

test('rejects malformed hashes before touching the checkout', t => {
  const f = fixture(t);
  assert.notEqual(f.run('main').status, 0);
  assert.equal(git(f.server, 'rev-parse', 'HEAD'), f.base);
});

test('rejects commits outside the published main history', t => {
  const f = fixture(t);
  git(f.server, 'checkout', '-b', 'unpublished');
  writeFileSync(join(f.server, 'unpublished.txt'), 'unpublished');
  git(f.server, 'add', '.');
  git(f.server, 'commit', '-m', 'unpublished');
  const sha = git(f.server, 'rev-parse', 'HEAD');
  git(f.server, 'checkout', 'main');
  assert.notEqual(f.run(sha).status, 0);
  assert.equal(git(f.server, 'rev-parse', 'HEAD'), f.base);
});
