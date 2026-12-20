import { escapeHtml } from '../../common/utils/escape-html';
import { prisma } from '../../config/database';
import { logger } from '../../common/utils/logger';
import { tenantMailerService } from '../../common/services/tenant-mailer.service';
import { smsService } from '../../common/services/sms.service';
import { communicationLogService } from '../communication-logs/communication-log.service';
import { CommunicationType, ScheduledJob } from '@prisma/client';
import { scheduledJobService } from '../../common/services/scheduled-job.service';

const APP_BASE_URL = process.env.APP_BASE_URL || process.env.FRONTEND_URL || '';

// ============================================================================
// PROPOSAL REMINDER SERVICE — Stage 4, Automation 7
//
// Schedules automated reminder emails + SMS at Day 3, 7, 14, 25 after send.
// Stops if proposal is accepted, declined, or expired.
//
// Each reminder is a ScheduledJob row (see scheduled-job.service.ts), so the
// sequence survives restarts and deploys and is sent once even when several
// API processes are running.
// ============================================================================

const DAY_MS = 24 * 60 * 60 * 1000;
export const PROPOSAL_REMINDER_JOB = 'proposal.reminder';
const STOP_STATUSES = ['ACCEPTED', 'DECLINED', 'EXPIRED'];

interface ScheduledReminder {
    tenantId: string;
    proposalId: string;
    leadId: string;
    senderUserId?: string;
    leadName: string;
    leadEmail?: string;
    leadPhone?: string;
    proposalLink: string;
    sentAt: Date;
}

interface ReminderSchedule {
    day: number;
    message: string;
    subject: string;
}

const REMINDER_SCHEDULE: ReminderSchedule[] = [
    { day: 3, message: 'Just checking in on the proposal we sent.', subject: 'Following Up on Your Roofing Proposal' },
    { day: 7, message: 'Your proposal expires in 23 days.', subject: 'Your Roofing Proposal – Expiring Soon' },
    { day: 14, message: 'Quick reminder about your roofing proposal.', subject: 'Reminder: Your Roofing Proposal Awaits' },
    { day: 25, message: 'Last chance — proposal expires in 5 days.', subject: 'Last Chance – Proposal Expiring in 5 Days' },
];

class ProposalReminderService {
    private initialized = false;

    initialize(): void {
        if (this.initialized) return;
        this.initialized = true;
        scheduledJobService.registerHandler(PROPOSAL_REMINDER_JOB, (job) => this.handleJob(job));
        logger.info('[ProposalReminder] Reminder job handler registered', {
            schedulePoints: REMINDER_SCHEDULE.map(r => `Day ${r.day}`),
        });
    }

    /**
     * Schedule reminders for a newly sent proposal (replaces any pending
     * sequence for the same proposal). Never throws.
     */
    async scheduleReminders(data: ScheduledReminder): Promise<void> {
        try {
            await scheduledJobService.cancelPending(data.tenantId, [PROPOSAL_REMINDER_JOB], 'proposalId', data.proposalId);
            await scheduledJobService.enqueueMany(REMINDER_SCHEDULE.map((schedule) => ({
                tenantId: data.tenantId,
                type: PROPOSAL_REMINDER_JOB,
                runAt: new Date(data.sentAt.getTime() + schedule.day * DAY_MS),
                payload: {
                    ...JSON.parse(JSON.stringify(data)),
                    sentAt: data.sentAt.toISOString(),
                    day: schedule.day,
                },
            })));
            logger.info('[ProposalReminder] Reminders scheduled', {
                proposalId: data.proposalId,
                leadName: data.leadName,
                sentAt: data.sentAt.toISOString(),
            });
        } catch (err: any) {
            logger.error('[ProposalReminder] Failed to schedule reminders', { proposalId: data.proposalId, error: err?.message });
        }
    }

    /**
     * Cancel reminders for a proposal (e.g., on acceptance/decline). Never throws.
     */
    async cancelReminders(tenantId: string, proposalId: string): Promise<void> {
        try {
            await scheduledJobService.cancelPending(tenantId, [PROPOSAL_REMINDER_JOB], 'proposalId', proposalId);
            logger.info('[ProposalReminder] Reminders cancelled', { proposalId });
        } catch (err: any) {
            logger.error('[ProposalReminder] Failed to cancel reminders', { proposalId, error: err?.message });
        }
    }

    async handleJob(job: ScheduledJob, now: Date = new Date()): Promise<void> {
        const payload = job.payload as unknown as Omit<ScheduledReminder, 'sentAt'> & { sentAt: string; day: number };
        const schedule = REMINDER_SCHEDULE.find((entry) => entry.day === Number(payload.day));
        if (!schedule) return;

        // Check if proposal is still in a state that needs reminders
        const proposal = await (prisma as any).proposal.findFirst({
            where: { id: payload.proposalId, tenantId: job.tenantId },
            select: { status: true },
        });
        if (!proposal || STOP_STATUSES.includes(proposal.status)) return;

        // Same window as before: only send on the reminder's own day.
        const sentAt = new Date(payload.sentAt);
        const dueAt = sentAt.getTime() + schedule.day * DAY_MS;
        if (now.getTime() >= dueAt + DAY_MS) {
            logger.info('[ProposalReminder] Skipping stale reminder', { proposalId: payload.proposalId, day: schedule.day });
            return;
        }

        await this.sendReminder({ ...payload, tenantId: job.tenantId, sentAt }, schedule);
    }

    private async sendReminder(reminder: ScheduledReminder, schedule: ReminderSchedule): Promise<void> {
        const firstName = reminder.leadName.split(' ')[0];
        const proposalUrl = `${APP_BASE_URL}${reminder.proposalLink}`;

        logger.info('[ProposalReminder] Sending reminder', {
            proposalId: reminder.proposalId,
            day: schedule.day,
            leadName: reminder.leadName,
        });

        // Send email reminder
        if (reminder.leadEmail) {
            const html = this.buildReminderEmailHtml({
                firstName,
                message: schedule.message,
                proposalLink: proposalUrl,
            });

            const delivery = await tenantMailerService.sendTenantEmail({
                tenantId: reminder.tenantId,
                preferredUserId: reminder.senderUserId,
                to: reminder.leadEmail,
                subject: schedule.subject,
                html,
            });
            if (!delivery.sent) {
                logger.warn('[ProposalReminder] Email reminder delivery failed', {
                    proposalId: reminder.proposalId,
                    leadEmail: reminder.leadEmail,
                    error: delivery.error,
                });
                // Throwing lets the queue retry with backoff.
                throw new Error(delivery.error || `Proposal reminder email for day ${schedule.day} was not sent`);
            }

            await communicationLogService.createSafe({
                tenantId: reminder.tenantId,
                leadId: reminder.leadId,
                type: 'EMAIL',
                direction: 'OUTBOUND',
                subject: schedule.subject,
                content: `Reminder (Day ${schedule.day}): ${schedule.message}`,
                to: reminder.leadEmail,
            });
        }

        // Send SMS reminder
        if (reminder.leadPhone) {
            const smsMessage = `Hi ${firstName}, ${schedule.message} View your proposal: ${proposalUrl}`;

            try {
                await smsService.sendSms({
                    to: reminder.leadPhone,
                    message: smsMessage,
                    tenantId: reminder.tenantId,
                });

                await communicationLogService.createSafe({
                    tenantId: reminder.tenantId,
                    leadId: reminder.leadId,
                    type: 'SMS' as CommunicationType,
                    direction: 'OUTBOUND',
                    subject: `Proposal Reminder Day ${schedule.day}`,
                    content: smsMessage,
                    to: reminder.leadPhone,
                });
            } catch (err) {
                // The email already went out; retrying the job would send it again.
                if (reminder.leadEmail) {
                    logger.warn('[ProposalReminder] SMS reminder failed', { proposalId: reminder.proposalId, error: (err as Error)?.message });
                } else {
                    throw err;
                }
            }
        }
    }

    private buildReminderEmailHtml(opts: {
        firstName: string;
        message: string;
        proposalLink: string;
    }): string {
        return `
<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;font-family:'Segoe UI',Tahoma,Geneva,Verdana,sans-serif;background-color:#f4f7fa;">
    <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 4px 20px rgba(0,0,0,0.08);">
        <div style="background:linear-gradient(135deg,#1a1a2e 0%,#16213e 100%);padding:28px 40px;text-align:center;">
            <h1 style="color:#ffffff;margin:0;font-size:20px;font-weight:600;">ZODO Roofing</h1>
        </div>
        <div style="padding:36px 40px;">
            <h2 style="color:#1e293b;font-size:18px;margin:0 0 16px;">Hi ${escapeHtml(opts.firstName)},</h2>
            <p style="color:#475569;font-size:15px;line-height:1.7;margin:0 0 24px;">
                ${escapeHtml(opts.message)}
            </p>
            <div style="text-align:center;margin:0 0 24px;">
                <a href="${escapeHtml(opts.proposalLink)}" style="display:inline-block;background:linear-gradient(135deg,#3b82f6 0%,#2563eb 100%);color:#ffffff;text-decoration:none;padding:12px 36px;border-radius:8px;font-size:15px;font-weight:600;">
                    View Your Proposal
                </a>
            </div>
            <p style="color:#94a3b8;font-size:12px;text-align:center;">
                If you have any questions, simply reply to this email.
            </p>
        </div>
        <div style="background:#f8fafc;padding:16px 40px;text-align:center;border-top:1px solid #e2e8f0;">
            <p style="color:#94a3b8;font-size:11px;margin:0;">© ${new Date().getFullYear()} ZODO Roofing</p>
        </div>
    </div>
</body>
</html>`.trim();
    }
}

export const proposalReminderService = new ProposalReminderService();
