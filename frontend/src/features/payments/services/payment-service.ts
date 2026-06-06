import api from "@/lib/axios";
import { extractApiData } from "@/types/api";

export type PaymentMethod =
  | "CASH"
  | "CREDIT_CARD"
  | "DEBIT_CARD"
  | "BANK_TRANSFER"
  | "E_TRANSFER"
  | "CHECK"
  | "PAYPAL"
  | "STRIPE"
  | "OTHER";

export interface PaymentRecord {
  id: string;
  amount: number;
  paymentMethod: PaymentMethod;
  paymentDate: string;
  reference?: string | null;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
  invoice?: {
    id: string;
    invoiceNumber: string;
    currency: string;
    total: number;
    amountPaid: number;
    amountDue: number;
    status: string;
  } | null;
  client: {
    id: string;
    clientName: string;
    companyName?: string | null;
    primaryEmail?: string | null;
    primaryPhone?: string | null;
  };
  project?: {
    id: string;
    projectNumber?: string | null;
    name?: string | null;
  } | null;
}

export interface PaymentPayload {
  invoiceId?: string;
  amount: number;
  paymentMethod: PaymentMethod;
  paymentDate?: string;
  reference?: string | null;
  notes?: string | null;
}

export interface PaymentListResult {
  data: PaymentRecord[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    totalAmount: number;
  };
}

export async function getPayments(params: Record<string, string | number | undefined>) {
  const response = await api.get("/payments", { params });
  const payload = response.data || {};
  return {
    data: Array.isArray(payload.data) ? payload.data as PaymentRecord[] : [],
    meta: payload.meta || { page: 1, limit: 20, total: 0, totalPages: 0, totalAmount: 0 },
  } as PaymentListResult;
}

export async function getPayment(id: string) {
  const response = await api.get(`/payments/${id}`);
  return extractApiData<PaymentRecord>(response.data);
}

export async function createPayment(payload: PaymentPayload) {
  const response = await api.post("/payments", payload);
  return extractApiData<PaymentRecord>(response.data);
}

export async function updatePayment(id: string, payload: PaymentPayload) {
  const { invoiceId: _invoiceId, ...update } = payload;
  const response = await api.put(`/payments/${id}`, update);
  return extractApiData<PaymentRecord>(response.data);
}

export async function deletePayment(id: string) {
  await api.delete(`/payments/${id}`);
}
