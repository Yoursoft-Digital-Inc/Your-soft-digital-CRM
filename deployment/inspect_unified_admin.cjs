const fs = require('node:fs');
const cp = require('node:child_process');
const paths = ['/var/www/zodo-crm/backend', '/var/www/sales-zodo-crm/backend'];
async function main() {
  const processes = JSON.parse(cp.execFileSync('pm2', ['jlist'], { encoding: 'utf8' }));
  console.log(JSON.stringify({ processes: processes.map(p => ({ name: p.name, status: p.pm2_env.status, cwd: p.pm2_env.pm_cwd, script: p.pm2_env.pm_exec_path })) }));
  for (const root of paths) {
    const dotenv = require(`${root}/node_modules/dotenv`);
    const env = dotenv.parse(fs.readFileSync(`${root}/.env`));
    const { PrismaClient } = require(`${root}/node_modules/@prisma/client`);
    const db = new PrismaClient({ datasources: { db: { url: env.DATABASE_URL } } });
    try {
      console.log(JSON.stringify({ root, port: env.PORT, databaseAvailable: true,
        tenantCount: await db.tenant.count(),
        platformAdmins: await db.superAdmin.count({ where: { role: 'SUPER_ADMIN', isActive: true } }),
        bridgeExists: Boolean(await db.superAdmin.findUnique({ where: { email: 'platform-admin-bridge@zodo.internal' }, select: { id: true } })),
        bridgeConfigured: Boolean(env.SALES_ADMIN_EMAIL && env.SALES_ADMIN_PASSWORD),
        gatewayExists: fs.existsSync(`${root}/src/modules/super-admin/admin-sales-gateway.ts`),
      }));
    } finally { await db.$disconnect(); }
  }
}
main().catch(() => { console.error('VPS prerequisite inspection failed; no changes were made.'); process.exitCode = 1; });
