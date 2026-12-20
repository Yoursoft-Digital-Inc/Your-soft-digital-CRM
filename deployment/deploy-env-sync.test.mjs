import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const workflow = fs.readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');

test('deploy never writes an empty Twilio/demo secret over a working .env value', () => {
  assert.ok(!/echo "TWILIO_[A-Z_]+=\$\{\{ secrets\./.test(workflow), 'secrets are not echoed unconditionally');
  assert.ok(workflow.includes('set_env TWILIO_AUTH_TOKEN "${{ secrets.TWILIO_AUTH_TOKEN }}"'));
});

test('set_env keeps the existing value when the new one is empty', () => {
  const start = workflow.indexOf('set_env() {');
  const end = workflow.indexOf('\n            }\n', start) + '\n            }\n'.length;
  const fn = workflow.slice(start, end);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'env-sync-'));
  fs.writeFileSync(path.join(dir, '.env'), 'TWILIO_AUTH_TOKEN=keep-me\nOTHER=1\n');
  execFileSync('bash', ['-c', `${fn}\nset_env TWILIO_AUTH_TOKEN ""\nset_env TWILIO_PHONE_NUMBER "+15550100"`], { cwd: dir });
  const env = fs.readFileSync(path.join(dir, '.env'), 'utf8');
  assert.match(env, /^TWILIO_AUTH_TOKEN=keep-me$/m);
  assert.match(env, /^TWILIO_PHONE_NUMBER=\+15550100$/m);
  assert.match(env, /^OTHER=1$/m);
});
