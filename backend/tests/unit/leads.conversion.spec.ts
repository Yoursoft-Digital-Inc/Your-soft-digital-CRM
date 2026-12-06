jest.mock('../../src/config/database', () => ({
  prisma: {
    $transaction: jest.fn(), $queryRaw: jest.fn(),
    lead: { findFirst: jest.fn(), update: jest.fn() },
    client: { create: jest.fn() }, contact: { create: jest.fn() },
    leadActivity: { create: jest.fn() },
  },
}));
jest.mock('../../src/modules/leads/leads.repository', () => ({ leadsRepository: { findById: jest.fn() } }));
jest.mock('../../src/common/events/event-bus', () => ({ eventBus: { emit: jest.fn() } }));
jest.mock('../../src/common/utils/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), debug: jest.fn() } }));
jest.mock('../../src/common/services/client-lifecycle.service', () => ({ clientLifecycleService: { progressTo: jest.fn() } }));
jest.mock('../../src/common/services/activity-logger.service', () => ({ activityLogger: { log: jest.fn() } }));
jest.mock('../../src/modules/projects/projects.service', () => ({ projectsService: { ensureProjectForConvertedLead: jest.fn() } }));
jest.mock('../../src/modules/leads/duplicate-detection.service', () => ({ duplicateDetectionService: {} }));

import { prisma } from '../../src/config/database';
import { leadsRepository } from '../../src/modules/leads/leads.repository';
import { LeadsService } from '../../src/modules/leads/leads.service';
import { projectsService } from '../../src/modules/projects/projects.service';
import { eventBus } from '../../src/common/events/event-bus';

const db = prisma as any;
const service = new LeadsService();
const lead = { id: 'lead-1', tenantId: 'tenant-1', firstName: 'Test', lastName: 'Customer', status: 'QUALIFIED', convertedToClientId: null };

beforeEach(() => {
  jest.resetAllMocks();
  (leadsRepository.findById as jest.Mock).mockResolvedValue(lead);
  db.$transaction.mockImplementation(async (callback: any) => callback(db));
  db.$queryRaw.mockResolvedValue([{ id: 'lead-1' }]);
  db.lead.findFirst.mockResolvedValue(lead);
  db.client.create.mockResolvedValue({ id: 'client-1', clientName: 'Test Customer', clientType: 'INDIVIDUAL' });
  (projectsService.ensureProjectForConvertedLead as jest.Mock).mockResolvedValue({ id: 'project-1' });
});

describe('Lead conversion', () => {
  it('rejects an already converted lead even after its status changes away from WON', async () => {
    (leadsRepository.findById as jest.Mock).mockResolvedValue({ ...lead, status: 'CONTACTED', convertedToClientId: 'client-existing' });
    await expect(service.convertToClient('lead-1', 'tenant-1', { clientType: 'INDIVIDUAL' })).rejects.toThrow(/already been converted/);
    expect(db.client.create).not.toHaveBeenCalled();
  });

  it('rechecks conversion after locking to reject a concurrent conversion', async () => {
    db.lead.findFirst.mockResolvedValue({ ...lead, convertedToClientId: 'client-existing' });
    await expect(service.convertToClient('lead-1', 'tenant-1', { clientType: 'INDIVIDUAL' })).rejects.toThrow(/already been converted/);
    expect(db.$queryRaw.mock.calls[0].slice(1)).toEqual(['lead-1', 'tenant-1']);
    expect(db.client.create).not.toHaveBeenCalled();
    expect(eventBus.emit).not.toHaveBeenCalled();
  });

  it('creates one client and links the converted lead to the project pipeline', async () => {
    const result = await service.convertToClient('lead-1', 'tenant-1', { clientType: 'INDIVIDUAL' }, 'user-1');
    expect(result.clientId).toBe('client-1');
    expect(db.client.create).toHaveBeenCalledTimes(1);
    expect(db.lead.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id_tenantId: { id: 'lead-1', tenantId: 'tenant-1' } } }));
    expect(projectsService.ensureProjectForConvertedLead).toHaveBeenCalledWith('tenant-1', { leadId: 'lead-1', clientId: 'client-1' }, 'user-1');
  });
});
