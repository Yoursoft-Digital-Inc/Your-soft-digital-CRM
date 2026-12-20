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

/**
 * The server's reason an invoice action failed (e.g. "Invoice email delivery
 * failed. SMTP credentials were rejected"), or `fallback` when there is none.
 */
export function invoiceErrorMessage(error: unknown, fallback: string): string {
  const data = (error as { response?: { data?: { message?: unknown; error?: { message?: unknown } | unknown } } })?.response?.data;
  const nested = data && typeof data.error === "object" && data.error ? (data.error as { message?: unknown }).message : undefined;
  const message = typeof data?.message === "string" ? data.message : typeof nested === "string" ? nested : undefined;
  return message && message.trim() ? message.trim() : fallback;
}

/**
 * Payload for "Duplicate invoice", shared by the list menu and the detail
 * page. The copy is issued today with the same payment term counted from
 * today (copying the old due date made it overdue at once), and it has no
 * invoice number so the server assigns the next one from its generator.
 */
export function buildDuplicateInvoicePayload(source: {
  clientId: string;
  invoiceDate?: string | null;
  dueDate?: string | null;
  currency?: string | null;
  taxRate?: number | null;
  discountAmount?: number | null;
  notes?: string | null;
  items: Array<{ description: string; quantity: number; unitPrice: number; amount: number }>;
}, now: Date = new Date()): CreateInvoiceDto {
  const issued = source.invoiceDate ? new Date(source.invoiceDate).getTime() : NaN;
  const due = source.dueDate ? new Date(source.dueDate).getTime() : NaN;
  const termMs = Number.isFinite(issued) && Number.isFinite(due) && due >= issued ? due - issued : 30 * 86400000;
  return {
    clientId: source.clientId,
    invoiceDate: now.toISOString(),
    dueDate: new Date(now.getTime() + termMs).toISOString(),
    currency: (source.currency || "CAD") as CreateInvoiceDto["currency"],
    taxRate: source.taxRate ?? undefined,
    discountAmount: source.discountAmount || 0,
    notes: source.notes ?? undefined,
    items: source.items.map((item, index) => ({
      description: item.description,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      amount: item.amount,
      sortOrder: index,
    })),
  } as CreateInvoiceDto;
}
