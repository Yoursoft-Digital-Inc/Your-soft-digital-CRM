jest.mock('../../src/config/database', () => ({ prisma: {
  $transaction: jest.fn(), $queryRaw: jest.fn(),
  twoStepChallenge: { count: jest.fn(), create: jest.fn(), update: jest.fn(), updateMany: jest.fn(), findUniqueOrThrow: jest.fn() },
} }));
jest.mock('../../src/common/services/tenant-mailer.service', () => ({ tenantMailerService: { sendSignupEmail: jest.fn() } }));
import { prisma } from '../../src/config/database';
import { tenantMailerService } from '../../src/common/services/tenant-mailer.service';
import { TwoStepService } from '../../src/modules/auth/two-step.service';
const db = prisma.twoStepChallenge as unknown as Record<string, jest.Mock>;
const send = tenantMailerService.sendSignupEmail as jest.Mock;

describe('Two-step challenges (mock persistence/delivery)', () => {
  const service = new TwoStepService();
  let row: any;
  let code: string;
  beforeEach(() => {
    jest.resetAllMocks();
    (prisma.$transaction as jest.Mock).mockImplementation((fn) => fn(prisma));
    db.count.mockResolvedValue(0);
    db.create.mockImplementation(async ({ data }) => { row = { ...data, attempts: 0, consumedAt: null, deliveredAt: null }; return row; });
    db.update.mockImplementation(async ({ data }) => Object.assign(row, data));
    db.findUniqueOrThrow.mockImplementation(async () => row);
    db.updateMany.mockImplementation(async ({ where, data }) => {
      if (!row || row.id !== where.id || row.consumedAt || !row.deliveredAt || row.expiresAt <= where.expiresAt.gt ||
        ['purpose', 'userId', 'tenantId', 'sessionId'].some((key) => where[key] !== undefined && row[key] !== where[key]) ||
        (where.attempts && row.attempts >= where.attempts.lt) || (where.codeHash && row.codeHash !== where.codeHash)) return { count: 0 };
      if (data.attempts) row.attempts += data.attempts.increment;
      if (data.consumedAt) row.consumedAt = data.consumedAt;
      return { count: 1 };
    });
    send.mockImplementation(async ({ text }) => { code = text.match(/\d{6}/)[0]; return { sent: true }; });
  });
  const start = () => service.start({ id: 'user-a', email: 'staff@example.com' }, 'tenant-a', { purpose: 'login', policyVersion: 'version-a' });
  const consume = (id: string, value = code) => service.consume(id, value, { purpose: 'login' });
  it('returns no tokens/code, stores a keyed hash, and delivers only to the stored account email', async () => {
    const result = await start();
    expect(result).toEqual({ twoStepRequired: true, challengeId: row.id, destination: 'st***@example.com', expiresIn: 300 });
    expect(row.codeHash).toMatch(/^[a-f0-9]{64}$/);
    expect(row.codeHash).not.toBe(code);
    expect(row.deliveredAt).toBeInstanceOf(Date);
    expect(row.expiresAt.getTime() - row.deliveredAt.getTime()).toBeLessThanOrEqual(300_000);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ to: 'staff@example.com' }));
    expect(prisma.$queryRaw).toHaveBeenCalled();
  });
  it('consumes once and rejects replay', async () => {
    const challenge = await start();
    await expect(consume(challenge.challengeId)).resolves.toMatchObject({ userId: 'user-a', tenantId: 'tenant-a' });
    await expect(consume(challenge.challengeId)).rejects.toThrow();
  });
  it('allows one winner for concurrent correct submissions', async () => {
    const challenge = await start();
    const results = await Promise.allSettled([consume(challenge.challengeId), consume(challenge.challengeId)]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
  });
  it('blocks the correct code after five failed attempts, including concurrent attempts', async () => {
    const challenge = await start();
    await Promise.allSettled(Array.from({ length: 9 }, () => consume(challenge.challengeId, '000000')));
    await expect(consume(challenge.challengeId)).rejects.toThrow();
    expect(row.attempts).toBe(5);
  });
  it('permits correction after one failure', async () => {
    const challenge = await start();
    await expect(consume(challenge.challengeId, '000000')).rejects.toThrow();
    await expect(consume(challenge.challengeId)).resolves.toBeTruthy();
  });
  it.each(['expired', 'unknown', 'undelivered'])('rejects %s challenges', async (kind) => {
    const challenge = await start();
    if (kind === 'expired') row.expiresAt = new Date(Date.now() - 1);
    if (kind === 'undelivered') row.deliveredAt = null;
    await expect(consume(kind === 'unknown' ? 'unknown' : challenge.challengeId)).rejects.toThrow();
  });
  it.each([false, 'throw'])('fails closed on delivery failure %s', async (mode) => {
    if (mode === false) send.mockResolvedValue({ sent: false });
    else send.mockRejectedValue(new Error('SMTP offline'));
    await expect(start()).rejects.toMatchObject({ statusCode: 503 });
    expect(row.consumedAt).toBeInstanceOf(Date);
    expect(row.deliveredAt).toBeNull();
  });
  it('limits sends per account before delivering mail', async () => {
    db.count.mockResolvedValue(5);
    await expect(start()).rejects.toMatchObject({ statusCode: 429 });
    expect(send).not.toHaveBeenCalled();
    expect(db.create).not.toHaveBeenCalled();
  });
  it.each(['purpose', 'userId', 'tenantId', 'sessionId'])('rejects activation proof used by another %s', async (field) => {
    const challenge = await service.start({ id: 'user-a', email: 'staff@example.com' }, 'tenant-a', { purpose: 'activation', sessionId: 'session-a' });
    const context: any = { purpose: 'activation', userId: 'user-a', tenantId: 'tenant-a', sessionId: 'session-a' };
    context[field] = field === 'purpose' ? 'login' : 'other';
    await expect(service.consume(challenge.challengeId, code, context)).rejects.toThrow();
    expect(row.consumedAt).toBeNull();
  });
});
