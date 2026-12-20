/**
 * EagleView Routes — Measurement Order API
 */

import crypto from 'crypto';
import { NextFunction, Request, Response, Router } from 'express';
import { config } from '../../config';
import { eagleViewController } from './eagleview.controller';
import { loadEmployee } from '../../common/middleware/auth.middleware';
import { requirePermission } from '../../common/middleware/permission.middleware';
import { PERMISSIONS } from '../../common/constants/permissions';
import { requirePaidEstimatorUsage } from '../roof-estimator/paid-provider-access';

const router = Router();
router.use(loadEmployee);

// Order endpoints
router.post(
  '/orders/instant',
  requirePermission(PERMISSIONS.ROOF_ESTIMATOR_CREATE),
  requirePaidEstimatorUsage,
  eagleViewController.createOrderInstant.bind(eagleViewController)
);
router.post(
  '/orders',
  requirePermission(PERMISSIONS.ROOF_ESTIMATOR_CREATE),
  requirePaidEstimatorUsage,
  eagleViewController.createOrder.bind(eagleViewController)
);
router.get(
  '/orders/:orderId',
  requirePermission(PERMISSIONS.ROOF_ESTIMATOR_VIEW),
  requirePaidEstimatorUsage,
  eagleViewController.getOrder.bind(eagleViewController)
);

// Health
router.get(
  '/health',
  requirePermission(PERMISSIONS.ROOF_ESTIMATOR_VIEW),
  eagleViewController.healthCheck.bind(eagleViewController)
);

export default router;

/**
 * EagleView callbacks carry the shared secret EAGLEVIEW_WEBHOOK_SECRET, either in the
 * `x-eagleview-webhook-secret` header, as `Authorization: Bearer <secret>`, or as a
 * `token` query parameter on the registered callback URL. Without a configured secret
 * every callback is refused.
 */
export function requireEagleViewWebhookSecret(req: Request, res: Response, next: NextFunction): void {
  const expected = config.integrations.eagleview.webhookSecret;
  const auth = req.get('authorization') || '';
  const supplied = req.get('x-eagleview-webhook-secret')
    || (auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : '')
    || (typeof req.query.token === 'string' ? req.query.token : '');
  if (!expected || !supplied || !secretsMatch(supplied, expected)) {
    res.status(401).json({ success: false, message: 'Webhook authentication failed', code: 'WEBHOOK_UNAUTHORIZED' });
    return;
  }
  next();
}

function secretsMatch(supplied: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(supplied).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

// Webhook routes: no user session, authenticated by the shared secret above.
export const eagleViewWebhookRouter = Router();
eagleViewWebhookRouter.get('/OrderStatusUpdate', requireEagleViewWebhookSecret, eagleViewController.handleWebhook.bind(eagleViewController));
eagleViewWebhookRouter.post('/OrderStatusUpdate', requireEagleViewWebhookSecret, eagleViewController.handleWebhook.bind(eagleViewController));
eagleViewWebhookRouter.post('/FileDelivery', requireEagleViewWebhookSecret, eagleViewController.handleWebhook.bind(eagleViewController));
