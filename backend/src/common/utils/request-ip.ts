import { Request } from 'express';

/**
 * Client IP for logging, auditing and rate limiting.
 *
 * Uses Express's `req.ip`, which honours the `trust proxy` setting in app.ts:
 * only the hop added by our own reverse proxy is trusted, so a visitor cannot
 * pick their own address by sending an X-Forwarded-For header.
 */
export function getRequestIp(req: Request): string {
  return req.ip || req.socket?.remoteAddress || 'unknown';
}
