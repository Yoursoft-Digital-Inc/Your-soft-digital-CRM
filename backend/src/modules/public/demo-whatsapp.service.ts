import { withAdvisoryLock } from '../../common/utils/advisory-lock';
import { DemoRequest } from '@prisma/client';
import { config } from '../../config';
import { prisma } from '../../config/database';
import {
  normalizeWhatsAppAddress,
  whatsappService,
} from '../../common/services/whatsapp.service';
import { logger } from '../../common/utils/logger';

export type DemoWhatsAppKind = 'confirmation' | 'reminder-24h' | 'reminder-1h';

export type DemoWhatsAppDelivery = {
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

const formatMeetingTime = (request: DemoRequest): string => new Intl.DateTimeFormat('en-CA', {
  timeZone: request.timezone,
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short',
}).format(request.scheduledStart!);

const attemptedFieldByKind = {
  confirmation: 'whatsappConfirmationAttemptedAt',
  'reminder-24h': 'whatsappReminder24hAttemptedAt',
  'reminder-1h': 'whatsappReminder1hAttemptedAt',
} as const;

const sentFieldByKind = {
  confirmation: 'whatsappConfirmationSentAt',
  'reminder-24h': 'whatsappReminder24hSentAt',
  'reminder-1h': 'whatsappReminder1hSentAt',
} as const;

const contentSidFor = (kind: DemoWhatsAppKind): string | undefined => {
  if (kind === 'confirmation') return config.twilio.whatsappDemoContentSids.confirmation;
  if (kind === 'reminder-24h') return config.twilio.whatsappDemoContentSids.reminder24h;
  return config.twilio.whatsappDemoContentSids.reminder1h;
};

const contentVariablesFor = (
  request: DemoRequest,
): Record<string, string> => ({
  '1': request.firstName,
  '2': interestLabels[request.crmInterest] || 'CRM',
  '3': formatMeetingTime(request),
});

export class DemoWhatsAppService {
  isEligible(request: DemoRequest, kind: DemoWhatsAppKind): boolean {
    return Boolean(
      config.twilio.demoWhatsappEnabled
      && config.twilio.whatsappMessagingServiceSid
      && contentSidFor(kind)
      && request.whatsappConsent
      && request.whatsappConsentAt
      && !request.whatsappOptedOutAt
      && request.phone
      && normalizeWhatsAppAddress(request.phone),
    );
  }

  async sendNotification(
    request: DemoRequest,
    kind: DemoWhatsAppKind,
    now = new Date(),
  ): Promise<DemoWhatsAppDelivery> {
    if (!this.isEligible(request, kind) || !request.scheduledStart) {
      return { eligible: Boolean(request.whatsappConsent && request.phone), sent: false };
    }

    const attemptedField = attemptedFieldByKind[kind];
    const sentField = sentFieldByKind[kind];
    const retryBefore = new Date(now.getTime() - RETRY_AFTER_MS);
    const claim = await prisma.demoRequest.updateMany({
      where: {
        id: request.id,
        whatsappConsent: true,
        whatsappOptedOutAt: null,
        [sentField]: null,
        OR: [
          { [attemptedField]: null },
          { [attemptedField]: { lte: retryBefore } },
        ],
      },
      data: { [attemptedField]: now },
    });

    if (claim.count !== 1) {
      return {
        eligible: true,
        sent: Boolean(request[sentField]),
        status: request.lastWhatsappStatus || undefined,
      };
    }

    const delivery = await whatsappService.sendTemplate({
      to: request.phone!,
      contentSid: contentSidFor(kind)!,
      contentVariables: contentVariablesFor(request),
      messagingServiceSid: config.twilio.whatsappMessagingServiceSid,
      statusCallback: config.twilio.whatsappStatusCallbackUrl
        || `${config.demo.apiUrl}/api/v1/public/twilio/whatsapp/status`,
    });

    await prisma.demoRequest.update({
      where: { id: request.id },
      data: {
        lastWhatsappStatus: delivery.status || (delivery.sent ? 'accepted' : 'failed'),
        lastWhatsappStatusAt: now,
        lastWhatsappError: delivery.sent ? null : delivery.error || 'WhatsApp delivery failed',
        ...(delivery.sid ? { lastWhatsappMessageSid: delivery.sid } : {}),
        ...(delivery.sent ? { [sentField]: now } : {}),
      },
    });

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
    if (!config.twilio.demoWhatsappEnabled || !config.twilio.demoWhatsappRemindersEnabled) {
      return { checked: 0, confirmations: 0, reminders24h: 0, reminders1h: 0 };
    }

    const requests = await prisma.demoRequest.findMany({
      where: {
        status: 'SCHEDULED',
        whatsappConsent: true,
        whatsappOptedOutAt: null,
        phone: { not: null },
        scheduledStart: { gt: now },
      },
      orderBy: { scheduledStart: 'asc' },
      take: 100,
    });

    const result = { checked: requests.length, confirmations: 0, reminders24h: 0, reminders1h: 0 };
    for (const request of requests) {
      try {
        if (!request.whatsappConfirmationSentAt) {
          const delivery = await this.sendNotification(request, 'confirmation', now);
          if (delivery.sent) result.confirmations += 1;
          continue;
        }

        const untilMeeting = request.scheduledStart!.getTime() - now.getTime();
        if (untilMeeting <= HOUR_MS && !request.whatsappReminder1hSentAt) {
          const delivery = await this.sendNotification(request, 'reminder-1h', now);
          if (delivery.sent) result.reminders1h += 1;
          continue;
        }

        if (
          untilMeeting <= 24 * HOUR_MS
          && untilMeeting > 2 * HOUR_MS
          && !request.whatsappReminder24hSentAt
        ) {
          const delivery = await this.sendNotification(request, 'reminder-24h', now);
          if (delivery.sent) result.reminders24h += 1;
        }
      } catch (error) {
        logger.error('[DemoWhatsApp] Failed to process notification', {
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
      where: { lastWhatsappMessageSid: messageSid },
      data: {
        lastWhatsappStatus: status,
        lastWhatsappStatusAt: new Date(),
        lastWhatsappError: payload.ErrorCode
          ? `${payload.ErrorCode}${payload.ErrorMessage ? `: ${payload.ErrorMessage}` : ''}`
          : null,
      },
    });
  }

  async recordInbound(payload: TwilioInboundPayload): Promise<void> {
    const address = payload.From ? normalizeWhatsAppAddress(payload.From) : null;
    if (!address) return;

    const phone = address.replace(/^whatsapp:/, '');
    const bodyCommand = String(payload.Body || '').trim().toUpperCase();
    const inferredOptOutType = ['STOP', 'UNSUBSCRIBE', 'END', 'QUIT', 'CANCEL'].includes(bodyCommand)
      ? 'STOP'
      : ['START', 'UNSTOP', 'YES'].includes(bodyCommand)
        ? 'START'
        : '';
    const optOutType = String(payload.OptOutType || inferredOptOutType).trim().toUpperCase();
    const now = new Date();

    await prisma.demoRequest.updateMany({
      where: { phone },
      data: {
        lastWhatsappInboundAt: now,
        lastWhatsappInboundBody: String(payload.Body || '').slice(0, 1000),
        ...(optOutType === 'STOP' ? { whatsappOptedOutAt: now } : {}),
        ...(optOutType === 'START' ? { whatsappOptedOutAt: null } : {}),
      },
    });
  }
}

class DemoWhatsAppScheduler {
  private interval: ReturnType<typeof setInterval> | null = null;
  private processing = false;

  start(intervalMs = 60 * 1000): void {
    if (this.interval || !config.twilio.demoWhatsappEnabled) return;

    void this.run();
    this.interval = setInterval(() => void this.run(), intervalMs);
    logger.info('[DemoWhatsApp] Reminder scheduler started', { intervalMs });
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
      await withAdvisoryLock('demo-whatsapp-reminders', () => demoWhatsAppService.processDueNotifications(), { timeoutMs: 5 * 60 * 1000 });
    } catch (error) {
      logger.error('[DemoWhatsApp] Reminder scheduler failed', {
        error: error instanceof Error ? error.message : String(error),
      });
    } finally {
      this.processing = false;
    }
  }
}

export const demoWhatsAppService = new DemoWhatsAppService();
export const demoWhatsAppScheduler = new DemoWhatsAppScheduler();
