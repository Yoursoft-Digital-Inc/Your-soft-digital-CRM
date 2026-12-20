import { prisma } from '../../config/database';
import { Decimal } from '@prisma/client/runtime/library';
import { getTenantTimezone } from '../../common/utils/tenant-time';
import { listBuckets, paidRevenueSeries, startOfLocalMonth, sumPaidRevenue } from '../../common/utils/paid-revenue';
import { getDealsWon } from '../../common/utils/deals-won';

// ─── Status mapping ────────────────────────────────────────────────────────────
// WON  → COMPLETED
// LOST → CANCELLED
// OPEN → everything else (ACTIVE, IN_PROGRESS, PLANNING, SCHEDULED, etc.)

const WON_STATUSES  = ['COMPLETED'] as const;
const LOST_STATUSES = ['CANCELLED'] as const;
const OPEN_STATUSES = ['DRAFT', 'PENDING', 'APPROVED', 'SCHEDULED', 'IN_PROGRESS', 'PLANNING', 'ACTIVE', 'ON_HOLD', 'WARRANTY_WORK'] as const;

// ─── Helpers ────────────────────────────────────────────────────────────────────

function toNumber(val: Decimal | number | null | undefined): number {
  if (val == null) return 0;
  return typeof val === 'number' ? val : Number(val);
}

// The browser sends the user's local day bounds as full ISO timestamps
// (e.g. 2026-12-20T00:00:00+05:30 → ...T18:30:00.000Z), so "today" is the
// user's today, not the server's UTC day. A bare YYYY-MM-DD is still accepted
// and covers that whole UTC day.
export function buildDateFilter(dateFrom?: string, dateTo?: string) {
  const filter: Record<string, Date> = {};
  if (dateFrom) {
    const d = new Date(dateFrom);
    if (!Number.isNaN(d.getTime())) filter.gte = d;
  }
  if (dateTo) {
    const d = new Date(dateTo);
    if (!Number.isNaN(d.getTime())) {
      if (!dateTo.includes('T')) d.setUTCHours(23, 59, 59, 999);
      filter.lte = d;
    }
  }
  if (filter.gte && filter.lte && filter.gte > filter.lte) {
    [filter.gte, filter.lte] = [filter.lte, filter.gte];
  }
  return Object.keys(filter).length > 0 ? filter : undefined;
}

interface ReportFilters {
  dateFrom?: string;
  dateTo?: string;
  salesRepId?: string;
  granularity?: 'week' | 'month';
  reportType?: 'sales' | 'revenue';
}

function escapeCsv(value: string | number): string {
  const text = String(value);
  if (text.includes(',') || text.includes('"') || text.includes('\n')) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

// ─── Service ────────────────────────────────────────────────────────────────────


/** Deals lost in the range: leads marked LOST (closed, else last updated, in range). */
async function countDealsLost(tenantId: string, range: any, salesRepId?: string): Promise<number> {
  return prisma.lead.count({
    where: {
      tenantId,
      status: 'LOST',
      ...(range && { OR: [{ closedAt: range }, { closedAt: null, updatedAt: range }] }),
      ...(salesRepId && { assignedToId: salesRepId }),
    },
  });
}

class ReportsService {

  // ───────────────────────────────────────────────────────────────────────────
  // 1. Sales Summary
  // ───────────────────────────────────────────────────────────────────────────
  async getSalesSummary(tenantId: string, filters: ReportFilters) {
    const where: any = { tenantId, deletedAt: null, NOT: { status: 'ARCHIVED' } };
    const createdAtFilter = buildDateFilter(filters.dateFrom, filters.dateTo);
    if (createdAtFilter) where.createdAt = createdAtFilter;
    if (filters.salesRepId) where.salesRepId = filters.salesRepId;

    const projects = await prisma.project.findMany({
      where,
      select: {
        status: true,
        contractValue: true,
        createdAt: true,
        completedAt: true,
        actualEndDate: true,
      },
    });

    // Revenue = payments received in the range (by payment date). Won deals
    // and their contract value are reported separately (#119).
    const totalRevenue = await sumPaidRevenue(tenantId, createdAtFilter, { salesRepId: filters.salesRepId });

    const totalProjects = projects.length;
    let completedProjects = 0;
    let cancelledProjects = 0;
    let openProjects = 0;
    let dealsWonValue = 0;
    let totalCycleDays = 0;
    let cycleCount = 0;

    for (const p of projects) {
      if ((WON_STATUSES as readonly string[]).includes(p.status)) {
        completedProjects++;
        dealsWonValue += toNumber(p.contractValue);
        // cycle time
        const closedDate = p.completedAt || p.actualEndDate;
        if (closedDate) {
          const diff = (closedDate.getTime() - p.createdAt.getTime()) / (1000 * 60 * 60 * 24);
          totalCycleDays += diff;
          cycleCount++;
        }
      } else if ((LOST_STATUSES as readonly string[]).includes(p.status)) {
        cancelledProjects++;
      } else {
        openProjects++;
      }
    }

    const avgDealCycle = cycleCount > 0 ? Math.round((totalCycleDays / cycleCount) * 10) / 10 : 0;
    // Deals won: the shared definition (lead WON or quote/proposal signed or
    // accepted in the range), the same figure Analytics shows (#119).
    // Completed jobs stay a separate count.
    const won = await getDealsWon(tenantId, createdAtFilter, { salesRepId: filters.salesRepId });
    const avgDealSize = won.dealsWon > 0 ? Math.round(won.dealsWonValue / won.dealsWon) : 0;
    // Win rate: deals won against deals lost (LOST leads), as in Analytics,
    // so it can't contradict the Deals won figure.
    const dealsLost = await countDealsLost(tenantId, createdAtFilter, filters.salesRepId);
    const decidedDeals = won.dealsWon + dealsLost;
    const winRate = decidedDeals > 0 ? Math.round((won.dealsWon / decidedDeals) * 1000) / 10 : 0;

    return {
      totalProjects,
      completedProjects,
      cancelledProjects,
      openProjects,
      totalRevenue,
      dealsWon: won.dealsWon,
      dealsWonValue: won.dealsWonValue,
      dealsLost,
      completedJobsValue: Math.round(dealsWonValue * 100) / 100,
      winRate,
      avgDealCycle,
      avgDealSize,
    };
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 2. Sales Rep Performance
  // ───────────────────────────────────────────────────────────────────────────
  async getSalesRepPerformance(tenantId: string, filters: ReportFilters) {
    const where: any = { tenantId, deletedAt: null, NOT: { status: 'ARCHIVED' }, salesRepId: { not: null } };
    const createdAtFilter = buildDateFilter(filters.dateFrom, filters.dateTo);
    if (createdAtFilter) where.createdAt = createdAtFilter;
    if (filters.salesRepId) where.salesRepId = filters.salesRepId;

    const projects = await prisma.project.findMany({
      where,
      select: {
        status: true,
        contractValue: true,
        salesRepId: true,
      },
    });

    // look up employee names
    const repIds = [...new Set(projects.map((p) => p.salesRepId).filter(Boolean))] as string[];
    const employees = await prisma.employee.findMany({
      where: { id: { in: repIds }, tenantId },
      select: { id: true, user: { select: { firstName: true, lastName: true } } },
    });
    const nameMap = new Map(employees.map((e) => [e.id, `${e.user.firstName} ${e.user.lastName}`]));

    // group
    const grouped: Record<string, {
      salesRepId: string;
      name: string;
      totalProjects: number;
      wonProjects: number;
      lostProjects: number;
      openProjects: number;
      wonValue: number;
      pipeline: number;
    }> = {};

    for (const p of projects) {
      const repId = p.salesRepId!;
      if (!grouped[repId]) {
        grouped[repId] = {
          salesRepId: repId,
          name: nameMap.get(repId) || 'Unknown',
          totalProjects: 0,
          wonProjects: 0,
          lostProjects: 0,
          openProjects: 0,
          wonValue: 0,
          pipeline: 0,
        };
      }
      const g = grouped[repId];
      g.totalProjects++;
      const val = toNumber(p.contractValue);

      if ((WON_STATUSES as readonly string[]).includes(p.status)) {
        g.wonProjects++;
        g.wonValue += val;
      } else if ((LOST_STATUSES as readonly string[]).includes(p.status)) {
        g.lostProjects++;
      } else {
        g.openProjects++;
        g.pipeline += val;
      }
    }

    // Revenue per rep = payments received on invoices of the rep's jobs.
    const groups = Object.values(grouped);
    const paid = await Promise.all(groups.map((g) => sumPaidRevenue(tenantId, createdAtFilter, { salesRepId: g.salesRepId })));
    // Won / win rate per rep use the shared deals-won definition, like the summary.
    const repDeals = await Promise.all(groups.map(async (g) => ({
      won: (await getDealsWon(tenantId, createdAtFilter, { salesRepId: g.salesRepId })).dealsWon,
      lost: await countDealsLost(tenantId, createdAtFilter, g.salesRepId),
    })));

    return groups.map((g, index) => {
      const { won: dealsWon, lost: dealsLost } = repDeals[index];
      const decided = dealsWon + dealsLost;
      return {
        ...g,
        dealsWon,
        dealsLost,
        revenue: paid[index],
        wonValue: Math.round(g.wonValue * 100) / 100,
        pipeline: Math.round(g.pipeline * 100) / 100,
        winRate: decided > 0 ? Math.round((dealsWon / decided) * 1000) / 10 : 0,
        avgDealSize: g.wonProjects > 0 ? Math.round(g.wonValue / g.wonProjects) : 0,
      };
    }).sort((a, b) => b.revenue - a.revenue);
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 3. Revenue Over Time
  // ───────────────────────────────────────────────────────────────────────────
  async getRevenueOverTime(
    tenantId: string,
    filters: ReportFilters & { granularity?: 'week' | 'month' },
  ) {
    // Paid revenue by payment date, bucketed in the tenant's timezone (ISO
    // weeks start Monday). `count` is the number of payments received.
    const granularity = filters.granularity === 'week' ? 'week' : 'month';
    const timeZone = await getTenantTimezone(tenantId);
    const now = new Date();
    const range = buildDateFilter(filters.dateFrom, filters.dateTo) ?? { gte: startOfLocalMonth(now, timeZone, 11) };
    const rows = await paidRevenueSeries(tenantId, range, granularity, timeZone, { salesRepId: filters.salesRepId });
    const byBucket = new Map(rows.map((row) => [row.bucket, row]));

    const keys = range.gte
      ? listBuckets(range.gte, range.lte ?? now, granularity, timeZone)
      : rows.map((row) => row.bucket);
    return keys.map((key) => {
      const row = byBucket.get(key);
      return {
        period: granularity === 'month' ? key.slice(0, 7) : key,
        revenue: row?.revenue ?? 0,
        count: row?.count ?? 0,
      };
    });
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 4. Export CSV
  // ───────────────────────────────────────────────────────────────────────────
  async exportCsv(tenantId: string, filters: ReportFilters): Promise<string> {
    if (filters.reportType === 'revenue') {
      const [revenueSeries, reps] = await Promise.all([
        this.getRevenueOverTime(tenantId, filters),
        this.getSalesRepPerformance(tenantId, filters),
      ]);

      const summary = await this.getSalesSummary(tenantId, filters);
      const paymentCount = revenueSeries.reduce((sum, point) => sum + point.count, 0);

      const summarySection = [
        'Metric,Value',
        `${escapeCsv('Revenue (paid)')},${escapeCsv(summary.totalRevenue)}`,
        `${escapeCsv('Payments received')},${escapeCsv(paymentCount)}`,
        `${escapeCsv('Deals won')},${escapeCsv(summary.dealsWon)}`,
        `${escapeCsv('Deals won value')},${escapeCsv(summary.dealsWonValue)}`,
        `${escapeCsv('Average Deal Size')},${escapeCsv(summary.avgDealSize)}`,
      ];

      const revenueSection = [
        'Period,Revenue (paid),Payments',
        ...revenueSeries.map((point) => (
          [
            escapeCsv(point.period),
            escapeCsv(point.revenue),
            escapeCsv(point.count),
          ].join(',')
        )),
      ];

      const repsSection = [
        'Rep Name,Won Projects,Won Value,Revenue (paid),Avg Deal Size,Open Pipeline',
        ...reps.map((rep) => (
          [
            escapeCsv(rep.name),
            escapeCsv(rep.wonProjects),
            escapeCsv(rep.wonValue),
            escapeCsv(rep.revenue),
            escapeCsv(rep.avgDealSize),
            escapeCsv(rep.pipeline),
          ].join(',')
        )),
      ];

      return [...summarySection, '', ...revenueSection, '', ...repsSection].join('\n');
    }

    const reps = await this.getSalesRepPerformance(tenantId, filters);
    const header = 'Rep Name,Total Projects,Won,Lost,Open,Win Rate (%),Won Value,Revenue (paid),Avg Deal Size,Pipeline';
    const rows = reps.map((r) =>
      [
        escapeCsv(r.name),
        escapeCsv(r.totalProjects),
        escapeCsv(r.wonProjects),
        escapeCsv(r.lostProjects),
        escapeCsv(r.openProjects),
        escapeCsv(r.winRate),
        escapeCsv(r.wonValue),
        escapeCsv(r.revenue),
        escapeCsv(r.avgDealSize),
        escapeCsv(r.pipeline),
      ].join(','),
    );
    return [header, ...rows].join('\n');
  }

  // ───────────────────────────────────────────────────────────────────────────
  // Helper: list sales reps for filter dropdown
  // ───────────────────────────────────────────────────────────────────────────
  async getSalesReps(tenantId: string) {
    const reps = await prisma.project.findMany({
      where: { tenantId, deletedAt: null, NOT: { status: 'ARCHIVED' }, salesRepId: { not: null } },
      select: { salesRepId: true },
      distinct: ['salesRepId'],
    });
    const repIds = reps.map((r) => r.salesRepId).filter(Boolean) as string[];
    if (repIds.length === 0) return [];

    const employees = await prisma.employee.findMany({
      where: { id: { in: repIds }, tenantId },
      select: { id: true, user: { select: { firstName: true, lastName: true } } },
    });
    return employees.map((e) => ({
      id: e.id,
      name: `${e.user.firstName} ${e.user.lastName}`,
    }));
  }
}

export const reportsService = new ReportsService();
