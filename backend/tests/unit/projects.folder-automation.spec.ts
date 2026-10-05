export {};

const dependencies: [string, string][] = [
  ['modules/notifications/notifications.service', 'notificationsService'],
  ['modules/tasks/tasks.service', 'tasksService'],
  ['common/utils/logger', 'logger'],
  ['modules/calendar/calendar.service', 'calendarService'],
  ['common/services/activity-logger.service', 'activityLogger'],
  ['common/services/client-lifecycle.service', 'clientLifecycleService'],
  ['modules/quotes/quotes.service', 'quotesService'],
  ['modules/projects/projects.service', 'projectsService'],
  ['modules/invoices/invoices.service', 'invoicesService'],
  ['modules/leads/leads.service', 'leadsService'],
  ['modules/analytics/analytics.service', 'analyticsService'],
  ['modules/analytics/analytics.repository', 'analyticsRepository'],
  ['common/services/tenant-mailer.service', 'tenantMailerService'],
  ['common/services/sms.service', 'smsService'],
  ['modules/communication-logs/communication-log.service', 'communicationLogService'],
  ['modules/leads/estimation-workflow.service', 'estimationWorkflowService'],
  ['modules/quotes/proposal-automation.service', 'proposalAutomationService'],
  ['modules/leads/deal-conversion.service', 'dealConversionService'],
  ['modules/leads/lead-automation.service', 'leadAutomationService'],
  ['modules/proposals/stage3-workflow.service', 'stage3WorkflowService'],
  ['modules/proposals/stage4-send-workflow.service', 'stage4SendWorkflowService'],
  ['modules/proposals/proposal-reminder.service', 'proposalReminderService'],
  ['modules/quotes/quote-signature-reminder.service', 'quoteSignatureReminderService'],
  ['modules/proposals/stage5-conversion-workflow.service', 'stage5ConversionWorkflowService'],
  ['modules/projects/stage6-project-workflow.service', 'stage6ProjectWorkflowService'],
];
for (const [path, name] of dependencies) {
  jest.doMock(`../../src/${path}`, () => ({ [name]: new Proxy({}, { get: () => jest.fn() }) }));
}
const handlers = new Map<string, Function>();
const createFolder = jest.fn();
const createFile = jest.fn();
jest.doMock('../../src/common/events/event-bus', () => ({ eventBus: { on: (event: string, handler: Function) => handlers.set(event, handler) } }));
jest.doMock('../../src/config/database', () => ({ prisma: { employee: { findMany: async () => [] } } }));
jest.doMock('../../src/modules/folders/folders.service', () => ({ foldersService: { create: createFolder } }));
jest.doMock('../../src/modules/files/files.service', () => ({ filesService: { create: createFile } }));
jest.doMock('../../src/modules/projects/seed-project-stages', () => ({ seedProjectStages: jest.fn() }));

it('creates a real folder rather than a zero-byte application file for new projects', async () => {
  const { AutomationService } = require('../../src/modules/automation/automation.service');
  const service = new AutomationService();
  service.registerBuiltInNotifications();
  await handlers.get('project.created')!({ tenantId: 'tenant-1', projectId: 'project-1', projectName: 'QA Roof Audit' });
  expect(createFolder).toHaveBeenCalledWith('tenant-1', { name: 'QA Roof Audit - Project Documents' });
  expect(createFile).not.toHaveBeenCalled();
});
