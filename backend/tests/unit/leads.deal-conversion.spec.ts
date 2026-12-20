jest.mock('../../src/config/database', () => ({
  prisma: {
    $transaction: jest.fn(), $queryRaw: jest.fn(),
    lead: { findFirst: jest.fn(), update: jest.fn() },
    client: { create: jest.fn() },
    project: { count: jest.fn(), findMany: jest.fn(), create: jest.fn() },
    contract: { count: jest.fn(), findMany: jest.fn(), create: jest.fn() },
    employee: { findMany: jest.fn() },
  },
}));
jest.mock('../../src/common/events/event-bus', () => ({ eventBus: { emit: jest.fn(), on: jest.fn() } }));
jest.mock('../../src/common/utils/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } }));
jest.mock('../../src/common/services/activity-logger.service', () => ({ activityLogger: { log: jest.fn() } }));
jest.mock('../../src/modules/notifications/notifications.service', () => ({ notificationsService: { create: jest.fn() } }));

import { prisma } from '../../src/config/database';
import { eventBus } from '../../src/common/events/event-bus';
import { DealConversionService } from '../../src/modules/leads/deal-conversion.service';

const db = prisma as any;
const lead = { id: 'lead-1', tenantId: 'tenant-1', firstName: 'Test', lastName: 'Customer', convertedToClientId: null };
const event = { tenantId: 'tenant-1', leadId: 'lead-1', leadName: 'Test Customer', quoteId: 'quote-1', total: 100 };
let handleDealWon: (data: typeof event) => Promise<void>;

beforeEach(() => {
  jest.resetAllMocks();
  db.$transaction.mockImplementation(async (callback: any) => callback(db));
  db.$queryRaw.mockResolvedValue([{ id: lead.id }]);
  db.lead.findFirst.mockResolvedValue(lead);
  db.client.create.mockResolvedValue({ id: 'client-1', clientName: 'Test Customer', clientType: 'INDIVIDUAL' });
  db.project.count.mockResolvedValue(0);
  db.project.findMany.mockResolvedValue([]);
  db.project.create.mockResolvedValue({ id: 'project-1', name: 'Roof repair' });
  db.contract.count.mockResolvedValue(0);
  db.contract.findMany.mockResolvedValue([]);
  db.contract.create.mockResolvedValue({ id: 'contract-1', title: 'Roof repair' });
  db.employee.findMany.mockResolvedValue([]);
  new DealConversionService().initialize();
  handleDealWon = (eventBus.on as jest.Mock).mock.calls[0][1];
});

describe('Automatic deal conversion', () => {
  it('scopes the lead lookup to the event tenant', async () => {
    db.lead.findFirst.mockResolvedValue(null);
    await handleDealWon(event);
    expect(db.lead.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'lead-1', tenantId: 'tenant-1' } }));
    expect(db.client.create).not.toHaveBeenCalled();
  });

  it('skips conversion if a manual request converted the lead while the event waited', async () => {
    db.lead.findFirst.mockResolvedValueOnce(lead).mockResolvedValueOnce({ convertedToClientId: 'existing-client' });
    await handleDealWon(event);
    expect(db.$queryRaw.mock.calls[0].slice(1)).toEqual(['lead-1', 'tenant-1']);
    expect(db.client.create).not.toHaveBeenCalled();
    expect(db.project.create).not.toHaveBeenCalled();
    expect(eventBus.emit).not.toHaveBeenCalled();
  });

  it('retains client, project and contract creation for an unconverted lead', async () => {
    await handleDealWon(event);
    expect(db.client.create).toHaveBeenCalledTimes(1);
    expect(db.project.create).toHaveBeenCalledTimes(1);
    expect(db.contract.create).toHaveBeenCalledTimes(1);
    expect(db.lead.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id_tenantId: { id: 'lead-1', tenantId: 'tenant-1' } } }));
    expect(eventBus.emit).toHaveBeenCalledWith('project.created', expect.objectContaining({ projectId: 'project-1', clientId: 'client-1' }));
  });
});
