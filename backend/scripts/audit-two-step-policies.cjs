// Run after 20260919140000_verified_two_step_activation. Counts only, no policy writes.
require('dotenv').config();
const { PrismaClient } = require('@prisma/client');

async function auditTwoStepPolicies(prisma) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SET TRANSACTION READ ONLY`;
    const [counts] = await tx.$queryRaw`
      WITH policies AS (
        SELECT
          COALESCE(NULLIF("integrations"->'securitySettings'->>'enforce2FA', ''),
                   "integrations"->'securitySettings'->>'requireMfa') AS legacy,
          (NULLIF("mfaActivationId", '') IS NOT NULL AND "mfaActivatedAt" IS NOT NULL
            AND NULLIF("mfaActivatedBy", '') IS NOT NULL) AS active,
          ("mfaActivationId" IS NOT NULL OR "mfaActivatedAt" IS NOT NULL
            OR "mfaActivatedBy" IS NOT NULL) AS any_marker
        FROM "TenantSettings"
      )
      SELECT COUNT(*)::int AS "totalSettings",
        COUNT(*) FILTER (WHERE legacy = 'true')::int AS "legacyTrue",
        COUNT(*) FILTER (WHERE legacy = 'false')::int AS "legacyFalse",
        COUNT(*) FILTER (WHERE legacy IS NULL)::int AS "legacyUnset",
        COUNT(*) FILTER (WHERE legacy IS NOT NULL AND legacy NOT IN ('true', 'false'))::int AS "legacyOther",
        COUNT(*) FILTER (WHERE active)::int AS "activeMarkers",
        COUNT(*) FILTER (WHERE legacy = 'true' AND NOT active)::int AS "legacyTrueInactive",
        COUNT(*) FILTER (WHERE any_marker AND NOT active)::int AS "incompleteMarkers"
      FROM policies`;
    const keys = ['totalSettings', 'legacyTrue', 'legacyFalse', 'legacyUnset', 'legacyOther', 'activeMarkers', 'legacyTrueInactive', 'incompleteMarkers'];
    return Object.fromEntries(keys.map((key) => {
      if (!Number.isSafeInteger(counts?.[key]) || counts[key] < 0) throw new Error('Invalid audit result');
      return [key, counts[key]];
    }));
  });
}

if (require.main === module) {
  const prisma = new PrismaClient({ log: [] });
  auditTwoStepPolicies(prisma)
    .then((counts) => process.stdout.write(`${JSON.stringify(counts)}\n`))
    .catch(() => {
      process.stderr.write('Two-step policy audit failed. Verify database access and the required additive migration.\n');
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}

module.exports = { auditTwoStepPolicies };
