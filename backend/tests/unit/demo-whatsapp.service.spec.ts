jest.mock('../../src/config/database', () => ({
  prisma: {
    demoRequest: {
      findMany: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
  },
}));

jest.mock('../../src/common/services/whatsapp.service', () => ({
  normalizeWhatsAppAddress: (phone: string) => {
    const digits = phone.replace(/\D/g, '');
    return digits.length >= 8 ? `whatsapp:+${digits}` : null;
  },
  whatsappService: {
    sendTemplate: jest.fn(),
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
import { whatsappService } from '../../src/common/services/whatsapp.service';
import { DemoWhatsAppService } from '../../src/modules/public/demo-whatsapp.service';

const database = prisma as jest.Mocked<typeof prisma>;
const whatsapp = whatsappService as jest.Mocked<typeof whatsappService>;
const twilioConfig = config.twilio as unknown as Record<string, any>;
const originalTwilioConfig = {
  ...twilioConfig,
  whatsappDemoContentSids: { ...config.twilio.whatsappDemoContentSids },
};

const baseRequest = (overrides: Partial<DemoRequest> = {}): DemoRequest => ({
  meetingCalendarUid: null,
  meetingOrganizerEmail: null,
  salesConfirmationSentAt: null,
  id: 'demo-request-1',
  meetingUrl: null,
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
  notes: null,
  timezone: 'America/Toronto',
  status: 'SCHEDULED',
  marketingConsent: false,
  smsConsent: false,
  smsConsentAt: null,
  smsOptedOutAt: null,
  whatsappConsent: true,
  whatsappConsentAt: new Date('2026-09-03T12:00:00.000Z'),
  whatsappOptedOutAt: null,
  contactConsentAt: new Date('2026-09-03T12:00:00.000Z'),
  consentVersion: '2026-09-04-whatsapp-v1',
  sourcePage: 'https://www.zodo.ca/book-demo',
  utmSource: null,
  utmMedium: null,
  utmCampaign: null,
  scheduledStart: new Date('2026-09-08T13:30:00.000Z'),
  scheduledEnd: new Date('2026-09-08T14:00:00.000Z'),
  meetingLocation: 'Online video call',
  leadNotificationSentAt: new Date('2026-09-03T12:00:00.000Z'),
  acknowledgementSentAt: new Date('2026-09-03T12:00:00.000Z'),
  confirmationSentAt: new Date('2026-09-03T12:00:00.000Z'),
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

describe('DemoWhatsAppService', () => {
  const service = new DemoWhatsAppService();

  beforeEach(() => {
    jest.clearAllMocks();
    twilioConfig.demoWhatsappEnabled = true;
    twilioConfig.demoWhatsappRemindersEnabled = true;
    twilioConfig.whatsappMessagingServiceSid = 'MG11111111111111111111111111111111';
    twilioConfig.whatsappStatusCallbackUrl = 'https://api.zodo.ca/api/v1/public/twilio/whatsapp/status';
    twilioConfig.whatsappDemoContentSids = {
      confirmation: 'HX11111111111111111111111111111111',
      reminder24h: 'HX22222222222222222222222222222222',
      reminder1h: 'HX33333333333333333333333333333333',
    };
    (database.demoRequest.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
    (database.demoRequest.update as jest.Mock).mockResolvedValue(baseRequest());
    (database.demoRequest.findMany as jest.Mock).mockResolvedValue([]);
    whatsapp.sendTemplate.mockResolvedValue({
      sent: true,
      sid: 'SM11111111111111111111111111111111',
      status: 'queued',
    });
  });

  afterAll(() => {
    Object.assign(twilioConfig, originalTwilioConfig);
    twilioConfig.whatsappDemoContentSids = originalTwilioConfig.whatsappDemoContentSids;
  });

  it('sends an approved confirmation template through the WhatsApp Messaging Service', async () => {
    const now = new Date('2026-09-03T12:00:00.000Z');
    const result = await service.sendNotification(baseRequest(), 'confirmation', now);

    expect(result).toEqual({ eligible: true, sent: true, status: 'queued', error: undefined });
    expect(whatsapp.sendTemplate).toHaveBeenCalledWith({
      to: '+14165550100',
      messagingServiceSid: 'MG11111111111111111111111111111111',
      contentSid: 'HX11111111111111111111111111111111',
      contentVariables: {
        '1': 'Avery',
        '2': 'Roofing CRM',
        '3': expect.stringContaining('Sep 8'),
      },
      statusCallback: 'https://api.zodo.ca/api/v1/public/twilio/whatsapp/status',
    });
    expect(database.demoRequest.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        whatsappConfirmationSentAt: now,
        lastWhatsappMessageSid: 'SM11111111111111111111111111111111',
        lastWhatsappStatus: 'queued',
      }),
    }));
  });

  it('does not send without an approved template or after another worker claims the notification', async () => {
    twilioConfig.whatsappDemoContentSids.confirmation = undefined;
    expect(await service.sendNotification(baseRequest(), 'confirmation')).toEqual({
      eligible: true,
      sent: false,
    });
    expect(whatsapp.sendTemplate).not.toHaveBeenCalled();

    twilioConfig.whatsappDemoContentSids.confirmation = 'HX11111111111111111111111111111111';
    (database.demoRequest.updateMany as jest.Mock).mockResolvedValue({ count: 0 });
    const result = await service.sendNotification(baseRequest(), 'confirmation');

    expect(result.sent).toBe(false);
    expect(whatsapp.sendTemplate).not.toHaveBeenCalled();
  });

  it('selects the correct 24-hour and 1-hour approved reminder templates', async () => {
    const now = new Date('2026-09-07T13:30:00.000Z');
    const reminder24h = baseRequest({
      id: 'request-24h',
      scheduledStart: new Date(now.getTime() + 23 * 60 * 60 * 1000),
      whatsappConfirmationSentAt: new Date('2026-09-03T12:00:00.000Z'),
    });
    const reminder1h = baseRequest({
      id: 'request-1h',
      scheduledStart: new Date(now.getTime() + 30 * 60 * 1000),
      whatsappConfirmationSentAt: new Date('2026-09-03T12:00:00.000Z'),
      whatsappReminder24hSentAt: new Date('2026-09-07T12:00:00.000Z'),
    });
    (database.demoRequest.findMany as jest.Mock).mockResolvedValue([reminder24h, reminder1h]);
    const send = jest.spyOn(service, 'sendNotification').mockResolvedValue({ eligible: true, sent: true });

    const result = await service.processDueNotifications(now);

    expect(send).toHaveBeenCalledWith(reminder24h, 'reminder-24h', now);
    expect(send).toHaveBeenCalledWith(reminder1h, 'reminder-1h', now);
    expect(result).toEqual({ checked: 2, confirmations: 0, reminders24h: 1, reminders1h: 1 });
  });

  it('records delivery status and honors WhatsApp STOP and START callbacks', async () => {
    await service.recordStatus({
      MessageSid: 'SM11111111111111111111111111111111',
      MessageStatus: 'delivered',
    });
    await service.recordInbound({ From: 'whatsapp:+14165550100', Body: 'STOP' });
    await service.recordInbound({ From: 'whatsapp:+14165550100', Body: 'START' });

    expect(database.demoRequest.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { lastWhatsappMessageSid: 'SM11111111111111111111111111111111' },
      data: expect.objectContaining({ lastWhatsappStatus: 'delivered', lastWhatsappError: null }),
    }));
    expect(database.demoRequest.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { phone: '+14165550100' },
      data: expect.objectContaining({
        lastWhatsappInboundBody: 'STOP',
        whatsappOptedOutAt: expect.any(Date),
      }),
    }));
    expect(database.demoRequest.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { phone: '+14165550100' },
      data: expect.objectContaining({
        lastWhatsappInboundBody: 'START',
        whatsappOptedOutAt: null,
      }),
    }));
  });
});
