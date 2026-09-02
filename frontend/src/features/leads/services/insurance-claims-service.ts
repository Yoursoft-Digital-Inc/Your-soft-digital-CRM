import api from "@/lib/axios";
import { extractApiArray } from "@/types/api";

export interface InsuranceClaimEntity {
    id: string;
    leadId: string;
    tenantId: string;
    claimNumber: string | null;
    insuranceEstimateACV: number | null;
    recoverableDepreciation: number | null;
    fullRCVAmount: number | null;
    deductibleAmount: number | null;
    supplementNeeded: boolean | null;
    supplementAmount: number | null;
    supplementStatus: string | null;
    mortgageCompanyName: string | null;
    mortgageCompanyAddress: string | null;
    mortgageLoanNumber: string | null;
    claimStatus: string | null;
    claimNotes: string | null;
    createdById: string | null;
    createdAt: string;
    updatedAt: string;
    lead?: {
        id: string;
        firstName: string | null;
        lastName: string | null;
        companyName: string | null;
        email: string | null;
        phone: string | null;
        propertyAddress: string | null;
        city: string | null;
        state: string | null;
        zipCode: string | null;
    } | null;
    [key: string]: unknown;
}

export async function getInsuranceClaims(): Promise<InsuranceClaimEntity[]> {
    const response = await api.get("/leads/insurance-claims");
    return extractApiArray<InsuranceClaimEntity>(response.data);
}

export async function getInsuranceClaimsByLeadId(leadId: string): Promise<InsuranceClaimEntity[]> {
    const response = await api.get(`/leads/${leadId}/insurance-claims`);
    return extractApiArray<InsuranceClaimEntity>(response.data);
}

export async function createInsuranceClaim(leadId: string, data: Record<string, unknown>): Promise<InsuranceClaimEntity> {
    const response = await api.post(`/leads/${leadId}/insurance-claims`, data);
    return response.data?.data || response.data;
}

export async function updateInsuranceClaim(leadId: string, claimId: string, data: Record<string, unknown>): Promise<InsuranceClaimEntity> {
    const response = await api.put(`/leads/${leadId}/insurance-claims/${claimId}`, data);
    return response.data?.data || response.data;
}

export async function deleteInsuranceClaim(leadId: string, claimId: string): Promise<void> {
    await api.delete(`/leads/${leadId}/insurance-claims/${claimId}`);
}
