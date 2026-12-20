export {};

// QA-1 findings in the automation engine:
//   #7  lead LOST → its never-won jobs are archived
//   #12 one full payment → one notification per person, amounts as currency
//   #13 re-entering Completed → no second "Payment follow-up" event
//   #36 public estimate reject → follow-up goes to the quote's creator

const handlers = new Map<string, Function[]>();
jest.doMock('../../src/common/events/event-bus', () => ({
  eventBus: {
    on: (event: string, handler: Function) => handlers.set(event, [...(handlers.get(event) || []), handler]),
    emit: jest.fn(),
  },
}));

const db: any = {
  invoice: { findUnique: jest.fn(), findFirst: jest.fn(), findMany: jest.fn() },
  client: { findUnique: jest.fn() },
  project: { findUnique: jest.fn(), findFirst: jest.fn() },
  employee: { findMany: jest.fn(), findFirst: jest.fn(), findUnique: jest.fn() },
  calendarEvent: { findFirst: jest.fn() },
  task: { findFirst: jest.fn(), findMany: jest.fn(), updateMany: jest.fn() },
  $executeRaw: jest.fn(),
};
jest.doMock('../../src/config/database', () => ({ prisma: db }));

const projectsService = { archiveJobsForLostLead: jest.fn() };
const notificationsService = { create: jest.fn() };
const calendarService = { create: jest.fn() };
const tasksService = { create: jest.fn() };
const autoInvoiceService = { createFinalInvoice: jest.fn() };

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
  ['modules/projects/live-invoice-sync.service', 'liveInvoiceSyncService', stub()],
  ['modules/projects/auto-invoice.service', 'autoInvoiceService', autoInvoiceService],
  ['modules/invoices/invoices.service', 'invoicesService', stub()],
  ['modules/invoices/invoice-defaults', 'getTenantInvoiceDefaults', async () => ({ depositPercent: 30 })],
  ['modules/leads/leads.service', 'leadsService', stub()],
  ['modules/clients/clients.service', 'clientsService', stub()],
  ['modules/analytics/analytics.service', 'analyticsService', stub()],
  ['modules/analytics/analytics.repository', 'analyticsRepository', stub()],
  ['common/services/tenant-mailer.service', 'tenantMailerService', stub()],
  ['common/services/sms.service', 'smsService', stub()],
  ['modules/communication-logs/communication-log.service', 'communicationLogService', stub()],
  ['modules/leads/estimation-workflow.service', 'estimationWorkflowService', stub()],
  ['modules/leads/deal-conversion.service', 'dealConversionService', stub()],
  ['modules/leads/lead-automation.service', 'leadAutomationService', stub()],
  ['modules/quotes/proposal-automation.service', 'proposalAutomationService', stub()],
  ['modules/proposals/stage3-workflow.service', 'stage3WorkflowService', stub()],
  ['modules/proposals/stage4-send-workflow.service', 'stage4SendWorkflowService', stub()],
  ['modules/proposals/stage5-conversion-workflow.service', 'stage5ConversionWorkflowService', stub()],
  ['modules/proposals/proposal-reminder.service', 'proposalReminderService', stub()],
  ['modules/quotes/quote-signature-reminder.service', 'quoteSignatureReminderService', stub()],
  ['modules/projects/stage6-project-workflow.service', 'stage6ProjectWorkflowService', stub()],
  ['modules/folders/folders.service', 'foldersService', stub()],
  ['modules/projects/seed-project-stages', 'seedProjectStages', jest.fn()],
];
for (const [path, name, value] of dependencies) {
  jest.doMock(`../../src/${path}`, () => ({ [name]: value }));
}
jest.doMock('../../src/common/utils/tenant-time', () => ({
  getTenantTimezone: async () => 'America/Vancouver',
  businessDayAt: () => new Date('2026-12-21T17:00:00Z'),
  leadFollowUpStart: () => new Date('2026-12-21T17:00:00Z'),
  zonedParts: () => ({}),
  zonedTimeToUtc: () => new Date(),
  tenantSlot: async () => new Date('2027-01-04T17:00:00Z'),
  calendarDayAt: () => new Date('2027-01-04T17:00:00Z'),
}));

const { AutomationService, formatMoney } = require('../../src/modules/automation/automation.service');
const automation = new AutomationService();
automation.registerBuiltInNotifications();
automation.registerNewEventHandlers();

async function fire(event: string, payload: unknown) {
  for (const handler of handlers.get(event) || []) await handler(payload);
}

beforeEach(() => {
  jest.clearAllMocks();
  db.employee.findMany.mockResolvedValue([{ userId: 'admin-user' }, { userId: 'recorder-user' }]);
  db.client.findUnique.mockResolvedValue({ clientName: 'QA2-Esign Co' });
  db.invoice.findUnique.mockResolvedValue({ total: 11.3, amountPaid: 11.3, currency: 'CAD', client: { clientName: 'QA2-Esign Co', id: 'client-1' }, notes: null });
  db.invoice.findFirst.mockResolvedValue({ currency: 'CAD' });
  db.invoice.findMany.mockResolvedValue([]);
  db.task.findMany.mockResolvedValue([]);
  db.$executeRaw.mockResolvedValue(1);
});

describe('formatMoney (#12)', () => {
  it('always shows two decimals with the currency', () => {
    expect(formatMoney(11.3, 'CAD')).toBe('$11.30');
    expect(formatMoney(3390, 'CAD')).toBe('$3,390.00');
    expect(formatMoney(5, 'USD')).toBe('US$5.00');
  });
});

describe('one full payment → one notification each (#12)', () => {
  it('the PAID status change sends no notifications of its own', async () => {
    await fire('invoice.statusChanged', {
      tenantId: 'tenant-1', invoiceId: 'inv-1', invoiceNumber: 'QA2-INV-API1',
      oldStatus: 'SENT', newStatus: 'PAID', clientId: 'client-1', ownerUserId: 'recorder-user',
    });
    expect(notificationsService.create).not.toHaveBeenCalled();
  });

  it('payment.received notifies the recorder once and each other admin once, as currency', async () => {
    await fire('payment.received', {
      tenantId: 'tenant-1', invoiceId: 'inv-1', invoiceNumber: 'QA2-INV-API1',
      clientId: 'client-1', amount: 11.3, paidByUserId: 'recorder-user',
    });
    const calls = notificationsService.create.mock.calls.map(([n]: any[]) => n);
    expect(calls.filter((n: any) => n.userId === 'recorder-user')).toHaveLength(1);
    expect(calls.filter((n: any) => n.userId === 'admin-user')).toHaveLength(1);
    for (const n of calls) {
      expect(n.message).toContain('$11.30');
      expect(n.message).not.toMatch(/\$11\.3(?!0)/);
    }
  });
});

describe('one settling payment → one notification per person (Final-C #1)', () => {
  it('PAID status change + payment.received together notify each person once', async () => {
    db.invoice.findUnique.mockResolvedValue({ total: 11.3, amountPaid: 11.3, currency: 'CAD', projectId: 'project-1', client: { clientName: 'QA2-Esign Co', id: 'client-1' }, notes: null });
    await fire('invoice.statusChanged', {
      tenantId: 'tenant-1', invoiceId: 'inv-1', invoiceNumber: 'INV-0009',
      oldStatus: 'SENT', newStatus: 'PAID', clientId: 'client-1', ownerUserId: 'assignee-user',
    });
    await fire('payment.received', {
      tenantId: 'tenant-1', invoiceId: 'inv-1', invoiceNumber: 'INV-0009',
      clientId: 'client-1', amount: 11.3, paidByUserId: 'recorder-user',
    });
    const perUser = new Map<string, number>();
    for (const [n] of notificationsService.create.mock.calls as any[]) perUser.set(n.userId, (perUser.get(n.userId) || 0) + 1);
    for (const count of perUser.values()) expect(count).toBe(1);
    expect(perUser.get('recorder-user')).toBe(1);
    expect(perUser.get('admin-user')).toBe(1);
  });
});

describe('job completion side effects (#13, Final-C #2/#3)', () => {
  const completed = {
    tenantId: 'tenant-1', projectId: 'project-1', projectName: 'Roof Replacement - QAtwo Esign',
    previousStatus: 'IN_PROGRESS', newStatus: 'COMPLETED', clientId: 'client-1',
  };
  beforeEach(() => {
    db.project.findUnique.mockResolvedValue({ budget: 2260, clientId: 'client-1', client: { clientName: 'QA2-Esign Co' }, members: [], tasks: [] });
    db.invoice.findFirst
      .mockResolvedValueOnce({ id: 'inv-deposit' })
      .mockResolvedValue({ id: 'inv-final', invoiceNumber: 'INV-0004', total: 1582, currency: 'CAD' });
    db.invoice.findMany.mockResolvedValue([{ id: 'inv-final', invoiceNumber: 'INV-0004', amountDue: 1582, currency: 'CAD' }]);
    db.calendarEvent.findFirst.mockResolvedValue(null);
  });

  it('first completion: one payment task + event, review task, notification with the final invoice amount', async () => {
    await fire('project.statusChanged', completed);
    const followUps = calendarService.create.mock.calls.filter(([, e]: any[]) => String(e.title).includes('Payment follow-up'));
    expect(followUps).toHaveLength(1);
    expect(followUps[0][1]).toEqual(expect.objectContaining({ category: 'PAYMENT', clientId: 'client-1' }));
    const titles = tasksService.create.mock.calls.map(([, t]: any[]) => t.title);
    expect(titles.filter((t: string) => t.startsWith('Collect final payment'))).toHaveLength(1);
    expect(titles.filter((t: string) => t.includes('Post-project review'))).toHaveLength(1);
    const admin = notificationsService.create.mock.calls.map(([n]: any[]) => n).find((n: any) => n.userId === 'admin-user');
    expect(admin.title).toBe('🎉 Project Completed — Final Invoice Drafted');
    expect(admin.message).toContain('INV-0004 for $1,582.00');
    expect(admin.message).not.toContain('2,260');
  });

  it('re-entering Completed adds no review task, notification or second follow-up', async () => {
    db.$executeRaw.mockResolvedValue(0); // completion automation already claimed
    db.calendarEvent.findFirst.mockResolvedValue({ id: 'event-1' });
    db.task.findMany.mockResolvedValue([{ id: 'task-1', title: 'Collect final payment – Roof Replacement - QAtwo Esign' }]);
    await fire('project.statusChanged', completed);
    expect(calendarService.create).not.toHaveBeenCalled();
    expect(tasksService.create).not.toHaveBeenCalled();
    expect(notificationsService.create).not.toHaveBeenCalled();
  });

  it('a job with nothing owed gets no payment follow-up and says so', async () => {
    db.project.findUnique.mockResolvedValue({ budget: 0, clientId: 'client-1', client: { clientName: 'QA2-Esign Co' }, members: [], tasks: [] });
    db.invoice.findMany.mockResolvedValue([]);
    await fire('project.statusChanged', completed);
    expect(calendarService.create).not.toHaveBeenCalled();
    const admin = notificationsService.create.mock.calls.map(([n]: any[]) => n).find((n: any) => n.userId === 'admin-user');
    expect(admin.title).toBe('🎉 Project Completed');
    expect(admin.message).toContain('No billing');
  });

  it('the final payment closes the open payment task', async () => {
    db.invoice.findUnique.mockResolvedValue({ total: 1582, amountPaid: 1582, currency: 'CAD', projectId: 'project-1', client: { clientName: 'QA2-Esign Co', id: 'client-1' }, notes: null });
    db.invoice.findMany.mockResolvedValue([]);
    db.project.findFirst.mockResolvedValue({ status: 'COMPLETED' });
    db.task.findMany.mockResolvedValue([{ id: 'task-1', title: 'Collect final payment – X' }, { id: 'task-2', title: 'Issue warranty' }]);
    db.task.updateMany.mockResolvedValue({ count: 1 });
    await fire('invoice.statusChanged', { tenantId: 'tenant-1', invoiceId: 'inv-final', invoiceNumber: 'INV-0004', oldStatus: 'SENT', newStatus: 'PAID', clientId: 'client-1' });
    expect(db.task.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { tenantId: 'tenant-1', id: { in: ['task-1'] } } }));
  });
});

describe('lead lost → never-won jobs archived (#7)', () => {
  it('archives through the projects service on LOST only', async () => {
    projectsService.archiveJobsForLostLead.mockResolvedValue(1);
    await fire('lead.statusChanged', { tenantId: 'tenant-1', leadId: 'lead-1', leadName: 'QA Lost', oldStatus: 'PROPOSAL', newStatus: 'LOST' });
    expect(projectsService.archiveJobsForLostLead).toHaveBeenCalledWith('tenant-1', 'lead-1');

    projectsService.archiveJobsForLostLead.mockClear();
    await fire('lead.statusChanged', { tenantId: 'tenant-1', leadId: 'lead-1', leadName: 'QA Lost', oldStatus: 'NEW', newStatus: 'CONTACTED' });
    expect(projectsService.archiveJobsForLostLead).not.toHaveBeenCalled();
  });
});

describe('rejected estimate follow-up is assigned (#36)', () => {
  it('assigns the task to the quote creator carried on the event', async () => {
    db.task.findFirst.mockResolvedValue(null);
    db.employee.findFirst.mockResolvedValue({ userId: 'creator-user' });
    await fire('quote.statusChanged', {
      tenantId: 'tenant-1', quoteId: 'quote-20', quoteNumber: 'QT-00020', oldStatus: 'SENT', newStatus: 'REJECTED',
      total: 100, items: [], createdById: 'employee-7',
    });
    expect(tasksService.create).toHaveBeenCalledWith('tenant-1', expect.objectContaining({
      title: 'Follow up on rejected estimate QT-00020', assignedToId: 'employee-7',
    }));
    expect(notificationsService.create).toHaveBeenCalledWith(expect.objectContaining({ userId: 'creator-user', title: 'Estimate rejected' }));
  });
});
