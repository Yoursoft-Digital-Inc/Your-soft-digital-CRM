import { Request, Response, NextFunction } from 'express';
import { tenantsService } from './tenants.service';
import { sendSuccess, sendCreated, sendNoContent } from '../../common/utils/responseFormatter';
import { sanitizeBody } from '../../common/utils/sanitize-body';
import { ForbiddenError, NotFoundError } from '../../common/errors/HttpErrors';

/** Fields a company's own admins may change through PUT /tenants/:id. */
const TENANT_EDITABLE_FIELDS = ['name', 'domain'];

/**
 * Runs before validation, which would otherwise drop unknown keys such as
 * `subscriptionTier` and answer 200 while changing nothing. Plan, billing and
 * any other field outside the editable list are refused with 403.
 */
export function rejectNonEditableTenantFields(req: Request, _res: Response, next: NextFunction): void {
    const body = req.body && typeof req.body === 'object' ? req.body as Record<string, unknown> : {};
    const blocked = Object.keys(body).filter((key) => !TENANT_EDITABLE_FIELDS.includes(key));
    if (blocked.length > 0) {
        next(new ForbiddenError(`These fields cannot be changed here: ${blocked.join(', ')}. Plan changes go through billing.`));
        return;
    }
    next();
}

/** The :id must be the caller's own company; anything else looks like it does not exist. */
function ownTenantId(req: Request): string {
    const tenantId = req.user?.tenantId;
    if (!tenantId || req.params.id !== tenantId) throw new NotFoundError('Tenant not found');
    return tenantId;
}

export class TenantsController {
    /**
     * Customer accounts may only ever see or rename their own company.
     * Creating and deleting companies, and changing plan, status or settings,
     * belong to sign-up and the platform super-admin, never to a tenant user.
     */
    async create(_req: Request, _res: Response, next: NextFunction): Promise<void> {
        next(new ForbiddenError('Companies cannot be created from a customer account'));
    }

    async getMany(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const tenantId = req.user?.tenantId;
            if (!tenantId) throw new ForbiddenError('No company on this account');
            const tenant = await tenantsService.getById(tenantId);
            sendSuccess(res, [tenant], undefined, 200, { page: 1, limit: 1, total: 1, totalPages: 1, hasNextPage: false, hasPrevPage: false });
        } catch (e) { next(e); }
    }

    async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const tenant = await tenantsService.getById(ownTenantId(req));
            sendSuccess(res, tenant);
        } catch (e) { next(e); }
    }

    async update(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const body = sanitizeBody(req.body) as Record<string, unknown>;
            const blocked = Object.keys(body).filter((key) => !TENANT_EDITABLE_FIELDS.includes(key));
            if (blocked.length > 0) {
                throw new ForbiddenError(`These fields cannot be changed here: ${blocked.join(', ')}`);
            }
            const tenant = await tenantsService.update(ownTenantId(req), body as any);
            sendSuccess(res, tenant, 'Tenant updated');
        } catch (e) { next(e); }
    }

    async delete(_req: Request, _res: Response, next: NextFunction): Promise<void> {
        next(new ForbiddenError('Companies cannot be deleted from a customer account'));
    }

    /**
     * PATCH /tenants/business-type
     * Updates the current tenant's businessType in settings.
     * Uses the authenticated employee's tenantId — no ID in URL needed.
     */
    async updateBusinessType(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const tenantId = (req as any).tenantContext?.tenantId || (req as any).employee?.tenantId;
            if (!tenantId) {
                res.status(400).json({ success: false, message: 'Tenant context not found' });
                return;
            }
            const { businessType } = sanitizeBody(req.body);
            if (!businessType || typeof businessType !== 'string') {
                res.status(400).json({ success: false, message: 'businessType is required' });
                return;
            }
            const result = await tenantsService.updateBusinessType(tenantId, businessType);
            sendSuccess(res, result, 'Business type updated');
        } catch (e) { next(e); }
    }

    async getOnboarding(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const tenantId = req.user?.tenantId;
            if (!tenantId) {
                res.status(400).json({ success: false, message: 'Tenant context not found' });
                return;
            }

            const result = await tenantsService.getOnboarding(tenantId);
            sendSuccess(res, result);
        } catch (e) { next(e); }
    }

    async completeOnboarding(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const tenantId = req.user?.tenantId;
            if (!tenantId) {
                res.status(400).json({ success: false, message: 'Tenant context not found' });
                return;
            }

            const result = await tenantsService.completeOnboarding(tenantId, sanitizeBody(req.body));
            sendSuccess(res, result, 'Onboarding completed');
        } catch (e) { next(e); }
    }
}

export const tenantsController = new TenantsController();
