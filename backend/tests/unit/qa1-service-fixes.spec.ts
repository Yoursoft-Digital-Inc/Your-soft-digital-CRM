// QA-1 findings in services and repositories:
//   #15 tasks/calendar "not found" → 404 NotFoundError, not a plain Error (500)
//   #14 invoices without a number get the tenant generator's next number
//   #9  a new contract value keeps the stored gross profit in step
//   #120 Activity Metrics follow-ups are counted, not hard-coded 0
//   #36 public reject carries the quote creator on quote.statusChanged
//   #34 proposal send reports the real delivery outcome

jest.mock('../../src/config/database', () => ({
  prisma: {
    task: { findFirst: jest.fn(), count: jest.fn() },
    calendarEvent: { findFirst: jest.fn(), count: jest.fn() },
    email: { count: jest.fn() },
    quote: { count: jest.fn(), update: jest.fn() },
    client: { findFirst: jest.fn() },
    invoice: { create: jest.fn() },
    project: { findFirst: jest.fn(), update: jest.fn() },
    lead: { findUnique: jest.fn() },
    roofEstimate: { findFirst: jest.fn() },
    tenantSettings: { findUnique: jest.fn() },
    $transaction: jest.fn(),
  },
}));
jest.mock('../../src/common/events/event-bus', () => ({ eventBus: { emit: jest.fn(), on: jest.fn() } }));
jest.mock('../../src/common/utils/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() } }));
jest.mock('../../src/common/services/activity-logger.service', () => ({ activityLogger: { log: jest.fn() } }));
jest.mock('../../src/modules/invoices/invoice-defaults', () => ({
  getTenantInvoiceDefaults: jest.fn(async () => ({ currency: 'CAD', invoicePrefix: 'INV-' })),
  generateTenantInvoiceNumber: jest.fn(async () => 'INV-0007'),
}));
jest.mock('../../src/modules/quotes/quote-schema-compat', () => ({
  buildQuoteSelect: jest.fn(),
  stripUnsupportedQuoteSignatureFields: jest.fn(async (data: unknown) => data),
}));
jest.mock('../../src/modules/quotes/quote-signature-reminder.service', () => ({ quoteSignatureReminderService: { cancelReminder: jest.fn() } }));
jest.mock('../../src/modules/proposals/proposals.repository', () => ({ proposalsRepository: { findById: jest.fn(), update: jest.fn() } }));
const deliver = jest.fn();
const recordDeliveryFailure = jest.fn();
jest.mock('../../src/modules/proposals/stage4-send-workflow.service', () => ({
  stage4SendWorkflowService: { deliver: (...args: unknown[]) => deliver(...args), recordDeliveryFailure: (...args: unknown[]) => recordDeliveryFailure(...args) },
}));

import { prisma } from '../../src/config/database';
import { eventBus } from '../../src/common/events/event-bus';
import { tasksRepository } from '../../src/modules/tasks/tasks.repository';
import { calendarRepository } from '../../src/modules/calendar/calendar.repository';
import { invoicesRepository } from '../../src/modules/invoices/invoices.repository';
import { projectsRepository } from '../../src/modules/projects/projects.repository';
import { analyticsRepository } from '../../src/modules/analytics/analytics.repository';
import { quotesService } from '../../src/modules/quotes/quotes.service';
import { proposalsService } from '../../src/modules/proposals/proposals.service';
import { proposalsRepository } from '../../src/modules/proposals/proposals.repository';

const db = prisma as any;
const emit = eventBus.emit as jest.Mock;

beforeEach(() => jest.clearAllMocks());

describe('missing tasks and calendar events are 404s (#15)', () => {
  beforeEach(() => {
    db.task.findFirst.mockResolvedValue(null);
    db.calendarEvent.findFirst.mockResolvedValue(null);
  });

  it.each([
    ['task update', () => tasksRepository.update('t-1', 'tenant-1', {} as any)],
    ['task status', () => tasksRepository.updateStatus('t-1', 'tenant-1', 'DONE' as any)],
    ['task delete', () => tasksRepository.delete('t-1', 'tenant-1')],
    ['task assign', () => tasksRepository.assign('t-1', 'tenant-1', null)],
    ['event update', () => calendarRepository.update('e-1', 'tenant-1', {} as any)],
    ['event status', () => calendarRepository.updateStatus('e-1', 'tenant-1', 'COMPLETED')],
    ['event delete', () => calendarRepository.delete('e-1', 'tenant-1')],
  ])('%s', async (_label, call) => {
    const error: any = await (call as () => Promise<unknown>)().catch((e) => e);
    expect(error.statusCode).toBe(404);
    expect(error.code).toBe('NOT_FOUND');
    expect(error.message).not.toContain('access denied');
  });
});

describe('one invoice number generator (#14)', () => {
  it('assigns the next tenant number when the request has none', async () => {
    db.client.findFirst.mockResolvedValue({ id: 'client-1' });
    db.invoice.create.mockResolvedValue({ id: 'inv-1' });
    await invoicesRepository.create('tenant-1', {
      clientId: 'client-1', dueDate: '2027-01-19T00:00:00.000Z',
      items: [{ description: 'Copy', quantity: 1, unitPrice: 100, amount: 100 }],
    } as any);
    expect(db.invoice.create.mock.calls[0][0].data.invoiceNumber).toBe('INV-0007');
  });
});

describe('gross profit follows the contract value (#9)', () => {
  it('recomputes gross profit and margin when the contract value changes', async () => {
    db.project.findFirst.mockResolvedValue({ id: 'p-1', actualCost: 1000 });
    db.project.update.mockResolvedValue({ id: 'p-1' });
    jest.spyOn(projectsRepository as any, 'ensureProject').mockResolvedValue({ id: 'p-1' });
    jest.spyOn(projectsRepository as any, 'validateReferences').mockResolvedValue(undefined);
    await projectsRepository.update('p-1', 'tenant-1', { contractValue: 5000 } as any);
    const { data } = db.project.update.mock.calls[0][0];
    expect(Number(data.grossProfit)).toBe(4000);
    expect(Number(data.profitMargin)).toBe(80);
  });
});

describe('Activity Metrics follow-ups (#120)', () => {
  it('counts follow-up tasks and calendar events instead of 0/0/0', async () => {
    db.email.count.mockResolvedValue(0);
    db.quote.count.mockResolvedValue(0);
    db.task.count.mockImplementation(async ({ where }: any) => (where.OR ? 2 : 5));
    db.calendarEvent.count.mockImplementation(async ({ where }: any) => (where.OR ? 1 : 4));
    const metrics = await analyticsRepository.getActivityMetrics('tenant-1');
    const followUps = metrics.find((m: any) => m.label === 'Follow-ups');
    expect(followUps).toEqual(expect.objectContaining({ today: 3, thisWeek: 3, thisMonth: 3 }));
    const followUpWhere = db.task.count.mock.calls.find(([arg]: any[]) => arg.where.OR)[0].where;
    expect(followUpWhere.OR).toEqual(expect.arrayContaining([{ title: { contains: 'follow up', mode: 'insensitive' } }]));
  });
});

describe('public estimate reject names the quote owner (#36)', () => {
  it('passes createdById on quote.statusChanged', async () => {
    jest.spyOn(quotesService as any, 'loadQuoteContractRecord').mockResolvedValue({
      id: 'quote-20', tenantId: 'tenant-1', quoteNumber: 'QT-00020', status: 'SENT', total: 100,
      clientId: null, leadId: 'lead-1', createdById: 'employee-7', items: [], auditTrail: {},
    });
    db.quote.update.mockResolvedValue({ id: 'quote-20' });
    await quotesService.respondToQuote('token', 'reject');
    expect(emit).toHaveBeenCalledWith('quote.statusChanged', expect.objectContaining({
      quoteId: 'quote-20', newStatus: 'REJECTED', createdById: 'employee-7',
    }));
  });
});

describe('proposal send reports the real outcome (#34)', () => {
  const repo = proposalsRepository as any;
  beforeEach(() => {
    repo.findById.mockResolvedValue({
      id: 'prop-4', leadId: 'lead-1', quoteId: 'quote-16', status: 'GENERATED', proposalNumber: 'PR-2026-0004',
      quote: { quoteNumber: 'QT-00016', total: 11300 },
    });
    db.lead.findUnique.mockResolvedValue({
      firstName: 'QAtwo', lastName: 'Esign', email: 'qa@example.test', phone: '+16045550100',
      assignedTo: { userId: 'user-1' },
    });
  });

  it('fails with the delivery reason, stays Generated and schedules no follow-up', async () => {
    deliver.mockResolvedValue({ delivered: false, reason: 'SMTP connection failed' });
    await expect(proposalsService.sendProposal('prop-4', 'tenant-1', 'email', 'emp-1'))
      .rejects.toThrow('Proposal was not delivered: SMTP connection failed');
    const statusUpdates = repo.update.mock.calls.filter(([, , data]: any[]) => data.status);
    expect(statusUpdates).toHaveLength(0);
    expect(emit).not.toHaveBeenCalledWith('proposal.sent', expect.anything());
    expect(recordDeliveryFailure).toHaveBeenCalledTimes(1);
  });

  it('marks Sent and starts the follow-ups only after delivery', async () => {
    deliver.mockResolvedValue({ delivered: true, reason: '' });
    const result = await proposalsService.sendProposal('prop-4', 'tenant-1', 'email', 'emp-1');
    expect(result).toEqual(expect.objectContaining({ status: 'SENT' }));
    expect(repo.update).toHaveBeenCalledWith('prop-4', 'tenant-1', expect.objectContaining({ status: 'SENT' }));
    expect(emit).toHaveBeenCalledWith('proposal.sent', expect.objectContaining({ proposalId: 'prop-4' }));
  });
});


describe('a repeat quote signature is a 409 conflict (Final-C low)', () => {
  it.each(['SIGNED', 'ACCEPTED', 'REJECTED'])('status %s → 409', async (status) => {
    jest.spyOn(quotesService as any, 'loadQuoteContractRecord').mockResolvedValue({
      id: 'quote-31', tenantId: 'tenant-1', quoteNumber: 'QT-00031', status, total: 100, items: [], auditTrail: {},
    });
    jest.spyOn(quotesService as any, 'isLegacyAcceptedAwaitingSignature').mockReturnValue(false);
    await expect(quotesService.respondToQuote('token', 'sign' as any)).rejects.toMatchObject({ statusCode: 409 });
  });

  it('a draft quote is still a 400', async () => {
    jest.spyOn(quotesService as any, 'loadQuoteContractRecord').mockResolvedValue({
      id: 'quote-32', tenantId: 'tenant-1', quoteNumber: 'QT-00032', status: 'DRAFT', total: 100, items: [], auditTrail: {},
    });
    await expect(quotesService.respondToQuote('token', 'sign' as any)).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe('moving a completed job back a stage reopens it (Final-C low)', () => {
  function runStage(stage: { slug: string; isCompleted: boolean }, current: { status: string; isCompleted: boolean }) {
    const tx: any = {
      projectStage: { findFirst: jest.fn().mockResolvedValue(stage) },
      project: { findFirst: jest.fn().mockResolvedValue(current), update: jest.fn().mockResolvedValue({ id: 'p-1' }) },
      projectStageHistory: { updateMany: jest.fn(), create: jest.fn() },
    };
    db.project.findFirst.mockResolvedValue({ id: 'p-1' });
    db.$transaction.mockImplementation((fn: any) => fn(tx));
    return projectsRepository.updateStage('p-1', 'tenant-1', 'stage-2').then(() => tx.project.update.mock.calls[0][0].data);
  }

  it('Completed → an open stage sets IN_PROGRESS and clears completion', async () => {
    const data = await runStage({ slug: 'in-progress', isCompleted: false }, { status: 'COMPLETED', isCompleted: true });
    expect(data).toEqual(expect.objectContaining({ status: 'IN_PROGRESS', isCompleted: false, completedAt: null }));
  });

  it('an open job moving between open stages keeps its status', async () => {
    const data = await runStage({ slug: 'scheduled', isCompleted: false }, { status: 'ACTIVE', isCompleted: false });
    expect(data.status).toBeUndefined();
  });
});
