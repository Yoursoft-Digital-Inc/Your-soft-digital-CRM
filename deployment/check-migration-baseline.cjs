// Stops a release before `prisma migrate deploy` while an existing database still
// carries the old migration history but has not been switched to 0_baseline.
// Fresh databases and already-switched databases pass. Read-only: never writes.
const path = require('node:path');

const BASELINE = '0_baseline';

function decide(rows) {
  if (rows === null) return { ok: true, reason: 'fresh database (no migration table)' };
  const names = new Set(rows.map((row) => row.migration_name));
  if (names.has(BASELINE)) return { ok: true, reason: 'baseline recorded' };
  if (names.size === 0) return { ok: true, reason: 'fresh database (empty migration table)' };
  return {
    ok: false,
    reason: [
      `This database has the old migration history but ${BASELINE} is not recorded.`,
      'Run the one-time switch in backend/prisma/MIGRATIONS.md, then re-run the release.',
    ].join('\n'),
  };
}

async function readAppliedMigrations(prisma) {
  const [{ exists }] = await prisma.$queryRawUnsafe(
    "SELECT to_regclass('public._prisma_migrations') IS NOT NULL AS exists",
  );
  if (!exists) return null;
  return prisma.$queryRawUnsafe(
    'SELECT migration_name FROM "_prisma_migrations" WHERE rolled_back_at IS NULL AND finished_at IS NOT NULL',
  );
}

async function main() {
  const { PrismaClient } = require(require.resolve('@prisma/client', { paths: [process.cwd(), path.join(__dirname, '../backend')] }));
  const prisma = new PrismaClient();
  try {
    const result = decide(await readAppliedMigrations(prisma));
    console.log(`[migration-baseline] ${result.reason}`);
    if (!result.ok) process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

module.exports = { decide, BASELINE };
if (require.main === module) {
  main().catch((error) => {
    console.error('[migration-baseline] check failed:', error.message);
    process.exitCode = 1;
  });
}
