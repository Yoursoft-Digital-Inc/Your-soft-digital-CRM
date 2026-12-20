import express from 'express';
import axios from 'axios';
import fs from 'fs/promises';
import path from 'path';
import type { Server } from 'http';

jest.mock('../../src/config', () => ({ config: {
  app: { isProduction: true },
  upload: { uploadPath: require('path').join(process.cwd(), 'tests/unit', `.uploads-${require('crypto').randomUUID()}`) },
} }));
jest.mock('../../src/config/database', () => ({ prisma: {
  tenant: { findFirst: jest.fn() }, employee: { findFirst: jest.fn() },
  supportTicket: { findFirst: jest.fn() }, file: { findFirst: jest.fn() },
  employeeDocument: { findFirst: jest.fn() }, superAdmin: { findFirst: jest.fn() },
} }));
jest.mock('../../src/common/middleware', () => {
  const next = (_req: any, _res: any, done: any) => done();
  return { corsMiddleware: next, corsErrorHandler: next, requestId: next, requestLogger: next,
    requestTiming: next, requestLocalization: next, defaultRateLimiter: next,
    notFoundHandler: (_req: any, res: any) => res.status(404).end(),
    errorHandler: (error: any, _req: any, res: any, _next: any) => res.status(error.statusCode || error.status || 500).json({ message: error.message }),
  };
});
jest.mock('../../src/common/middleware/auth.middleware', () => ({
  authenticate: (req: any, _res: any, next: any) => {
    if (req.headers.authorization !== 'Bearer qa-user') return next(Object.assign(new Error('Authentication required'), { statusCode: 401 }));
    req.user = { userId: 'owner', email: 'owner@example.test', employeeId: 'employee', tenantId: req.headers['x-test-tenant'] || 'tenant-a' };
    next();
  },
  loadEmployee: (req: any, _res: any, next: any) => {
    req.employee = { id: 'employee', userId: req.headers['x-test-employee-user'] || 'owner',
      tenantId: req.headers['x-test-employee-tenant'] || req.user.tenantId,
      role: { tenantId: req.headers['x-test-role-tenant'] || req.user.tenantId } };
    req.permissions = String(req.headers['x-test-permissions'] || '').split(',').filter(Boolean);
    next();
  },
}));
jest.mock('../../src/common/middleware/tenant.middleware', () => ({ tenantContext: (req: any, _res: any, next: any) => {
  if (req.headers['x-test-revoked']) return next(Object.assign(new Error('Membership revoked'), { statusCode: 403 }));
  req.context = { tenantId: req.user.tenantId, userId: req.user.userId, employeeId: 'employee' };
  next();
} }));
jest.mock('../../src/modules/super-admin/admin.middleware', () => ({ adminAuthenticate: (req: any, res: any, next: any) => {
  if (req.headers.authorization !== 'Bearer qa-admin') return res.status(401).end();
  req.admin = { adminId: 'admin' }; next();
} }));
jest.mock('../../src/common/utils/logger', () => ({ logger: { warn: jest.fn() } }));
jest.mock('../../src/modules/files/files.service', () => ({ filesService: { download: jest.fn(), assertFileAccess: jest.fn().mockResolvedValue(undefined) } }));
jest.mock('../../src/common/middleware/data-access.middleware', () => ({ loadDataAccess: (_req: any, _res: any, next: any) => next() }));
jest.mock('../../src/routes', () => ({ registerRoutes: (app: any) => {
  app.use('/api/v1/files', (_req: any, _res: any, next: any) => { _req.context = { tenantId: 'tenant-a' }; next(); },
    require('../../src/modules/files/files.routes').default);
} }));
jest.mock('../../src/config/swagger', () => ({ setupSwagger: jest.fn() }));
jest.mock('../../src/modules/automation/automation.service', () => ({ automationService: { initialize: jest.fn() } }));
jest.mock('../../src/modules/lead-sources/lead-source-sync.scheduler', () => ({ leadSourceSyncScheduler: { start: jest.fn() } }));
jest.mock('../../src/common/services/lifecycle-cron.service', () => ({ lifecycleCronService: { start: jest.fn() } }));

import { app } from '../../src/app';
import { config } from '../../src/config';
import { prisma } from '../../src/config/database';
import { filesService } from '../../src/modules/files/files.service';

const db = prisma as any;
let server: Server;
let base: string;
const root = config.upload.uploadPath;
const userHeaders = { Authorization: 'Bearer qa-user', 'x-test-permissions': 'files.view,support.view' };
async function get(url: string, headers: Record<string, string> = {}) {
  return axios.get(base + url, { headers, proxy: false, validateStatus: () => true, responseType: 'text' });
}

beforeAll(async () => {
  for (const name of ['private.txt', 'settings/logo.png', 'settings/unused.png', 'employees/avatar.png', 'employees/documents/private.pdf']) {
    const filePath = path.join(root, 'tenant-a', name);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, 'local-fixture');
  }
  await fs.mkdir(path.join(root, 'tenant-b'), { recursive: true });
  await fs.writeFile(path.join(root, 'tenant-b', 'private.txt'), 'foreign-fixture');
  await fs.symlink(path.join(root, 'tenant-b', 'private.txt'), path.join(root, 'tenant-a', 'linked.txt'));
  server = await new Promise<Server>(resolve => { const running = app.listen(0, '127.0.0.1', () => resolve(running)); });
  base = `http://127.0.0.1:${(server.address() as any).port}`;
});
afterAll(async () => {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  await fs.rm(root, { recursive: true, force: true });
});
beforeEach(() => {
  for (const delegate of Object.values(db) as any[]) for (const method of Object.values(delegate) as jest.Mock[]) method.mockReset();
});

it('blocks anonymous private uploads, including when a query token is supplied', async () => {
  expect((await get('/uploads/tenant-a/private.txt?token=not-an-authentication-mechanism')).status).toBe(401);
});
it('blocks a different tenant and revoked memberships', async () => {
  expect((await get('/uploads/tenant-a/private.txt', { ...userHeaders, 'x-test-tenant': 'tenant-b' })).status).toBe(403);
  expect((await get('/uploads/tenant-a/private.txt', { ...userHeaders, 'x-test-revoked': '1' })).status).toBe(403);
  expect(db.file.findFirst).not.toHaveBeenCalled();
});
it('denies unregistered paths even for a same-tenant file viewer', async () => {
  expect((await get('/uploads/tenant-a/private.txt', userHeaders)).status).toBe(404);
});
it.each(['x-test-employee-user', 'x-test-employee-tenant', 'x-test-role-tenant'])('blocks inconsistent loaded employee context: %s', async header => {
  expect((await get('/uploads/tenant-a/private.txt', { ...userHeaders, [header]: 'foreign' })).status).toBe(403);
  expect(db.file.findFirst).not.toHaveBeenCalled();
});
it('serves registered same-tenant files only with files.view and private caching', async () => {
  db.file.findFirst.mockResolvedValue({ id: 'file', originalName: 'private.txt' });
  const result = await get('/uploads/tenant-a/private.txt', userHeaders);
  expect(result.status).toBe(200);
  expect(result.data).toBe('local-fixture');
  expect(result.headers['cache-control']).toContain('no-store');
  expect(result.headers['content-disposition']).toContain('attachment');
  expect(db.file.findFirst.mock.calls[0][0].where).toMatchObject({ tenantId: 'tenant-a', deletedAt: null });
  expect((await get('/uploads/tenant-a/private.txt', { Authorization: 'Bearer qa-user' })).status).toBe(404);
});
it('allows requester-owned support attachments but never other requesters or deleted tickets', async () => {
  db.supportTicket.findFirst.mockResolvedValue({ id: 'ticket', requesterUserId: 'owner', requesterEmail: 'owner@example.test', deletedAt: null });
  expect((await get('/uploads/tenant-a/private.txt', userHeaders)).status).toBe(200);
  expect(db.supportTicket.findFirst.mock.calls[0][0].where).toMatchObject({ tenantId: 'tenant-a', attachments: { array_contains: [{ storedName: 'private.txt' }] } });
  db.supportTicket.findFirst.mockResolvedValue({ id: 'ticket', requesterUserId: 'someone-else', requesterEmail: 'someone-else@example.test', deletedAt: null });
  db.file.findFirst.mockResolvedValue({ id: 'shadow-file', originalName: 'private.txt' });
  expect((await get('/uploads/tenant-a/private.txt', userHeaders)).status).toBe(404);
  db.supportTicket.findFirst.mockResolvedValue({ id: 'ticket', requesterUserId: 'owner', deletedAt: new Date() });
  expect((await get('/uploads/tenant-a/private.txt', userHeaders)).status).toBe(404);
});
it('requires support.view for requester attachments', async () => {
  db.supportTicket.findFirst.mockResolvedValue({ id: 'ticket', requesterUserId: 'owner', deletedAt: null });
  expect((await get('/uploads/tenant-a/private.txt', { ...userHeaders, 'x-test-permissions': 'files.view' })).status).toBe(404);
});
it('preserves only the exact registered public logo and avatar', async () => {
  db.tenant.findFirst.mockImplementation(async ({ where }: any) => where.logo === '/uploads/tenant-a/settings/logo.png' ? { id: 'tenant-a' } : null);
  db.employee.findFirst.mockResolvedValue({ id: 'employee' });
  expect((await get('/uploads/tenant-a/settings/logo.png')).status).toBe(200);
  expect((await get('/uploads/tenant-a/employees/avatar.png')).status).toBe(200);
  expect((await get('/uploads/tenant-a/settings/unused.png')).status).toBe(401);
  expect((await get('/uploads/tenant-a/employees/documents/private.pdf')).status).toBe(401);
});
it('serves an employee document to its owner or an employee viewer, not arbitrary coworkers', async () => {
  db.employeeDocument.findFirst.mockResolvedValue({ employeeId: 'employee', name: 'Certificate' });
  expect((await get('/uploads/tenant-a/employees/documents/private.pdf', userHeaders)).status).toBe(200);
  db.employeeDocument.findFirst.mockResolvedValue({ employeeId: 'other-employee', name: 'Certificate' });
  expect((await get('/uploads/tenant-a/employees/documents/private.pdf', userHeaders)).status).toBe(404);
  expect((await get('/uploads/tenant-a/employees/documents/private.pdf', { ...userHeaders, 'x-test-permissions': 'employees.view' })).status).toBe(200);
});
it('rejects cross-tenant symlinks even for authorized records', async () => {
  db.file.findFirst.mockResolvedValue({ id: 'file', originalName: 'linked.txt' });
  expect((await get('/uploads/tenant-a/linked.txt', userHeaders)).status).toBe(404);
});
it.each(['%2e%2e%2fprivate.txt', 'employees%5cdocuments%5cprivate.pdf', '%00.txt'])('rejects malformed or traversal path %s', async filename => {
  expect((await get(`/uploads/tenant-a/${filename}`, userHeaders)).status).toBe(404);
});
it('keeps bearer-authenticated file preview and download routes working', async () => {
  (filesService.download as jest.Mock).mockResolvedValue({ filePath: path.join(root, 'tenant-a/private.txt'), fileName: 'private.txt', mimeType: 'text/plain' });
  for (const action of ['preview', 'download']) {
    const result = await get(`/api/v1/files/11111111-1111-4111-8111-111111111111/${action}`, userHeaders);
    expect(result.status).toBe(200);
    expect(result.data).toBe('local-fixture');
  }
});
it('provides a separate authenticated support-admin attachment route with active-account checking', async () => {
  db.superAdmin.findFirst.mockResolvedValue({ id: 'admin' });
  db.supportTicket.findFirst.mockResolvedValue({ id: 'ticket', deletedAt: null });
  const url = '/uploads/admin/tenant-a/private.txt';
  expect((await get(url)).status).toBe(401);
  expect((await get(url, { Authorization: 'Bearer qa-admin' })).status).toBe(200);
  db.superAdmin.findFirst.mockResolvedValue(null);
  expect((await get(url, { Authorization: 'Bearer qa-admin' })).status).toBe(403);
});
