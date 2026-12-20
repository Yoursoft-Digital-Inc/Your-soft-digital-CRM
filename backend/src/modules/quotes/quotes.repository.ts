import { Prisma, QuoteStatus } from '@prisma/client';
import { CreateQuoteDto, UpdateQuoteDto, QuoteQueryDto } from './quotes.dto';
import { buildQuoteSelect, stripUnsupportedQuoteSignatureFields } from './quote-schema-compat';
import { prisma } from '../../config/database';
import { BadRequestError } from '../../common/errors/HttpErrors';
import { DataAccessContext, mergeWhereWithAccess } from '../../common/access/data-access';
import { quoteAccessWhere } from '../invoices/finance-access';
import { nextDocumentNumber } from '../../common/utils/document-number';
const quoteRelations = {
    client: { select: { id: true, clientName: true, primaryEmail: true, contacts: {
        where: { isPrimaryContact: true }, take: 1, orderBy: { createdAt: 'asc' as const },
        select: { contactName: true, email: true, mobilePhone: true },
    } } },
    lead: { select: { id: true, firstName: true, lastName: true, companyName: true, email: true } },
    items: true,
    projects: {
        select: { id: true },
        orderBy: { createdAt: 'desc' as const },
        take: 1,
    },
};

function roundMoney(value: number): number {
    return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}

// Line totals are always quantity x unit price, computed on the server; a
// total sent by the browser is ignored.
export function calculateLineTotal(item: { quantity: number | string; unitPrice: number | string }): number {
    return roundMoney(Number(item.quantity) * Number(item.unitPrice));
}

// Same order as invoices: the document discount reduces the subtotal, then
// tax is charged on what is left.
export function calculateQuoteTotals(
    items: { quantity: number | string; unitPrice: number | string }[],
    taxRate?: number | string | null,
    discountAmount: number | string | null = 0,
) {
    const subtotal = roundMoney(items.reduce((sum, item) => sum + calculateLineTotal(item), 0));
    const discount = roundMoney(Number(discountAmount || 0));
    if (discount < 0 || discount > subtotal) {
        throw new BadRequestError('Discount amount must be non-negative and cannot exceed the quote subtotal');
    }
    const taxable = roundMoney(subtotal - discount);
    const taxAmount = taxRate ? roundMoney((taxable * Number(taxRate)) / 100) : 0;
    const total = roundMoney(taxable + taxAmount);
    return { subtotal, taxAmount, total };
}

const calculateTotals = calculateQuoteTotals;

export async function generateQuoteNumber(tenantId: string): Promise<string> {
    const existing = await prisma.quote.findMany({
        where: { tenantId, quoteNumber: { startsWith: 'QT-' } },
        select: { quoteNumber: true },
    });
    return nextDocumentNumber('QT-', existing.map((row) => row.quoteNumber), 5);
}

export class QuotesRepository {
    private async validateReferences(tenantId: string, data: CreateQuoteDto | UpdateQuoteDto) {
        if (data.clientId && !(await prisma.client.findFirst({ where: { id: data.clientId, tenantId }, select: { id: true } }))) {
            throw new BadRequestError('Client not found');
        }
        if (data.leadId && !(await prisma.lead.findFirst({ where: { id: data.leadId, tenantId }, select: { id: true } }))) {
            throw new BadRequestError('Lead not found');
        }
        if (data.roofEstimateId && !(await prisma.roofEstimate.findFirst({ where: { id: data.roofEstimateId, tenantId }, select: { id: true } }))) {
            throw new BadRequestError('Roof estimate not found');
        }
    }

    async create(tenantId: string, data: CreateQuoteDto, createdById?: string): Promise<any> {
        await this.validateReferences(tenantId, data);
        const quoteNumber = data.quoteNumber || await generateQuoteNumber(tenantId);
        const { subtotal, taxAmount, total } = calculateTotals(data.items, data.taxRate, data.discountAmount);
        const select = await buildQuoteSelect(quoteRelations);

        return prisma.quote.create({
            data: {
                tenantId,
                quoteNumber,
                title: data.title ?? null,
                projectName: data.projectName ?? null,
                clientId: data.clientId || null,
                leadId: data.leadId || null,
                issueDate: data.issueDate ? new Date(data.issueDate) : new Date(),
                validUntil: new Date(data.validUntil),
                currency: data.currency || 'CAD',
                status: 'DRAFT',
                taxRate: data.taxRate,
                discountAmount: data.discountAmount || 0,
                notes: data.notes,
                terms: data.terms,
                sourceEventId: data.sourceEventId || null,
                roofEstimateId: data.roofEstimateId || null,
                paymentScheduleType: data.paymentScheduleType || null,
                warrantySelected: data.warrantySelected || null,
                validDays: data.validDays ?? 30,
                subtotal,
                taxAmount,
                total,
                createdById: createdById || null,
                items: {
                    create: data.items.map((item, index) => ({
                        tenantId,
                        description: item.description,
                        quantity: item.quantity,
                        unitPrice: item.unitPrice,
                        total: calculateLineTotal(item),
                        sortOrder: item.sortOrder ?? index,
                    })),
                },
            },
            select: select as any,
        });
    }

    async findById(id: string, tenantId: string): Promise<any> {
        const select = await buildQuoteSelect(quoteRelations);
        return prisma.quote.findFirst({ where: { id, tenantId }, select: select as any });
    }

    async findMany(tenantId: string, query: QuoteQueryDto, dataAccess?: DataAccessContext): Promise<{ data: any[]; total: number }> {
        const { page = 1, limit = 20, search, status, clientId, leadId, sortBy = 'issueDate', sortOrder = 'desc' } = query;
        const select = await buildQuoteSelect(quoteRelations);
        const baseWhere: Prisma.QuoteWhereInput = {
            tenantId,
            ...(status && { status }),
            ...(clientId && { clientId }),
            ...(leadId && { leadId }),
            ...(search && {
                OR: [
                    { quoteNumber: { contains: search, mode: 'insensitive' as const } },
                    { notes: { contains: search, mode: 'insensitive' as const } },
                ],
            }),
        };
        const where = mergeWhereWithAccess(baseWhere, quoteAccessWhere(dataAccess));
        const [data, total] = await Promise.all([
            prisma.quote.findMany({ where, select: select as any, orderBy: { [sortBy]: sortOrder }, skip: (page - 1) * limit, take: limit }),
            prisma.quote.count({ where }),
        ]);
        return { data, total };
    }

    async update(id: string, tenantId: string, data: UpdateQuoteDto): Promise<any> {
        const existing = await prisma.quote.findFirst({
            where: { id, tenantId },
            select: { id: true, taxRate: true, discountAmount: true, items: true },
        });
        if (!existing) throw new Error('Quote not found or access denied');
        await this.validateReferences(tenantId, data);

        let totals = {};
        if (data.items || data.taxRate !== undefined || data.discountAmount !== undefined) {
            totals = calculateTotals(
                data.items ?? existing.items.map((item) => ({
                    quantity: Number(item.quantity),
                    unitPrice: Number(item.unitPrice),
                    total: Number(item.total),
                })),
                data.taxRate !== undefined ? data.taxRate : Number(existing.taxRate || 0),
                data.discountAmount !== undefined ? data.discountAmount : Number(existing.discountAmount),
            );
        }

        const updatePayload: any = {
                ...(data.quoteNumber !== undefined && { quoteNumber: data.quoteNumber }),
                ...(data.title !== undefined && { title: data.title }),
                ...(data.projectName !== undefined && { projectName: data.projectName }),
                ...(data.clientId !== undefined && { clientId: data.clientId }),
                ...(data.leadId !== undefined && { leadId: data.leadId }),
                ...(data.issueDate !== undefined && { issueDate: new Date(data.issueDate) }),
                ...(data.validUntil !== undefined && { validUntil: new Date(data.validUntil) }),
                ...(data.currency !== undefined && { currency: data.currency }),
                ...(data.status !== undefined && { status: data.status }),
                ...(data.taxRate !== undefined && { taxRate: data.taxRate }),
                ...(data.discountAmount !== undefined && { discountAmount: data.discountAmount }),
                ...(data.notes !== undefined && { notes: data.notes }),
                ...(data.terms !== undefined && { terms: data.terms }),
                ...(data.sourceEventId !== undefined && { sourceEventId: data.sourceEventId || null }),
                ...(data.roofEstimateId !== undefined && { roofEstimateId: data.roofEstimateId || null }),
                ...(data.paymentScheduleType !== undefined && { paymentScheduleType: data.paymentScheduleType || null }),
                ...(data.warrantySelected !== undefined && { warrantySelected: data.warrantySelected || null }),
                ...(data.validDays !== undefined && { validDays: data.validDays }),
                ...(data.publicToken !== undefined && { publicToken: data.publicToken || null }),
                ...(data.isContract !== undefined && { isContract: data.isContract }),
                ...(data.contractVersion !== undefined && { contractVersion: data.contractVersion }),
                ...(data.viewCount !== undefined && { viewCount: data.viewCount }),
                ...(data.firstViewedAt !== undefined && { firstViewedAt: data.firstViewedAt ? new Date(data.firstViewedAt) : null }),
                ...(data.lastViewedAt !== undefined && { lastViewedAt: data.lastViewedAt ? new Date(data.lastViewedAt) : null }),
                ...(data.sentAt !== undefined && { sentAt: data.sentAt ? new Date(data.sentAt) : null }),
                ...(data.acceptedAt !== undefined && { acceptedAt: data.acceptedAt ? new Date(data.acceptedAt) : null }),
                ...(data.signedAt !== undefined && { signedAt: data.signedAt ? new Date(data.signedAt) : null }),
                ...(data.signedBy !== undefined && { signedBy: data.signedBy || null }),
                ...(data.signatureType !== undefined && { signatureType: data.signatureType || null }),
                ...(data.signatureData !== undefined && { signatureData: data.signatureData || null }),
                ...(data.signerIpAddress !== undefined && { signerIpAddress: data.signerIpAddress || null }),
                ...(data.signerUserAgent !== undefined && { signerUserAgent: data.signerUserAgent || null }),
                ...(data.contractSnapshot !== undefined && { contractSnapshot: data.contractSnapshot as Prisma.InputJsonValue | null }),
                ...(data.auditTrail !== undefined && { auditTrail: data.auditTrail as Prisma.InputJsonValue | null }),
                ...(data.signedPdfFileId !== undefined && { signedPdfFileId: data.signedPdfFileId || null }),
                ...(data.rejectedAt !== undefined && { rejectedAt: data.rejectedAt ? new Date(data.rejectedAt) : null }),
                ...totals,
                ...(data.items && {
                    items: {
                        deleteMany: { tenantId },
                        create: data.items.map((item, index) => ({
                            tenantId,
                            description: item.description,
                            quantity: item.quantity,
                            unitPrice: item.unitPrice,
                            total: calculateLineTotal(item),
                            sortOrder: item.sortOrder ?? index,
                        })),
                    },
                }),
        };
        const select = await buildQuoteSelect(quoteRelations);
        const safeUpdatePayload = await stripUnsupportedQuoteSignatureFields(updatePayload);

        return prisma.quote.update({
            where: { id_tenantId: { id, tenantId } },
            data: safeUpdatePayload as any,
            select: select as any,
        });
    }

    async delete(id: string, tenantId: string): Promise<{ id: string }> {
        const existing = await prisma.quote.findFirst({
            where: { id, tenantId },
            select: { id: true },
        });
        if (!existing) throw new Error('Quote not found or access denied');

        return prisma.quote.delete({
            where: { id_tenantId: { id, tenantId } },
            select: { id: true },
        });
    }
}

export const quotesRepository = new QuotesRepository();
