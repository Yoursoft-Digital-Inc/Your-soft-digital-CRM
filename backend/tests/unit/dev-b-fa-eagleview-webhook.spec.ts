jest.mock('../../src/config', () => ({ config: { integrations: { eagleview: { webhookSecret: undefined as string | undefined } }, app: {} } }));
jest.mock('../../src/common/middleware/auth.middleware', () => ({ loadEmployee: jest.fn() }));
jest.mock('../../src/modules/eagleview/eagleview.controller', () => ({ eagleViewController: { handleWebhook: jest.fn(), createOrderInstant: jest.fn(), createOrder: jest.fn(), getOrder: jest.fn(), healthCheck: jest.fn() } }));
jest.mock('../../src/modules/roof-estimator/paid-provider-access', () => ({ requirePaidEstimatorUsage: jest.fn() }));
jest.mock('../../src/common/utils/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), debug: jest.fn(), error: jest.fn() } }));

import { config } from '../../src/config';
import { eagleViewWebhookRouter, requireEagleViewWebhookSecret } from '../../src/modules/eagleview/eagleview.routes';

function call(headers: Record<string, string> = {}, query: Record<string, string> = {}) {
  const res: any = { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() };
  const next = jest.fn();
  const req: any = { get: (name: string) => headers[name.toLowerCase()], query };
  requireEagleViewWebhookSecret(req, res, next);
  return { status: res.status.mock.calls[0]?.[0], passed: next.mock.calls.length === 1 };
}

describe('#22 EagleView webhooks need the shared secret', () => {
  afterEach(() => { (config as any).integrations.eagleview.webhookSecret = undefined; });

  it('refuses everything with 401 when no secret is configured', () => {
    expect(call({ 'x-eagleview-webhook-secret': 'anything' })).toEqual({ status: 401, passed: false });
  });

  it('refuses missing or wrong credentials and accepts the right one', () => {
    (config as any).integrations.eagleview.webhookSecret = 's3cret-value';
    expect(call()).toEqual({ status: 401, passed: false });
    expect(call({ 'x-eagleview-webhook-secret': 'wrong' })).toEqual({ status: 401, passed: false });
    expect(call({ 'x-eagleview-webhook-secret': 's3cret-value' }).passed).toBe(true);
    expect(call({ authorization: 'Bearer s3cret-value' }).passed).toBe(true);
    expect(call({}, { token: 's3cret-value' }).passed).toBe(true);
  });

  it('guards both callback paths', () => {
    for (const path of ['/FileDelivery', '/OrderStatusUpdate']) {
      const layers = (eagleViewWebhookRouter as any).stack.filter((l: any) => l.route?.path === path);
      expect(layers.length).toBeGreaterThan(0);
      for (const layer of layers) expect(layer.route.stack[0].handle).toBe(requireEagleViewWebhookSecret);
    }
  });
});
