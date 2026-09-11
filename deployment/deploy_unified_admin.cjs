const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const { patchConfig, patchRoutes, connectionEnv } = require('./unified_admin_helpers.cjs');

const root = '/var/www/zodo-crm/backend';
const salesRoot = '/var/www/sales-zodo-crm/backend';
const release = process.argv[2];
const stage = __dirname;
const bridgeEmail = 'platform-admin-bridge@zodo.internal';
const operator = process.env.SUDO_USER || 'root';
let phase = 'preflight';

function run(command, args, options = {}) {
  return cp.execFileSync(command, args, { cwd: root, encoding: 'utf8', timeout: 180000, stdio: ['ignore', 'pipe', 'pipe'], ...options });
}
function asOperator(command, args, options) {
  return operator === 'root' ? run(command, args, options) : run('sudo', ['-u', operator, '-H', command, ...args], options);
}
function atomic(file, content, privateFile = false) {
  const stat = fs.existsSync(file) ? fs.statSync(file) : fs.statSync(`${root}/src/modules/super-admin/admin.routes.ts`);
  const temp = `${file}.unified-${release}`;
  fs.writeFileSync(temp, content, { mode: privateFile ? 0o600 : stat.mode & 0o777 });
  fs.chownSync(temp, stat.uid, stat.gid);
  fs.renameSync(temp, file);
}
function database(directory) {
  const env = require(`${directory}/node_modules/dotenv`).parse(fs.readFileSync(`${directory}/.env`));
  const { PrismaClient } = require(`${directory}/node_modules/@prisma/client`);
  return { env, db: new PrismaClient({ datasources: { db: { url: env.DATABASE_URL } } }) };
}
async function request(url, token, expected = 200) {
  const response = await fetch(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    redirect: 'error', signal: AbortSignal.timeout(25000),
  });
  if (response.status !== expected) throw new Error(`HTTP verification failed: ${new URL(url).pathname} ${response.status}`);
  const body = await response.json();
  if (expected === 200 && body.success !== true) throw new Error('API response verification failed');
  return body.data;
}
async function verify(platform, sales) {
  const admin = await platform.db.superAdmin.findFirst({ where: { role: 'SUPER_ADMIN', isActive: true } });
  if (!admin) throw new Error('No active platform administrator');
  const token = require(`${root}/node_modules/jsonwebtoken`).sign(
    { adminId: admin.id, email: admin.email, role: admin.role },
    platform.env.ADMIN_JWT_SECRET || platform.env.JWT_ACCESS_SECRET, { expiresIn: '5m' });
  const base = 'https://api.zodo.ca/api/v1/admin';
  await request(`${base}/crm/sales/dashboard-metrics`, null, 401);
  await request(`${base}/crm/sales/auth/profile`, token, 404);
  await request(`${base}/auth/profile`, token);
  for (const [name, prefix, db] of [['Roofing', '', platform.db], ['Sales', '/crm/sales', sales.db]]) {
    const metrics = await request(`${base}${prefix}/dashboard-metrics`, token);
    const count = await db.tenant.count();
    if (metrics.tenants.total !== count) throw new Error('Tenant metric did not match its database');
    const tenants = await request(`${base}${prefix}/tenants?limit=1`, token);
    if (tenants.total !== count) throw new Error('Tenant list did not match its database');
    if (tenants.data[0]) await request(`${base}${prefix}/tenants/${tenants.data[0].id}`, token);
    for (const endpoint of ['revenue', 'subscriptions', 'system-health', 'audit-logs?limit=1', 'support-team', 'support-tickets?limit=1']) {
      await request(`${base}${prefix}/${endpoint}`, token);
    }
    console.log(JSON.stringify({ verified: name, readEndpoints: 'PASS' }));
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const stream = await fetch(`${base}${prefix}/support-tickets/stream`, { headers: { Authorization: `Bearer ${token}` }, redirect: 'error', signal: controller.signal });
      if (stream.status !== 200 || !stream.headers.get('content-type')?.startsWith('text/event-stream')) throw new Error('Support stream failed');
      const first = await stream.body.getReader().read();
      if (first.done || !first.value.length) throw new Error('Support stream did not connect');
    } catch { throw new Error(`Support stream failed for ${name}`); }
    finally { clearTimeout(timeout); controller.abort(); }
    console.log(JSON.stringify({ verified: name, tenants: count, readEndpoints: 10, supportStream: 'PASS' }));
  }
  console.log('Unauthenticated gateway protection and disallowed route checks: PASS');
}

async function main() {
  if (process.getuid() !== 0 || !/^[a-f0-9]{40}-[0-9]+-[0-9]+$/.test(release || '')) throw new Error('Invalid deployment invocation');
  const backup = `/var/backups/zodo-unified-admin/${release}`;
  const built = `${root}/.unified-dist-${release}`;
  const previous = `${root}/.previous-dist-${release}`;
  const files = ['.env', 'src/config/index.ts', 'src/modules/super-admin/admin.routes.ts', 'src/modules/super-admin/admin-sales-gateway.ts'];
  const processes = JSON.parse(asOperator('pm2', ['jlist']));
  if (!processes.some(p => p.name === 'zodo-crm-api' && p.pm2_env.pm_cwd === root && p.pm2_env.status === 'online')) throw new Error('Unexpected backend process');
  run('python3', [`${stage}/publish_admin.py`, 'inspect']);
  const platform = database(root);
  const sales = database(salesRoot);
  let createdBridge;
  let swapped = false;
  let saved = false;
  let published = false;
  try {
    const configSource = patchConfig(fs.readFileSync(`${root}/src/config/index.ts`, 'utf8'));
    const routesSource = patchRoutes(fs.readFileSync(`${root}/src/modules/super-admin/admin.routes.ts`, 'utf8'));
    const existingBridge = await sales.db.superAdmin.findUnique({ where: { email: bridgeEmail } });
    if (existingBridge && (platform.env.SALES_ADMIN_EMAIL !== bridgeEmail || !platform.env.SALES_ADMIN_PASSWORD || !existingBridge.isActive || existingBridge.role !== 'SUPER_ADMIN')) throw new Error('Existing bridge requires operator review');
    if (!existingBridge && (platform.env.SALES_ADMIN_EMAIL || platform.env.SALES_ADMIN_PASSWORD)) throw new Error('Existing connection configuration requires review');
    if (fs.existsSync(backup)) throw new Error('Release backup already exists');
    fs.mkdirSync(backup, { recursive: true, mode: 0o700 });
    fs.chmodSync(backup, 0o700);
    for (const file of files) {
      if (fs.existsSync(`${root}/${file}`)) {
        fs.mkdirSync(path.dirname(`${backup}/${file}`), { recursive: true, mode: 0o700 });
        run('cp', ['-p', `${root}/${file}`, `${backup}/${file}`]);
      }
    }
    run('cp', ['-a', `${root}/dist`, `${backup}/dist`]);
    fs.writeFileSync(`${backup}/manifest.json`, JSON.stringify({ release, files, gatewayExisted: fs.existsSync(`${root}/${files[3]}`) }), { mode: 0o600 });
    saved = true;
    phase = 'compile';
    atomic(`${root}/src/config/index.ts`, configSource);
    atomic(`${root}/src/modules/super-admin/admin.routes.ts`, routesSource);
    atomic(`${root}/src/modules/super-admin/admin-sales-gateway.ts`, fs.readFileSync(`${stage}/admin-sales-gateway.ts`));
    asOperator(`${root}/node_modules/.bin/tsc`, ['--outDir', built]);
    asOperator(`${root}/node_modules/.bin/tsc-alias`, ['--outDir', built]);
    if (!fs.existsSync(`${built}/backend/src/server.js`)) throw new Error('Compiled server missing');
    console.log('Live backend source compilation: PASS');
    phase = 'private-connection';
    if (!existingBridge) {
      const password = crypto.randomBytes(48).toString('base64url');
      const passwordHash = await require(`${salesRoot}/node_modules/bcryptjs`).hash(password, 12);
      createdBridge = await sales.db.superAdmin.create({ data: { email: bridgeEmail, passwordHash, firstName: 'Platform', lastName: 'Admin Bridge', role: 'SUPER_ADMIN', isActive: true } });
      fs.writeFileSync(`${backup}/created-bridge.json`, JSON.stringify({ id: createdBridge.id }), { mode: 0o600 });
      atomic(`${root}/.env`, connectionEnv(fs.readFileSync(`${root}/.env`, 'utf8'), bridgeEmail, password), true);
    }
    phase = 'restart';
    fs.renameSync(`${root}/dist`, previous);
    try { fs.renameSync(built, `${root}/dist`); }
    catch (error) { fs.renameSync(previous, `${root}/dist`); throw error; }
    swapped = true;
    asOperator('pm2', ['restart', 'zodo-crm-api', '--update-env']);
    let ready = false;
    for (let attempt = 0; attempt < 30; attempt++) {
      try {
        const response = await fetch(`http://127.0.0.1:${platform.env.PORT || 3001}/api/v1/admin/auth/profile`, { signal: AbortSignal.timeout(2000) });
        if (response.status === 401) { ready = true; break; }
      } catch { /* wait for the restarted process */ }
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    if (!ready) throw new Error('Backend did not become ready');
    phase = 'live-api-verification';
    await verify(platform, sales);
    phase = 'static-publish';
    console.log(run('python3', [`${stage}/publish_admin.py`, 'publish', '--dist', `${stage}/dist`, '--release-id', release]).trim());
    published = true;
    fs.writeFileSync(`${backup}/SUCCESS`, new Date().toISOString(), { mode: 0o600 });
    fs.rmSync(previous, { recursive: true, force: true });
    console.log(JSON.stringify({ result: 'PASS', release, backup, customerDataMutations: 0 }));
  } catch (error) {
    console.error(`Unified admin release failed during ${phase}; restoring previous release.`);
    if (phase === 'compile' && error.stdout) console.error(String(error.stdout).slice(0, 12000));
    if (/^(HTTP verification failed|Tenant metric|Tenant list|Support stream|API response)/.test(error.message || '')) console.error(error.message);
    if (published) run('python3', [`${stage}/publish_admin.py`, 'rollback', '--release-id', release]);
    if (saved) {
      for (const file of files) {
        if (fs.existsSync(`${backup}/${file}`)) run('cp', ['-p', `${backup}/${file}`, `${root}/${file}`]);
        else if (file.endsWith('admin-sales-gateway.ts')) fs.rmSync(`${root}/${file}`, { force: true });
      }
    }
    if (swapped) {
      fs.rmSync(`${root}/dist`, { recursive: true, force: true });
      fs.renameSync(previous, `${root}/dist`);
      asOperator('pm2', ['restart', 'zodo-crm-api', '--update-env']);
    }
    if (createdBridge) await sales.db.superAdmin.delete({ where: { id: createdBridge.id } });
    fs.rmSync(built, { recursive: true, force: true });
    console.error('Rollback complete. No customer records were changed.');
    process.exitCode = 1;
  } finally { await platform.db.$disconnect(); await sales.db.$disconnect(); }
}
main().catch(() => { console.error(`Deployment stopped during ${phase}; private details suppressed.`); process.exitCode = 1; });
