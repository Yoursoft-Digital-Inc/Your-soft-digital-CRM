import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { loadEmployee } from '../../common/middleware/auth.middleware';
import { loadDataAccess } from '../../common/middleware/data-access.middleware';
import { requirePermission } from '../../common/middleware/permission.middleware';
import { validate } from '../../common/middleware/validate.middleware';
import { PERMISSIONS } from '../../common/constants/permissions';
import { BadRequestError, ForbiddenError } from '../../common/errors/HttpErrors';
import { ROUTE_MODULE_MAP } from '../../common/constants/modules.guard';
import { sendSuccess } from '../../common/utils/responseFormatter';
import { invoiceCheckoutIdempotencyKeySchema } from '../invoices/invoices.validators';
import { requireFinanceAccess } from '../invoices/finance-access';
import { stripeConnectService } from './stripe-connect.service';
import { registerConnectedInvoiceHooks } from '../stripe/stripe.integrations';
import { connectedInvoiceHooks } from './stripe-connect.settlement';

registerConnectedInvoiceHooks(connectedInvoiceHooks);
const router = Router();
router.use(loadEmployee);
router.use(loadDataAccess);

export const stripeConnectCompleteSchema = z.object({ body: z.object({
    code: z.string().min(1).max(1024), state: z.string().min(1).max(256),
}).strict() });
export const stripeInvoiceCheckoutSchema = z.object({
    params: z.object({ invoiceId: z.string().uuid() }),
    body: z.object({}).strict().default({}),
});
const emptyBody = z.object({ body: z.object({}).strict().default({}) });
const context = (req: Request) => ({ tenantId: req.context.tenantId, userId: req.user?.userId, dataAccess: req.dataAccess });
const action = (fn: (req: Request) => Promise<unknown>) => async (req: Request, res: Response, next: NextFunction) => {
    try { sendSuccess(res, await fn(req)); } catch (error) { next(error); }
};
const requireInvoiceModule = (req: Request, _res: Response, next: NextFunction) => {
    const enabled = (req.tenant?.settings as { enabledModules?: unknown } | undefined)?.enabledModules;
    if (Array.isArray(enabled) && !ROUTE_MODULE_MAP.invoices.some(module => enabled.includes(module))) {
        return next(new ForbiddenError('The invoices module is not enabled for your organization', 'MODULE_DISABLED'));
    }
    next();
};

router.get('/connect/status', requirePermission(PERMISSIONS.SETTINGS_VIEW),
    action(req => stripeConnectService.getStatus(req.context.tenantId)));
router.post('/connect/authorize', requirePermission(PERMISSIONS.SETTINGS_UPDATE), validate(emptyBody),
    action(req => stripeConnectService.authorize(context(req))));
router.post('/connect/complete', requirePermission(PERMISSIONS.SETTINGS_UPDATE), validate(stripeConnectCompleteSchema),
    action(req => stripeConnectService.complete(context(req), req.body)));
router.post('/connect/disconnect', requirePermission(PERMISSIONS.SETTINGS_UPDATE), validate(emptyBody),
    action(req => stripeConnectService.disconnect(context(req))));
router.post('/invoices/:invoiceId/checkout', requireInvoiceModule, requirePermission(PERMISSIONS.INVOICES_UPDATE),
    validate(stripeInvoiceCheckoutSchema), requireFinanceAccess('invoice', 'params', 'invoiceId'),
    action(req => {
        const key = invoiceCheckoutIdempotencyKeySchema.safeParse(req.headers['idempotency-key']);
        if (!key.success) throw new BadRequestError('A valid Idempotency-Key header is required');
        return stripeConnectService.createInvoiceCheckout(context(req), req.params.invoiceId, key.data);
    }));

export default router;
