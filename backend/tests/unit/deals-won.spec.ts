// #119: one "deals won" definition for Analytics, Reports and Sales Analytics.

jest.mock('../../src/config/database', () => ({
  prisma: {
    quote: { findMany: jest.fn() },
    proposal: { findMany: jest.fn() },
    lead: { findMany: jest.fn() },
  },
}));

import { prisma } from '../../src/config/database';
import { getDealsWon } from '../../src/common/utils/deals-won';

const db = prisma as any;
const range = { gte: new Date('2026-12-01T00:00:00Z'), lte: new Date('2026-12-31T23:59:59Z') };

beforeEach(() => {
  jest.clearAllMocks();
  db.quote.findMany.mockResolvedValue([]);
  db.proposal.findMany.mockResolvedValue([]);
  db.lead.findMany.mockResolvedValue([]);
});

it('one lead is one deal, valued at its won quote, whatever else happened', async () => {
  db.quote.findMany.mockResolvedValue([
    { id: 'q-1', leadId: 'lead-1', total: 2260, lead: { leadSourceId: 'web' } },
    { id: 'q-2', leadId: null, total: 900, lead: null },
  ]);
  db.proposal.findMany.mockResolvedValue([{ leadId: 'lead-1', quote: { total: 2260 }, lead: { leadSourceId: 'web' } }]);
  db.lead.findMany.mockResolvedValue([
    { id: 'lead-1', potentialValue: 5000, leadSourceId: 'web' },
    { id: 'lead-2', potentialValue: 1200, leadSourceId: null },
  ]);
  const result = await getDealsWon('tenant-1', range);
  expect(result.dealsWon).toBe(3);
  expect(result.dealsWonValue).toBe(2260 + 900 + 1200);
  expect(result.deals.find((d) => d.key === 'lead-1')).toMatchObject({ value: 2260, leadSourceId: 'web' });
});

it('every source is limited to the range and to signed/accepted/won', async () => {
  await getDealsWon('tenant-1', range);
  const quoteWhere = db.quote.findMany.mock.calls[0][0].where;
  expect(quoteWhere.status).toEqual({ in: ['SIGNED', 'ACCEPTED'] });
  expect(quoteWhere.OR[0]).toEqual({ signedAt: range });
  expect(db.proposal.findMany.mock.calls[0][0].where.status).toBe('ACCEPTED');
  const leadWhere = db.lead.findMany.mock.calls[0][0].where;
  expect(leadWhere.status).toBe('WON');
  expect(leadWhere.OR[0]).toEqual({ closedAt: range });
});

it('a sales-rep scope limits leads to the owner', async () => {
  await getDealsWon('tenant-1', range, { salesRepId: 'emp-1' });
  expect(db.lead.findMany.mock.calls[0][0].where.assignedToId).toBe('emp-1');
});

it('each deal names its owner: lead owner, else the creator of a lead-less quote (Retest-3)', async () => {
  db.quote.findMany.mockResolvedValue([
    { id: 'q-1', leadId: null, total: 500, createdById: 'emp-creator', lead: null },
    { id: 'q-2', leadId: 'lead-9', total: 700, createdById: 'emp-other', lead: { leadSourceId: null, assignedToId: 'emp-owner' } },
  ]);
  const result = await getDealsWon('tenant-1', range);
  expect(result.deals.find((d) => d.key === 'quote:q-1')?.ownerId).toBe('emp-creator');
  expect(result.deals.find((d) => d.key === 'lead-9')?.ownerId).toBe('emp-owner');
});
