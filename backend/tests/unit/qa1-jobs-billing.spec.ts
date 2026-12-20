// QA-1 findings around jobs and their automatic invoice draft:
//   #7  quotes/inspections no longer create ACTIVE jobs before the deal is
//       won; a lost lead's never-won jobs are archived
//   #10 "Generate invoice draft" unticked → no automatic 100% draft
//   #11 nothing to bill (lead converted without a quote) → no $0.00 invoice

jest.mock('../../src/config/database', () => ({
  prisma: {
    employee: { findFirst: jest.fn() },
    project: { findFirst: jest.fn(), updateMany: jest.fn() },
    projectStage: { findFirst: jest.fn() },
    projectNote: { findFirst: jest.fn() },
    leadInspection: { findFirst: jest.fn() },
    invoice: { create: jest.fn(), update: jest.fn() },
    $transaction: jest.fn(),
  },
}));
jest.mock('../../src/common/events/event-bus', () => ({ eventBus: { emit: jest.fn(), on: jest.fn() } }));
jest.mock('../../src/common/utils/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() } }));
jest.mock('../../src/common/services/activity-logger.service', () => ({ activityLogger: { log: jest.fn() } }));
jest.mock('../../src/modules/projects/projects.repository', () => ({
  projectsRepository: {
    create: jest.fn(), findById: jest.fn(), update: jest.fn(), updateStatus: jest.fn(), addNote: jest.fn(),
    getTasks: jest.fn(), createTask: jest.fn(), recalculateFinancials: jest.fn(), scheduleInspection: jest.fn(),
  },
}));
jest.mock('../../src/modules/projects/seed-project-stages', () => ({ seedProjectStages: jest.fn() }));
jest.mock('../../src/modules/invoices/invoice-defaults', () => ({
  getTenantInvoiceDefaults: jest.fn(async () => ({ currency: 'CAD', invoicePrefix: 'INV-', depositPercent: 30, taxRate: 13, paymentTermsDays: 14, terms: null })),
  generateTenantInvoiceNumber: jest.fn(async () => 'INV-0005'),
  normalizeCurrency: (value: string, fallback: string) => value || fallback,
}));
jest.mock('../../src/modules/notifications/notifications.service', () => ({ notificationsService: { create: jest.fn() } }));
jest.mock('../../src/modules/tasks/tasks.service', () => ({ tasksService: { create: jest.fn() } }));
jest.mock('../../src/modules/calendar/calendar.service', () => ({ calendarService: { create: jest.fn() } }));

import { prisma } from '../../src/config/database';
import { projectsRepository } from '../../src/modules/projects/projects.repository';
import { projectsService } from '../../src/modules/projects/projects.service';
import { liveInvoiceSyncService } from '../../src/modules/projects/live-invoice-sync.service';

const db = prisma as any;
const repo = projectsRepository as any;

beforeEach(() => {
  jest.clearAllMocks();
  db.project.findFirst.mockResolvedValue(null);
});

describe('no job before the deal is won (#7)', () => {
  it('a new estimate with no job for its lead/client creates none', async () => {
    const result = await projectsService.syncEstimateToProject('tenant-1', {
      quoteId: 'quote-1', quoteNumber: 'Quote-01', clientId: null, leadId: null, total: 5650,
    });
    expect(result).toBeNull();
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('a new quote never adopts a job found by client or lead (Final-B retest)', async () => {
    // The client has a quote-less $12,000 job: a new $1,130 quote must not touch it.
    db.project.findFirst.mockResolvedValue(null);
    const result = await projectsService.syncEstimateToProject('tenant-1', { quoteId: 'quote-2', leadId: 'lead-1', clientId: 'client-1', total: 1130 });
    expect(result).toBeNull();
    const where = db.project.findFirst.mock.calls[0][0].where;
    expect(where).toEqual(expect.objectContaining({ tenantId: 'tenant-1', quoteId: 'quote-2' }));
    expect(JSON.stringify(where)).not.toMatch(/clientId|leadId/);
    expect(repo.update).not.toHaveBeenCalled();
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('the job linked to the quote moves to the estimate stage without being re-priced', async () => {
    db.project.findFirst.mockResolvedValue({
      id: 'project-1', quoteId: 'quote-2', clientId: 'client-1', leadId: 'lead-1',
      projectInspections: [{ id: 'pi-1' }], projectDocuments: [],
    });
    db.projectStage.findFirst.mockResolvedValue({ id: 'stage-estimate' });
    repo.findById.mockResolvedValue({ id: 'project-1', stage: { slug: 'estimate' } });
    const result = await projectsService.syncEstimateToProject('tenant-1', { quoteId: 'quote-2', leadId: 'lead-1', clientId: 'client-1', total: 900 });
    expect((result as any)?.id).toBe('project-1');
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('an inspection with no job creates none', async () => {
    const result = await projectsService.syncLeadInspectionToProject('tenant-1', { id: 'insp-1', leadId: 'lead-1' });
    expect(result).toBeNull();
    expect(repo.create).not.toHaveBeenCalled();
    expect(repo.scheduleInspection).not.toHaveBeenCalled();
  });

  it('a lost lead archives only its open, unwon, unpaid jobs', async () => {
    db.project.updateMany.mockResolvedValue({ count: 1 });
    await expect(projectsService.archiveJobsForLostLead('tenant-1', 'lead-1')).resolves.toBe(1);
    const { where, data } = db.project.updateMany.mock.calls[0][0];
    expect(where).toEqual(expect.objectContaining({
      tenantId: 'tenant-1',
      leadId: 'lead-1',
      deletedAt: null,
      status: { in: ['DRAFT', 'PENDING', 'PLANNING', 'ACTIVE'] },
      isCompleted: false,
      OR: [{ quoteId: null }, { quote: { status: { notIn: ['SIGNED', 'ACCEPTED'] } } }],
      invoices: { none: { amountPaid: { gt: 0 } } },
    }));
    expect(data).toEqual({ status: 'ARCHIVED', archivedAt: expect.any(Date) });
  });
});

describe('automatic job invoice draft (#10, #11)', () => {
  const baseProject = {
    id: 'project-1', tenantId: 'tenant-1', clientId: 'client-1', status: 'ACTIVE', isCompleted: false,
    name: 'QA2-Job Manual', contractValue: 5000, currency: 'CAD', quoteId: null, quote: null,
    client: { id: 'client-1', clientName: 'QA Client', currency: 'CAD', paymentTerms: null },
    projectMaterials: [], projectLaborEntries: [], projectExpenses: [], invoices: [],
    customFields: {},
  };

  it('respects an unticked "Generate invoice draft"', async () => {
    db.project.findFirst.mockResolvedValue({ ...baseProject, customFields: { postCreateActions: { generateInvoice: false } } });
    await expect(liveInvoiceSyncService.syncProjectInvoiceDraft('tenant-1', 'project-1')).resolves.toBeNull();
    expect(db.invoice.create).not.toHaveBeenCalled();
  });

  it('never creates a $0.00 draft (lead converted with no quote)', async () => {
    db.project.findFirst.mockResolvedValue({ ...baseProject, contractValue: 0, budget: 0 });
    await expect(liveInvoiceSyncService.syncProjectInvoiceDraft('tenant-1', 'project-1')).resolves.toBeNull();
    expect(db.invoice.create).not.toHaveBeenCalled();
  });

  it('still builds the draft when it is wanted and there is something to bill', async () => {
    db.project.findFirst.mockResolvedValue({ ...baseProject, customFields: { postCreateActions: { generateInvoice: true } } });
    db.invoice.create.mockResolvedValue({ id: 'inv-1' });
    await liveInvoiceSyncService.syncProjectInvoiceDraft('tenant-1', 'project-1');
    expect(db.invoice.create).toHaveBeenCalledTimes(1);
    expect(db.invoice.create.mock.calls[0][0].data.invoiceNumber).toBe('INV-0005');
  });
});

describe('signing a quote never re-prices an unrelated job (Final-B #1)', () => {
  it('looks up the job by quote, then by lead, never by client alone', async () => {
    await projectsService.findDealProject('tenant-1', { quoteId: 'quote-31', leadId: 'lead-9' });
    const wheres = db.project.findFirst.mock.calls.map(([args]: any[]) => args.where);
    expect(wheres[0]).toEqual(expect.objectContaining({ tenantId: 'tenant-1', quoteId: 'quote-31' }));
    expect(wheres[1]).toEqual(expect.objectContaining({ tenantId: 'tenant-1', leadId: 'lead-9' }));
    for (const where of wheres) {
      expect(where.clientId).toBeUndefined();
      expect(JSON.stringify(where)).not.toContain('clientId');
    }
  });

  it('a lead job that already belongs to another won quote is not reused', async () => {
    await projectsService.findDealProject('tenant-1', { leadId: 'lead-9' });
    const where = db.project.findFirst.mock.calls[0][0].where;
    expect(where.OR).toEqual([{ quoteId: null }, { quote: { status: { notIn: ['SIGNED', 'ACCEPTED'] } } }]);
  });

  it('a quote with no job and no lead gets nothing (deal-won creates a new job)', async () => {
    await expect(projectsService.findDealProject('tenant-1', { quoteId: 'quote-31' })).resolves.toBeNull();
    await expect(projectsService.findDealProject('tenant-1', {})).resolves.toBeNull();
  });

  it('ensureProjectForAcceptedQuote with only a client match creates a new job instead of re-pricing the old one', async () => {
    const spyCreate = jest.spyOn(projectsService as any, 'createPipelineProject').mockResolvedValue({ id: 'project-new' });
    jest.spyOn(projectsService as any, 'syncProjectRevenueState').mockResolvedValue(undefined);
    jest.spyOn(projectsService as any, 'getProjectDetailOrThrow').mockResolvedValue({ id: 'project-new' });
    db.project.findFirst.mockResolvedValue(null);
    await projectsService.ensureProjectForAcceptedQuote('tenant-1', { quoteId: 'quote-31', clientId: 'client-1', total: 900 });
    expect(spyCreate).toHaveBeenCalled();
    expect(repo.update).toHaveBeenCalledWith('project-new', 'tenant-1', expect.objectContaining({ contractValue: 900 }));
    expect(repo.update).not.toHaveBeenCalledWith('project-33', expect.anything(), expect.anything());
  });
});
