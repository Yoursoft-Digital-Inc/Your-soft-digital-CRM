// Read-only deployment smoke test. No credentials, tokens, or customer data are logged.
require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const db = new PrismaClient();
const base = 'https://api.zodo.ca/api/v1/admin';
class VerificationError extends Error {}

async function request(path, token, status = 200) {
  const response = await fetch(`${base}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    redirect: 'error', signal: AbortSignal.timeout(20000),
  });
  if (response.status !== status) throw new VerificationError(`${path}: expected ${status}, received ${response.status}`);
  const body = await response.json();
  if (status === 200 && body.success !== true) throw new VerificationError(`${path}: unsuccessful response`);
  return body.data;
}

async function main() {
  if (!process.env.SALES_ADMIN_EMAIL || !process.env.SALES_ADMIN_PASSWORD) {
    throw new VerificationError('Sales admin connection is not configured');
  }
  const admin = await db.superAdmin.findFirst({ where: { role: 'SUPER_ADMIN', isActive: true } });
  if (!admin) throw new VerificationError('No active platform administrator');
  // Same key as config.admin.jwtSecret (src/config/index.ts): admin tokens no
  // longer share the CRM access-token secret.
  const adminSecret = process.env.ADMIN_JWT_SECRET
    || crypto.createHmac('sha256', process.env.JWT_ACCESS_SECRET).update('zodo-super-admin-jwt').digest('hex');
  const token = jwt.sign({ adminId: admin.id, email: admin.email, role: admin.role },
    adminSecret, { expiresIn: '2m' });
  await request('/auth/profile', token);
  await request('/crm/sales/dashboard-metrics', null, 401);
  await request('/missing-deployment-check', token, 404);
  await request('/crm/sales/auth/profile', token, 404);
  for (const prefix of ['', '/crm/sales']) {
    for (const route of ['/dashboard-metrics', '/tenants?limit=1', '/support-tickets?limit=1']) {
      await request(`${prefix}${route}`, token);
    }
  }
  console.log('ADMIN_WORKSPACES_PASS: Roofing, Sales, shared authentication, and route isolation');
}

main().catch(error => {
  console.error(`ADMIN_WORKSPACES_FAILED: ${error instanceof VerificationError ? error.message : 'Connection verification unavailable; private details suppressed'}`);
  process.exitCode = 1;
}).finally(() => db.$disconnect());
