import api from "@/lib/axios";
import { extractApiArray, extractApiData, type ApiResponse } from "@/types/api";
import { collectApiPages } from "@/services/api/pagination";
import { z } from "zod";
import type {
  CreateLeadDto,
  UpdateLeadDto,
  ConvertLeadDto,
  PipelineTransitionDto,
} from "@contracts/lead";
import { LeadStatusSchema, type LeadStatus, type LeadTemperature } from "@contracts/enums";

// JSON representation of the backend LeadResponseDto (dates arrive as strings).
export type LeadEntity = {
    id: string;
    leadNumber?: string;
    firstName: string;
    lastName: string;
    fullName: string;
    email?: string;
    phone?: string;
    location?: string;
    companyName?: string;
    jobTitle?: string;
    website?: string;
    status: LeadStatus;
    temperature: LeadTemperature;
    potentialValue?: number;
    notes?: string;
    leadSource?: { id: string; name: string };
    assignedTo?: {
        id: string;
        userId: string;
        user: { firstName: string; lastName: string; email: string };
    };
    tags: Array<{ id: string; name: string; color?: string }>;
    createdBy?: { id: string; user: { firstName: string; lastName: string } };
    createdAt: string;
    updatedAt: string;
    convertedAt?: string;
    propertyAddress?: string;
    city?: string;
    state?: string;
    zipCode?: string;
    propertyType?: string;
    serviceType?: string;
    isInsuranceClaim?: string;
    urgencyLevel?: string;
    preferredContactMethod?: string;
    bestTimeToContact?: string;
    issueDescription?: string;
    leadSourceUTM?: string;
    leadCampaignUTM?: string;
    leadMediumUTM?: string;
    landingPageURL?: string;
    ipAddress?: string;
    deviceType?: string;
    browserType?: string;
    confirmedName?: boolean;
    confirmedPhone?: boolean;
    confirmedEmail?: boolean;
    confirmedAddress?: boolean;
    secondaryPhone?: string;
    spouseCoOwnerName?: string;
    isHomeowner?: string;
    isDecisionMaker?: string;
    ownershipType?: string;
    roofAge?: string;
    currentRoofMaterial?: string;
    numberOfStories?: string;
    knownDamageType?: string[];
    damageOccurrenceDate?: string;
    previousRoofWork?: string;
    previousRoofWorkDetails?: string;
    insuranceCompanyName?: string;
    hasClaimBeenFiled?: string;
    claimNumber?: string;
    adjusterAssigned?: string;
    adjusterName?: string;
    adjusterPhone?: string;
    adjusterEmail?: string;
    adjusterMeetingDate?: string;
    budgetRange?: string;
    workTimeline?: string;
    financingNeeded?: string;
    gettingOtherQuotes?: string;
    numberOfOtherQuotes?: number;
    topPriority?: string;
    isHOA?: string;
    hoaRestrictions?: string;
    leadScore?: number;
    estimationMethod?: 'PHYSICAL_INSPECTION' | 'AI_ESTIMATION' | 'BOTH';
    disqualifiedReason?: string;
    nextStep?: string;
    followUpDateTime?: string;
    inspectionAppointmentDate?: string;
    qualificationCallNotes?: string;
    closureReason?: string;
    duplicateOfLeadId?: string;
    closedAt?: string;
    reactivateAt?: string;
    contactedDetails?: {
        id: string;
        propertyType: string;
        numberOfStories: string;
        approxRoofAge: string;
        currentRoofMaterial?: string;
        mainIssue: string[];
        urgencyLevel: string;
        issueStartTimeline: string;
        isInsuranceClaim: boolean;
        insuranceCompany?: string;
        claimFiled?: string;
        dateOfDamage?: string;
        claimNumber?: string;
        decisionMaker: string;
        decisionTimeline: string;
        gettingOtherQuotes?: boolean;
        contactNotes: string;
        leadTemperature: string;
        estimatedDealValue: number;
        createdAt: string;
        updatedAt: string;
    };
};

export interface LeadConversionResult {
    clientId: string;
    contactId?: string;
}

const leadConversionResultSchema = z.object({
    clientId: z.string().uuid(),
    contactId: z.string().uuid().optional(),
});

type CreateLeadRequest = Partial<CreateLeadDto> & {
    skipDuplicateCheck?: boolean;
};

export async function getLeads(params?: Record<string, unknown>): Promise<LeadEntity[]> {
    if (params?.page == null && params?.limit == null) {
        return getAllLeads(params);
    }
    const response = await api.get("/leads", { params: { limit: 100, ...params } });
    return extractApiArray<LeadEntity>(response.data);
}

export async function getAllLeads(params?: Record<string, unknown>): Promise<LeadEntity[]> {
    return collectApiPages<LeadEntity>(async (page) => {
        const response = await api.get("/leads", { params: { ...params, page, limit: 200 } });
        return response.data;
    });
}

export async function getLeadById(id: string | number): Promise<LeadEntity> {
    const response = await api.get<ApiResponse<LeadEntity> | LeadEntity>(`/leads/${id}`);
    return extractApiData(response.data);
}

export async function createLead(data: CreateLeadRequest): Promise<LeadEntity> {
    const response = await api.post<ApiResponse<LeadEntity> | LeadEntity>("/leads", data);
    return extractApiData(response.data);
}

export async function updateLead(id: string | number, data: UpdateLeadDto): Promise<LeadEntity> {
    const response = await api.put<ApiResponse<LeadEntity> | LeadEntity>(`/leads/${id}`, data);
    return extractApiData(response.data);
}

export async function deleteLead(id: string | number): Promise<void> {
    await api.delete(`/leads/${id}`);
}

/** Start the estimation workflow for a qualified lead (AI estimate, physical inspection, or both). */
export async function setLeadEstimationMethod(
    id: string | number,
    estimationMethod: 'PHYSICAL_INSPECTION' | 'AI_ESTIMATION' | 'BOTH',
): Promise<LeadEntity> {
    const response = await api.patch(`/leads/${id}/estimation-method`, { estimationMethod });
    return extractApiData<LeadEntity>(response.data);
}

export async function updateLeadStatus(
    id: string | number,
    status: LeadStatus,
    reasonPayload?: {
        closureReason?: string;
        duplicateOfLeadId?: string;
        reactivateAt?: string;
    }
): Promise<LeadEntity> {
    const response = await api.patch<ApiResponse<LeadEntity> | LeadEntity>(`/leads/${id}/status`, {
        ...reasonPayload,
        status: LeadStatusSchema.parse(status),
    });
    return extractApiData(response.data);
}

export async function convertLead(id: string | number, data: ConvertLeadDto): Promise<LeadConversionResult> {
    const response = await api.post<unknown>(`/leads/${id}/convert`, data);
    const result = leadConversionResultSchema.parse(extractApiData(response.data));
    return { clientId: result.clientId, contactId: result.contactId };
}

export async function pipelineTransition(payload: PipelineTransitionDto): Promise<LeadEntity> {
    const response = await api.post<ApiResponse<LeadEntity> | LeadEntity>("/pipeline/transition", payload);
    return extractApiData(response.data);
}

export async function checkDuplicates(
    data: { phone?: string; email?: string; propertyAddress?: string; excludeLeadId?: string }
): Promise<{ hasDuplicates: boolean; duplicates: any[] }> {
    const response = await api.post("/leads/check-duplicates", data);
    return response.data?.data || response.data;
}

export async function mergeLeads(
    targetLeadId: string,
    sourceLeadId: string
): Promise<any> {
    const response = await api.post(`/leads/${targetLeadId}/merge`, { sourceLeadId });
    return response.data?.data || response.data;
}
