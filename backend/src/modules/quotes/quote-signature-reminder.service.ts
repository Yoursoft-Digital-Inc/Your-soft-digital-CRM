import { escapeHtml } from '../../common/utils/escape-html';
import { prisma } from '../../config/database';
import { logger } from '../../common/utils/logger';
import { ScheduledJob } from '@prisma/client';
import { tenantMailerService } from '../../common/services/tenant-mailer.service';
import { scheduledJobService } from '../../common/services/scheduled-job.service';

interface ScheduledReminder {
    tenantId: string;
    quoteId: string;
    senderUserId?: string;
    recipientName: string;
    recipientEmail: string;
    publicLink: string;
    sentAt: Date;
}

interface ReminderSchedule {
    day: number;
    subject: string;
    message: string;
}

const REMINDER_SCHEDULE: ReminderSchedule[] = [
    { day: 3, subject: 'Quick reminder to review and sign your estimate', message: 'Just checking in on the estimate we sent over.' },
    { day: 7, subject: 'Your roofing estimate is still waiting for signature', message: 'Your estimate is still open and ready whenever you are.' },
    { day: 14, subject: 'Friendly follow-up on your roofing estimate', message: 'We wanted to make sure the estimate did not get buried in your inbox.' },
];

const DAY_MS = 24 * 60 * 60 * 1000;
export const QUOTE_SIGNATURE_REMINDER_JOB = 'quote.signature_reminder';
const STOP_STATUSES = ['SIGNED', 'ACCEPTED', 'REJECTED', 'EXPIRED'];

interface QuoteReminderPayload {
    tenantId: string;
    quoteId: string;
    day: number;
    senderUserId?: string;
    recipientName: string;
    recipientEmail: string;
    publicLink: string;
    sentAt: string;
}

/**
 * Quote signature reminders (day 3, 7 and 14 after sending) are stored as
 * ScheduledJob rows, one per reminder, so they survive restarts and are sent
 * once even with several API processes. A reminder is skipped when the quote
 * has been signed, accepted, rejected or has expired by the time it is due.
 */
class QuoteSignatureReminderService {
    private initialized = false;

    initialize() {
        if (this.initialized) return;
        this.initialized = true;
        scheduledJobService.registerHandler(QUOTE_SIGNATURE_REMINDER_JOB, (job) => this.handleJob(job));
        logger.info('[QuoteReminder] Reminder job handler registered', { schedulePoints: REMINDER_SCHEDULE.map((r) => `Day ${r.day}`) });
    }

    /** Replaces any pending reminders for the quote with a fresh sequence. Never throws. */
    async scheduleReminder(data: ScheduledReminder): Promise<void> {
        try {
            await scheduledJobService.cancelPending(data.tenantId, [QUOTE_SIGNATURE_REMINDER_JOB], 'quoteId', data.quoteId);
            await scheduledJobService.enqueueMany(REMINDER_SCHEDULE.map((schedule) => ({
                tenantId: data.tenantId,
                type: QUOTE_SIGNATURE_REMINDER_JOB,
                runAt: new Date(data.sentAt.getTime() + schedule.day * DAY_MS),
                payload: {
                    tenantId: data.tenantId,
                    quoteId: data.quoteId,
                    day: schedule.day,
                    ...(data.senderUserId ? { senderUserId: data.senderUserId } : {}),
                    recipientName: data.recipientName,
                    recipientEmail: data.recipientEmail,
                    publicLink: data.publicLink,
                    sentAt: data.sentAt.toISOString(),
                },
            })));
        } catch (error) {
            logger.error('[QuoteReminder] Failed to schedule reminders', { quoteId: data.quoteId, error: error instanceof Error ? error.message : String(error) });
        }
    }

    /** Cancels the quote's pending reminders. Never throws. */
    async cancelReminder(tenantId: string, quoteId: string): Promise<void> {
        try {
            await scheduledJobService.cancelPending(tenantId, [QUOTE_SIGNATURE_REMINDER_JOB], 'quoteId', quoteId);
        } catch (error) {
            logger.error('[QuoteReminder] Failed to cancel reminders', { quoteId, error: error instanceof Error ? error.message : String(error) });
        }
    }

    async handleJob(job: ScheduledJob, now: Date = new Date()): Promise<void> {
        const reminder = job.payload as unknown as QuoteReminderPayload;
        const schedule = REMINDER_SCHEDULE.find((entry) => entry.day === Number(reminder.day));
        if (!schedule) return;

        const quote = await prisma.quote.findFirst({
            where: { id: reminder.quoteId, tenantId: job.tenantId },
            select: { status: true },
        });
        if (!quote || STOP_STATUSES.includes(String(quote.status))) return;

        // Same window as before: a reminder is only sent on its own day, so a
        // long outage does not fire several stale reminders at once.
        const dueAt = new Date(reminder.sentAt).getTime() + schedule.day * DAY_MS;
        if (now.getTime() >= dueAt + DAY_MS) {
            logger.info('[QuoteReminder] Skipping stale reminder', { quoteId: reminder.quoteId, day: schedule.day });
            return;
        }

        const delivery = await tenantMailerService.sendTenantEmail({
            tenantId: job.tenantId,
            preferredUserId: reminder.senderUserId,
            to: reminder.recipientEmail,
            subject: schedule.subject,
            html: `
<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#F8FAFC;padding:24px;">
  <div style="max-width:640px;margin:0 auto;background:#fff;border:1px solid #E2E8F0;border-radius:12px;padding:32px;">
    <h2 style="margin:0 0 12px;font-size:20px;color:#0F172A;">Hi ${escapeHtml(reminder.recipientName)},</h2>
    <p style="margin:0 0 16px;font-size:14px;color:#475569;line-height:1.6;">${escapeHtml(schedule.message)}</p>
    <p style="margin:0 0 24px;font-size:14px;color:#475569;line-height:1.6;">You can open the estimate and sign it online using the secure link below.</p>
    <a href="${escapeHtml(reminder.publicLink)}" style="display:inline-block;background:#0891B2;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-size:14px;font-weight:600;">Review &amp; Sign Estimate</a>
  </div>
</div>`,
            text: `${schedule.message} Review and sign your estimate here: ${reminder.publicLink}`,
        });
        if (!delivery.sent) {
            // Throwing lets the queue retry with backoff.
            throw new Error(delivery.error || `Quote reminder email for day ${schedule.day} was not sent`);
        }
    }
}

export const quoteSignatureReminderService = new QuoteSignatureReminderService();
