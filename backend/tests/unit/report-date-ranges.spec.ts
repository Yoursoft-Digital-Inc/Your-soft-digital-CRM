// QA #115 / #116: report and analytics date ranges.

jest.mock('../../src/config/database', () => ({
  prisma: {
    project: { findMany: jest.fn().mockResolvedValue([]) },
    invoicePayment: { aggregate: jest.fn().mockResolvedValue({ _sum: { amount: null } }) },
    quote: { findMany: jest.fn().mockResolvedValue([]) },
    proposal: { findMany: jest.fn().mockResolvedValue([]) },
    lead: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) },
  },
}));

import { prisma } from '../../src/config/database';
import { buildDateFilter } from '../../src/modules/reports/reports.service';
import { analyticsRepository, toAnalyticsDateRange } from '../../src/modules/analytics/analytics.repository';

describe('reports buildDateFilter (#115)', () => {
  it('keeps the browser-sent local day bounds, so today is included', () => {
    // 20 Dec in India (UTC+5:30) is 19 Dec 18:30 UTC → 20 Dec 18:29:59 UTC
    const filter = buildDateFilter('2026-12-19T18:30:00.000Z', '2026-12-20T18:29:59.999Z');
    expect(filter).toEqual({ gte: new Date('2026-12-19T18:30:00.000Z'), lte: new Date('2026-12-20T18:29:59.999Z') });
  });

  it('a bare date still covers the whole day', () => {
    expect(buildDateFilter(undefined, '2026-12-20')?.lte).toEqual(new Date('2026-12-20T23:59:59.999Z'));
  });

  it('swaps a From later than To and ignores invalid dates', () => {
    const filter = buildDateFilter('2026-12-20T00:00:00.000Z', '2026-12-01T00:00:00.000Z');
    expect(filter?.gte).toEqual(new Date('2026-12-01T00:00:00.000Z'));
    expect(buildDateFilter('nonsense')).toBeUndefined();
  });
});

describe('analytics date range (#116)', () => {
  it('parses startDate / endDate', () => {
    expect(toAnalyticsDateRange({ startDate: '2026-12-01T00:00:00.000Z' })).toEqual({ gte: new Date('2026-12-01T00:00:00.000Z') });
    expect(toAnalyticsDateRange({})).toBeUndefined();
  });

  it('overview KPIs use the picked range instead of the fixed 12 months', async () => {
    const range = { gte: new Date('2026-12-14T00:00:00.000Z'), lte: new Date('2026-12-20T23:59:59.999Z') };
    await analyticsRepository.getOverviewKPIs('tenant-1', range);
    expect((prisma as any).project.findMany.mock.calls[0][0].where.createdAt).toEqual(range);
    // Revenue (paid) uses the same range, by payment date (#119).
    expect((prisma as any).invoicePayment.aggregate.mock.calls[0][0].where.paymentDate).toEqual(range);
    // Deals won use the same range (#119).
    expect(JSON.stringify((prisma as any).quote.findMany.mock.calls[0][0].where)).toContain(range.gte.toISOString());
  });
});
