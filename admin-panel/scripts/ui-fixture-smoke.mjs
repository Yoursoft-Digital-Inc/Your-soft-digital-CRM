#!/usr/bin/env node
/**
 * Local-only contract smoke checks. Start ui-fixture-server.mjs first.
 * Run: node scripts/ui-fixture-smoke.mjs
 * The origin is fixed to loopback. Redirects and remote overrides are rejected.
 */
import assert from 'node:assert/strict';

const origin = 'http://127.0.0.1:4185';
const base = `${origin}/api/v1/admin`;
let token = '';

async function request(path, { method = 'GET', body, status = 200, root = false } = {}) {
  assert.ok(path.startsWith('/') && !path.startsWith('//'), 'Use a local fixture path');
  const response = await fetch(`${root ? origin : base}${path}`, {
    method,
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  assert.equal(response.headers.get('x-ui-fixture'), 'synthetic-local-only', `${method} ${path}: not the local fixture`);
  assert.equal(response.status, status, `${method} ${path}: unexpected status`);
  const payload = await response.json();
  assert.equal(payload.fixture, true, `${method} ${path}: fixture metadata missing`);
  return payload.data;
}

async function main() {
  // Verify the server identity BEFORE login or any mutation-guard checks.
  const metadata = await request('/', { root: true });
  assert.equal(metadata.mode, 'LOCAL UI FIXTURE ONLY');
  assert.equal(metadata.productionConnection, false);
  assert.equal(metadata.writes, 'disabled');
  assert.equal(metadata.accounts, 19);

  await request('/auth/login', { method: 'POST', body: { email: 'review@example.test', password: 'wrong-fixture-password' }, status: 401 });
  const session = await request('/auth/login', { method: 'POST', body: { email: 'review@example.test', password: 'ui-review-only' } });
  assert.equal(session.admin.name, 'UI Fixture Admin');
  assert.equal(session.admin.email, 'review@example.test');
  assert.ok(session.token.startsWith('local-ui-fixture-'));
  token = session.token;

  const [profile, metrics, all, active, trial, cancelled, page, search, detail, revenue, subscriptions, health, queue, team] = await Promise.all([
    request('/auth/profile'), request('/dashboard-metrics'), request('/tenants'),
    request('/tenants?status=ACTIVE'), request('/tenants?status=TRIAL'), request('/tenants?status=CANCELLED'),
    request('/tenants?limit=5&page=2'), request('/tenants?search=Northline'), request('/tenants/fixture-account-01'),
    request('/revenue'), request('/subscriptions'), request('/system-health'), request('/support-tickets'), request('/support-team'),
  ]);
  assert.equal(profile.name, 'UI Fixture Admin');
  assert.deepEqual(metrics.tenants, { total: 19, active: 1, trial: 17, suspended: 1, cancelled: 0 });
  assert.equal(all.total, 19);
  assert.equal(all.data.length, 19);
  assert.ok(all.data.every((tenant) => tenant.company.domain.endsWith('.test')));
  assert.deepEqual(all.data.map((tenant) => tenant.createdAt), all.data.map((tenant) => tenant.createdAt).sort().reverse());
  assert.equal(active.total, 1);
  assert.equal(trial.total, 17);
  assert.equal(cancelled.total, 0);
  assert.equal(page.data.length, 5);
  assert.equal(page.page, 2);
  assert.equal(page.totalPages, 4);
  assert.equal(search.total, 1);
  assert.equal(search.data[0].id, detail.id);
  assert.equal(detail.users.length, 4);
  assert.equal(detail.counts.users, detail.users.length);
  assert.equal(detail.wallet.recentTransactions.length, 4);
  assert.equal(detail.wallet.balance, 172.5);
  assert.ok(detail.usage.fileStorageUsedBytes > 0);
  assert.equal(revenue.totalRevenue, metrics.revenue.totalRevenue);
  assert.equal(revenue.mrr, metrics.revenue.mrr);
  assert.equal(subscriptions.total, metrics.subscriptions.total);
  assert.equal(subscriptions.planDistribution.reduce((sum, plan) => sum + plan.count, 0), subscriptions.total);
  assert.equal(health.records.totalTenants, 19);
  assert.equal(health.records.totalUsers, metrics.users.total);
  assert.equal(queue.data.length, 8);
  assert.equal(queue.meta.total, 8);
  assert.equal(team[0].name, 'UI Fixture Admin');
  const ticketBefore = await request('/support-tickets/fixture-ticket-1');
  assert.ok(ticketBefore.activity.length > 0);
  assert.ok(Array.isArray(ticketBefore.messages));

  // These writes must be rejected by the identity-verified fixture server.
  for (const [method, path, body] of [
    ['PUT', '/tenants/fixture-account-01/suspend', undefined],
    ['DELETE', '/tenants/fixture-account-01', undefined],
    ['PATCH', '/support-tickets/fixture-ticket-1/status', { status: 'CLOSED' }],
    ['POST', '/support-tickets/fixture-ticket-1/messages', { message: 'Fixture guard check only', isInternal: true }],
  ]) await request(path, { method, body, status: 405 });
  assert.deepEqual(await request('/tenants/fixture-account-01'), detail, 'Account changed despite fixture write guard');
  assert.deepEqual(await request('/support-tickets/fixture-ticket-1'), ticketBefore, 'Ticket changed despite fixture write guard');

  const stream = await fetch(`${base}/support-tickets/stream`, { redirect: 'error', signal: AbortSignal.timeout(5000), headers: { Authorization: `Bearer ${token}` } });
  assert.equal(stream.headers.get('x-ui-fixture'), 'synthetic-local-only');
  assert.equal(stream.status, 200);
  assert.match(stream.headers.get('content-type'), /text\/event-stream/);
  const reader = stream.body.getReader();
  const first = await reader.read();
  assert.match(new TextDecoder().decode(first.value), /event: connected/);
  await reader.cancel();
  console.log('PASS: local fixture identity, login, GET contracts, totals, search, pagination, detail, support SSE, and 405 guards with unchanged records.');
}

main().catch((error) => { console.error(`FAIL: ${error.message}`); process.exitCode = 1; });
