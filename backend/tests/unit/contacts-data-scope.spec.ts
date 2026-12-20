jest.mock('../../src/config/database', () => ({
  prisma: { contact: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0), findFirst: jest.fn() } },
}));

import { prisma } from '../../src/config/database';
import { contactsRepository } from '../../src/modules/contacts/contacts.repository';

const db = prisma as any;
const restricted = { hasFullAccess: false, allowedClientIds: ['c1'], allowedProjectIds: [], employeeId: 'e1' };

describe('#11 contacts follow the own-records rule', () => {
  it('limits a restricted employee to contacts of clients they can open (or no client)', async () => {
    await contactsRepository.findMany('t', { search: 'ann' } as any, restricted);
    const where = db.contact.findMany.mock.calls[0][0].where;
    expect(where.AND).toEqual([{
      OR: [
        { companyId: null },
        { company: { OR: [{ id: { in: ['c1'] } }, { assignedOwnerId: 'e1' }] } },
      ],
    }]);
    expect(where.OR).toBeDefined(); // the search filter is kept alongside
  });

  it('does not restrict Owner/Admin', async () => {
    await contactsRepository.findMany('t', {} as any, { ...restricted, hasFullAccess: true });
    expect(db.contact.findMany.mock.calls[0][0].where.AND).toEqual([{}]);
  });

  it('getById is scoped the same way', async () => {
    db.contact.findFirst.mockResolvedValueOnce(null);
    await contactsRepository.findById('x', 't', restricted);
    expect(db.contact.findFirst.mock.calls[0][0].where.OR).toBeDefined();
  });
});
