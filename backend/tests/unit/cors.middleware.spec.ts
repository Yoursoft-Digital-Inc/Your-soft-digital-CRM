import express from 'express';
import { createServer, request } from 'http';
import type { AddressInfo } from 'net';
import { corsMiddleware, isOriginAllowed } from '../../src/common/middleware/cors.middleware';

describe('CORS native app origins', () => {
  it.each([
    'https://localhost',
    'capacitor://localhost',
  ])('allows the Capacitor origin %s', (origin) => {
    expect(isOriginAllowed(origin)).toBe(true);
  });

  it('continues to reject unrelated origins', () => {
    expect(isOriginAllowed('https://malicious.example')).toBe(false);
  });
});

describe('Payment checkout browser preflight', () => {
  it.each(['https://roofing.zodo.ca', 'https://localhost', 'capacitor://localhost'])('allows the idempotency header from %s', async origin => {
    const app = express();
    app.use(corsMiddleware);
    const server = createServer(app);
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    try {
      const response = await new Promise<{ status?: number; headers: Record<string, unknown> }>((resolve, reject) => {
        const req = request({ hostname: '127.0.0.1', port: (server.address() as AddressInfo).port,
          method: 'OPTIONS', path: '/api/v1/stripe/wallet-checkout', headers: {
            Origin: origin, 'Access-Control-Request-Method': 'POST',
            'Access-Control-Request-Headers': 'authorization,content-type,idempotency-key',
          } }, res => { res.resume(); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers })); });
        req.on('error', reject); req.end();
      });
      expect(response.status).toBe(204);
      expect(response.headers['access-control-allow-origin']).toBe(origin);
      expect(String(response.headers['access-control-allow-headers']).toLowerCase().split(',').map(value => value.trim())).toContain('idempotency-key');
    } finally { await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
  });
});
