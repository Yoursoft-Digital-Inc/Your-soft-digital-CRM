import { Prisma } from '@prisma/client';
import type { CreateInvoiceDto, UpdateInvoiceDto, InvoiceQueryDto, RecordInvoicePaymentDto } from '@contracts/invoice';
import { prisma } from '../../config/database';
import { BadRequestError, NotFoundError } from '../../common/errors/HttpErrors';
import { ErrorCodes } from '../../common/errors/errorCodes';
import { lockInvoice } from './invoice-lock';
import { assertInvoiceCheckoutResolved } from '../stripe/stripe.invoice-guard';
import { DataAccessContext, mergeWhereWithAccess } from '../../common/access/data-access';
import { invoiceAccessWhere } from './finance-access';
const invoiceInclude = {
    client: {
        select: {
            id: true,
            clientName: true,
            companyName: true,
            primaryEmail: true,
            primaryPhone: true,
            streetAddress: true,
            city: true,
            province: true,
            postalCode: true,
            country: true,
        },
    },
    items: true,
    payments: {
        orderBy: { paymentDate: 'desc' as const },
    },
};

type InvoiceLineAmount = { quantity?: number; unitPrice?: number; rate?: number; amount?: number; lineTotal?: number };

function calculateItemAmount(item: InvoiceLineAmount): Prisma.Decimal {
    return new Prisma.Decimal(
        item.amount ?? item.lineTotal ?? new Prisma.Decimal(item.quantity ?? 0).times(item.unitPrice ?? item.rate ?? 0),
    ).toDecimalPlaces(2);
}

function calculateTotals(
    items: InvoiceLineAmount[],
    taxRate?: number | null,
    discountAmount?: number | null,
) {
    const subtotal = items.reduce((sum, item) => sum.plus(calculateItemAmount(item)), new Prisma.Decimal(0));
    const discount = new Prisma.Decimal(discountAmount ?? 0).toDecimalPlaces(2);
    if (!discount.isFinite() || discount.lt(0) || discount.gt(subtotal)) {
        throw new BadRequestError('Discount amount must be non-negative and cannot exceed the invoice subtotal', ErrorCodes.INVALID_INPUT);
    }

    // Line amounts are pre-tax; the document discount reduces that tax base once.
    const taxableSubtotal = subtotal.minus(discount);
    const taxAmount = taxableSubtotal.times(taxRate ?? 0).dividedBy(100).toDecimalPlaces(2);
    const total = taxableSubtotal.plus(taxAmount).toNumber();
    return { subtotal: subtotal.toNumber(), taxAmount: taxAmount.toNumber(), total, amountDue: total };
}

export class InvoicesRepository {
    private async validateClient(tenantId: string, clientId: string | null | undefined) {
        if (!clientId || !(await prisma.client.findFirst({ where: { id: clientId, tenantId }, select: { id: true } }))) {
            throw new BadRequestError('Client not found', ErrorCodes.RESOURCE_NOT_FOUND);
        }
    }

    async create(tenantId: string, data: CreateInvoiceDto) {
        await this.validateClient(tenantId, data.clientId);
        const { subtotal, taxAmount, total, amountDue } = calculateTotals(
            data.items as any,
            data.taxRate as any,
            data.discountAmount as any,
        );

        return prisma.invoice.create({
            data: {
                tenantId,
                invoiceNumber: data.invoiceNumber,
                clientId: data.clientId || undefined,
                issueDate: data.issueDate ? new Date(data.issueDate) : data.invoiceDate ? new Date(data.invoiceDate as any) : new Date(),
                dueDate: new Date(data.dueDate),
                currency: data.currency || 'USD',
                status: 'DRAFT',
                taxRate: data.taxRate,
                notes: data.notes,
                terms: data.terms,
                subtotal,
                taxAmount,
                discountAmount: data.discountAmount ?? 0,
                total,
                amountPaid: 0,
                amountDue,
                items: {
                    create: data.items.map((item: any, index: number) => ({
                        tenantId,
                        description: item.description || item.itemName || '',
                        quantity: item.quantity || 0,
                        unitPrice: item.unitPrice ?? item.rate ?? 0,
                        amount: calculateItemAmount(item).toNumber(),
                        taxRate: item.taxRate,
                        sortOrder: item.sortOrder || index,
                    })),
                },
            } as any,
            include: invoiceInclude,
        });
    }

    async findById(id: string, tenantId: string) {
        return prisma.invoice.findFirst({ where: { id, tenantId }, include: invoiceInclude });
    }

    async markSentAfterDelivery(id: string, tenantId: string, sentAt: Date) {
        return prisma.$transaction(async tx => {
            await lockInvoice(tx, id, tenantId);
            const existing = await tx.invoice.findFirst({ where: { id, tenantId }, select: { status: true } });
            if (!existing) throw new NotFoundError('Invoice not found', ErrorCodes.RESOURCE_NOT_FOUND);

            // SMTP acceptance may race with settlement. Only the delivery marker
            // and an untouched draft status may change; never rewrite money state.
            return tx.invoice.update({
                where: { id_tenantId: { id, tenantId } },
                data: { sentAt, ...(existing.status === 'DRAFT' ? { status: 'SENT' as const } : {}) },
                include: invoiceInclude,
            });
        });
    }

    async findMany(tenantId: string, query: InvoiceQueryDto, dataAccess?: DataAccessContext) {
        const { page = 1, limit = 20, search, status, clientId, startDate, endDate, sortBy = 'issueDate', sortOrder = 'desc' } = query;
        const baseWhere: Prisma.InvoiceWhereInput = {
            tenantId,
            ...(status && { status }),
            ...(clientId && { clientId }),
            ...((startDate || endDate) && {
                issueDate: {
                    ...(startDate && { gte: new Date(startDate) }),
                    ...(endDate && { lte: new Date(endDate) }),
                },
            }),
            ...(search && {
                OR: [
                    { invoiceNumber: { contains: search, mode: 'insensitive' as const } },
                ],
            }),
        };
        const where = mergeWhereWithAccess(baseWhere, invoiceAccessWhere(dataAccess));
        const [data, total] = await Promise.all([
            prisma.invoice.findMany({ where, include: invoiceInclude, orderBy: { [sortBy]: sortOrder }, skip: (page - 1) * limit, take: limit }),
            prisma.invoice.count({ where }),
        ]);
        return { data, total };
    }

    async update(id: string, tenantId: string, data: UpdateInvoiceDto) {
        if (data.clientId !== undefined) await this.validateClient(tenantId, data.clientId);
        return prisma.$transaction(async (tx) => {
            await lockInvoice(tx, id, tenantId);
            if (data.items || data.currency !== undefined || data.taxRate !== undefined || data.discountAmount !== undefined || data.status !== undefined || data.clientId !== undefined) {
                await assertInvoiceCheckoutResolved(tx, id, tenantId);
            }
            // Verify tenant ownership
            const existing = await tx.invoice.findFirst({ where: { id, tenantId } });
            if (!existing) throw new Error('Invoice not found or access denied');
            if (data.currency !== undefined && data.currency !== existing.currency && new Prisma.Decimal(existing.amountPaid).gt(0)) {
                throw new BadRequestError('Invoice currency cannot change after a payment has been recorded');
            }

            let totals = {};
            if (data.items || data.taxRate !== undefined || data.discountAmount !== undefined) {
                const itemsForTotals = data.items
                    ? (data.items as any)
                    : await tx.invoiceItem.findMany({
                        where: { invoiceId: id, tenantId },
                        select: { quantity: true, unitPrice: true, amount: true },
                    });

                const calculated = calculateTotals(
                    itemsForTotals as any,
                    data.taxRate !== undefined ? (data.taxRate as any) : (existing as any).taxRate,
                    data.discountAmount !== undefined ? (data.discountAmount as any) : (existing as any).discountAmount,
                );
                totals = {
                    ...calculated,
                    amountDue: Math.max(new Prisma.Decimal(calculated.total).minus(existing.amountPaid).toNumber(), 0),
                };
            }

            return tx.invoice.update({
                where: { id_tenantId: { id, tenantId } },
                data: {
                    ...(data.invoiceNumber !== undefined && { invoiceNumber: data.invoiceNumber }),
                    ...((data.issueDate !== undefined || (data as any).invoiceDate !== undefined) && {
                        issueDate: new Date((data.issueDate ?? (data as any).invoiceDate) as any),
                    }),
                    ...(data.dueDate !== undefined && { dueDate: new Date(data.dueDate) }),
                    ...((data as any).sentAt !== undefined && { sentAt: new Date((data as any).sentAt) }),
                    ...((data as any).viewedAt !== undefined && { viewedAt: new Date((data as any).viewedAt) }),
                    ...(data.currency !== undefined && { currency: data.currency }),
                    ...(data.status !== undefined && { status: data.status }),
                    ...(data.taxRate !== undefined && { taxRate: data.taxRate }),
                    ...(data.clientId !== undefined && { clientId: data.clientId }),
                    ...(data.notes !== undefined && { notes: data.notes }),
                    ...(data.terms !== undefined && { terms: data.terms }),
                    ...(data.discountAmount !== undefined && { discountAmount: data.discountAmount }),
                    ...totals,
                    ...(data.items && {
                        items: {
                            deleteMany: { tenantId },
                            create: data.items.map((item: any, index: number) => ({
                                tenantId,
                                description: item.description || item.itemName || 'Item',
                                quantity: item.quantity || 0,
                                unitPrice: item.unitPrice ?? item.rate ?? 0,
                                amount: calculateItemAmount(item).toNumber(),
                                taxRate: item.taxRate,
                                sortOrder: item.sortOrder || index,
                            })),
                        },
                    }),
                } as any,
                include: invoiceInclude,
            });
        });
    }

    async markAsPaid(id: string, tenantId: string) {
        return prisma.$transaction(async tx => {
          await lockInvoice(tx, id, tenantId);
          await assertInvoiceCheckoutResolved(tx, id, tenantId);
          const invoice = await tx.invoice.findFirst({ where: { id, tenantId } });
          if (!invoice) throw new NotFoundError('Invoice not found');
          return tx.invoice.update({
            where: { id_tenantId: { id, tenantId } },
            data: { status: 'PAID', paidAt: new Date(), amountPaid: invoice.total || 0, amountDue: 0 },
            include: invoiceInclude,
          });
        });
    }

    async recordPayment(id: string, tenantId: string, data: RecordInvoicePaymentDto, paymentId?: string) {
        return prisma.$transaction(async (tx) => {
            await lockInvoice(tx, id, tenantId);
            await assertInvoiceCheckoutResolved(tx, id, tenantId);
            const invoice = await tx.invoice.findFirst({ where: { id, tenantId } });
            if (!invoice) throw new NotFoundError('Invoice not found', ErrorCodes.RESOURCE_NOT_FOUND);
            if (invoice.status === 'CANCELLED') {
                throw new BadRequestError('Cannot record payment for a cancelled invoice', ErrorCodes.INVALID_INPUT);
            }

            const amount = new Prisma.Decimal(data.amount);
            if (!amount.isFinite() || amount.lte(0) || amount.decimalPlaces() > 2) {
                throw new BadRequestError('Payment amount must be positive with at most two decimal places', ErrorCodes.INVALID_INPUT);
            }
            const balance = new Prisma.Decimal(invoice.total).minus(invoice.amountPaid);
            if (amount.gt(balance)) {
                throw new BadRequestError('Payment amount cannot exceed the invoice balance due', ErrorCodes.INVALID_INPUT);
            }
            const nextAmountPaid = new Prisma.Decimal(invoice.amountPaid).plus(amount).toNumber();
            const nextAmountDue = balance.minus(amount).toNumber();

            await tx.invoicePayment.create({
                data: {
                    id: paymentId,
                    invoiceId: id,
                    clientId: invoice.clientId,
                    projectId: invoice.projectId,
                    tenantId,
                    amount: Number(data.amount),
                    paymentMethod: data.paymentMethod,
                    paymentDate: data.paymentDate ? new Date(data.paymentDate) : new Date(),
                    reference: data.reference ?? null,
                    notes: data.notes ?? null,
                },
            });

            return tx.invoice.update({
                where: { id_tenantId: { id, tenantId } },
                data: {
                    amountPaid: nextAmountPaid,
                    amountDue: nextAmountDue,
                    paidAt: nextAmountDue === 0 ? new Date() : null,
                    status: nextAmountDue === 0 ? 'PAID' : 'PARTIALLY_PAID',
                },
                include: invoiceInclude,
            });
        });
    }

    async delete(id: string, tenantId: string) {
        return prisma.$transaction(async tx => {
            await lockInvoice(tx, id, tenantId);
            await assertInvoiceCheckoutResolved(tx, id, tenantId);
            if (await tx.stripeCheckout.findFirst({ where: { invoiceId: id, tenantId }, select: { id: true } })) {
                throw new BadRequestError('Invoices with Stripe payment history must be retained for reconciliation');
            }
            return tx.invoice.delete({ where: { id_tenantId: { id, tenantId } } });
        });
    }
}

export const invoicesRepository = new InvoicesRepository();
