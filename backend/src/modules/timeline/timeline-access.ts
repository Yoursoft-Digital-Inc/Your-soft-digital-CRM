import { Request, Response, NextFunction } from 'express';
import { prisma } from '../../config/database';
import { NotFoundError } from '../../common/errors/HttpErrors';
import {
    DataAccessContext,
    buildClientAccessWhere,
    buildLeadAccessWhere,
    buildProjectAccessWhere,
    buildTaskAccessWhere,
} from '../../common/access/data-access';

/** Is this record visible to the caller under the own-records rule? Unknown types are not scoped here. */
export async function canViewTimelineEntity(
    tenantId: string,
    entityType: string,
    entityId: string,
    dataAccess?: DataAccessContext,
): Promise<boolean> {
    if (!dataAccess || dataAccess.hasFullAccess) return true;
    const select = { id: true } as const;
    switch (entityType) {
        case 'Lead':
            return Boolean(await prisma.lead.findFirst({ where: { AND: [{ id: entityId, tenantId }, buildLeadAccessWhere(dataAccess)] }, select }));
        case 'Client':
            return Boolean(await prisma.client.findFirst({ where: { AND: [{ id: entityId, tenantId }, buildClientAccessWhere(dataAccess)] }, select }));
        case 'Contact':
            return Boolean(await prisma.contact.findFirst({
                where: { id: entityId, tenantId, OR: [{ companyId: null }, { company: buildClientAccessWhere(dataAccess) }] },
                select,
            }));
        case 'Project':
            return Boolean(await prisma.project.findFirst({ where: { AND: [{ id: entityId, tenantId }, buildProjectAccessWhere(dataAccess)] }, select }));
        case 'Task':
            return Boolean(await prisma.task.findFirst({ where: { AND: [{ id: entityId, tenantId }, buildTaskAccessWhere(dataAccess)] }, select }));
        case 'Invoice':
            return Boolean(await prisma.invoice.findFirst({ where: { id: entityId, tenantId, client: buildClientAccessWhere(dataAccess) }, select }));
        default:
            return true;
    }
}

/** 404 when the caller can't open the record whose timeline is asked for. */
export function requireTimelineEntityAccess(req: Request, _res: Response, next: NextFunction): void {
    const { entityType, entityId } = req.params;
    canViewTimelineEntity(req.context.tenantId, entityType, entityId, req.dataAccess)
        .then((allowed) => next(allowed ? undefined : new NotFoundError('Record not found')))
        .catch(next);
}
