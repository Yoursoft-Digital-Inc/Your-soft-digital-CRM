// Final-A #137: the deploy workflow uses key-based SSH and passwordless sudo for exact commands.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

const workflow = fs.readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');
const access = fs.readFileSync(new URL('./VPS-ACCESS.md', import.meta.url), 'utf8');

test('deploy.yml never uses sshpass, a VPS password or sudo -S', () => {
  assert.doesNotMatch(workflow, /sshpass/);
  assert.doesNotMatch(workflow, /sudo\s+-S\b/);
  assert.doesNotMatch(workflow, /VPS_PASSWORD/);
  assert.doesNotMatch(workflow, /^\s*password:/m);
});

test('every SSH/SCP call uses the VPS_SSH_KEY identity with strict host keys', () => {
  assert.match(workflow, /VPS_SSH_KEY: \$\{\{ secrets\.VPS_SSH_KEY \}\}/);
  assert.match(workflow, /key: \$\{\{ secrets\.VPS_SSH_KEY \}\}/);
  const calls = workflow.match(/^\s*(ssh|scp) \\\n(?:\s+-[^\n]*\\\n)+/gm) || [];
  assert.ok(calls.length >= 3, `expected ssh/scp calls, found ${calls.length}`);
  for (const call of calls) {
    assert.match(call, /-i "\$RUNNER_TEMP\/vps_deploy_key"/);
    assert.match(call, /-o BatchMode=yes/);
    assert.match(call, /-o StrictHostKeyChecking=yes/);
  }
  assert.match(workflow, /install -m 600 \/dev\/null "\$RUNNER_TEMP\/vps_deploy_key"/);
});

test('privileged steps use sudo -n with absolute paths that the documented sudoers line allows', () => {
  const sudoCalls = [...workflow.matchAll(/sudo -n (\/usr\/bin\/\w+)/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(sudoCalls)].sort(), ['/usr/bin/bash', '/usr/bin/mkdir', '/usr/bin/rsync']);
  for (const binary of sudoCalls) assert.ok(access.includes(binary), `${binary} missing from VPS-ACCESS.md`);
  assert.match(access, /NOPASSWD:/);
  assert.match(access, /visudo -cf/);
});
