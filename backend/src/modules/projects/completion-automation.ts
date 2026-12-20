import { prisma } from '../../config/database';
import { logger } from '../../common/utils/logger';
import { tasksService } from '../tasks/tasks.service';
import { calendarService } from '../calendar/calendar.service';
import { tenantSlot } from '../../common/utils/tenant-time';

// ============================================================================
// Job completion side effects, shared by the stage path (Kanban → Completed)
// and the status path (PATCH /projects/:id/status COMPLETED).
//
//  - claimCompletionAutomation: the one-off completion work (review tasks,
//    follow-up events, notifications) runs once per job, however many times
//    the job re-enters Completed or by which path.
//  - ensurePaymentFollowUp: while any invoice on the job has a balance due,
//    one open "Collect final payment" task and one "Payment follow-up"
//    calendar event exist.
//  - closePaymentFollowUps: once nothing is owed, the open payment tasks
//    are completed.
// ============================================================================

const PAYMENT_TASK_TITLE = /payment/i;
const OPEN_TASK_STATUSES = ['TODO', 'PENDING', 'IN_PROGRESS', 'REVIEW', 'BLOCKED'] as const;

/** Marks the job's completion automation as done; true only for the first caller. */
export async function claimCompletionAutomation(tenantId: string, projectId: string): Promise<boolean> {
    const stamp = new Date().toISOString();
    const claimed = await prisma.$executeRaw`
        UPDATE "Project"
        SET "customFields" = COALESCE("customFields", '{}'::jsonb) || jsonb_build_object('completionAutomationAt', ${stamp}::text)
        WHERE "id" = ${projectId} AND "tenantId" = ${tenantId}
          AND NOT (COALESCE("customFields", '{}'::jsonb) ? 'completionAutomationAt')`;
    return Number(claimed) > 0;
}

/** Invoices on the job that still have money owed (drafts included). */
export async function unpaidProjectInvoices(tenantId: string, projectId: string) {
    return prisma.invoice.findMany({
        where: {
            tenantId,
            projectId,
            status: { notIn: ['PAID', 'CANCELLED', 'REFUNDED'] },
            amountDue: { gt: 0 },
        },
        select: { id: true, invoiceNumber: true, amountDue: true, currency: true },
        orderBy: { createdAt: 'desc' },
    });
}

export function paymentFollowUpEventTitle(projectName: string): string {
    return `💳 Payment follow-up: ${projectName}`;
}

export async function ensurePaymentFollowUp(opts: {
    tenantId: string;
    projectId: string;
    projectName: string;
    clientId?: string | null;
    assignedToId?: string | null;
}): Promise<{ taskCreated: boolean; eventCreated: boolean }> {
    const unpaid = await unpaidProjectInvoices(opts.tenantId, opts.projectId);
    if (unpaid.length === 0) return { taskCreated: false, eventCreated: false };

    const invoiceLabel = unpaid.map((invoice) => invoice.invoiceNumber).join(', ');
    let taskCreated = false;
    let eventCreated = false;

    const openTasks = await prisma.task.findMany({
        where: { tenantId: opts.tenantId, projectId: opts.projectId, status: { in: [...OPEN_TASK_STATUSES] } },
        select: { id: true, title: true },
    });
    if (!openTasks.some((task) => PAYMENT_TASK_TITLE.test(task.title))) {
        const due = await tenantSlot(opts.tenantId, 14, 9);
        await tasksService.create(opts.tenantId, {
            title: `Collect final payment – ${opts.projectName}`,
            description: `The job is complete but ${invoiceLabel} still has a balance due. Follow up until it is paid.`,
            priority: 'HIGH',
            dueDate: due.toISOString(),
            projectId: opts.projectId,
            ...(opts.clientId && { clientId: opts.clientId }),
            ...(opts.assignedToId && { assignedToId: opts.assignedToId }),
        } as any);
        taskCreated = true;
    }

    const title = paymentFollowUpEventTitle(opts.projectName);
    const existingEvent = await prisma.calendarEvent.findFirst({
        where: { tenantId: opts.tenantId, category: 'PAYMENT', title },
        select: { id: true },
    });
    if (!existingEvent) {
        const start = await tenantSlot(opts.tenantId, 14, 10);
        await calendarService.create(opts.tenantId, {
            title,
            description: `Follow up on ${invoiceLabel} for completed project "${opts.projectName}".\n\nChecklist:\n1. Confirm invoice received\n2. Address any questions\n3. Confirm payment timeline`,
            eventType: 'REMINDER',
            startTime: start.toISOString(),
            endTime: new Date(start.getTime() + 30 * 60000).toISOString(),
            priority: 'HIGH',
            category: 'PAYMENT',
            notes: `Invoice: ${invoiceLabel}`,
            ...(opts.clientId && { clientId: opts.clientId }),
        } as any, opts.assignedToId || undefined);
        eventCreated = true;
    }

    logger.info('[Completion] Payment follow-up ensured', { projectId: opts.projectId, taskCreated, eventCreated });
    return { taskCreated, eventCreated };
}

/** Nothing owed on the job any more: complete its open payment tasks. */
export async function closePaymentFollowUps(tenantId: string, projectId: string): Promise<number> {
    if ((await unpaidProjectInvoices(tenantId, projectId)).length > 0) return 0;
    const openTasks = await prisma.task.findMany({
        where: { tenantId, projectId, status: { in: [...OPEN_TASK_STATUSES] } },
        select: { id: true, title: true },
    });
    // Before the job is completed its final invoice may not exist yet, so a
    // paid deposit only closes deposit tasks, not "Final payment collection".
    const project = await prisma.project.findFirst({ where: { id: projectId, tenantId }, select: { status: true } });
    const finalBilled = project?.status === 'COMPLETED';
    const ids = openTasks
        .filter((task) => /deposit/i.test(task.title) || (finalBilled && PAYMENT_TASK_TITLE.test(task.title)))
        .map((task) => task.id);
    if (ids.length === 0) return 0;
    const result = await prisma.task.updateMany({
        where: { tenantId, id: { in: ids } },
        data: { status: 'COMPLETED', completedAt: new Date() },
    });
    return result.count;
}
