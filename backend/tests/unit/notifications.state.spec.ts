jest.mock('../../src/config/database', () => ({ prisma: {
  notification: { findFirst: jest.fn(), findMany: jest.fn(), count: jest.fn() },
  $transaction: jest.fn(), $queryRaw: jest.fn(),
} }));
jest.mock('../../src/modules/notifications/web-push.provider', () => ({ WebPushProvider: jest.fn() }));
jest.mock('../../src/common/middleware/auth.middleware', () => ({ authenticate: jest.fn(), loadEmployee: jest.fn() }));
jest.mock('../../src/common/utils/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } }));

import { Prisma } from '@prisma/client';
import { prisma } from '../../src/config/database';
import { authenticate, loadEmployee } from '../../src/common/middleware/auth.middleware';
import { NotificationsRepository } from '../../src/modules/notifications/notifications.repository';
import { NotificationsService } from '../../src/modules/notifications/notifications.service';
import { notificationState, withNotificationState } from '../../src/modules/notifications/notifications.state';
import router from '../../src/modules/notifications/notifications.routes';

const ids = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'];
const repository = new NotificationsRepository();
const service = new NotificationsService([]);
let rows: any[];
let writes: jest.Mock;
let failWriteAt: number;
const matches = (row: any, where: any) => row.userId === where.userId && row.tenantId === where.tenantId
  && (!where.id || (typeof where.id === 'string' ? row.id === where.id : where.id.in.includes(row.id)));

beforeEach(() => {
  rows = ids.map((id) => ({ id, userId: 'user-a', tenantId: 'tenant-a', title: id, message: 'Synthetic QA',
    type: 'INFO', metadata: { category: 'projects', projectId: 'synthetic-project', actionUrl: '/projects/synthetic-project' },
    isRead: false, readAt: null, createdAt: new Date(), expiresAt: null }));
  writes = jest.fn();
  failWriteAt = 0;
  (prisma.$transaction as jest.Mock).mockReset().mockImplementation(async (callback: any) => {
    const working = structuredClone(rows);
    const result = await callback({ notification: {
      findMany: jest.fn(async ({ where }) => structuredClone(working.filter(row => matches(row, where)))),
      updateMany: writes.mockImplementation(async ({ where, data }) => {
        const targets = working.filter(row => matches(row, where));
        targets.forEach(row => Object.assign(row, data));
        if (writes.mock.calls.length === failWriteAt) throw new Error('Synthetic write failure');
        return { count: targets.length };
      }),
    } });
    rows = working;
    return result;
  });
  (prisma.notification.findFirst as jest.Mock).mockImplementation(async ({ where }) => rows.find(row => matches(row, where)) ?? null);
  (prisma.notification.findMany as jest.Mock).mockImplementation(async ({ where }) => rows.filter(row => matches(row, where)));
  (prisma.notification.count as jest.Mock).mockImplementation(async ({ where }) => rows.filter(row => matches(row, where) && (where.isRead === undefined || row.isRead === where.isRead)).length);
});

async function request(body: Record<string, unknown>, userId = 'user-a', tenantId = 'tenant-a') {
  const route = router.stack.find((layer: any) => layer.route?.path === '/state' && layer.route.methods.patch)?.route;
  if (!route) throw new Error('Missing state route');
  const req: any = { body, params: {}, query: {}, user: { userId }, context: { tenantId } };
  const res: any = { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() };
  let error: any;
  for (const layer of route.stack) {
    await layer.handle(req, res, (value: unknown) => { error = value; });
    if (error) break;
  }
  return { error, res };
}

test('state endpoint remains behind both authentication and workspace context middleware', () => {
  const middleware = router.stack.filter((layer: any) => !layer.route).map((layer: any) => layer.handle);
  expect(middleware).toEqual(expect.arrayContaining([authenticate, loadEmployee]));
});

test('star, bulk archive and unarchive survive fresh service reads without losing routing metadata', async () => {
  expect((await request({ notificationIds: [ids[0]], starred: true })).error).toBeUndefined();
  expect((await request({ notificationIds: ids, archived: true })).error).toBeUndefined();
  const loaded = await service.getNotifications('user-a', 'tenant-a', {});
  expect(loaded.data.map(row => ({ starred: row.starred, archived: row.archived }))).toEqual([
    { starred: true, archived: true }, { starred: false, archived: true },
  ]);
  expect(loaded.data[0].metadata).toMatchObject({ category: 'projects', projectId: 'synthetic-project', actionUrl: '/projects/synthetic-project' });
  await request({ notificationIds: ids, archived: false });
  expect((await service.getNotification(ids[0], 'user-a', 'tenant-a'))).toMatchObject({ starred: true, archived: false });
  expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: 'Serializable' });
  for (const [{ where }] of writes.mock.calls) expect(where).toMatchObject({ userId: 'user-a', tenantId: 'tenant-a' });
});

test('read and unread persist actual readAt, without changing notification flags', async () => {
  await request({ notificationIds: [ids[0]], starred: true, isRead: true });
  const firstReadAt = rows[0].readAt;
  expect(firstReadAt).toBeInstanceOf(Date);
  await request({ notificationIds: [ids[0]], isRead: true });
  expect(rows[0].readAt).toEqual(firstReadAt);
  await request({ notificationIds: [ids[0]], isRead: false });
  expect(rows[0]).toMatchObject({ isRead: false, readAt: null });
  expect(notificationState(rows[0].metadata)).toEqual({ starred: true, archived: false });
});

test.each([['user-b', 'tenant-a'], ['user-a', 'tenant-b']])('rejects another user/workspace: %s %s', async (userId, tenantId) => {
  const { error, res } = await request({ notificationIds: ids, archived: true }, userId, tenantId);
  expect(error).toMatchObject({ statusCode: 404 });
  expect(res.json).not.toHaveBeenCalled();
  expect(writes).not.toHaveBeenCalled();
});

test('mixed owned and foreign IDs fail atomically before any writes', async () => {
  rows[1].userId = 'user-b';
  expect((await request({ notificationIds: ids, starred: true })).error).toMatchObject({ statusCode: 404 });
  expect(writes).not.toHaveBeenCalled();
  expect(rows.every(row => !notificationState(row.metadata).starred)).toBe(true);
});

test('duplicate IDs are deduplicated and return one persisted row', async () => {
  const updated = await repository.updateState([ids[0], ids[0]], 'user-a', 'tenant-a', { archived: true });
  expect(updated).toHaveLength(1);
  expect(writes).toHaveBeenCalledTimes(1);
});

test('a failed bulk write rolls back earlier notification updates', async () => {
  failWriteAt = 2;
  const { error, res } = await request({ notificationIds: ids, archived: true });
  expect(error.message).toBe('Synthetic write failure');
  expect(res.json).not.toHaveBeenCalled();
  expect(rows.every(row => !notificationState(row.metadata).archived)).toBe(true);
});

test('list route preserves validated boolean filters and stable pagination order', async () => {
  const route = router.stack.find((layer: any) => layer.route?.path === '/' && layer.route.methods.get)?.route;
  if (!route) throw new Error('Missing list route');
  const req: any = { body: {}, params: {}, query: { page: '2', limit: '100', isRead: 'false' }, user: { userId: 'user-a' }, context: { tenantId: 'tenant-a' } };
  const res: any = { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() };
  for (const layer of route.stack) {
    await layer.handle(req, res, (error?: unknown) => { if (error) throw error; });
  }
  expect(prisma.notification.findMany).toHaveBeenCalledWith(expect.objectContaining({
    where: expect.objectContaining({ userId: 'user-a', tenantId: 'tenant-a', isRead: false }),
    skip: 100, take: 100, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  }));
});

test.each([
  {}, { notificationIds: [] }, { notificationIds: ids }, { notificationIds: ['invalid'], starred: true },
  { notificationIds: ids, starred: 'true' }, { notificationIds: ids, archived: null },
  { notificationIds: ids, starred: true, userId: 'user-b' },
  { notificationIds: ids, archived: true, metadata: {} },
  { notificationIds: Array(101).fill(ids[0]), archived: true },
])('rejects malformed or over-scoped state body %#', async body => {
  expect((await request(body)).error).toMatchObject({ statusCode: 422 });
  expect(prisma.$transaction).not.toHaveBeenCalled();
});

test('serialization conflicts retry against fresh metadata, preserving a concurrent archive', async () => {
  (prisma.$transaction as jest.Mock).mockImplementationOnce(async () => {
    rows[0].metadata = withNotificationState(rows[0].metadata, { archived: true });
    throw new Prisma.PrismaClientKnownRequestError('Write conflict', { code: 'P2034', clientVersion: 'test' });
  });
  const updated = await repository.updateState([ids[0]], 'user-a', 'tenant-a', { starred: true });
  expect(notificationState(updated[0].metadata)).toEqual({ starred: true, archived: true });
  expect(prisma.$transaction).toHaveBeenCalledTimes(2);
});

test('repeated conflicts stop after three attempts without reporting success', async () => {
  (prisma.$transaction as jest.Mock).mockRejectedValue(new Prisma.PrismaClientKnownRequestError('Write conflict', { code: 'P2034', clientVersion: 'test' }));
  expect((await request({ notificationIds: ids, archived: true })).error).toMatchObject({ code: 'P2034' });
  expect(prisma.$transaction).toHaveBeenCalledTimes(3);
  expect(writes).not.toHaveBeenCalled();
});

test('database failures propagate rather than returning success', async () => {
  (prisma.$transaction as jest.Mock).mockRejectedValue(new Error('Database unavailable'));
  const { error, res } = await request({ notificationIds: ids, starred: true });
  expect(error.message).toBe('Database unavailable');
  expect(res.json).not.toHaveBeenCalled();
  expect(prisma.$transaction).toHaveBeenCalledTimes(1);
});

test.each([null, [], 'legacy', { _notificationState: null }, { _notificationState: { starred: 'true', archived: 1 } }])('legacy metadata %j defaults to inbox/unstarred', metadata => {
  expect(notificationState(metadata)).toEqual({ starred: false, archived: false });
  expect(notificationState(withNotificationState(metadata, { starred: true }) as Prisma.JsonValue)).toEqual({ starred: true, archived: false });
});

test('badge aggregation scopes both identifiers, excludes read/expired/archive and includes missing metadata', async () => {
  (prisma.$queryRaw as jest.Mock).mockResolvedValue([{ type: 'INFO', count: 3 }, { type: 'WARNING', count: 2 }]);
  expect(await service.getCounts('user-a', 'tenant-a')).toEqual({ total: 5, unread: 5, byType: { INFO: 3, WARNING: 2 } });
  const [query] = (prisma.$queryRaw as jest.Mock).mock.calls[0];
  expect(query.values.slice(0, 2)).toEqual(['user-a', 'tenant-a']);
  expect(query.sql).toContain('"isRead" = false');
  expect(query.sql).toContain('"expiresAt" IS NULL');
  expect(query.sql).toContain("IS DISTINCT FROM 'true'::jsonb");
  expect(query.sql).toContain("'{_notificationState,archived}'");
});
