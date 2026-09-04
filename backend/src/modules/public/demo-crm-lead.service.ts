import crypto from 'crypto';
import axios from 'axios';
import { DemoRequest } from '@prisma/client';
import { config } from '../../config';
import { prisma } from '../../config/database';
import { logger } from '../../common/utils/logger';

export type DemoCrmLeadSyncResult = {
  enabled: boolean;
  synced: boolean;
  leadId?: string;
  error?: string;
};

type DemoLeadSyncPayload = {
  requestId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  companyName: string;
  role: string;
  teamSize: string;
  crmInterest: string;
  source: string | null;
  notes: string | null;
  timezone: string;
  requestStatus: 'NEW' | 'SCHEDULED';
  scheduledStart: string | null;
  scheduledEnd: string | null;
  meetingLocation: string | null;
  marketingConsent: boolean;
  smsConsent: boolean;
  whatsappConsent: boolean;
  sourcePage: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
};

type SalesApiResponse = {
  success: boolean;
  data?: {
    leadId?: string;
    tenantId?: string;
    created?: boolean;
  };
  message?: string;
};

function buildPayload(request: DemoRequest): DemoLeadSyncPayload {
  return {
    requestId: request.id,
    firstName: request.firstName,
    lastName: request.lastName,
    email: request.email,
    phone: request.phone || null,
    companyName: request.company,
    role: request.role,
    teamSize: request.teamSize,
    crmInterest: request.crmInterest,
    source: request.source || null,
    notes: request.notes || null,
    timezone: request.timezone,
    requestStatus: request.scheduledStart ? 'SCHEDULED' : 'NEW',
    scheduledStart: request.scheduledStart?.toISOString() || null,
    scheduledEnd: request.scheduledEnd?.toISOString() || null,
    meetingLocation: request.meetingLocation || null,
    marketingConsent: request.marketingConsent,
    smsConsent: request.smsConsent,
    whatsappConsent: request.whatsappConsent,
    sourcePage: request.sourcePage || null,
    utmSource: request.utmSource || null,
    utmMedium: request.utmMedium || null,
    utmCampaign: request.utmCampaign || null,
  };
}

function signPayload(payload: DemoLeadSyncPayload, privateKeyBase64: string, timestamp: string): string {
  const privateKeyPem = Buffer.from(privateKeyBase64, 'base64').toString('utf8');
  return crypto.sign(
    null,
    Buffer.from(`${timestamp}.${JSON.stringify(payload)}`),
    crypto.createPrivateKey(privateKeyPem),
  ).toString('base64');
}

export class DemoCrmLeadService {
  async sync(request: DemoRequest): Promise<DemoCrmLeadSyncResult> {
    if (!config.demo.crmSyncEnabled) return { enabled: false, synced: false };

    const apiUrl = config.demo.crmApiUrl?.trim();
    const privateKey = config.demo.crmSigningPrivateKeyBase64?.trim();
    if (!apiUrl || !privateKey) {
      return this.recordFailure(request, 'The Sales CRM integration is not fully configured.');
    }

    try {
      const payload = buildPayload(request);
      const timestamp = String(Math.floor(Date.now() / 1000));
      const signature = signPayload(payload, privateKey, timestamp);
      const response = await axios.post<SalesApiResponse>(apiUrl, JSON.stringify(payload), {
        timeout: 8000,
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'X-Zodo-Timestamp': timestamp,
          'X-Zodo-Signature': signature,
        },
      });
      const leadId = response.data.data?.leadId;
      const tenantId = response.data.data?.tenantId;
      if (!response.data.success || !leadId || !tenantId) {
        throw new Error('The Sales CRM did not confirm the lead sync.');
      }

      await prisma.demoRequest.update({
        where: { id: request.id },
        data: {
          crmLeadId: leadId,
          crmLeadTenantId: tenantId,
          crmSyncedAt: new Date(),
          lastCrmSyncError: null,
        },
      });

      logger.info('[DemoRequest] Synced request to Sales CRM', {
        requestId: request.id,
        leadId,
        tenantId,
        created: Boolean(response.data.data?.created),
      });
      return { enabled: true, synced: true, leadId };
    } catch (error) {
      let message = error instanceof Error ? error.message : String(error);
      if (axios.isAxiosError(error)) {
        const remoteMessage = (error.response?.data as SalesApiResponse | undefined)?.message;
        message = remoteMessage || (error.response?.status
          ? `Sales CRM request failed with HTTP ${error.response.status}.`
          : 'Sales CRM could not be reached.');
      }
      return this.recordFailure(request, message);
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
