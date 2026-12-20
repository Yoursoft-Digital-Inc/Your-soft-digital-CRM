jest.mock('../../src/config/database', () => ({
  prisma: {
    demoRequest: {
      findMany: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
  },
}));

jest.mock('../../src/common/services/sms.service', () => ({
  normalizeSmsPhone: (phone: string) => {
    const digits = phone.replace(/\D/g, '');
    return phone.trim().startsWith('+') && digits.length >= 8 ? `+${digits}` : null;
  },
  smsService: {
    sendSmsDetailed: jest.fn(),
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
import twilio from 'twilio';
import { config } from '../../src/config';
import { prisma } from '../../src/config/database';
import { smsService } from '../../src/common/services/sms.service';
import { DemoSmsService } from '../../src/modules/public/demo-sms.service';
import { createDemoRequestSchema } from '../../src/modules/public/demo-request.validators';
import {
  buildTwilioWebhookUrl,
  isValidTwilioWebhook,
} from '../../src/modules/public/twilio-webhook.middleware';

const database = prisma as jest.Mocked<typeof prisma>;
const sms = smsService as jest.Mocked<typeof smsService>;
const twilioConfig = config.twilio as unknown as Record<string, unknown>;
const originalTwilioConfig = { ...twilioConfig };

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
  smsConsent: true,
  smsConsentAt: new Date('2026-09-03T12:00:00.000Z'),
  smsOptedOutAt: null,
  whatsappConsent: false,
  whatsappConsentAt: null,
  whatsappOptedOutAt: null,
  contactConsentAt: new Date('2026-09-03T12:00:00.000Z'),
  consentVersion: '2026-09-04',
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

describe('DemoSmsService', () => {
  const service = new DemoSmsService();

  beforeEach(() => {
    jest.clearAllMocks();
    twilioConfig.demoSmsEnabled = true;
    twilioConfig.demoSmsRemindersEnabled = true;
    twilioConfig.messagingServiceSid = 'MG11111111111111111111111111111111';
    twilioConfig.statusCallbackUrl = 'https://api.zodo.ca/api/v1/public/twilio/messages/status';
    (database.demoRequest.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
    (database.demoRequest.update as jest.Mock).mockResolvedValue(baseRequest());
    (database.demoRequest.findMany as jest.Mock).mockResolvedValue([]);
    sms.sendSmsDetailed.mockResolvedValue({
      sent: true,
      sid: 'SM11111111111111111111111111111111',
      status: 'queued',
    });
  });

  afterAll(() => {
    Object.assign(twilioConfig, originalTwilioConfig);
  });

  it('sends a branded confirmation through the Messaging Service after claiming it', async () => {
    const now = new Date('2026-09-03T12:00:00.000Z');
    const result = await service.sendNotification(baseRequest(), 'confirmation', now);

    expect(result).toEqual({ eligible: true, sent: true, status: 'queued', error: undefined });
    expect(sms.sendSmsDetailed).toHaveBeenCalledWith(expect.objectContaining({
      to: '+14165550100',
      messagingServiceSid: 'MG11111111111111111111111111111111',
      statusCallback: 'https://api.zodo.ca/api/v1/public/twilio/messages/status',
      message: expect.stringMatching(/^ZODO:.*Reply STOP to opt out\.$/),
    }));
    expect(database.demoRequest.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        smsConfirmationSentAt: now,
        lastSmsMessageSid: 'SM11111111111111111111111111111111',
        lastSmsStatus: 'queued',
      }),
    }));
  });

  it('does not send when another process already claimed the same notification', async () => {
    (database.demoRequest.updateMany as jest.Mock).mockResolvedValue({ count: 0 });

    const result = await service.sendNotification(baseRequest(), 'confirmation');

    expect(result.sent).toBe(false);
    expect(sms.sendSmsDetailed).not.toHaveBeenCalled();
  });

  it('selects the correct 24-hour and 1-hour reminders', async () => {
    const now = new Date('2026-09-07T13:30:00.000Z');
    const reminder24h = baseRequest({
      id: 'request-24h',
      scheduledStart: new Date(now.getTime() + 23 * 60 * 60 * 1000),
      smsConfirmationSentAt: new Date('2026-09-03T12:00:00.000Z'),
    });
    const reminder1h = baseRequest({
      id: 'request-1h',
      scheduledStart: new Date(now.getTime() + 30 * 60 * 1000),
      smsConfirmationSentAt: new Date('2026-09-03T12:00:00.000Z'),
      smsReminder24hSentAt: new Date('2026-09-07T12:00:00.000Z'),
    });
    (database.demoRequest.findMany as jest.Mock).mockResolvedValue([reminder24h, reminder1h]);
    const send = jest.spyOn(service, 'sendNotification').mockResolvedValue({ eligible: true, sent: true });

    const result = await service.processDueNotifications(now);

    expect(send).toHaveBeenCalledWith(reminder24h, 'reminder-24h', now);
    expect(send).toHaveBeenCalledWith(reminder1h, 'reminder-1h', now);
    expect(result).toEqual({ checked: 2, confirmations: 0, reminders24h: 1, reminders1h: 1 });
  });

  it('records delivery status and opt-out callbacks without exposing a public mutation', async () => {
    await service.recordStatus({
      MessageSid: 'SM11111111111111111111111111111111',
      MessageStatus: 'delivered',
    });
    await service.recordInbound({
      MessageSid: 'SM22222222222222222222222222222222',
      From: '+1 (416) 555-0100',
      Body: 'STOP',
      OptOutType: 'STOP',
    });

    expect(database.demoRequest.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { lastSmsMessageSid: 'SM11111111111111111111111111111111' },
      data: expect.objectContaining({ lastSmsStatus: 'delivered', lastSmsError: null }),
    }));
    expect(database.demoRequest.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { phone: '+14165550100' },
      data: expect.objectContaining({
        lastSmsInboundBody: 'STOP',
        smsOptedOutAt: expect.any(Date),
      }),
    }));
  });
});

describe('Twilio webhook signature validation', () => {
  it('accepts a valid signature and rejects a modified request', () => {
    const authToken = 'test-auth-token';
    const request = { originalUrl: '/api/v1/public/twilio/messages/status' };
    const url = buildTwilioWebhookUrl(request as never);
    const body = {
      MessageSid: 'SM11111111111111111111111111111111',
      MessageStatus: 'delivered',
    };
    const signature = twilio.getExpectedTwilioSignature(authToken, url, body);

    expect(isValidTwilioWebhook(signature, url, body, authToken)).toBe(true);
    expect(isValidTwilioWebhook(signature, url, { ...body, MessageStatus: 'failed' }, authToken)).toBe(false);
  });
});

describe('Demo SMS consent validation', () => {
  const request = {
    firstName: 'Avery',
    lastName: 'Contractor',
    email: 'avery@example.com',
    phone: '',
    company: 'Avery Roofing',
    role: 'owner-founder',
    teamSize: '6-15',
    interest: 'roofing',
    source: '',
    notes: '',
    timezone: 'America/Toronto',
    contactConsent: true,
    marketingConsent: false,
    smsConsent: true,
    whatsappConsent: false,
    sourcePage: 'https://www.zodo.ca/book-demo',
    utmSource: '',
    utmMedium: '',
    utmCampaign: '',
    website: '',
  } as const;

  it('requires a valid E.164 phone number only when SMS is requested', () => {
    expect(createDemoRequestSchema.safeParse(request).success).toBe(false);
    expect(createDemoRequestSchema.safeParse({ ...request, phone: '+1 (416) 555-0100' }).success).toBe(true);
    expect(createDemoRequestSchema.safeParse({ ...request, smsConsent: false }).success).toBe(true);
  });

  it('requires a phone number only when WhatsApp notifications are requested', () => {
    expect(createDemoRequestSchema.safeParse({
      ...request,
      smsConsent: false,
      whatsappConsent: true,
    }).success).toBe(false);
    expect(createDemoRequestSchema.safeParse({
      ...request,
      phone: '+1 (416) 555-0100',
      smsConsent: false,
      whatsappConsent: true,
    }).success).toBe(true);
  });
});
