// Run after npm run build: node scripts/qa-lifecycle-http.cjs --local-qa
// Isolated HTTP integration harness, not the application bootstrap. No schedulers/providers.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const net = require('node:net');
const tls = require('node:tls');

if (!process.argv.includes('--local-qa')) throw new Error('Explicit --local-qa opt-in required.');
const qaUrl = 'postgresql://lucifer@localhost:5432/zodo_qa_20261005_audit?connection_limit=5';
if (process.env.DATABASE_URL && new URL(process.env.DATABASE_URL).pathname !== '/zodo_qa_20261005_audit') {
  throw new Error('Refusing a non-QA DATABASE_URL.');
}
if (process.env.DATABASE_URL && !['localhost', '127.0.0.1'].includes(new URL(process.env.DATABASE_URL).hostname)) {
  throw new Error('Refusing a non-local DATABASE_URL.');
}
// Do not inherit credentials or load the checkout's .env.
for (const key of Object.keys(process.env)) {
  if (!['PATH', 'HOME', 'TMPDIR', 'LANG', 'TZ'].includes(key)) delete process.env[key];
}
Object.assign(process.env, {
  NODE_ENV: 'staging', DATABASE_URL: qaUrl,
  JWT_ACCESS_SECRET: 'local-lifecycle-qa-access-only-secret-2026',
  JWT_REFRESH_SECRET: 'local-lifecycle-qa-refresh-only-secret-2026',
  LOG_LEVEL: 'error', SMTP_HOST: '', SMTP_USER: '', SMTP_PASS: '', SMTP_FROM: '',
});
require('dotenv').config = () => ({ parsed: {} });

function assertLocal(args) {
  if (Array.isArray(args[0])) return assertLocal(args[0]);
  const options = typeof args[0] === 'object' ? args[0] : { host: typeof args[1] === 'string' ? args[1] : 'localhost' };
  const host = options.host || options.hostname || 'localhost';
  if (!['localhost', '127.0.0.1', '::1'].includes(host)) throw new Error(`External QA connection blocked: ${host}`);
}
for (const transport of [net, tls]) {
  const connect = transport.connect;
  transport.connect = function (...args) { assertLocal(args); return connect.apply(this, args); };
  transport.createConnection = transport.connect;
}
const socketConnect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) { assertLocal(args); return socketConnect.apply(this, args); };

const express = require('express');
const src = '../dist/backend/src/';
const { prisma } = require(src + 'config/database');
const { generateAccessToken } = require(src + 'common/utils/jwt');
const { authenticate } = require(src + 'common/middleware/auth.middleware');
const { tenantContext } = require(src + 'common/middleware/tenant.middleware');
const { stripTenantFromBody } = require(src + 'common/middleware/sanitize-body.middleware');
const { moduleGuard } = require(src + 'common/middleware/module.middleware');
const { requestContextStore } = require(src + 'common/services/request-context.store');
const { errorHandler, notFoundHandler } = require(src + 'common/middleware/errorHandler.middleware');
require(src + 'common/utils/logger').logger.silent = true;

const modules = ['leads', 'clients', 'projects', 'tasks', 'quotes', 'invoices', 'payments'];
const app = express();
app.use('/api/v1/webhooks/stripe', require(src + 'modules/stripe/stripe.webhook').stripeWebhookRouter);
app.use(express.json(), stripTenantFromBody, authenticate, tenantContext);
app.use((req, _res, next) => requestContextStore.run(req, next));
app.use(moduleGuard);
for (const module of [...modules, 'wallet', 'analytics', 'lead-sources', 'settings']) app.use(`/api/v1/${module}`, require(src + `modules/${module}/${module}.routes`).default);
app.use('/api/v1/stripe', require(src + 'modules/stripe/stripe.routes').default);
app.use('/api/v1/stripe', require(src + 'modules/stripe-connect/stripe-connect.routes').default);
app.use(notFoundHandler, errorHandler);

const tenants = [];
const users = [];
const failures = [];
let checks = 0;
let server;
let base;
async function test(name, body) {
  try { await body(); checks++; console.log(`PASS ${name}`); }
  catch (error) { failures.push(name); console.error(`FAIL ${name}: ${error.message}`); }
}
async function request(path, token, method = 'GET', data) {
  const response = await fetch(`${base}/api/v1${path}`, {
    method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(data === undefined ? {} : { body: JSON.stringify(data) }), signal: AbortSignal.timeout(15000),
  });
  const body = response.status === 204 ? null : await response.json();
  return { status: response.status, body };
}
function expectStatus(result, status) {
  assert.equal(result.status, status, JSON.stringify(result.body));
  return result.body;
}
async function identity(tenantId, roleName, permissionIds) {
  const role = await prisma.role.create({ data: {
    tenantId, name: roleName, permissions: { create: permissionIds.map(permissionId => ({ permissionId })) },
  } });
  const user = await prisma.user.create({ data: {
    tenantId, email: `qa-${randomUUID()}@example.invalid`, firstName: 'Synthetic', lastName: roleName,
    passwordHash: 'not-a-login-password', status: 'ACTIVE', emailVerified: true,
  } });
  users.push(user.id);
  const employee = await prisma.employee.create({ data: { tenantId, userId: user.id, roleId: role.id } });
  const session = await prisma.refreshToken.create({ data: { token: randomUUID(), userId: user.id, expiresAt: new Date(Date.now() + 3600000) } });
  return { user, employee, session, token: generateAccessToken({ userId: user.id, email: user.email, tenantId, employeeId: employee.id, sessionId: session.id, role: roleName }) };
}
async function fixture(label, permissionIds) {
  const tenant = await prisma.tenant.create({ data: { name: `Synthetic lifecycle HTTP ${label}`, slug: `local-lifecycle-http-${randomUUID()}`, status: 'ACTIVE', subscriptionTier: 'PREMIUM' } });
  tenants.push(tenant.id);
  const owner = await identity(tenant.id, 'Owner', permissionIds);
  await prisma.projectStage.createMany({ data: ['inspection', 'estimate', 'insurance', 'permit', 'production', 'quality-check', 'completed', 'invoiced'].map((slug, order) => ({ tenantId: tenant.id, name: slug, slug, order })) });
  const source = await prisma.leadSource.create({ data: { tenantId: tenant.id, name: 'QA Website' } });
  const client = await prisma.client.create({ data: { tenantId: tenant.id, clientName: `QA Client ${label}`, primaryEmail: '', primaryPhone: '4165550100' } });
  const contact = await prisma.contact.create({ data: { tenantId: tenant.id, companyId: client.id, contactName: 'QA Primary Contact', email: 'contact@example.invalid', mobilePhone: '4165550100', isPrimaryContact: true } });
  const lead = await prisma.lead.create({ data: { tenantId: tenant.id, firstName: 'QA', lastName: label, email: 'lead@example.invalid', status: 'WON', convertedToClientId: client.id, leadSourceId: source.id } });
  const project = await prisma.project.create({ data: { tenantId: tenant.id, projectNumber: 'QA-001', name: `QA Roof ${label}`, clientId: client.id, leadId: lead.id, status: 'COMPLETED' } });
  const task = await prisma.task.create({ data: { tenantId: tenant.id, title: 'QA Pending task', projectId: project.id, clientId: client.id, status: 'PENDING', dueDate: new Date('2020-01-01') } });
  const quote = await prisma.quote.create({ data: { tenantId: tenant.id, quoteNumber: 'QA-001', clientId: client.id, leadId: lead.id, validUntil: new Date('2026-12-01'), subtotal: 100, total: 100 } });
  const invoice = await prisma.invoice.create({ data: { tenantId: tenant.id, invoiceNumber: 'QA-001', clientId: client.id, projectId: project.id, dueDate: new Date('2026-12-01'), subtotal: 100, total: 100, amountDue: 90, amountPaid: 10, status: 'PARTIALLY_PAID', items: { create: { tenantId: tenant.id, description: 'Synthetic roof repair', quantity: 1, unitPrice: 100, amount: 100 } } } });
  const payment = await prisma.invoicePayment.create({ data: { tenantId: tenant.id, invoiceId: invoice.id, projectId: project.id, clientId: client.id, amount: 10, paymentMethod: 'OTHER' } });
  return { tenant, owner, client, contact, lead, project, task, quote, invoice, payment, source };
}

async function main() {
  const [database] = await prisma.$queryRaw`SELECT current_database() AS name`;
  assert.equal(database.name, 'zodo_qa_20261005_audit');
  const permissions = await prisma.permission.findMany({ select: { id: true, code: true } });
  assert(permissions.length > 0, 'Seed permission catalog is required');
  const a = await fixture('A', permissions.map(p => p.id));
  const b = await fixture('B', permissions.map(p => p.id));
  const restricted = await identity(a.tenant.id, 'QA Restricted', permissions.map(p => p.id));
  const noPermissions = await identity(a.tenant.id, 'QA No Permissions', []);
  server = await new Promise(resolve => { const listener = app.listen(0, '127.0.0.1', () => resolve(listener)); });
  base = `http://127.0.0.1:${server.address().port}`;
  const singular = { leads: 'lead', clients: 'client', projects: 'project', tasks: 'task', quotes: 'quote', invoices: 'invoice', payments: 'payment' };

  for (const module of modules) {
    const path = `/${module}`;
    const ownId = a[singular[module]].id;
    const foreignId = b[singular[module]].id;
    await test(`${module}: unauthenticated 401`, async () => expectStatus(await request(path), 401));
    await test(`${module}: invalid token 401`, async () => expectStatus(await request(path, 'not-a-token'), 401));
    await test(`${module}: missing permission 403`, async () => expectStatus(await request(path, noPermissions.token), 403));
    await test(`${module}: owner list and detail`, async () => {
      const list = expectStatus(await request(path, a.owner.token), 200);
      assert(Array.isArray(list.data) && list.data.some(row => row.id === ownId), JSON.stringify(list));
      assert(!list.data.some(row => row.id === foreignId));
      const detail = expectStatus(await request(`${path}/${ownId}`, a.owner.token), 200);
      assert.equal((module === 'quotes' ? detail : detail.data).id, ownId);
    });
    await test(`${module}: cross-tenant detail 404`, async () => expectStatus(await request(`${path}/${foreignId}`, a.owner.token), 404));
    await test(`${module}: missing detail 404`, async () => expectStatus(await request(`${path}/${randomUUID()}`, a.owner.token), 404));
    await test(`${module}: restricted list empty and detail 404`, async () => {
      const list = expectStatus(await request(path, restricted.token), 200);
      assert.deepEqual(list.data, []);
      assert.equal(list.meta.total, 0);
      expectStatus(await request(`${path}/${ownId}`, restricted.token), 404);
    });
    await test(`${module}: invalid pagination 422`, async () => expectStatus(await request(`${path}?limit=0`, a.owner.token), 422));
  }

  await test('billing and wallet reads/writes require authentication and permissions', async () => {
    for (const [path, method, body] of [
      ['/settings/billing', 'GET'], ['/settings/invoices', 'GET'],
      ['/settings/billing', 'PUT', { planType: 'ENTERPRISE', billingCycle: 'MONTHLY' }],
      ['/settings/billing/reactivate', 'POST', {}], ['/settings/billing/cancel', 'POST', {}],
      ['/wallet/add-funds', 'POST', { amount: 100 }],
      ['/wallet/charge-estimate', 'POST', { estimateId: randomUUID() }],
    ]) {
      expectStatus(await request(path, undefined, method, body), 401);
      expectStatus(await request(path, noPermissions.token, method, body), 403);
    }
  });
  for (const [path, method, body] of [
    ['/stripe/status', 'GET'], ['/stripe/connect/status', 'GET'],
    ['/stripe/wallet-checkout', 'POST', { amount: 25 }],
    ['/stripe/subscription-checkout', 'POST', { planType: 'STARTER', billingCycle: 'MONTHLY' }],
    ['/stripe/portal', 'POST', {}], ['/stripe/connect/authorize', 'POST', {}],
    ['/stripe/connect/disconnect', 'POST', {}],
  ]) {
    await test(`Stripe ${method} ${path}: auth and permission enforcement`, async () => {
      expectStatus(await request(path, undefined, method, body), 401);
      expectStatus(await request(path, noPermissions.token, method, body), 403);
    });
  }
  await test('Stripe disabled readiness is honest and reveals no keys', async () => {
    const status = expectStatus(await request('/stripe/status', a.owner.token), 200).data;
    assert.deepEqual(status, { enabled: false, configured: false, mode: null, subscriptionsAvailable: false, walletTopupsAvailable: false, portalAvailable: false });
    const connected = expectStatus(await request('/stripe/connect/status', a.owner.token), 200).data;
    assert.equal(connected.available, false); assert.equal(connected.readyForPayments, false);
  });
  await test('Stripe disabled checkout/portal/authorize fail closed with no ledger', async () => {
    for (const [path, body] of [['/stripe/wallet-checkout', { amount: 25 }], ['/stripe/subscription-checkout', { planType: 'STARTER', billingCycle: 'MONTHLY' }], ['/stripe/portal', {}], ['/stripe/connect/authorize', {}]]) {
      expectStatus(await request(path, a.owner.token, 'POST', body), 503);
    }
    assert.equal(await prisma.stripeCheckout.count({ where: { tenantId: a.tenant.id } }), 0);
  });
  await test('Stripe validates bodies without accepting provider-owned values', async () => {
    expectStatus(await request('/stripe/wallet-checkout', a.owner.token, 'POST', { amount: 25, tenantId: b.tenant.id, successUrl: 'https://example.invalid' }), 422);
    expectStatus(await request('/stripe/subscription-checkout', a.owner.token, 'POST', { planType: 'STARTER', billingCycle: 'MONTHLY', amount: 1 }), 422);
  });
  await test('Stripe checkout reads protect tenant, permission, and restricted invoice access', async () => {
    const checkout = await prisma.stripeCheckout.create({ data: { tenantId: a.tenant.id, kind: 'INVOICE', mode: 'test', requestKey: randomUUID(), requestHash: 'synthetic', amountCents: 1000,
      currency: 'cad', invoiceId: a.invoice.id, connectedAccountId: 'acct_synthetic_http', accountScope: 'acct_synthetic_http', status: 'PAID', settledCents: 1000, createdByUserId: a.owner.user.id } });
    const path = `/stripe/checkouts/${checkout.id}`;
    expectStatus(await request(path), 401); expectStatus(await request(path, noPermissions.token), 403);
    expectStatus(await request(path, b.owner.token), 404); expectStatus(await request(path, restricted.token), 404);
    const response = expectStatus(await request(path, a.owner.token), 200).data;
    assert.deepEqual(response, { checkoutId: checkout.id, kind: 'INVOICE', status: 'PAID', amount: 10, currency: 'CAD', reconciliationRequired: false });
    await prisma.stripeCheckout.delete({ where: { id: checkout.id } });
  });
  await test('Stripe raw public webhook fails closed while disabled', async () => {
    expectStatus(await request('/webhooks/stripe', undefined, 'POST', { id: 'evt_synthetic_http', livemode: false }), 503);
    assert.equal(await prisma.stripeWebhookEvent.count({ where: { id: 'evt_synthetic_http' } }), 0);
  });
  await test('revoked session cannot read finance', async () => {
    await prisma.refreshToken.update({ where: { id: noPermissions.session.id }, data: { revokedAt: new Date() } });
    expectStatus(await request('/invoices', noPermissions.token), 401);
  });
  await test('explicit client/project grants expose linked records, not the other tenant', async () => {
    await prisma.userAccess.create({ data: { tenantId: a.tenant.id, employeeId: restricted.employee.id, clientId: a.client.id, projectId: a.project.id } });
    for (const module of modules) {
      const list = expectStatus(await request(`/${module}`, restricted.token), 200).data;
      assert(list.some(row => row.id === a[singular[module]].id), module);
      assert(!list.some(row => row.id === b[singular[module]].id), module);
    }
  });

  const invoiceBody = { invoiceNumber: `QA-${randomUUID()}`, clientId: a.client.id, dueDate: '2026-12-01T00:00:00.000Z', taxRate: 13, discountAmount: 100, items: [{ description: 'QA roof', quantity: 1, unitPrice: 1000, amount: 1000 }] };
  const quoteBody = { quoteNumber: `QA-${randomUUID()}`, clientId: a.client.id, validUntil: '2026-12-01', items: [{ description: 'QA roof', quantity: 1, unitPrice: 100, total: 100 }] };
  for (const [module, body, foreign] of [
    ['invoices', invoiceBody, { clientId: b.client.id }],
    ['quotes', quoteBody, { clientId: b.client.id }],
    ['quotes', quoteBody, { leadId: b.lead.id }],
    ['tasks', { title: 'QA' }, { clientId: b.client.id }],
    ['tasks', { title: 'QA' }, { projectId: b.project.id }],
    ['projects', { name: 'QA' }, { clientId: b.client.id }],
    ['projects', { name: 'QA' }, { leadId: b.lead.id }],
    ['projects', { name: 'QA' }, { quoteId: b.quote.id }],
    ['projects', { name: 'QA' }, { projectManagerId: b.owner.employee.id }],
  ]) {
    await test(`${module}: rejects foreign ${Object.keys(foreign)[0]} on create and update`, async () => {
      expectStatus(await request(`/${module}`, a.owner.token, 'POST', { ...body, ...foreign }), 400);
      expectStatus(await request(`/${module}/${a[singular[module]].id}`, a.owner.token, 'PUT', foreign), 400);
    });
  }
  await test('invoice HTTP create applies document discount before tax', async () => {
    const created = expectStatus(await request('/invoices', a.owner.token, 'POST', invoiceBody), 201).data;
    assert.equal(Number(created.total), 1017);
    assert.equal(Number(created.taxAmount), 117);
    const edited = expectStatus(await request(`/invoices/${created.id}`, a.owner.token, 'PUT', { discountAmount: 200 }), 200).data;
    assert.equal(Number(edited.total), 904);
  });
  await test('invoice HTTP rejects over-discount without altering persisted totals', async () => {
    expectStatus(await request(`/invoices/${a.invoice.id}`, a.owner.token, 'PUT', { discountAmount: 101 }), 400);
    assert.equal(Number((await prisma.invoice.findUniqueOrThrow({ where: { id: a.invoice.id } })).total), 100);
  });
  await test('payments: foreign invoice cannot be credited', async () => expectStatus(await request('/payments', a.owner.token, 'POST', { invoiceId: b.invoice.id, amount: 1, paymentMethod: 'OTHER' }), 404));
  await test('payments: concurrent creates each return their own payment and reconcile balances', async () => {
    const results = await Promise.all([11, 22].map(amount => request('/payments', a.owner.token, 'POST', { invoiceId: a.invoice.id, amount, paymentMethod: 'OTHER', reference: `qa-${amount}` })));
    const saved = results.map(result => expectStatus(result, 201).data);
    assert.equal(saved[0].amount, 11); assert.equal(saved[0].reference, 'qa-11');
    assert.equal(saved[1].amount, 22); assert.equal(saved[1].reference, 'qa-22');
    assert.notEqual(saved[0].id, saved[1].id);
    const invoice = await prisma.invoice.findUniqueOrThrow({ where: { id: a.invoice.id } });
    assert.equal(Number(invoice.amountPaid), 43); assert.equal(Number(invoice.amountDue), 57);
  });
  await test('payments: overpayment and sub-cent amounts are rejected', async () => {
    for (const amount of [1000, 0.001]) expectStatus(await request('/payments', a.owner.token, 'POST', { invoiceId: a.invoice.id, amount, paymentMethod: 'OTHER' }), 400);
  });

  for (const [module, createBody, updateBody, field] of [
    ['leads', { firstName: 'Synthetic', lastName: 'Crud' }, { notes: 'Revised QA' }, 'notes'],
    ['clients', { clientName: 'Synthetic CRUD', primaryEmail: 'crud@example.invalid', primaryPhone: '4165550123' }, { clientName: 'Revised QA' }, 'clientName'],
    ['projects', { name: 'Synthetic CRUD', clientId: a.client.id }, { name: 'Revised QA' }, 'name'],
    ['tasks', { title: 'Synthetic CRUD', projectId: a.project.id, clientId: a.client.id }, { title: 'Revised QA' }, 'title'],
    ['quotes', { ...quoteBody, quoteNumber: `QA-${randomUUID()}` }, { title: 'Revised QA' }, 'title'],
    ['invoices', { ...invoiceBody, invoiceNumber: `QA-${randomUUID()}` }, { notes: 'Revised QA' }, 'notes'],
  ]) {
    await test(`${module}: HTTP create, read, update, list and delete`, async () => {
      const unwrap = body => module === 'quotes' ? body : body.data;
      const created = unwrap(expectStatus(await request(`/${module}`, a.owner.token, 'POST', createBody), 201));
      assert(created.id, JSON.stringify(created));
      assert.equal(unwrap(expectStatus(await request(`/${module}/${created.id}`, a.owner.token), 200)).id, created.id);
      const edited = unwrap(expectStatus(await request(`/${module}/${created.id}`, a.owner.token, 'PUT', updateBody), 200));
      assert.equal(edited[field], updateBody[field]);
      const listed = expectStatus(await request(`/${module}`, a.owner.token), 200).data.find(row => row.id === created.id);
      assert.equal(listed[field], updateBody[field]);
      expectStatus(await request(`/${module}/${created.id}`, a.owner.token, 'DELETE'), 204);
      if (module === 'projects') {
        const archived = unwrap(expectStatus(await request(`/${module}/${created.id}`, a.owner.token), 200));
        assert.equal(archived.status, 'ARCHIVED');
        assert(archived.archivedAt);
      } else {
        expectStatus(await request(`/${module}/${created.id}`, a.owner.token), 404);
      }
    });
    await test(`${module}: cross-tenant update and delete leave the foreign record intact`, async () => {
      const id = b[singular[module]].id;
      expectStatus(await request(`/${module}/${id}`, a.owner.token, 'PUT', updateBody), 404);
      expectStatus(await request(`/${module}/${id}`, a.owner.token, 'DELETE'), 404);
      expectStatus(await request(`/${module}/${id}`, b.owner.token), 200);
    });
  }
  await test('payments: HTTP create, full settlement, correction, delete and invoice reconciliation', async () => {
    const invoice = expectStatus(await request('/invoices', a.owner.token, 'POST', {
      ...invoiceBody, invoiceNumber: `QA-${randomUUID()}`, discountAmount: 0, taxRate: 0,
      items: [{ description: 'Synthetic payment lifecycle', quantity: 1, unitPrice: 100, amount: 100 }],
    }), 201).data;
    const payment = expectStatus(await request('/payments', a.owner.token, 'POST', { invoiceId: invoice.id, amount: 100, paymentMethod: 'OTHER' }), 201).data;
    assert.equal(payment.invoice.status, 'PAID'); assert.equal(payment.invoice.amountDue, 0);
    expectStatus(await request(`/payments/${payment.id}`, b.owner.token, 'PUT', { amount: 1 }), 404);
    expectStatus(await request(`/payments/${payment.id}`, b.owner.token, 'DELETE'), 404);
    expectStatus(await request(`/payments/${payment.id}`, a.owner.token, 'PUT', { amount: 101 }), 400);
    expectStatus(await request(`/payments/${payment.id}`, a.owner.token, 'PUT', { amount: 0.001 }), 400);
    const corrected = expectStatus(await request(`/payments/${payment.id}`, a.owner.token, 'PUT', { amount: 40, reference: 'QA corrected' }), 200).data;
    assert.equal(corrected.amount, 40); assert.equal(corrected.invoice.amountDue, 60);
    assert.equal(corrected.invoice.status, 'PARTIALLY_PAID');
    assert.equal(expectStatus(await request(`/payments/${payment.id}`, a.owner.token), 200).data.reference, 'QA corrected');
    assert.equal(expectStatus(await request(`/payments?invoiceId=${invoice.id}`, a.owner.token), 200).meta.totalAmount, 40);
    expectStatus(await request(`/payments/${payment.id}`, a.owner.token, 'DELETE'), 204);
    expectStatus(await request(`/payments/${payment.id}`, a.owner.token), 404);
    const reopened = expectStatus(await request(`/invoices/${invoice.id}`, a.owner.token), 200).data;
    assert.equal(Number(reopened.amountPaid), 0); assert.equal(Number(reopened.amountDue), 100);
    assert.equal(reopened.status, 'SENT'); assert.equal(reopened.paidAt, null);
    expectStatus(await request(`/invoices/${invoice.id}`, a.owner.token, 'PUT', { status: 'CANCELLED' }), 200);
    expectStatus(await request('/payments', a.owner.token, 'POST', { invoiceId: invoice.id, amount: 1, paymentMethod: 'OTHER' }), 400);
  });

  await test('lead claim parent is checked across tenants', async () => expectStatus(await request(`/leads/${b.lead.id}/insurance-claims`, a.owner.token, 'POST', { claimNumber: 'QA' }), 404));
  await test('claim and inspection details cannot be read or mutated through another lead URL', async () => {
    const otherLead = await prisma.lead.create({ data: { tenantId: a.tenant.id, firstName: 'QA', lastName: 'Other' } });
    const claim = await prisma.leadInsuranceClaim.create({ data: { tenantId: a.tenant.id, leadId: a.lead.id } });
    const inspection = await prisma.leadInspection.create({ data: { tenantId: a.tenant.id, leadId: a.lead.id } });
    for (const [kind, record] of [['insurance-claims', claim], ['inspections', inspection]]) {
      for (const method of ['GET', 'PUT', 'DELETE']) expectStatus(await request(`/leads/${otherLead.id}/${kind}/${record.id}`, a.owner.token, method, method === 'PUT' ? {} : undefined), 404);
    }
  });
  await test('project task parent must belong to the same project', async () => {
    const foreignTask = await prisma.projectTask.create({ data: { tenantId: b.tenant.id, projectId: b.project.id, title: 'Foreign task' } });
    expectStatus(await request(`/projects/${a.project.id}/tasks`, a.owner.token, 'POST', { title: 'QA', parentTaskId: foreignTask.id }), 400);
    expectStatus(await request(`/projects/${a.project.id}/labor`, a.owner.token, 'POST', { taskId: foreignTask.id, hoursWorked: 1 }), 400);
  });
  await test('project nested endpoints read empty data and reject foreign projects', async () => {
    for (const child of ['tasks', 'materials', 'labor', 'expenses', 'crews', 'documents', 'photos', 'notes', 'communications', 'inspections', 'change-orders', 'weather-delays', 'timeline', 'stage-history']) {
      expectStatus(await request(`/projects/${a.project.id}/${child}`, a.owner.token), 200);
      expectStatus(await request(`/projects/${b.project.id}/${child}`, a.owner.token), 404);
    }
  });
  await test('task aliases remain visible and terminal tasks are not overdue', async () => {
    for (const status of ['COMPLETED', 'CANCELLED']) await prisma.task.create({ data: { tenantId: a.tenant.id, title: `QA ${status}`, status, dueDate: new Date('2020-01-01') } });
    const stats = expectStatus(await request('/tasks/statistics', a.owner.token), 200).data;
    assert.equal(stats.todo, 1); assert.equal(stats.done, 1); assert.equal(stats.overdue, 1);
    const columns = expectStatus(await request('/tasks/kanban', a.owner.token), 200).data;
    assert.equal(columns.find(c => c.status === 'TODO').count, 1);
    assert.equal(columns.find(c => c.status === 'DONE').count, 1);
  });
  await test('wallet: concurrent first GETs create one zero balance and no fake credit', async () => {
    assert.equal(await prisma.wallet.count({ where: { tenantId: a.tenant.id } }), 0);
    const results = await Promise.all(Array.from({ length: 8 }, () => request('/wallet', a.owner.token)));
    const wallets = results.map(result => expectStatus(result, 200).data);
    assert.equal(new Set(wallets.map(wallet => wallet.id)).size, 1);
    assert(wallets.every(wallet => Number(wallet.balance) === 0));
    assert.equal(await prisma.wallet.count({ where: { tenantId: a.tenant.id } }), 1);
    assert.equal(await prisma.walletTransaction.count({ where: { walletId: wallets[0].id } }), 0);
    const history = expectStatus(await request('/wallet/transactions', a.owner.token), 200).data;
    assert.equal(history.total, 0);
  });
  await test('wallet: database default is zero even outside repository initialization', async () => {
    const wallet = await prisma.wallet.create({ data: { tenantId: b.tenant.id } });
    assert.equal(wallet.balance, 0);
  });
  await test('wallet: unverified top-ups fail closed with no new ledger credit', async () => {
    expectStatus(await request('/wallet/add-funds', a.owner.token, 'POST', { amount: 500, description: 'Unverified payment' }), 503);
    assert.equal(expectStatus(await request('/wallet', a.owner.token), 200).data.balance, 0);
    assert.equal(expectStatus(await request('/wallet/transactions', a.owner.token), 200).data.total, 0);
  });
  const { walletRepository } = require(src + 'modules/wallet/wallet.repository');
  await test('wallet: trusted synthetic concurrent credits retain cents and every ledger entry', async () => {
    await Promise.all([10.1, 15.2, 19.7].map(amount => walletRepository.addFunds(a.tenant.id, amount, 'Isolated QA fixture credit')));
    assert.equal(expectStatus(await request('/wallet', a.owner.token), 200).data.balance, 45);
    const history = expectStatus(await request('/wallet/transactions', a.owner.token), 200).data;
    assert.equal(history.total, 3);
    assert.equal(history.data.reduce((sum, row) => sum + Math.round(row.amount * 100), 0), 4500);
  });
  const estimates = [];
  await test('wallet: validates estimate IDs and rejects another tenant before debiting', async () => {
    for (const tenantId of [a.tenant.id, a.tenant.id, a.tenant.id, b.tenant.id]) {
      estimates.push(await prisma.roofEstimate.create({ data: { tenantId, createdBy: tenantId === a.tenant.id ? a.owner.employee.id : b.owner.employee.id, address: 'Synthetic QA', latitude: 43, longitude: -79, roofAreaSqft: 1000 } }));
    }
    for (const body of [{}, { estimateId: 'invalid' }]) expectStatus(await request('/wallet/charge-estimate', a.owner.token, 'POST', body), 422);
    expectStatus(await request('/wallet/charge-estimate', a.owner.token, 'POST', { estimateId: estimates[3].id }), 404);
    assert.equal(expectStatus(await request('/wallet', a.owner.token), 200).data.balance, 45);
  });
  await test('wallet: simultaneous retry of an estimate charge creates only one debit', async () => {
    const results = await Promise.all(Array.from({ length: 5 }, () => request('/wallet/charge-estimate', a.owner.token, 'POST', { estimateId: estimates[0].id })));
    const saved = results.map(result => expectStatus(result, 200).data);
    assert.equal(new Set(saved.map(row => row.transaction.id)).size, 1);
    assert.equal(expectStatus(await request('/wallet', a.owner.token), 200).data.balance, 25);
  });
  await test('wallet: concurrent distinct charges cannot overspend the remaining funds', async () => {
    const results = await Promise.all(estimates.slice(1, 3).map(estimate => request('/wallet/charge-estimate', a.owner.token, 'POST', { estimateId: estimate.id })));
    assert.deepEqual(results.map(result => result.status).sort(), [200, 402]);
    assert.equal(expectStatus(await request('/wallet', a.owner.token), 200).data.balance, 5);
    const history = expectStatus(await request('/wallet/transactions', a.owner.token), 200).data;
    assert.equal(history.data.filter(row => row.type === 'debit').length, 2);
    expectStatus(await request('/wallet/charge-estimate', a.owner.token, 'POST', { estimateId: estimates[0].id }), 200);
    assert.equal(expectStatus(await request('/wallet', a.owner.token), 200).data.balance, 5);
  });
  await test('wallet: unresolved provider reconciliation blocks a new estimate debit', async () => {
    const estimate = await prisma.roofEstimate.create({ data: { tenantId: a.tenant.id, createdBy: a.owner.employee.id, address: 'Synthetic held wallet', latitude: 43, longitude: -79, roofAreaSqft: 1000 } });
    const hold = await prisma.stripeCheckout.create({ data: { tenantId: a.tenant.id, kind: 'WALLET', mode: 'test', requestKey: randomUUID(), requestHash: 'synthetic-hold', amountCents: 2500,
      currency: 'cad', status: 'RECONCILIATION_REQUIRED', reconciliationReason: 'Synthetic local QA hold', createdByUserId: a.owner.user.id } });
    expectStatus(await request('/wallet/charge-estimate', a.owner.token, 'POST', { estimateId: estimate.id }), 409);
    assert.equal(expectStatus(await request('/wallet', a.owner.token), 200).data.balance, 5);
    await prisma.stripeCheckout.delete({ where: { id: hold.id } });
  });
  await test('billing: reads are tenant-scoped and do not fabricate paid invoices', async () => {
    await prisma.subscription.create({ data: { tenantId: a.tenant.id, planType: 'STARTER', status: 'ACTIVE', monthlyRate: 149 } });
    await prisma.subscription.create({ data: { tenantId: b.tenant.id, planType: 'ENTERPRISE', status: 'ACTIVE', monthlyRate: 399 } });
    assert.equal(expectStatus(await request('/settings/billing', a.owner.token), 200).data.key, 'STARTER');
    assert.equal(expectStatus(await request('/settings/billing', b.owner.token), 200).data.key, 'ENTERPRISE');
    assert.deepEqual(expectStatus(await request('/settings/invoices', a.owner.token), 200).data, []);
  });
  await test('billing: unverified paid plan changes and reactivation cannot mutate entitlements', async () => {
    const subscription = await prisma.subscription.findUniqueOrThrow({ where: { tenantId: a.tenant.id } });
    const tenant = await prisma.tenant.findUniqueOrThrow({ where: { id: a.tenant.id } });
    expectStatus(await request('/settings/billing', a.owner.token, 'PUT', { planType: 'ENTERPRISE', billingCycle: 'YEARLY' }), 503);
    expectStatus(await request('/settings/billing/reactivate', a.owner.token, 'POST', {}), 503);
    assert.deepEqual(await prisma.subscription.findUniqueOrThrow({ where: { tenantId: a.tenant.id } }), subscription);
    assert.equal((await prisma.tenant.findUniqueOrThrow({ where: { id: a.tenant.id } })).subscriptionTier, tenant.subscriptionTier);
    expectStatus(await request('/settings/billing', a.owner.token, 'PUT', { planType: 'INVALID', billingCycle: 'YEARLY' }), 422);
  });
  await test('client and quote responses expose the existing primary contact and lead email', async () => {
    const client = expectStatus(await request(`/clients/${a.client.id}`, a.owner.token), 200).data;
    assert.deepEqual(client.contacts, [{ contactName: a.contact.contactName, email: a.contact.email, mobilePhone: a.contact.mobilePhone }]);
    const quote = expectStatus(await request(`/quotes/${a.quote.id}`, a.owner.token), 200);
    assert.equal(quote.client.contacts[0].email, a.contact.email);
    assert.equal(quote.lead.email, a.lead.email);
    assert.equal(quote.title, null); assert.equal(quote.projectName, null);
    const listed = expectStatus(await request('/quotes?page=1&limit=200', a.owner.token), 200).data.find(row => row.id === a.quote.id);
    assert.equal(listed.client.primaryEmail, null);
    assert.equal(listed.client.contacts[0].email, a.contact.email);
    assert.equal(listed.lead.email, a.lead.email);
  });
  await test('quote list preserves the linked client primary email through repository, service and controller', async () => {
    const primaryEmail = 'billing@example.invalid';
    await prisma.client.update({ where: { id: a.client.id }, data: { primaryEmail } });
    const listed = expectStatus(await request('/quotes?page=1&limit=200', a.owner.token), 200).data.find(row => row.id === a.quote.id);
    assert.equal(listed.client.id, a.client.id);
    assert.equal(listed.client.primaryEmail, primaryEmail);
    assert.equal(listed.client.contacts[0].email, a.contact.email);
    const detail = expectStatus(await request(`/quotes/${a.quote.id}`, a.owner.token), 200);
    assert.equal(detail.client.primaryEmail, primaryEmail);
  });
  await test('quote title/projectName survive HTTP create, detail, list, update and explicit clearing', async () => {
    const created = expectStatus(await request('/quotes', a.owner.token, 'POST', { ...quoteBody, leadId: a.lead.id, title: 'Roof replacement', projectName: 'QA House' }), 201);
    assert.equal(created.title, 'Roof replacement'); assert.equal(created.projectName, 'QA House');
    const detail = expectStatus(await request(`/quotes/${created.id}`, a.owner.token), 200);
    assert.equal(detail.title, 'Roof replacement'); assert.equal(detail.projectName, 'QA House');
    const listed = expectStatus(await request('/quotes', a.owner.token), 200).data.find(quote => quote.id === created.id);
    assert.equal(listed.title, 'Roof replacement'); assert.equal(listed.projectName, 'QA House');
    const edited = expectStatus(await request(`/quotes/${created.id}`, a.owner.token, 'PUT', { title: 'Revised roof', projectName: 'QA Annex' }), 200);
    assert.equal(edited.title, 'Revised roof'); assert.equal(edited.projectName, 'QA Annex');
    const cleared = expectStatus(await request(`/quotes/${created.id}`, a.owner.token, 'PUT', { title: null, projectName: null }), 200);
    assert.equal(cleared.title, null); assert.equal(cleared.projectName, null);
  });
  await test('source cards and analytics report actual tenant-scoped lead conversions', async () => {
    const sources = expectStatus(await request('/lead-sources', a.owner.token), 200).data;
    const source = sources.find(row => row.id === a.source.id);
    assert.equal(source.totalLeads, 1); assert.equal(source.convertedLeads, 1);
    assert(!sources.some(row => row.id === b.source.id));
    const stats = expectStatus(await request('/analytics/lead-sources', a.owner.token), 200).data;
    assert.deepEqual(stats, [{ sourceId: a.source.id, sourceName: 'QA Website', count: 1, converted: 1 }]);
  });
}

main().catch(error => { failures.push('harness'); console.error(error); }).finally(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  try {
    for (const tenantId of tenants) {
      await prisma.invoice.deleteMany({ where: { tenantId } });
      await prisma.project.deleteMany({ where: { tenantId } });
      await prisma.quote.deleteMany({ where: { tenantId } });
      await prisma.tenant.delete({ where: { id: tenantId } });
    }
    await prisma.user.deleteMany({ where: { id: { in: users } } });
    console.log(`CLEANUP ${tenants.length} synthetic tenants and ${users.length} synthetic users removed.`);
  } catch (error) { failures.push('cleanup'); console.error('Cleanup failed:', error.message); }
  await prisma.$disconnect();
  console.log(`RESULT ${checks} passed; ${failures.length} failed. Real local HTTP + PostgreSQL; no application bootstrap, schedulers, login UI, or providers.`);
  process.exit(failures.length ? 1 : 0);
});
