import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/database';
import { loadEmployee } from '../../common/middleware/auth.middleware';
import { loadDataAccess } from '../../common/middleware/data-access.middleware';
import { invoiceAccessWhere } from '../invoices/finance-access';
import { mergeWhereWithAccess } from '../../common/access/data-access';
import { requireAnyPermission, requirePermission } from '../../common/middleware/permission.middleware';
import { validate } from '../../common/middleware/validate.middleware';
import { PERMISSIONS } from '../../common/constants/permissions';
import { ConflictError, ForbiddenError, NotFoundError } from '../../common/errors/HttpErrors';
import { sendSuccess } from '../../common/utils/responseFormatter';
import { catalogPrice, getStripeClient, getStripeConfig, hostedStripeUrl } from './stripe.client';
import { checkoutResponse, createHostedCheckout, refreshCheckout } from './stripe.checkout';

const router = Router();
router.use(loadEmployee);
const action = (fn: (req: Request) => Promise<unknown>) => async (req: Request, res: Response, next: NextFunction) => {
  try { sendSuccess(res, await fn(req)); } catch (error) { next(error); }
};
const key = (req: Request) => typeof req.headers['idempotency-key'] === 'string' ? req.headers['idempotency-key'] : '';
const readPermissions = [PERMISSIONS.SETTINGS_VIEW, PERMISSIONS.ROOF_ESTIMATOR_VIEW, PERMISSIONS.ROOF_ESTIMATOR_CREATE, PERMISSIONS.ROOF_ESTIMATOR_SETTINGS];
export async function stripeStatus(tenantId: string) {
  const enabled = process.env.STRIPE_PAYMENTS_ENABLED === 'true';
  let config;
  try { config = getStripeConfig(); } catch { return { enabled, configured: false, mode: null, subscriptionsAvailable: false, walletTopupsAvailable: false, portalAvailable: false }; }
  let subscriptionsAvailable = true;
  try { for (const plan of ['STARTER', 'PROFESSIONAL', 'ENTERPRISE'] as const) for (const cycle of ['MONTHLY', 'YEARLY'] as const) catalogPrice(plan, cycle); }
  catch { subscriptionsAvailable = false; }
  const customer = await prisma.stripeCustomer.findUnique({ where: { tenantId } });
  return { enabled, configured: true, mode: config.mode, subscriptionsAvailable, walletTopupsAvailable: true,
    portalAvailable: Boolean(config.portalConfigurationId && customer?.customerId && customer.mode === config.mode) };
}
router.get('/status', requireAnyPermission(readPermissions), action(req => stripeStatus(req.context.tenantId)));
router.post('/subscription-checkout', requirePermission(PERMISSIONS.SETTINGS_UPDATE),
  validate(z.object({ body: z.object({ planType: z.enum(['STARTER', 'PROFESSIONAL', 'ENTERPRISE']), billingCycle: z.enum(['MONTHLY', 'YEARLY']) }).strict() })),
  action(req => createHostedCheckout({ tenantId: req.context.tenantId, userId: req.user!.userId, kind: 'SUBSCRIPTION', ...req.body }, key(req))));
router.post('/wallet-checkout', requirePermission(PERMISSIONS.ROOF_ESTIMATOR_SETTINGS),
  validate(z.object({ body: z.object({ amount: z.number().finite().min(20).max(5000).refine(value => Math.abs(value * 100 - Math.round(value * 100)) < 0.0000001, 'Use at most two decimal places') }).strict() })),
  action(req => createHostedCheckout({ tenantId: req.context.tenantId, userId: req.user!.userId, kind: 'WALLET', amountCents: Math.round(req.body.amount * 100) }, key(req))));
router.get('/checkouts/:checkoutId', loadDataAccess, validate(z.object({ params: z.object({ checkoutId: z.string().uuid() }) })), action(async req => {
  const checkout = await prisma.stripeCheckout.findFirst({ where: { id: req.params.checkoutId, tenantId: req.context.tenantId } });
  if (!checkout) throw new NotFoundError('Checkout not found');
  const allowed = checkout.kind === 'WALLET' ? [PERMISSIONS.ROOF_ESTIMATOR_VIEW, PERMISSIONS.ROOF_ESTIMATOR_CREATE] : checkout.kind === 'INVOICE' ? [PERMISSIONS.INVOICES_VIEW] : [PERMISSIONS.SETTINGS_VIEW];
  if (!allowed.some(permission => req.permissions?.includes(permission))) throw new ForbiddenError('Checkout access denied');
  if (checkout.kind === 'INVOICE' && (!checkout.invoiceId || !await prisma.invoice.findFirst({ where: mergeWhereWithAccess({ id: checkout.invoiceId, tenantId: checkout.tenantId }, invoiceAccessWhere(req.dataAccess)), select: { id: true } }))) throw new NotFoundError('Checkout not found');
  // Invoice checkout status is tenant-scoped; no customer details or hosted URL are returned.
  const current = await refreshCheckout(checkout);
  const response = checkoutResponse(current);
  return { checkoutId: response.checkoutId, kind: current.kind, status: current.status, amount: response.amount, currency: response.currency, reconciliationRequired: Boolean(current.reconciliationReason) };
}));
router.post('/portal', requirePermission(PERMISSIONS.SETTINGS_UPDATE), validate(z.object({ body: z.object({}).strict().default({}) })), action(async req => {
  const config = getStripeConfig();
  const customer = await prisma.stripeCustomer.findUnique({ where: { tenantId: req.context.tenantId } });
  if (!customer?.customerId || customer.mode !== config.mode || !config.portalConfigurationId) throw new ConflictError('A configured billing portal and Stripe customer are required');
  const portal = await getStripeClient().billingPortal.sessions.create({ customer: customer.customerId,
    configuration: config.portalConfigurationId, return_url: `${config.frontendOrigin}/settings/billing` });
  return { url: hostedStripeUrl(portal.url, true) };
}));
export default router;
