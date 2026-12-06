import { z } from "zod";
import {
  CreatePaymentSchema,
  PaymentIdParamsSchema,
  PaymentQuerySchema,
  UpdatePaymentSchema,
} from "@contracts/invoice";

export const paymentIdSchema = z.object({ params: PaymentIdParamsSchema });
export const paymentQuerySchema = z.object({ query: PaymentQuerySchema });
export const createPaymentSchema = z.object({ body: CreatePaymentSchema });
export const updatePaymentSchema = z.object({ body: UpdatePaymentSchema });
