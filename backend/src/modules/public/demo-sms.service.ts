import { withAdvisoryLock } from '../../common/utils/advisory-lock';
import { DemoRequest, Prisma } from '@prisma/client';
import { config } from '../../config';
import { prisma } from '../../config/database';
import { normalizeSmsPhone, smsService } from '../../common/services/sms.service';
import { logger } from '../../common/utils/logger';

export type DemoSmsKind = 'confirmation' | 'reminder-24h' | 'reminder-1h';

export type DemoSmsDelivery = {
  eligible: boolean;
  sent: boolean;
  status?: string;
  error?: string;
};

type TwilioStatusPayload = {
  MessageSid?: string;
  SmsSid?: string;
  MessageStatus?: string;
  SmsStatus?: string;
  ErrorCode?: string;
  ErrorMessage?: string;
};

type TwilioInboundPayload = {
  MessageSid?: string;
  From?: string;
  Body?: string;
  OptOutType?: string;
};

const HOUR_MS = 60 * 60 * 1000;
const RETRY_AFTER_MS = 5 * 60 * 1000;
const interestLabels: Record<string, string> = {
  roofing: 'Roofing CRM',
  sales: 'Sales CRM',
  recruiter: 'Recruiter CRM',
  'not-sure': 'ZODO CRM',
};

const formatSmsMeetingTime = (request: DemoRequest): string => new Intl.DateTimeFormat('en-CA', {
  timeZone: request.timezone,
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short',
}).format(request.scheduledStart!);

const buildMessage = (request: DemoRequest, kind: DemoSmsKind): string => {
  const interest = interestLabels[request.crmInterest] || 'CRM';
  const meetingTime = formatSmsMeetingTime(request);

  if (kind === 'confirmation') {
    return `ZODO: Hi ${request.firstName}, your ${interest} demo is booked for ${meetingTime}. Details were emailed. Reply STOP to opt out.`;
  }

  if (kind === 'reminder-24h') {
    return `ZODO reminder: Your ${interest} demo is tomorrow at ${meetingTime}. Check email for meeting details. Reply STOP to opt out.`;
  }

  return `ZODO reminder: Your ${interest} demo starts in 1 hour. Check email for meeting details. Reply STOP to opt out.`;
};

const attemptedFieldByKind = {
  confirmation: 'smsConfirmationAttemptedAt',
  'reminder-24h': 'smsReminder24hAttemptedAt',
  'reminder-1h': 'smsReminder1hAttemptedAt',
} as const;

const sentFieldByKind = {
  confirmation: 'smsConfirmationSentAt',
  'reminder-24h': 'smsReminder24hSentAt',
  'reminder-1h': 'smsReminder1hSentAt',
} as const;

class DemoSmsService {
  isEligible(request: DemoRequest): boolean {
    return Boolean(
      config.twilio.demoSmsEnabled
      && config.twilio.messagingServiceSid
      && request.smsConsent
      && request.smsConsentAt
      && !request.smsOptedOutAt
      && request.phone
      && normalizeSmsPhone(request.phone),
    );
  }

  async sendNotification(
    request: DemoRequest,
    kind: DemoSmsKind,
    now = new Date(),
  ): Promise<DemoSmsDelivery> {
    if (!this.isEligible(request) || !request.scheduledStart) {
      return { eligible: Boolean(request.smsConsent && request.phone), sent: false };
    }

    const attemptedField = attemptedFieldByKind[kind];
    const sentField = sentFieldByKind[kind];
    const retryBefore = new Date(now.getTime() - RETRY_AFTER_MS);
    const where: Prisma.DemoRequestWhereInput = {
      id: request.id,
      smsConsent: true,
      smsOptedOutAt: null,
      [sentField]: null,
      OR: [
        { [attemptedField]: null },
        { [attemptedField]: { lte: retryBefore } },
      ],
    };

    const claim = await prisma.demoRequest.updateMany({
      where,
      data: { [attemptedField]: now },
    });

    if (claim.count !== 1) {
      return {
        eligible: true,
        sent: Boolean(request[sentField]),
        status: request.lastSmsStatus || undefined,
      };
    }

    const delivery = await smsService.sendSmsDetailed({
      to: request.phone!,
      message: buildMessage(request, kind),
      messagingServiceSid: config.twilio.messagingServiceSid,
      statusCallback: config.twilio.statusCallbackUrl
        || `${config.demo.apiUrl}/api/v1/public/twilio/messages/status`,
    });

    const updateData: Prisma.DemoRequestUpdateInput = {
      lastSmsStatus: delivery.status || (delivery.sent ? 'accepted' : 'failed'),
      lastSmsStatusAt: now,
      lastSmsError: delivery.sent ? null : delivery.error || 'SMS delivery failed',
      ...(delivery.sid ? { lastSmsMessageSid: delivery.sid } : {}),
      ...(delivery.sent ? { [sentField]: now } : {}),
    };
    await prisma.demoRequest.update({ where: { id: request.id }, data: updateData });

    return {
      eligible: true,
      sent: delivery.sent,
      status: delivery.status,
      error: delivery.error,
    };
  }

  async processDueNotifications(now = new Date()): Promise<{
    checked: number;
    confirmations: number;
    reminders24h: number;
    reminders1h: number;
  }> {
    if (!config.twilio.demoSmsEnabled || !config.twilio.demoSmsRemindersEnabled) {
      return { checked: 0, confirmations: 0, reminders24h: 0, reminders1h: 0 };
    }

    const requests = await prisma.demoRequest.findMany({
      where: {
        status: 'SCHEDULED',
        smsConsent: true,
        smsOptedOutAt: null,
        phone: { not: null },
        scheduledStart: {
          gt: now,
        },
      },
      orderBy: { scheduledStart: 'asc' },
      take: 100,
    });

    const result = { checked: requests.length, confirmations: 0, reminders24h: 0, reminders1h: 0 };
    for (const request of requests) {
      try {
        if (!request.smsConfirmationSentAt) {
          const delivery = await this.sendNotification(request, 'confirmation', now);
          if (delivery.sent) result.confirmations += 1;
          continue;
        }

        const untilMeeting = request.scheduledStart!.getTime() - now.getTime();
        if (untilMeeting <= HOUR_MS && !request.smsReminder1hSentAt) {
          const delivery = await this.sendNotification(request, 'reminder-1h', now);
          if (delivery.sent) result.reminders1h += 1;
          continue;
        }

        if (untilMeeting <= 24 * HOUR_MS && untilMeeting > 2 * HOUR_MS && !request.smsReminder24hSentAt) {
          const delivery = await this.sendNotification(request, 'reminder-24h', now);
          if (delivery.sent) result.reminders24h += 1;
        }
      } catch (error) {
        logger.error('[DemoSMS] Failed to process notification', {
          requestId: request.id,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    return result;
  }

  async recordStatus(payload: TwilioStatusPayload): Promise<void> {
    const messageSid = payload.MessageSid || payload.SmsSid;
    const status = payload.MessageStatus || payload.SmsStatus;
    if (!messageSid || !status) return;

    await prisma.demoRequest.updateMany({
      where: { lastSmsMessageSid: messageSid },
      data: {
        lastSmsStatus: status,
        lastSmsStatusAt: new Date(),
        lastSmsError: payload.ErrorCode
          ? `${payload.ErrorCode}${payload.ErrorMessage ? `: ${payload.ErrorMessage}` : ''}`
          : null,
      },
    });
  }

  async recordInbound(payload: TwilioInboundPayload): Promise<void> {
    const from = payload.From ? normalizeSmsPhone(payload.From) : null;
    if (!from) return;

    const bodyCommand = String(payload.Body || '').trim().toUpperCase();
    const inferredOptOutType = ['STOP', 'UNSUBSCRIBE', 'END', 'QUIT', 'CANCEL'].includes(bodyCommand)
      ? 'STOP'
      : ['START', 'UNSTOP', 'YES'].includes(bodyCommand)
        ? 'START'
        : '';
    const optOutType = String(payload.OptOutType || inferredOptOutType).trim().toUpperCase();
    const now = new Date();
    await prisma.demoRequest.updateMany({
      where: { phone: from },
      data: {
        lastSmsInboundAt: now,
        lastSmsInboundBody: String(payload.Body || '').slice(0, 1000),
        ...(optOutType === 'STOP' ? { smsOptedOutAt: now } : {}),
        ...(optOutType === 'START' ? { smsOptedOutAt: null } : {}),
      },
    });
  }
}

class DemoSmsScheduler {
  private interval: ReturnType<typeof setInterval> | null = null;
  private processing = false;

  start(intervalMs = 60 * 1000): void {
    if (this.interval || !config.twilio.demoSmsEnabled) return;

    void this.run();
    this.interval = setInterval(() => void this.run(), intervalMs);
    logger.info('[DemoSMS] Reminder scheduler started', { intervalMs });
  }

  stop(): void {
    if (!this.interval) return;
    clearInterval(this.interval);
    this.interval = null;
  }

  private async run(): Promise<void> {
    if (this.processing) return;
    this.processing = true;
    try {
      // One process sends each reminder even when several API processes run.
      await withAdvisoryLock('demo-sms-reminders', () => demoSmsService.processDueNotifications(), { timeoutMs: 5 * 60 * 1000 });
    } catch (error) {
      logger.error('[DemoSMS] Reminder scheduler failed', {
        error: error instanceof Error ? error.message : String(error),
      });
    } finally {
      this.processing = false;
    }
  }
}

export const demoSmsService = new DemoSmsService();
export const demoSmsScheduler = new DemoSmsScheduler();
export { DemoSmsService };
