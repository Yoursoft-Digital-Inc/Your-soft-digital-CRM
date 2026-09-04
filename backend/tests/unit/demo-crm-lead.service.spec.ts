jest.mock('../../src/config', () => ({
  config: {
    demo: {
      crmSyncEnabled: true,
      crmLeadOwnerEmail: 'admin@zodo.ca',
      meetingLocation: 'Online video call - meeting link follows by email',
      siteUrl: 'https://www.zodo.ca',
    },
  },
}));

jest.mock('../../src/config/database', () => ({
  prisma: {
    user: { findUnique: jest.fn() },
    employee: { findFirst: jest.fn() },
    lead: { findFirst: jest.fn() },
    demoRequest: { update: jest.fn() },
  },
}));

jest.mock('../../src/modules/leads/leads.service', () => ({
  leadsService: {
    create: jest.fn(),
    update: jest.fn(),
  },
}));

jest.mock('../../src/common/utils/logger', () => ({
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

import { DemoRequest } from '@prisma/client';
import { config } from '../../src/config';
import { prisma } from '../../src/config/database';
import { leadsService } from '../../src/modules/leads/leads.service';
import { DemoCrmLeadService } from '../../src/modules/public/demo-crm-lead.service';

const database = prisma as jest.Mocked<typeof prisma>;
const leads = leadsService as jest.Mocked<typeof leadsService>;
const demoConfig = config.demo as {
  crmSyncEnabled: boolean;
  crmLeadOwnerEmail?: string;
};

const baseRequest = (overrides: Partial<DemoRequest> = {}): DemoRequest => ({
  id: 'demo-request-1',
  publicToken: '11111111-1111-4111-8111-111111111111',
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

  beforeEach(() => {
    jest.clearAllMocks();
    demoConfig.crmSyncEnabled = true;
    demoConfig.crmLeadOwnerEmail = 'admin@zodo.ca';
    (database.user.findUnique as jest.Mock).mockResolvedValue({
      id: 'user-1',
      tenantId: 'tenant-sales',
      status: 'ACTIVE',
    });
    (database.employee.findFirst as jest.Mock).mockResolvedValue({ id: 'employee-admin' });
    (database.lead.findFirst as jest.Mock).mockResolvedValue(null);
    (database.demoRequest.update as jest.Mock).mockResolvedValue(baseRequest());
    leads.create.mockResolvedValue({ id: 'lead-1' } as never);
    leads.update.mockResolvedValue({ id: 'lead-1' } as never);
  });

  it('creates and assigns a Sales CRM lead from a demo request', async () => {
    const request = baseRequest();

    const result = await service.sync(request);

    expect(database.user.findUnique).toHaveBeenCalledWith({
      where: { email: 'admin@zodo.ca' },
      select: { id: true, tenantId: true, status: true },
    });
    expect(leads.create).toHaveBeenCalledWith(
      'tenant-sales',
      expect.objectContaining({
        firstName: 'Avery',
        lastName: 'Contractor',
        email: 'avery@example.com',
        companyName: 'Avery Roofing',
        jobTitle: 'Owner / Founder',
        assignedToId: 'employee-admin',
        status: 'NEW',
        temperature: 'WARM',
        serviceType: 'Roofing CRM demo',
        preferredContactMethod: 'Text',
        notes: expect.stringContaining('[ZODO_DEMO_REQUEST:demo-request-1:START]'),
      }),
      'employee-admin',
      expect.objectContaining({
        utmSource: 'google',
        utmMedium: 'paid-search',
        formOrigin: 'zodo-book-demo',
      }),
      { skipDuplicateCheck: true },
    );
    expect(database.demoRequest.update).toHaveBeenCalledWith({
      where: { id: request.id },
      data: expect.objectContaining({
        crmLeadId: 'lead-1',
        crmLeadTenantId: 'tenant-sales',
        crmSyncedAt: expect.any(Date),
        lastCrmSyncError: null,
      }),
    });
    expect(result).toEqual({ enabled: true, synced: true, leadId: 'lead-1' });
  });

  it('updates the linked lead after scheduling without overwriting sales ownership or status', async () => {
    const request = baseRequest({
      crmLeadId: 'lead-1',
      crmLeadTenantId: 'tenant-sales',
      status: 'SCHEDULED',
      scheduledStart: new Date('2026-09-08T13:30:00.000Z'),
      scheduledEnd: new Date('2026-09-08T14:00:00.000Z'),
      meetingLocation: 'Online video call',
    });
    (database.lead.findFirst as jest.Mock).mockResolvedValue({
      id: 'lead-1',
      notes: 'Sales owner note',
    });

    await service.sync(request);

    const updateData = leads.update.mock.calls[0][2];
    expect(leads.update).toHaveBeenCalledWith('lead-1', 'tenant-sales', expect.any(Object));
    expect(updateData).not.toHaveProperty('status');
    expect(updateData).not.toHaveProperty('temperature');
    expect(updateData).not.toHaveProperty('assignedToId');
    expect(updateData).toEqual(expect.objectContaining({
      nextStep: 'Attend scheduled product demo',
      followUpDateTime: '2026-09-08T13:30:00.000Z',
      notes: expect.stringContaining('Sales owner note'),
    }));
    expect((updateData.notes as string).match(/ZODO_DEMO_REQUEST:demo-request-1:START/g)).toHaveLength(1);
  });

  it('does nothing when CRM synchronization is disabled', async () => {
    demoConfig.crmSyncEnabled = false;

    await expect(service.sync(baseRequest())).resolves.toEqual({ enabled: false, synced: false });
    expect(database.user.findUnique).not.toHaveBeenCalled();
    expect(leads.create).not.toHaveBeenCalled();
    expect(database.demoRequest.update).not.toHaveBeenCalled();
  });

  it('records a retryable error without breaking the public request flow', async () => {
    (database.user.findUnique as jest.Mock).mockResolvedValue(null);

    const result = await service.sync(baseRequest());

    expect(result).toEqual(expect.objectContaining({ enabled: true, synced: false }));
    expect(result.error).toContain('missing, inactive, or has no tenant');
    expect(leads.create).not.toHaveBeenCalled();
    expect(database.demoRequest.update).toHaveBeenCalledWith({
      where: { id: 'demo-request-1' },
      data: { lastCrmSyncError: expect.stringContaining('missing, inactive, or has no tenant') },
    });
  });
});
