import type { CreatePaymentDto, PaymentQueryDto, UpdatePaymentDto } from "@contracts/invoice";
import { randomUUID } from "crypto";
import { DataAccessContext } from '../../common/access/data-access';
import { NotFoundError } from "../../common/errors/HttpErrors";
import { ErrorCodes } from "../../common/errors/errorCodes";
import { invoicesService } from "../invoices/invoices.service";
import { paymentsRepository } from "./payments.repository";

function serializePayment(payment: any) {
  return {
    ...payment,
    amount: Number(payment.amount || 0),
    invoice: payment.invoice
      ? {
          ...payment.invoice,
          total: Number(payment.invoice.total || 0),
          amountPaid: Number(payment.invoice.amountPaid || 0),
          amountDue: Number(payment.invoice.amountDue || 0),
        }
      : null,
  };
}

export class PaymentsService {
  async getMany(tenantId: string, query: PaymentQueryDto, dataAccess?: DataAccessContext) {
    const result = await paymentsRepository.findMany(tenantId, query, dataAccess);
    return {
      data: result.data.map(serializePayment),
      meta: {
        page: result.page,
        limit: result.limit,
        total: result.total,
        totalPages: Math.ceil(result.total / result.limit),
        hasNextPage: result.page < Math.ceil(result.total / result.limit),
        hasPrevPage: result.page > 1,
        totalAmount: result.totalAmount,
      },
    };
  }

  async getById(id: string, tenantId: string) {
    const payment = await paymentsRepository.findById(id, tenantId);
    if (!payment) throw new NotFoundError("Payment not found", ErrorCodes.RESOURCE_NOT_FOUND);
    return serializePayment(payment);
  }

  async create(tenantId: string, data: CreatePaymentDto, actorUserId?: string) {
    const paymentId = randomUUID();
    await invoicesService.recordPayment(data.invoiceId, tenantId, data, actorUserId, paymentId);
    return this.getById(paymentId, tenantId);
  }

  async update(id: string, tenantId: string, data: UpdatePaymentDto) {
    return serializePayment(await paymentsRepository.update(id, tenantId, data));
  }

  delete(id: string, tenantId: string) {
    return paymentsRepository.delete(id, tenantId);
  }
}

export const paymentsService = new PaymentsService();
