// QA #29: jobs created by hand got no automation; completing a job did nothing.
// QA #28: nothing emitted ai_estimate.completed; starting estimation twice
//         duplicated inspections and estimates.

jest.mock('../../src/config/database', () => ({
  prisma: {
    employee: { findFirst: jest.fn() },
    leadInspection: { findFirst: jest.fn(), create: jest.fn() },
    roofEstimate: { findFirst: jest.fn(), create: jest.fn() },
    lead: { update: jest.fn() },
    quote: { findFirst: jest.fn(), create: jest.fn() },
  },
}));
jest.mock('../../src/common/events/event-bus', () => ({ eventBus: { emit: jest.fn(), on: jest.fn() } }));
jest.mock('../../src/common/utils/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() } }));
jest.mock('../../src/common/services/activity-logger.service', () => ({ activityLogger: { log: jest.fn() } }));
jest.mock('../../src/modules/projects/projects.repository', () => ({
  projectsRepository: {
    create: jest.fn(), findById: jest.fn(), update: jest.fn(), updateStatus: jest.fn(),
    getTasks: jest.fn(), createTask: jest.fn(), recalculateFinancials: jest.fn(),
  },
}));
jest.mock('../../src/modules/projects/live-invoice-sync.service', () => ({ liveInvoiceSyncService: { syncProjectInvoiceDraft: jest.fn() } }));
jest.mock('../../src/modules/projects/seed-project-stages', () => ({ seedProjectStages: jest.fn() }));
jest.mock('../../src/modules/roof-estimator/roof-estimator.repository', () => ({
  roofEstimatorRepository: { create: jest.fn(), findById: jest.fn(), update: jest.fn() },
}));
jest.mock('../../src/modules/notifications/notifications.service', () => ({ notificationsService: { create: jest.fn() } }));
jest.mock('../../src/modules/tasks/tasks.service', () => ({ tasksService: { create: jest.fn() } }));
jest.mock('../../src/modules/calendar/calendar.service', () => ({ calendarService: { create: jest.fn() } }));

import { prisma } from '../../src/config/database';
import { eventBus } from '../../src/common/events/event-bus';
import { projectsRepository } from '../../src/modules/projects/projects.repository';
import { roofEstimatorRepository } from '../../src/modules/roof-estimator/roof-estimator.repository';
import { projectsService } from '../../src/modules/projects/projects.service';
import { roofEstimatorService } from '../../src/modules/roof-estimator/roof-estimator.service';
import { EstimationWorkflowService } from '../../src/modules/leads/estimation-workflow.service';

const db = prisma as any;
const repo = projectsRepository as any;
const emit = eventBus.emit as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  repo.getTasks.mockResolvedValue([]);
});

describe('project events (#29)', () => {
  it('a hand-made job emits project.created with the assignee login', async () => {
    const project = { id: 'p-1', name: 'Smith re-roof', clientId: 'c-1', projectManagerId: 'emp-1', customFields: {} };
    repo.create.mockResolvedValue(project);
    repo.findById.mockResolvedValue(project);
    db.employee.findFirst.mockResolvedValue({ userId: 'user-1' });
    await projectsService.create('tenant-1', { name: 'Smith re-roof', projectManagerId: 'emp-1' });
    expect(emit).toHaveBeenCalledWith('project.created', {
      tenantId: 'tenant-1', projectId: 'p-1', projectName: 'Smith re-roof', clientId: 'c-1', assignedToUserId: 'user-1',
    });
  });

  it('job templates do not start job automation', async () => {
    const template = { id: 't-1', name: 'Template', customFields: { jobTemplate: true, notifications: { createTasksFromTemplate: false } } };
    repo.create.mockResolvedValue(template);
    repo.findById.mockResolvedValue(template);
    await projectsService.create('tenant-1', { name: 'Template' });
    expect(emit).not.toHaveBeenCalledWith('project.created', expect.anything());
  });

  it('changing the status emits project.statusChanged', async () => {
    repo.findById.mockResolvedValueOnce({ id: 'p-1', status: 'ACTIVE' }).mockResolvedValue({ id: 'p-1', status: 'COMPLETED', name: 'Job' });
    repo.updateStatus.mockResolvedValue({ id: 'p-1', status: 'COMPLETED', name: 'Job', clientId: 'c-1' });
    await projectsService.updateStatus('p-1', 'tenant-1', 'COMPLETED');
    expect(emit).toHaveBeenCalledWith('project.statusChanged', expect.objectContaining({
      projectId: 'p-1', previousStatus: 'ACTIVE', newStatus: 'COMPLETED',
    }));
  });

  it('an unchanged status emits nothing', async () => {
    repo.findById.mockResolvedValue({ id: 'p-1', status: 'ACTIVE' });
    repo.updateStatus.mockResolvedValue({ id: 'p-1', status: 'ACTIVE' });
    await projectsService.updateStatus('p-1', 'tenant-1', 'ACTIVE');
    expect(emit).not.toHaveBeenCalledWith('project.statusChanged', expect.anything());
  });
});

describe('estimation chain (#28)', () => {
  const rer = roofEstimatorRepository as any;

  it('a finished AI estimate for a lead emits ai_estimate.completed once', async () => {
    rer.findById.mockResolvedValue({ id: 'e-1', leadId: 'lead-1', roofAreaSqft: 0 });
    rer.update.mockResolvedValue({ id: 'e-1', leadId: 'lead-1', roofAreaSqft: 2100, totalEstimate: 15000 });
    await roofEstimatorService.update('e-1', 'tenant-1', { roofAreaSqft: 2100 } as any);
    expect(emit).toHaveBeenCalledWith('ai_estimate.completed', expect.objectContaining({ leadId: 'lead-1', estimateId: 'e-1' }));

    emit.mockClear();
    rer.findById.mockResolvedValue({ id: 'e-1', leadId: 'lead-1', roofAreaSqft: 2100 });
    await roofEstimatorService.update('e-1', 'tenant-1', { notes: 'x' } as any);
    expect(emit).not.toHaveBeenCalledWith('ai_estimate.completed', expect.anything());
  });

  it('starting estimation again does not duplicate the inspection or estimate', async () => {
    db.leadInspection.findFirst.mockResolvedValue({ id: 'insp-1' });
    db.roofEstimate.findFirst.mockResolvedValue({ id: 'e-1' });
    const service = new EstimationWorkflowService();
    await (service as any).handleLeadQualified({
      tenantId: 'tenant-1', leadId: 'lead-1', leadName: 'Pat', estimationMethod: 'BOTH', propertyAddress: '1 Main St',
    });
    expect(db.leadInspection.create).not.toHaveBeenCalled();
    expect(db.roofEstimate.create).not.toHaveBeenCalled();
  });
});
