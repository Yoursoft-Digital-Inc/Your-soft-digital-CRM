export {};

// QA #24 (e-signed estimate triggers no deal-won automation), #25 (one
// proposal acceptance creates 2 clients / 3 jobs / 2 invoices) and #27
// (lead conversion creates two jobs; accepted quote adds a $0 invoice).

const handlers = new Map<string, Function[]>();
const emit = jest.fn();
jest.doMock('../../src/common/events/event-bus', () => ({
  eventBus: {
    on: (event: string, handler: Function) => handlers.set(event, [...(handlers.get(event) || []), handler]),
    emit,
  },
}));

const db: any = {
  lead: { findFirst: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
  client: { findUnique: jest.fn() },
  quote: { updateMany: jest.fn(), findFirst: jest.fn() },
  project: { count: jest.fn(), create: jest.fn(), findFirst: jest.fn() },
  task: { count: jest.fn(), findMany: jest.fn() },
  employee: { findUnique: jest.fn(), findMany: jest.fn(), findFirst: jest.fn() },
  proposal: { findUnique: jest.fn(), findFirst: jest.fn() },
  leadActivity: { create: jest.fn() },
  signedContract: { updateMany: jest.fn() },
  invoice: { findFirst: jest.fn() },
};
jest.doMock('../../src/config/database', () => ({ prisma: db }));

const projectsService = { ensureProjectForAcceptedQuote: jest.fn(), findDealProject: jest.fn(), create: jest.fn() };
const invoicesService = { create: jest.fn() };
const leadsService = { convertToClient: jest.fn(), updateStatus: jest.fn() };
const liveInvoiceSyncService = { syncProjectInvoiceDraft: jest.fn() };
const autoInvoiceService = { createDepositInvoice: jest.fn() };
const tasksService = { create: jest.fn(), updateStatus: jest.fn() };
const calendarService = { create: jest.fn() };
const notificationsService = { create: jest.fn() };

const stub = () => new Proxy({}, { get: () => jest.fn() });
const dependencies: [string, string, unknown][] = [
  ['modules/notifications/notifications.service', 'notificationsService', notificationsService],
  ['modules/tasks/tasks.service', 'tasksService', tasksService],
  ['common/utils/logger', 'logger', stub()],
  ['modules/calendar/calendar.service', 'calendarService', calendarService],
  ['common/services/activity-logger.service', 'activityLogger', stub()],
  ['common/services/client-lifecycle.service', 'clientLifecycleService', stub()],
  ['modules/quotes/quotes.service', 'quotesService', stub()],
  ['modules/projects/projects.service', 'projectsService', projectsService],
  ['modules/projects/live-invoice-sync.service', 'liveInvoiceSyncService', liveInvoiceSyncService],
  ['modules/projects/auto-invoice.service', 'autoInvoiceService', autoInvoiceService],
  ['modules/invoices/invoices.service', 'invoicesService', invoicesService],
  ['modules/invoices/invoice-defaults', 'getTenantInvoiceDefaults', async () => ({ depositPercent: 30 })],
  ['modules/leads/leads.service', 'leadsService', leadsService],
  ['modules/clients/clients.service', 'clientsService', stub()],
  ['modules/analytics/analytics.service', 'analyticsService', stub()],
  ['modules/analytics/analytics.repository', 'analyticsRepository', stub()],
  ['common/services/tenant-mailer.service', 'tenantMailerService', stub()],
  ['common/services/sms.service', 'smsService', stub()],
  ['modules/communication-logs/communication-log.service', 'communicationLogService', stub()],
  ['modules/leads/estimation-workflow.service', 'estimationWorkflowService', stub()],
  ['modules/leads/deal-conversion.service', 'dealConversionService', stub()],
  ['modules/leads/lead-automation.service', 'leadAutomationService', stub()],
  ['modules/proposals/stage3-workflow.service', 'stage3WorkflowService', stub()],
  ['modules/proposals/stage4-send-workflow.service', 'stage4SendWorkflowService', stub()],
  ['modules/proposals/proposal-reminder.service', 'proposalReminderService', stub()],
  ['modules/quotes/quote-signature-reminder.service', 'quoteSignatureReminderService', stub()],
  ['modules/projects/stage6-project-workflow.service', 'stage6ProjectWorkflowService', stub()],
  ['modules/folders/folders.service', 'foldersService', stub()],
  ['modules/projects/seed-project-stages', 'seedProjectStages', jest.fn()],
];
for (const [path, name, value] of dependencies) {
  jest.doMock(`../../src/${path}`, () => ({ [name]: value }));
}

const { AutomationService, isDealWonQuoteStatus } = require('../../src/modules/automation/automation.service');
const { Stage5ConversionWorkflowService } = require('../../src/modules/proposals/stage5-conversion-workflow.service');
const { ProposalAutomationService } = require('../../src/modules/quotes/proposal-automation.service');

const automation = new AutomationService();
automation.registerBuiltInNotifications();
automation.registerNewEventHandlers();

async function fire(event: string, payload: unknown) {
  for (const handler of handlers.get(event) || []) await handler(payload);
}

const quoteEvent = {
  tenantId: 'tenant-1', quoteId: 'quote-1', quoteNumber: 'QT-00007', leadId: 'lead-1',
  total: 3894.55, createdById: 'employee-1',
  items: [{ description: 'Roof replacement', quantity: 1, unitPrice: 3446.5, total: 3446.5 }],
};

beforeEach(() => {
  jest.clearAllMocks();
  db.lead.findFirst.mockResolvedValue({ status: 'PROPOSAL', convertedToClientId: null });
  db.client.findUnique.mockResolvedValue({ clientName: 'Pat Customer' });
  db.task.count.mockResolvedValue(1);
  db.employee.findUnique.mockResolvedValue(null);
  db.employee.findMany.mockResolvedValue([]);
  leadsService.convertToClient.mockResolvedValue({ clientId: 'client-1' });
  projectsService.ensureProjectForAcceptedQuote.mockResolvedValue({ id: 'project-1' });
  projectsService.findDealProject.mockResolvedValue(null);
  liveInvoiceSyncService.syncProjectInvoiceDraft.mockResolvedValue({ invoiceNumber: 'INV-0001' });
});

describe('quote won → deal-won chain (#24, #27)', () => {
  it('treats a customer e-signature (SIGNED) as a won deal', async () => {
    expect(isDealWonQuoteStatus('SIGNED')).toBe(true);
    expect(isDealWonQuoteStatus('ACCEPTED')).toBe(true);
    expect(isDealWonQuoteStatus('SENT')).toBe(false);

    await fire('quote.statusChanged', { ...quoteEvent, oldStatus: 'VIEWED', newStatus: 'SIGNED' });

    expect(leadsService.convertToClient).toHaveBeenCalledTimes(1);
    expect(leadsService.updateStatus).toHaveBeenCalledWith('lead-1', 'tenant-1', 'WON');
    expect(db.quote.updateMany).toHaveBeenCalledWith({
      where: { id: 'quote-1', tenantId: 'tenant-1', clientId: null },
      data: { clientId: 'client-1' },
    });
    expect(projectsService.ensureProjectForAcceptedQuote).toHaveBeenCalledTimes(1);
    expect(projectsService.ensureProjectForAcceptedQuote).toHaveBeenCalledWith('tenant-1', expect.objectContaining({
      quoteId: 'quote-1', clientId: 'client-1', leadId: 'lead-1', total: 3894.55,
    }), 'employee-1');
  });

  it('bills the deposit like an accepted proposal, never a second (possibly $0) invoice', async () => {
    await fire('quote.statusChanged', { ...quoteEvent, items: [], oldStatus: 'SENT', newStatus: 'ACCEPTED' });
    expect(autoInvoiceService.createDepositInvoice).toHaveBeenCalledTimes(1);
    expect(autoInvoiceService.createDepositInvoice).toHaveBeenCalledWith(expect.objectContaining({
      tenantId: 'tenant-1', projectId: 'project-1', clientId: 'client-1', contractValue: 3894.55,
    }));
    expect(liveInvoiceSyncService.syncProjectInvoiceDraft).not.toHaveBeenCalled();
    expect(invoicesService.create).not.toHaveBeenCalled();
    expect(projectsService.create).not.toHaveBeenCalled();
  });

  it('runs once: a SIGNED event after ACCEPTED does not repeat the chain', async () => {
    await fire('quote.statusChanged', { ...quoteEvent, oldStatus: 'ACCEPTED', newStatus: 'SIGNED' });
    expect(leadsService.convertToClient).not.toHaveBeenCalled();
    expect(projectsService.ensureProjectForAcceptedQuote).not.toHaveBeenCalled();
  });

  it('reuses the client of an already-converted lead', async () => {
    db.lead.findFirst.mockResolvedValue({ status: 'WON', convertedToClientId: 'client-9' });
    await fire('quote.statusChanged', { ...quoteEvent, oldStatus: 'SENT', newStatus: 'SIGNED' });
    expect(leadsService.convertToClient).not.toHaveBeenCalled();
    expect(projectsService.ensureProjectForAcceptedQuote).toHaveBeenCalledWith('tenant-1', expect.objectContaining({ clientId: 'client-9' }), 'employee-1');
  });

  it('lead.converted no longer creates a second job (the pipeline already did)', async () => {
    await fire('lead.converted', { tenantId: 'tenant-1', leadId: 'lead-1', leadName: 'Pat', clientId: 'client-1', clientType: 'INDIVIDUAL' });
    expect(db.project.create).not.toHaveBeenCalled();
    expect(db.project.findFirst).not.toHaveBeenCalled();
    expect(emit).not.toHaveBeenCalledWith('project.created', expect.anything());
  });
});

describe('proposal accepted → exactly one conversion (#25)', () => {
  const acceptance = {
    tenantId: 'tenant-1', proposalId: 'proposal-1', leadId: 'lead-1', leadName: 'Pat Customer',
    quoteId: 'quote-1', quoteNumber: 'QT-00007', total: 10000, salesRepId: 'employee-1',
  };

  beforeEach(() => {
    db.lead.findUnique.mockResolvedValue({ id: 'lead-1', firstName: 'Pat', lastName: 'Customer', status: 'PROPOSAL', convertedToClientId: null, assignedTo: null });
    db.proposal.findUnique.mockResolvedValue({ id: 'proposal-1', quoteId: 'quote-1', quote: { items: [] } });
    db.task.findMany.mockResolvedValue([]);
  });

  it('the proposal listener no longer starts a parallel deal.won conversion', async () => {
    const service = new ProposalAutomationService();
    await (service as any).handleProposalAccepted(acceptance);
    expect(emit).not.toHaveBeenCalledWith('deal.won', expect.anything());
  });

  it('Stage 5 converts through the locked lead conversion and ensures one job and one deposit', async () => {
    const service = new Stage5ConversionWorkflowService();
    await (service as any).handleProposalAccepted(acceptance);
    expect(leadsService.convertToClient).toHaveBeenCalledTimes(1);
    expect(projectsService.ensureProjectForAcceptedQuote).toHaveBeenCalledTimes(1);
    expect(projectsService.create).not.toHaveBeenCalled();
    expect(autoInvoiceService.createDepositInvoice).toHaveBeenCalledTimes(1);
    expect(autoInvoiceService.createDepositInvoice).toHaveBeenCalledWith(expect.objectContaining({ projectId: 'project-1', clientId: 'client-1' }));
    expect(invoicesService.create).not.toHaveBeenCalled();
    // Tasks are attached to the job.
    expect(tasksService.create).toHaveBeenCalledWith('tenant-1', expect.objectContaining({ projectId: 'project-1' }));
  });

  it('Stage 5 reuses an existing client instead of creating another', async () => {
    db.lead.findUnique.mockResolvedValue({ id: 'lead-1', firstName: 'Pat', lastName: 'Customer', convertedToClientId: 'client-9' });
    const service = new Stage5ConversionWorkflowService();
    await (service as any).handleProposalAccepted(acceptance);
    expect(leadsService.convertToClient).not.toHaveBeenCalled();
    expect(projectsService.ensureProjectForAcceptedQuote).toHaveBeenCalledWith('tenant-1', expect.objectContaining({ clientId: 'client-9' }), 'employee-1');
  });

  it('Stage 5 does not re-create tasks that already exist on the job', async () => {
    db.task.findMany.mockResolvedValue([{ title: 'Collect deposit – Pat Customer' }]);
    const service = new Stage5ConversionWorkflowService();
    await (service as any).handleProposalAccepted(acceptance);
    const titles = tasksService.create.mock.calls.map((call: any[]) => call[1].title);
    expect(titles).not.toContain('Collect deposit – Pat Customer');
    expect(titles).toContain('Order materials – Pat Customer');
  });
});

describe('Final-C: proposal accept / decline follow-through', () => {
  const acceptance = {
    tenantId: 'tenant-1', proposalId: 'proposal-1', leadId: 'lead-1', leadName: 'Pat Customer',
    quoteId: 'quote-1', quoteNumber: 'QT-00007', total: 10000, salesRepId: 'employee-1',
  };
  beforeEach(() => {
    db.lead.findUnique.mockResolvedValue({ id: 'lead-1', firstName: 'Pat', lastName: 'Customer', status: 'PROPOSAL', convertedToClientId: null, assignedTo: null });
    db.proposal.findUnique.mockResolvedValue({ id: 'proposal-1', quoteId: 'quote-1', quote: { items: [] } });
    db.task.findMany.mockResolvedValue([]);
    db.quote.updateMany.mockResolvedValue({ count: 1 });
    db.leadActivity.create.mockResolvedValue({});
  });

  it('accepting a proposal marks its quote ACCEPTED and links the client', async () => {
    await (new Stage5ConversionWorkflowService() as any).handleProposalAccepted(acceptance);
    expect(db.quote.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'quote-1', tenantId: 'tenant-1', status: { notIn: ['ACCEPTED', 'SIGNED'] } },
      data: expect.objectContaining({ status: 'ACCEPTED' }),
    }));
    expect(db.quote.updateMany).toHaveBeenCalledWith({ where: { id: 'quote-1', tenantId: 'tenant-1', clientId: null }, data: { clientId: 'client-1' } });
    expect(tasksService.create).toHaveBeenCalledWith('tenant-1', expect.objectContaining({ leadId: 'lead-1', clientId: 'client-1' }));
  });

  it('a reused job is not announced as "New Project Created"', async () => {
    projectsService.findDealProject.mockResolvedValue({ id: 'project-1' });
    db.employee.findMany.mockResolvedValue([{ userId: 'admin-user' }]);
    await (new Stage5ConversionWorkflowService() as any).handleProposalAccepted(acceptance);
    const titles = notificationsService.create.mock.calls.map(([n]: any[]) => n.title);
    expect(titles).toContain('📋 Project Won');
    expect(titles).not.toContain('📋 New Project Created');
  });

  it('a declined proposal gives the follow-up to the proposal creator, on the lead, with a timeline entry', async () => {
    db.lead.findUnique.mockResolvedValue({ id: 'lead-1', firstName: 'Pat', lastName: 'Customer', status: 'PROPOSAL', assignedToId: 'owner-emp', assignedTo: { userId: 'owner-user' } });
    db.proposal.findFirst.mockResolvedValue({ createdById: 'creator-emp', proposalNumber: 'PR-2026-0004' });
    db.quote.findFirst.mockResolvedValue({ createdById: 'quote-emp' });
    await (new ProposalAutomationService() as any).handleProposalDeclined({ tenantId: 'tenant-1', leadId: 'lead-1', quoteId: 'quote-1', quoteNumber: 'QT-00007' });
    expect(tasksService.create).toHaveBeenCalledWith('tenant-1', expect.objectContaining({ assignedToId: 'creator-emp', leadId: 'lead-1' }));
    expect(db.leadActivity.create).toHaveBeenCalledWith({ data: expect.objectContaining({ leadId: 'lead-1', title: 'Proposal PR-2026-0004 declined' }) });
  });

  it('falls back to the lead owner when the proposal has no creator', async () => {
    db.lead.findUnique.mockResolvedValue({ id: 'lead-1', firstName: 'Pat', lastName: 'Customer', status: 'LOST', assignedToId: 'owner-emp', assignedTo: { userId: 'owner-user' } });
    db.proposal.findFirst.mockResolvedValue(null);
    db.quote.findFirst.mockResolvedValue(null);
    await (new ProposalAutomationService() as any).handleProposalDeclined({ tenantId: 'tenant-1', leadId: 'lead-1', quoteId: 'quote-1', quoteNumber: 'QT-00007' });
    expect(tasksService.create).toHaveBeenCalledWith('tenant-1', expect.objectContaining({ assignedToId: 'owner-emp' }));
  });
});
