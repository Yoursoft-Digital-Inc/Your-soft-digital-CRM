// #42: onboarding "create a job from a client" and Settings -> Email
// notifications are now read by the automation code.

jest.mock('../../src/config/database', () => ({
  prisma: { tenant: { findUnique: jest.fn() }, employee: { findFirst: jest.fn() } },
}));
jest.mock('../../src/common/events/event-bus', () => ({ eventBus: { emit: jest.fn(), on: jest.fn() } }));
jest.mock('../../src/common/utils/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() } }));
jest.mock('../../src/modules/notifications/notifications.service', () => ({ notificationsService: { create: jest.fn() } }));
jest.mock('../../src/modules/notifications/notifications.manager', () => ({ notificationManager: { createNotification: jest.fn().mockResolvedValue(undefined) } }));
jest.mock('../../src/common/services/tenant-mailer.service', () => ({
  tenantMailerService: { sendTenantEmail: jest.fn().mockResolvedValue({ sent: true }) },
}));
jest.mock('../../src/modules/tenants/tenant-preferences', () => ({
  getTenantWorkflowSettings: jest.fn(),
  getTenantNotificationPreferences: jest.fn(),
}));

import { eventBus } from '../../src/common/events/event-bus';
import { AutomationService } from '../../src/modules/automation/automation.service';
import { calendarService } from '../../src/modules/calendar/calendar.service';
import { tenantMailerService } from '../../src/common/services/tenant-mailer.service';
import { notificationManager } from '../../src/modules/notifications/notifications.manager';
import { getTenantNotificationPreferences, getTenantWorkflowSettings } from '../../src/modules/tenants/tenant-preferences';

beforeEach(() => jest.clearAllMocks());

function handlerFor(name: string) {
  const call = (eventBus.on as jest.Mock).mock.calls.find(([event]) => event === name);
  if (!call) throw new Error(`no handler for ${name}`);
  return call[1];
}

describe('client.created respects autoCreateProjectFromClient', () => {
  it('does not bootstrap a job when the switch is off', async () => {
    const service = new AutomationService();
    (service as any).registerBuiltInNotifications();
    const lookup = jest.spyOn(service as any, 'findLatestAcceptedQuoteForClient').mockResolvedValue(null);

    (getTenantWorkflowSettings as jest.Mock).mockResolvedValue({ autoCreateProjectFromClient: false });
    await handlerFor('client.created')({ tenantId: 't-1', clientId: 'c-1', clientName: 'Ann', clientType: 'RESIDENTIAL' });
    expect(lookup).not.toHaveBeenCalled();

    (getTenantWorkflowSettings as jest.Mock).mockResolvedValue({ autoCreateProjectFromClient: true });
    await handlerFor('client.created')({ tenantId: 't-1', clientId: 'c-1', clientName: 'Ann', clientType: 'RESIDENTIAL' });
    expect(lookup).toHaveBeenCalledWith('t-1', 'c-1');
  });
});

describe('staff emails respect emailNotifications', () => {
  const event = {
    id: 'e-1', title: 'Kickoff', startTime: new Date('2026-12-21T15:00:00Z'), endTime: null, timezone: 'UTC',
    createdBy: { userId: 'u-0', user: { firstName: 'Bo', lastName: 'Lee' } },
    attendees: [{ employeeId: 'emp-1', employee: { userId: 'u-1', user: { email: 'crew@example.com', firstName: 'Cy', lastName: 'Ro' } } }],
  };

  it('keeps the in-app notification but sends no email when email notifications are off', async () => {
    (getTenantNotificationPreferences as jest.Mock).mockResolvedValue({ emailNotifications: false });
    await (calendarService as any).sendAttendeeNotifications('t-1', event, 'created');
    expect(notificationManager.createNotification).toHaveBeenCalledTimes(1);
    expect(tenantMailerService.sendTenantEmail).not.toHaveBeenCalled();

    (getTenantNotificationPreferences as jest.Mock).mockResolvedValue({ emailNotifications: true });
    await (calendarService as any).sendAttendeeNotifications('t-1', event, 'created');
    expect(tenantMailerService.sendTenantEmail).toHaveBeenCalledTimes(1);
  });
});
