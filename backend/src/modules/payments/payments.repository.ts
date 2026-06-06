import { InvoiceStatus, Prisma } from "@prisma/client";
import type { PaymentQueryDto, UpdatePaymentDto } from "@contracts/invoice";
import { prisma } from "../../config/database";
import { BadRequestError, NotFoundError } from "../../common/errors/HttpErrors";
import { ErrorCodes } from "../../common/errors/errorCodes";

const paymentInclude = {
  invoice: {
    select: {
      id: true,
      invoiceNumber: true,
      currency: true,
      total: true,
      amountPaid: true,
      amountDue: true,
      status: true,
    },
  },
  client: {
    select: {
      id: true,
      clientName: true,
      companyName: true,
      primaryEmail: true,
      primaryPhone: true,
    },
  },
  project: {
    select: { id: true, projectNumber: true, name: true },
  },
} satisfies Prisma.InvoicePaymentInclude;

function invoiceStatusAfterPayment(
  currentStatus: InvoiceStatus,
  total: number,
  amountPaid: number,
): InvoiceStatus {
  if (amountPaid >= total && total > 0) return "PAID";
  if (amountPaid > 0) return "PARTIALLY_PAID";
  if (currentStatus === "PAID" || currentStatus === "PARTIALLY_PAID") return "SENT";
  return currentStatus;
}

async function reconcileInvoice(tx: Prisma.TransactionClient, invoiceId: string, tenantId: string) {
  const invoice = await tx.invoice.findFirst({ where: { id: invoiceId, tenantId } });
  if (!invoice) return;

  const aggregate = await tx.invoicePayment.aggregate({
    where: { invoiceId, tenantId },
    _sum: { amount: true },
  });
  const amountPaid = Number(aggregate._sum.amount || 0);
  const total = Number(invoice.total || 0);
  const amountDue = Math.max(total - amountPaid, 0);
  const status = invoiceStatusAfterPayment(invoice.status, total, amountPaid);

  await tx.invoice.update({
    where: { id_tenantId: { id: invoiceId, tenantId } },
    data: {
      amountPaid,
      amountDue,
      status,
      paidAt: status === "PAID" ? invoice.paidAt || new Date() : null,
    },
  });
}

export class PaymentsRepository {
  async findMany(tenantId: string, query: PaymentQueryDto) {
    const {
      page = 1,
      limit = 20,
      search,
      paymentMethod,
      invoiceId,
      clientId,
      startDate,
      endDate,
      sortBy = "paymentDate",
      sortOrder = "desc",
    } = query;

    const where: Prisma.InvoicePaymentWhereInput = {
      tenantId,
      ...(paymentMethod && { paymentMethod }),
      ...(invoiceId && { invoiceId }),
      ...(clientId && { clientId }),
      ...((startDate || endDate) && {
        paymentDate: {
          ...(startDate && { gte: new Date(startDate) }),
          ...(endDate && { lte: new Date(endDate) }),
        },
      }),
      ...(search && {
        OR: [
          { reference: { contains: search, mode: "insensitive" } },
          { notes: { contains: search, mode: "insensitive" } },
          { invoice: { invoiceNumber: { contains: search, mode: "insensitive" } } },
          { client: { clientName: { contains: search, mode: "insensitive" } } },
          { client: { companyName: { contains: search, mode: "insensitive" } } },
        ],
      }),
    };

    const [data, total, aggregate] = await Promise.all([
      prisma.invoicePayment.findMany({
        where,
        include: paymentInclude,
        orderBy: { [sortBy]: sortOrder },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.invoicePayment.count({ where }),
      prisma.invoicePayment.aggregate({ where, _sum: { amount: true } }),
    ]);

    return {
      data,
      total,
      totalAmount: Number(aggregate._sum.amount || 0),
      page,
      limit,
    };
  }

  findById(id: string, tenantId: string) {
    return prisma.invoicePayment.findFirst({ where: { id, tenantId }, include: paymentInclude });
  }

  async update(id: string, tenantId: string, data: UpdatePaymentDto) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.invoicePayment.findFirst({ where: { id, tenantId } });
      if (!existing) {
        throw new NotFoundError("Payment not found", ErrorCodes.RESOURCE_NOT_FOUND);
      }

      if (data.amount !== undefined && existing.invoiceId) {
        const [invoice, otherPayments] = await Promise.all([
          tx.invoice.findFirst({ where: { id: existing.invoiceId, tenantId } }),
          tx.invoicePayment.aggregate({
            where: { tenantId, invoiceId: existing.invoiceId, id: { not: id } },
            _sum: { amount: true },
          }),
        ]);
        const remaining = Number(invoice?.total || 0) - Number(otherPayments._sum.amount || 0);
        if (Number(data.amount) > remaining) {
          throw new BadRequestError(
            `Payment amount cannot exceed the remaining invoice balance of ${remaining.toFixed(2)}`,
            ErrorCodes.INVALID_INPUT,
          );
        }
      }

      const payment = await tx.invoicePayment.update({
        where: { id },
        data: {
          ...(data.amount !== undefined && { amount: data.amount }),
          ...(data.paymentMethod !== undefined && { paymentMethod: data.paymentMethod }),
          ...(data.paymentDate !== undefined && { paymentDate: new Date(data.paymentDate) }),
          ...(data.reference !== undefined && { reference: data.reference }),
          ...(data.notes !== undefined && { notes: data.notes }),
        },
        include: paymentInclude,
      });

      if (existing.invoiceId) await reconcileInvoice(tx, existing.invoiceId, tenantId);
      return payment;
    });
  }

  async delete(id: string, tenantId: string) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.invoicePayment.findFirst({ where: { id, tenantId } });
      if (!existing) {
        throw new NotFoundError("Payment not found", ErrorCodes.RESOURCE_NOT_FOUND);
      }
      await tx.invoicePayment.delete({ where: { id } });
      if (existing.invoiceId) await reconcileInvoice(tx, existing.invoiceId, tenantId);
    });
  }
}

export const paymentsRepository = new PaymentsRepository();
