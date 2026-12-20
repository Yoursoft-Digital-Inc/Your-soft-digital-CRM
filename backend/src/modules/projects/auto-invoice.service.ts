import { prisma } from '../../config/database';
import { logger } from '../../common/utils/logger';
import { invoicesService } from '../invoices/invoices.service';
import { activityLogger } from '../../common/services/activity-logger.service';
import { generateTenantInvoiceNumber, getTenantInvoiceDefaults, normalizeCurrency } from '../invoices/invoice-defaults';
import { isAutoBuiltDraft } from './live-invoice-sync.service';

// ============================================================================
// AUTO-INVOICE ENGINE — Stage 6
//
// Creates invoices automatically based on project Kanban stage transitions:
// deposit (tenant's Default Deposit %) + progress (33%) + final (whatever is
// still unbilled). Every call is idempotent per project and never bills more
// than the contract: the auto-built 100% job draft is replaced by the first
// milestone invoice, and the final invoice only covers the remaining balance.
// ============================================================================

type MilestoneKind = 'DEPOSIT' | 'PROGRESS' | 'FINAL';

const MILESTONE_LABEL: Record<MilestoneKind, string> = {
    DEPOSIT: 'Deposit',
    PROGRESS: 'Progress Payment',
    FINAL: 'Final Payment',
};

export interface MilestoneOptions {
    tenantId: string;
    projectId: string;
    projectName: string;
    clientId: string;
    contractValue: number;
}

function roundMoney(value: number): number {
    return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}

export class AutoInvoiceService {

    // ── Invoice #1: Deposit on CONTRACT_SIGNED / proposal acceptance ────

    async createDepositInvoice(opts: MilestoneOptions): Promise<void> {
        await this.createMilestoneInvoice('DEPOSIT', opts);
    }

    // ── Invoice #2: Progress (33%) on MATERIALS_DELIVERED ───────────────

    async createProgressInvoice(opts: MilestoneOptions): Promise<void> {
        await this.createMilestoneInvoice('PROGRESS', opts);
    }

    // ── Invoice #3: Final (remaining balance) on COMPLETED ──────────────

    async createFinalInvoice(opts: MilestoneOptions): Promise<void> {
        await this.createMilestoneInvoice('FINAL', opts);
    }

    /**
     * Works out the pre-tax contract base and the tax rate for a job:
     * a linked quote's (subtotal - discount) and its rate, otherwise the
     * contract value with the tenant's configured sales tax.
     */
    private async getBillingContext(tenantId: string, projectId: string, fallbackContractValue: number) {
        const defaults = await getTenantInvoiceDefaults(tenantId);
        const project = await prisma.project.findFirst({
            where: { id: projectId, tenantId },
            select: {
                contractValue: true,
                quoteId: true,
                quote: { select: { subtotal: true, discountAmount: true, taxRate: true, taxAmount: true, currency: true } },
                invoices: {
                    select: {
                        id: true, status: true, notes: true, total: true, amountPaid: true,
                        items: { select: { description: true } },
                    },
                },
            },
        });

        const quote = project?.quote;
        let base: number;
        let taxRate: number;
        if (quote && Number(quote.subtotal) > 0) {
            base = Number(quote.subtotal) - Number(quote.discountAmount || 0);
            taxRate = quote.taxRate ? Number(quote.taxRate) : base > 0 ? (Number(quote.taxAmount || 0) / base) * 100 : 0;
        } else {
            base = Number(project?.contractValue || 0) > 0 ? Number(project?.contractValue) : fallbackContractValue;
            taxRate = defaults.taxRate;
        }
        base = roundMoney(Math.max(base, 0));
        const grandTotal = roundMoney(base * (1 + taxRate / 100));

        return {
            defaults,
            quoteId: project?.quoteId || null,
            currency: normalizeCurrency(quote?.currency || defaults.currency, defaults.currency),
            base,
            taxRate,
            grandTotal,
            invoices: project?.invoices || [],
        };
    }

    private async createMilestoneInvoice(kind: MilestoneKind, opts: MilestoneOptions): Promise<void> {
        const label = MILESTONE_LABEL[kind];
        try {
            const ctx = await this.getBillingContext(opts.tenantId, opts.projectId, opts.contractValue);
            if (ctx.base <= 0) return;

            const isLive = (invoice: { status: unknown }) => !['CANCELLED', 'VOID'].includes(String(invoice.status));

            // Idempotent: one invoice of each kind per job, however many
            // times the job enters the stage or the trigger fires.
            const alreadyBilled = ctx.invoices.some((invoice) =>
                isLive(invoice) && invoice.items.some((item) => item.description.startsWith(`${label} (`)));
            if (alreadyBilled) {
                logger.info(`[AutoInvoice] ${label} invoice already exists, skipping`, { projectId: opts.projectId });
                return;
            }

            // The auto-built 100% draft is a running estimate of the whole job.
            const autoDrafts = ctx.invoices.filter((invoice) => isAutoBuiltDraft(invoice));
            const issued = ctx.invoices.filter((invoice) => isLive(invoice) && !autoDrafts.includes(invoice));
            const billedTotal = roundMoney(issued.reduce((sum, invoice) => sum + Number(invoice.total || 0), 0));

            if (kind === 'FINAL' && issued.length === 0 && autoDrafts.length > 0) {
                // No milestone invoice was ever issued: the full job draft
                // already covers the job, so a final invoice would double-bill.
                logger.info('[AutoInvoice] Job is already covered by its auto-built invoice draft', { projectId: opts.projectId });
                return;
            }

            const remainingTotal = roundMoney(ctx.grandTotal - billedTotal);
            let percent: number;
            if (kind === 'DEPOSIT') percent = ctx.defaults.depositPercent;
            else if (kind === 'PROGRESS') percent = 33;
            else percent = ctx.grandTotal > 0 ? (remainingTotal / ctx.grandTotal) * 100 : 0;

            // Never bill past the contract value.
            const totalWithTax = Math.min(roundMoney((ctx.grandTotal * percent) / 100), remainingTotal);
            const amount = roundMoney(totalWithTax / (1 + ctx.taxRate / 100));
            if (amount <= 0) {
                logger.info(`[AutoInvoice] Nothing left to bill for ${label}`, { projectId: opts.projectId, remainingTotal });
                return;
            }

            // Milestone billing takes over from the full job draft.
            for (const draft of autoDrafts) {
                await prisma.invoice.deleteMany({ where: { id: draft.id, tenantId: opts.tenantId, status: 'DRAFT', amountPaid: 0 } });
            }

            const percentLabel = `${Math.round(percent * 100) / 100}%`;
            const dueDays = kind === 'DEPOSIT' ? 7 : kind === 'PROGRESS' ? 14 : (ctx.defaults.paymentTermsDays || 30);
            const dueDate = new Date();
            dueDate.setDate(dueDate.getDate() + dueDays);

            const invoiceNumber = await generateTenantInvoiceNumber(opts.tenantId, ctx.defaults.invoicePrefix);
            await invoicesService.create(opts.tenantId, {
                invoiceNumber,
                clientId: opts.clientId,
                projectId: opts.projectId,
                quoteId: ctx.quoteId || undefined,
                dueDate: dueDate.toISOString(),
                currency: ctx.currency,
                taxRate: ctx.taxRate > 0 ? roundMoney(ctx.taxRate) : null,
                notes: `${label} invoice (${percentLabel}) for project: ${opts.projectName}. Total contract: $${ctx.grandTotal.toLocaleString()}.`,
                terms: kind === 'DEPOSIT'
                    ? 'Due upon receipt. Work will commence upon payment.'
                    : kind === 'PROGRESS' ? 'Due within 14 days.' : (ctx.defaults.terms || `Due within ${dueDays} days of project completion.`),
                items: [{
                    description: `${label} (${percentLabel}) – ${opts.projectName}`,
                    quantity: 1,
                    unitPrice: amount,
                    amount,
                }],
            } as any);

            logger.info(`[AutoInvoice] ${label} invoice created`, {
                invoiceNumber,
                amount,
                projectId: opts.projectId,
            });
        } catch (err: any) {
            logger.error(`[AutoInvoice] ${label} invoice failed`, { err: err.message, projectId: opts.projectId });
        }
    }

    // ── Log expense to project cost tracker ──────────────────────────────

    async logProjectExpense(opts: {
        tenantId: string;
        projectId: string;
        category: string;
        description: string;
        amount: number;
        userId?: string;
    }): Promise<void> {
        try {
            await (prisma as any).projectExpense.create({
                data: {
                    tenantId: opts.tenantId,
                    projectId: opts.projectId,
                    category: opts.category,
                    description: opts.description,
                    amount: opts.amount,
                    createdById: opts.userId || null,
                },
            });

            // Recalculate project financials
            await (prisma as any).project.update({
                where: { id: opts.projectId },
                data: {
                    actualCost: {
                        increment: opts.amount,
                    },
                },
            });

            logger.info('[AutoInvoice] Expense logged', {
                projectId: opts.projectId,
                category: opts.category,
                amount: opts.amount,
            });
        } catch (err: any) {
            logger.error('[AutoInvoice] logProjectExpense failed', { err: err.message });
        }
    }

}

export const autoInvoiceService = new AutoInvoiceService();
