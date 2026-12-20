jest.mock('../../src/config', () => ({ config: { admin: {
  jwtSecret: 'admin-routing-test-only',
  sales: { apiUrl: 'https://salesapi.zodo.ca/api/v1/admin', email: 'bridge@example.test', password: 'test-only' },
} } }));
// adminAuthenticate checks that the admin account is still active.
jest.mock('../../src/config/database', () => ({ prisma: { superAdmin: {
  findUnique: jest.fn().mockResolvedValue({ isActive: true, role: 'SUPER_ADMIN' }),
} } }));
jest.mock('../../src/modules/super-admin/admin-auth.service', () => ({ adminAuthService: {
  getProfile: jest.fn(), logAction: jest.fn(), login: jest.fn(),
} }));
jest.mock('../../src/modules/super-admin/admin-dashboard.service', () => ({ adminDashboardService: {
  getDashboardMetrics: jest.fn(),
} }));
jest.mock('../../src/modules/super-admin/admin-tenants.service', () => ({ adminTenantsService: {} }));
jest.mock('../../src/modules/super-admin/admin-system.service', () => ({ adminSystemService: {} }));
jest.mock('../../src/modules/support-tickets/support-tickets.realtime', () => ({ supportTicketsRealtimeService: {} }));
jest.mock('../../src/modules/support-tickets/support-tickets.service', () => ({ supportTicketsService: {} }));
jest.mock('../../src/modules/public/website-chat.service', () => ({ websiteChatService: { list: jest.fn().mockResolvedValue({data:[],total:0}) } }));
jest.mock('axios', () => ({ __esModule: true, default: { post: jest.fn(), request: jest.fn() } }));

import express from 'express';
import jwt from 'jsonwebtoken';
import axios from 'axios';
import type { Server } from 'http';
import type { AddressInfo } from 'net';
import adminRoutes from '../../src/modules/super-admin/admin.routes';
import { adminAuthService } from '../../src/modules/super-admin/admin-auth.service';
import { adminDashboardService } from '../../src/modules/super-admin/admin-dashboard.service';

describe('mounted platform admin routing', () => {
  let server: Server;
  let base: string;
  const fallback = jest.fn();
  const token = jwt.sign({ adminId: 'platform-admin', email: 'admin@example.test', role: 'SUPER_ADMIN' }, 'admin-routing-test-only', { expiresIn: '1h' });
  const get = (path: string, credential: string | null = token) => fetch(`${base}${path}`, {
    headers: credential ? { Authorization: `Bearer ${credential}` } : {},
  });

  beforeAll(async () => {
    const app = express();
    app.use('/api/v1/admin', adminRoutes);
    app.use((_req, res) => { fallback(); res.status(401).json({ message: 'Tenant authentication required' }); });
    server = app.listen(0, '127.0.0.1');
    await new Promise<void>(resolve => server.once('listening', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1/admin`;
  });
  beforeEach(() => {
    jest.clearAllMocks();
    (adminAuthService.getProfile as jest.Mock).mockResolvedValue({ id: 'platform-admin', role: 'SUPER_ADMIN', isActive: true });
    (adminDashboardService.getDashboardMetrics as jest.Mock).mockResolvedValue({ tenants: { total: 18 } });
    (axios.post as jest.Mock).mockResolvedValue({ data: { data: { token: 'sales-service-token', admin: { role: 'SUPER_ADMIN' } } } });
    (axios.request as jest.Mock).mockResolvedValue({ status: 200, data: { success: true, data: { tenants: { total: 3 } } } });
  });
  afterEach(() => expect(fallback).not.toHaveBeenCalled());
  afterAll(async () => {
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
  });

  it('serves Roofing and Sales with one platform token without mixing data', async () => {
    const roofing = await get('/dashboard-metrics');
    const sales = await get('/crm/sales/dashboard-metrics');
    expect(roofing.status).toBe(200);
    expect(sales.status).toBe(200);
    expect(await roofing.json()).toMatchObject({ data: { tenants: { total: 18 } } });
    expect(await sales.json()).toMatchObject({ data: { tenants: { total: 3 } } });
    expect((await get('/auth/profile')).status).toBe(200);
    expect(axios.request).toHaveBeenCalledWith(expect.objectContaining({
      headers: { Authorization: 'Bearer sales-service-token', Accept: 'application/json' },
    }));
  });
  it.each(['/auth/profile', '/dashboard-metrics', '/crm/sales/dashboard-metrics', '/website-chat'])('requires admin authentication for %s', async path => {
    expect((await get(path, null)).status).toBe(401);
    expect(axios.request).not.toHaveBeenCalled();
  });
  it('rejects an invalid platform token before reaching Sales', async () => {
    expect((await get('/crm/sales/dashboard-metrics', 'invalid')).status).toBe(401);
    expect(axios.request).not.toHaveBeenCalled();
  });
  it('serves website chat only to an active platform administrator', async () => {
    expect((await get('/website-chat')).status).toBe(200);
    (adminAuthService.getProfile as jest.Mock).mockResolvedValue({id:'platform-admin',isActive:false,role:'SUPER_ADMIN'});
    expect((await get('/website-chat')).status).toBe(403);
  });
  it('returns 404 for unknown admin endpoints instead of invoking tenant auth', async () => {
    expect((await get('/missing-route')).status).toBe(404);
    expect((await get('/crm/sales/missing-route')).status).toBe(404);
    expect(axios.request).not.toHaveBeenCalled();
  });
  it('keeps platform authentication valid when Sales rejects its own session', async () => {
    (axios.request as jest.Mock).mockResolvedValue({ status: 401, data: { message: 'Sales token expired' } });
    expect((await get('/crm/sales/dashboard-metrics')).status).toBe(502);
    expect((await get('/auth/profile')).status).toBe(200);
    expect((await get('/dashboard-metrics')).status).toBe(200);
  });
  it('rechecks Sales access against the active platform admin', async () => {
    (adminAuthService.getProfile as jest.Mock).mockResolvedValue({ id: 'platform-admin', role: 'MANAGER', isActive: true });
    expect((await get('/crm/sales/dashboard-metrics')).status).toBe(403);
    expect(axios.request).not.toHaveBeenCalled();
  });
});
