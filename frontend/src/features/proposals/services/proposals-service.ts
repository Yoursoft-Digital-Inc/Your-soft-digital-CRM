import api from "@/lib/axios";
import { buildApiUrl } from "@/services/api";

export interface ProposalEntity {
  id: string;
  proposalNumber: string;
  status: string;
  leadId: string;
  leadName: string;
  propertyAddress: string | null;
  quoteId: string;
  quoteNumber: string;
  quoteTotal: number;
  customMessageToClient: string | null;
  scopeOfWork: string | null;
  termsAndConditions: string | null;
  signedAt: string | null;
  signedByName: string | null;
  createdAt: string;
  sentAt: string | null;
}

export type ProposalDeliveryMethod = "email" | "sms" | "email_sms";

export async function getProposals(params?: { page?: number; limit?: number; status?: string }) {
  const response = await api.get("/proposals", { params });
  const body = response.data as { data?: ProposalEntity[]; meta?: { total?: number; totalPages?: number } };
  return { data: Array.isArray(body?.data) ? body.data : [], meta: body?.meta || {} };
}

export async function getProposal(id: string): Promise<ProposalEntity> {
  const response = await api.get(`/proposals/${id}`);
  return response.data as ProposalEntity;
}

export async function sendProposal(id: string, deliveryMethod: ProposalDeliveryMethod) {
  const response = await api.post(`/proposals/${id}/send`, { deliveryMethod });
  return response.data as { success: boolean; status: string; proposalLink?: string };
}

export async function downloadProposalPdf(id: string, fileName: string): Promise<void> {
  const response = await api.get(`/proposals/${id}/pdf`, { responseType: "blob" });
  const url = window.URL.createObjectURL(new Blob([response.data], { type: "application/pdf" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

// ── Public (customer) link ────────────────────────────────────────────

export interface PublicProposal {
  proposalNumber: string;
  status: string;
  companyName: string | null;
  customerName: string | null;
  propertyAddress: string | null;
  customMessageToClient: string | null;
  scopeOfWork: string | null;
  termsAndConditions: string | null;
  signedAt: string | null;
  signedByName: string | null;
  quote: {
    quoteNumber: string;
    currency: string;
    items: Array<{ description: string; quantity: number; unitPrice: number; total: number }>;
    subtotal: number;
    discountAmount: number;
    taxAmount: number;
    total: number;
    terms: string | null;
  } | null;
  roof: { roofAreaSqft: number | null; pitch: string | null; roofType: string | null; stories: number | null } | null;
}

export class PublicProposalError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function publicRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(buildApiUrl(path), init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new PublicProposalError(String((body as { message?: string })?.message || "Request failed"), res.status);
  }
  return body as T;
}

export function getPublicProposal(token: string) {
  return publicRequest<PublicProposal>(`/public/proposals/${encodeURIComponent(token)}`);
}

export function signPublicProposal(token: string, data: { signedByName: string; initials?: string; signatureData?: string }) {
  return publicRequest<{ success: boolean; status: string }>(`/public/proposals/${encodeURIComponent(token)}/sign`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
}

export function declinePublicProposal(token: string) {
  return publicRequest<{ success: boolean; status: string }>(`/public/proposals/${encodeURIComponent(token)}/decline`, {
    method: "POST",
  });
}
