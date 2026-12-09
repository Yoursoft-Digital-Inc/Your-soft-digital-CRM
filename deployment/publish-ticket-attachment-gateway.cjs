'use strict';
// This publisher is deliberately limited to two files. No npm, migrations,
// configuration edits, upload writes, route edits, or dist-directory swaps.
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const crypto = require('node:crypto');

const ROOT = '/var/www/zodo-crm/backend';
const SALES_ROOT = '/var/www/sales-zodo-crm/backend';
const BACKUPS = '/var/backups/zodo-ticket-attachment-gateway';
const LOCK = '/tmp/zodo-roofing-deploy.lock';
const BASE_COMMIT = '07f6dc83188087c39c4fa9ec9a023ff994d4e2c8';
const BASE_SOURCE = '81b8273f9aeb7fae2848572c719d564828e3e1617b619d1b9b57acc71ea125aa';
const BASE_JS = 'a7e42719724b76d7b9a12b4fa632b2f03dac337fd2ae7f9bc535bdfea0d14102';
const NEW_SOURCE = '83c6ba21d4ca974156605af77129a7dde6fbea60bb68c95d20df32bad2afa2cb';
const NEW_JS = '81347b51d7a82a83f359215eb78cdbc40bfcea69e4277fe2601b7a7064c7b285';
const FILES = [
  { relative: 'src/modules/super-admin/admin-sales-gateway.ts', staged: 'gateway.ts', before: BASE_SOURCE, after: NEW_SOURCE },
  { relative: 'dist/backend/src/modules/super-admin/admin-sales-gateway.js', staged: 'gateway.js', before: BASE_JS, after: NEW_JS },
];
const digest = value => crypto.createHash('sha256').update(value).digest('hex');
function fail(code) { throw new Error(code); }
function insist(condition, code) { if (!condition) fail(code); }
function normalizeJs(value) {
  return value.toString('utf8').replace(/\n\/\/# sourceMappingURL=admin-sales-gateway\.js\.map\n?$/, '\n');
}
function sourceHash(value, file) { return digest(file.staged === 'gateway.js' ? normalizeJs(value) : value); }
function regular(file) {
  const stat = fs.lstatSync(file);
  insist(stat.isFile() && !stat.isSymbolicLink(), 'NON_REGULAR_FILE');
  insist(fs.realpathSync(file) === path.resolve(file), 'SYMLINKED_PATH');
  return stat;
}
function atomic(file, bytes, stat) {
  const temporary = `${file}.gateway-${crypto.randomBytes(8).toString('hex')}`;
  let fd;
  try {
    fd = fs.openSync(temporary, 'wx', stat.mode & 0o777);
    fs.writeFileSync(fd, bytes);
    fs.fchownSync(fd, stat.uid, stat.gid);
    fs.fchmodSync(fd, stat.mode & 0o777);
    fs.fsyncSync(fd);
    fs.closeSync(fd); fd = undefined;
    fs.renameSync(temporary, file);
    const directory = fs.openSync(path.dirname(file), 'r');
    try { fs.fsyncSync(directory); } finally { fs.closeSync(directory); }
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
    if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
  }
}
function validateRelease(release) {
  insist(/^[a-f0-9]{40}-[0-9]+-[0-9]+$/.test(release || ''), 'INVALID_RELEASE');
}
function inspect(root, stage, release) {
  validateRelease(release);
  const manifest = JSON.parse(fs.readFileSync(path.join(stage, 'manifest.json'), 'utf8'));
  insist(manifest.commit === release.slice(0, 40) && manifest.baseline === BASE_COMMIT && manifest.compiler === '5.9.3', 'PACKAGE_IDENTITY_MISMATCH');
  return FILES.map(file => {
    const target = path.join(root, file.relative);
    const stat = regular(target);
    const before = fs.readFileSync(target);
    insist(sourceHash(before, file) === file.before, 'LIVE_BASELINE_MISMATCH');
    const staged = path.join(stage, file.staged);
    regular(staged);
    const after = fs.readFileSync(staged);
    insist(digest(after) === file.after && manifest.files?.[file.staged] === file.after, 'ARTIFACT_HASH_MISMATCH');
    return { ...file, target, beforeBytes: before, afterBytes: after, stat };
  });
}
function writeRecovery(file, bytes) {
  const fd = fs.openSync(file, 'wx', 0o600);
  try { fs.writeFileSync(fd, bytes); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}
function saveBackup(backup, entries, release, publisher) {
  fs.mkdirSync(path.dirname(backup), { recursive: true, mode: 0o700 });
  insist(fs.realpathSync(path.dirname(backup)) === path.dirname(backup), 'SYMLINKED_BACKUP_DIRECTORY');
  fs.chmodSync(path.dirname(backup), 0o700);
  fs.mkdirSync(backup, { mode: 0o700 }); // Existing release IDs must never overwrite recovery data.
  const manifest = { release, files: [] };
  for (const entry of entries) {
    const name = `${entry.staged}.before`;
    writeRecovery(path.join(backup, name), entry.beforeBytes);
    manifest.files.push({ relative: entry.relative, name, before: digest(entry.beforeBytes), after: entry.after,
      mode: entry.stat.mode & 0o777, uid: entry.stat.uid, gid: entry.stat.gid });
  }
  writeRecovery(path.join(backup, 'publish-ticket-attachment-gateway.cjs'), fs.readFileSync(publisher));
  writeRecovery(path.join(backup, 'backup.json'), JSON.stringify(manifest));
  const directory = fs.openSync(backup, 'r');
  try { fs.fsyncSync(directory); } finally { fs.closeSync(directory); }
  // Read and verify both complete backups before any live mutation.
  return readBackup(backup, entries[0].target.slice(0, -entries[0].relative.length - 1), release);
}
function readBackup(backup, root, release) {
  regular(path.join(backup, 'backup.json'));
  const manifest = JSON.parse(fs.readFileSync(path.join(backup, 'backup.json'), 'utf8'));
  insist(manifest.release === release && manifest.files?.length === FILES.length, 'BACKUP_IDENTITY_MISMATCH');
  return FILES.map((file, i) => {
    const item = manifest.files[i];
    insist(item.relative === file.relative && item.name === `${file.staged}.before` && item.after === file.after, 'BACKUP_SCOPE_MISMATCH');
    const saved = path.join(backup, item.name);
    regular(saved);
    const bytes = fs.readFileSync(saved);
    insist(digest(bytes) === item.before && sourceHash(bytes, file) === file.before, 'BACKUP_HASH_MISMATCH');
    insist(Number.isInteger(item.uid) && item.uid >= 0 && Number.isInteger(item.gid) && item.gid >= 0 && Number.isInteger(item.mode) && item.mode >= 0 && item.mode <= 0o777, 'BACKUP_METADATA_INVALID');
    const target = path.join(root, file.relative);
    regular(target);
    const current = digest(fs.readFileSync(target));
    insist(current === item.before || current === item.after, 'ROLLBACK_WOULD_OVERWRITE_NEWER_CHANGE');
    return { target, bytes, stat: { uid: item.uid, gid: item.gid, mode: item.mode } };
  });
}
async function restore(context, backup) {
  // Validate every backup and every destination before restoring either one.
  const entries = readBackup(backup, context.root, context.release);
  for (const entry of entries) atomic(entry.target, entry.bytes, entry.stat);
  await context.restart();
  await context.health();
}
async function publish(context) {
  const entries = inspect(context.root, context.stage, context.release);
  await context.preflight();
  context.check?.();
  const backup = path.join(context.backups, context.release);
  saveBackup(backup, entries, context.release, context.publisher);
  let changed = false;
  try {
    // Recheck after potentially slow read-only preflight and backup creation.
    for (const entry of entries) insist(digest(fs.readFileSync(entry.target)) === digest(entry.beforeBytes), 'LIVE_CHANGED_DURING_PREFLIGHT');
    for (const entry of entries) {
      changed = true;
      (context.write || atomic)(entry.target, entry.afterBytes, entry.stat);
      context.check?.();
    }
    await context.restart();
    context.check?.();
    await context.health();
    context.check?.();
    const checks = await context.verify();
    context.check?.();
    for (const entry of entries) insist(digest(fs.readFileSync(entry.target)) === entry.after, 'POST_PUBLISH_HASH_MISMATCH');
    return { files: entries.length, ...checks };
  } catch (error) {
    if (changed) {
      try { await restore(context, backup); }
      catch { fail('PUBLISH_FAILED_ROLLBACK_FAILED_OPERATOR_RECOVERY_REQUIRED'); }
      fail('PUBLISH_FAILED_ORIGINAL_FILES_RESTORED');
    }
    throw error;
  }
}
function packageArtifacts(repo, output, commit) {
  insist(/^[a-f0-9]{40}$/.test(commit), 'INVALID_COMMIT');
  const ts = require(path.join(repo, 'backend/node_modules/typescript'));
  insist(ts.version === '5.9.3', 'COMPILER_VERSION_MISMATCH');
  const baseline = cp.execFileSync('git', ['show', `${BASE_COMMIT}:backend/${FILES[0].relative}`], { cwd: repo });
  const source = fs.readFileSync(path.join(repo, 'backend', FILES[0].relative));
  const emit = input => ts.transpileModule(input.toString('utf8'), { fileName: 'admin-sales-gateway.ts', compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true,
  } }).outputText;
  insist(digest(baseline) === BASE_SOURCE && digest(emit(baseline)) === BASE_JS, 'REVIEWED_BASELINE_MISMATCH');
  const emitted = emit(source);
  insist(digest(source) === NEW_SOURCE && digest(emitted) === NEW_JS, 'REVIEWED_CHANGE_MISMATCH');
  const built = fs.readFileSync(path.join(repo, 'backend', FILES[1].relative));
  insist(normalizeJs(built) === emitted, 'FULL_BUILD_EMIT_MISMATCH');
  fs.mkdirSync(output, { mode: 0o700 });
  fs.writeFileSync(path.join(output, 'gateway.ts'), source);
  fs.writeFileSync(path.join(output, 'gateway.js'), emitted); // No obsolete source-map reference.
  fs.writeFileSync(path.join(output, 'manifest.json'), JSON.stringify({ commit, baseline: BASE_COMMIT, compiler: ts.version,
    files: { 'gateway.ts': NEW_SOURCE, 'gateway.js': NEW_JS } }));
  fs.copyFileSync(__filename, path.join(output, path.basename(__filename)));
}
function command(executable, args, options = {}) {
  return cp.execFileSync(executable, args, { cwd: ROOT, encoding: 'utf8', timeout: 180000,
    stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 8 * 1024 * 1024, ...options });
}
function asOperator(executable, args) {
  const operator = process.env.SUDO_USER || 'root';
  insist(/^[a-zA-Z_][a-zA-Z0-9_-]*\$?$/.test(operator), 'INVALID_OPERATOR');
  return operator === 'root' ? command(executable, args) : command('sudo', ['-u', operator, '-H', executable, ...args]);
}
function processes() { return JSON.parse(asOperator('pm2', ['jlist'])); }
function runningBackend(list, root, name, requireOnline = true) {
  const matching = list.filter(item => item.pm2_env?.pm_cwd === root && (!name || item.name === name));
  insist(matching.length === 1 && (!requireOnline || matching[0].pm2_env.status === 'online'), 'UNEXPECTED_BACKEND_PROCESS');
  const expected = path.join(root, 'dist/backend/src/server.js');
  insist(matching[0].pm2_env.pm_exec_path === expected, 'UNEXPECTED_BACKEND_ENTRYPOINT');
  return matching[0];
}
function effectiveEnvironment(root, proc) {
  const parsed = require(path.join(root, 'node_modules/dotenv')).parse(fs.readFileSync(path.join(root, '.env')));
  return { ...parsed, ...proc.pm2_env.env, ...proc.pm2_env };
}
async function get(url, token, status = 200) {
  const response = await fetch(url, { headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Accept-Encoding': 'identity' },
    redirect: 'error', signal: AbortSignal.timeout(45000) });
  if (response.status !== status) { await response.body?.cancel(); fail('HTTP_VERIFICATION_FAILED'); }
  return response;
}
async function jsonGet(url, token, status = 200) {
  const response = await get(url, token, status);
  const json = await response.json();
  insist(status !== 200 || json.success === true, 'JSON_VERIFICATION_FAILED');
  return json.data;
}
async function health() {
  for (let attempt = 0; attempt < 12; attempt++) {
    try {
      runningBackend(processes(), ROOT, 'zodo-crm-api');
      const response = await fetch('https://api.zodo.ca/api/health', { redirect: 'error', signal: AbortSignal.timeout(5000) });
      const body = await response.json();
      if (response.status === 200 && body.success === true && body.services?.database === 'healthy') return;
    } catch { /* Retry startup only; never print server output or environment. */ }
    await new Promise(resolve => setTimeout(resolve, 2000));
  }
  fail('BACKEND_HEALTH_FAILED');
}
async function fileDigest(file) {
  const hash = crypto.createHash('sha256'); let size = 0;
  for await (const chunk of fs.createReadStream(file)) { hash.update(chunk); size += chunk.length; }
  return { hash: hash.digest('hex'), size };
}
async function verificationContext() {
  const list = processes();
  const platformEnv = effectiveEnvironment(ROOT, runningBackend(list, ROOT, 'zodo-crm-api'));
  const salesEnv = effectiveEnvironment(SALES_ROOT, runningBackend(list, SALES_ROOT));
  insist((platformEnv.SALES_ADMIN_API_URL || 'https://salesapi.zodo.ca/api/v1/admin').replace(/\/+$/, '') === 'https://salesapi.zodo.ca/api/v1/admin', 'UNEXPECTED_SALES_ORIGIN');
  insist(platformEnv.SALES_ADMIN_EMAIL && platformEnv.SALES_ADMIN_PASSWORD, 'SALES_BRIDGE_NOT_CONFIGURED');
  const secret = platformEnv.ADMIN_JWT_SECRET || platformEnv.JWT_ACCESS_SECRET;
  insist(typeof secret === 'string' && secret.length >= 32, 'ADMIN_SECRET_UNAVAILABLE');
  const database = (root, env) => {
    insist(typeof env.DATABASE_URL === 'string' && env.DATABASE_URL, 'DATABASE_CONFIGURATION_UNAVAILABLE');
    const { PrismaClient } = require(path.join(root, 'node_modules/@prisma/client'));
    return new PrismaClient({ datasources: { db: { url: env.DATABASE_URL } }, log: [] });
  };
  const platform = database(ROOT, platformEnv); const sales = database(SALES_ROOT, salesEnv);
  let token, sample = null;
  try {
    const admin = await platform.superAdmin.findFirst({ where: { role: 'SUPER_ADMIN', isActive: true }, select: { id: true, email: true, role: true } });
    insist(admin, 'ACTIVE_ADMIN_UNAVAILABLE');
    token = require(path.join(ROOT, 'node_modules/jsonwebtoken')).sign({ adminId: admin.id, email: admin.email, role: admin.role }, secret, { expiresIn: '10m' });
    const tickets = await sales.supportTicket.findMany({ where: { deletedAt: null, NOT: { attachments: { equals: [] } } },
      orderBy: { createdAt: 'desc' }, take: 100, select: { id: true, tenantId: true, attachments: true } });
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    for (const ticket of tickets) {
      if (!uuid.test(ticket.id) || !uuid.test(ticket.tenantId) || !Array.isArray(ticket.attachments)) continue;
      for (const attachment of ticket.attachments) {
        if (!attachment || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,254}$/.test(attachment.storedName || '')) continue;
        const file = path.join(SALES_ROOT, 'uploads', ticket.tenantId, attachment.storedName);
        let stat;
        try { stat = regular(file); } catch { continue; }
        if (stat.size > 64 * 1024 * 1024) continue;
        sample = { route: `/support-tickets/${ticket.id}/attachments/${encodeURIComponent(attachment.storedName)}`, ...(await fileDigest(file)) };
        break;
      }
      if (sample) break;
    }
  } finally { await Promise.allSettled([platform.$disconnect(), sales.$disconnect()]); }
  const base = 'https://api.zodo.ca/api/v1/admin';
  const missing = '/support-tickets/00000000-0000-4000-8000-000000000000/attachments/not-present.txt';
  return async () => {
    let readChecks = 0;
    await jsonGet(`${base}/auth/profile`, token); readChecks++;
    await jsonGet(`${base}/crm/sales/support-tickets?limit=1`, token); readChecks++;
    await jsonGet(`${base}/crm/sales${sample?.route || missing}`, null, 401); readChecks++;
    await jsonGet(`${base}/crm/sales${missing}`, 'invalid-token', 401); readChecks++;
    await jsonGet(`${base}/crm/sales/auth/profile`, token, 404); readChecks++;
    await jsonGet(`${base}/crm/sales${missing}`, token, 404); readChecks++;
    await jsonGet(`${base}/crm/sales${missing.replace('not-present.txt', 'bad%2Fname')}`, token, 404); readChecks++;
    if (sample) {
      const response = await get(`${base}/crm/sales${sample.route}`, token);
      insist(response.headers.get('cache-control')?.includes('private') && response.headers.get('cache-control')?.includes('no-store')
        && response.headers.get('x-content-type-options') === 'nosniff'
        && response.headers.get('content-security-policy') === "default-src 'none'; sandbox", 'ATTACHMENT_HEADER_VERIFICATION_FAILED');
      const hash = crypto.createHash('sha256'); let size = 0;
      for await (const chunk of response.body) {
        size += chunk.length;
        insist(size <= 64 * 1024 * 1024, 'ATTACHMENT_SIZE_LIMIT');
        hash.update(chunk);
      }
      insist(size === sample.size && hash.digest('hex') === sample.hash, 'ATTACHMENT_CONTENT_VERIFICATION_FAILED');
      readChecks++;
    }
    return { readChecks, attachmentChecks: sample ? 1 : 0 };
  };
}
async function cli() {
  const [mode, release, stageArgument] = process.argv.slice(2);
  if (mode === 'package') return packageArtifacts(path.resolve(__dirname, '..'), path.resolve(release), stageArgument);
  insist(process.getuid() === 0, 'ROOT_REQUIRED');
  if (mode !== '--locked') {
    insist(['apply', 'rollback'].includes(mode), 'INVALID_MODE'); validateRelease(release);
    const child = cp.spawnSync('flock', ['-w', '300', LOCK, process.execPath, __filename, '--locked', mode, release, stageArgument || __dirname], { stdio: 'inherit' });
    insist(child.status === 0, 'LOCKED_PUBLICATION_FAILED'); return;
  }
  const action = release; const id = stageArgument; const stage = process.argv[5] || __dirname;
  validateRelease(id);
  const context = { root: ROOT, backups: BACKUPS, stage: path.resolve(stage), release: id, publisher: __filename,
    restart: async () => { asOperator('pm2', ['restart', 'zodo-crm-api']); }, health };
  if (action === 'rollback') {
    runningBackend(processes(), ROOT, 'zodo-crm-api', false);
    await restore(context, path.join(BACKUPS, id));
    console.log(JSON.stringify({ rollback: 'PASS', files: 2 })); return;
  }
  insist(action === 'apply', 'INVALID_MODE');
  command(process.execPath, ['--check', path.join(context.stage, 'gateway.js')]);
  let verify; let interrupted = false;
  for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(signal, () => { interrupted = true; });
  context.check = () => insist(!interrupted, 'PUBLICATION_INTERRUPTED');
  context.preflight = async () => { await health(); verify = await verificationContext(); };
  context.verify = async () => verify();
  const result = await publish(context);
  console.log(JSON.stringify({ publication: 'PASS', ...result }));
}
module.exports = { FILES, BASE_COMMIT, normalizeJs, digest, atomic, inspect, readBackup, publish, restore, packageArtifacts, runningBackend };
if (require.main === module) cli().catch(error => {
  // Child process errors can contain environment or API data. Expose only our static codes.
  console.error(/^[A-Z][A-Z0-9_]+$/.test(error?.message || '') ? error.message : 'GATEWAY_PUBLICATION_FAILED');
  process.exitCode = 1;
});
