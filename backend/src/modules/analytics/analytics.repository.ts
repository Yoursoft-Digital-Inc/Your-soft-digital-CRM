import { prisma } from '../../config/database';
import { getTenantTimezone } from '../../common/utils/tenant-time';
import { paidRevenueByClient, paidRevenueByLeadSource, startOfLocalMonth, sumPaidRevenue } from '../../common/utils/paid-revenue';
import { getDealsWon } from '../../common/utils/deals-won';
import { AnalyticsQueryDto } from './analytics.dto';
import { Prisma } from '@prisma/client';

// ============================================================================
// ANALYTICS REPOSITORY — Tenant-Scoped Data Aggregation
//
// EVERY query is filtered by tenantId to ensure strict per-tenant isolation.
// No global aggregation is possible — tenantId is mandatory in all methods.
// ============================================================================

export type AnalyticsDateRange = { gte?: Date; lte?: Date };

/**
 * startDate / endDate query values (ISO timestamps from the Analytics date
 * picker) as a Prisma date filter; undefined when neither is a valid date.
 */
export function toAnalyticsDateRange(query: { startDate?: unknown; endDate?: unknown } | undefined): AnalyticsDateRange | undefined {
    const parse = (value: unknown) => {
        if (typeof value !== 'string' || !value.trim()) return undefined;
        const d = new Date(value);
        return Number.isNaN(d.getTime()) ? undefined : d;
    };
    let gte = parse(query?.startDate);
    let lte = parse(query?.endDate);
    if (gte && lte && gte > lte) [gte, lte] = [lte, gte];
    if (!gte && !lte) return undefined;
    return { ...(gte && { gte }), ...(lte && { lte }) };
}

export class AnalyticsRepository {

    // ── Lead Stats ────────────────────────────────────────────────────────

    async getLeadStats(tenantId: string, query: AnalyticsQueryDto) {
        const where: Prisma.LeadWhereInput = { tenantId };

        if (query.startDate || query.endDate) {
            where.createdAt = {};
            if (query.startDate) where.createdAt.gte = new Date(query.startDate);
            if (query.endDate) where.createdAt.lte = new Date(query.endDate);
        }

        const [total, byStatus] = await Promise.all([
            prisma.lead.count({ where }),
            prisma.lead.groupBy({ by: ['status'], where, _count: true }),
        ]);

        return { total, byStatus };
    }

    // ── Lead Source Breakdown ─────────────────────────────────────────────

    async getLeadSourceStats(tenantId: string, query: AnalyticsQueryDto) {
        const where: Prisma.LeadWhereInput = { tenantId };

        if (query.startDate || query.endDate) {
            where.createdAt = {};
            if (query.startDate) where.createdAt.gte = new Date(query.startDate);
            if (query.endDate) where.createdAt.lte = new Date(query.endDate);
        }

        const bySource = await prisma.lead.groupBy({
            by: ['leadSourceId'],
            where: { ...where, leadSourceId: { not: null } },
            _count: true,
            orderBy: { _count: { leadSourceId: 'desc' } },
        });
        // "Won" per source uses the one deals-won definition (#119); revenue
        // is money received from that source's jobs/clients (#120).
        const range = where.createdAt as { gte?: Date; lte?: Date } | undefined;
        const [won, revenueBySource] = await Promise.all([
            getDealsWon(tenantId, range),
            paidRevenueByLeadSource(tenantId, range),
        ]);
        const convertedCounts = new Map<string | null, number>();
        for (const deal of won.deals) {
            if (deal.leadSourceId) convertedCounts.set(deal.leadSourceId, (convertedCounts.get(deal.leadSourceId) || 0) + 1);
        }

        // Resolve source names
        const sourceIds = bySource.map((s) => s.leadSourceId).filter(Boolean) as string[];
        const sources = sourceIds.length
            ? await prisma.leadSource.findMany({
                where: { id: { in: sourceIds }, tenantId },
                select: { id: true, name: true },
            })
            : [];

        const sourceMap = new Map(sources.map((s) => [s.id, s.name]));

        return bySource.map((s) => ({
            sourceId: s.leadSourceId,
            sourceName: sourceMap.get(s.leadSourceId!) || 'Unknown',
            count: s._count,
            converted: convertedCounts.get(s.leadSourceId) || 0,
            revenue: revenueBySource.get(s.leadSourceId!) || 0,
        }));
    }

    // ── Pipeline Health ───────────────────────────────────────────────────

    async getPipelineHealth(tenantId: string, range?: AnalyticsDateRange) {
        // All possible stages in order — every pipeline view must show all 7
        const ALL_STAGES = ['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL', 'NEGOTIATION', 'WON', 'LOST'] as const;

        const byStatus = await prisma.lead.groupBy({
            by: ['status'],
            where: { tenantId, ...(range && { createdAt: range }) },
            _count: true,
            _sum: { potentialValue: true },
        });

        const total = byStatus.reduce((sum, s) => sum + s._count, 0);

        // Build a lookup map from the DB results
        const statusMap = new Map(
            byStatus.map((s) => [s.status, { count: s._count, value: Number(s._sum.potentialValue) || 0 }])
        );

        // Return all 7 stages — zero-fill any that have no leads yet
        return {
            total,
            stages: ALL_STAGES.map((status) => {
                const data = statusMap.get(status) || { count: 0, value: 0 };
                return {
                    status,
                    count: data.count,
                    value: data.value,
                    percentage: total > 0 ? Math.round((data.count / total) * 100) : 0,
                };
            }),
        };
    }

    // ── Client Stats ──────────────────────────────────────────────────────

    async getClientStats(tenantId: string) {
        const thisMonthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);

        const [total, active, newThisMonth] = await Promise.all([
            prisma.client.count({ where: { tenantId } }),
            prisma.client.count({ where: { tenantId, status: 'ACTIVE' } }),
            prisma.client.count({ where: { tenantId, createdAt: { gte: thisMonthStart } } }),
        ]);

        return { total, active, new: newThisMonth };
    }

    // ── Task Stats ────────────────────────────────────────────────────────

    async getTaskStats(tenantId: string) {
        const [total, completed, inProgress, overdue] = await Promise.all([
            prisma.task.count({ where: { tenantId } }),
            prisma.task.count({ where: { tenantId, status: 'DONE' } }),
            prisma.task.count({ where: { tenantId, status: 'IN_PROGRESS' } }),
            prisma.task.count({
                where: {
                    tenantId,
                    dueDate: { lt: new Date() },
                    status: { not: 'DONE' },
                },
            }),
        ]);

        return {
            total,
            completed,
            inProgress,
            overdue,
            completionRate: total > 0 ? Math.round((completed / total) * 100) : 0,
        };
    }

    // ── Project Stats ─────────────────────────────────────────────────────

    async getProjectStats(tenantId: string) {
        const [total, active, completed] = await Promise.all([
            // Archived (deleted) and soft-deleted jobs are not counted.
            prisma.project.count({ where: { tenantId, deletedAt: null, NOT: { status: 'ARCHIVED' } } }),
            prisma.project.count({ where: { tenantId, deletedAt: null, status: 'ACTIVE' } }),
            prisma.project.count({ where: { tenantId, deletedAt: null, status: 'COMPLETED' } }),
        ]);

        return { total, active, completed };
    }

    // ── Revenue Stats (Invoices) ──────────────────────────────────────────

    // Revenue = payments received on invoices (common/utils/paid-revenue).
    async getRevenueStats(tenantId: string) {
        const now = new Date();
        const timeZone = await getTenantTimezone(tenantId);
        const thisMonthStart = startOfLocalMonth(now, timeZone);
        const lastMonthStart = startOfLocalMonth(now, timeZone, 1);

        const [total, thisMonthTotal, lastMonthTotal, outstanding] = await Promise.all([
            sumPaidRevenue(tenantId),
            sumPaidRevenue(tenantId, { gte: thisMonthStart }),
            sumPaidRevenue(tenantId, { gte: lastMonthStart, lt: thisMonthStart }),
            prisma.invoice.aggregate({
                where: { tenantId, status: { in: ['SENT', 'VIEWED', 'PARTIALLY_PAID', 'OVERDUE'] } },
                _sum: { amountDue: true },
            }),
        ]);

        const growth = lastMonthTotal > 0
            ? Math.round(((thisMonthTotal - lastMonthTotal) / lastMonthTotal) * 100)
            : 0;

        return {
            total,
            thisMonth: thisMonthTotal,
            lastMonth: lastMonthTotal,
            outstanding: Math.round((Number(outstanding._sum.amountDue) || 0) * 100) / 100,
            growth,
        };
    }

    // ── Monthly Revenue Trends (last 6 months) ────────────────────────────

    async getMonthlyRevenueTrend(tenantId: string) {
        const months = await this.localMonths(tenantId, 6, { month: 'short', year: 'numeric' });
        return Promise.all(
            months.map(async (m) => ({ month: m.label, revenue: await sumPaidRevenue(tenantId, { gte: m.start, lt: m.end }) })),
        );
    }

    /** The last `count` months in the tenant's timezone, oldest first. */
    private async localMonths(tenantId: string, count: number, labelFormat: Intl.DateTimeFormatOptions) {
        const now = new Date();
        const timeZone = await getTenantTimezone(tenantId);
        const months: { label: string; start: Date; end: Date }[] = [];
        for (let i = count - 1; i >= 0; i--) {
            const start = startOfLocalMonth(now, timeZone, i);
            const end = startOfLocalMonth(now, timeZone, i - 1);
            const label = start.toLocaleDateString('en-US', { ...labelFormat, timeZone });
            months.push({ label, start, end });
        }
        return months;
    }

    // ── Expense Stats ─────────────────────────────────────────────────────

    async getExpenseStats(tenantId: string) {
        const thisMonthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);

        const [total, thisMonth, pending] = await Promise.all([
            prisma.expense.aggregate({
                where: { tenantId, status: 'APPROVED' },
                _sum: { amount: true },
            }),
            prisma.expense.aggregate({
                where: { tenantId, paymentDate: { gte: thisMonthStart } },
                _sum: { amount: true },
            }),
            prisma.expense.aggregate({
                where: { tenantId, status: 'PENDING_APPROVAL' },
                _sum: { amount: true },
            }),
        ]);

        return {
            total: Number(total._sum?.amount) || 0,
            thisMonth: Number(thisMonth._sum?.amount) || 0,
            pending: Number(pending._sum?.amount) || 0,
        };
    }

    // ── Booking Stats ─────────────────────────────────────────────────────

    async getBookingStats(tenantId: string) {
        const now = new Date();
        const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);

        const [total, pending, confirmed, cancelled, upcoming] = await Promise.all([
            prisma.booking.count({ where: { tenantId } }),
            prisma.booking.count({ where: { tenantId, status: 'PENDING' } }),
            prisma.booking.count({ where: { tenantId, status: 'CONFIRMED' } }),
            prisma.booking.count({ where: { tenantId, status: 'CANCELLED' } }),
            prisma.booking.count({
                where: {
                    tenantId,
                    startTime: { gte: now },
                    status: { in: ['PENDING', 'CONFIRMED'] },
                },
            }),
        ]);

        return { total, pending, confirmed, cancelled, upcoming };
    }

    // ── SMB Lifecycle & Retention ──────────────────────────────────────

    /**
     * Group clients by lifecycle stage for the given tenant.
     * Uses raw SQL grouping to avoid stale Prisma type cache issues.
     */
    async getClientLifecycleBreakdown(tenantId: string) {
        const results = await prisma.$queryRaw<
            Array<{ lifecycleStage: string; count: bigint }>
        >`
            SELECT "lifecycleStage", COUNT(*)::bigint as count
            FROM "Client"
            WHERE "tenantId" = ${tenantId} AND "status" = 'ACTIVE'
            GROUP BY "lifecycleStage"
            ORDER BY count DESC
        `;

        const stages = results.map(r => ({
            stage: r.lifecycleStage,
            count: Number(r.count),
        }));
        const total = stages.reduce((sum, s) => sum + s.count, 0);

        return {
            total,
            stages: stages.map(s => ({
                ...s,
                percentage: total > 0 ? Math.round((s.count / total) * 100) : 0,
            })),
        };
    }

    /**
     * Repeat customer metrics — clients with 2+ PAID invoices.
     */
    async getRepeatCustomerStats(tenantId: string) {
        // Count invoices per client (only PAID)
        const invoicesByClient = await prisma.invoice.groupBy({
            by: ['clientId'],
            where: { tenantId, status: 'PAID' },
            _count: { _all: true },
        });

        const totalClients = invoicesByClient.length;
        const repeatClients = invoicesByClient.filter(c => c._count._all >= 2).length;
        const totalInvoices = invoicesByClient.reduce((sum, c) => sum + c._count._all, 0);

        return {
            totalClients,
            repeatClients,
            repeatRate: totalClients > 0 ? Math.round((repeatClients / totalClients) * 100) : 0,
            averageInvoicesPerClient: totalClients > 0
                ? Math.round((totalInvoices / totalClients) * 10) / 10
                : 0,
        };
    }

    /**
     * Top clients by total paid invoice amount (CLV approximation).
     */
    async getTopClientsByRevenue(tenantId: string, limit = 10) {
        const topClients = await paidRevenueByClient(tenantId, limit);

        // Enrich with client names
        const clientIds = topClients.map(c => c.clientId);
        const clients = await prisma.client.findMany({
            where: { id: { in: clientIds }, tenantId },
            select: { id: true, clientName: true },
        });
        const nameMap = new Map(clients.map(c => [c.id, c.clientName]));

        const totalRevenue = topClients.reduce((sum, c) => sum + c.revenue, 0);
        const totalClients = topClients.length;

        return {
            averageCLV: totalClients > 0 ? Math.round(totalRevenue / totalClients) : 0,
            totalRevenue,
            totalClients,
            topClients: topClients.map(c => ({
                clientId: c.clientId,
                clientName: nameMap.get(c.clientId) || 'Unknown',
                totalRevenue: c.revenue,
                invoiceCount: c.payments,
            })),
        };
    }
    // ── Overview KPIs (Project-based, Deal-equivalent) ──────────────────

    async getOverviewKPIs(tenantId: string, range?: AnalyticsDateRange) {
        const now = new Date();
        const twelveMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 12, 1);

        const projects = await prisma.project.findMany({
            where: { tenantId, deletedAt: null, NOT: { status: 'ARCHIVED' }, createdAt: range ?? { gte: twelveMonthsAgo } },
            select: { status: true, contractValue: true, createdAt: true, completedAt: true },
        });

        // Revenue is money received in the range; "deals won" is a separate
        // figure (completed jobs and their contract value), so they no longer
        // contradict each other.
        const period = range ?? { gte: twelveMonthsAgo };
        const totalRevenue = await sumPaidRevenue(tenantId, period);
        // Deals won/lost: the shared definition (lead WON or quote/proposal
        // signed/accepted in the period), same as Reports and Sales Analytics.
        const { dealsWon, dealsWonValue } = await getDealsWon(tenantId, period);
        const dealsLost = await prisma.lead.count({
            where: {
                tenantId,
                status: 'LOST',
                OR: [{ closedAt: period }, { closedAt: null, updatedAt: period }],
            },
        });
        let totalCycleDays = 0;
        let cycleCount = 0;

        for (const p of projects) {
            if (p.status === 'COMPLETED' && p.completedAt) {
                totalCycleDays += (p.completedAt.getTime() - p.createdAt.getTime()) / (1000 * 60 * 60 * 24);
                cycleCount++;
            }
        }

        const decided = dealsWon + dealsLost;
        return {
            totalRevenue,
            dealsWon,
            dealsWonValue,
            dealsLost,
            totalProjects: projects.length,
            conversionRate: decided > 0 ? Math.round((dealsWon / decided) * 1000) / 10 : 0,
            avgDealSize: dealsWon > 0 ? Math.round(dealsWonValue / dealsWon) : 0,
            avgDealCycle: cycleCount > 0 ? Math.round((totalCycleDays / cycleCount) * 10) / 10 : 0,
        };
    }

    // ── Top open deals (largest open jobs by contract value) ─────────────

    async getTopOpenDeals(tenantId: string, limit = 10) {
        const candidates = await prisma.project.findMany({
            where: {
                tenantId,
                deletedAt: null,
                status: { in: ['DRAFT', 'PENDING', 'APPROVED', 'SCHEDULED', 'IN_PROGRESS', 'PLANNING', 'ACTIVE', 'ON_HOLD'] },
                contractValue: { gt: 0 },
            },
            orderBy: { contractValue: 'desc' },
            // Templates are left out below: a JSON-path NOT filter also drops
            // every job without the key (NULL in Postgres), which emptied the list.
            take: limit + 25,
            select: {
                id: true, name: true, status: true, contractValue: true, progress: true, customFields: true,
                estimatedEndDate: true, endDate: true, salesRepId: true, projectManagerId: true,
                client: { select: { clientName: true, companyName: true } },
                stage: { select: { name: true } },
                quote: { select: { status: true, currency: true } },
            },
        });
        const rows = candidates
            .filter((r) => !(r.customFields && typeof r.customFields === 'object' && (r.customFields as Record<string, unknown>).jobTemplate === true))
            .slice(0, limit);
        const ownerIds = [...new Set(rows.map((r) => r.salesRepId || r.projectManagerId).filter(Boolean) as string[])];
        const owners = ownerIds.length
            ? await prisma.employee.findMany({
                where: { tenantId, id: { in: ownerIds } },
                select: { id: true, user: { select: { firstName: true, lastName: true } } },
            })
            : [];
        const ownerName = new Map(owners.map((o) => [o.id, `${o.user?.firstName || ''} ${o.user?.lastName || ''}`.trim()]));
        return rows.map((r) => {
            const won = r.quote?.status === 'SIGNED' || r.quote?.status === 'ACCEPTED';
            return {
                id: r.id,
                name: r.name,
                company: r.client?.companyName || r.client?.clientName || '',
                value: Number(r.contractValue) || 0,
                currency: r.quote?.currency || null,
                stage: r.stage?.name || r.status,
                // Under contract = won; otherwise how far the job has got.
                probability: won ? 100 : Math.max(10, Math.min(90, Number(r.progress) || 50)),
                owner: ownerName.get((r.salesRepId || r.projectManagerId) as string) || '',
                closeDate: (r.estimatedEndDate || r.endDate)?.toISOString() || null,
            };
        });
    }

    // ── Revenue vs Target (monthly, last 12 months) ──────────────────────

    async getRevenueVsTarget(tenantId: string) {
        const months = await this.localMonths(tenantId, 12, { month: 'short' });

        // Revenue = payments received in the month; deals = jobs completed in it.
        const [revenueResults, dealResults] = await Promise.all([
            Promise.all(months.map((m) => sumPaidRevenue(tenantId, { gte: m.start, lt: m.end }))),
            Promise.all(months.map((m) => prisma.project.count({
                where: { tenantId, deletedAt: null, status: 'COMPLETED', completedAt: { gte: m.start, lt: m.end } },
            }))),
        ]);

        // Target: average contractValue of completed projects / month as estimate
        const completedProjects = await prisma.project.findMany({
            where: { tenantId, deletedAt: null, status: 'COMPLETED' },
            select: { contractValue: true },
        });
        const avgMonthlyTarget = completedProjects.length > 0
            ? completedProjects.reduce((s, p) => s + (Number(p.contractValue) || 0), 0) / 12
            : 0;

        return months.map((m, i) => ({
            month: m.label,
            revenue: Math.round(revenueResults[i] * 100) / 100,
            target: Math.round(avgMonthlyTarget * 100) / 100,
            deals: dealResults[i] ?? 0,
        }));
    }

    // ── Activity Metrics (today / this week / this month) ─────────────────

    async getActivityMetrics(tenantId: string) {
        const now = new Date();
        const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const weekStart = new Date(todayStart);
        weekStart.setDate(weekStart.getDate() - weekStart.getDay());
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

        const countByPeriod = async (model: 'email' | 'task' | 'quote' | 'calendarEvent', extra?: Record<string, unknown>) => {
            const base: any = { tenantId, ...extra };
            const [today, week, month] = await Promise.all([
                (prisma[model] as any).count({ where: { ...base, createdAt: { gte: todayStart } } }),
                (prisma[model] as any).count({ where: { ...base, createdAt: { gte: weekStart } } }),
                (prisma[model] as any).count({ where: { ...base, createdAt: { gte: monthStart } } }),
            ]);
            return { today, thisWeek: week, thisMonth: month };
        };

        // Follow-ups: tasks and calendar events whose title says follow-up
        // (the automations name them "Follow up: …" / "Follow-up: …" /
        // "Payment follow-up"), counted by creation date (#120).
        const followUpTitle = { OR: ['follow up', 'follow-up', 'followup'].map((word) => ({ title: { contains: word, mode: 'insensitive' } })) };
        const [emails, tasks, proposals, meetings, followUpTasks, followUpEvents] = await Promise.all([
            countByPeriod('email'),
            countByPeriod('task'),
            countByPeriod('quote'),
            countByPeriod('calendarEvent'),
            countByPeriod('task', followUpTitle),
            countByPeriod('calendarEvent', followUpTitle),
        ]);
        const followUps = {
            today: followUpTasks.today + followUpEvents.today,
            thisWeek: followUpTasks.thisWeek + followUpEvents.thisWeek,
            thisMonth: followUpTasks.thisMonth + followUpEvents.thisMonth,
        };

        return [
            { label: 'Emails', icon: 'Mail', ...emails },
            { label: 'Tasks', icon: 'CheckSquare', ...tasks },
            { label: 'Proposals', icon: 'FileText', ...proposals },
            { label: 'Meetings', icon: 'Calendar', ...meetings },
            { label: 'Follow-ups', icon: 'PhoneCall', ...followUps },
        ];
    }

    // ── Team Performance (from Projects by salesRepId) ────────────────────

    async getTeamPerformance(tenantId: string, range?: AnalyticsDateRange) {
        const projects = await prisma.project.findMany({
            where: { tenantId, deletedAt: null, NOT: { status: 'ARCHIVED' }, salesRepId: { not: null }, ...(range && { createdAt: range }) },
            select: { status: true, contractValue: true, salesRepId: true },
        });
        // Deals won / lost per rep on the same basis as the headline and
        // Reports: deals-won helper by owner, LOST leads by owner (Retest-3).
        const [won, lostRows] = await Promise.all([
            getDealsWon(tenantId, range),
            prisma.lead.groupBy({
                by: ['assignedToId'],
                where: {
                    tenantId, status: 'LOST', assignedToId: { not: null },
                    ...(range && { OR: [{ closedAt: range }, { closedAt: null, updatedAt: range }] }),
                },
                _count: { _all: true },
            }),
        ]);
        const wonByRep = new Map<string, number>();
        for (const deal of won.deals) if (deal.ownerId) wonByRep.set(deal.ownerId, (wonByRep.get(deal.ownerId) || 0) + 1);
        const lostByRep = new Map<string, number>(lostRows.map((g) => [g.assignedToId as string, g._count._all]));

        const repIds = [...new Set([
            ...projects.map(p => p.salesRepId).filter(Boolean) as string[],
            ...wonByRep.keys(),
            ...lostByRep.keys(),
        ])];
        if (repIds.length === 0) return [];

        const employees = await prisma.employee.findMany({
            where: { id: { in: repIds }, tenantId },
            select: { id: true, user: { select: { firstName: true, lastName: true } } },
        });
        const nameMap = new Map(employees.map(e => [e.id, { name: `${e.user.firstName} ${e.user.lastName}`, initials: `${e.user.firstName[0]}${e.user.lastName[0]}` }]));

        const grouped: Record<string, { wonDeals: number; lostDeals: number; revenue: number }> = {};
        for (const repId of repIds) {
            grouped[repId] = { wonDeals: wonByRep.get(repId) || 0, lostDeals: lostByRep.get(repId) || 0, revenue: 0 };
        }
        for (const p of projects) {
            if (p.status === 'COMPLETED') grouped[p.salesRepId!].revenue += Number(p.contractValue) || 0;
        }

        // Get activity counts per rep
        const taskCounts = await prisma.task.groupBy({
            by: ['assignedToId'],
            where: { tenantId, assignedToId: { in: repIds } },
            _count: true,
        });
        const taskMap = new Map(taskCounts.map(t => [t.assignedToId, t._count]));

        return Object.entries(grouped)
            .map(([repId, data]) => {
                const info = nameMap.get(repId) || { name: 'Unknown', initials: '??' };
                return {
                    id: repId,
                    name: info.name,
                    avatar: info.initials.toUpperCase(),
                    revenue: `$${(data.revenue / 1000).toFixed(0)}K`,
                    revenueRaw: data.revenue,
                    dealsWon: data.wonDeals,
                    dealsClosed: data.wonDeals + data.lostDeals,
                    winRate: data.wonDeals + data.lostDeals > 0 ? Math.round((data.wonDeals / (data.wonDeals + data.lostDeals)) * 1000) / 10 : 0,
                    quota: 0, // placeholder
                    activities: taskMap.get(repId) || 0,
                };
            })
            .sort((a, b) => b.revenueRaw - a.revenueRaw);
    }
}

export const analyticsRepository = new AnalyticsRepository();
