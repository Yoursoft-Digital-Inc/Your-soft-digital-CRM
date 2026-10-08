jest.mock('../../src/config', () => ({ config: { admin: {
  sales: { apiUrl: 'https://salesapi.zodo.ca/api/v1/admin', email: 'bridge@example.test', password: 'server-only-secret' },
} } }));
jest.mock('../../src/modules/super-admin/admin-auth.service', () => ({ adminAuthService: {
  getProfile: jest.fn(), logAction: jest.fn(),
} }));
jest.mock('axios', () => ({ __esModule: true, default: { post: jest.fn(), request: jest.fn() } }));

import { EventEmitter } from 'events';
import { PassThrough } from 'stream';
import type { AddressInfo } from 'net';
import express from 'express';
import compression from 'compression';
import type { Request, Response } from 'express';
import axios from 'axios';
import { config } from '../../src/config';
import { adminAuthService } from '../../src/modules/super-admin/admin-auth.service';
import { AdminSalesGateway, isSalesAdminRoute } from '../../src/modules/super-admin/admin-sales-gateway';

const settings = config.admin.sales as { apiUrl: string; email?: string; password?: string };
const req = (method = 'GET', path = '/dashboard-metrics') => ({
  method, path, admin: { adminId: 'central-admin' }, ip: '127.0.0.1', query: { limit: '5' },
  body: { status: 'OPEN' }, headers: { authorization: 'Bearer PLATFORM-TOKEN', cookie: 'secret-cookie' },
}) as unknown as Request;
function response() {
  const res = new EventEmitter() as EventEmitter & { statusCode: number; body?: unknown; headersSent: boolean; [key: string]: any };
  res.statusCode = 200;
  res.headersSent = false;
  res.status = jest.fn((code: number) => { res.statusCode = code; return res; });
  res.json = jest.fn((body: unknown) => { res.body = body; return res; });
  res.setHeader = jest.fn(); res.set = jest.fn(() => res); res.end = jest.fn(); res.destroy = jest.fn();
  res.flushHeaders = jest.fn();
  return res as typeof res & Response;
}

describe('single-login Sales admin gateway', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    settings.apiUrl = 'https://salesapi.zodo.ca/api/v1/admin';
    settings.email = 'bridge@example.test'; settings.password = 'server-only-secret';
    (adminAuthService.getProfile as jest.Mock).mockResolvedValue({ id: 'central-admin', role: 'SUPER_ADMIN', isActive: true });
    (axios.post as jest.Mock).mockResolvedValue({ data: { data: { token: 'SALES-SERVICE-TOKEN', admin: { role: 'SUPER_ADMIN' } } } });
    (axios.request as jest.Mock).mockResolvedValue({ status: 200, data: { success: true, data: { total: 23 } } });
  });

  it('requires a platform admin session before any Sales connection', async () => {
    const request = req(); delete request.admin;
    const res = response(); await new AdminSalesGateway().handle(request, res);
    expect(res.statusCode).toBe(401); expect(axios.post).not.toHaveBeenCalled();
  });
  it.each([{ role: 'MANAGER', isActive: true }, { role: 'SUPER_ADMIN', isActive: false }, { role: 'USER', isActive: true }])('denies unauthorized or inactive central admins: %j', async profile => {
    (adminAuthService.getProfile as jest.Mock).mockResolvedValue(profile);
    const res = response(); await new AdminSalesGateway().handle(req(), res);
    expect(res.statusCode).toBe(403); expect(axios.request).not.toHaveBeenCalled();
  });
  it('rejects a revoked platform admin', async () => {
    (adminAuthService.getProfile as jest.Mock).mockRejectedValue(new Error('Admin not found'));
    const res = response(); await new AdminSalesGateway().handle(req(), res);
    expect(res.statusCode).toBe(401); expect(axios.post).not.toHaveBeenCalled();
  });
  it('keeps the Sales credential and token on the server', async () => {
    const res = response(); await new AdminSalesGateway().handle(req(), res);
    expect(axios.post).toHaveBeenCalledWith('https://salesapi.zodo.ca/api/v1/admin/auth/login', {
      email: 'bridge@example.test', password: 'server-only-secret',
    }, expect.objectContaining({ maxRedirects: 0 }));
    expect(axios.request).toHaveBeenCalledWith(expect.objectContaining({
      url: 'https://salesapi.zodo.ca/api/v1/admin/dashboard-metrics',
      headers: { Authorization: 'Bearer SALES-SERVICE-TOKEN', Accept: 'application/json' },
      params: { limit: '5' }, data: undefined,
    }));
    expect(JSON.stringify(res.body)).not.toMatch(/TOKEN|secret/);
    expect(res.body).toEqual({ success: true, data: { total: 23 } });
  });
  it('shares one service login across concurrent requests and subsequent pages', async () => {
    const gateway = new AdminSalesGateway();
    await Promise.all([gateway.handle(req(), response()), gateway.handle(req(), response())]);
    await gateway.handle(req(), response());
    expect(axios.post).toHaveBeenCalledTimes(1); expect(axios.request).toHaveBeenCalledTimes(3);
    expect(adminAuthService.getProfile).toHaveBeenCalledTimes(3);
  });
  it('fails closed when the service connection is not configured', async () => {
    delete settings.password;
    const res = response(); await new AdminSalesGateway().handle(req(), res);
    expect(res.statusCode).toBe(503); expect(axios.post).not.toHaveBeenCalled();
    expect(res.body).toMatchObject({ code: 'SALES_ADMIN_NOT_CONFIGURED' });
  });
  it('does not redirect credentials or expose upstream login errors', async () => {
    (axios.post as jest.Mock).mockRejectedValue({ config: { password: 'server-only-secret' } });
    const gateway = new AdminSalesGateway(); const res = response();
    await gateway.handle(req(), res); await gateway.handle(req(), response());
    expect(axios.post).toHaveBeenCalledTimes(1);
    expect(res.statusCode).toBe(502); expect(JSON.stringify(res.body)).not.toContain('server-only-secret');
  });
  it('does not allow an upstream tenant/manager account as the bridge', async () => {
    (axios.post as jest.Mock).mockResolvedValue({ data: { data: { token: 'manager-token', admin: { role: 'MANAGER' } } } });
    const res = response(); await new AdminSalesGateway().handle(req(), res);
    expect(res.statusCode).toBe(502); expect(axios.request).not.toHaveBeenCalled();
  });
  it.each(['/auth/login', '/auth/profile', '//evil.test', '/../auth/login', '/tenants/a%2f..', '/tenants/a/../b', '/crm/roofing'])('rejects unapproved route %s', async path => {
    const res = response(); await new AdminSalesGateway().handle(req('GET', path), res);
    expect(res.statusCode).toBe(404); expect(axios.request).not.toHaveBeenCalled();
  });
  it('preserves mutation payloads and records the initiating platform admin', async () => {
    const request = req('PUT', '/tenants/customer-1/suspend'); const res = response();
    await new AdminSalesGateway().handle(request, res);
    expect(axios.request).toHaveBeenCalledWith(expect.objectContaining({ method: 'PUT', data: request.body }));
    expect(adminAuthService.logAction).toHaveBeenCalledWith('central-admin', 'SALES_CRM_REQUEST', 'SalesCRM', request.path, { method: 'PUT', status: 200 }, '127.0.0.1');
  });
  it('maps Sales token expiration to an upstream error, not a platform logout', async () => {
    (axios.request as jest.Mock).mockResolvedValueOnce({ status: 401 });
    const gateway = new AdminSalesGateway(); const res = response();
    await gateway.handle(req(), res);
    expect(res.statusCode).toBe(502);
    await gateway.handle(req(), response());
    expect(axios.post).toHaveBeenCalledTimes(2);
  });
  it('pipes Sales support events and aborts upstream when the browser disconnects', async () => {
    const stream = { on: jest.fn(), pipe: jest.fn(), destroy: jest.fn() };
    (axios.request as jest.Mock).mockResolvedValue({ status: 200, headers: { 'content-type': 'text/event-stream' }, data: stream });
    const res = response(); await new AdminSalesGateway().handle(req('GET', '/support-tickets/stream'), res);
    expect(stream.pipe).toHaveBeenCalledWith(res);
    expect(res.set).toHaveBeenCalledWith(expect.objectContaining({ 'Cache-Control': 'private, no-store, no-transform' }));
    expect(res.flushHeaders).toHaveBeenCalled();
    const signal = (axios.request as jest.Mock).mock.calls[0][0].signal;
    res.emit('close'); expect(signal.aborted).toBe(true);
  });
  it('delivers the first support event immediately through Express compression', async () => {
    const upstream = new PassThrough();
    upstream.write('event: connected\ndata: {"scope":"admin"}\n\n');
    (axios.request as jest.Mock).mockResolvedValue({ status: 200, headers: { 'content-type': 'text/event-stream' }, data: upstream });
    const app = express();
    app.use(compression());
    const gateway = new AdminSalesGateway();
    app.get('/support-tickets/stream', (request, res) => {
      request.admin = { adminId: 'central-admin', email: 'admin@example.test', role: 'SUPER_ADMIN' };
      void gateway.handle(request, res);
    });
    const server = app.listen(0, '127.0.0.1');
    await new Promise<void>(resolve => server.once('listening', resolve));
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2000);
    try {
      const result = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/support-tickets/stream`, {
        headers: { 'Accept-Encoding': 'gzip' }, signal: controller.signal,
      });
      expect(result.headers.get('content-encoding')).toBeNull();
      const first = await result.body!.getReader().read();
      expect(Buffer.from(first.value!).toString()).toContain('event: connected');
    } finally {
      clearTimeout(timeout); controller.abort(); upstream.destroy();
      server.closeAllConnections();
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
  });
  it('only enables known admin endpoint/method combinations', () => {
    expect(isSalesAdminRoute('POST', '/tenants')).toBe(false);
    expect(isSalesAdminRoute('GET', '/support-tickets/stream')).toBe(true);
    expect(isSalesAdminRoute('PATCH', '/support-tickets/ticket-1/status')).toBe(true);
    expect(isSalesAdminRoute('DELETE', '/tenants/tenant-1')).toBe(true);
  });

  const ticketId = 'a590144c-983d-41fd-a7f5-8120a1c7d72f';
  const attachmentPath = `/support-tickets/${ticketId}/attachments/file-1.png`;
  const attachmentStream = () => ({ on: jest.fn(), pipe: jest.fn(), destroy: jest.fn() });

  it.each([
    '/support-tickets/not-a-uuid/attachments/file.png',
    `/support-tickets/${ticketId}/attachments/.`,
    `/support-tickets/${ticketId}/attachments/..`,
    `/support-tickets/${ticketId}/attachments/%2e%2e`,
    `/support-tickets/${ticketId}/attachments/a%2fb.png`,
    `/support-tickets/${ticketId}/attachments/a%5cb.png`,
    `/support-tickets/${ticketId}/attachments/a%252fb.png`,
    `/support-tickets/${ticketId}/attachments/a%00.png`,
    `/support-tickets/${ticketId}/attachments/a%0d%0a.png`,
    `/support-tickets/${ticketId}/attachments/a%3fb.png`,
    `/support-tickets/${ticketId}/attachments/bad%escape`,
    `/support-tickets/${ticketId}/attachments/${'a'.repeat(256)}`,
    `/support-tickets/${ticketId}/attachments/a.png/extra`,
  ])('rejects an unsafe attachment route before connecting upstream: %s', async path => {
    expect(isSalesAdminRoute('GET', path)).toBe(false);
    const res = response();
    await new AdminSalesGateway().handle(req('GET', path), res);
    expect(res.statusCode).toBe(404);
    expect(axios.post).not.toHaveBeenCalled();
    expect(axios.request).not.toHaveBeenCalled();
  });

  it('limits attachment requests to GET and current platform super-admins', async () => {
    expect(isSalesAdminRoute('GET', attachmentPath)).toBe(true);
    for (const method of ['HEAD', 'POST', 'PUT', 'PATCH', 'DELETE']) {
      expect(isSalesAdminRoute(method, attachmentPath)).toBe(false);
    }
    (adminAuthService.getProfile as jest.Mock).mockResolvedValue({ id: 'central-admin', role: 'MANAGER', isActive: true });
    const res = response();
    await new AdminSalesGateway().handle(req('GET', attachmentPath), res);
    expect(res.statusCode).toBe(403);
    expect(axios.post).not.toHaveBeenCalled();
  });

  it('canonicalizes encoded filenames and uses only the server-side Sales token', async () => {
    const stream = attachmentStream();
    (axios.request as jest.Mock).mockResolvedValue({ status: 200, headers: { 'content-type': 'image/png', 'content-length': '7' }, data: stream });
    const res = response();
    await new AdminSalesGateway().handle(req('GET', attachmentPath.replace('.png', '%2Epng')), res);
    expect(axios.request).toHaveBeenCalledWith(expect.objectContaining({
      url: `https://salesapi.zodo.ca/api/v1/admin${attachmentPath}`,
      headers: { Authorization: 'Bearer SALES-SERVICE-TOKEN', Accept: '*/*', 'Accept-Encoding': 'identity' },
      params: undefined, data: undefined, responseType: 'stream', decompress: false, maxRedirects: 0,
    }));
    expect(stream.pipe).toHaveBeenCalledWith(res);
    expect(res.setHeader).toHaveBeenCalledWith('Content-Length', '7');
    expect(res.json).not.toHaveBeenCalled();
    const signal = (axios.request as jest.Mock).mock.calls[0][0].signal;
    res.emit('close');
    expect(signal.aborted).toBe(true);
  });

  it('preserves binary bytes and only selected safe headers through Express compression', async () => {
    const payload = Buffer.from([0, 255, 128, 13, 10, 0, 241]);
    const upstream = new PassThrough();
    upstream.end(payload);
    (axios.request as jest.Mock).mockResolvedValue({ status: 200, data: upstream, headers: {
      'content-type': 'image/png', 'content-length': String(payload.length), 'content-encoding': 'identity',
      'content-disposition': "inline; filename*=UTF-8''file-1.png",
      'cache-control': 'public, max-age=31536000', location: 'https://untrusted.example/file',
      'set-cookie': 'upstream-auth=do-not-forward', 'x-internal-token': 'SALES-SERVICE-TOKEN',
    } });
    const app = express();
    app.use(compression());
    const gateway = new AdminSalesGateway();
    app.get('/support-tickets/:id/attachments/:storedName', (request, res) => {
      request.admin = { adminId: 'central-admin', email: 'admin@example.test', role: 'SUPER_ADMIN' };
      void gateway.handle(request, res);
    });
    const server = app.listen(0, '127.0.0.1');
    await new Promise<void>(resolve => server.once('listening', resolve));
    try {
      const result = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}${attachmentPath}`, {
        headers: { 'Accept-Encoding': 'gzip' }, signal: AbortSignal.timeout(2000),
      });
      expect(result.status).toBe(200);
      expect(Buffer.from(await result.arrayBuffer())).toEqual(payload);
      expect(result.headers.get('content-type')).toBe('image/png');
      expect(result.headers.get('content-disposition')).toBe("inline; filename*=UTF-8''file-1.png");
      expect(result.headers.get('content-length')).toBe(String(payload.length));
      expect(result.headers.get('cache-control')).toBe('private, no-store, no-transform');
      expect(result.headers.get('x-content-type-options')).toBe('nosniff');
      for (const name of ['location', 'set-cookie', 'x-internal-token', 'content-encoding']) {
        expect(result.headers.get(name)).toBeNull();
      }
    } finally {
      upstream.destroy(); server.closeAllConnections();
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
  });

  it.each([302, 401, 403, 404, 500])('does not relay attachment error/redirect bodies or credentials (%i)', async status => {
    const stream = attachmentStream();
    (axios.request as jest.Mock).mockResolvedValue({ status, headers: { location: 'https://untrusted.example' }, data: stream });
    const res = response();
    await new AdminSalesGateway().handle(req('GET', attachmentPath), res);
    expect(stream.destroy).toHaveBeenCalledTimes(1);
    expect(stream.pipe).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(status === 403 || status === 404 ? status : 502);
    expect(JSON.stringify(res.body)).not.toMatch(/TOKEN|secret|untrusted/);
    expect(axios.request).toHaveBeenCalledTimes(1);
  });

  it('rejects a compressed attachment instead of forwarding an incorrect length or encoding', async () => {
    const stream = attachmentStream();
    (axios.request as jest.Mock).mockResolvedValue({ status: 200, headers: { 'content-encoding': 'gzip' }, data: stream });
    const res = response();
    await new AdminSalesGateway().handle(req('GET', attachmentPath), res);
    expect(res.statusCode).toBe(502);
    expect(stream.destroy).toHaveBeenCalled();
    expect(stream.pipe).not.toHaveBeenCalled();
  });

  it('discards unsafe attachment headers and stops a broken binary stream', async () => {
    const stream = attachmentStream();
    (axios.request as jest.Mock).mockResolvedValue({ status: 200, data: stream, headers: {
      'content-type': 'text/html\r\nX-Injected: yes',
      'content-disposition': 'inline; filename=x\r\nSet-Cookie: injected',
      'content-length': '-1',
    } });
    const res = response();
    await new AdminSalesGateway().handle(req('GET', attachmentPath), res);
    expect(res.set).toHaveBeenCalledWith(expect.objectContaining({
      'Content-Type': 'application/octet-stream', 'Content-Disposition': 'attachment',
    }));
    expect(res.setHeader).not.toHaveBeenCalledWith('Content-Length', expect.anything());
    const onError = stream.on.mock.calls.find(([event]) => event === 'error')![1];
    onError();
    expect(res.destroy).toHaveBeenCalled();
    expect(res.end).not.toHaveBeenCalled();
  });
});
