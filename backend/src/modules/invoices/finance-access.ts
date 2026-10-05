import { Prisma } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import { prisma } from '../../config/database';
import { NotFoundError } from '../../common/errors/HttpErrors';
import { buildClientAccessWhere, buildLeadAccessWhere, buildProjectAccessWhere, DataAccessContext, mergeWhereWithAccess } from '../../common/access/data-access';

export function invoiceAccessWhere(access?: DataAccessContext): Prisma.InvoiceWhereInput {
    if (!access || access.hasFullAccess) return {};
    return { OR: [
        { client: buildClientAccessWhere(access) },
        { project: { deletedAt: null, ...buildProjectAccessWhere(access) } },
        ...(access.employeeId ? [{ createdById: access.employeeId }] : []),
    ] };
}

export function quoteAccessWhere(access?: DataAccessContext): Prisma.QuoteWhereInput {
    if (!access || access.hasFullAccess) return {};
    return { OR: [
        { client: buildClientAccessWhere(access) },
        { lead: buildLeadAccessWhere(access) },
        { projects: { some: { deletedAt: null, ...buildProjectAccessWhere(access) } } },
        ...(access.employeeId ? [{ createdById: access.employeeId }] : []),
    ] };
}

export function paymentAccessWhere(access?: DataAccessContext): Prisma.InvoicePaymentWhereInput {
    if (!access || access.hasFullAccess) return {};
    return { OR: [
        { client: buildClientAccessWhere(access) },
        { invoice: invoiceAccessWhere(access) },
        { project: { deletedAt: null, ...buildProjectAccessWhere(access) } },
    ] };
}

export function requireFinanceAccess(kind: 'invoice' | 'quote' | 'payment', source: 'params' | 'body' = 'params', key = 'id') {
    return async (req: Request, _res: Response, next: NextFunction) => {
        try {
            const id = req[source][key];
            const base = { id, tenantId: req.context.tenantId };
            let record: { id: string } | null = null;
            if (typeof id === 'string' && id) {
                if (kind === 'invoice') record = await prisma.invoice.findFirst({ where: mergeWhereWithAccess(base, invoiceAccessWhere(req.dataAccess)), select: { id: true } });
                if (kind === 'quote') record = await prisma.quote.findFirst({ where: mergeWhereWithAccess(base, quoteAccessWhere(req.dataAccess)), select: { id: true } });
                if (kind === 'payment') record = await prisma.invoicePayment.findFirst({ where: mergeWhereWithAccess(base, paymentAccessWhere(req.dataAccess)), select: { id: true } });
            }
            if (!record) throw new NotFoundError(`${kind} not found`);
            next();
        } catch (error) { next(error); }
    };
}
