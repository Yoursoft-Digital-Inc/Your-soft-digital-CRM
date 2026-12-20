jest.mock('../../src/config/database', () => ({ prisma: {
  lead: { groupBy: jest.fn(), findMany: jest.fn() },
  quote: { findMany: jest.fn() },
  proposal: { findMany: jest.fn() },
  leadSource: { findMany: jest.fn(), findFirst: jest.fn(), count: jest.fn() },
  project: { findMany: jest.fn() },
  invoicePayment: { findMany: jest.fn() },
} }));

import { prisma } from '../../src/config/database';
import { LeadSourcesRepository } from '../../src/modules/lead-sources/lead-sources.repository';
import { AnalyticsRepository } from '../../src/modules/analytics/analytics.repository';

const db = prisma as any;
beforeEach(() => {
  jest.resetAllMocks();
  db.lead.findMany.mockResolvedValue([]);
  db.project.findMany.mockResolvedValue([]);
  db.invoicePayment.findMany.mockResolvedValue([]);
});

it('overrides stale cached source counters with current tenant-scoped lead counts', async () => {
  db.leadSource.findMany.mockResolvedValue([{ id: 'website', totalLeads: 0, convertedLeads: 0 }, { id: 'unused', totalLeads: 99, convertedLeads: 99 }]);
  db.leadSource.count.mockResolvedValue(2);
  db.lead.groupBy.mockResolvedValue([
    { leadSourceId: 'website', status: 'NEW', _count: { id: 3 } },
    { leadSourceId: 'website', status: 'WON', _count: { id: 1 } },
  ]);
  const result = await new LeadSourcesRepository().findMany('tenant-1', {});
  expect(result.data).toEqual([{ id: 'website', totalLeads: 4, convertedLeads: 1, totalRevenue: 0 }, { id: 'unused', totalLeads: 0, convertedLeads: 0, totalRevenue: 0 }]);
  expect(db.lead.groupBy.mock.calls[0][0].where).toEqual({ tenantId: 'tenant-1', leadSourceId: { in: ['website', 'unused'] } });
});

it('uses the same live counts for source detail and does not expose missing sources', async () => {
  db.leadSource.findFirst.mockResolvedValueOnce({ id: 'website', totalLeads: 0 }).mockResolvedValueOnce(null);
  db.lead.groupBy.mockResolvedValue([{ leadSourceId: 'website', status: 'WON', _count: { id: 1 } }]);
  const repository = new LeadSourcesRepository();
  expect(await repository.findById('website', 'tenant-1')).toMatchObject({ totalLeads: 1, convertedLeads: 1 });
  expect(await repository.findById('foreign', 'tenant-1')).toBeNull();
  expect(db.lead.groupBy).toHaveBeenCalledTimes(1);
});

it('reports per-source won deals (shared definition) and paid revenue for the same range', async () => {
  db.lead.groupBy.mockResolvedValueOnce([{ leadSourceId: 'website', _count: 4 }]);
  db.leadSource.findMany.mockResolvedValue([{ id: 'website', name: 'Website' }]);
  db.quote.findMany.mockResolvedValue([{ id: 'q-1', leadId: 'lead-1', total: 5000, lead: { leadSourceId: 'website' } }]);
  db.proposal.findMany.mockResolvedValue([]);
  db.lead.findMany.mockResolvedValueOnce([{ id: 'lead-1', potentialValue: 100, leadSourceId: 'website' }]).mockResolvedValue([]);
  db.invoicePayment.findMany.mockResolvedValue([
    { amount: 678, invoice: { clientId: 'c-1', project: { lead: { leadSourceId: 'website' } } } },
    { amount: 22, invoice: { clientId: 'c-2', project: null } },
  ]);
  const result = await new AnalyticsRepository().getLeadSourceStats('tenant-1', { startDate: '2026-01-01', endDate: '2026-12-31' });
  expect(result).toEqual([{ sourceId: 'website', sourceName: 'Website', count: 4, converted: 1, revenue: 678 }]);
  expect(db.lead.groupBy.mock.calls[0][0].where).toEqual({ tenantId: 'tenant-1', leadSourceId: { not: null }, createdAt: { gte: new Date('2026-01-01'), lte: new Date('2026-12-31') } });
  expect(db.invoicePayment.findMany.mock.calls[0][0].where.paymentDate).toEqual({ gte: new Date('2026-01-01'), lte: new Date('2026-12-31') });
});

it('#91 source revenue is paid revenue, and the summary KPI is the sum of the rows', async () => {
  db.leadSource.findMany.mockResolvedValue([{ id: 'website', isActive: true, status: 'ACTIVE', totalRevenue: 529495 }, { id: 'ads', isActive: true, status: 'ACTIVE', totalRevenue: 0 }]);
  db.leadSource.count.mockResolvedValue(2);
  db.lead.groupBy.mockResolvedValue([
    { leadSourceId: 'website', status: 'WON', _count: { id: 2 } },
    { leadSourceId: 'ads', status: 'NEW', _count: { id: 3 } },
  ]);
  db.lead.findMany.mockResolvedValue([{ convertedToClientId: 'c2', leadSourceId: 'ads' }]);
  db.invoicePayment.findMany.mockResolvedValue([
    { amount: 1000, invoice: { clientId: 'c9', project: { lead: { leadSourceId: 'website' } } } },
    { amount: 250.5, invoice: { clientId: 'c2', project: null } },
  ]);
  const { leadSourcesService } = await import('../../src/modules/lead-sources/lead-sources.service');
  const summary = await leadSourcesService.getStatsSummary('tenant-1');
  const rows = (await new LeadSourcesRepository().findMany('tenant-1', { limit: 1000 })).data as any[];
  expect(rows.map((r) => [r.id, r.totalRevenue])).toEqual([['website', 1000], ['ads', 250.5]]);
  expect(summary).toMatchObject({ totalLeads: 5, totalConverted: 2, totalRevenue: 1250.5 });
  expect(summary.totalRevenue).toBe(rows.reduce((sum, r) => sum + r.totalRevenue, 0));
  expect(db.invoicePayment.findMany.mock.calls[0][0].where).toMatchObject({ tenantId: 'tenant-1', amount: { gt: 0 } });
});
