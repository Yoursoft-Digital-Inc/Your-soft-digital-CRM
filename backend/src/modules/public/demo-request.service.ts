import { DemoRequest } from '@prisma/client';
import { config } from '../../config';
import { prisma } from '../../config/database';
import { ConflictError, NotFoundError } from '../../common/errors/HttpErrors';
import { tenantMailerService } from '../../common/services/tenant-mailer.service';
import { normalizeSmsPhone } from '../../common/services/sms.service';
import { logger } from '../../common/utils/logger';
import { CreateDemoRequestInput, ScheduleDemoRequestInput } from './demo-request.validators';
import { DemoSmsDelivery, demoSmsService } from './demo-sms.service';
import {
  DemoWhatsAppDelivery,
  demoWhatsAppService,
} from './demo-whatsapp.service';
import { demoCrmLeadService } from './demo-crm-lead.service';

const CONSENT_VERSION = '2026-09-04-whatsapp-v1';
const SLOT_TIMES = [
  { hour: 9, minute: 30 },
  { hour: 11, minute: 0 },
  { hour: 13, minute: 30 },
  { hour: 15, minute: 0 },
];

export const demoInterestLabels: Record<string, string> = {
  roofing: 'Roofing CRM',
  sales: 'Sales CRM',
  recruiter: 'Recruiter CRM',
  'not-sure': 'Help me choose',
};

const demoRoleLabels: Record<string, string> = {
  'owner-founder': 'Owner / Founder',
  sales: 'Sales',
  operations: 'Operations',
  'office-admin': 'Office / Administration',
  other: 'Other',
};

type Slot = {
  start: string;
  end: string;
};

type ZonedParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

type MailDelivery = {
  visitor: boolean;
  sales: boolean;
};

const zonedFormatterCache = new Map<string, Intl.DateTimeFormat>();

const getZonedFormatter = (timeZone: string): Intl.DateTimeFormat => {
  let formatter = zonedFormatterCache.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    zonedFormatterCache.set(timeZone, formatter);
  }
  return formatter;
};

const getZonedParts = (date: Date, timeZone: string): ZonedParts => {
  const values = Object.fromEntries(
    getZonedFormatter(timeZone)
      .formatToParts(date)
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, Number(part.value)]),
  );

  return {
    year: values.year,
    month: values.month,
    day: values.day,
    hour: values.hour,
    minute: values.minute,
    second: values.second,
  };
};

export const zonedDateTimeToUtc = (
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string,
): Date => {
  const target = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  let guess = target;

  // Iterating resolves the zone offset on both sides of daylight-saving changes.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const rendered = getZonedParts(new Date(guess), timeZone);
    const renderedAsUtc = Date.UTC(
      rendered.year,
      rendered.month - 1,
      rendered.day,
      rendered.hour,
      rendered.minute,
      rendered.second,
      0,
    );
    guess -= renderedAsUtc - target;
  }

  return new Date(guess);
};

export const buildDemoSlots = (
  now: Date,
  options: {
    timeZone?: string;
    durationMinutes?: number;
    minimumLeadHours?: number;
    maximumSlots?: number;
  } = {},
): Slot[] => {
  const timeZone = options.timeZone || config.demo.schedulingTimezone;
  const durationMinutes = options.durationMinutes || config.demo.meetingDurationMinutes;
  const minimumLeadHours = options.minimumLeadHours ?? 24;
  const maximumSlots = options.maximumSlots || 24;
  const localNow = getZonedParts(now, timeZone);
  const localDate = new Date(Date.UTC(localNow.year, localNow.month - 1, localNow.day));
  const minimumStart = now.getTime() + minimumLeadHours * 60 * 60 * 1000;
  const slots: Slot[] = [];

  for (let dayOffset = 0; dayOffset < 21 && slots.length < maximumSlots; dayOffset += 1) {
    const candidateDate = new Date(localDate.getTime() + dayOffset * 24 * 60 * 60 * 1000);
    const dayOfWeek = candidateDate.getUTCDay();
    if (dayOfWeek === 0 || dayOfWeek === 6) continue;

    for (const time of SLOT_TIMES) {
      const start = zonedDateTimeToUtc(
        candidateDate.getUTCFullYear(),
        candidateDate.getUTCMonth() + 1,
        candidateDate.getUTCDate(),
        time.hour,
        time.minute,
        timeZone,
      );
      if (start.getTime() < minimumStart) continue;

      const end = new Date(start.getTime() + durationMinutes * 60 * 1000);
      slots.push({ start: start.toISOString(), end: end.toISOString() });
      if (slots.length >= maximumSlots) break;
    }
  }

  return slots;
};

const escapeHtml = (value: string): string => value
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#039;');

const emailShell = (title: string, body: string): string => `
<!doctype html>
<html lang="en">
  <body style="margin:0;background:#f5f7fa;font-family:Arial,sans-serif;color:#111827;">
    <div style="max-width:620px;margin:0 auto;padding:32px 16px;">
      <div style="background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;padding:28px;">
        <p style="margin:0 0 18px;color:#2563eb;font-size:13px;font-weight:700;letter-spacing:.08em;">ZODO</p>
        <h1 style="margin:0 0 16px;font-size:24px;line-height:1.3;">${title}</h1>
        ${body}
      </div>
      <p style="margin:16px 0 0;text-align:center;color:#6b7280;font-size:12px;">ZODO, Toronto, Canada</p>
    </div>
  </body>
</html>`;

const formatMeetingTime = (date: Date, timeZone: string): string => new Intl.DateTimeFormat('en-CA', {
  timeZone,
  dateStyle: 'full',
  timeStyle: 'short',
}).format(date);

const icalEscape = (value: string): string => value
  .replace(/\\/g, '\\\\')
  .replace(/\r?\n/g, '\\n')
  .replace(/,/g, '\\,')
  .replace(/;/g, '\\;');

const toIcalUtc = (date: Date): string => date
  .toISOString()
  .replace(/[-:]/g, '')
  .replace(/\.\d{3}Z$/, 'Z');

export const buildDemoCalendarInvite = (request: DemoRequest): Buffer => {
  if (!request.scheduledStart || !request.scheduledEnd) {
    throw new ConflictError('This demo request has not been scheduled yet.', 'DEMO_NOT_SCHEDULED');
  }

  const interest = demoInterestLabels[request.crmInterest] || 'ZODO CRM';
  const attendeeName = `${request.firstName} ${request.lastName}`.trim();
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ZODO//Demo Scheduling//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:REQUEST',
    'BEGIN:VEVENT',
    `UID:${request.id}@zodo.ca`,
    `DTSTAMP:${toIcalUtc(request.updatedAt)}`,
    `DTSTART:${toIcalUtc(request.scheduledStart)}`,
    `DTEND:${toIcalUtc(request.scheduledEnd)}`,
    `SUMMARY:${icalEscape(`ZODO ${interest} Demo`)}`,
    `DESCRIPTION:${icalEscape(`A personalized ${interest} walkthrough for ${request.company}.`)}`,
    `LOCATION:${icalEscape(request.meetingLocation || config.demo.meetingLocation)}`,
    `ORGANIZER;CN=ZODO Sales:mailto:${config.demo.salesEmail}`,
    `ATTENDEE;CN=${icalEscape(attendeeName)};RSVP=TRUE:mailto:${request.email}`,
    'STATUS:CONFIRMED',
    'SEQUENCE:0',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ];

  return Buffer.from(lines.join('\r\n'), 'utf8');
};

const publicSummary = (
  request: DemoRequest,
  delivery?: MailDelivery,
  smsDelivery?: DemoSmsDelivery,
  whatsappDelivery?: DemoWhatsAppDelivery,
) => ({
  requestToken: request.publicToken,
  status: request.status,
  firstName: request.firstName,
  interest: request.crmInterest,
  interestLabel: demoInterestLabels[request.crmInterest] || 'ZODO CRM',
  timezone: request.timezone,
  scheduledStart: request.scheduledStart?.toISOString() || null,
  scheduledEnd: request.scheduledEnd?.toISOString() || null,
  meetingLocation: request.meetingLocation || config.demo.meetingLocation,
  resumeUrl: `${config.demo.siteUrl}/book-demo?request=${request.publicToken}`,
  calendarUrl: request.scheduledStart
    ? `${config.demo.apiUrl}/api/v1/public/demo-requests/${request.publicToken}/calendar`
    : null,
  emailDelivery: delivery,
  smsDelivery: smsDelivery
    ? {
      eligible: smsDelivery.eligible,
      sent: smsDelivery.sent,
      status: smsDelivery.status,
    }
    : {
      eligible: Boolean(request.smsConsent && request.phone && !request.smsOptedOutAt),
      sent: Boolean(request.smsConfirmationSentAt),
      status: request.lastSmsStatus || undefined,
    },
  whatsappDelivery: whatsappDelivery
    ? {
      eligible: whatsappDelivery.eligible,
      sent: whatsappDelivery.sent,
      status: whatsappDelivery.status,
    }
    : {
      eligible: Boolean(request.whatsappConsent && request.phone && !request.whatsappOptedOutAt),
      sent: Boolean(request.whatsappConfirmationSentAt),
      status: request.lastWhatsappStatus || undefined,
    },
});

class DemoRequestService {
  async create(input: CreateDemoRequestInput): Promise<ReturnType<typeof publicSummary>> {
    const now = new Date();
    const normalizedEmail = input.email.trim().toLowerCase();
    const recentThreshold = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const commonData = {
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      email: normalizedEmail,
      phone: input.phone ? normalizeSmsPhone(input.phone) : null,
      company: input.company.trim(),
      role: input.role,
      teamSize: input.teamSize,
      crmInterest: input.interest,
      source: input.source || null,
      notes: input.notes.trim() || null,
      timezone: input.timezone,
      marketingConsent: input.marketingConsent,
      smsConsent: input.smsConsent,
      smsConsentAt: input.smsConsent ? now : null,
      smsOptedOutAt: null,
      whatsappConsent: input.whatsappConsent,
      whatsappConsentAt: input.whatsappConsent ? now : null,
      whatsappOptedOutAt: null,
      contactConsentAt: now,
      consentVersion: CONSENT_VERSION,
      sourcePage: input.sourcePage || null,
      utmSource: input.utmSource || null,
      utmMedium: input.utmMedium || null,
      utmCampaign: input.utmCampaign || null,
    };

    const recent = await prisma.demoRequest.findFirst({
      where: {
        email: normalizedEmail,
        status: 'NEW',
        createdAt: { gte: recentThreshold },
      },
      orderBy: { createdAt: 'desc' },
    });

    const request = recent
      ? await prisma.demoRequest.update({ where: { id: recent.id }, data: commonData })
      : await prisma.demoRequest.create({ data: commonData });

    const delivery = await this.sendCaptureEmails(request);
    await this.recordEmailDelivery(request.id, delivery, 'capture');
    await demoCrmLeadService.sync(request);

    return publicSummary(request, delivery);
  }

  async getAvailability(now = new Date()): Promise<{
    durationMinutes: number;
    salesTimezone: string;
    slots: Slot[];
  }> {
    const slots = buildDemoSlots(now);
    const occupiedRows = slots.length
      ? await prisma.demoRequest.findMany({
        where: {
          status: 'SCHEDULED',
          scheduledStart: { in: slots.map((slot) => new Date(slot.start)) },
        },
        select: { scheduledStart: true },
      })
      : [];
    const occupied = new Set(
      occupiedRows
        .map((row) => row.scheduledStart?.toISOString())
        .filter((value): value is string => Boolean(value)),
    );

    return {
      durationMinutes: config.demo.meetingDurationMinutes,
      salesTimezone: config.demo.schedulingTimezone,
      slots: slots.filter((slot) => !occupied.has(slot.start)),
    };
  }

  async getByToken(token: string): Promise<ReturnType<typeof publicSummary>> {
    const request = await prisma.demoRequest.findUnique({ where: { publicToken: token } });
    if (!request) throw new NotFoundError('This demo scheduling link is invalid or has expired.', 'DEMO_REQUEST_NOT_FOUND');
    return publicSummary(request);
  }

  async schedule(
    token: string,
    input: ScheduleDemoRequestInput,
    now = new Date(),
  ): Promise<ReturnType<typeof publicSummary>> {
    const request = await prisma.demoRequest.findUnique({ where: { publicToken: token } });
    if (!request) throw new NotFoundError('This demo scheduling link is invalid or has expired.', 'DEMO_REQUEST_NOT_FOUND');

    const requestedStart = new Date(input.slotStart);
    if (request.scheduledStart) {
      if (request.scheduledStart.toISOString() === requestedStart.toISOString()) {
        const [smsDelivery, whatsappDelivery] = await Promise.all([
          this.sendDemoConfirmationSms(request, now),
          this.sendDemoConfirmationWhatsApp(request, now),
        ]);
        await demoCrmLeadService.sync(request);
        return publicSummary(
          request,
          { visitor: true, sales: true },
          smsDelivery,
          whatsappDelivery,
        );
      }
      throw new ConflictError('This demo is already scheduled.', 'DEMO_ALREADY_SCHEDULED');
    }

    const availability = await this.getAvailability(now);
    const selectedSlot = availability.slots.find((slot) => slot.start === requestedStart.toISOString());
    if (!selectedSlot) {
      throw new ConflictError('That time is no longer available. Please choose another slot.', 'DEMO_SLOT_UNAVAILABLE');
    }

    let scheduled: DemoRequest;
    try {
      const reservation = await prisma.demoRequest.updateMany({
        where: {
          publicToken: token,
          scheduledStart: null,
        },
        data: {
          status: 'SCHEDULED',
          timezone: input.timezone,
          scheduledStart: new Date(selectedSlot.start),
          scheduledEnd: new Date(selectedSlot.end),
          meetingLocation: config.demo.meetingLocation,
        },
      });

      if (reservation.count !== 1) {
        const current = await prisma.demoRequest.findUnique({ where: { publicToken: token } });
        if (!current) {
          throw new NotFoundError('This demo scheduling link is invalid or has expired.', 'DEMO_REQUEST_NOT_FOUND');
        }
        if (current.scheduledStart?.toISOString() === requestedStart.toISOString()) {
          await demoCrmLeadService.sync(current);
          return publicSummary(current);
        }
        throw new ConflictError('This demo is already scheduled.', 'DEMO_ALREADY_SCHEDULED');
      }

      const reservedRequest = await prisma.demoRequest.findUnique({ where: { publicToken: token } });
      if (!reservedRequest) {
        throw new NotFoundError('This demo scheduling link is invalid or has expired.', 'DEMO_REQUEST_NOT_FOUND');
      }
      scheduled = reservedRequest;
    } catch (error) {
      if ((error as { code?: string })?.code === 'P2002') {
        throw new ConflictError('That time is no longer available. Please choose another slot.', 'DEMO_SLOT_UNAVAILABLE');
      }
      throw error;
    }

    const delivery = await this.sendBookingEmails(scheduled);
    await this.recordEmailDelivery(scheduled.id, delivery, 'confirmation');
    const [smsDelivery, whatsappDelivery] = await Promise.all([
      this.sendDemoConfirmationSms(scheduled, now),
      this.sendDemoConfirmationWhatsApp(scheduled, now),
    ]);
    await demoCrmLeadService.sync(scheduled);
    return publicSummary(scheduled, delivery, smsDelivery, whatsappDelivery);
  }

  private async sendDemoConfirmationSms(request: DemoRequest, now: Date): Promise<DemoSmsDelivery> {
    try {
      return await demoSmsService.sendNotification(request, 'confirmation', now);
    } catch (error) {
      logger.error('[DemoRequest] SMS confirmation could not be processed', {
        requestId: request.id,
        error: error instanceof Error ? error.message : String(error),
      });
      return {
        eligible: Boolean(request.smsConsent && request.phone),
        sent: false,
        error: 'SMS confirmation is temporarily unavailable',
      };
    }
  }

  private async sendDemoConfirmationWhatsApp(
    request: DemoRequest,
    now: Date,
  ): Promise<DemoWhatsAppDelivery> {
    try {
      return await demoWhatsAppService.sendNotification(request, 'confirmation', now);
    } catch (error) {
      logger.error('[DemoRequest] WhatsApp confirmation could not be processed', {
        requestId: request.id,
        error: error instanceof Error ? error.message : String(error),
      });
      return {
        eligible: Boolean(request.whatsappConsent && request.phone),
        sent: false,
        error: 'WhatsApp confirmation is temporarily unavailable',
      };
    }
  }

  async calendar(token: string): Promise<{ filename: string; content: Buffer }> {
    const request = await prisma.demoRequest.findUnique({ where: { publicToken: token } });
    if (!request) throw new NotFoundError('This demo scheduling link is invalid or has expired.', 'DEMO_REQUEST_NOT_FOUND');
    return {
      filename: `zodo-${request.crmInterest}-demo.ics`,
      content: buildDemoCalendarInvite(request),
    };
  }

  private async sendCaptureEmails(request: DemoRequest): Promise<MailDelivery> {
    const interest = demoInterestLabels[request.crmInterest] || 'ZODO CRM';
    const role = demoRoleLabels[request.role] || request.role;
    const resumeUrl = `${config.demo.siteUrl}/book-demo?request=${request.publicToken}`;
    const visitorName = `${request.firstName} ${request.lastName}`.trim();

    const [sales, visitor] = await Promise.all([
      tenantMailerService.sendSignupEmail({
        to: config.demo.salesEmail,
        replyTo: request.email,
        fromName: config.demo.fromName,
        subject: `New demo lead: ${interest} - ${request.company}`,
        text: [
          `New ZODO demo lead`,
          `Name: ${visitorName}`,
          `Email: ${request.email}`,
          `Phone: ${request.phone || 'Not provided'}`,
          `Company: ${request.company}`,
          `Role: ${role}`,
          `Team size: ${request.teamSize}`,
          `CRM interest: ${interest}`,
          `Source: ${request.source || 'Not provided'}`,
          `Notes: ${request.notes || 'Not provided'}`,
          `Status: Awaiting meeting selection`,
        ].join('\n'),
        html: emailShell('New demo lead', `
          <p style="line-height:1.6;">A visitor requested a personalized <strong>${escapeHtml(interest)}</strong> demo.</p>
          <table style="width:100%;border-collapse:collapse;font-size:14px;line-height:1.6;">
            <tr><td style="padding:5px 0;color:#6b7280;">Name</td><td style="padding:5px 0;font-weight:600;">${escapeHtml(visitorName)}</td></tr>
            <tr><td style="padding:5px 0;color:#6b7280;">Email</td><td style="padding:5px 0;font-weight:600;">${escapeHtml(request.email)}</td></tr>
            <tr><td style="padding:5px 0;color:#6b7280;">Phone</td><td style="padding:5px 0;font-weight:600;">${escapeHtml(request.phone || 'Not provided')}</td></tr>
            <tr><td style="padding:5px 0;color:#6b7280;">Company</td><td style="padding:5px 0;font-weight:600;">${escapeHtml(request.company)}</td></tr>
            <tr><td style="padding:5px 0;color:#6b7280;">Role</td><td style="padding:5px 0;font-weight:600;">${escapeHtml(role)}</td></tr>
            <tr><td style="padding:5px 0;color:#6b7280;">Team size</td><td style="padding:5px 0;font-weight:600;">${escapeHtml(request.teamSize)}</td></tr>
            <tr><td style="padding:5px 0;color:#6b7280;">Source</td><td style="padding:5px 0;font-weight:600;">${escapeHtml(request.source || 'Not provided')}</td></tr>
          </table>
          <p style="margin:18px 0 0;line-height:1.6;"><strong>What they want to cover</strong><br>${escapeHtml(request.notes || 'Not provided')}</p>
          <p style="margin:18px 0 0;color:#6b7280;font-size:13px;">The lead is saved even if the visitor does not choose a meeting time.</p>
        `),
      }),
      tenantMailerService.sendSignupEmail({
        to: request.email,
        replyTo: config.demo.salesEmail,
        fromName: config.demo.fromName,
        subject: 'Choose a time for your ZODO demo',
        text: `Hi ${request.firstName},\n\nWe received your request for a ${interest} demo. Choose a convenient time here:\n${resumeUrl}\n\nZODO Sales`,
        html: emailShell('Your demo request is saved', `
          <p style="line-height:1.7;">Hi ${escapeHtml(request.firstName)},</p>
          <p style="line-height:1.7;">Thanks for your interest in <strong>${escapeHtml(interest)}</strong>. Choose a convenient time for a personalized walkthrough with our sales team.</p>
          <p style="margin:24px 0;"><a href="${escapeHtml(resumeUrl)}" style="display:inline-block;background:#2563eb;color:#fff;text-decoration:none;padding:12px 18px;border-radius:8px;font-weight:700;">Choose a demo time</a></p>
          <p style="color:#6b7280;font-size:13px;line-height:1.6;">You requested this message on zodo.ca. Product updates are sent only when you separately opt in.</p>
        `),
      }),
    ]);

    return { sales: sales.sent, visitor: visitor.sent };
  }

  private async sendBookingEmails(request: DemoRequest): Promise<MailDelivery> {
    const interest = demoInterestLabels[request.crmInterest] || 'ZODO CRM';
    const visitorName = `${request.firstName} ${request.lastName}`.trim();
    const visitorTime = formatMeetingTime(request.scheduledStart!, request.timezone);
    const salesTime = formatMeetingTime(request.scheduledStart!, config.demo.schedulingTimezone);
    const calendar = buildDemoCalendarInvite(request);
    const attachment = {
      filename: `zodo-${request.crmInterest}-demo.ics`,
      content: calendar,
      contentType: 'text/calendar; charset=utf-8; method=REQUEST',
    };

    const [sales, visitor] = await Promise.all([
      tenantMailerService.sendSignupEmail({
        to: config.demo.salesEmail,
        replyTo: request.email,
        fromName: config.demo.fromName,
        subject: `Demo booked: ${interest} - ${request.company}`,
        text: `${visitorName} booked a ${interest} demo for ${salesTime} (${config.demo.schedulingTimezone}).\nEmail: ${request.email}\nPhone: ${request.phone || 'Not provided'}\nNotes: ${request.notes || 'Not provided'}`,
        html: emailShell('A demo has been booked', `
          <p style="line-height:1.7;"><strong>${escapeHtml(visitorName)}</strong> from <strong>${escapeHtml(request.company)}</strong> booked a ${escapeHtml(interest)} demo.</p>
          <p style="font-size:18px;font-weight:700;color:#2563eb;">${escapeHtml(salesTime)}</p>
          <p style="line-height:1.7;">Email: ${escapeHtml(request.email)}<br>Phone: ${escapeHtml(request.phone || 'Not provided')}<br>Team size: ${escapeHtml(request.teamSize)}</p>
          <p style="line-height:1.7;"><strong>Requested topics</strong><br>${escapeHtml(request.notes || 'Not provided')}</p>
        `),
        attachments: [attachment],
      }),
      tenantMailerService.sendSignupEmail({
        to: request.email,
        replyTo: config.demo.salesEmail,
        fromName: config.demo.fromName,
        subject: `Your ZODO ${interest} demo is booked`,
        text: `Hi ${request.firstName},\n\nYour ${interest} demo is booked for ${visitorTime}.\nLocation: ${request.meetingLocation || config.demo.meetingLocation}\n\nA calendar invitation is attached.\n\nZODO Sales`,
        html: emailShell('Your ZODO demo is booked', `
          <p style="line-height:1.7;">Hi ${escapeHtml(request.firstName)},</p>
          <p style="line-height:1.7;">Your personalized <strong>${escapeHtml(interest)}</strong> walkthrough is confirmed.</p>
          <div style="margin:22px 0;padding:16px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;">
            <p style="margin:0 0 6px;font-size:18px;font-weight:700;color:#1d4ed8;">${escapeHtml(visitorTime)}</p>
            <p style="margin:0;color:#475569;">${escapeHtml(request.meetingLocation || config.demo.meetingLocation)}</p>
          </div>
          <p style="line-height:1.7;">A calendar invitation is attached. Our sales team will send the secure video link before the meeting.</p>
          <p style="color:#6b7280;font-size:13px;line-height:1.6;">Need to make a change? Reply to this email and the ZODO sales team will help.</p>
        `),
        attachments: [attachment],
      }),
    ]);

    return { sales: sales.sent, visitor: visitor.sent };
  }

  private async recordEmailDelivery(
    requestId: string,
    delivery: MailDelivery,
    stage: 'capture' | 'confirmation',
  ): Promise<void> {
    const failures = [
      !delivery.sales && 'sales notification failed',
      !delivery.visitor && 'visitor email failed',
    ].filter(Boolean) as string[];

    try {
      await prisma.demoRequest.update({
        where: { id: requestId },
        data: {
          ...(stage === 'capture' && delivery.sales ? { leadNotificationSentAt: new Date() } : {}),
          ...(stage === 'capture' && delivery.visitor ? { acknowledgementSentAt: new Date() } : {}),
          ...(stage === 'confirmation' && delivery.visitor ? { confirmationSentAt: new Date() } : {}),
          lastEmailError: failures.length ? failures.join('; ') : null,
        },
      });
    } catch (error) {
      logger.error('Demo request email delivery status could not be recorded', { requestId, error });
    }
  }
}

export const demoRequestService = new DemoRequestService();
export { DemoRequestService };
