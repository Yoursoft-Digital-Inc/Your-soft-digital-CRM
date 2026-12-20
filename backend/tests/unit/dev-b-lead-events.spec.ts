jest.mock('../../src/config/database', () => ({
  prisma: {
    lead: { update: jest.fn(), findFirst: jest.fn(), findMany: jest.fn(), updateMany: jest.fn() },
    leadActivity: { create: jest.fn().mockResolvedValue({}) },
    tenant: { findUnique: jest.fn() },
    tenantSettings: { findUnique: jest.fn() },
    employee: { findMany: jest.fn().mockResolvedValue([]) },
    leadSource: { findFirst: jest.fn() },
  },
}));
jest.mock('../../src/modules/leads/leads.repository', () => ({
  leadsRepository: {
    findById: jest.fn(),
    update: jest.fn(),
    create: jest.fn(),
    employeeExists: jest.fn().mockResolvedValue(true),
    leadSourceExists: jest.fn().mockResolvedValue(true),
    tagsExist: jest.fn().mockResolvedValue(true),
    getNextLeadNumber: jest.fn().mockResolvedValue('L-1'),
  },
  INACTIVE_LEAD_STATUSES: [],
}));
jest.mock('../../src/modules/leads/duplicate-detection.service', () => ({
  duplicateDetectionService: { findDuplicates: jest.fn().mockResolvedValue({ isDuplicate: false, duplicates: [] }) },
}));
jest.mock('../../src/modules/projects/projects.service', () => ({ projectsService: {} }));
jest.mock('../../src/common/services/activity-logger.service', () => ({ activityLogger: { log: jest.fn() } }));
jest.mock('../../src/common/utils/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), debug: jest.fn(), error: jest.fn() } }));

import { prisma } from '../../src/config/database';
import { leadsRepository } from '../../src/modules/leads/leads.repository';
import { leadsService, assertStatusReason } from '../../src/modules/leads/leads.service';
import { eventBus } from '../../src/common/events/event-bus';
import { companyDomainSchema, companyPhoneSchema } from '../../src/modules/settings/settings.validators';
import { ROLE_DEFINITIONS } from '../../src/common/constants/roles';
import { PERMISSIONS, PERMISSION_DEFINITIONS } from '../../src/common/constants/permissions';
import { getTenantWorkflowSettings } from '../../src/modules/tenants/tenant-preferences';

const db = prisma as any;
const repo = leadsRepository as any;

const lead = (overrides: Record<string, unknown> = {}) => ({
  id: 'lead-1',
  tenantId: 't1',
  firstName: 'Jane',
  lastName: 'Doe',
  email: 'jane@acme.ca',
  status: 'CONTACTED',
  lifecycleStage: 'LEAD',
  assignedToId: 'emp-1',
  assignedTo: { id: 'emp-1', userId: 'user-1', user: { id: 'user-1', firstName: 'Sam', lastName: 'Rep', email: 's@x.ca' } },
  tags: [],
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

let emit: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  emit = jest.spyOn(eventBus, 'emit').mockImplementation(() => true as any);
  db.tenant.findUnique.mockResolvedValue({ settings: { workflowSettings: { autoCreateClientFromWonLead: false } } });
});
afterEach(() => emit.mockRestore());

const statusEvents = () => emit.mock.calls.filter(([name]) => name === 'lead.statusChanged');

describe('#30/#31 lead.statusChanged fires once, only on a real change, with name and owner', () => {
  it('the general edit emits it when the status changes', async () => {
    repo.findById.mockResolvedValue(lead());
    repo.update.mockResolvedValue(lead({ status: 'QUALIFIED' }));
    await leadsService.update('lead-1', 't1', { status: 'QUALIFIED' } as any);
    expect(statusEvents()).toHaveLength(1);
    expect(statusEvents()[0][1]).toMatchObject({ leadName: 'Jane Doe', oldStatus: 'CONTACTED', newStatus: 'QUALIFIED', ownerId: 'emp-1', ownerUserId: 'user-1' });
  });

  it('re-saving the same status does not fire the automation again', async () => {
    repo.findById.mockResolvedValue(lead({ status: 'QUALIFIED' }));
    db.lead.update.mockResolvedValue(lead({ status: 'QUALIFIED' }));
    await leadsService.updateStatus('lead-1', 't1', 'QUALIFIED' as any);
    repo.update.mockResolvedValue(lead({ status: 'QUALIFIED' }));
    await leadsService.update('lead-1', 't1', { status: 'QUALIFIED', notes: 'x' } as any);
    expect(statusEvents()).toHaveLength(0);
  });

  it('bulk change sends each lead name, owner and old status, and skips leads already in that status', async () => {
    db.lead.findMany.mockResolvedValue([
      { id: 'a', firstName: 'Ann', lastName: 'Lee', status: 'NEW', email: null, companyName: null, assignedToId: 'emp-2', assignedTo: { userId: 'user-2' } },
      { id: 'b', firstName: 'Bo', lastName: 'Kim', status: 'QUALIFIED', email: null, companyName: null, assignedToId: null, assignedTo: null },
    ]);
    db.lead.updateMany.mockResolvedValue({ count: 2 });
    await leadsService.bulkUpdateStatus(['a', 'b'], 't1', 'QUALIFIED' as any);
    expect(statusEvents()).toHaveLength(1);
    expect(statusEvents()[0][1]).toMatchObject({ leadId: 'a', leadName: 'Ann Lee', oldStatus: 'NEW', ownerId: 'emp-2', ownerUserId: 'user-2' });
  });
});

describe('#84 lost reason on every path', () => {
  it('Lost without a reason is refused, including bulk', async () => {
    expect(() => assertStatusReason('LOST' as any, {})).toThrow();
    expect(() => assertStatusReason('LOST' as any, { closureReason: 'Price' })).not.toThrow();
    await expect(leadsService.bulkUpdateStatus(['a'], 't1', 'LOST' as any)).rejects.toThrow();
    await expect(leadsService.bulkUpdateStatus(['a'], 't1', 'DUPLICATE' as any, 'x')).rejects.toThrow();
  });
});

describe('#33 CSV import can skip the new-lead automation', () => {
  it('skipAutomation creates the lead without lead.created', async () => {
    repo.create.mockResolvedValue(lead({ status: 'NEW' }));
    await leadsService.create('t1', { firstName: 'Jane', lastName: 'Doe', assignedToId: null } as any, 'emp-1', undefined, { skipAutomation: true });
    expect(emit.mock.calls.some(([name]) => name === 'lead.created')).toBe(false);
  });
});

describe('#42 onboarding workflow choices are read', () => {
  it('reads the saved toggles and defaults to on', async () => {
    db.tenant.findUnique.mockResolvedValueOnce({ settings: { workflowSettings: { requireInspectionBeforeEstimate: false } } });
    await expect(getTenantWorkflowSettings('t1')).resolves.toMatchObject({ requireInspectionBeforeEstimate: false, autoCreateClientFromWonLead: true });
  });

  it('"inspection before estimate" turns an AI-only estimate into AI plus inspection', async () => {
    db.tenant.findUnique.mockResolvedValue({ settings: { workflowSettings: { requireInspectionBeforeEstimate: true } } });
    repo.findById.mockResolvedValue(lead({ status: 'QUALIFIED' }));
    db.lead.update.mockResolvedValue(lead({ status: 'QUALIFIED', estimationMethod: 'BOTH' }));
    await leadsService.setEstimationMethod('lead-1', 't1', 'AI_ESTIMATION');
    expect(db.lead.update.mock.calls[0][0].data).toEqual({ estimationMethod: 'BOTH' });
  });

  it('marking a lead Won converts it to a client when the toggle is on', async () => {
    db.tenant.findUnique.mockResolvedValue({ settings: {} });
    repo.findById.mockResolvedValue(lead());
    db.lead.update.mockResolvedValue(lead({ status: 'WON' }));
    db.lead.findFirst.mockResolvedValue({ convertedToClientId: null, companyName: null });
    const convert = jest.spyOn(leadsService, 'convertToClient').mockResolvedValue({ clientId: 'c1' });
    await leadsService.updateStatus('lead-1', 't1', 'WON' as any);
    expect(convert).toHaveBeenCalledWith('lead-1', 't1', { clientType: 'INDIVIDUAL', createContact: true });
    convert.mockRestore();
  });
});

describe('#107 company profile validation', () => {
  it('normalises domains and rejects junk', () => {
    expect(companyDomainSchema.parse('https://Acme.ca/')).toBe('acme.ca');
    expect(companyDomainSchema.safeParse('not a domain').success).toBe(false);
  });

  it('accepts real phone numbers only', () => {
    expect(companyPhoneSchema.safeParse('+1 (416) 555-0100').success).toBe(true);
    expect(companyPhoneSchema.safeParse('call me').success).toBe(false);
    expect(companyPhoneSchema.safeParse('123').success).toBe(false);
  });
});

describe('#7 calendar.manage', () => {
  it('is defined and granted to Owner, Admin and Manager only', () => {
    expect(PERMISSION_DEFINITIONS.some((p) => p.code === PERMISSIONS.CALENDAR_MANAGE)).toBe(true);
    const holders = ROLE_DEFINITIONS.filter((role) => role.permissions.includes(PERMISSIONS.CALENDAR_MANAGE)).map((role) => role.name);
    expect(holders.sort()).toEqual(['Admin', 'Manager', 'Owner']);
  });
});
