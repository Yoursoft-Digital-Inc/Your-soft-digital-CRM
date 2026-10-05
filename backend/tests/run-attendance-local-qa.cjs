// Focused runner for Euler's named local QA database. No app bootstrap, .env, providers, or device GPS.
const path = require('node:path');
const net = require('node:net');
const tls = require('node:tls');
if (process.argv.length !== 3 || process.argv[2] !== '--local-qa') throw new Error('Explicit --local-qa required');
const qaUrl = 'postgresql://lucifer@localhost:5432/zodo_qa_20261005_audit?connection_limit=5';
if (process.env.DATABASE_URL && process.env.DATABASE_URL !== qaUrl) {
  const configured = new URL(process.env.DATABASE_URL);
  if (!['localhost', '127.0.0.1'].includes(configured.hostname) || configured.port !== '5432'
      || configured.pathname !== '/zodo_qa_20261005_audit') throw new Error('Refusing non-QA database environment');
}
for (const key of Object.keys(process.env)) {
  if (!['PATH', 'HOME', 'TMPDIR', 'LANG'].includes(key)) delete process.env[key];
}
Object.assign(process.env, { NODE_ENV: 'development', TZ: 'UTC', DATABASE_URL: qaUrl, RUN_ATTENDANCE_LOCAL_QA: '1',
  JWT_ACCESS_SECRET: 'synthetic-attendance-access-not-production', JWT_REFRESH_SECRET: 'synthetic-attendance-refresh-not-production' });
require('dotenv').config = () => ({ parsed: {} });
const originalConnect = net.Socket.prototype.connect;
function assertLocal(args) {
  const normalized = Array.isArray(args[0]) ? args[0] : args;
  const options = typeof normalized[0] === 'object' ? normalized[0] : { port: normalized[0], host: normalized[1] };
  if (!options || options.path || Number(options.port) !== 5432
      || !['localhost', '127.0.0.1', '::1'].includes(options.host || 'localhost')) throw new Error('Non-QA network connection blocked');
}
net.Socket.prototype.connect = function (...args) { assertLocal(args); return originalConnect.apply(this, args); };
const originalTls = tls.connect;
tls.connect = function (...args) { assertLocal(args); return originalTls.apply(this, args); };
const rootDir = path.resolve(__dirname, '..');
process.chdir(rootDir);
require('jest').runCLI({
  config: JSON.stringify({ ...require('../jest.config.js'), rootDir, collectCoverage: false, watchman: false }),
  runInBand: true, runTestsByPath: true, _: ['tests/unit/attendance.local-qa.spec.ts'], $0: 'attendance-local-qa',
}, [rootDir]).then(({ results }) => {
  console.log(`ATTENDANCE_LOCAL_QA passed=${results.numPassedTests} failed=${results.numFailedTests}`);
  process.exitCode = results.success ? 0 : 1;
}).catch(error => { console.error(error); process.exitCode = 1; });
