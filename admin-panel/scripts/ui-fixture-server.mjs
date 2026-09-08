#!/usr/bin/env node
/**
 * LOCAL VISUAL QA ONLY — synthetic records, never production data.
 *
 * Run: node scripts/ui-fixture-server.mjs
 * Then start Vite with:
 *   VITE_API_URL=http://127.0.0.1:4185/api/v1/admin npm run dev -- --host 127.0.0.1 --port 4184
 * Sign in through the UI: review@example.test / ui-review-only
 *
 * This diagnostic server is not imported by the app. It has no database,
 * backend imports, outbound requests, or forwarding code. It binds to the
 * IPv4 loopback interface only. All writes except fixture login return 405.
 * The explicit fixture identity and X-UI-Fixture response header distinguish
 * this environment from a real authenticated workspace.
 */
import { createServer } from 'node:http';

const host = '127.0.0.1';
const port = 4185;
const base = '/api/v1/admin';
const token = 'local-ui-fixture-session-not-production';
const snapshot = new Date('2026-09-08T10:00:00.000Z');
const timestamp = (days = 0, hours = 0) => new Date(snapshot.getTime() - days * 86400000 - hours * 3600000).toISOString();
const admin = { id: 'ui-fixture-admin', firstName: 'UI Fixture', lastName: 'Admin', name: 'UI Fixture Admin', email: 'review@example.test', role: 'SUPER_ADMIN', status: 'ACTIVE' };
const companyNames = [
  'Northline Roofing', 'Cedar & Stone', 'Meadowlark Exteriors', 'Everwood Construction', 'Harbor Property Group',
  'Birchfield Builders', 'Westhaven Roofing', 'Juniper Home Services', 'Clearwater Exteriors', 'Summit & Slate',
  'Oakbend Construction', 'Hearthside Projects', 'Willow Works', 'Pinecrest Renovations', 'Greystone Contracting',
  'Cloverleaf Roofing', 'Ridgeline Restoration', 'Maplewood Homes', 'Silverbrook Services',
];
const names = [['Morgan', 'Reed'], ['Avery', 'Chen'], ['Jamie', 'Brooks'], ['Taylor', 'Rivera']];
const GB = 1024 ** 3;
const tenants = companyNames.map((name, index) => {
  const slug = name.toLowerCase().replaceAll('&', 'and').replaceAll(' ', '-');
  const id = `fixture-account-${String(index + 1).padStart(2, '0')}`;
  const status = index === 0 ? 'ACTIVE' : index === 18 ? 'SUSPENDED' : 'TRIAL';
  const userCount = index === 0 ? 4 : index % 4 === 0 ? 2 : 1;
  const planType = index === 0 ? 'PROFESSIONAL' : index % 3 === 0 ? 'BUSINESS' : 'STARTER';
  const createdAt = timestamp(index === 0 ? 80 : index === 18 ? 40 : index + 1);
  const users = names.slice(0, userCount).map(([firstName, lastName], userIndex) => ({
    id: `${id}-user-${userIndex + 1}`,
    email: `${firstName.toLowerCase()}@${slug}.test`,
    firstName,
    lastName,
    fullName: `${firstName} ${lastName}`,
    phone: userIndex === 0 ? '+1 416 555 0100' : null,
    avatar: null,
    status: userIndex === 3 ? 'INACTIVE' : 'ACTIVE',
    emailVerified: userIndex !== 2,
    lastLoginAt: userIndex === 2 ? null : timestamp(userIndex, 2),
    createdAt,
    employee: userIndex === 2 ? null : {
      id: `${id}-employee-${userIndex + 1}`,
      department: userIndex === 0 ? 'Operations' : 'Customer success',
      position: userIndex === 0 ? 'Business owner' : 'Account coordinator',
      employmentStatus: 'ACTIVE',
      isActive: userIndex !== 3,
      role: { id: `fixture-role-${userIndex + 1}`, name: userIndex === 0 ? 'Administrator' : 'Team member' },
    },
  }));
  const subscription = index === 17 ? null : {
    id: `${id}-subscription`,
    tenantId: id,
    planType,
    billingCycle: index % 4 === 0 ? 'YEARLY' : 'MONTHLY',
    status: index === 0 ? 'ACTIVE' : index === 18 ? 'EXPIRED' : 'TRIAL',
    startDate: createdAt,
    nextBillingDate: index === 18 ? null : timestamp(-(index % 20 + 3)),
    cancelledAt: null,
    monthlyRate: index === 0 ? 149 : 0,
    totalPaid: index === 0 ? 1788 : index === 18 ? 99 : 0,
    failedPayments: index === 18 ? 1 : 0,
    createdAt,
    updatedAt: timestamp(1),
  };
  const wallet = index === 0 ? {
    id: `${id}-wallet`, balance: 172.5, currency: 'CAD', totalRecharged: 200, totalAiSpend: 27.5, transactionCount: 4,
    recentTransactions: [
      { id: 'fixture-transaction-4', type: 'debit', amount: -12.5, description: 'Roof estimate — Maple Street', balanceAfter: 172.5, referenceType: 'estimate', referenceId: 'fixture-estimate-3', createdBy: users[0].id, createdAt: timestamp(0, 3) },
      { id: 'fixture-transaction-3', type: 'debit', amount: -7.5, description: 'Roof estimate — Cedar Avenue', balanceAfter: 185, referenceType: 'estimate', referenceId: 'fixture-estimate-2', createdBy: users[0].id, createdAt: timestamp(1, 2) },
      { id: 'fixture-transaction-2', type: 'debit', amount: -7.5, description: 'Roof estimate — Willow Crescent', balanceAfter: 192.5, referenceType: 'estimate', referenceId: 'fixture-estimate-1', createdBy: users[1].id, createdAt: timestamp(2, 1) },
      { id: 'fixture-transaction-1', type: 'credit', amount: 200, description: 'Wallet recharge', balanceAfter: 200, referenceType: 'recharge', referenceId: 'fixture-recharge-1', createdBy: users[0].id, createdAt: timestamp(3) },
    ],
  } : null;
  const counts = {
    users: userCount,
    leads: index === 0 ? 128 : 5 + index,
    clients: index === 0 ? 42 : index % 7,
    projects: index === 0 ? 18 : index % 4,
    invoices: index === 0 ? 36 : index % 5,
    roofEstimates: index === 0 ? 3 : 0,
    quotes: index === 0 ? 64 : index % 6,
    files: index === 0 ? 231 : index * 3,
  };
  const fileStorageUsed = index === 0 ? Math.round(1.4 * GB) : index * 1048576;
  const emailStorageUsed = index === 0 ? Math.round(.35 * GB) : index * 262144;
  return {
    id, name, slug, status, subscriptionTier: planType.toLowerCase(), userCount,
    domain: `${slug}.test`, logo: null,
    company: { companyName: name, email: `hello@${slug}.test`, phone: '+1 416 555 0100', address: `${100 + index} Example Street, Toronto, ON`, taxId: 'FIXTURE-TAX-ID', domain: `${slug}.test`, logoUrl: null },
    users, subscription, counts, wallet,
    fileStorageQuota: 10 * GB, fileStorageUsed, emailStorageQuota: 2 * GB, emailStorageUsed,
    usage: { aiRoofEstimatorRuns: counts.roofEstimates, roofEstimateRecords: counts.roofEstimates, fileStorageUsedBytes: fileStorageUsed, fileStorageQuotaBytes: 10 * GB, emailStorageUsedBytes: emailStorageUsed, emailStorageQuotaBytes: 2 * GB },
    onboardingCompleted: index % 3 === 0,
    createdAt, updatedAt: timestamp(index % 3),
  };
});
const subscriptions = tenants.flatMap((tenant) => tenant.subscription ? [tenant.subscription] : []);
const totalUsers = tenants.reduce((total, tenant) => total + tenant.userCount, 0);
const totalRevenue = subscriptions.reduce((total, subscription) => total + subscription.totalPaid, 0);
const mrr = subscriptions.filter((subscription) => subscription.status === 'ACTIVE').reduce((total, subscription) => total + subscription.monthlyRate, 0);
const statusCount = (items, status) => items.filter((item) => item.status === status).length;
const totalsBy = (field) => subscriptions.reduce((totals, subscription) => ({ ...totals, [subscription[field]]: (totals[subscription[field]] || 0) + subscription.totalPaid }), {});
const metrics = {
  tenants: { total: tenants.length, active: statusCount(tenants, 'ACTIVE'), trial: statusCount(tenants, 'TRIAL'), suspended: statusCount(tenants, 'SUSPENDED'), cancelled: statusCount(tenants, 'CANCELLED') },
  subscriptions: { activeMonthly: subscriptions.filter((item) => item.status === 'ACTIVE' && item.billingCycle === 'MONTHLY').length, activeYearly: subscriptions.filter((item) => item.status === 'ACTIVE' && item.billingCycle === 'YEARLY').length, expired: statusCount(subscriptions, 'EXPIRED'), total: subscriptions.length },
  users: { total: totalUsers, activeInLast30Days: tenants.flatMap((tenant) => tenant.users).filter((user) => user.lastLoginAt).length },
  newSignupsLast30Days: tenants.filter((tenant) => new Date(tenant.createdAt).getTime() >= snapshot.getTime() - 30 * 86400000).length,
  revenue: { mrr, arr: mrr * 12, totalRevenue },
};
const revenue = {
  totalRevenue, revenueThisMonth: mrr, revenueThisYear: totalRevenue, mrr, arr: mrr * 12,
  revenueByPlan: totalsBy('planType'), revenueByBillingCycle: { MONTHLY: 0, YEARLY: 0, ...totalsBy('billingCycle') },
  topPayingTenants: tenants.filter((tenant) => tenant.subscription).map((tenant) => ({ id: tenant.id, name: tenant.name, revenue: tenant.subscription.totalPaid })).sort((left, right) => right.revenue - left.revenue).slice(0, 10),
};
const renewalCount = (days) => subscriptions.filter((item) => item.nextBillingDate && new Date(item.nextBillingDate) > snapshot && new Date(item.nextBillingDate).getTime() <= snapshot.getTime() + days * 86400000).length;
const subscriptionAnalytics = {
  total: subscriptions.length, active: statusCount(subscriptions, 'ACTIVE'), trial: statusCount(subscriptions, 'TRIAL'), cancelled: 0, expired: statusCount(subscriptions, 'EXPIRED'),
  upcomingRenewals7Days: renewalCount(7), upcomingRenewals30Days: renewalCount(30), failedPayments: subscriptions.filter((item) => item.failedPayments > 0).length,
  trialToPaidConversionRate: Math.round(statusCount(subscriptions, 'ACTIVE') / (statusCount(subscriptions, 'TRIAL') + statusCount(subscriptions, 'ACTIVE')) * 100),
  churnRate: Math.round(statusCount(subscriptions, 'EXPIRED') / subscriptions.length * 100),
  planDistribution: [...new Set(subscriptions.map((item) => item.planType))].map((plan) => ({ plan, count: subscriptions.filter((item) => item.planType === plan).length })),
};
const systemHealth = {
  server: { uptime: '12d 8h 24m', uptimeSeconds: 1067040, platform: 'linux', hostname: 'ui-fixture-only.test', nodeVersion: 'v22.18.0', cpuCores: 4, loadAverage: { '1min': .24, '5min': .31, '15min': .28 } },
  memory: { total: '8.00 GB', used: '3.12 GB', free: '4.88 GB', usagePercent: 39 },
  database: { latencyMs: 12, sizeMB: 248.7, status: 'healthy' },
  apiPerformance: { responseTimeMs: 12, status: 'excellent' },
  records: { totalTenants: tenants.length, totalUsers, totalLeads: tenants.reduce((sum, item) => sum + item.counts.leads, 0), totalClients: tenants.reduce((sum, item) => sum + item.counts.clients, 0), totalInvoices: tenants.reduce((sum, item) => sum + item.counts.invoices, 0), auditLogs: 3 },
  errors: { last24Hours: 0 },
};
const supportTeam = [
  { id: admin.id, name: admin.name, email: admin.email, role: 'SUPER_ADMIN' },
  { id: 'fixture-support-2', name: 'Alex Morgan', email: 'alex@support.example.test', role: 'SUPPORT' },
  { id: 'fixture-support-3', name: 'Sam Patel', email: 'sam@support.example.test', role: 'SUPPORT' },
];
const ticketSubjects = [
  ['Invoice email not arriving', 'OPEN', 'HIGH', 'BILLING'],
  ['Help setting up our team', 'OPEN', 'MEDIUM', 'ACCOUNT'],
  ['Roof estimate needs a second review', 'IN_PROGRESS', 'HIGH', 'TECHNICAL'],
  ['Question about annual billing', 'IN_PROGRESS', 'LOW', 'BILLING'],
  ['Waiting for domain verification', 'WAITING', 'MEDIUM', 'ACCOUNT'],
  ['Export includes the wrong date range', 'WAITING', 'LOW', 'TECHNICAL'],
  ['Company logo now displays correctly', 'RESOLVED', 'LOW', 'GENERAL'],
  ['Member access restored', 'CLOSED', 'MEDIUM', 'ACCOUNT'],
];
const tickets = ticketSubjects.map(([subject, status, priority, category], index) => {
  const tenant = tenants[index];
  const id = `fixture-ticket-${index + 1}`;
  const createdAt = timestamp(index % 3, index + 1);
  const assignedTo = index === 1 ? null : supportTeam[(index % 2) + 1];
  const messages = [
    { id: `${id}-message-1`, sender: tenant.users[0].fullName, message: 'Could you help us review this? We are setting up our workspace and would appreciate some guidance.', isStaff: false, isInternal: false, createdAt },
    ...(index > 1 ? [{ id: `${id}-message-2`, sender: assignedTo?.name || admin.name, message: 'Thanks for the details. We are reviewing the account and will follow up here with the next steps.', isStaff: true, isInternal: false, createdAt: timestamp(index % 3, index) }] : []),
    ...(index === 2 ? [{ id: `${id}-message-3`, sender: admin.name, message: 'Fixture note: route this example to the product team for review.', isStaff: true, isInternal: true, createdAt: timestamp(0, 1) }] : []),
  ];
  return {
    id, ticketId: id, ticketNumber: `SUP-${String(1048 - index).padStart(4, '0')}`, subject,
    description: 'This is a synthetic support request for local UI review. No real customer or production account is involved.',
    status, priority, category, requesterName: tenant.users[0].fullName, requesterEmail: tenant.users[0].email,
    userId: tenant.users[0].id, workspaceId: tenant.id,
    assignedTo: assignedTo?.email || null, assignedToName: assignedTo?.name || null,
    messagesCount: messages.filter((message) => !message.isInternal).length, internalNotesCount: messages.filter((message) => message.isInternal).length,
    tags: index % 2 ? ['onboarding'] : ['account-review'], attachments: [], messages,
    activity: [{ id: `${id}-activity-1`, type: 'created', actor: tenant.users[0].fullName, content: 'Support request created.', createdAt }, ...messages.filter((message) => message.isStaff).map((message) => ({ id: `${message.id}-activity`, type: message.isInternal ? 'internal_note' : 'reply', actor: message.sender, content: message.message, createdAt: message.createdAt }))],
    createdAt, updatedAt: timestamp(0, index + 1), resolvedAt: status === 'RESOLVED' || status === 'CLOSED' ? timestamp(0, 2) : null,
    tenant: { id: tenant.id, name: tenant.name, slug: tenant.slug },
  };
});
const auditLogs = [
  { id: 'fixture-audit-1', adminId: admin.id, action: 'UI_FIXTURE_LOADED', entityType: 'Fixture', entityId: null, metadata: { synthetic: true }, createdAt: timestamp(0, 1) },
  { id: 'fixture-audit-2', adminId: admin.id, action: 'UI_FIXTURE_LOADED', entityType: 'Fixture', entityId: null, metadata: { synthetic: true }, createdAt: timestamp(1) },
  { id: 'fixture-audit-3', adminId: admin.id, action: 'UI_FIXTURE_LOADED', entityType: 'Fixture', entityId: null, metadata: { synthetic: true }, createdAt: timestamp(2) },
];

function paginate(items, query, defaultLimit = 20) {
  const positiveInteger = (value, fallback) => Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : fallback;
  const page = positiveInteger(query.get('page'), 1);
  const limit = Math.min(100, positiveInteger(query.get('limit'), defaultLimit));
  const total = items.length;
  return { data: items.slice((page - 1) * limit, page * limit), total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
}

function send(response, status, data, message = 'Synthetic UI fixture') {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify({ success: status >= 200 && status < 300, data, message, fixture: true }));
}

async function readJson(request) {
  let body = '';
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 4096) throw new Error('Fixture login body too large');
  }
  return JSON.parse(body || '{}');
}

const streamResponses = new Set();
const server = createServer(async (request, response) => {
  response.setHeader('X-UI-Fixture', 'synthetic-local-only');
  response.setHeader('Cache-Control', 'no-store');
  const origin = request.headers.origin;
  if (origin === 'http://127.0.0.1:4184' || origin === 'http://localhost:4184') {
    response.setHeader('Access-Control-Allow-Origin', origin);
    response.setHeader('Vary', 'Origin');
  }
  response.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Accept');
  response.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  const url = new URL(request.url || '/', `http://${host}:${port}`);
  const path = url.pathname;
  if (request.method === 'OPTIONS') { response.writeHead(204); response.end(); return; }
  if (request.method === 'POST' && path === `${base}/auth/login`) {
    try {
      const credentials = await readJson(request);
      if (credentials.email === admin.email && credentials.password === 'ui-review-only') send(response, 200, { token, admin }, 'Signed into local UI fixture only');
      else send(response, 401, null, 'Use the local fixture credentials: review@example.test / ui-review-only');
    } catch { send(response, 400, null, 'Provide a valid JSON fixture login body.'); }
    return;
  }
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET, OPTIONS');
    send(response, 405, null, 'Fixture mode is read-only. No changes were made and no request was forwarded.');
    return;
  }
  if (path === '/') { send(response, 200, { mode: 'LOCAL UI FIXTURE ONLY', snapshot: snapshot.toISOString(), accounts: tenants.length, writes: 'disabled', productionConnection: false }); return; }
  if (!path.startsWith(`${base}/`)) { send(response, 404, null, 'No fixture exists for this route.'); return; }
  if (request.headers.authorization !== `Bearer ${token}`) { send(response, 401, null, 'Sign in to the local fixture first.'); return; }

  if (path === `${base}/auth/profile`) { send(response, 200, admin); return; }
  if (path === `${base}/dashboard-metrics`) { send(response, 200, metrics); return; }
  if (path === `${base}/revenue`) { send(response, 200, revenue); return; }
  if (path === `${base}/subscriptions`) { send(response, 200, subscriptionAnalytics); return; }
  if (path === `${base}/system-health`) { send(response, 200, systemHealth); return; }
  if (path === `${base}/support-team`) { send(response, 200, supportTeam); return; }
  if (path === `${base}/audit-logs`) { send(response, 200, paginate(auditLogs, url.searchParams, 50)); return; }
  if (path === `${base}/tenants`) {
    const search = (url.searchParams.get('search') || '').toLowerCase();
    const status = url.searchParams.get('status');
    const planType = url.searchParams.get('planType');
    const billingCycle = url.searchParams.get('billingCycle');
    const results = tenants.filter((tenant) => (!search || `${tenant.name} ${tenant.slug}`.toLowerCase().includes(search)) && (!status || tenant.status === status) && (!planType || tenant.subscription?.planType === planType) && (!billingCycle || tenant.subscription?.billingCycle === billingCycle)).sort((left, right) => right.createdAt.localeCompare(left.createdAt));
    send(response, 200, paginate(results, url.searchParams)); return;
  }
  const tenantId = path.match(/^\/api\/v1\/admin\/tenants\/([^/]+)$/)?.[1];
  if (tenantId) { const tenant = tenants.find((item) => item.id === tenantId); send(response, tenant ? 200 : 404, tenant || null, tenant ? 'Synthetic account detail' : 'Fixture account not found'); return; }
  if (path === `${base}/support-tickets/stream` || path === `${base}/tickets/stream`) {
    response.writeHead(200, { 'Content-Type': 'text/event-stream', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    response.write(`event: connected\ndata: ${JSON.stringify({ fixture: true })}\n\n`);
    streamResponses.add(response);
    const heartbeat = setInterval(() => response.write(`event: ping\ndata: ${JSON.stringify({ fixture: true })}\n\n`), 15000);
    response.on('close', () => { clearInterval(heartbeat); streamResponses.delete(response); });
    return;
  }
  if (path === `${base}/support-tickets` || path === `${base}/tickets`) {
    const query = url.searchParams;
    const search = (query.get('search') || '').toLowerCase();
    const items = tickets.filter((ticket) => (!query.get('status') || ticket.status === query.get('status')) && (!query.get('priority') || ticket.priority === query.get('priority')) && (!search || `${ticket.subject} ${ticket.ticketNumber} ${ticket.requesterName} ${ticket.requesterEmail} ${ticket.tenant.name}`.toLowerCase().includes(search)));
    const { data, ...meta } = paginate(items, query, 50);
    send(response, 200, { data, meta }); return;
  }
  const ticketId = path.match(/^\/api\/v1\/admin\/(?:support-tickets|tickets)\/([^/]+)$/)?.[1];
  if (ticketId) { const ticket = tickets.find((item) => item.id === ticketId); send(response, ticket ? 200 : 404, ticket || null, ticket ? 'Synthetic support ticket' : 'Fixture ticket not found'); return; }
  send(response, 404, null, 'No fixture exists for this route.');
});

server.listen(port, host, () => {
  console.log(`LOCAL UI FIXTURE ONLY: http://${host}:${port}`);
  console.log('Synthetic .test records. No production connection. All account, billing, and support mutations return 405.');
  console.log('UI login: review@example.test / ui-review-only — identity: UI Fixture Admin');
  console.log(`Snapshot: ${snapshot.toISOString()} — ${tenants.length} accounts (${metrics.tenants.active} active, ${metrics.tenants.trial} trial, ${metrics.tenants.suspended} suspended).`);
});
server.on('error', (error) => { console.error(`UI fixture server could not start: ${error.message}`); process.exitCode = 1; });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => {
  for (const response of streamResponses) response.end();
  server.close(() => process.exit(0));
  server.closeIdleConnections();
});
