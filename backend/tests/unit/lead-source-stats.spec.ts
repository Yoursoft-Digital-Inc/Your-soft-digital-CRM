jest.mock('../../src/config/database', () => ({ prisma: {
  lead: { groupBy: jest.fn() },
  leadSource: { findMany: jest.fn(), findFirst: jest.fn(), count: jest.fn() },
} }));

import { prisma } from '../../src/config/database';
import { LeadSourcesRepository } from '../../src/modules/lead-sources/lead-sources.repository';
import { AnalyticsRepository } from '../../src/modules/analytics/analytics.repository';

const db = prisma as any;
beforeEach(() => jest.resetAllMocks());

it('overrides stale cached source counters with current tenant-scoped lead counts', async () => {
  db.leadSource.findMany.mockResolvedValue([{ id: 'website', totalLeads: 0, convertedLeads: 0 }, { id: 'unused', totalLeads: 99, convertedLeads: 99 }]);
  db.leadSource.count.mockResolvedValue(2);
  db.lead.groupBy.mockResolvedValue([
    { leadSourceId: 'website', status: 'NEW', _count: { id: 3 } },
    { leadSourceId: 'website', status: 'WON', _count: { id: 1 } },
  ]);
  const result = await new LeadSourcesRepository().findMany('tenant-1', {});
  expect(result.data).toEqual([{ id: 'website', totalLeads: 4, convertedLeads: 1 }, { id: 'unused', totalLeads: 0, convertedLeads: 0 }]);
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

it('reports actual per-source conversions with the same tenant and date bounds as lead counts', async () => {
  db.lead.groupBy.mockResolvedValueOnce([{ leadSourceId: 'website', _count: 4 }]).mockResolvedValueOnce([{ leadSourceId: 'website', _count: 1 }]);
  db.leadSource.findMany.mockResolvedValue([{ id: 'website', name: 'Website' }]);
  const result = await new AnalyticsRepository().getLeadSourceStats('tenant-1', { startDate: '2026-01-01', endDate: '2026-12-31' });
  expect(result).toEqual([{ sourceId: 'website', sourceName: 'Website', count: 4, converted: 1 }]);
  expect(db.lead.groupBy.mock.calls[1][0].where).toEqual({ tenantId: 'tenant-1', leadSourceId: { not: null }, status: 'WON', createdAt: { gte: new Date('2026-01-01'), lte: new Date('2026-12-31') } });
});
