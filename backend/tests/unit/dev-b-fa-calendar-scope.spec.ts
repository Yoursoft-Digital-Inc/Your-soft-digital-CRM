jest.mock('../../src/config/database', () => ({
  prisma: { calendarEvent: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0), findFirst: jest.fn().mockResolvedValue(null) } },
}));
jest.mock('../../src/common/utils/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), debug: jest.fn(), error: jest.fn() } }));

import { prisma } from '../../src/config/database';
import { calendarRepository, calendarScopeFilter } from '../../src/modules/calendar/calendar.repository';

const scoped = { hasFullAccess: false, allowedClientIds: [], allowedProjectIds: [], employeeId: 'emp-1' };

describe('#11 calendar list follows the own/assigned data scope', () => {
  it('an Employee sees only events they created, attend, or that link to their leads/clients', async () => {
    const scope = calendarScopeFilter({ employeeId: 'emp-1', canManage: false, dataAccess: scoped });
    expect(scope).toBeDefined();
    const or = (scope as any).OR;
    expect(or).toEqual(expect.arrayContaining([
      { createdById: 'emp-1' },
      { attendees: { some: { employeeId: 'emp-1' } } },
      expect.objectContaining({ leadId: { not: null }, lead: expect.objectContaining({ OR: expect.arrayContaining([{ assignedToId: 'emp-1' }]) }) }),
      expect.objectContaining({ clientId: { not: null }, client: expect.objectContaining({ OR: [{ assignedOwnerId: 'emp-1' }] }) }),
    ]));
    await calendarRepository.findMany('t1', {} as any, 'emp-1', scope);
    const where = (prisma.calendarEvent.findMany as jest.Mock).mock.calls[0][0].where;
    expect(where.AND).toEqual([scope]);
    expect(where.tenantId).toBe('t1');
  });

  it('calendar.manage or full data access sees everything', () => {
    expect(calendarScopeFilter({ employeeId: 'emp-1', canManage: true, dataAccess: scoped })).toBeUndefined();
    expect(calendarScopeFilter({ employeeId: 'emp-1', canManage: false, dataAccess: { ...scoped, hasFullAccess: true } })).toBeUndefined();
  });
});
