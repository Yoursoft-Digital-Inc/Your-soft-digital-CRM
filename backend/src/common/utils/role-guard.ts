import type { Request } from 'express';
import { prisma } from '../../config/database';
import { ForbiddenError } from '../errors/HttpErrors';
import { SYSTEM_ROLES } from '../constants/roles';

/**
 * Rules that stop anyone handing out more access than they hold themselves:
 * - a role can only be given if every permission in it is one the actor has;
 * - only an Owner can make someone an Owner, or change an Owner's role;
 * - nobody can change their own role;
 * - the company always keeps at least one active Owner.
 */

function actorPermissions(req: Request): Set<string> {
    return new Set(req.permissions ?? []);
}

function actorIsOwner(req: Request): boolean {
    return req.user?.role === SYSTEM_ROLES.OWNER;
}

function missingFrom(actor: Set<string>, codes: string[]): string[] {
    return codes.filter((code) => !actor.has(code));
}

async function loadRole(roleId: string, tenantId: string) {
    return prisma.role.findFirst({
        where: { id: roleId, tenantId },
        select: { id: true, name: true, isSystemRole: true, permissions: { select: { permission: { select: { code: true } } } } },
    });
}

/** Throws unless the caller may give `roleId` to someone. A role that does not exist is left to the caller's own check. */
export async function assertCanGrantRole(req: Request, tenantId: string, roleId: string | undefined): Promise<void> {
    if (!roleId) return;
    const role = await loadRole(roleId, tenantId);
    if (!role) return;
    if (role.name === SYSTEM_ROLES.OWNER && role.isSystemRole && !actorIsOwner(req)) {
        throw new ForbiddenError('Only an Owner can give someone the Owner role');
    }
    const missing = missingFrom(actorPermissions(req), role.permissions.map((rp) => rp.permission.code));
    if (missing.length > 0) {
        throw new ForbiddenError('You cannot give a role that has more access than your own');
    }
}

/** Throws unless the caller may move this employee (in this company) to `roleId`. */
export async function assertCanChangeEmployeeRole(
    req: Request,
    tenantId: string,
    target: { employeeId?: string; userId?: string },
    roleId: string,
): Promise<void> {
    const employee = await prisma.employee.findFirst({
        where: { tenantId, ...(target.employeeId ? { id: target.employeeId } : { userId: target.userId }) },
        select: {
            id: true,
            roleId: true,
            role: { select: { name: true, isSystemRole: true, permissions: { select: { permission: { select: { code: true } } } } } },
        },
    });
    if (!employee) return;
    if (employee.roleId === roleId) return;

    if (employee.id === req.user?.employeeId) {
        throw new ForbiddenError('You cannot change your own role');
    }

    const targetIsOwner = employee.role.name === SYSTEM_ROLES.OWNER && employee.role.isSystemRole;
    if (targetIsOwner && !actorIsOwner(req)) {
        throw new ForbiddenError("Only an Owner can change an Owner's role");
    }
    const missing = missingFrom(actorPermissions(req), employee.role.permissions.map((rp) => rp.permission.code));
    if (missing.length > 0) {
        // Same check as before; the message now says what actually blocks it.
        const shown = missing.slice(0, 5).join(', ') + (missing.length > 5 ? `, and ${missing.length - 5} more` : '');
        throw new ForbiddenError(`You can only change roles for people whose access is within your own. Their current role includes permissions you don't have: ${shown}`);
    }

    await assertCanGrantRole(req, tenantId, roleId);

    if (targetIsOwner) {
        const otherOwners = await prisma.employee.count({
            where: {
                tenantId,
                id: { not: employee.id },
                isActive: true,
                role: { name: SYSTEM_ROLES.OWNER, isSystemRole: true },
            },
        });
        if (otherOwners === 0) throw new ForbiddenError('The company must keep at least one Owner');
    }
}

/**
 * Throws unless the caller may edit or delete this role. The Owner role is never editable;
 * other built-in roles keep their names; a role's new permissions must all be ones the caller has.
 */
export async function assertCanEditRole(
    req: Request,
    tenantId: string,
    roleId: string,
    change: { name?: string; permissionIds?: string[]; deleting?: boolean },
): Promise<void> {
    const role = await loadRole(roleId, tenantId);
    if (!role) return;
    if (role.isSystemRole && role.name === SYSTEM_ROLES.OWNER) {
        throw new ForbiddenError('The Owner role cannot be changed');
    }
    if (role.isSystemRole && (change.deleting || (change.name !== undefined && change.name !== role.name))) {
        throw new ForbiddenError('Built-in roles cannot be renamed or deleted');
    }
    const actor = actorPermissions(req);
    if (missingFrom(actor, role.permissions.map((rp) => rp.permission.code)).length > 0) {
        throw new ForbiddenError('You cannot change a role that has more access than your own');
    }
    if (change.permissionIds && change.permissionIds.length > 0) {
        const permissions = await prisma.permission.findMany({
            where: { id: { in: change.permissionIds } },
            select: { code: true },
        });
        if (missingFrom(actor, permissions.map((p) => p.code)).length > 0) {
            throw new ForbiddenError('You cannot give a role permissions you do not have yourself');
        }
    }
}

/** Throws unless every permission in `permissionIds` is one the caller has (used when creating a role). */
export async function assertCanGrantPermissions(req: Request, permissionIds: string[] | undefined): Promise<void> {
    if (!permissionIds || permissionIds.length === 0) return;
    const permissions = await prisma.permission.findMany({ where: { id: { in: permissionIds } }, select: { code: true } });
    if (missingFrom(actorPermissions(req), permissions.map((p) => p.code)).length > 0) {
        throw new ForbiddenError('You cannot give a role permissions you do not have yourself');
    }
}

/** Fields that identify a person or control how they sign in. */
export const ACCOUNT_IDENTITY_FIELDS = ['email', 'firstName', 'lastName', 'phone', 'avatar', 'password', 'status', 'isActive'] as const;

export function touchesAccountIdentity(body: Record<string, unknown> | undefined): boolean {
    if (!body) return false;
    return ACCOUNT_IDENTITY_FIELDS.some((field) => body[field] !== undefined);
}

/**
 * Throws unless the caller may change this person's sign-in or identity details (email, name, phone,
 * photo, password, access status). People can always change their own. Only an Owner can change an
 * Owner's, and nobody can change those of someone whose role holds permissions they don't have.
 */
export async function assertCanManageAccount(
    req: Request,
    tenantId: string,
    target: { employeeId?: string; userId?: string },
): Promise<void> {
    if (target.userId && target.userId === req.user?.userId) return;
    if (target.employeeId && target.employeeId === req.user?.employeeId) return;
    if (actorIsOwner(req)) return;

    const employee = await prisma.employee.findFirst({
        where: { tenantId, ...(target.employeeId ? { id: target.employeeId } : { userId: target.userId }) },
        select: {
            id: true,
            userId: true,
            role: { select: { name: true, isSystemRole: true, permissions: { select: { permission: { select: { code: true } } } } } },
        },
    });
    if (!employee) return;
    if (employee.userId === req.user?.userId || employee.id === req.user?.employeeId) return;

    const targetIsOwner = employee.role?.name === SYSTEM_ROLES.OWNER && employee.role?.isSystemRole;
    if (targetIsOwner) {
        throw new ForbiddenError("Only an Owner can change an Owner's account details");
    }
    const missing = missingFrom(actorPermissions(req), (employee.role?.permissions ?? []).map((rp) => rp.permission.code));
    if (missing.length > 0) {
        throw new ForbiddenError("You can only change account details for people whose access is within your own");
    }
}
