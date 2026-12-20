import { escapeHtml } from '../../common/utils/escape-html';
import { InvoiceStatus } from '@prisma/client';
import { prisma } from '../../config/database';
import { tenantMailerService } from '../../common/services/tenant-mailer.service';
import { logger } from '../../common/utils/logger';
import { communicationLogService } from '../communication-logs/communication-log.service';
import { eventBus } from '../../common/events/event-bus';
import { withAdvisoryLock } from '../../common/utils/advisory-lock';

const DAY_MS = 24 * 60 * 60 * 1000;

class InvoiceReminderService {
  private checkInterval: ReturnType<typeof setInterval> | null = null;
  private readonly CHECK_INTERVAL_MS = 60 * 60 * 1000;

  start(): void {
    if (this.checkInterval) {
      return;
    }

    void this.runLocked();
    this.checkInterval = setInterval(() => {
      void this.runLocked();
    }, this.CHECK_INTERVAL_MS);

    logger.info('[InvoiceReminder] Reminder service started', {
      checkIntervalMs: this.CHECK_INTERVAL_MS,
    });
  }

  /** Only one API process runs the sweep at a time (Postgres advisory lock). */
  private async runLocked(): Promise<void> {
    try {
      await withAdvisoryLock('invoice-reminder-sweep', () => this.processDueReminders());
    } catch (error) {
      logger.error('[InvoiceReminder] Sweep failed', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  stop(): void {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
  }

  /**
   * Sent invoices with money still owing whose due date has passed become
   * OVERDUE on the server, so lists, reports and the overdue automation all
   * see it (it used to exist only as an on-screen label).
   */
  async markOverdueInvoices(now: Date = new Date()): Promise<number> {
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);

    const candidates = await prisma.invoice.findMany({
      where: {
        dueDate: { lt: todayStart },
        status: { in: [InvoiceStatus.SENT, InvoiceStatus.VIEWED, InvoiceStatus.PARTIALLY_PAID] },
        amountDue: { gt: 0 },
      },
      select: { id: true, tenantId: true, invoiceNumber: true, status: true, clientId: true },
      take: 500,
    });

    let marked = 0;
    for (const invoice of candidates) {
      try {
        // Conditional update: a payment recorded meanwhile wins.
        const result = await prisma.invoice.updateMany({
          where: { id: invoice.id, status: invoice.status, amountDue: { gt: 0 } },
          data: { status: InvoiceStatus.OVERDUE },
        });
        if (result.count === 0) continue;
        marked += 1;
        eventBus.emit('invoice.statusChanged', {
          tenantId: invoice.tenantId,
          invoiceId: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
          oldStatus: invoice.status,
          newStatus: InvoiceStatus.OVERDUE,
          clientId: invoice.clientId || undefined,
        });
      } catch (error) {
        logger.error('[InvoiceReminder] Failed to mark invoice overdue', {
          invoiceId: invoice.id,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
    return marked;
  }

  private async processDueReminders(): Promise<void> {
    try {
      await this.markOverdueInvoices();
    } catch (error) {
      logger.error('[InvoiceReminder] Overdue sweep failed', {
        error: error instanceof Error ? error.message : String(error),
      });
    }

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const dueThrough = new Date(todayStart.getTime() + (2 * DAY_MS) + (DAY_MS - 1));

    const invoices = await prisma.invoice.findMany({
      where: {
        sentAt: { not: null },
        dueDate: {
          gte: todayStart,
          lte: dueThrough,
        },
        status: {
          in: [InvoiceStatus.SENT, InvoiceStatus.VIEWED, InvoiceStatus.PARTIALLY_PAID, InvoiceStatus.OVERDUE],
        },
        amountDue: {
          gt: 0,
        },
      },
      select: {
        id: true,
        tenantId: true,
        invoiceNumber: true,
        dueDate: true,
        currency: true,
        total: true,
        amountDue: true,
        client: {
          select: {
            id: true,
            clientName: true,
            primaryEmail: true,
          },
        },
      },
    });

    for (const invoice of invoices) {
      try {
        await this.processOneInvoice(invoice, todayStart);
      } catch (error) {
        logger.error('[InvoiceReminder] Failed to process invoice reminder', {
          invoiceId: invoice.id,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }

  private async processOneInvoice(
    invoice: {
      id: string;
      tenantId: string;
      invoiceNumber: string;
      dueDate: Date;
      currency: string;
      total: unknown;
      amountDue: unknown;
      client: {
        id: string;
        clientName: string;
        primaryEmail: string | null;
      };
    },
    todayStart: Date,
  ): Promise<void> {
    const recipientEmail = String(invoice.client?.primaryEmail || '').trim();
    if (!recipientEmail) {
      return;
    }

    const dueDateStart = new Date(invoice.dueDate);
    dueDateStart.setHours(0, 0, 0, 0);
    const daysUntilDue = Math.round((dueDateStart.getTime() - todayStart.getTime()) / DAY_MS);
    if (daysUntilDue < 0 || daysUntilDue > 2) {
      return;
    }

    const subject = `Reminder: Invoice ${invoice.invoiceNumber} is due ${daysUntilDue === 0 ? 'today' : `in ${daysUntilDue} day${daysUntilDue === 1 ? '' : 's'}`}`;
    const marker = `invoice-reminder:${invoice.id}:day-${daysUntilDue}`;

    const alreadySentToday = await prisma.communicationLog.findFirst({
      where: {
        tenantId: invoice.tenantId,
        type: 'EMAIL',
        direction: 'OUTBOUND',
        to: recipientEmail,
        subject,
        content: {
          contains: marker,
        },
        createdAt: {
          gte: todayStart,
        },
      },
      select: { id: true },
    });

    if (alreadySentToday) {
      return;
    }

    const dueDateLabel = invoice.dueDate.toLocaleDateString();
    const clientName = invoice.client.clientName || 'Customer';
    const amountDue = new Intl.NumberFormat('en-CA', {
      style: 'currency',
      currency: invoice.currency || 'CAD',
    }).format(Number(invoice.amountDue || 0));

    const html = `
      <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#0F172A;line-height:1.6;">
        <h2 style="margin:0 0 12px;">Hi ${escapeHtml(clientName)},</h2>
        <p style="margin:0 0 12px;">
          This is a friendly reminder that invoice <strong>${escapeHtml(invoice.invoiceNumber)}</strong> is due
          <strong>${daysUntilDue === 0 ? 'today' : `in ${daysUntilDue} day${daysUntilDue === 1 ? '' : 's'}`}</strong>.
        </p>
        <p style="margin:0 0 12px;">
          Due date: <strong>${escapeHtml(dueDateLabel)}</strong><br />
          Amount due: <strong>${escapeHtml(amountDue)}</strong>
        </p>
        <p style="margin:0;">
          If you have already arranged payment, thank you and please disregard this reminder.
        </p>
      </div>
    `;

    const text = [
      `Hi ${clientName},`,
      '',
      `This is a friendly reminder that invoice ${invoice.invoiceNumber} is due ${daysUntilDue === 0 ? 'today' : `in ${daysUntilDue} day${daysUntilDue === 1 ? '' : 's'}`}.`,
      `Due date: ${dueDateLabel}`,
      `Amount due: ${amountDue}`,
      '',
      'If you have already arranged payment, thank you and please disregard this reminder.',
    ].join('\n');

    const delivery = await tenantMailerService.sendPrivilegedTenantEmail({
      tenantId: invoice.tenantId,
      to: recipientEmail,
      subject,
      html,
      text,
    });

    if (!delivery.sent) {
      logger.warn('[InvoiceReminder] Reminder email delivery failed', {
        invoiceId: invoice.id,
        recipientEmail,
        error: delivery.error,
      });
      return;
    }

    await communicationLogService.createSafe({
      tenantId: invoice.tenantId,
      leadId: null,
      type: 'EMAIL',
      direction: 'OUTBOUND',
      subject,
      content: `${marker} Reminder sent for invoice ${invoice.invoiceNumber} due on ${dueDateLabel}.`,
      to: recipientEmail,
    });
  }
}

export const invoiceReminderService = new InvoiceReminderService();
