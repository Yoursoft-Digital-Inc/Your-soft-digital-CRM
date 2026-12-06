// No application bootstrap, .env, live provider, child process, or remote DB access.
if (!process.argv.includes('--local-qa')) throw new Error('Explicit --local-qa required');
for (const key of Object.keys(process.env)) if (!['PATH', 'HOME', 'TMPDIR', 'LANG', 'TZ'].includes(key)) delete process.env[key];
Object.assign(process.env, { NODE_ENV: 'test', RUN_STRIPE_LOCAL_QA: '1', DATABASE_URL: 'postgresql://lucifer@localhost:5432/zodo_qa_20261005_audit',
  JWT_ACCESS_SECRET: 'synthetic-stripe-test-access-secret-only', JWT_REFRESH_SECRET: 'synthetic-stripe-test-refresh-secret-only' });
require('dotenv').config = () => ({ parsed: {} });
const net = require('node:net');
const tls = require('node:tls');
const original = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const value = Array.isArray(args[0]) ? args[0][0] : args[0];
  const host = typeof value === 'object' ? value.host || value.hostname || 'localhost' : typeof args[1] === 'string' ? args[1] : 'localhost';
  if (!['localhost', '127.0.0.1', '::1'].includes(host)) throw new Error('External Stripe QA socket blocked');
  return original.apply(this, args);
};
tls.connect = () => { throw new Error('All TLS provider access blocked in Stripe QA'); };
const child = require('node:child_process');
for (const name of ['exec', 'execFile', 'execSync', 'execFileSync', 'spawn', 'spawnSync', 'fork']) child[name] = () => { throw new Error('Child processes blocked in Stripe QA'); };
const configuration = { ...require('../jest.config'), rootDir: require('node:path').resolve(__dirname, '..'),
  moduleNameMapper: { '^@contracts/(.*)$': '<rootDir>/../packages/contracts/$1', '^zod$': '<rootDir>/node_modules/zod' } };
require('jest').run(['--config', JSON.stringify(configuration), '--runInBand', '--runTestsByPath', 'tests/unit/stripe.core-local-qa.spec.ts', 'tests/unit/stripe.config.spec.ts',
  'tests/unit/invoices.lifecycle.spec.ts', 'tests/unit/payments.lifecycle.spec.ts', 'tests/unit/billing.payment-verification.spec.ts',
  'tests/unit/wallet.initial-balance.spec.ts', 'tests/unit/wallet.settlement.spec.ts']);
