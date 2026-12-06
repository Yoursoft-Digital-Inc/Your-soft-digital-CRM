import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const bashMajor = Number(spawnSync('bash', ['-c', 'printf "%s" "${BASH_VERSINFO[0]}"'], { encoding: 'utf8' }).stdout);

for (const failValidation of [false, true]) {
  test(failValidation ? 'failed validation restores the original site' : 'backups never enter active Nginx configuration', {
    skip: bashMajor < 4 ? 'The Linux deployment helper requires Bash 4 or newer.' : false,
  }, () => {
    const root = mkdtempSync(join(tmpdir(), 'zodo-nginx-test-'));
    try {
      const nginx = join(root, 'nginx');
      const bin = join(root, 'bin');
      for (const dir of ['sites-enabled', 'conf.d', 'snippets']) mkdirSync(join(nginx, dir), { recursive: true });
      mkdirSync(bin);
      const site = join(nginx, 'sites-enabled', 'roofing.zodo.ca');
      const original = 'server {\n server_name roofing.zodo.ca;\n root /var/www/zodo-crm/frontend/dist;\n location / { try_files $uri /index.html; }\n}\n';
      writeFileSync(site, original);
      const executable = (name, body) => writeFileSync(join(bin, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
      executable('id', 'echo 0');
      executable('nginx', `test "$(find "$ZODO_NGINX_DIR/sites-enabled" -type f | wc -l | tr -d ' ')" = 1 || exit 12\n${failValidation ? 'exit 1' : 'exit 0'}`);
      executable('systemctl', 'test "$1" = reload && test "$2" = nginx && touch "$ZODO_NGINX_DIR/reloaded"');
      const result = spawnSync('bash', [join(repo, 'deployment/install-nginx-hardening.sh'), repo], {
        encoding: 'utf8',
        env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, ZODO_NGINX_DIR: nginx, TMPDIR: root },
      });
      assert.equal(result.status, failValidation ? 1 : 0, result.stdout + result.stderr);
      assert.deepEqual(readdirSync(join(nginx, 'sites-enabled')), ['roofing.zodo.ca']);
      assert.equal(readdirSync(root).some(name => name.startsWith('zodo-nginx-backups.')), false);
      if (failValidation) assert.equal(readFileSync(site, 'utf8'), original);
      else assert.ok(readdirSync(nginx).includes('reloaded'));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
}
