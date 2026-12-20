// The assistant must never show a record that GET /<module>/:id would refuse.
type Row = Record<string, any>;

// Tiny Prisma "where" evaluator, enough for the data-access clauses.
function matches(row: Row, where: any): boolean {
  if (!where) return true;
  return Object.entries(where).every(([key, cond]: [string, any]) => {
    if (key === 'AND') return (cond as any[]).every((w) => matches(row, w));
    if (key === 'OR') return (cond as any[]).some((w) => matches(row, w));
    if (key === 'mode') return true;
    const value = row[key];
    if (cond === null) return value === null || value === undefined;
    if (typeof cond !== 'object') return value === cond;
    if ('in' in cond) return cond.in.includes(value);
    if ('contains' in cond) return String(value ?? '').toLowerCase().includes(String(cond.contains).toLowerCase());
    if ('some' in cond) return false;
    if ('not' in cond) return value !== cond.not;
    return value && typeof value === 'object' ? matches(value, cond) : false;
  });
}

const leads: Row[] = [
  { id: 'lead-mine', tenantId: 't1', firstName: 'Mine', lastName: 'Lead', assignedToId: 'emp-1', createdById: 'emp-9' },
  { id: 'lead-other', tenantId: 't1', firstName: 'Norbz', lastName: 'Lead', assignedToId: 'emp-9', createdById: 'emp-9' },
];
const clients: Row[] = [
  { id: 'client-other', tenantId: 't1', clientName: 'QA Fix Client', primaryEmail: 'fix@example.com', primaryPhone: '+14165550191', assignedOwnerId: 'emp-9' },
  { id: 'client-mine', tenantId: 't1', clientName: 'My Client', primaryEmail: 'mine@example.com', assignedOwnerId: 'emp-1' },
];
const contacts: Row[] = [
  { id: 'contact-other', tenantId: 't1', contactName: 'Hidden Contact', companyId: 'client-other', company: clients[0] },
];

const table = (rows: Row[]) => ({
  findMany: jest.fn(async ({ where }: any) => rows.filter((r) => matches(r, where))),
  findFirst: jest.fn(async ({ where }: any) => rows.find((r) => matches(r, where)) ?? null),
});

jest.mock('../../src/config/database', () => ({
  prisma: {
    lead: table(leads),
    client: table(clients),
    contact: table(contacts),
    project: table([]),
    invoice: table([]),
    quote: table([]),
  },
}));
jest.mock('../../src/common/utils/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), debug: jest.fn(), error: jest.fn() } }));
jest.mock('../../src/modules/analytics/ai-context.service', () => ({
  tenantAIContextService: { buildContext: jest.fn().mockResolvedValue({ businessType: 'roofing' }) },
}));
jest.mock('../../src/modules/leads/leads.service', () => ({
  leadsService: { getById: jest.fn(async (id: string) => ({ id, fullName: 'Hydrated Lead', email: 'lead@example.com' })) },
}));
jest.mock('../../src/modules/clients/clients.service', () => ({
  clientsService: { getById: jest.fn(async (id: string) => ({ id, clientName: 'Hydrated', primaryEmail: 'fix@example.com', primaryPhone: '+14165550191' })) },
}));
jest.mock('../../src/modules/projects/projects.service', () => ({ projectsService: { getById: jest.fn() } }));

import { contextResolverService } from '../../src/modules/copilot/context-resolver.service';
import { copilotCRMActionService } from '../../src/modules/copilot/copilot-crm-action.service';
import { DataAccessContext } from '../../src/common/access/data-access';

const scoped = (roleName: string, employeeId = 'emp-1'): DataAccessContext => ({ hasFullAccess: false, allowedClientIds: [], allowedProjectIds: [], employeeId, roleName });
const owner: DataAccessContext = { hasFullAccess: true, allowedClientIds: [], allowedProjectIds: [], employeeId: 'emp-0', roleName: 'Owner' };
const svc = copilotCRMActionService as any;

describe('copilot follows record visibility', () => {
  it('Employee cannot pull another client\'s email and phone through the assistant', async () => {
    const perms = ['clients.view', 'contacts.view'];
    const ctx = await contextResolverService.resolve('t1', 'clients', 'client-other', 'Delete the client QA Fix Client', perms, scoped('Employee'));
    expect(ctx.entityData).toBeUndefined();
    const inferred = await contextResolverService.resolve('t1', 'general', undefined, 'show client QA Fix Client', perms, scoped('Employee'));
    expect(inferred.entityData).toBeUndefined();
    expect(await svc.findRecords('t1', 'client', { name: 'QA Fix Client' }, perms, scoped('Employee'))).toEqual([]);
    expect(await svc.getRecordById('t1', 'client', 'client-other', perms, scoped('Employee'))).toBeNull();
    expect(await svc.getRecordById('t1', 'contact', 'contact-other', perms, scoped('Employee'))).toBeNull();
    // Their own client still works.
    expect(await svc.getRecordById('t1', 'client', 'client-mine', perms, scoped('Employee'))).toMatchObject({ id: 'client-mine' });
  });

  it.each([['Viewer'], ['QA-FC-Estimator']])('%s cannot read a lead outside their scope', async (role) => {
    const perms = ['leads.view', 'leads.update'];
    const ctx = await contextResolverService.resolve('t1', 'general', undefined, 'Update lead Norbz Lead status to WON', perms, scoped(role));
    expect(ctx.entityData).toBeUndefined();
    const found = await svc.findRecords('t1', 'lead', { name: 'Norbz' }, perms, scoped(role));
    expect(found.map((m: any) => m.id)).not.toContain('lead-other');
    expect(await svc.getRecordById('t1', 'lead', 'lead-other', perms, scoped(role))).toBeNull();
    await expect(svc.executeUpdate('t1', { kind: 'crm_update', entityType: 'lead', entityId: 'lead-other', displayName: 'x', field: 'status', oldValue: '', newValue: 'WON' }, perms, scoped(role)))
      .rejects.toThrow(/no longer available/);
  });

  it('Owner still sees every record', async () => {
    const perms = ['leads.view', 'clients.view'];
    const ctx = await contextResolverService.resolve('t1', 'clients', 'client-other', 'details', perms, owner);
    expect(ctx.entityData).toMatchObject({ id: 'client-other' });
    expect(await svc.getRecordById('t1', 'lead', 'lead-other', perms, owner)).toMatchObject({ id: 'lead-other' });
  });

  it('a missing scope shows nothing rather than everything', async () => {
    const none: DataAccessContext = { hasFullAccess: false, allowedClientIds: [], allowedProjectIds: [] };
    expect(await contextResolverService.isAccessible('clients', 'client-mine', 't1', none)).toBe(false);
  });
});
