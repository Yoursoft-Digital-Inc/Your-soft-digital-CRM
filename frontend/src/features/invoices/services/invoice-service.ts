import api from "@/lib/axios";
import { extractApiArray, extractApiData } from "@/types/api";
import { collectApiPages } from "@/services/api/pagination";
import type { CanonicalInvoiceItemDto, CreateInvoiceDto, UpdateInvoiceDto, InvoiceQueryDto } from "@contracts/invoice";
import type { Currency, InvoiceStatus } from "@contracts/enums";

export interface InvoiceEntity {
  id: string;
  invoiceNumber: string;
  status: InvoiceStatus;
  client: {
    id: string;
    clientName: string;
    companyName?: string | null;
    primaryEmail?: string | null;
    primaryPhone?: string | null;
    streetAddress?: string | null;
    city?: string | null;
    province?: string | null;
    postalCode?: string | null;
    country?: string | null;
  } | null;
  issueDate: string;
  dueDate: string;
  paidAt: string | null;
  sentAt: string | null;
  viewedAt: string | null;
  currency: Currency;
  subtotal: number;
  taxRate: number | null;
  taxAmount: number;
  discountAmount: number;
  total: number;
  amountPaid: number;
  amountDue: number;
  notes: string | null;
  terms: string | null;
  items: Array<CanonicalInvoiceItemDto & { id?: string }>;
  payments: Array<{
    id: string;
    amount: number;
    paymentMethod: string;
    paymentDate: string;
    reference: string | null;
    notes: string | null;
    createdAt: string;
  }>;
  businessName?: string | null;
  businessEmail?: string | null;
  businessPhone?: string | null;
  businessAddress?: Record<string, string> | null;
  businessGstHstNumber?: string | null;
  clientBusinessName?: string | null;
  clientEmail?: string | null;
  clientPhone?: string | null;
  clientAddress?: Record<string, string> | null;
  clientGstHstNumber?: string | null;
  createdAt: string;
  updatedAt: string;
  [key: string]: unknown;
}

export interface RecordInvoicePaymentPayload {
  amount: number;
  paymentMethod: "CASH" | "CREDIT_CARD" | "DEBIT_CARD" | "BANK_TRANSFER" | "E_TRANSFER" | "CHECK" | "PAYPAL" | "STRIPE" | "OTHER";
  paymentDate?: string;
  reference?: string | null;
  notes?: string | null;
}

async function fetchInvoicePdfBlob(id: number | string): Promise<Blob> {
  const response = await api.get(`/invoices/${id}/pdf`, { responseType: "blob" });
  return new Blob([response.data], { type: "application/pdf" });
}

function downloadPdfBlob(blob: Blob, fileName: string) {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export async function getInvoices(params?: Partial<InvoiceQueryDto>) {
  const response = await api.get("/invoices", { params });
  return extractApiArray<InvoiceEntity>(response.data);
}

export async function getAllInvoices(params?: Omit<Partial<InvoiceQueryDto>, "page" | "limit">) {
  return collectApiPages<InvoiceEntity>(async (page) => {
    const response = await api.get("/invoices", { params: { ...params, page, limit: 100 } });
    return response.data;
  });
}

export async function getInvoiceById(id: string) {
  const response = await api.get(`/invoices/${id}`);
  return extractApiData<InvoiceEntity>(response.data);
}

export async function createInvoice(data: CreateInvoiceDto) {
  const response = await api.post("/invoices", data);
  return extractApiData<InvoiceEntity>(response.data);
}

export async function updateInvoice(id: number | string, data: UpdateInvoiceDto) {
  const response = await api.put(`/invoices/${id}`, data);
  return extractApiData<InvoiceEntity>(response.data);
}

export async function sendInvoice(id: number | string, recipientEmail?: string, payment?: { includePaymentLink: true; idempotencyKey: string }) {
  const response = await api.post(`/invoices/${id}/send`, {
    recipientEmail,
    ...(payment ? { includePaymentLink: true } : {}),
  }, payment ? { headers: { "Idempotency-Key": payment.idempotencyKey } } : undefined);
  return extractApiData<InvoiceEntity>(response.data);
}

export async function recordInvoicePayment(id: number | string, payload: RecordInvoicePaymentPayload) {
  const response = await api.post(`/invoices/${id}/payments`, payload);
  return extractApiData<InvoiceEntity>(response.data);
}

export async function deleteInvoice(id: number | string): Promise<void> {
  await api.delete(`/invoices/${id}`);
}

export async function markInvoiceAsPaid(id: number | string): Promise<InvoiceEntity> {
  const response = await api.patch(`/invoices/${id}/paid`);
  return extractApiData<InvoiceEntity>(response.data);
}

export async function downloadInvoicePdf(id: number | string, fileName?: string): Promise<void> {
  const blob = await fetchInvoicePdfBlob(id);
  downloadPdfBlob(blob, fileName || `invoice-${id}.pdf`);
}

export async function printInvoicePdf(id: number | string, fileName?: string): Promise<void> {
  const blob = await fetchInvoicePdfBlob(id);
  const url = window.URL.createObjectURL(blob);
  const printWindow = window.open(url, "_blank", "noopener,noreferrer");

  if (!printWindow) {
    downloadPdfBlob(blob, fileName || `invoice-${id}.pdf`);
    return;
  }

  window.setTimeout(() => {
    try {
      printWindow.focus();
      printWindow.print();
    } catch {
      downloadPdfBlob(blob, fileName || `invoice-${id}.pdf`);
    }
  }, 500);

  window.setTimeout(() => {
    window.URL.revokeObjectURL(url);
  }, 60_000);
}
