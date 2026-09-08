#!/usr/bin/env node
'use strict';

// READ-ONLY production inventory for one explicitly approved three-company scope.
// This file contains no data-changing statement and never prints database rows,
// connection errors, credentials, user identities, trigger bodies, or secrets.
const { createRequire } = require('node:module');
const BACKEND_PACKAGE = '/var/www/zodo-crm/backend/package.json';
const BACKEND_ENV = '/var/www/zodo-crm/backend/.env';
const TARGETS = Object.freeze([
  Object.freeze({ id: 'a3089a1e-195f-4a66-8ee5-d6374a5d87f0', name: 'the mud house', slug: 'the-mud-house-ea701247' }),
  Object.freeze({ id: '63411c19-0251-4ab1-84dd-9e13b01099c6', name: 'SO', slug: 'so-588a8d4c' }),
  Object.freeze({ id: '6596bf6e-da7f-4ba9-9726-70677bb80c7a', name: 'Mithun-Baniya', slug: 'mithun-baniya-556bdd7b' }),
]);
const IDS = Object.freeze(TARGETS.map(({ id }) => id));
const ID_PARAMS = '$1::text, $2::text, $3::text';

class PreflightError extends Error {
  constructor(code) { super(code); this.code = code; }
}
function requireCondition(condition, code) {
  if (!condition) throw new PreflightError(code);
}
function quoteIdentifier(name) {
  requireCondition(typeof name === 'string' && name.length > 0 && !name.includes('\0'), 'INVALID_IDENTIFIER');
  return '"' + name.replaceAll('"', '""') + '"';
}
function qualified(table, schema = 'public') {
  return quoteIdentifier(schema) + '.' + quoteIdentifier(table);
}
async function select(tx, sql, parameters = []) {
  requireCondition(/^\s*(SELECT|WITH)\b/i.test(sql), 'NON_READ_QUERY_REJECTED');
  return tx.$queryRawUnsafe(sql, ...parameters);
}
function normalizedCounts(rows) {
  const values = new Map(rows.map((row) => [row.tenant_id, String(row.row_count)]));
  return TARGETS.map(({ id }) => ({ tenantId: id, count: values.get(id) || '0' }));
}

async function readCatalog(tx) {
  const tables = await select(tx, `
    SELECT c.oid::text AS oid, n.nspname AS schema, c.relname AS name,
           c.relrowsecurity AS row_level_security, c.relforcerowsecurity AS force_row_level_security,
           c.relispartition AS is_partition
    FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r'
    ORDER BY c.relname`);
  const columns = await select(tx, `
    SELECT c.relname AS table_name, a.attname AS name, a.attnum::int AS ordinal,
           pg_catalog.format_type(a.atttypid, a.atttypmod) AS type,
           tn.nspname AS type_schema, t.typname AS type_name,
           NOT a.attnotnull AS nullable, a.atthasdef AS has_default,
           a.attidentity::text AS identity_kind, a.attgenerated::text AS generated_kind
    FROM pg_catalog.pg_attribute a JOIN pg_catalog.pg_class c ON c.oid = a.attrelid
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_catalog.pg_type t ON t.oid = a.atttypid
    JOIN pg_catalog.pg_namespace tn ON tn.oid = t.typnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r' AND a.attnum > 0 AND NOT a.attisdropped
    ORDER BY c.relname, a.attnum`);
  const keys = await select(tx, `
    SELECT c.relname AS table_name, con.conname AS name, con.contype::text AS kind,
           con.condeferrable AS deferrable, con.condeferred AS initially_deferred,
           con.convalidated AS validated,
           ARRAY(SELECT a.attname::text FROM unnest(con.conkey) WITH ORDINALITY k(attnum, position)
                 JOIN pg_catalog.pg_attribute a ON a.attrelid = c.oid AND a.attnum = k.attnum
                 ORDER BY k.position) AS columns
    FROM pg_catalog.pg_constraint con JOIN pg_catalog.pg_class c ON c.oid = con.conrelid
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r' AND con.contype IN ('p', 'u')
    ORDER BY c.relname, con.contype, con.conname`);
  const uniqueIndexes = await select(tx, `
    SELECT c.relname AS table_name, ix.relname AS name, i.indisprimary AS is_primary,
           i.indisvalid AS valid, i.indisready AS ready,
           i.indpred IS NOT NULL AS partial, i.indexprs IS NOT NULL AS expression,
           ARRAY(SELECT a.attname::text FROM unnest(i.indkey::smallint[]) WITH ORDINALITY k(attnum, position)
                 LEFT JOIN pg_catalog.pg_attribute a ON a.attrelid = c.oid AND a.attnum = k.attnum
                 WHERE k.position <= i.indnkeyatts ORDER BY k.position) AS columns
    FROM pg_catalog.pg_index i JOIN pg_catalog.pg_class c ON c.oid = i.indrelid
    JOIN pg_catalog.pg_class ix ON ix.oid = i.indexrelid
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r' AND i.indisunique
    ORDER BY c.relname, ix.relname`);
  const foreignKeys = await select(tx, `
    SELECT con.oid::text AS oid, con.conname AS name,
           cn.nspname AS child_schema, child.relname AS child_table,
           pn.nspname AS parent_schema, parent.relname AS parent_table,
           ARRAY(SELECT a.attname::text FROM unnest(con.conkey) WITH ORDINALITY k(attnum, position)
                 JOIN pg_catalog.pg_attribute a ON a.attrelid = child.oid AND a.attnum = k.attnum
                 ORDER BY k.position) AS child_columns,
           ARRAY(SELECT a.attname::text FROM unnest(con.confkey) WITH ORDINALITY k(attnum, position)
                 JOIN pg_catalog.pg_attribute a ON a.attrelid = parent.oid AND a.attnum = k.attnum
                 ORDER BY k.position) AS parent_columns,
           con.confdeltype::text AS on_delete_code, con.confupdtype::text AS on_update_code,
           con.confmatchtype::text AS match_type, con.convalidated AS validated,
           con.condeferrable AS deferrable, con.condeferred AS initially_deferred
    FROM pg_catalog.pg_constraint con
    JOIN pg_catalog.pg_class child ON child.oid = con.conrelid
    JOIN pg_catalog.pg_namespace cn ON cn.oid = child.relnamespace
    JOIN pg_catalog.pg_class parent ON parent.oid = con.confrelid
    JOIN pg_catalog.pg_namespace pn ON pn.oid = parent.relnamespace
    WHERE con.contype = 'f' AND (cn.nspname = 'public' OR pn.nspname = 'public')
    ORDER BY cn.nspname, child.relname, con.conname`);
  const triggers = await select(tx, `
    SELECT n.nspname AS schema, c.relname AS table_name, t.tgname AS name,
           t.tgenabled::text AS enabled, t.tgtype::int AS type_mask,
           t.tgconstraint <> 0 AS is_constraint, t.tgdeferrable AS deferrable,
           t.tginitdeferred AS initially_deferred,
           fn.nspname AS function_schema, p.proname AS function_name
    FROM pg_catalog.pg_trigger t JOIN pg_catalog.pg_class c ON c.oid = t.tgrelid
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_catalog.pg_proc p ON p.oid = t.tgfoid
    JOIN pg_catalog.pg_namespace fn ON fn.oid = p.pronamespace
    WHERE n.nspname = 'public' AND NOT t.tgisinternal ORDER BY c.relname, t.tgname`);
  const unusualTables = await select(tx, `
    SELECT n.nspname AS schema, c.relname AS name, c.relkind::text AS kind,
           c.relispartition AS is_partition
    FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname NOT LIKE 'pg_%' AND n.nspname <> 'information_schema'
      AND c.relkind IN ('r', 'p', 'f')
      AND (n.nspname <> 'public' OR c.relkind <> 'r' OR c.relispartition)
    ORDER BY n.nspname, c.relname`);
  const actions = { a: 'NO ACTION', r: 'RESTRICT', c: 'CASCADE', n: 'SET NULL', d: 'SET DEFAULT' };
  return {
    tables: tables.map((table) => ({ ...table,
      columns: columns.filter((column) => column.table_name === table.name).map(({ table_name, ...column }) => column),
      keys: keys.filter((key) => key.table_name === table.name).map(({ table_name, ...key }) => key),
      unique_indexes: uniqueIndexes.filter((index) => index.table_name === table.name).map(({ table_name, ...index }) => index),
    })),
    foreign_keys: foreignKeys.map((fk) => ({ ...fk, on_delete: actions[fk.on_delete_code] || 'UNKNOWN' })),
    user_defined_triggers: triggers,
    unusual_tables: unusualTables,
  };
}

function assertColumns(catalog, tableName, columns) {
  const table = catalog.tables.find((value) => value.name === tableName && value.schema === 'public');
  requireCondition(table && columns.every((name) => table.columns.some((column) => column.name === name)),
    'EXPECTED_SCHEMA_MISSING_' + tableName.toUpperCase());
}

async function readPreflight(tx) {
  const settings = await select(tx, `SELECT current_setting('transaction_read_only') AS read_only,
    current_setting('transaction_isolation') AS isolation,
    current_setting('statement_timeout') AS statement_timeout,
    current_setting('lock_timeout') AS lock_timeout,
    current_setting('idle_in_transaction_session_timeout') AS idle_timeout,
    transaction_timestamp() AS snapshot_time`);
  requireCondition(settings[0]?.read_only === 'on' && settings[0]?.isolation === 'repeatable read', 'READ_ONLY_SNAPSHOT_REQUIRED');
  const catalog = await readCatalog(tx);
  assertColumns(catalog, 'Tenant', ['id', 'name', 'slug']);
  assertColumns(catalog, 'User', ['id', 'tenantId']);
  assertColumns(catalog, 'Employee', ['userId', 'tenantId']);
  assertColumns(catalog, 'Wallet', ['tenantId', 'balance', 'currency']);
  const identities = await select(tx, `SELECT "id", "name", "slug" FROM "public"."Tenant"
    WHERE "id"::text IN (${ID_PARAMS}) ORDER BY "id"`, IDS);
  requireCondition(identities.length === TARGETS.length, 'EXACT_TARGET_COUNT_MISMATCH');
  for (const expected of TARGETS) {
    const row = identities.find(({ id }) => id === expected.id);
    requireCondition(row && row.name === expected.name && row.slug === expected.slug, 'EXACT_TARGET_IDENTITY_MISMATCH');
  }
  const tenantTables = catalog.tables.filter((table) => table.name !== 'User' &&
    table.columns.some((column) => column.name === 'tenantId'));
  const counts = [];
  for (const table of tenantTables) {
    const rows = await select(tx, `SELECT "tenantId"::text AS tenant_id, count(*)::text AS row_count
      FROM ${qualified(table.name)} WHERE "tenantId"::text IN (${ID_PARAMS}) GROUP BY "tenantId"`, IDS);
    counts.push({ table: table.name, by_tenant: normalizedCounts(rows) });
  }
  const primaryUsers = await select(tx, `SELECT "tenantId"::text AS tenant_id, count(*)::text AS row_count
    FROM "public"."User" WHERE "tenantId"::text IN (${ID_PARAMS}) GROUP BY "tenantId"`, IDS);
  const users = await select(tx, `WITH selected_users AS (
      SELECT "id" AS user_id FROM "public"."User" WHERE "tenantId"::text IN (${ID_PARAMS})
      UNION SELECT "userId" AS user_id FROM "public"."Employee" WHERE "tenantId"::text IN (${ID_PARAMS})
    ) SELECT
      (SELECT count(*)::text FROM "public"."User") AS global_user_count,
      (SELECT count(*)::text FROM selected_users) AS linked_user_count,
      (SELECT count(*)::text FROM "public"."Employee" e JOIN selected_users u ON e."userId" = u.user_id
       WHERE e."tenantId"::text NOT IN (${ID_PARAMS})) AS other_tenant_membership_count,
      (SELECT count(DISTINCT e."userId")::text FROM "public"."Employee" e JOIN selected_users u ON e."userId" = u.user_id
       WHERE e."tenantId"::text NOT IN (${ID_PARAMS})) AS linked_users_with_other_tenant_memberships`, IDS);
  const wallets = await select(tx, `SELECT "tenantId"::text AS tenant_id, "balance"::text AS balance, "currency"
    FROM "public"."Wallet" WHERE "tenantId"::text IN (${ID_PARAMS}) ORDER BY "tenantId"`, IDS);
  return {
    format_version: 1,
    operation: 'company-delete-read-only-preflight',
    scope: { tenants: TARGETS, preserve_global_users: true, database_mutations: false, file_mutations: false },
    transaction: settings[0],
    counts: { tenant_tables: counts, users: { ...users[0], primary_tenant_counts: normalizedCounts(primaryUsers) }, wallets },
    catalog,
    limitations: ['Counts are inventory, not a deletion-closure or cross-company-reference proof.',
      'No data-changing statement, external cancellation, upload removal, or production deletion is performed.'],
  };
}

async function main() {
  let prisma;
  try {
    requireCondition(process.argv.length === 2, 'NO_ARGUMENTS_ACCEPTED');
    const deployedRequire = createRequire(BACKEND_PACKAGE);
    const envResult = deployedRequire('dotenv').config({ path: BACKEND_ENV, override: true, quiet: true });
    requireCondition(!envResult.error, 'DEPLOYED_ENV_UNAVAILABLE');
    const { PrismaClient } = deployedRequire('@prisma/client');
    prisma = new PrismaClient({ log: [] });
    const result = await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
      await tx.$executeRawUnsafe("SET LOCAL statement_timeout = '15s'");
      await tx.$executeRawUnsafe("SET LOCAL lock_timeout = '3s'");
      await tx.$executeRawUnsafe("SET LOCAL idle_in_transaction_session_timeout = '30s'");
      return readPreflight(tx);
    }, { isolationLevel: 'RepeatableRead', maxWait: 10000, timeout: 180000 });
    // Compact report keeps individual CI log lines below transport limits. The
    // complete catalog remains available to the guarded operation via exports.
    const report = { ...result, counts: { ...result.counts,
      tenant_tables: result.counts.tenant_tables.filter((t) => t.by_tenant.some((r) => r.count !== '0')) },
      catalog: { table_count: result.catalog.tables.length, foreign_key_count: result.catalog.foreign_keys.length,
        user_defined_triggers: result.catalog.user_defined_triggers, unusual_tables: result.catalog.unusual_tables,
        rls_tables: result.catalog.tables.filter((t) => t.row_level_security || t.force_row_level_security).map((t) => t.name) } };
    process.stdout.write(JSON.stringify(report, (_key, value) => typeof value === 'bigint' ? value.toString() : value) + '\n');
  } catch (error) {
    const code = error instanceof PreflightError ? error.code : 'PREFLIGHT_FAILED_NO_DATA_CHANGED';
    process.stderr.write(JSON.stringify({ operation: 'company-delete-read-only-preflight', ok: false, code }) + '\n');
    process.exitCode = 1;
  } finally {
    if (prisma) await prisma.$disconnect().catch(() => {});
  }
}

module.exports = { TARGETS, IDS, ID_PARAMS, quoteIdentifier, qualified, select, normalizedCounts, readCatalog, readPreflight, PreflightError };
if (require.main === module) main();
