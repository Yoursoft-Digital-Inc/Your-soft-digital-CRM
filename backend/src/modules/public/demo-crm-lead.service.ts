import { DemoRequest } from '@prisma/client';
import type { CreateLeadDto, UpdateLeadDto } from '@contracts/lead';
import { config } from '../../config';
import { prisma } from '../../config/database';
import { logger } from '../../common/utils/logger';
import { leadsService } from '../leads/leads.service';

export type DemoCrmLeadSyncResult = {
  enabled: boolean;
  synced: boolean;
  leadId?: string;
  error?: string;
};

const interestLabels: Record<string, string> = {
  roofing: 'Roofing CRM',
  sales: 'Sales CRM',
  recruiter: 'Recruiter CRM',
  'not-sure': 'Help me choose',
};

const roleLabels: Record<string, string> = {
  'owner-founder': 'Owner / Founder',
  sales: 'Sales',
  operations: 'Operations',
  'office-admin': 'Office / Administration',
  other: 'Other',
};

const sourceLabels: Record<string, string> = {
  google: 'Google',
  social: 'Social media',
  referral: 'Referral',
  event: 'Industry event',
  partner: 'Partner',
  other: 'Other',
};

const markerStart = (requestId: string): string => `[ZODO_DEMO_REQUEST:${requestId}:START]`;
const markerEnd = (requestId: string): string => `[ZODO_DEMO_REQUEST:${requestId}:END]`;

const formatMeetingTime = (request: DemoRequest): string => {
  if (!request.scheduledStart) return 'Not scheduled yet';

  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: request.timezone,
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
    }).format(request.scheduledStart);
  } catch {
    return request.scheduledStart.toISOString();
  }
};

const buildDemoNotesBlock = (request: DemoRequest): string => [
  markerStart(request.id),
  'Source: ZODO website demo request',
  `CRM requested: ${interestLabels[request.crmInterest] || request.crmInterest}`,
  `Role: ${roleLabels[request.role] || request.role}`,
  `Team size: ${request.teamSize}`,
  `How they heard about ZODO: ${sourceLabels[request.source || ''] || request.source || 'Not provided'}`,
  `Meeting: ${formatMeetingTime(request)}`,
  `Meeting location: ${request.meetingLocation || config.demo.meetingLocation}`,
  `SMS updates: ${request.smsConsent ? 'Opted in' : 'Not requested'}`,
  `WhatsApp updates: ${request.whatsappConsent ? 'Opted in' : 'Not requested'}`,
  `Marketing updates: ${request.marketingConsent ? 'Opted in' : 'Not requested'}`,
  request.notes ? `Requested topics: ${request.notes}` : 'Requested topics: Not provided',
  markerEnd(request.id),
].join('\n');

const mergeDemoNotes = (existingNotes: string | null | undefined, request: DemoRequest): string => {
  const block = buildDemoNotesBlock(request);
  if (!existingNotes?.trim()) return block;

  const startMarker = markerStart(request.id);
  const endMarker = markerEnd(request.id);
  const start = existingNotes.indexOf(startMarker);
  const end = existingNotes.indexOf(endMarker, start + startMarker.length);

  if (start >= 0 && end >= start) {
    const after = end + endMarker.length;
    return `${existingNotes.slice(0, start)}${block}${existingNotes.slice(after)}`.trim();
  }

  return `${existingNotes.trim()}\n\n${block}`;
};

const buildLeadData = (
  request: DemoRequest,
  assignedToId: string,
  notes: string,
): CreateLeadDto => ({
  firstName: request.firstName,
  lastName: request.lastName,
  email: request.email,
  phone: request.phone || null,
  companyName: request.company,
  jobTitle: roleLabels[request.role] || request.role,
  status: 'NEW',
  temperature: request.scheduledStart ? 'HOT' : 'WARM',
  assignedToId,
  notes,
  serviceType: `${interestLabels[request.crmInterest] || request.crmInterest} demo`,
  preferredContactMethod: request.smsConsent ? 'Text' : request.phone ? 'Phone Call' : 'Email',
  issueDescription: request.notes || `Interested in a ${interestLabels[request.crmInterest] || 'ZODO CRM'} demo.`,
  leadSourceUTM: request.utmSource || 'zodo',
  leadMediumUTM: request.utmMedium || 'website',
  leadCampaignUTM: request.utmCampaign || 'book-demo',
  landingPageURL: request.sourcePage || `${config.demo.siteUrl}/book-demo/`,
  confirmedName: true,
  confirmedEmail: true,
  confirmedPhone: Boolean(request.phone),
  nextStep: request.scheduledStart ? 'Attend scheduled product demo' : 'Schedule product demo',
  followUpDateTime: request.scheduledStart?.toISOString() || null,
});

class DemoCrmLeadService {
  async sync(request: DemoRequest): Promise<DemoCrmLeadSyncResult> {
    if (!config.demo.crmSyncEnabled) return { enabled: false, synced: false };

    const ownerEmail = config.demo.crmLeadOwnerEmail?.trim().toLowerCase();
    if (!ownerEmail) {
      return this.recordFailure(request, 'DEMO_CRM_LEAD_OWNER_EMAIL is not configured.');
    }

    try {
      const owner = await prisma.user.findUnique({
        where: { email: ownerEmail },
        select: { id: true, tenantId: true, status: true },
      });
      if (!owner?.tenantId || owner.status !== 'ACTIVE') {
        throw new Error('The configured Sales CRM owner is missing, inactive, or has no tenant.');
      }

      const employee = await prisma.employee.findFirst({
        where: { userId: owner.id, tenantId: owner.tenantId, isActive: true },
        select: { id: true },
        orderBy: { createdAt: 'asc' },
      });
      if (!employee) throw new Error('The configured Sales CRM owner has no active employee profile.');

      const linkedLead = request.crmLeadId && request.crmLeadTenantId === owner.tenantId
        ? await prisma.lead.findFirst({
          where: { id: request.crmLeadId, tenantId: owner.tenantId },
          select: { id: true, notes: true },
        })
        : null;
      const existingLead = linkedLead || await prisma.lead.findFirst({
        where: {
          tenantId: owner.tenantId,
          notes: { contains: markerStart(request.id) },
        },
        select: { id: true, notes: true },
      });

      const notes = mergeDemoNotes(existingLead?.notes, request);
      const leadData = buildLeadData(request, employee.id, notes);
      let leadId: string;

      if (existingLead) {
        const {
          status: _status,
          temperature: _temperature,
          assignedToId: _assignedToId,
          ...updateData
        } = leadData;
        const lead = await leadsService.update(existingLead.id, owner.tenantId, updateData as UpdateLeadDto);
        leadId = lead.id;
      } else {
        const lead = await leadsService.create(
          owner.tenantId,
          leadData,
          employee.id,
          {
            utmSource: request.utmSource || 'zodo',
            utmMedium: request.utmMedium || 'website',
            utmCampaign: request.utmCampaign || 'book-demo',
            landingPageUrl: request.sourcePage,
            formOrigin: 'zodo-book-demo',
          },
          { skipDuplicateCheck: true },
        );
        leadId = lead.id;
      }

      await prisma.demoRequest.update({
        where: { id: request.id },
        data: {
          crmLeadId: leadId,
          crmLeadTenantId: owner.tenantId,
          crmSyncedAt: new Date(),
          lastCrmSyncError: null,
        },
      });

      logger.info('[DemoRequest] Synced request to Sales CRM', {
        requestId: request.id,
        leadId,
        tenantId: owner.tenantId,
      });
      return { enabled: true, synced: true, leadId };
    } catch (error) {
      return this.recordFailure(
        request,
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  private async recordFailure(request: DemoRequest, message: string): Promise<DemoCrmLeadSyncResult> {
    const error = message.slice(0, 2000);
    logger.error('[DemoRequest] Sales CRM sync failed', { requestId: request.id, error });

    try {
      await prisma.demoRequest.update({
        where: { id: request.id },
        data: { lastCrmSyncError: error },
      });
    } catch (persistError) {
      logger.error('[DemoRequest] Could not persist Sales CRM sync failure', {
        requestId: request.id,
        error: persistError instanceof Error ? persistError.message : String(persistError),
      });
    }

    return { enabled: true, synced: false, error };
  }
}

export const demoCrmLeadService = new DemoCrmLeadService();
export { DemoCrmLeadService };
