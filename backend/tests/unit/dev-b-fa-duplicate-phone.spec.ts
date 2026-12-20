jest.mock('../../src/config/database', () => ({
  prisma: { $queryRaw: jest.fn(), lead: { findMany: jest.fn() } },
}));
jest.mock('../../src/common/utils/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), debug: jest.fn(), error: jest.fn() } }));
jest.mock('../../src/common/services/activity-logger.service', () => ({ activityLogger: { log: jest.fn() } }));

import { prisma } from '../../src/config/database';
import { DuplicateDetectionService } from '../../src/modules/leads/duplicate-detection.service';

const db = prisma as any;
const lead = (id: string, phone: string) => ({ id, firstName: 'A', lastName: id, status: 'NEW', phone, email: null, propertyAddress: null, tags: [], createdAt: new Date(), updatedAt: new Date() });

describe('duplicate detection matches phones in the database, not the first 20 leads with a phone', () => {
  beforeEach(() => jest.clearAllMocks());

  it('looks up the normalised phone with SQL and only loads those leads', async () => {
    db.$queryRaw.mockResolvedValue([{ id: 'match-73' }]);
    db.lead.findMany.mockResolvedValue([lead('match-73', '(416) 555-0123')]);
    const result = await new DuplicateDetectionService().findDuplicates('t1', { phone: '+1 416-555-0123' });
    const sql = db.$queryRaw.mock.calls[0][0];
    expect(sql.strings.join('?')).toMatch(/right\(regexp_replace\("phone", '\[\^0-9\]', '', 'g'\), 10\) = \?/);
    expect(sql.values).toEqual(expect.arrayContaining(['t1', '4165550123']));
    const where = db.lead.findMany.mock.calls[0][0].where;
    expect(where.OR).toEqual([{ id: { in: ['match-73'] } }]);
    expect(JSON.stringify(where)).not.toMatch(/"phone":\{"not":null\}/);
    expect(result.duplicates.map((d) => d.leadId)).toEqual(['match-73']);
    expect(result.duplicates[0].matchedFields).toEqual(['phone']);
  });

  it('returns nothing without querying leads when no phone matches and nothing else is given', async () => {
    db.$queryRaw.mockResolvedValue([]);
    const result = await new DuplicateDetectionService().findDuplicates('t1', { phone: '4165550123' });
    expect(result).toEqual({ hasDuplicates: false, duplicates: [] });
    expect(db.lead.findMany).not.toHaveBeenCalled();
  });
});
