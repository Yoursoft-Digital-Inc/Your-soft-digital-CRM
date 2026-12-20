// #119 revenue = paid invoices (one shared helper for Dashboard, Analytics
// and Reports) and #114 the Custom report (time × area buckets).

const mockDb: any = {
  tenantSettings: { findUnique: jest.fn() },
  invoicePayment: { aggregate: jest.fn(), groupBy: jest.fn() },
  invoice: { aggregate: jest.fn(), findMany: jest.fn().mockResolvedValue([{ currency: 'CAD' }]) },
  project: { findMany: jest.fn(), count: jest.fn() },
  employee: { findMany: jest.fn() },
  $queryRaw: jest.fn(),
  quote: { findMany: jest.fn() },
  proposal: { findMany: jest.fn() },
  lead: { findMany: jest.fn(), count: jest.fn() },
};
jest.mock('../../src/config/database', () => ({ prisma: mockDb }));
const emptyList = { data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0, hasNextPage: false, hasPrevPage: false } };
jest.mock('../../src/modules/leads/leads.service', () => ({ leadsService: { getMany: jest.fn(async () => emptyList) } }));
jest.mock('../../src/modules/clients/clients.service', () => ({ clientsService: { getMany: jest.fn(async () => emptyList) } }));
jest.mock('../../src/modules/invoices/invoices.service', () => ({ invoicesService: { getMany: jest.fn(async () => emptyList) } }));
jest.mock('../../src/modules/projects/projects.service', () => ({ projectsService: { getMany: jest.fn(async () => emptyList) } }));
jest.mock('../../src/modules/quotes/quotes.service', () => ({ quotesService: { getMany: jest.fn(async () => emptyList) } }));
jest.mock('../../src/modules/tasks/tasks.service', () => ({ tasksService: { getStatistics: jest.fn(async () => ({ todo: 0, inProgress: 0 })) } }));

import { Prisma } from '@prisma/client';
import { PERMISSIONS } from '../../src/common/constants/permissions';
import { bucketSql, bucketStart, listBuckets, paidRevenueWhere } from '../../src/common/utils/paid-revenue';
import { dashboardController } from '../../src/modules/dashboard/dashboard.controller';
import { analyticsController } from '../../src/modules/analytics/analytics.controller';
import { reportsController } from '../../src/modules/reports/reports.controller';
import { areaKey, areaSql, customReportService } from '../../src/modules/reports/custom-report.service';

const TENANT = 'tenant-1';

function call(handler: (req: any, res: any, next: any) => Promise<void>, query: Record<string, string>) {
  return new Promise<any>((resolve, reject) => {
    const res: any = {
      status: jest.fn(() => res),
      json: jest.fn((body: any) => resolve(body.data)),
    };
    const req: any = { query, context: { tenantId: TENANT, userId: 'u1' }, permissions: [PERMISSIONS.INVOICES_VIEW], user: {} };
    handler(req, res, (error: unknown) => reject(error ?? new Error('next() called')));
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockDb.tenantSettings.findUnique.mockResolvedValue({ timezone: 'America/Toronto' });
  mockDb.project.findMany.mockResolvedValue([
    { status: 'COMPLETED', contractValue: new Prisma.Decimal(25000), createdAt: new Date('2026-11-01'), completedAt: new Date('2026-11-20') },
  ]);
  mockDb.project.count.mockResolvedValue(0);
  mockDb.invoice.aggregate.mockResolvedValue({ _sum: { amountDue: null } });
  mockDb.employee.findMany.mockResolvedValue([]);
  mockDb.$queryRaw.mockResolvedValue([]);
  // One won deal: quote signed for $25,000 (the shared deals-won helper).
  mockDb.quote.findMany.mockResolvedValue([{ id: 'quote-1', leadId: 'lead-1', total: new Prisma.Decimal(25000), lead: { leadSourceId: null } }]);
  mockDb.proposal.findMany.mockResolvedValue([]);
  mockDb.lead.findMany.mockResolvedValue([{ id: 'lead-1', potentialValue: null, leadSourceId: null }]);
  mockDb.lead.count.mockResolvedValue(0);
});

describe('#119 one revenue figure everywhere: payments received on invoices', () => {
  it('counts payments by payment date, partial payments by amount, and leaves refunds out', () => {
    const gte = new Date('2026-11-01T04:00:00Z');
    const lte = new Date('2026-12-01T04:59:59Z');
    expect(paidRevenueWhere(TENANT, { gte, lte })).toEqual({
      tenantId: TENANT,
      amount: { gt: 0 },
      invoice: { is: { tenantId: TENANT, status: { notIn: ['REFUNDED'] } } },
      paymentDate: { gte, lte },
    });
    expect(paidRevenueWhere(TENANT, undefined, { salesRepId: 'rep-1' }).invoice).toEqual({
      is: { tenantId: TENANT, status: { notIn: ['REFUNDED'] }, project: { is: { salesRepId: 'rep-1' } } },
    });
  });

  it('dashboard, analytics and reports return the same revenue for the same range', async () => {
    mockDb.invoicePayment.aggregate.mockResolvedValue({ _sum: { amount: new Prisma.Decimal('11300.50') } });
    const from = '2026-11-01T04:00:00.000Z';
    const to = '2026-12-01T04:59:59.000Z';

    const dashboard = await call(dashboardController.getSummary.bind(dashboardController), {
      dateFrom: from, dateTo: to,
      includeLeads: 'false', includeProjects: 'false', includeClients: 'false', includeTasks: 'false', includeQuotes: 'false', includeInspections: 'false',
    });
    const analytics = await call(analyticsController.getOverviewKPIs.bind(analyticsController), { startDate: from, endDate: to });
    const reports = await call(reportsController.getSalesSummary.bind(reportsController), { dateFrom: from, dateTo: to });

    expect(dashboard.paidRevenue.total).toBe(11300.5);
    expect(dashboard.totalEarnings).toBe(11300.5);
    expect(analytics.totalRevenue).toBe(11300.5);
    expect(reports.totalRevenue).toBe(11300.5);

    // All three asked the same question of the same table.
    const wheres = mockDb.invoicePayment.aggregate.mock.calls.map(([args]: any[]) => args.where);
    expect(wheres).toHaveLength(3);
    const expected = paidRevenueWhere(TENANT, { gte: new Date(from), lte: new Date(to) });
    for (const where of wheres) expect(where).toEqual(expected);
  });

  it('deals won is its own figure, not the revenue number', async () => {
    mockDb.invoicePayment.aggregate.mockResolvedValue({ _sum: { amount: new Prisma.Decimal(4000) } });
    const reports = await call(reportsController.getSalesSummary.bind(reportsController), { dateFrom: '2026-11-01', dateTo: '2026-11-30' });
    expect(reports).toMatchObject({ totalRevenue: 4000, dealsWon: 1, dealsWonValue: 25000, avgDealSize: 25000 });
    const analytics = await call(analyticsController.getOverviewKPIs.bind(analyticsController), { startDate: '2026-11-01', endDate: '2026-11-30' });
    expect(analytics).toMatchObject({ totalRevenue: 4000, dealsWon: 1, dealsWonValue: 25000 });
  });
});

describe('#114 time buckets use the workspace timezone', () => {
  const TZ = 'America/Toronto';

  it('ISO weeks start on Monday in local time, not UTC', () => {
    // Sunday 29 Nov 2026 23:30 in Toronto is already Monday 04:30 UTC.
    expect(bucketStart(new Date('2026-11-30T04:30:00Z'), 'week', TZ)).toBe('2026-11-23');
    // Monday 30 Nov 00:30 Toronto.
    expect(bucketStart(new Date('2026-11-30T05:30:00Z'), 'week', TZ)).toBe('2026-11-30');
    // A Sunday belongs to the week that started the Monday before.
    expect(bucketStart(new Date('2026-12-06T17:00:00Z'), 'week', TZ)).toBe('2026-11-30');
    // ISO week across a year end: Thu 31 Dec 2026 → week of Mon 28 Dec.
    expect(bucketStart(new Date('2026-12-31T17:00:00Z'), 'week', TZ)).toBe('2026-12-28');
  });

  it('days and months follow the local calendar', () => {
    expect(bucketStart(new Date('2026-01-01T03:00:00Z'), 'day', TZ)).toBe('2025-12-31');
    expect(bucketStart(new Date('2026-01-01T03:00:00Z'), 'month', TZ)).toBe('2025-12-01');
    expect(bucketStart(new Date('2026-01-01T03:00:00Z'), 'month', 'Asia/Kolkata')).toBe('2026-01-01');
    // Across the spring DST change (8 Mar 2026, 2am → 3am).
    expect(bucketStart(new Date('2026-03-08T06:59:00Z'), 'day', TZ)).toBe('2026-03-08');
    expect(bucketStart(new Date('2026-03-08T04:59:00Z'), 'day', TZ)).toBe('2026-03-07');
  });

  it('lists every bucket in the range, empty ones included', () => {
    expect(listBuckets(new Date('2026-11-25T15:00:00Z'), new Date('2026-12-09T15:00:00Z'), 'week', TZ))
      .toEqual(['2026-11-23', '2026-11-30', '2026-12-07']);
    expect(listBuckets(new Date('2026-11-15T15:00:00Z'), new Date('2027-02-01T15:00:00Z'), 'month', TZ))
      .toEqual(['2026-11-01', '2026-12-01', '2027-01-01', '2027-02-01']);
  });

  it('the SQL buckets in the tenant timezone with ISO weeks', () => {
    const sql = bucketSql(Prisma.sql`ip."paymentDate"`, 'week', TZ);
    expect(sql.text).toContain(`date_trunc('week', (ip."paymentDate" AT TIME ZONE 'UTC') AT TIME ZONE $1)`);
    expect(sql.values).toEqual([TZ]);
    expect(() => bucketSql(Prisma.sql`x`, 'year' as any, TZ)).toThrow();
  });
});

describe('#114 area grouping', () => {
  it('normalises city, province and postal-code FSA', () => {
    expect(areaKey('city', '  north   york ')).toBe('North York');
    expect(areaKey('city', 'ST. JOHN\'S')).toBe('St. John\'S'); // matches Postgres INITCAP
    expect(areaKey('region', 'on')).toBe('ON');
    expect(areaKey('fsa', 'm5v 2t6')).toBe('M5V');
    expect(areaKey('fsa', 'K1A0B1')).toBe('K1A');
    expect(areaKey('city', '')).toBe('Unknown');
    expect(areaKey('fsa', null)).toBe('Unknown');
  });

  it('takes the job site first, then the client address', () => {
    const sql = areaSql('fsa', [Prisma.sql`p."jobSiteZip"`, Prisma.sql`c."postalCode"`]).sql;
    expect(sql.indexOf('p."jobSiteZip"')).toBeLessThan(sql.indexOf('c."postalCode"'));
    expect(sql).toContain('LEFT(UPPER(');
  });

  it('merges SQL rows into a time × area table with totals', async () => {
    mockDb.$queryRaw
      .mockResolvedValueOnce([{ period: '2026-11-01', area: 'Toronto', value: 3n }]) // leads
      .mockResolvedValueOnce([{ period: '2026-11-01', area: 'Toronto', value: 2n, amount: new Prisma.Decimal(30000) },
        { period: '2026-11-01', area: 'Ottawa', value: 1n, amount: new Prisma.Decimal(12000) }]) // jobs created
      .mockResolvedValueOnce([{ period: '2026-11-01', area: 'Toronto', value: 1n }]) // jobs won
      .mockResolvedValueOnce([{ period: '2026-11-01', area: 'Toronto', value: new Prisma.Decimal('8000.25') }]) // revenue
      .mockResolvedValueOnce([{ period: '2026-11-01', area: 'Ottawa', value: new Prisma.Decimal(5000) }]); // outstanding

    const report = await customReportService.getReport(TENANT, { groupBy: 'month', area: 'city', from: '2026-11-01', to: '2026-11-30' });

    expect(report).toMatchObject({ groupBy: 'month', area: 'city', timeZone: 'America/Toronto', currency: 'CAD', mixedCurrencies: false });
    expect(report.rows).toEqual([
      { period: '2026-11-01', area: 'Ottawa', leadsCreated: 0, jobsCreated: 1, jobsWon: 0, contractValue: 12000, revenue: 0, outstanding: 5000 },
      { period: '2026-11-01', area: 'Toronto', leadsCreated: 3, jobsCreated: 2, jobsWon: 1, contractValue: 30000, revenue: 8000.25, outstanding: 0 },
    ]);
    expect(report.totals).toEqual({ leadsCreated: 3, jobsCreated: 3, jobsWon: 1, contractValue: 42000, revenue: 8000.25, outstanding: 5000 });
    expect(mockDb.$queryRaw).toHaveBeenCalledTimes(5);
  });

  it('rejects unknown groupings with 422', async () => {
    await expect(call(reportsController.getCustomReport.bind(reportsController), { groupBy: 'year' }))
      .rejects.toMatchObject({ statusCode: 422 });
    await expect(call(reportsController.getCustomReport.bind(reportsController), { area: 'country' }))
      .rejects.toMatchObject({ statusCode: 422 });
  });
});

describe('#141 a missing roof estimate is a 404, not a 500', () => {
  it('getById throws NotFoundError', async () => {
    const { roofEstimatorRepository } = jest.requireActual('../../src/modules/roof-estimator/roof-estimator.repository');
    const { roofEstimatorService } = jest.requireActual('../../src/modules/roof-estimator/roof-estimator.service');
    const spy = jest.spyOn(roofEstimatorRepository, 'findById').mockResolvedValue(null);
    await expect(roofEstimatorService.getById('00000000-0000-4000-8000-000000000000', TENANT))
      .rejects.toMatchObject({ statusCode: 404, message: 'Estimate not found' });
    await expect(roofEstimatorService.getById('not-a-uuid', TENANT)).rejects.toMatchObject({ statusCode: 404 });
    spy.mockRestore();
  });
});
