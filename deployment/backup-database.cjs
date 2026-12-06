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

if (require.main === module) {
  try {
    require('../backend/node_modules/dotenv').config({ path: path.join(__dirname, '../backend/.env') });
    const target = backupDatabase({
      databaseUrl: process.env.DATABASE_URL,
      release: process.argv[2],
      directory: process.env.ZODO_BACKUP_DIR || path.join(os.homedir(), '.local/state/zodo-crm/backups'),
    });
    console.log(`Verified private database backup: ${target}`);
  } catch (error) {
    // Connection strings and pg_dump stderr may contain credentials; do not emit them.
    console.error(error instanceof TypeError ? 'Database backup configuration is invalid.' : error.message);
    process.exitCode = 1;
  }
}

module.exports = { connectionEnvironment, backupDatabase };
