import axios from 'axios';
import jwt from 'jsonwebtoken';
import type { Request, Response } from 'express';
import { config } from '../../config';
import { adminAuthService } from './admin-auth.service';

const readRoutes = /^\/(dashboard-metrics|revenue|subscriptions|system-health|audit-logs|support-team|tenants(?:\/[a-zA-Z0-9_-]+)?|support-tickets(?:\/(?:stream|[a-zA-Z0-9_-]+))?)$/;
const writeRoutes: Record<string, RegExp> = {
  PUT: /^\/tenants\/[a-zA-Z0-9_-]+\/(suspend|activate|upgrade|cancel)$/,
  DELETE: /^\/(tenants|support-tickets)\/[a-zA-Z0-9_-]+$/,
  PATCH: /^\/support-tickets\/[a-zA-Z0-9_-]+\/(status|assign)$/,
  POST: /^\/support-tickets\/[a-zA-Z0-9_-]+\/messages$/,
};

function salesAttachmentPath(path: string): string | null {
  const match = /^\/support-tickets\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/attachments\/([^/]+)$/i.exec(path);
  if (!match) return null;
  try {
    const storedName = decodeURIComponent(match[2]);
    // Both uploaders store UUID-prefixed names containing only these characters.
    // Decode once, validate, then re-encode: separators and double encoding cannot
    // change which upstream ticket or file receives the service credential.
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,254}$/.test(storedName)) return null;
    return `/support-tickets/${match[1]}/attachments/${encodeURIComponent(storedName)}`;
  } catch { return null; }
}

export function isSalesAdminRoute(method: string, path: string) {
  return method === 'GET' ? readRoutes.test(path) || salesAttachmentPath(path) !== null : Boolean(writeRoutes[method]?.test(path));
}

/** Server-only bridge: the platform JWT is never sent to the Sales backend. */
export class AdminSalesGateway {
  private token: { value: string; expiresAt: number } | null = null;
  private login: Promise<string> | null = null;
  private retryLoginAt = 0;

  private async getToken(baseUrl: string): Promise<string> {
    if (this.token && this.token.expiresAt > Date.now()) return this.token.value;
    if (this.login) return this.login;
    if (Date.now() < this.retryLoginAt) throw new Error('Sales connection unavailable');

    this.login = (async () => {
      try {
        const response = await axios.post(`${baseUrl}/auth/login`, {
          email: config.admin.sales.email,
          password: config.admin.sales.password,
        }, { timeout: 8000, maxRedirects: 0 });
        const session = response.data?.data;
        if (typeof session?.token !== 'string' || session.admin?.role !== 'SUPER_ADMIN') {
          throw new Error('Sales service account requires super-admin access');
        }
        const claims = jwt.decode(session.token);
        const expiry = typeof claims === 'object' && typeof claims?.exp === 'number'
          ? claims.exp * 1000 - 30000 : Date.now() + 30 * 60 * 1000;
        if (expiry <= Date.now()) throw new Error('Sales session expired');
        this.token = { value: session.token, expiresAt: Math.min(expiry, Date.now() + 30 * 60 * 1000) };
        return session.token;
      } catch {
        // A page makes several concurrent requests. Do not exhaust the upstream
        // login limiter when service credentials are missing or invalid.
        this.retryLoginAt = Date.now() + 15 * 60 * 1000;
        throw new Error('Sales connection unavailable');
      } finally { this.login = null; }
    })();
    return this.login;
  }

  handle = async (req: Request, res: Response): Promise<void> => {
    res.setHeader('Cache-Control', 'private, no-store');
    if (!req.admin) {
      res.status(401).json({ success: false, message: 'Admin authentication required' });
      return;
    }
    // Recheck current database permissions, not just an old role inside a JWT.
    let actor;
    try { actor = await adminAuthService.getProfile(req.admin.adminId); }
    catch {
      res.status(401).json({ success: false, message: 'Admin session is no longer active' });
      return;
    }
    if (!actor.isActive || actor.role !== 'SUPER_ADMIN') {
      res.status(403).json({ success: false, message: 'Platform super-admin access is required for Sales CRM' });
      return;
    }
    if (!isSalesAdminRoute(req.method, req.path)) {
      res.status(404).json({ success: false, message: 'Sales admin route not found' });
      return;
    }

    const settings = config.admin.sales;
    if (!settings.email || !settings.password) {
      res.status(503).json({ success: false, code: 'SALES_ADMIN_NOT_CONFIGURED', message: 'The Sales CRM admin connection has not been configured.' });
      return;
    }
    const controller = new AbortController();
    const disconnect = () => controller.abort();
    res.on('close', disconnect);
    let streaming = false;
    try {
      const base = new URL(settings.apiUrl);
      if (base.protocol !== 'https:' || base.username || base.password || base.search || base.hash || !base.pathname.replace(/\/+$/, '').endsWith('/api/v1/admin')) {
        throw new Error('Invalid Sales admin origin');
      }
      const baseUrl = base.href.replace(/\/+$/, '');
      const token = await this.getToken(baseUrl);
      if (controller.signal.aborted) return;
      const isStream = req.path === '/support-tickets/stream';
      const attachmentPath = req.method === 'GET' ? salesAttachmentPath(req.path) : null;
      const streamedBody = isStream || Boolean(attachmentPath);
      const response = await axios.request({
        method: req.method,
        url: `${baseUrl}${attachmentPath || req.path}`,
        params: attachmentPath ? undefined : req.query,
        data: req.method === 'GET' ? undefined : req.body,
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: isStream ? 'text/event-stream' : attachmentPath ? '*/*' : 'application/json',
          ...(attachmentPath ? { 'Accept-Encoding': 'identity' } : {}),
        },
        timeout: streamedBody ? 35000 : 12000,
        maxRedirects: 0,
        signal: controller.signal,
        responseType: streamedBody ? 'stream' : 'json',
        ...(attachmentPath ? { decompress: false } : {}),
        validateStatus: () => true,
      });
      if (controller.signal.aborted) {
        if (streamedBody) response.data.destroy();
        return;
      }
      if (response.status === 401) {
        if (this.token?.value === token) this.token = null;
      }
      if (req.method !== 'GET') {
        await adminAuthService.logAction(actor.id, 'SALES_CRM_REQUEST', 'SalesCRM', req.path, { method: req.method, status: response.status }, req.ip);
      }
      if (response.status >= 300 && response.status < 400 || response.status === 401 || response.status >= 500) {
        if (streamedBody) response.data.destroy();
        res.status(502).json({ success: false, message: 'Sales CRM is temporarily unavailable. Please try again.' });
        return;
      }
      if (attachmentPath) {
        // The Sales endpoint checks the nondeleted ticket's attachment metadata
        // and resolves its tenant directory; never accept a client-provided URL.
        const encoding = response.headers['content-encoding'];
        if (response.status !== 200 || (encoding && encoding !== 'identity')) {
          response.data.destroy();
          res.status(response.status >= 400 && response.status < 500 ? response.status : 502)
            .json({ success: false, message: 'The Sales ticket attachment is unavailable.' });
          return;
        }
        const type = String(response.headers['content-type'] || '').split(';')[0].trim();
        const disposition = response.headers['content-disposition'];
        const length = response.headers['content-length'];
        res.status(200).set({
          'Content-Type': /^[a-zA-Z0-9!#$&^_.+-]+\/[a-zA-Z0-9!#$&^_.+-]+$/.test(type) ? type : 'application/octet-stream',
          'Content-Disposition': typeof disposition === 'string' && disposition.length <= 1024
            && /^[\x20-\x7e]+$/.test(disposition) && /^(?:attachment|inline)(?:;|$)/i.test(disposition)
            ? disposition : 'attachment',
          'Cache-Control': 'private, no-store, no-transform',
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "default-src 'none'; sandbox",
        });
        if (typeof length === 'string' && /^\d+$/.test(length) && Number.isSafeInteger(Number(length))) {
          res.setHeader('Content-Length', length);
        }
        streaming = true;
        response.data.on('error', () => { if (!res.destroyed) res.destroy(); });
        response.data.pipe(res);
      } else if (isStream) {
        if (response.status !== 200 || !String(response.headers['content-type']).startsWith('text/event-stream')) {
          response.data.destroy();
          res.status(502).json({ success: false, message: 'Sales support updates are unavailable.' });
          return;
        }
        res.status(200).set({
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'private, no-store, no-transform',
          'Connection': 'keep-alive',
          'X-Accel-Buffering': 'no',
        });
        res.flushHeaders();
        streaming = true;
        response.data.on('error', () => { if (!res.destroyed) res.end(); });
        response.data.pipe(res);
      } else {
        res.status(response.status).json(response.data);
      }
    } catch {
      // Axios errors contain request headers and login bodies. Never serialize
      // them to logs or to the browser.
      if (!controller.signal.aborted && !res.headersSent) {
        res.status(502).json({ success: false, message: 'The Sales CRM admin connection is unavailable. Contact your platform administrator.' });
      }
    } finally {
      if (!streaming) res.off('close', disconnect);
    }
  };
}

export const adminSalesGateway = new AdminSalesGateway();
