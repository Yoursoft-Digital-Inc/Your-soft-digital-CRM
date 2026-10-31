'use strict';
// One-off publisher for the six onboarding address source/runtime files.
// It preserves the separately deployed Sales gateway and backs up every target.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const cp = require('node:child_process');

const root = '/var/www/zodo-crm/backend';
const baseline = '9878c3a9de9498ad6fcd45c1aef0ae6abb233e02';
const release = '1d70610f1e5282cf2e2e87d2ed29bbe6055b5a80';
const names = [
  'modules/roof-estimator/roof-estimator.service',
  'modules/roof-estimator/roof-estimator.controller',
  'modules/tenants/tenants.routes',
];
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const insist = (ok, message) => { if (!ok) throw new Error(message); };
const normalizeJs = bytes => Buffer.from(bytes.toString().replace(/\n\/\/# sourceMappingURL=[^\n]+\n?$/, '\n'));
const fileSpec = names.flatMap((name, i) => [
  { key: `${i}.ts`, relative: `src/${name}.ts`, js: false },
  { key: `${i}.js`, relative: `dist/backend/src/${name}.js`, js: true },
]);
function regular(file) {
  const stat = fs.lstatSync(file);
  insist(stat.isFile() && !stat.isSymbolicLink(), `NON_REGULAR_FILE:${file}`);
  return stat;
}
function writeAtomic(file, bytes, stat) {
  const temp = `${file}.onboarding-${crypto.randomBytes(6).toString('hex')}`;
  try {
    fs.writeFileSync(temp, bytes, { flag: 'wx', mode: stat.mode & 0o777 });
    fs.chownSync(temp, stat.uid, stat.gid);
    fs.chmodSync(temp, stat.mode & 0o777);
    fs.renameSync(temp, file);
  } finally {
    if (fs.existsSync(temp)) fs.unlinkSync(temp);
  }
}
function packageFiles(stage) {
  const ts = require(path.resolve('backend/node_modules/typescript'));
  insist(ts.version === '5.9.3', 'UNEXPECTED_COMPILER');
  insist(cp.execFileSync('git', ['rev-parse', 'HEAD']).toString().trim() !== release, 'USE_ISOLATED_PUBLISH_BRANCH');
  fs.mkdirSync(stage, { mode: 0o700 });
  const manifest = { baseline, release, files: {} };
  for (const [i, name] of names.entries()) {
    const sourceRelative = `src/${name}.ts`;
    const oldSource = cp.execFileSync('git', ['show', `${baseline}:backend/${sourceRelative}`]);
    const newSource = fs.readFileSync(path.resolve('backend', sourceRelative));
    const emit = bytes => Buffer.from(ts.transpileModule(bytes.toString(), {
      fileName: `${name}.ts`,
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
    }).outputText);
    const oldJs = emit(oldSource);
    const newJs = emit(newSource);
    const builtJs = normalizeJs(fs.readFileSync(path.resolve('backend/dist/backend', sourceRelative.replace(/\.ts$/, '.js'))));
    insist(hash(newJs) === hash(builtJs), `BUILD_EMIT_MISMATCH:${name}`);
    for (const [key, before, after] of [[`${i}.ts`, oldSource, newSource], [`${i}.js`, oldJs, newJs]]) {
      fs.writeFileSync(path.join(stage, key), after, { mode: 0o600 });
      manifest.files[key] = { before: hash(before), after: hash(after) };
    }
  }
  fs.writeFileSync(path.join(stage, 'manifest.json'), JSON.stringify(manifest), { mode: 0o600 });
  fs.copyFileSync(__filename, path.join(stage, 'publisher.cjs'));
}
function asOperator(executable, args) {
  const operator = process.env.SUDO_USER || 'root';
  insist(/^[a-zA-Z_][a-zA-Z0-9_-]*\$?$/.test(operator), 'INVALID_OPERATOR');
  const cmd = operator === 'root' ? executable : 'sudo';
  const argv = operator === 'root' ? args : ['-u', operator, '-H', executable, ...args];
  cp.execFileSync(cmd, argv, { cwd: root, timeout: 120000, stdio: 'pipe' });
}
async function verify() {
  for (let attempt = 0; attempt < 12; attempt++) {
    try {
      const response = await fetch('https://api.zodo.ca/api/health', { signal: AbortSignal.timeout(5000) });
      const body = await response.json();
      if (response.status === 200 && body.success === true && body.services?.database === 'healthy') break;
    } catch { /* Wait for process restart. */ }
    if (attempt === 11) throw new Error('BACKEND_HEALTH_FAILED');
    await new Promise(resolve => setTimeout(resolve, 2000));
  }
  asOperator('node', ['-r', 'dotenv/config', '-e', `
    const service = require('./dist/backend/src/modules/roof-estimator/roof-estimator.service.js').roofEstimatorService;
    service.autocompleteOnboardingAddress('123 Queen Street Toronto').then(matches => {
      if (!Array.isArray(matches) || matches.length === 0) process.exitCode = 1;
    }).catch(() => { process.exitCode = 1; });
  `]);
}
async function apply(stage) {
  regular(path.join(stage, 'manifest.json'));
  const manifest = JSON.parse(fs.readFileSync(path.join(stage, 'manifest.json')));
  insist(manifest.baseline === baseline && manifest.release === release, 'PACKAGE_IDENTITY_MISMATCH');
  const entries = fileSpec.map(file => {
    const target = path.join(root, file.relative);
    const stat = regular(target);
    const current = fs.readFileSync(target);
    const staged = path.join(stage, file.key);
    regular(staged);
    const after = fs.readFileSync(staged);
    insist(hash(file.js ? normalizeJs(current) : current) === manifest.files[file.key]?.before, `LIVE_BASELINE_MISMATCH:${file.key}`);
    insist(hash(after) === manifest.files[file.key]?.after, `STAGED_HASH_MISMATCH:${file.key}`);
    return { ...file, target, stat, current, after };
  });
  const backup = `/var/backups/zodo-onboarding-address/${release}`;
  fs.mkdirSync(path.dirname(backup), { recursive: true, mode: 0o700 });
  fs.mkdirSync(backup, { mode: 0o700 });
  for (const entry of entries) fs.writeFileSync(path.join(backup, entry.key), entry.current, { flag: 'wx', mode: 0o600 });
  fs.writeFileSync(path.join(backup, 'manifest.json'), JSON.stringify(manifest), { flag: 'wx', mode: 0o600 });
  let changed = false;
  try {
    for (const entry of entries) {
      insist(hash(fs.readFileSync(entry.target)) === hash(entry.current), 'LIVE_CHANGED_DURING_BACKUP');
      changed = true;
      writeAtomic(entry.target, entry.after, entry.stat);
    }
    asOperator('pm2', ['restart', 'zodo-crm-api']);
    await verify();
    for (const entry of entries) insist(hash(fs.readFileSync(entry.target)) === hash(entry.after), 'POST_PUBLISH_HASH_MISMATCH');
    console.log(`ONBOARDING_ADDRESS_PUBLISHED ${release}`);
  } catch (error) {
    if (changed) {
      for (const entry of entries) writeAtomic(entry.target, fs.readFileSync(path.join(backup, entry.key)), entry.stat);
      asOperator('pm2', ['restart', 'zodo-crm-api']);
      try { await verify(); } catch { /* Operator can inspect the retained backup. */ }
    }
    throw error;
  }
}
(async () => {
  const [mode, stage] = process.argv.slice(2);
  insist(stage && path.isAbsolute(stage), 'ABSOLUTE_STAGE_REQUIRED');
  if (mode === 'package') packageFiles(stage);
  else if (mode === 'apply') await apply(stage);
  else throw new Error('INVALID_MODE');
})().catch(error => { console.error(error.message); process.exitCode = 1; });
