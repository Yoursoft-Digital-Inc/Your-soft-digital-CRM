import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../backend/scripts/verify-global-mail.cjs', import.meta.url), 'utf8');

for (const staged of [false, true]) {
  test(`mail readiness uses ${staged ? 'staged' : 'active'} build without sending email`, async () => {
    const modules = [];
    let verified = 0;
    let closed = 0;
    const process = { argv: ['node', 'verify-global-mail.cjs', ...(staged ? ['--staged'] : [])], exitCode: 0 };
    await runInNewContext(source, {
      process,
      console: { log() {}, error() {} },
      require(name) {
        modules.push(name);
        if (name === 'nodemailer') return { createTransport: () => ({
          verify: async () => { verified++; }, close: () => { closed++; },
          sendMail: () => { throw new Error('Readiness must not send mail'); },
        }) };
        if (name.endsWith('/config')) return { config: { email: {
          host: 'smtp.example.invalid', user: 'synthetic', pass: 'not-a-real-secret',
        } } };
        if (name.endsWith('/email-transport')) return { normalizeSmtpTransportConfig: value => ({ ...value, port: 587, encryption: 'STARTTLS' }) };
        throw new Error(`Unexpected dependency ${name}`);
      },
    });
    const directory = staged ? 'dist.next' : 'dist';
    assert.deepEqual(modules, ['nodemailer', `../${directory}/backend/src/config`, `../${directory}/backend/src/common/utils/email-transport`]);
    assert.equal(verified, 1);
    assert.equal(closed, 1);
    assert.equal(process.exitCode, 0);
  });
}
