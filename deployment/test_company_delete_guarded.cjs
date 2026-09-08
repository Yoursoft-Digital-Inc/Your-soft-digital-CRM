'use strict';

// Real integration tests create and destroy their OWN temporary PostgreSQL cluster.
// No .env is loaded, no default datasource is used, and no existing database is touched.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawnSync } = require('node:child_process');
const { TARGETS, IDS } = require('./company_delete_preflight.cjs');
const guarded = require('./company_delete_guarded.cjs');
const prismaPath = [process.env.ZODO_TEST_PRISMA_CLIENT,
  path.resolve(__dirname, '../backend/node_modules/@prisma/client'),
  '/Users/lucifer/Your-soft-digital-CRM/backend/node_modules/@prisma/client',
].filter(Boolean).find((candidate) => fs.existsSync(candidate));
assert.ok(prismaPath, 'Install the backend Prisma client or set ZODO_TEST_PRISMA_CLIENT to its local module path');
const { PrismaClient } = require(prismaPath);
const OUTSIDE = '11111111-1111-4111-8111-111111111111';
let temporary, dataDirectory, prisma, started = false;

function command(binary, args) {
  const result = spawnSync(binary, args, { encoding: 'utf8', timeout: 30000 });
  assert.equal(result.status, 0, `${binary} failed: ${(result.stderr || result.error?.message || '').slice(-1500)}`);
  return result.stdout;
}
async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return port;
}
before(async () => {
  temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'zodo-guarded-purge-test-'));
  dataDirectory = path.join(temporary, 'data');
  const port = await freePort();
  command('initdb', ['-D', dataDirectory, '-A', 'trust', '--no-locale', '-E', 'UTF8', '-U', 'guarded_purge_test']);
  command('pg_ctl', ['-D', dataDirectory, '-l', path.join(temporary, 'server.log'), '-o',
    `-h 127.0.0.1 -p ${port} -F -c unix_socket_directories=${temporary}`, '-w', 'start']);
  started = true;
  command('createdb', ['-h', '127.0.0.1', '-p', String(port), '-U', 'guarded_purge_test', 'guarded_purge_tests']);
  const url = `postgresql://guarded_purge_test@127.0.0.1:${port}/guarded_purge_tests?schema=public&connection_limit=1`;
  prisma = new PrismaClient({ datasources: { db: { url } }, log: [] });
  await prisma.$connect();
  const identity = await prisma.$queryRawUnsafe('SELECT current_database() AS database, inet_server_port() AS port');
  assert.deepEqual(identity, [{ database: 'guarded_purge_tests', port }]);
});
after(async () => {
  if (prisma) await prisma.$disconnect();
  if (started) command('pg_ctl', ['-D', dataDirectory, '-m', 'fast', '-w', 'stop']);
  if (temporary) fs.rmSync(temporary, { recursive: true, force: true });
});

const DDL = [
  'CREATE TABLE "Tenant" ("id" text PRIMARY KEY, "name" text NOT NULL, "slug" text NOT NULL UNIQUE)',
  'CREATE TABLE "User" ("id" text PRIMARY KEY, "tenantId" text REFERENCES "Tenant"("id") ON DELETE SET NULL, "passwordHash" text NOT NULL)',
  'CREATE TABLE "RefreshToken" ("id" text PRIMARY KEY, "userId" text NOT NULL REFERENCES "User"("id") ON DELETE CASCADE, "token" text NOT NULL)',
  'CREATE TABLE "PasswordResetToken" ("id" text PRIMARY KEY, "userId" text NOT NULL REFERENCES "User"("id") ON DELETE CASCADE, "tokenHash" text NOT NULL)',
  'CREATE TABLE "UserPreferences" ("id" text PRIMARY KEY, "userId" text NOT NULL UNIQUE REFERENCES "User"("id") ON DELETE CASCADE, "theme" text NOT NULL)',
  'CREATE TABLE "Role" ("id" text PRIMARY KEY, "tenantId" text NOT NULL REFERENCES "Tenant"("id") ON DELETE CASCADE)',
  'CREATE TABLE "Employee" ("id" text PRIMARY KEY, "tenantId" text NOT NULL REFERENCES "Tenant"("id") ON DELETE CASCADE, "userId" text NOT NULL REFERENCES "User"("id") ON DELETE CASCADE, "roleId" text NOT NULL REFERENCES "Role"("id") ON DELETE RESTRICT)',
  'CREATE TABLE "Project" ("id" text PRIMARY KEY, "tenantId" text NOT NULL REFERENCES "Tenant"("id") ON DELETE CASCADE, UNIQUE ("id", "tenantId"))',
  'CREATE TABLE "ProjectMember" ("id" text PRIMARY KEY, "projectId" text NOT NULL REFERENCES "Project"("id") ON DELETE CASCADE, "employeeId" text NOT NULL REFERENCES "Employee"("id") ON DELETE CASCADE)',
  'CREATE TABLE "Wallet" ("id" text PRIMARY KEY, "tenantId" text NOT NULL REFERENCES "Tenant"("id") ON DELETE CASCADE, "balance" numeric(12,2) NOT NULL, "currency" text NOT NULL)',
  'CREATE TABLE "WalletTransaction" ("id" text PRIMARY KEY, "walletId" text NOT NULL REFERENCES "Wallet"("id") ON DELETE CASCADE)',
  'CREATE TABLE "ProjectStage" ("id" text PRIMARY KEY, "tenantId" text NOT NULL)',
  'CREATE TABLE "Crew" ("id" text PRIMARY KEY, "tenantId" text NOT NULL)',
  'CREATE TABLE "Supplier" ("id" text PRIMARY KEY, "tenantId" text NOT NULL)',
  'CREATE TABLE "PurchaseOrder" ("id" text PRIMARY KEY, "tenantId" text NOT NULL, "supplierId" text NOT NULL REFERENCES "Supplier"("id") ON DELETE RESTRICT, "projectId" text REFERENCES "Project"("id") ON DELETE SET NULL)',
];
beforeEach(async () => {
  await prisma.$executeRawUnsafe('DROP SCHEMA public CASCADE');
  await prisma.$executeRawUnsafe('CREATE SCHEMA public');
  for (const statement of DDL) await prisma.$executeRawUnsafe(statement);
  for (const [index, tenant] of [...TARGETS, { id: OUTSIDE, name: 'Preserved company', slug: 'preserved-company' }].entries()) {
    await prisma.$executeRawUnsafe('INSERT INTO "Tenant" VALUES ($1,$2,$3)', tenant.id, tenant.name, tenant.slug);
    await prisma.$executeRawUnsafe('INSERT INTO "User" VALUES ($1,$2,$3)', `u${index}`, tenant.id, `test-hash-${index}`);
    await prisma.$executeRawUnsafe('INSERT INTO "Role" VALUES ($1,$2)', `r${index}`, tenant.id);
    await prisma.$executeRawUnsafe('INSERT INTO "Employee" VALUES ($1,$2,$3,$4)', `e${index}`, tenant.id, index === 3 ? 'u0' : `u${index}`, `r${index}`);
    await prisma.$executeRawUnsafe('INSERT INTO "Wallet" VALUES ($1,$2,$3,$4)', `w${index}`, tenant.id, index === 0 ? 3504 : 0, 'CAD');
  }
  for (const [id, tenantId] of [['p0', IDS[0]], ['p1', IDS[0]], ['px', OUTSIDE]]) {
    await prisma.$executeRawUnsafe('INSERT INTO "Project" VALUES ($1,$2)', id, tenantId);
  }
  for (const table of ['ProjectStage', 'Crew', 'Supplier']) {
    await prisma.$executeRawUnsafe(`INSERT INTO "${table}" VALUES ($1,$2),($3,$4)`, 'owned', IDS[0], 'outside', OUTSIDE);
  }
  await prisma.$executeRawUnsafe('INSERT INTO "PurchaseOrder" VALUES ($1,$2,$3,$4),($5,$6,$7,$8)',
    'po0', IDS[0], 'owned', 'p0', 'pox', OUTSIDE, 'outside', 'px');
  await prisma.$executeRawUnsafe('INSERT INTO "ProjectMember" VALUES ($1,$2,$3),($4,$5,$6)', 'pm0', 'p0', 'e0', 'pmx', 'px', 'e3');
  await prisma.$executeRawUnsafe('INSERT INTO "WalletTransaction" VALUES ($1,$2),($3,$4)', 'wt0', 'w0', 'wtx', 'w3');
  await prisma.$executeRawUnsafe('INSERT INTO "RefreshToken" VALUES ($1,$2,$3)', 'rt0', 'u0', 'test-only-token');
  await prisma.$executeRawUnsafe('INSERT INTO "PasswordResetToken" VALUES ($1,$2,$3)', 'reset0', 'u0', 'test-only-reset-hash');
  await prisma.$executeRawUnsafe('INSERT INTO "UserPreferences" VALUES ($1,$2,$3)', 'pref0', 'u0', 'light');
});

async function snapshot() {
  const tables = await prisma.$queryRawUnsafe("SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename");
  const result = {};
  for (const { tablename } of tables) {
    result[tablename] = await prisma.$queryRawUnsafe(`SELECT to_jsonb(t) AS value FROM "public"."${tablename.replaceAll('"', '""')}" t ORDER BY to_jsonb(t)::text`);
  }
  return result;
}
function preview() {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
    return guarded.buildPlan(tx);
  }, { isolationLevel: 'RepeatableRead', timeout: 30000 });
}
function apply(expected, wrap = (tx) => tx) {
  return prisma.$transaction(async (tx) => {
    const wrapped = wrap(tx);
    const plan = await guarded.buildPlan(wrapped);
    return guarded.executePlan(wrapped, plan, expected || plan.fingerprint);
  }, { timeout: 30000 });
}
async function expectSafeAbort(run, pattern) {
  const before = await snapshot();
  await assert.rejects(run, pattern);
  assert.deepEqual(await snapshot(), before);
}

test('unit stable keys support composite unique indexes and reject nullable/expression candidates', () => {
  const table = { columns: [{ name: 'a', nullable: false }, { name: 'b', nullable: false }], keys: [],
    unique_indexes: [{ valid: true, ready: true, partial: false, expression: false, columns: ['a', 'b'] }] };
  assert.deepEqual(guarded.stableKey(table), ['a', 'b']);
  table.columns[1].nullable = true;
  assert.equal(guarded.stableKey(table), null);
  assert.deepEqual(guarded.childFirstOrder(new Map([['Tenant', new Set(['t'])], ['Employee', new Set(['e'])]]), [['Employee', 'Tenant']]), ['Employee', 'Tenant']);
});

test('real PostgreSQL successful cascades and scalar orphan removal preserve global accounts and other company', async () => {
  const before = await snapshot();
  const plan = await preview();
  const result = await apply(plan.fingerprint);
  assert.equal(result.preservation_verified, true);
  assert.equal(result.retained_users_detached, 3);
  assert.equal(result.global_users_after, '4');
  const after = await snapshot();
  assert.deepEqual(after.Tenant, before.Tenant.filter(({ value }) => value.id === OUTSIDE));
  for (const table of ['RefreshToken', 'PasswordResetToken', 'UserPreferences']) assert.deepEqual(after[table], before[table]);
  assert.equal(after.User.length, 4);
  assert.equal(after.User.filter(({ value }) => value.tenantId === null).length, 3);
  for (const table of ['ProjectStage', 'Crew', 'Supplier', 'PurchaseOrder', 'Employee']) {
    assert.deepEqual(after[table], before[table].filter(({ value }) => value.tenantId === OUTSIDE));
  }
  assert.deepEqual(after.ProjectMember, before.ProjectMember.filter(({ value }) => value.id === 'pmx'));
  assert.deepEqual(after.WalletTransaction, before.WalletTransaction.filter(({ value }) => value.id === 'wtx'));
});

for (const action of ['CASCADE', 'SET NULL', 'RESTRICT']) {
  test(`real PostgreSQL aborts cross-company ${action} inbound reference without changes`, async () => {
    await prisma.$executeRawUnsafe(`CREATE TABLE "CrossReference" ("id" text PRIMARY KEY, "tenantId" text NOT NULL,
      "projectId" text REFERENCES "Project"("id") ON DELETE ${action})`);
    await prisma.$executeRawUnsafe('INSERT INTO "CrossReference" VALUES ($1,$2,$3)', 'cross', OUTSIDE, 'p0');
    await expectSafeAbort(() => preview(), /CROSS_COMPANY|OUT_OF_SCOPE/);
  });
}

test('real PostgreSQL aborts fingerprint mismatch before changing rows', async () => {
  await expectSafeAbort(() => apply('0'.repeat(64)), /PREVIEW_CHANGED_ABORTED/);
});

test('real PostgreSQL aborts unexpected company trigger before changing rows', async () => {
  await prisma.$executeRawUnsafe('CREATE FUNCTION public.purge_test_trigger() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN OLD; END; $$');
  await prisma.$executeRawUnsafe('CREATE TRIGGER company_trigger BEFORE DELETE ON "Wallet" FOR EACH ROW EXECUTE FUNCTION public.purge_test_trigger()');
  await expectSafeAbort(() => preview(), /UNREVIEWED_TRIGGER/);
});

test('real PostgreSQL transaction rolls back earlier deletes when a later step fails', async () => {
  let deletedStatements = 0;
  await expectSafeAbort(() => apply(undefined, (tx) => ({
    $queryRawUnsafe: tx.$queryRawUnsafe.bind(tx),
    async $executeRawUnsafe(sql, ...parameters) {
      if (sql.startsWith('DELETE FROM "public"."Tenant"')) throw new Error('TEST_INJECTED_FAILURE');
      const result = await tx.$executeRawUnsafe(sql, ...parameters);
      if (sql.startsWith('DELETE ')) deletedStatements++;
      return result;
    },
  })), /TEST_INJECTED_FAILURE/);
  assert.ok(deletedStatements > 0, 'The test must reach a failure after real transactional deletes');
});

test('real PostgreSQL composite-key FK joins delete only exact matching descendants', async () => {
  await prisma.$executeRawUnsafe('CREATE TABLE "CompositeParent" ("a" text, "b" text, "tenantId" text NOT NULL, PRIMARY KEY ("a","b"))');
  await prisma.$executeRawUnsafe(`CREATE TABLE "CompositeChild" ("a" text NOT NULL, "b" text NOT NULL, "tag" text NOT NULL,
    UNIQUE ("a","b","tag"), FOREIGN KEY ("a","b") REFERENCES "CompositeParent"("a","b") ON DELETE CASCADE)`);
  await prisma.$executeRawUnsafe('INSERT INTO "CompositeParent" VALUES ($1,$2,$3),($4,$5,$6)', 'same', 'owned', IDS[0], 'same', 'outside', OUTSIDE);
  await prisma.$executeRawUnsafe('INSERT INTO "CompositeChild" VALUES ($1,$2,$3),($4,$5,$6)', 'same', 'owned', 'x', 'same', 'outside', 'x');
  const plan = await preview();
  assert.deepEqual(plan.tables.get('CompositeChild').key, ['a', 'b', 'tag']);
  await apply(plan.fingerprint);
  assert.deepEqual(await prisma.$queryRawUnsafe('SELECT "a","b","tag" FROM "CompositeChild"'), [{ a: 'same', b: 'outside', tag: 'x' }]);
});

test('real PostgreSQL aborts tenant-less ProjectMember linking owned Employee to outside Project', async () => {
  await prisma.$executeRawUnsafe('INSERT INTO "ProjectMember" VALUES ($1,$2,$3)', 'cross-owner', 'px', 'e0');
  await expectSafeAbort(() => preview(), /CROSS_COMPANY|OUT_OF_SCOPE/);
});

test('real PostgreSQL aborts composite implicit join linking owned Employee to outside Project', async () => {
  await prisma.$executeRawUnsafe(`CREATE TABLE "_Implicit" ("projectId" text NOT NULL, "projectTenant" text NOT NULL, "employeeId" text NOT NULL,
    UNIQUE ("projectId","projectTenant","employeeId"),
    FOREIGN KEY ("projectId","projectTenant") REFERENCES "Project"("id","tenantId") ON DELETE CASCADE,
    FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE)`);
  await prisma.$executeRawUnsafe('INSERT INTO "_Implicit" VALUES ($1,$2,$3)', 'px', OUTSIDE, 'e0');
  await expectSafeAbort(() => preview(), /CROSS_COMPANY|OUT_OF_SCOPE/);
});

test('real PostgreSQL rejects cascading company rows with null ownership', async () => {
  await prisma.$executeRawUnsafe(`CREATE TABLE "NullableOwned" ("id" text PRIMARY KEY, "tenantId" text,
    "projectId" text REFERENCES "Project"("id") ON DELETE CASCADE)`);
  await prisma.$executeRawUnsafe('INSERT INTO "NullableOwned" VALUES ($1,NULL,$2)', 'unowned', 'p0');
  await expectSafeAbort(() => preview(), /CROSS_COMPANY/);
});

test('real PostgreSQL rejects an unexpected cascade into an outside Tenant row', async () => {
  await prisma.$executeRawUnsafe('ALTER TABLE "Tenant" ADD "parentProjectId" text REFERENCES "Project"("id") ON DELETE CASCADE');
  await prisma.$executeRawUnsafe('UPDATE "Tenant" SET "parentProjectId" = $1 WHERE "id" = $2', 'p0', OUTSIDE);
  await expectSafeAbort(() => preview(), /CROSS_COMPANY/);
});

test('real PostgreSQL rejects data modification rewrite rules', async () => {
  await prisma.$executeRawUnsafe('CREATE RULE purge_test_noop AS ON DELETE TO "ProjectStage" DO INSTEAD NOTHING');
  await expectSafeAbort(() => preview(), /UNREVIEWED_DATA_MODIFICATION_RULES/);
});

test('real PostgreSQL preserved-data hash failure rolls back company deletion and unrelated mutation', async () => {
  let injected = false;
  await expectSafeAbort(() => apply(undefined, (tx) => ({
    $queryRawUnsafe: tx.$queryRawUnsafe.bind(tx),
    async $executeRawUnsafe(sql, ...parameters) {
      const result = await tx.$executeRawUnsafe(sql, ...parameters);
      if (sql.startsWith('DELETE ') && !injected) {
        injected = true;
        await tx.$executeRawUnsafe('UPDATE "User" SET "passwordHash" = $1 WHERE "id" = $2', 'test-modified-hash', 'u0');
      }
      return result;
    },
  })), /PRESERVED_DATA_CHANGED_ROLLBACK/);
  assert.equal(injected, true);
});
