import { Router, type RequestHandler } from 'express';
import { rolesController } from './roles.controller';
import { authenticate, loadEmployee } from '../../common/middleware/auth.middleware';
import { requirePermission } from '../../common/middleware/permission.middleware';
import { validate } from '../../common/middleware/validate.middleware';
import { PERMISSIONS } from '../../common/constants/permissions';
import { createRoleSchema, updateRoleSchema, roleQuerySchema, roleIdSchema } from './roles.validators';
import { prisma } from '../../config/database';
import { BadRequestError } from '../../common/errors/HttpErrors';

const router = Router();
router.use(authenticate);
router.use(loadEmployee);

const checkPermissionAssignment = requirePermission(PERMISSIONS.ROLES_ASSIGN_PERMISSIONS);
const requirePermissionAssignment: RequestHandler = (req, res, next) => {
    const permissionIds = req.body.permissionIds;
    if (permissionIds !== undefined && (req.method !== 'POST' || permissionIds.length > 0)) {
        return checkPermissionAssignment(req, res, next);
    }
    next();
};

/**
 * `permissions` (permission codes) used to be accepted and then ignored. Resolve the
 * codes to ids so they go through exactly the same checks as `permissionIds` (the
 * assign-permissions permission and the role guard: only permissions the caller
 * holds). Unknown codes, or both fields at once, are refused.
 */
export const resolvePermissionCodes: RequestHandler = async (req, _res, next) => {
    try {
        const codes: string[] | undefined = req.body?.permissions;
        const isCreate = req.method === 'POST';
        if (codes === undefined || (isCreate && codes.length === 0)) {
            delete req.body?.permissions;
            return next();
        }
        if (req.body.permissionIds !== undefined) {
            return next(new BadRequestError('Send either permissions (codes) or permissionIds, not both'));
        }
        const unique = [...new Set(codes)];
        const found = unique.length
            ? await prisma.permission.findMany({ where: { code: { in: unique } }, select: { id: true, code: true } })
            : [];
        const unknown = unique.filter((code) => !found.some((permission) => permission.code === code));
        if (unknown.length) {
            return next(new BadRequestError(`Unknown permission codes: ${unknown.join(', ')}`));
        }
        req.body.permissionIds = found.map((permission) => permission.id);
        delete req.body.permissions;
        next();
    } catch (error) {
        next(error);
    }
};

router.get('/', requirePermission(PERMISSIONS.ROLES_VIEW), validate(roleQuerySchema), rolesController.getMany.bind(rolesController));
router.post('/', requirePermission(PERMISSIONS.ROLES_CREATE), validate(createRoleSchema), resolvePermissionCodes, requirePermissionAssignment, rolesController.create.bind(rolesController));
router.get('/:id', requirePermission(PERMISSIONS.ROLES_VIEW), validate(roleIdSchema), rolesController.getById.bind(rolesController));
router.put('/:id', requirePermission(PERMISSIONS.ROLES_UPDATE), validate(roleIdSchema), validate(updateRoleSchema), resolvePermissionCodes, requirePermissionAssignment, rolesController.update.bind(rolesController));
router.delete('/:id', requirePermission(PERMISSIONS.ROLES_DELETE), validate(roleIdSchema), rolesController.delete.bind(rolesController));

export default router;
