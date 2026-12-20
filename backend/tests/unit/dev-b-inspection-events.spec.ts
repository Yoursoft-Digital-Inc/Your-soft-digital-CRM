jest.mock('../../src/config/database', () => ({ prisma: {} }));
jest.mock('../../src/modules/leads/inspections.repository', () => ({
  inspectionsRepository: { findById: jest.fn(), update: jest.fn() },
}));
jest.mock('../../src/modules/projects/projects.service', () => ({
  projectsService: { syncLeadInspectionToProject: jest.fn().mockResolvedValue(undefined) },
}));
jest.mock('../../src/modules/clients/clients.service', () => ({ clientsService: {} }));
jest.mock('../../src/modules/leads/leads.service', () => ({ leadsService: { create: jest.fn() } }));
jest.mock('../../src/modules/notifications/notifications.manager', () => ({ notificationManager: { notifyLeadAssigned: jest.fn() } }));
jest.mock('../../src/common/utils/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), debug: jest.fn(), error: jest.fn() } }));

import { inspectionsRepository } from '../../src/modules/leads/inspections.repository';
import { inspectionsService } from '../../src/modules/leads/inspections.service';
import { eventBus } from '../../src/common/events/event-bus';
import { leadsService } from '../../src/modules/leads/leads.service';
import { notificationManager } from '../../src/modules/notifications/notifications.manager';
import { leadsManager } from '../../src/modules/leads/leads.manager';

const repo = inspectionsRepository as any;
const row = (estimateStatus: string | null) => ({ id: 'i1', tenantId: 't1', leadId: 'lead-1', estimateStatus, inspectorName: 'Al', totalEstimate: 1200, createdAt: new Date(), updatedAt: new Date() });

let emit: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  emit = jest.spyOn(eventBus, 'emit').mockImplementation(() => true as any);
});
afterEach(() => emit.mockRestore());

describe('#28 an inspection whose estimate goes out completes the estimation step', () => {
  it('emits inspection.completed when the estimate status becomes Sent', async () => {
    repo.findById.mockResolvedValue(row('Draft'));
    repo.update.mockResolvedValue(row('Sent'));
    await inspectionsService.update('i1', 't1', { estimateStatus: 'Sent' } as any);
    expect(emit).toHaveBeenCalledWith('inspection.completed', expect.objectContaining({ leadId: 'lead-1', inspectionId: 'i1', totalEstimate: 1200 }));
  });

  it('does not emit again when it was already Sent', async () => {
    repo.findById.mockResolvedValue(row('Sent'));
    repo.update.mockResolvedValue(row('Accepted'));
    await inspectionsService.update('i1', 't1', { estimateStatus: 'Accepted' } as any);
    expect(emit).not.toHaveBeenCalledWith('inspection.completed', expect.anything());
  });
});

describe('#41 "New Lead Assigned" is sent once', () => {
  it('creating a lead does not notify the assignee directly (the lead.created automation does)', async () => {
    (leadsService.create as jest.Mock).mockResolvedValue({ id: 'lead-1', fullName: 'Jane Doe', assignedTo: { userId: 'user-2' } });
    await leadsManager.createLead({ headers: {}, query: {}, body: {}, employee: {} } as any, 't1', { firstName: 'Jane', lastName: 'Doe', assignedToId: 'emp-2' } as any, 'emp-1');
    expect(notificationManager.notifyLeadAssigned).not.toHaveBeenCalled();
  });
});
