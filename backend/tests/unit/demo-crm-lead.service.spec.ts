jest.mock('../../src/config', () => ({
  config: {
    demo: {
      crmSyncEnabled: true,
      crmApiUrl: 'https://salesapi.zodo.ca/api/v1/integrations/demo-leads',
      crmSigningPrivateKeyBase64: 'test-private-key',
    },
  },
}));

jest.mock('../../src/config/database', () => ({
  prisma: {
    demoRequest: { update: jest.fn() },
  },
}));

jest.mock('axios', () => ({
  __esModule: true,
  default: {
    post: jest.fn(),
    isAxiosError: jest.fn(),
  },
}));

jest.mock('../../src/common/utils/logger', () => ({
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

import crypto from 'crypto';
import axios from 'axios';
import { DemoRequest } from '@prisma/client';
import { config } from '../../src/config';
import { prisma } from '../../src/config/database';
import { DemoCrmLeadService } from '../../src/modules/public/demo-crm-lead.service';

const database = prisma as jest.Mocked<typeof prisma>;
const httpPost = axios.post as jest.Mock;
const isAxiosError = axios.isAxiosError as unknown as jest.Mock;
const demoConfig = config.demo as {
  crmSyncEnabled: boolean;
  crmApiUrl?: string;
  crmSigningPrivateKeyBase64?: string;
};

const baseRequest = (overrides: Partial<DemoRequest> = {}): DemoRequest => ({
  meetingCalendarUid: null,
  meetingOrganizerEmail: null,
  salesConfirmationSentAt: null,
  id: '11111111-1111-4111-8111-111111111111',
  meetingUrl: null,
  publicToken: '22222222-2222-4222-8222-222222222222',
  firstName: 'Avery',
  lastName: 'Contractor',
  email: 'avery@example.com',
  phone: '+14165550100',
  company: 'Avery Roofing',
  role: 'owner-founder',
  teamSize: '6-15',
  crmInterest: 'roofing',
  source: 'google',
  notes: 'Show estimating and job workflows.',
  timezone: 'America/Toronto',
  status: 'NEW',
  marketingConsent: false,
  smsConsent: true,
  smsConsentAt: new Date('2026-09-03T12:00:00.000Z'),
  smsOptedOutAt: null,
  whatsappConsent: false,
  whatsappConsentAt: null,
  whatsappOptedOutAt: null,
  contactConsentAt: new Date('2026-09-03T12:00:00.000Z'),
  consentVersion: '2026-09-04',
  sourcePage: 'https://www.zodo.ca/book-demo/',
  utmSource: 'google',
  utmMedium: 'paid-search',
  utmCampaign: 'roofing-launch',
  scheduledStart: null,
  scheduledEnd: null,
  meetingLocation: null,
  leadNotificationSentAt: null,
  acknowledgementSentAt: null,
  confirmationSentAt: null,
  lastEmailError: null,
  crmLeadId: null,
  crmLeadTenantId: null,
  crmSyncedAt: null,
  lastCrmSyncError: null,
  smsConfirmationAttemptedAt: null,
  smsConfirmationSentAt: null,
  smsReminder24hAttemptedAt: null,
  smsReminder24hSentAt: null,
  smsReminder1hAttemptedAt: null,
  smsReminder1hSentAt: null,
  lastSmsMessageSid: null,
  lastSmsStatus: null,
  lastSmsStatusAt: null,
  lastSmsError: null,
  lastSmsInboundAt: null,
  lastSmsInboundBody: null,
  whatsappConfirmationAttemptedAt: null,
  whatsappConfirmationSentAt: null,
  whatsappReminder24hAttemptedAt: null,
  whatsappReminder24hSentAt: null,
  whatsappReminder1hAttemptedAt: null,
  whatsappReminder1hSentAt: null,
  lastWhatsappMessageSid: null,
  lastWhatsappStatus: null,
  lastWhatsappStatusAt: null,
  lastWhatsappError: null,
  lastWhatsappInboundAt: null,
  lastWhatsappInboundBody: null,
  createdAt: new Date('2026-09-03T12:00:00.000Z'),
  updatedAt: new Date('2026-09-03T12:00:00.000Z'),
  ...overrides,
});

describe('DemoCrmLeadService', () => {
  const service = new DemoCrmLeadService();
  let publicKey: crypto.KeyObject;

  beforeEach(() => {
    jest.clearAllMocks();
    const pair = crypto.generateKeyPairSync('ed25519');
    publicKey = pair.publicKey;
    demoConfig.crmSyncEnabled = true;
    demoConfig.crmApiUrl = 'https://salesapi.zodo.ca/api/v1/integrations/demo-leads';
    demoConfig.crmSigningPrivateKeyBase64 = Buffer.from(
      pair.privateKey.export({ type: 'pkcs8', format: 'pem' }),
    ).toString('base64');
    isAxiosError.mockReturnValue(false);
    (database.demoRequest.update as jest.Mock).mockResolvedValue(baseRequest());
  });

  it('sends a signed lead payload to the Sales CRM and stores its identifiers', async () => {
    httpPost.mockImplementation(async (_url, rawBody, options) => {
      const timestamp = options.headers['X-Zodo-Timestamp'];
      const signature = options.headers['X-Zodo-Signature'];
      const verified = crypto.verify(
        null,
        Buffer.from(`${timestamp}.${rawBody}`),
        publicKey,
        Buffer.from(signature, 'base64'),
      );
      expect(verified).toBe(true);
      return {
        data: {
          success: true,
          data: { leadId: 'lead-1', tenantId: 'tenant-sales', created: true },
        },
      };
    });

    const result = await service.sync(baseRequest());

    expect(httpPost).toHaveBeenCalledWith(
      'https://salesapi.zodo.ca/api/v1/integrations/demo-leads',
      expect.any(String),
      expect.objectContaining({ timeout: 8000 }),
    );
    const payload = JSON.parse(httpPost.mock.calls[0][1]);
    expect(payload).toEqual(expect.objectContaining({
      requestId: '11111111-1111-4111-8111-111111111111',
      email: 'avery@example.com',
      companyName: 'Avery Roofing',
      requestStatus: 'NEW',
    }));
    expect(database.demoRequest.update).toHaveBeenCalledWith({
      where: { id: '11111111-1111-4111-8111-111111111111' },
      data: expect.objectContaining({
        crmLeadId: 'lead-1',
        crmLeadTenantId: 'tenant-sales',
        crmSyncedAt: expect.any(Date),
        lastCrmSyncError: null,
      }),
    });
    expect(result).toEqual({ enabled: true, synced: true, leadId: 'lead-1' });
  });

  it('sends the scheduled meeting on the next idempotent sync', async () => {
    httpPost.mockResolvedValue({
      data: {
        success: true,
        data: { leadId: 'lead-1', tenantId: 'tenant-sales', created: false },
      },
    });
    const request = baseRequest({
      status: 'SCHEDULED',
      scheduledStart: new Date('2026-09-08T13:30:00.000Z'),
      scheduledEnd: new Date('2026-09-08T14:00:00.000Z'),
    });

    await service.sync(request);

    expect(JSON.parse(httpPost.mock.calls[0][1])).toEqual(expect.objectContaining({
      requestStatus: 'SCHEDULED',
      scheduledStart: '2026-09-08T13:30:00.000Z',
      scheduledEnd: '2026-09-08T14:00:00.000Z',
    }));
  });

  it('does nothing when Sales CRM synchronization is disabled', async () => {
    demoConfig.crmSyncEnabled = false;

    await expect(service.sync(baseRequest())).resolves.toEqual({ enabled: false, synced: false });
    expect(httpPost).not.toHaveBeenCalled();
    expect(database.demoRequest.update).not.toHaveBeenCalled();
  });

  it('records a retryable error without breaking the public booking flow', async () => {
    httpPost.mockRejectedValue(new Error('Network unavailable'));

    const result = await service.sync(baseRequest());

    expect(result).toEqual(expect.objectContaining({
      enabled: true,
      synced: false,
      error: 'Network unavailable',
    }));
    expect(database.demoRequest.update).toHaveBeenCalledWith({
      where: { id: '11111111-1111-4111-8111-111111111111' },
      data: { lastCrmSyncError: 'Network unavailable' },
    });
  });
});
