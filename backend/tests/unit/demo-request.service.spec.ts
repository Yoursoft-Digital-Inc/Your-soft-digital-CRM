jest.mock('../../src/config/database', () => ({
  prisma: {
    demoRequest: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
  },
}));

jest.mock('../../src/common/services/tenant-mailer.service', () => ({
  tenantMailerService: {
    sendSignupEmail: jest.fn(),
  },
}));

jest.mock('../../src/modules/public/demo-sms.service', () => ({
  demoSmsService: {
    sendNotification: jest.fn(),
  },
}));

jest.mock('../../src/modules/public/demo-whatsapp.service', () => ({
  demoWhatsAppService: {
    sendNotification: jest.fn(),
  },
}));

jest.mock('../../src/modules/public/demo-crm-lead.service', () => ({
  demoCrmLeadService: {
    sync: jest.fn(),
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
import { prisma } from '../../src/config/database';
import { tenantMailerService } from '../../src/common/services/tenant-mailer.service';
import { demoSmsService } from '../../src/modules/public/demo-sms.service';
import { demoWhatsAppService } from '../../src/modules/public/demo-whatsapp.service';
import { demoCrmLeadService } from '../../src/modules/public/demo-crm-lead.service';
import {
  buildDemoCalendarInvite,
  buildDemoSlots,
  DemoRequestService,
  zonedDateTimeToUtc,
} from '../../src/modules/public/demo-request.service';

const database = prisma as jest.Mocked<typeof prisma>;
const mailer = tenantMailerService as jest.Mocked<typeof tenantMailerService>;
const demoSms = demoSmsService as jest.Mocked<typeof demoSmsService>;
const demoWhatsApp = demoWhatsAppService as jest.Mocked<typeof demoWhatsAppService>;
const demoCrmLead = demoCrmLeadService as jest.Mocked<typeof demoCrmLeadService>;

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
  phone: '+1 416 555 0100',
  company: 'Avery Roofing',
  role: 'owner-founder',
  teamSize: '6-15',
  crmInterest: 'roofing',
  source: 'google',
  notes: 'Show estimating and job workflows.',
  timezone: 'America/Toronto',
  status: 'NEW',
  marketingConsent: false,
  smsConsent: false,
  smsConsentAt: null,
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

describe('DemoRequestService', () => {
  const service = new DemoRequestService();

  beforeEach(() => {
    jest.clearAllMocks();
    (database.demoRequest.findFirst as jest.Mock).mockResolvedValue(null);
    (database.demoRequest.findMany as jest.Mock).mockResolvedValue([]);
    (database.demoRequest.update as jest.Mock).mockImplementation(async ({ data }) => baseRequest(data));
    (database.demoRequest.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
    (database.demoRequest.create as jest.Mock).mockResolvedValue(baseRequest());
    (database.demoRequest.findUnique as jest.Mock).mockResolvedValue(baseRequest());
    mailer.sendSignupEmail.mockResolvedValue({
      sent: true,
      senderEmail: 'no-reply@zodo.ca',
      senderName: 'ZODO',
    });
    demoSms.sendNotification.mockResolvedValue({ eligible: false, sent: false });
    demoWhatsApp.sendNotification.mockResolvedValue({ eligible: false, sent: false });
    demoCrmLead.sync.mockResolvedValue({ enabled: true, synced: true, leadId: 'lead-1' });
  });

  it('creates a durable qualified lead before scheduling and emails both parties', async () => {
    const result = await service.create({
      firstName: ' Avery ',
      lastName: ' Contractor ',
      email: 'AVERY@EXAMPLE.COM',
      phone: '+1 416 555 0100',
      company: 'Avery Roofing',
      role: 'owner-founder',
      teamSize: '6-15',
      interest: 'roofing',
      source: 'google',
      notes: 'Show estimating and job workflows.',
      timezone: 'America/Toronto',
      contactConsent: true,
      marketingConsent: false,
      smsConsent: false,
      whatsappConsent: false,
      sourcePage: 'https://www.zodo.ca/book-demo',
      utmSource: '',
      utmMedium: '',
      utmCampaign: '',
      website: '',
    });

    expect(database.demoRequest.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        email: 'avery@example.com',
        company: 'Avery Roofing',
        crmInterest: 'roofing',
        contactConsentAt: expect.any(Date),
      }),
    });
    expect(mailer.sendSignupEmail).toHaveBeenCalledTimes(2);
    expect(mailer.sendSignupEmail).toHaveBeenCalledWith(expect.objectContaining({
      to: 'support@zodo.ca',
      replyTo: 'avery@example.com',
      subject: expect.stringContaining('New demo lead'),
    }));
    expect(mailer.sendSignupEmail).toHaveBeenCalledWith(expect.objectContaining({
      to: 'avery@example.com',
      replyTo: 'support@zodo.ca',
      subject: 'Choose a time for your ZODO demo',
    }));
    expect(result.requestToken).toBe(baseRequest().publicToken);
    expect(result.status).toBe('NEW');
    expect(result.emailDelivery).toEqual({ sales: true, visitor: true });
    expect(demoCrmLead.sync).toHaveBeenCalledWith(baseRequest());
  });

  it('returns a saved lead even when outbound email is temporarily unavailable', async () => {
    mailer.sendSignupEmail.mockResolvedValue({
      sent: false,
      error: 'SMTP unavailable',
      senderEmail: 'no-reply@zodo.ca',
      senderName: 'ZODO',
    });

    const result = await service.create({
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
      smsConsent: false,
      whatsappConsent: false,
      sourcePage: '',
      utmSource: '',
      utmMedium: '',
      utmCampaign: '',
      website: '',
    });

    expect(result.requestToken).toBeTruthy();
    expect(result.emailDelivery).toEqual({ sales: false, visitor: false });
    expect(database.demoRequest.update).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.objectContaining({ lastEmailError: expect.stringContaining('sales notification failed') }),
    }));
  });

  it('generates Toronto business-hour slots with daylight-saving-aware UTC times', () => {
    expect(zonedDateTimeToUtc(2026, 9, 8, 9, 30, 'America/Toronto').toISOString())
      .toBe('2026-09-08T13:30:00.000Z');
    expect(zonedDateTimeToUtc(2026, 1, 8, 9, 30, 'America/Toronto').toISOString())
      .toBe('2026-01-08T14:30:00.000Z');

    const slots = buildDemoSlots(new Date('2026-09-03T12:00:00.000Z'), {
      timeZone: 'America/Toronto',
      durationMinutes: 30,
      minimumLeadHours: 24,
      maximumSlots: 8,
    });
    expect(slots).toHaveLength(8);
    expect(slots[0]).toEqual({
      start: '2026-09-04T13:30:00.000Z',
      end: '2026-09-04T14:00:00.000Z',
    });
    expect(slots.every((slot) => ![0, 6].includes(new Date(slot.start).getUTCDay()))).toBe(true);
  });

  it('removes already-booked meetings from public availability', async () => {
    const now = new Date('2026-09-03T12:00:00.000Z');
    const first = buildDemoSlots(now)[0];
    (database.demoRequest.findMany as jest.Mock).mockResolvedValue([{ scheduledStart: new Date(first.start) }]);

    const result = await service.getAvailability(now);

    expect(result.slots.some((slot) => slot.start === first.start)).toBe(false);
    expect(result.slots.length).toBeGreaterThan(0);
  });

  it('books an available slot and sends RFC 5545 calendar invitations', async () => {
    const now = new Date('2026-09-03T12:00:00.000Z');
    const slot = buildDemoSlots(now)[0];
    const scheduled = baseRequest({
      status: 'SCHEDULED',
      scheduledStart: new Date(slot.start),
      scheduledEnd: new Date(slot.end),
      meetingLocation: 'Online video call - meeting link follows by email',
      updatedAt: now,
    });
    (database.demoRequest.findUnique as jest.Mock)
      .mockResolvedValueOnce(baseRequest())
      .mockResolvedValueOnce(scheduled);
    demoSms.sendNotification.mockResolvedValue({
      eligible: true,
      sent: false,
      status: 'failed',
      error: 'provider detail must stay private',
    });
    demoWhatsApp.sendNotification.mockResolvedValue({
      eligible: true,
      sent: true,
      status: 'queued',
    });

    const result = await service.schedule(baseRequest().publicToken, {
      slotStart: slot.start,
      timezone: 'America/Toronto',
    }, now);

    expect(result.status).toBe('SCHEDULED');
    expect(result.scheduledStart).toBe(slot.start);
    expect(result.calendarUrl).toContain('/calendar');
    expect(result.smsDelivery).toEqual({ eligible: true, sent: false, status: 'failed' });
    expect(result.whatsappDelivery).toEqual({ eligible: true, sent: true, status: 'queued' });
    expect(mailer.sendSignupEmail).toHaveBeenCalledTimes(2);
    expect(demoCrmLead.sync).toHaveBeenCalledWith(scheduled);
    for (const [message] of mailer.sendSignupEmail.mock.calls) {
      expect(message.attachments?.[0].contentType).toContain('text/calendar');
      expect(message.attachments?.[0].content.toString('utf8')).toContain('METHOD:REQUEST\r\n');
    }
  });

  it('does not overwrite a booking won by a concurrent request', async () => {
    const now = new Date('2026-09-03T12:00:00.000Z');
    const [requestedSlot, winningSlot] = buildDemoSlots(now, { maximumSlots: 2 });
    const alreadyScheduled = baseRequest({
      status: 'SCHEDULED',
      scheduledStart: new Date(winningSlot.start),
      scheduledEnd: new Date(winningSlot.end),
    });
    (database.demoRequest.updateMany as jest.Mock).mockResolvedValue({ count: 0 });
    (database.demoRequest.findUnique as jest.Mock)
      .mockResolvedValueOnce(baseRequest())
      .mockResolvedValueOnce(alreadyScheduled);

    await expect(service.schedule(baseRequest().publicToken, {
      slotStart: requestedSlot.start,
      timezone: 'America/Toronto',
    }, now)).rejects.toMatchObject({
      statusCode: 409,
      code: 'DEMO_ALREADY_SCHEDULED',
    });
    expect(mailer.sendSignupEmail).not.toHaveBeenCalled();
  });

  it('rejects a slot that is not in the server-generated availability', async () => {
    await expect(service.schedule(baseRequest().publicToken, {
      slotStart: '2026-09-06T13:30:00.000Z',
      timezone: 'America/Toronto',
    }, new Date('2026-09-03T12:00:00.000Z'))).rejects.toMatchObject({
      statusCode: 409,
      code: 'DEMO_SLOT_UNAVAILABLE',
    });
    expect(mailer.sendSignupEmail).not.toHaveBeenCalled();
  });

  it('builds a downloadable calendar event without leaking raw line breaks', () => {
    const request = baseRequest({
      status: 'SCHEDULED',
      scheduledStart: new Date('2026-09-08T13:30:00.000Z'),
      scheduledEnd: new Date('2026-09-08T14:00:00.000Z'),
      meetingLocation: 'Online video call',
    });
    const calendar = buildDemoCalendarInvite(request).toString('utf8');

    expect(calendar).toContain('BEGIN:VCALENDAR\r\n');
    expect(calendar).toContain('SUMMARY:ZODO Roofing CRM Demo\r\n');
    expect(calendar).toContain('DTSTART:20260908T133000Z\r\n');
    expect(calendar).toContain('ATTENDEE;CN=Avery Contractor;RSVP=TRUE:mailto:avery@example.com\r\n');
  });
});
