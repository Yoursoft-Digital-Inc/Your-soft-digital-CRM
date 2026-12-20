const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');

function connectionEnvironment(databaseUrl, inherited = process.env) {
  const url = new URL(databaseUrl);
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || url.pathname.length < 2) {
    throw new Error('A PostgreSQL database URL is required.');
  }
  const env = { ...inherited };
  for (const key of Object.keys(env)) if (key.startsWith('PG') || key === 'DATABASE_URL') delete env[key];
  Object.assign(env, {
    PGHOST: url.hostname.replace(/^\[|\]$/g, ''), PGPORT: url.port || '5432',
    PGDATABASE: decodeURIComponent(url.pathname.slice(1)), PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password), PGCONNECT_TIMEOUT: '15',
  });
  for (const [query, key] of Object.entries({ sslmode: 'PGSSLMODE', sslcert: 'PGSSLCERT', sslkey: 'PGSSLKEY', sslrootcert: 'PGSSLROOTCERT' })) {
    if (url.searchParams.has(query)) env[key] = url.searchParams.get(query);
  }
  return env;
}

function backupDatabase({ databaseUrl, release, directory, run = spawnSync }) {
  if (!/^[a-f0-9]{40}$/.test(release || '')) throw new Error('A full release commit is required.');
  const env = connectionEnvironment(databaseUrl);
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  if (fs.lstatSync(directory).isSymbolicLink()) throw new Error('Backup directory must not be a symbolic link.');
  fs.chmodSync(directory, 0o700);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const target = path.join(directory, `${stamp}-${release.slice(0, 12)}.dump`);
  const temporary = `${target}.partial`;
  const fd = fs.openSync(temporary, 'wx', 0o600);
  try {
    const dump = run('pg_dump', ['--format=custom', '--no-owner', '--no-acl'], {
      env, stdio: ['ignore', fd, 'pipe'], timeout: 900000,
    });
    fs.closeSync(fd);
    if (dump.error || dump.status !== 0 || fs.statSync(temporary).size === 0) {
      throw new Error('Database backup failed. Migration was not started. Check pg_dump availability and database access.');
    }
    const verify = run('pg_restore', ['--list', temporary], {
      env, stdio: ['ignore', 'ignore', 'pipe'], timeout: 60000,
    });
    if (verify.error || verify.status !== 0) throw new Error('Database backup archive verification failed. Migration was not started.');
    fs.renameSync(temporary, target);
    const hash = createHash('sha256');
    const archive = fs.openSync(target, 'r');
    try {
      const chunk = Buffer.alloc(65536);
      let length;
      while ((length = fs.readSync(archive, chunk, 0, chunk.length, null))) hash.update(chunk.subarray(0, length));
    } finally { fs.closeSync(archive); }
    const checksum = hash.digest('hex');
    fs.writeFileSync(`${target}.json`, JSON.stringify({ release, createdAt: stamp, bytes: fs.statSync(target).size, sha256: checksum }) + '\n', { flag: 'wx', mode: 0o600 });
    return target;
  } catch (error) {
    try { fs.closeSync(fd); } catch { /* Already closed after pg_dump. */ }
    fs.rmSync(temporary, { force: true });
    throw error;
  }
}

const BACKUP_FILE = /^\d{4}-\d{2}-\d{2}T[\d-]+Z-[a-f0-9]{12}\.dump$/;
const DEFAULT_RETENTION_DAYS = 14;

function retentionDays(value) {
  if (value === undefined || value === '') return DEFAULT_RETENTION_DAYS;
  const days = Number(value);
  if (!Number.isInteger(days) || days < 1) throw new Error('ZODO_BACKUP_RETENTION_DAYS must be a whole number of days (1 or more).');
  return days;
}

/**
 * Deletes this tool's backups (and their .json manifests) older than `days`.
 * The newest backup is always kept, whatever its age, and files that do not
 * match the backup naming pattern are never touched.
 */
function pruneBackups({ directory, days, now = Date.now() }) {
  const cutoff = now - days * 24 * 60 * 60 * 1000;
  const backups = fs.readdirSync(directory)
    .filter((name) => BACKUP_FILE.test(name))
    .map((name) => ({ name, file: path.join(directory, name) }))
    .filter(({ file }) => fs.lstatSync(file).isFile())
    .map((entry) => ({ ...entry, mtime: fs.statSync(entry.file).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);
  const removed = [];
  for (const entry of backups.slice(1)) {
    if (entry.mtime >= cutoff) continue;
    fs.rmSync(entry.file, { force: true });
    fs.rmSync(`${entry.file}.json`, { force: true });
    removed.push(entry.name);
  }
  return removed;
}

/**
 * Optional off-server copy with rclone (any rclone remote: S3, B2, SFTP...).
 * Skipped when ZODO_BACKUP_REMOTE is unset. A failed copy is reported but
 * does not undo the verified local backup.
 */
function copyOffServer({ target, remote, run = spawnSync }) {
  if (!remote) return { skipped: true };
  if (!/^[A-Za-z0-9_.-]+:[^\s]*$/.test(remote)) throw new Error('ZODO_BACKUP_REMOTE must be an rclone remote path such as offsite:zodo-backups.');
  const base = remote.endsWith(':') || remote.endsWith('/') ? remote : `${remote}/`;
  for (const file of [target, `${target}.json`]) {
    const copy = run('rclone', ['copyto', '--no-traverse', file, `${base}${path.basename(file)}`], {
      stdio: ['ignore', 'ignore', 'pipe'], timeout: 1800000,
    });
    if (copy.error || copy.status !== 0) return { skipped: false, ok: false };
  }
  return { skipped: false, ok: true };
}

if (require.main === module) {
  try {
    require('../backend/node_modules/dotenv').config({ path: path.join(__dirname, '../backend/.env') });
    const directory = process.env.ZODO_BACKUP_DIR || path.join(os.homedir(), '.local/state/zodo-crm/backups');
    const days = retentionDays(process.env.ZODO_BACKUP_RETENTION_DAYS);
    const target = backupDatabase({
      databaseUrl: process.env.DATABASE_URL,
      release: process.argv[2],
      directory,
    });
    console.log(`Verified private database backup: ${target}`);
    const removed = pruneBackups({ directory, days });
    console.log(`Backup retention: kept the last ${days} days, removed ${removed.length} older backup(s).`);
    const offsite = copyOffServer({ target, remote: process.env.ZODO_BACKUP_REMOTE });
    if (offsite.skipped) console.log('Off-server backup copy skipped (ZODO_BACKUP_REMOTE is not set).');
    else if (offsite.ok) console.log('Off-server backup copy uploaded.');
    else console.warn('WARNING: off-server backup copy failed; the verified local backup is kept. Check rclone and ZODO_BACKUP_REMOTE.');
  } catch (error) {
    // Connection strings and pg_dump stderr may contain credentials; do not emit them.
    console.error(error instanceof TypeError ? 'Database backup configuration is invalid.' : error.message);
    process.exitCode = 1;
  }
}

module.exports = { connectionEnvironment, backupDatabase, pruneBackups, copyOffServer, retentionDays, DEFAULT_RETENTION_DAYS };
