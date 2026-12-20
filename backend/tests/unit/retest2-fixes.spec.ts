// Retest-2: document numbering after deletes, Top Deals without the template
// key, archive via DELETE remembers the status, deposit vs final payment tasks,
// stage follows COMPLETED, report win rate, manual job invoice default,
// lead confirmDuplicate.

const mockDb: any = {
  proposal: { findMany: jest.fn() },
  quote: { findFirst: jest.fn() },
  contract: { findMany: jest.fn(), create: jest.fn() },
  project: { findMany: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
  projectStage: { findFirst: jest.fn() },
  projectStageHistory: { updateMany: jest.fn(), create: jest.fn() },
  employee: { findMany: jest.fn() },
  invoice: { findMany: jest.fn() },
  lead: { count: jest.fn(), groupBy: jest.fn() },
  task: { findMany: jest.fn(), updateMany: jest.fn(), groupBy: jest.fn() },
};
jest.mock('../../src/config/database', () => ({ prisma: mockDb }));
jest.mock('../../src/common/utils/paid-revenue', () => ({
  sumPaidRevenue: jest.fn(async () => 0),
  paidRevenueSeries: jest.fn(),
  listBuckets: jest.fn(),
  startOfLocalMonth: jest.fn(),
}));
jest.mock('../../src/common/utils/deals-won', () => ({ getDealsWon: jest.fn() }));
jest.mock('../../src/modules/leads/leads.manager', () => ({ leadsManager: { createLead: jest.fn() } }));

import { proposalsService } from '../../src/modules/proposals/proposals.service';
import { proposalsRepository } from '../../src/modules/proposals/proposals.repository';
import { SupportTicketsRepository } from '../../src/modules/support-tickets/support-tickets.repository';
import { contractsRepository } from '../../src/modules/contracts/contracts.repository';
import { analyticsRepository } from '../../src/modules/analytics/analytics.repository';
import { projectsRepository } from '../../src/modules/projects/projects.repository';
import { projectsService } from '../../src/modules/projects/projects.service';
import { closePaymentFollowUps } from '../../src/modules/projects/completion-automation';
import { reportsService } from '../../src/modules/reports/reports.service';
import { getDealsWon } from '../../src/common/utils/deals-won';
import { leadsController } from '../../src/modules/leads/leads.controller';
import { leadsManager } from '../../src/modules/leads/leads.manager';

const STOP = new Error('stop');

beforeEach(() => jest.clearAllMocks());

describe('document numbers continue after the highest issued number', () => {
  it('a proposal after a deletion takes max + 1, not count + 1', async () => {
    const year = new Date().getFullYear();
    mockDb.quote.findFirst.mockResolvedValue({ id: 'q-1', leadId: 'lead-1', roofEstimateId: 'est-1', items: [], lead: null });
    // PR-0002 was deleted: two rows, highest 0003.
    mockDb.proposal.findMany.mockResolvedValue([{ proposalNumber: `PR-${year}-0001` }, { proposalNumber: `PR-${year}-0003` }]);
    const create = jest.spyOn(proposalsRepository, 'create').mockRejectedValue(STOP);
    await expect(proposalsService.create('tenant-1', { quoteId: 'q-1', leadId: 'lead-1' } as any, 'user-1')).rejects.toBe(STOP);
    expect(mockDb.proposal.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { tenantId: 'tenant-1', proposalNumber: { startsWith: `PR-${year}-` } },
    }));
    expect(create.mock.calls[0][1]).toEqual(expect.objectContaining({ proposalNumber: `PR-${year}-0004` }));
  });

  it('a contract after a deletion takes max + 1', async () => {
    mockDb.contract.findMany.mockResolvedValue([{ contractNumber: 'CT-00001' }, { contractNumber: 'CT-00005' }]);
    mockDb.contract.create.mockResolvedValue({ id: 'c-1' });
    await contractsRepository.create('tenant-1', { title: 'Roof', clientId: 'client-1' } as any, 'user-1');
    expect(mockDb.contract.create.mock.calls[0][0].data.contractNumber).toBe('CT-00006');
  });

  it('a support ticket after a deletion takes max + 1', async () => {
    const tx: any = { supportTicket: { findMany: jest.fn().mockResolvedValue([{ ticketNumber: 'TK-0002' }, { ticketNumber: 'TK-0009' }]) } };
    await expect((new SupportTicketsRepository() as any).generateTicketNumber(tx, 'tenant-1')).resolves.toBe('TK-0010');
  });
});

describe('Top Deals', () => {
  it('lists jobs that have no customFields key and leaves out templates only', async () => {
    mockDb.project.findMany.mockResolvedValue([
      { id: 'tpl', name: 'Template', status: 'PENDING', contractValue: 50000, customFields: { jobTemplate: true } },
      { id: 'p-1', name: 'Big roof', status: 'ACTIVE', contractValue: 12000, customFields: null, progress: 40 },
      { id: 'p-2', name: 'Small roof', status: 'ACTIVE', contractValue: 1130, customFields: {}, progress: 20 },
    ]);
    mockDb.employee.findMany.mockResolvedValue([]);
    const deals = await analyticsRepository.getTopOpenDeals('tenant-1', 10);
    const where = mockDb.project.findMany.mock.calls[0][0].where;
    expect(JSON.stringify(where)).not.toContain('jobTemplate');
    expect(deals.map((d: any) => d.id)).toEqual(['p-1', 'p-2']);
  });
});

describe('archive from the job list (DELETE) remembers the status', () => {
  it('softDelete stores statusBeforeArchive', async () => {
    mockDb.project.findFirst
      .mockResolvedValueOnce({ id: 'p-1' })
      .mockResolvedValueOnce({ status: 'IN_PROGRESS', customFields: { crewId: 'crew-1' } });
    mockDb.project.update.mockResolvedValue({ id: 'p-1' });
    await projectsRepository.softDelete('p-1', 'tenant-1');
    expect(mockDb.project.update.mock.calls[0][0].data).toEqual(expect.objectContaining({
      status: 'ARCHIVED',
      customFields: { crewId: 'crew-1', statusBeforeArchive: 'IN_PROGRESS' },
    }));
  });
});

describe('the stage follows a COMPLETED status', () => {
  it('moves the job to the completed stage', async () => {
    mockDb.project.findFirst
      .mockResolvedValueOnce({ id: 'p-1' })
      .mockResolvedValueOnce({ stageId: 'stage-estimate' });
    mockDb.projectStage.findFirst.mockResolvedValue({ id: 'stage-completed' });
    mockDb.project.update.mockResolvedValue({ id: 'p-1' });
    await projectsRepository.updateStatus('p-1', 'tenant-1', 'COMPLETED');
    expect(mockDb.project.update.mock.calls[0][0].data).toEqual(expect.objectContaining({
      status: 'COMPLETED', stageId: 'stage-completed', progress: 100,
    }));
    expect(mockDb.projectStageHistory.create).toHaveBeenCalledWith({ data: expect.objectContaining({ stageId: 'stage-completed' }) });
  });
});

describe('a paid deposit does not close the final payment task', () => {
  const tasks = [
    { id: 't-dep', title: 'Collect deposit – Pat' },
    { id: 't-final', title: 'Final payment collection – Pat' },
    { id: 't-other', title: 'Order materials – Pat' },
  ];

  it('before completion only deposit tasks close', async () => {
    mockDb.invoice.findMany.mockResolvedValue([]);
    mockDb.task.findMany.mockResolvedValue(tasks);
    mockDb.project.findFirst.mockResolvedValue({ status: 'IN_PROGRESS' });
    mockDb.task.updateMany.mockResolvedValue({ count: 1 });
    await closePaymentFollowUps('tenant-1', 'p-1');
    expect(mockDb.task.updateMany.mock.calls[0][0].where.id).toEqual({ in: ['t-dep'] });
  });

  it('a completed job with nothing owed closes all payment tasks', async () => {
    mockDb.invoice.findMany.mockResolvedValue([]);
    mockDb.task.findMany.mockResolvedValue(tasks);
    mockDb.project.findFirst.mockResolvedValue({ status: 'COMPLETED' });
    mockDb.task.updateMany.mockResolvedValue({ count: 2 });
    await closePaymentFollowUps('tenant-1', 'p-1');
    expect(mockDb.task.updateMany.mock.calls[0][0].where.id).toEqual({ in: ['t-dep', 't-final'] });
  });
});

describe('report win rate uses deals won', () => {
  it('won vs lost deals, not completed vs cancelled jobs', async () => {
    mockDb.project.findMany.mockResolvedValue([
      { status: 'COMPLETED', contractValue: 1000, createdAt: new Date(), completedAt: null, actualEndDate: null },
    ]);
    (getDealsWon as jest.Mock).mockResolvedValue({ dealsWon: 28, dealsWonValue: 28000, deals: [] });
    mockDb.lead.count.mockResolvedValue(7);
    const summary = await reportsService.getSalesSummary('tenant-1', {} as any);
    expect(summary.dealsWon).toBe(28);
    expect(summary.dealsLost).toBe(7);
    expect(summary.winRate).toBe(80);
  });
});

describe('POST /projects builds no invoice draft unless asked', () => {
  it('no flag stores generateInvoice: false', async () => {
    const create = jest.spyOn(projectsRepository, 'create').mockRejectedValue(STOP);
    await expect(projectsService.create('tenant-1', { name: 'Job', clientId: 'c-1', status: 'ACTIVE', contractValue: 12000 })).rejects.toBeTruthy();
    expect((create.mock.calls[0][1] as any).customFields.postCreateActions.generateInvoice).toBe(false);
  });

  it('an explicit request keeps generateInvoice: true', async () => {
    const create = jest.spyOn(projectsRepository, 'create').mockRejectedValue(STOP);
    await expect(projectsService.create('tenant-1', {
      name: 'Job', clientId: 'c-1', customFields: { postCreateActions: { generateInvoice: true } },
    })).rejects.toBeTruthy();
    expect((create.mock.calls[0][1] as any).customFields.postCreateActions.generateInvoice).toBe(true);
  });
});

describe('lead create with confirmDuplicate', () => {
  it('skips the duplicate check', async () => {
    (leadsManager.createLead as jest.Mock).mockResolvedValue({ id: 'lead-1' });
    const req: any = { context: { tenantId: 'tenant-1' }, user: { employeeId: 'emp-1' }, body: { firstName: 'A', phone: '4165550177', confirmDuplicate: true } };
    const res: any = { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() };
    await leadsController.create(req, res, jest.fn());
    const [, , data, , options] = (leadsManager.createLead as jest.Mock).mock.calls[0];
    expect(options).toEqual({ skipDuplicateCheck: true });
    expect(data.confirmDuplicate).toBeUndefined();
  });
});

describe('Retest-3: per-rep figures use deals, on the headline basis', () => {
  it('Reports rep table: won by deal owner, lost/open leads, total = won + lost + open, unassigned row', async () => {
    (getDealsWon as jest.Mock).mockResolvedValue({
      dealsWon: 4, dealsWonValue: 4000,
      deals: [
        { key: 'l1', leadId: 'l1', leadSourceId: null, value: 1000, ownerId: 'rep-a' },
        { key: 'l2', leadId: 'l2', leadSourceId: null, value: 1000, ownerId: 'rep-a' },
        { key: 'l3', leadId: 'l3', leadSourceId: null, value: 1000, ownerId: 'rep-b' },
        { key: 'q:1', leadId: null, leadSourceId: null, value: 1000, ownerId: null },
      ],
    });
    mockDb.lead.groupBy
      .mockResolvedValueOnce([{ assignedToId: 'rep-a', _count: { _all: 2 } }])
      .mockResolvedValueOnce([{ assignedToId: 'rep-b', _count: { _all: 3 } }]);
    mockDb.project.findMany.mockResolvedValue([{ status: 'ACTIVE', contractValue: 500, salesRepId: 'rep-b' }]);
    mockDb.employee.findMany.mockResolvedValue([
      { id: 'rep-a', user: { firstName: 'Ann', lastName: 'A' } },
      { id: 'rep-b', user: { firstName: 'Bob', lastName: 'B' } },
    ]);
    const reps = await reportsService.getSalesRepPerformance('tenant-1', {} as any);
    const byName = Object.fromEntries(reps.map((r: any) => [r.name, r]));
    expect(byName['Ann A']).toEqual(expect.objectContaining({ totalProjects: 4, wonProjects: 2, lostProjects: 2, openProjects: 0, winRate: 50 }));
    expect(byName['Bob B']).toEqual(expect.objectContaining({ totalProjects: 4, wonProjects: 1, lostProjects: 0, openProjects: 3, winRate: 100, pipeline: 500 }));
    expect(byName['Unassigned'].wonProjects).toBe(1);
    expect(reps.reduce((sum: number, r: any) => sum + r.wonProjects, 0)).toBe(4);
  });

  it('Analytics team win rate is won / (won + lost)', async () => {
    (getDealsWon as jest.Mock).mockResolvedValue({
      dealsWon: 3, dealsWonValue: 0,
      deals: [1, 2, 3].map((n) => ({ key: `l${n}`, leadId: `l${n}`, leadSourceId: null, value: 0, ownerId: 'rep-a' })),
    });
    mockDb.lead.groupBy.mockResolvedValueOnce([{ assignedToId: 'rep-a', _count: { _all: 1 } }]);
    mockDb.project.findMany.mockResolvedValue([{ status: 'ACTIVE', contractValue: 100, salesRepId: 'rep-a' }]);
    mockDb.employee.findMany.mockResolvedValue([{ id: 'rep-a', user: { firstName: 'Ann', lastName: 'A' } }]);
    mockDb.task.groupBy.mockResolvedValue([]);
    const team = await analyticsRepository.getTeamPerformance('tenant-1');
    expect(team[0]).toEqual(expect.objectContaining({ dealsWon: 3, dealsClosed: 4, winRate: 75 }));
  });
});
