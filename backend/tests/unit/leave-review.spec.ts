jest.mock('../../src/config/database', () => ({
  prisma: {
    leaveRequest: { findFirst: jest.fn(), updateMany: jest.fn(), findUniqueOrThrow: jest.fn() },
    $queryRaw: jest.fn().mockResolvedValue([]),
    $transaction: jest.fn(),
  },
}));
jest.mock('../../src/common/services/activity-logger.service', () => ({ activityLogger: { log: jest.fn() } }));

import { prisma } from '../../src/config/database';
import { employeesService } from '../../src/modules/employees/employees.service';

const db = prisma as any;
// Like Postgres with the per-employee advisory lock: transactions run one after another.
let chain: Promise<unknown> = Promise.resolve();
beforeEach(() => {
  jest.clearAllMocks();
  chain = Promise.resolve();
  db.$transaction.mockImplementation((fn: (tx: any) => Promise<unknown>) => {
    const run = chain.then(() => fn(db));
    chain = run.catch(() => undefined);
    return run;
  });
});
const pending = {
  id: 'lr-2', tenantId: 't', employeeId: 'e1', status: 'PENDING',
  startDate: new Date('2026-12-21T00:00:00Z'), endDate: new Date('2026-12-23T00:00:00Z'),
};

describe('#103 leave review', () => {
  it('refuses to approve leave that overlaps already-approved leave', async () => {
    db.leaveRequest.findFirst.mockResolvedValueOnce(pending).mockResolvedValueOnce({ id: 'lr-1' });
    await expect(employeesService.reviewLeaveRequest('lr-2', 't', 'mgr', { status: 'approved' } as any))
      .rejects.toMatchObject({ statusCode: 409 });
    expect(db.leaveRequest.updateMany).not.toHaveBeenCalled();
  });

  it('a second concurrent review of the same request is refused', async () => {
    db.leaveRequest.findFirst.mockResolvedValueOnce(pending).mockResolvedValueOnce(null);
    db.leaveRequest.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(employeesService.reviewLeaveRequest('lr-2', 't', 'mgr', { status: 'approved' } as any))
      .rejects.toMatchObject({ statusCode: 409 });
    expect(db.leaveRequest.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'lr-2', tenantId: 't', status: 'PENDING' },
    }));
  });

  it('two simultaneous approvals of overlapping requests: one wins, the other gets 409', async () => {
    const approved: string[] = [];
    const other = { ...pending, id: 'lr-3' };
    db.leaveRequest.findFirst.mockImplementation(async ({ where }: any) => {
      if (where.id === 'lr-2') return pending;
      if (where.id === 'lr-3') return other;
      // overlap query inside the locked transaction
      const hit = approved.find((id) => id !== where.id.not);
      return hit ? { id: hit } : null;
    });
    db.leaveRequest.updateMany.mockImplementation(async ({ where }: any) => {
      approved.push(where.id);
      return { count: 1 };
    });
    db.leaveRequest.findUniqueOrThrow.mockImplementation(async ({ where }: any) => ({ ...pending, id: where.id, status: 'APPROVED', type: 'VACATION', employee: { position: null, department: null, user: { firstName: 'A', lastName: 'B', avatar: null } }, reviewedBy: null, createdAt: new Date(), updatedAt: new Date() }));

    const results = await Promise.allSettled([
      employeesService.reviewLeaveRequest('lr-2', 't', 'mgr', { status: 'approved' } as any),
      employeesService.reviewLeaveRequest('lr-3', 't', 'mgr', { status: 'approved' } as any),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.find((r) => r.status === 'rejected')).toMatchObject({ reason: { statusCode: 409 } });
    expect(approved).toHaveLength(1);
    expect(db.$queryRaw).toHaveBeenCalled();
  });
});
