#!/usr/bin/env node
'use strict';

// One-time, exact-ID database maintenance. Preview is the default. No application
// code, global login identities, external files, or third-party services are changed.
const { createRequire } = require('node:module');
const { createHash } = require('node:crypto');
const { TARGETS, IDS, readCatalog, qualified, quoteIdentifier: qi } = require('./company_delete_preflight.cjs');
const PROTECTED = new Set(['User', 'RefreshToken', 'PasswordResetToken', 'UserPreferences',
  'OAuthLoginCode', 'SuperAdmin', 'AdminAuditLog', 'Permission', 'DemoRequest', '_prisma_migrations']);
const MAX_ROWS = 20000;
class GuardError extends Error {}
function check(ok, code) { if (!ok) throw new GuardError(code); }
const digest = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const query = (tx, sql, values = []) => tx.$queryRawUnsafe(sql, ...values);
const hasTenant = (t) => t.columns.some((c) => c.name === 'tenantId');
function stableKey(table) {
  const candidates = [
    ...table.keys.filter((k) => k.validated && !k.deferrable).sort((a, b) => a.kind.localeCompare(b.kind)),
    ...table.unique_indexes.filter((k) => k.valid && k.ready && !k.partial && !k.expression),
  ];
  const key = candidates.find((k) => k.columns.length && k.columns.every((name) =>
    table.columns.some((c) => c.name === name && !c.nullable)));
  return key?.columns || null;
}
function keySql(table, alias = 't') {
  check(table.key, 'NO_STABLE_KEY_' + table.name);
  return `jsonb_build_array(${table.key.map((c) => `${alias}.${qi(c)}`).join(', ')})::text`;
}
function keyFilter(table, alias = 't', parameter = '$1') {
  return `${keySql(table, alias)} = ANY(${parameter}::text[])`;
}
function catalogGuard(catalog) {
  check(catalog.unusual_tables.length === 0, 'UNEXPECTED_NONSTANDARD_TABLES');
  for (const table of catalog.tables) {
    check(table.schema === 'public' && !table.is_partition && !table.row_level_security && !table.force_row_level_security,
      'UNSUPPORTED_TABLE_' + table.name);
    table.key = stableKey(table);
  }
  for (const fk of catalog.foreign_keys) {
    check(fk.child_schema === 'public' && fk.parent_schema === 'public' && fk.validated,
      'UNSUPPORTED_FOREIGN_KEY_' + fk.name);
    check(['a', 'r', 'c', 'n', 'd'].includes(fk.on_delete_code), 'UNKNOWN_FK_ACTION');
    check(fk.child_columns.length === fk.parent_columns.length && fk.child_columns.length > 0, 'INVALID_FK_COLUMNS');
    check(fk.parent_table !== 'User' || !fk.parent_columns.includes('tenantId'), 'SECONDARY_USER_TENANT_UPDATE_REFERENCE');
  }
}
function userNullException(fk) {
  return fk.child_table === 'User' && fk.parent_table === 'Tenant' && fk.on_delete_code === 'n'
    && JSON.stringify(fk.child_columns) === '["tenantId"]' && JSON.stringify(fk.parent_columns) === '["id"]';
}
async function referenceRows(tx, fk, tables, keys) {
  const parent = tables.get(fk.parent_table), child = tables.get(fk.child_table);
  check(parent && child, 'FK_TABLE_NOT_CATALOGUED');
  const join = fk.child_columns.map((name, i) => `c.${qi(name)} = p.${qi(fk.parent_columns[i])}`).join(' AND ');
  return query(tx, `SELECT DISTINCT ${keySql(child, 'c')} AS key,
    ${child.name === 'Tenant' ? 'c."id"::text' : hasTenant(child) ? 'c."tenantId"::text' : 'NULL::text'} AS tenant_id
    FROM ${qualified(child.name)} c JOIN ${qualified(parent.name)} p ON ${join}
    WHERE ${keyFilter(parent, 'p')} LIMIT ${MAX_ROWS + 1}`, [[...keys]]);
}
function addRows(closure, table, rows) {
  check(!PROTECTED.has(table.name), 'PROTECTED_TABLE_IN_DELETION_' + table.name);
  check(rows.length <= MAX_ROWS, 'ROW_LIMIT_EXCEEDED');
  let changed = false;
  for (const row of rows) {
    check((!hasTenant(table) && table.name !== 'Tenant') || IDS.includes(row.tenant_id), 'CROSS_COMPANY_CASCADE_' + table.name);
    if (!closure.has(table.name)) closure.set(table.name, new Set());
    if (!closure.get(table.name).has(row.key)) { closure.get(table.name).add(row.key); changed = true; }
  }
  check([...closure.values()].reduce((n, keys) => n + keys.size, 0) <= MAX_ROWS, 'TOTAL_ROW_LIMIT_EXCEEDED');
  return changed;
}
function childFirstOrder(closure, edges) {
  const remaining = new Set([...closure.keys()].filter((name) => closure.get(name).size));
  const order = [];
  while (remaining.size) {
    const ready = [...remaining].sort().filter((parent) => !edges.some(([child, p]) =>
      p === parent && child !== parent && remaining.has(child)));
    check(ready.length > 0, 'CYCLIC_POPULATED_DEPENDENCIES');
    for (const table of ready) { order.push(table); remaining.delete(table); }
  }
  return order;
}
async function rowDigest(tx, table, keys, outside = false, normalizeUsers = false) {
  let value = 'to_jsonb(t)';
  if (normalizeUsers) value = `CASE WHEN t."tenantId"::text = ANY($2::text[])
    THEN jsonb_set(to_jsonb(t), '{tenantId}', 'null'::jsonb) ELSE to_jsonb(t) END`;
  const values = [[...keys]];
  if (normalizeUsers) values.push(IDS);
  const result = await query(tx, `SELECT count(*)::text AS count,
    md5(COALESCE(string_agg(md5((${value})::text), '' ORDER BY ${keySql(table)}), '')) AS hash
    FROM ${qualified(table.name)} t WHERE ${outside ? 'NOT ' : ''}(${keyFilter(table)})`, values);
  return result[0];
}
async function validateOwnership(tx, catalog, tables, closure) {
  // A join row without tenantId may cascade from two different owners. Follow
  // its surviving parents as well, so deleting a target employee cannot silently
  // remove membership in an unrelated project/chat/file/client group.
  const seen = new Map([...closure].map(([name, keys]) => [name, new Set(keys)]));
  const pending = [...seen].map(([name, keys]) => [name, [...keys]]);
  let inspected = 0;
  while (pending.length) {
    const [name, keys] = pending.shift();
    for (const fk of catalog.foreign_keys.filter((f) => f.child_table === name && !PROTECTED.has(f.parent_table))) {
      const child = tables.get(name), parent = tables.get(fk.parent_table);
      const join = fk.child_columns.map((column, i) => `c.${qi(column)} = p.${qi(fk.parent_columns[i])}`).join(' AND ');
      const owner = parent.name === 'Tenant' ? 'p."id"::text' : hasTenant(parent) ? 'p."tenantId"::text' : 'NULL::text';
      const rows = await query(tx, `SELECT DISTINCT ${keySql(parent, 'p')} AS key, ${owner} AS tenant_id
        FROM ${qualified(name)} c JOIN ${qualified(parent.name)} p ON ${join}
        WHERE ${keyFilter(child, 'c')} LIMIT ${MAX_ROWS + 1}`, [keys]);
      check(rows.length <= MAX_ROWS, 'OWNERSHIP_ROW_LIMIT');
      const added = [];
      if (!seen.has(parent.name)) seen.set(parent.name, new Set());
      for (const row of rows) {
        check((!hasTenant(parent) && parent.name !== 'Tenant') || IDS.includes(row.tenant_id),
          'CROSS_COMPANY_PARENT_' + fk.name);
        if (!seen.get(parent.name).has(row.key)) { seen.get(parent.name).add(row.key); added.push(row.key); }
      }
      if (added.length) { pending.push([parent.name, added]); inspected += added.length; }
      check(inspected <= MAX_ROWS, 'OWNERSHIP_TOTAL_ROW_LIMIT');
    }
  }
}
async function buildPlan(tx) {
  const catalog = await readCatalog(tx);
  catalogGuard(catalog);
  const rules = await query(tx, `SELECT count(*)::text AS count FROM pg_catalog.pg_rewrite r
    JOIN pg_catalog.pg_class c ON c.oid = r.ev_class
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND r.ev_type <> '1' AND r.ev_enabled <> 'D'`);
  check(rules[0].count === '0', 'UNREVIEWED_DATA_MODIFICATION_RULES');
  const tables = new Map(catalog.tables.map((t) => [t.name, t]));
  check(tables.has('Tenant') && tables.has('User'), 'REQUIRED_TABLES_MISSING');
  const identities = await query(tx, 'SELECT "id", "name", "slug" FROM "public"."Tenant" WHERE "id"::text = ANY($1::text[]) ORDER BY "id"', [IDS]);
  check(identities.length === 3, 'EXACT_THREE_TARGETS_REQUIRED');
  for (const expected of TARGETS) check(identities.some((r) => r.id === expected.id && r.name === expected.name && r.slug === expected.slug), 'IDENTITY_MISMATCH');
  const closure = new Map();
  for (const table of catalog.tables) {
    if ((hasTenant(table) && table.name !== 'User') || table.name === 'Tenant') {
      check(!PROTECTED.has(table.name), 'NEW_PROTECTED_TENANT_TABLE');
      const column = table.name === 'Tenant' ? 'id' : 'tenantId';
      const rows = await query(tx, `SELECT ${keySql(table)} AS key, t.${qi(column)}::text AS tenant_id
        FROM ${qualified(table.name)} t WHERE t.${qi(column)}::text = ANY($1::text[]) LIMIT ${MAX_ROWS + 1}`, [IDS]);
      addRows(closure, table, rows);
    }
  }
  let changed = true, passes = 0;
  while (changed) {
    check(++passes <= catalog.tables.length + 1, 'CLOSURE_DID_NOT_CONVERGE');
    changed = false;
    for (const fk of catalog.foreign_keys) {
      if (fk.on_delete_code !== 'c' || !closure.get(fk.parent_table)?.size) continue;
      const rows = await referenceRows(tx, fk, tables, closure.get(fk.parent_table));
      if (rows.length) changed = addRows(closure, tables.get(fk.child_table), rows) || changed;
    }
  }
  const edges = [], allowedUserKeys = new Set(), allowedUserMappings = new Map();
  for (const fk of catalog.foreign_keys) {
    if (!closure.get(fk.parent_table)?.size) continue;
    const rows = await referenceRows(tx, fk, tables, closure.get(fk.parent_table));
    check(rows.length <= MAX_ROWS, 'INBOUND_ROW_LIMIT_EXCEEDED');
    for (const row of rows) {
      if (closure.get(fk.child_table)?.has(row.key)) edges.push([fk.child_table, fk.parent_table]);
      else if (userNullException(fk) && IDS.includes(row.tenant_id)) {
        allowedUserKeys.add(row.key);
        allowedUserMappings.set(row.key, row.tenant_id);
      }
      else throw new GuardError('OUT_OF_SCOPE_REFERENCE_' + fk.name);
    }
  }
  const protectedTables = new Set([...closure.keys(), ...PROTECTED]);
  for (const trigger of catalog.user_defined_triggers) {
    check(trigger.enabled === 'D' || !protectedTables.has(trigger.table_name), 'UNREVIEWED_TRIGGER_' + trigger.table_name);
  }
  await validateOwnership(tx, catalog, tables, closure);
  const order = childFirstOrder(closure, edges);
  const scope = [];
  for (const name of order) scope.push({ table: name, ...await rowDigest(tx, tables.get(name), closure.get(name)) });
  return { catalog, tables, closure, order, allowedUserKeys, scope,
    fingerprint: digest({ scope, catalog, targets: TARGETS, users_to_detach: [...allowedUserMappings].sort() }) };
}
async function preservationSnapshot(tx, plan) {
  const result = {};
  const names = new Set([...plan.closure.keys(), ...PROTECTED]);
  for (const name of [...names].sort()) {
    const table = plan.tables.get(name);
    if (!table) continue;
    result[name] = await rowDigest(tx, table, plan.closure.get(name) || new Set(), true, name === 'User');
  }
  return result;
}
async function executePlan(tx, plan, expectedFingerprint) {
  check(/^[a-f0-9]{64}$/.test(expectedFingerprint || ''), 'EXPECTED_FINGERPRINT_REQUIRED');
  check(plan.fingerprint === expectedFingerprint, 'PREVIEW_CHANGED_ABORTED');
  const before = await preservationSnapshot(tx, plan);
  const removed = [];
  for (const name of plan.order) {
    const table = plan.tables.get(name), keys = plan.closure.get(name);
    const count = await tx.$executeRawUnsafe(`DELETE FROM ${qualified(name)} t WHERE ${keyFilter(table)}`, [...keys]);
    check(count === keys.size, 'DELETE_COUNT_MISMATCH_' + name);
    removed.push({ table: name, count });
  }
  // Every scalar tenantId is checked, including the 17 models without a direct
  // Tenant FK. Retained users must no longer point to missing tenant records.
  for (const table of plan.catalog.tables) {
    if (!hasTenant(table) && table.name !== 'Tenant') continue;
    const column = table.name === 'Tenant' ? 'id' : 'tenantId';
    const rows = await query(tx, `SELECT count(*)::text AS count FROM ${qualified(table.name)}
      WHERE ${qi(column)}::text = ANY($1::text[])`, [IDS]);
    check(rows[0].count === '0', 'REMAINING_COMPANY_ROWS_' + table.name);
  }
  const after = await preservationSnapshot(tx, plan);
  check(JSON.stringify(before) === JSON.stringify(after), 'PRESERVED_DATA_CHANGED_ROLLBACK');
  return { operation: 'company-delete-committed', tenants: TARGETS, removed,
    total_removed: removed.reduce((n, row) => n + row.count, 0),
    retained_users_detached: plan.allowedUserKeys.size,
    global_users_before: before.User.count, global_users_after: after.User.count,
    preservation_verified: true, remaining_company_owned_rows: 0,
    uploaded_files_changed: false, external_services_changed: false };
}
async function verifyDeletion(tx) {
  const catalog = await readCatalog(tx);
  catalogGuard(catalog);
  let checked = 0;
  for (const table of catalog.tables) {
    if (!hasTenant(table) && table.name !== 'Tenant') continue;
    const column = table.name === 'Tenant' ? 'id' : 'tenantId';
    const rows = await query(tx, `SELECT count(*)::text AS count FROM ${qualified(table.name)}
      WHERE ${qi(column)}::text = ANY($1::text[])`, [IDS]);
    check(rows[0].count === '0', 'VERIFICATION_REMAINING_ROWS_' + table.name);
    checked++;
  }
  // Exact emails supplied by the operator, used only as bound query parameters.
  // Neither passwords, sessions, nor user-record contents are printed.
  const emails = ['sifoka6715@badgerhole.com', 'sourabhsingh123789@gmail.com', 'luciferm0607@gmail.com'];
  const users = await query(tx, `SELECT count(*)::text AS retained,
    count(*) FILTER (WHERE "tenantId" IS NULL)::text AS detached FROM "public"."User"
    WHERE "email" = ANY($1::text[])`, [emails]);
  check(users[0].retained === '3' && users[0].detached === '3', 'VERIFICATION_RETAINED_USERS_MISMATCH');
  return { operation: 'company-delete-independent-verification', companies_absent: 3,
    ownership_tables_checked: checked, remaining_company_owned_rows: 0,
    specified_login_accounts_preserved: 3, read_only: true };
}
async function main() {
  let prisma;
  try {
    const [mode = 'preview', fingerprint] = process.argv.slice(2);
    check((['preview', 'verify'].includes(mode) && process.argv.length <= 3) ||
      (mode === 'apply' && process.argv.length === 4), 'INVALID_INVOCATION');
    const deployedRequire = createRequire('/var/www/zodo-crm/backend/package.json');
    const env = deployedRequire('dotenv').config({ path: '/var/www/zodo-crm/backend/.env', override: true, quiet: true });
    check(!env.error, 'DEPLOYED_ENV_UNAVAILABLE');
    const { PrismaClient } = deployedRequire('@prisma/client');
    prisma = new PrismaClient({ log: [] });
    const result = await prisma.$transaction(async (tx) => {
      if (mode !== 'apply') await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
      await tx.$executeRawUnsafe("SET LOCAL statement_timeout = '10s'");
      await tx.$executeRawUnsafe("SET LOCAL lock_timeout = '3s'");
      await tx.$executeRawUnsafe("SET LOCAL idle_in_transaction_session_timeout = '20s'");
      if (mode === 'verify') return verifyDeletion(tx);
      if (mode === 'apply') {
        // Brief write locks eliminate ownership/relationship races. SELECT reads
        // continue normally. Lock contention or any guard failure rolls back.
        const catalog = await readCatalog(tx);
        catalogGuard(catalog);
        await tx.$executeRawUnsafe('LOCK TABLE ' + catalog.tables.map((t) => qualified(t.name)).sort().join(', ') + ' IN SHARE ROW EXCLUSIVE MODE');
      }
      const plan = await buildPlan(tx);
      if (mode === 'preview') return { operation: 'company-delete-preview', fingerprint: plan.fingerprint,
        scope: plan.scope.map(({ table, count }) => ({ table, count })),
        total_rows: plan.scope.reduce((n, r) => n + Number(r.count), 0),
        retained_users_to_detach: plan.allowedUserKeys.size, cross_company_effects: 0,
        data_changed: false };
      return executePlan(tx, plan, fingerprint);
    }, { isolationLevel: mode !== 'apply' ? 'RepeatableRead' : 'ReadCommitted', maxWait: 5000, timeout: 60000 });
    process.stdout.write(JSON.stringify(result) + '\n');
  } catch (error) {
    const code = error instanceof GuardError ? error.message : 'MAINTENANCE_FAILED_TRANSACTION_NOT_CONFIRMED';
    process.stderr.write(JSON.stringify({ ok: false, code }) + '\n');
    process.exitCode = 1;
  } finally { if (prisma) await prisma.$disconnect().catch(() => {}); }
}
module.exports = { PROTECTED, GuardError, stableKey, keySql, catalogGuard, userNullException,
  childFirstOrder, validateOwnership, buildPlan, preservationSnapshot, executePlan };
if (require.main === module) main();
