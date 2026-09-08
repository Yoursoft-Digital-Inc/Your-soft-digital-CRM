'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const preflight = require('./company_delete_preflight.cjs');

function makeTx({ identities = preflight.TARGETS, readOnly = 'on' } = {}) {
  const tableColumns = {
    Tenant: ['id', 'name', 'slug'], User: ['id', 'tenantId'],
    Employee: ['id', 'userId', 'tenantId'], Wallet: ['id', 'tenantId', 'balance', 'currency'],
    ProjectStage: ['id', 'tenantId'], _Implicit: ['A', 'B'],
  };
  const calls = [];
  return {
    calls,
    async $queryRawUnsafe(sql, ...parameters) {
      calls.push({ sql, parameters });
      if (sql.includes("current_setting('transaction_read_only')")) return [{ read_only: readOnly, isolation: 'repeatable read' }];
      if (sql.includes('SELECT c.oid::text AS oid')) return Object.keys(tableColumns).map((name, index) => ({
        oid: String(index + 1), schema: 'public', name, row_level_security: false,
        force_row_level_security: false, is_partition: false,
      }));
      if (sql.includes('pg_catalog.format_type')) return Object.entries(tableColumns).flatMap(([table_name, names]) =>
        names.map((name, ordinal) => ({ table_name, name, ordinal, type: 'text', nullable: name === 'tenantId' && table_name === 'User' })));
      if (sql.includes("con.contype IN ('p', 'u')")) return [{ table_name: 'Tenant', name: 'Tenant_pkey', kind: 'p', columns: ['id'], validated: true }];
      if (sql.includes('i.indisunique')) return [{ table_name: '_Implicit', name: '_Implicit_AB_unique', valid: true, ready: true,
        partial: false, expression: false, columns: ['A', 'B'] }];
      if (sql.includes("con.contype = 'f'")) return [{ name: 'User_tenantId_fkey', child_schema: 'public', child_table: 'User',
        parent_schema: 'public', parent_table: 'Tenant', child_columns: ['tenantId'], parent_columns: ['id'],
        on_delete_code: 'n', validated: true }];
      if (sql.includes('pg_catalog.pg_trigger')) return [];
      if (sql.includes("n.nspname NOT LIKE 'pg_%'")) return [];
      if (sql.includes('SELECT "id", "name", "slug"')) return identities.map((row) => ({ ...row }));
      if (sql.includes('count(*)::text AS row_count')) return [{ tenant_id: preflight.IDS[0], row_count: '1' }];
      if (sql.includes('WITH selected_users')) return [{ global_user_count: '100', linked_user_count: '3',
        other_tenant_membership_count: '1', linked_users_with_other_tenant_memberships: '1' }];
      if (sql.includes('"balance"::text')) return [{ tenant_id: preflight.IDS[0], balance: '3504', currency: 'CAD' }];
      throw new Error('Unexpected mocked SELECT');
    },
    async $executeRawUnsafe() { throw new Error('readPreflight must only SELECT'); },
  };
}

test('exact three immutable identity constants', () => {
  assert.equal(preflight.TARGETS.length, 3);
  assert.equal(preflight.TARGETS[0].slug, 'the-mud-house-ea701247');
  assert.equal(preflight.TARGETS[1].name, 'SO');
  assert.equal(preflight.TARGETS[2].slug, 'mithun-baniya-556bdd7b');
  assert.equal(Object.isFrozen(preflight.TARGETS), true);
  assert.equal(preflight.TARGETS.every(Object.isFrozen), true);
});

test('identifier quoting never interpolates unescaped identifiers', () => {
  assert.equal(preflight.quoteIdentifier('odd"name'), '"odd""name"');
  assert.equal(preflight.qualified('Tenant'), '"public"."Tenant"');
  assert.throws(() => preflight.quoteIdentifier('bad\0name'), /INVALID_IDENTIFIER/);
});

test('non-read query helper input is rejected before reaching the client', async () => {
  const tx = makeTx();
  await assert.rejects(preflight.select(tx, 'UPDATE anything SET value = 1'), /NON_READ_QUERY_REJECTED/);
  assert.equal(tx.calls.length, 0);
});

test('preflight reports metadata, zero-filled company counts and shared-user counts without identities', async () => {
  const tx = makeTx();
  const result = await preflight.readPreflight(tx);
  assert.equal(result.scope.database_mutations, false);
  assert.equal(result.scope.preserve_global_users, true);
  assert.equal(result.counts.tenant_tables.some(({ table }) => table === 'User'), false);
  assert.equal(result.counts.tenant_tables.some(({ table }) => table === 'ProjectStage'), true);
  assert.deepEqual(result.counts.tenant_tables[0].by_tenant.map(({ count }) => count), ['1', '0', '0']);
  assert.equal(result.counts.users.global_user_count, '100');
  assert.equal(result.counts.users.other_tenant_membership_count, '1');
  assert.equal(result.catalog.tables.find(({ name }) => name === '_Implicit').unique_indexes[0].columns.length, 2);
  assert.equal(result.catalog.foreign_keys[0].on_delete, 'SET NULL');
  assert.equal(result.counts.wallets[0].balance, '3504');
  assert.equal('identities' in result, false);
  assert.equal(tx.calls.every(({ sql }) => /^\s*(SELECT|WITH)\b/.test(sql)), true);
  for (const call of tx.calls.filter(({ parameters }) => parameters.length)) assert.deepEqual(call.parameters, preflight.IDS);
  assert.equal(tx.calls.some(({ sql }) => /SELECT\s+\*/.test(sql)), false);
});

test('wrong identity, missing company and non-read-only snapshots fail closed', async () => {
  const changed = preflight.TARGETS.map((row) => ({ ...row }));
  changed[1].slug = 'wrong-company';
  await assert.rejects(preflight.readPreflight(makeTx({ identities: changed })), /EXACT_TARGET_IDENTITY_MISMATCH/);
  await assert.rejects(preflight.readPreflight(makeTx({ identities: preflight.TARGETS.slice(1) })), /EXACT_TARGET_COUNT_MISMATCH/);
  const tx = makeTx({ readOnly: 'off' });
  await assert.rejects(preflight.readPreflight(tx), /READ_ONLY_SNAPSHOT_REQUIRED/);
  assert.equal(tx.calls.length, 1);
});

test('runtime uses deployed dependencies, read-only transaction settings, and sanitized errors', () => {
  const source = fs.readFileSync(path.join(__dirname, 'company_delete_preflight.cjs'), 'utf8');
  assert.match(source, /createRequire\(BACKEND_PACKAGE\)/);
  assert.match(source, /\/var\/www\/zodo-crm\/backend\/package\.json/);
  assert.match(source, /SET TRANSACTION READ ONLY/);
  assert.match(source, /isolationLevel: 'RepeatableRead'/);
  assert.match(source, /SET LOCAL statement_timeout/);
  assert.match(source, /SET LOCAL lock_timeout/);
  assert.match(source, /SET LOCAL idle_in_transaction_session_timeout/);
  assert.doesNotMatch(source, /error\.(message|stack)|console\.(log|error)|process\.env\./);
  assert.doesNotMatch(source, /SELECT\s+\*/i);
});
