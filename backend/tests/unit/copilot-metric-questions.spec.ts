// #122: "what was our revenue this month?" was answered with an unrelated lead.

const mockPrisma = {
  lead: { findMany: jest.fn() },
  client: { findMany: jest.fn() },
  project: { findMany: jest.fn() },
  invoice: { findMany: jest.fn() },
  quote: { findMany: jest.fn() },
};
jest.mock('../../src/config/database', () => ({ prisma: mockPrisma }));
jest.mock('../../src/modules/analytics/ai-context.service', () => ({ tenantAIContextService: { getContext: jest.fn() } }));
jest.mock('../../src/modules/leads/leads.service', () => ({ leadsService: {} }));
jest.mock('../../src/modules/clients/clients.service', () => ({ clientsService: {} }));
jest.mock('../../src/modules/projects/projects.service', () => ({ projectsService: {} }));

import { contextResolverService, isMetricQuestion } from '../../src/modules/copilot/context-resolver.service';

beforeEach(() => jest.clearAllMocks());

it('recognises metric questions', () => {
  expect(isMetricQuestion('What was our revenue this month?')).toBe(true);
  expect(isMetricQuestion('How many jobs did we close last quarter?')).toBe(true);
  expect(isMetricQuestion('Tell me about Wasim Ourique')).toBe(false);
});

it('a revenue question does not look up a lead by its filler words', async () => {
  mockPrisma.lead.findMany.mockResolvedValue([{ id: 'lead-1', firstName: 'Wasim', lastName: 'Ourique' }]);
  const inferred = await (contextResolverService as any).resolveEntityFromMessage('t-1', 'dashboard', 'What was our revenue this month?');
  expect(inferred).toBeNull();
  expect(mockPrisma.lead.findMany).not.toHaveBeenCalled();
});

it('a name question still finds the lead, without stop words in the search', async () => {
  mockPrisma.lead.findMany.mockResolvedValue([{ id: 'lead-1', firstName: 'Ann', lastName: 'Lee', companyName: null, email: null }]);
  const inferred = await (contextResolverService as any).resolveEntityFromMessage('t-1', 'dashboard', 'What is the status of lead Ann Lee?');
  expect(inferred).toEqual({ module: 'leads', entityId: 'lead-1' });
  const terms = JSON.stringify(mockPrisma.lead.findMany.mock.calls[0][0].where);
  expect(terms).not.toMatch(/"what"|"is"|"the"/);
});

describe('name matching picks the named record (Final-C low)', () => {
  it('prefers the record whose whole name is in the question over a partial word match', async () => {
    mockPrisma.lead.findMany.mockResolvedValue([
      { id: 'lead-auto', firstName: 'QA-AUTO-norbz', lastName: 'Status', companyName: null, email: 'qa@x.test' },
      { id: 'lead-fix', firstName: 'QA-FC-Fix', lastName: 'Lead', companyName: null, email: null },
    ]);
    const inferred = await (contextResolverService as any).resolveEntityFromMessage('t-1', 'dashboard', 'Update lead QA-FC-Fix Lead status to WON');
    expect(inferred).toEqual({ module: 'leads', entityId: 'lead-fix' });
  });

  it('one stray shared word is not enough to answer about a record', async () => {
    mockPrisma.client.findMany.mockResolvedValue([{ id: 'client-a', clientName: 'QA-PERM-Client-A', companyName: null, primaryEmail: null, contactName: null }]);
    const inferred = await (contextResolverService as any).resolveEntityFromMessage('t-1', 'dashboard', 'Tell me about client Zeta Roofing Partners');
    expect(inferred).toBeNull();
  });

  it('"Show me all leads" names no record', async () => {
    const inferred = await (contextResolverService as any).resolveEntityFromMessage('t-1', 'dashboard', 'Show me all leads');
    expect(inferred).toBeNull();
  });
});
