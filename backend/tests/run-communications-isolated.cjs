// Process-local guard: no .env credentials, external services, or database integration.
const fs = require('fs');
const path = require('path');
const net = require('net');
const tls = require('tls');
const dns = require('dns');
const child = require('child_process');
const crypto = require('crypto');

process.chdir(path.resolve(__dirname, '..'));
for (const key of Object.keys(process.env)) {
  if (!['PATH', 'TMPDIR', 'TEMP', 'TMP'].includes(key)) delete process.env[key];
}
Object.assign(process.env, {
  NODE_ENV: 'development',
  DATABASE_URL: 'postgresql://unit:unit@127.0.0.1:1/communications_do_not_connect',
  JWT_ACCESS_SECRET: 'synthetic-unit-access-key-not-for-production',
  JWT_REFRESH_SECRET: 'synthetic-unit-refresh-key-not-for-production',
  SETTINGS_ENCRYPTION_KEY: 'synthetic-settings-key-not-for-production',
  FRONTEND_URL: 'http://localhost:4305',
  RUN_LIFECYCLE_LOCAL_QA: '0', DB_CONNECT_RETRIES: '0',
  SMTP_HOST: '', SMTP_PORT: '', SMTP_USER: '', SMTP_PASS: '', SMTP_FROM: '',
});

const safety = { blockedEnvReads: 0, deniedConnections: 0, deniedChildren: 0 };
const isEnvFile = input => {
  const name = input instanceof URL ? input.pathname : Buffer.isBuffer(input) ? input.toString() : input;
  return typeof name === 'string' && /^\.env(?:\.|$)/.test(path.basename(name));
};
const emptyEnv = options => {
  safety.blockedEnvReads++;
  return typeof options === 'string' || options?.encoding ? '' : Buffer.alloc(0);
};
const readSync = fs.readFileSync;
fs.readFileSync = function(file, ...args) { return isEnvFile(file) ? emptyEnv(args[0]) : readSync.call(this, file, ...args); };
const read = fs.readFile;
fs.readFile = function(file, ...args) {
  if (isEnvFile(file)) return process.nextTick(args.at(-1), null, emptyEnv(args[0]));
  return read.call(this, file, ...args);
};
const readPromise = fs.promises.readFile;
fs.promises.readFile = async function(file, ...args) { return isEnvFile(file) ? emptyEnv(args[0]) : readPromise.call(this, file, ...args); };
const stream = fs.createReadStream;
fs.createReadStream = function(file, ...args) {
  if (isEnvFile(file)) { safety.blockedEnvReads++; return require('stream').Readable.from([]); }
  return stream.call(this, file, ...args);
};

const loopback = host => ['127.0.0.1', '::1', 'localhost', '::ffff:127.0.0.1'].includes(host);
const ownedPorts = new Set();
const deny = () => { safety.deniedConnections++; throw new Error('Non-test network connection blocked'); };
const listen = net.Server.prototype.listen;
net.Server.prototype.listen = function(...args) {
  const options = typeof args[0] === 'object' ? args[0] : { port: args[0], host: args[1] };
  if (Number(options.port) !== 0 || !loopback(options.host)) return deny();
  this.prependOnceListener('listening', () => ownedPorts.add(this.address().port));
  return listen.apply(this, args);
};
const allowedConnection = args => {
  const normalized = Array.isArray(args[0]) ? args[0] : args;
  const options = typeof normalized[0] === 'object' ? normalized[0] : { port: normalized[0], host: typeof normalized[1] === 'string' ? normalized[1] : 'localhost' };
  return options && !options.path && loopback(options.host || 'localhost') && ownedPorts.has(Number(options.port));
};
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function(...args) { if (!allowedConnection(args)) return deny(); return connect.apply(this, args); };
const tlsConnect = tls.connect;
tls.connect = function(...args) { if (!allowedConnection(args)) return deny(); return tlsConnect.apply(this, args); };
const lookup = dns.lookup;
dns.lookup = function(host, ...args) { if (!loopback(host)) return deny(); return lookup.call(this, host, ...args); };
const promiseLookup = dns.promises.lookup;
dns.promises.lookup = async function(host, ...args) { if (!loopback(host)) return deny(); return promiseLookup.call(this, host, ...args); };
for (const method of ['resolve', 'resolve4', 'resolve6', 'resolveAny', 'resolveCaa', 'resolveCname', 'resolveMx', 'resolveNaptr', 'resolveNs', 'resolvePtr', 'resolveSoa', 'resolveSrv', 'resolveTxt', 'reverse']) {
  if (dns[method]) dns[method] = deny;
  if (dns.promises[method]) dns.promises[method] = async () => deny();
}
require('dgram').Socket.prototype.send = deny;
for (const method of ['spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork']) child[method] = () => {
  safety.deniedChildren++;
  throw new Error('Child processes blocked during isolated tests');
};

const defaultTests = [
  'mailer.service.spec.ts', 'mailer.smtp-local.spec.ts', 'sms.service.spec.ts',
  'launch-email-script.spec.ts', 'emails.delivery.spec.ts', 'emails.scheduler.spec.ts', 'invoices.email.spec.ts',
  'invoices.email-persistence.spec.ts', 'invoices.payment-link-request.spec.ts',
  'password-reset.spec.ts', 'signup-otp.service.spec.ts', 'onboarding-invitation.spec.ts',
  'two-step.service.spec.ts', 'demo-sms.service.spec.ts', 'demo-whatsapp.service.spec.ts',
  'support-tickets.service.spec.ts', 'settings.service.spec.ts', 'settings.validators.spec.ts',
];
const names = process.argv.slice(2).length ? process.argv.slice(2) : defaultTests;
if (names.some(name => !/^[a-z0-9.-]+\.spec\.ts$/.test(name) || name.includes('local-qa'))) {
  throw new Error('Only unit spec filenames are accepted; database integration is excluded');
}
const tests = names.map(name => path.join('tests/unit', name));
function snapshot(root) {
  return Object.fromEntries(fs.readdirSync(root, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(root, entry.name);
    if (entry.isDirectory()) return Object.entries(snapshot(file));
    return /\.(?:ts|cjs|js)$/.test(file) ? [[file, crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')]] : [];
  }));
}
const before = { ...snapshot('src'), ...snapshot('tests') };
console.log('Isolated communications tests: coverage OFF; empty environment files; only test-owned loopback ports allowed.');
require('jest').runCLI({
  config: JSON.stringify({ ...require('../jest.config.js'), rootDir: process.cwd(), collectCoverage: false, watchman: false,
    moduleNameMapper: { '^@contracts/(.*)$': '<rootDir>/../packages/contracts/$1' },
    modulePaths: [path.join(process.cwd(), 'node_modules')],
  }),
  runInBand: true, runTestsByPath: true, _: tests, $0: 'communications-isolated',
}, [process.cwd()]).then(({ results }) => {
  const after = { ...snapshot('src'), ...snapshot('tests') };
  const changed = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(file => before[file] !== after[file]);
  console.log('ISOLATION_REPORT ' + JSON.stringify(safety));
  console.log('SOURCE_CHANGES_DURING_RUN ' + JSON.stringify(changed));
  console.log('UNIT_SUMMARY ' + JSON.stringify({ passedSuites: results.numPassedTestSuites, failedSuites: results.numFailedTestSuites,
    passed: results.numPassedTests, failed: results.numFailedTests, skipped: results.numPendingTests }));
  process.exitCode = results.success && !changed.length && !safety.deniedConnections && !safety.deniedChildren ? 0 : 1;
}).catch(() => { console.error('Isolated test runner failed'); process.exitCode = 1; });
