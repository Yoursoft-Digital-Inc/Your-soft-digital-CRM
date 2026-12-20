// #39: per-record reminders live in a database-backed queue (ScheduledJob).

const mockPrisma = {
  $queryRaw: jest.fn(),
  $transaction: jest.fn(),
  scheduledJob: { create: jest.fn(), createMany: jest.fn(), updateMany: jest.fn() },
  quote: { findFirst: jest.fn() },
  proposal: { findFirst: jest.fn() },
};
jest.mock('../../src/config/database', () => ({ prisma: mockPrisma }));
jest.mock('../../src/common/services/tenant-mailer.service', () => ({
  tenantMailerService: { sendTenantEmail: jest.fn() },
}));
jest.mock('../../src/common/services/sms.service', () => ({ smsService: { sendSms: jest.fn() } }));
jest.mock('../../src/modules/communication-logs/communication-log.service', () => ({
  communicationLogService: { createSafe: jest.fn() },
}));
jest.mock('../../src/common/events/event-bus', () => ({ eventBus: { emit: jest.fn(), on: jest.fn() } }));
jest.mock('../../src/common/services/activity-logger.service', () => ({ activityLogger: { log: jest.fn() } }));
jest.mock('../../src/modules/quotes/quotes.repository', () => ({
  ...jest.requireActual('../../src/modules/quotes/quotes.repository'),
  quotesRepository: { findById: jest.fn(), update: jest.fn() },
}));

import { ScheduledJob } from '@prisma/client';
import {
  ScheduledJobService,
  SCHEDULED_JOB_CONFIG,
  retryDelayMs,
} from '../../src/common/services/scheduled-job.service';
import { withAdvisoryLock } from '../../src/common/utils/advisory-lock';
import {
  quoteSignatureReminderService,
  QUOTE_SIGNATURE_REMINDER_JOB,
} from '../../src/modules/quotes/quote-signature-reminder.service';
import { proposalReminderService, PROPOSAL_REMINDER_JOB } from '../../src/modules/proposals/proposal-reminder.service';
import { tenantMailerService } from '../../src/common/services/tenant-mailer.service';
import { quotesRepository } from '../../src/modules/quotes/quotes.repository';
import { quotesService } from '../../src/modules/quotes/quotes.service';

const DAY = 24 * 60 * 60 * 1000;

function job(overrides: Partial<ScheduledJob> = {}): ScheduledJob {
  return {
    id: 'job-1',
    tenantId: 't-1',
    type: 'test.job',
    payload: {},
    runAt: new Date(),
    status: 'RUNNING',
    attempts: 1,
    lastError: null,
    lockedAt: new Date(),
    lockedBy: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  } as ScheduledJob;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockPrisma.scheduledJob.updateMany.mockResolvedValue({ count: 1 });
  mockPrisma.scheduledJob.createMany.mockImplementation(({ data }: any) => Promise.resolve({ count: data.length }));
});

describe('claiming jobs', () => {
  it('claims due PENDING jobs atomically with FOR UPDATE SKIP LOCKED and stamps the lock', async () => {
    const service = new ScheduledJobService();
    service.registerHandler('test.job', jest.fn());
    mockPrisma.$queryRaw.mockResolvedValue([job()]);

    const claimed = await service.claimDueJobs(5);

    expect(claimed).toHaveLength(1);
    const [strings, ...values] = mockPrisma.$queryRaw.mock.calls[0];
    const sql = (strings as string[]).join('?');
    expect(sql).toMatch(/UPDATE "ScheduledJob"/);
    expect(sql).toMatch(/"status" = 'RUNNING'/);
    expect(sql).toMatch(/"attempts" = "attempts" \+ 1/);
    expect(sql).toMatch(/"status" = 'PENDING'/);
    expect(sql).toMatch(/"runAt" <= /);
    expect(sql).toMatch(/FOR UPDATE SKIP LOCKED/);
    expect(sql).toMatch(/RETURNING \*/);
    expect(values).toContain(service.workerId);
    expect(values).toContain(5);
  });

  it('claims nothing when no handler is registered (other processes may own those types)', async () => {
    const service = new ScheduledJobService();
    await expect(service.claimDueJobs()).resolves.toEqual([]);
    expect(mockPrisma.$queryRaw).not.toHaveBeenCalled();
  });

  it('gives each worker its own id so a job is finished only by the worker that holds it', async () => {
    const a = new ScheduledJobService();
    const b = new ScheduledJobService();
    expect(a.workerId).not.toEqual(b.workerId);

    a.registerHandler('test.job', jest.fn().mockResolvedValue(undefined));
    await a.runJob(job({ lockedBy: a.workerId }));
    expect(mockPrisma.scheduledJob.updateMany).toHaveBeenCalledWith({
      where: { id: 'job-1', status: 'RUNNING', lockedBy: a.workerId },
      data: { status: 'DONE', lockedAt: null, lockedBy: null, lastError: null },
    });
  });

  it('requeues jobs whose worker died and fails the ones with no attempts left', async () => {
    const service = new ScheduledJobService();
    const now = new Date('2026-12-20T12:00:00Z');
    await service.recoverStaleLocks(now);

    const cutoff = new Date(now.getTime() - SCHEDULED_JOB_CONFIG.staleLockMs);
    const [failCall, requeueCall] = mockPrisma.scheduledJob.updateMany.mock.calls.map((c: any[]) => c[0]);
    expect(failCall.where).toEqual({ status: 'RUNNING', lockedAt: { lt: cutoff }, attempts: { gte: SCHEDULED_JOB_CONFIG.maxAttempts } });
    expect(failCall.data.status).toBe('FAILED');
    expect(requeueCall.where).toEqual({ status: 'RUNNING', lockedAt: { lt: cutoff } });
    expect(requeueCall.data).toMatchObject({ status: 'PENDING', lockedAt: null, lockedBy: null });
  });
});

describe('retry with backoff', () => {
  it('puts a failed job back to PENDING with exponential backoff', async () => {
    const service = new ScheduledJobService();
    service.registerHandler('test.job', jest.fn().mockRejectedValue(new Error('SMTP down')));
    const now = new Date('2026-12-20T12:00:00Z');

    const status = await service.runJob(job({ attempts: 2, lockedBy: service.workerId }), now);

    expect(status).toBe('PENDING');
    const { data } = mockPrisma.scheduledJob.updateMany.mock.calls[0][0];
    expect(data).toMatchObject({ status: 'PENDING', lastError: 'SMTP down', lockedBy: null });
    expect(data.runAt).toEqual(new Date(now.getTime() + retryDelayMs(2)));
    expect(retryDelayMs(1)).toBe(SCHEDULED_JOB_CONFIG.baseBackoffMs);
    expect(retryDelayMs(3)).toBe(SCHEDULED_JOB_CONFIG.baseBackoffMs * 4);
  });

  it('marks the job FAILED once it has used all attempts', async () => {
    const service = new ScheduledJobService();
    service.registerHandler('test.job', jest.fn().mockRejectedValue(new Error('still down')));

    const status = await service.runJob(job({ attempts: SCHEDULED_JOB_CONFIG.maxAttempts }));

    expect(status).toBe('FAILED');
    expect(mockPrisma.scheduledJob.updateMany.mock.calls[0][0].data).toMatchObject({
      status: 'FAILED',
      lastError: 'still down',
    });
  });

  it('runOnce recovers stale locks, claims and runs a batch', async () => {
    const service = new ScheduledJobService();
    const handler = jest.fn().mockResolvedValue(undefined);
    service.registerHandler('test.job', handler);
    mockPrisma.$queryRaw.mockResolvedValue([job({ id: 'a' }), job({ id: 'b' })]);

    await expect(service.runOnce()).resolves.toBe(2);
    expect(handler).toHaveBeenCalledTimes(2);
  });
});

describe('quote signature reminders', () => {
  const sentAt = new Date('2026-12-01T10:00:00Z');

  it('queues one job per reminder day, replacing any pending sequence', async () => {
    await quoteSignatureReminderService.scheduleReminder({
      tenantId: 't-1', quoteId: 'q-1', recipientName: 'Ann', recipientEmail: 'ann@example.com',
      publicLink: 'https://app/quote/x', sentAt,
    });

    expect(mockPrisma.scheduledJob.updateMany.mock.calls[0][0]).toEqual({
      where: { tenantId: 't-1', type: { in: [QUOTE_SIGNATURE_REMINDER_JOB] }, status: 'PENDING', payload: { path: ['quoteId'], equals: 'q-1' } },
      data: { status: 'CANCELLED' },
    });
    const rows = mockPrisma.scheduledJob.createMany.mock.calls[0][0].data;
    expect(rows.map((r: any) => r.payload.day)).toEqual([3, 7, 14]);
    expect(rows[0].runAt).toEqual(new Date(sentAt.getTime() + 3 * DAY));
    expect(rows.every((r: any) => r.type === QUOTE_SIGNATURE_REMINDER_JOB && r.tenantId === 't-1')).toBe(true);
  });

  it('a signed quote gets no reminder even if the job was already claimed', async () => {
    mockPrisma.quote.findFirst.mockResolvedValue({ status: 'SIGNED' });
    await quoteSignatureReminderService.handleJob(
      job({ type: QUOTE_SIGNATURE_REMINDER_JOB, payload: { quoteId: 'q-1', day: 3, sentAt: sentAt.toISOString(), recipientEmail: 'a@b.c', recipientName: 'A', publicLink: 'x' } }),
      new Date(sentAt.getTime() + 3 * DAY + 60_000),
    );
    expect(tenantMailerService.sendTenantEmail).not.toHaveBeenCalled();
  });

  it('sends on the due day and throws on delivery failure so the queue retries', async () => {
    mockPrisma.quote.findFirst.mockResolvedValue({ status: 'SENT' });
    (tenantMailerService.sendTenantEmail as jest.Mock).mockResolvedValueOnce({ sent: true });
    const reminderJob = job({ type: QUOTE_SIGNATURE_REMINDER_JOB, payload: { quoteId: 'q-1', day: 7, sentAt: sentAt.toISOString(), recipientEmail: 'a@b.c', recipientName: 'A', publicLink: 'x' } });
    const onDay = new Date(sentAt.getTime() + 7 * DAY + 60_000);

    await quoteSignatureReminderService.handleJob(reminderJob, onDay);
    expect((tenantMailerService.sendTenantEmail as jest.Mock).mock.calls[0][0]).toMatchObject({ tenantId: 't-1', to: 'a@b.c' });

    (tenantMailerService.sendTenantEmail as jest.Mock).mockResolvedValueOnce({ sent: false, error: 'no mailbox' });
    await expect(quoteSignatureReminderService.handleJob(reminderJob, onDay)).rejects.toThrow('no mailbox');
  });

  it('skips a reminder that is more than a day late (same window as before)', async () => {
    mockPrisma.quote.findFirst.mockResolvedValue({ status: 'SENT' });
    await quoteSignatureReminderService.handleJob(
      job({ type: QUOTE_SIGNATURE_REMINDER_JOB, payload: { quoteId: 'q-1', day: 3, sentAt: sentAt.toISOString(), recipientEmail: 'a@b.c', recipientName: 'A', publicLink: 'x' } }),
      new Date(sentAt.getTime() + 4 * DAY + 1),
    );
    expect(tenantMailerService.sendTenantEmail).not.toHaveBeenCalled();
  });

  it('cancels pending reminders when the quote is rejected or accepted by status change', async () => {
    (quotesRepository.findById as jest.Mock).mockResolvedValue({ id: 'q-1', status: 'SENT' });
    (quotesRepository.update as jest.Mock).mockResolvedValue({ id: 'q-1', status: 'REJECTED', quoteNumber: 'Q-1', items: [] });

    await quotesService.updateStatus('q-1', 't-1', 'REJECTED');

    expect(mockPrisma.scheduledJob.updateMany).toHaveBeenCalledWith({
      where: { tenantId: 't-1', type: { in: [QUOTE_SIGNATURE_REMINDER_JOB] }, status: 'PENDING', payload: { path: ['quoteId'], equals: 'q-1' } },
      data: { status: 'CANCELLED' },
    });
  });
});

describe('proposal reminders', () => {
  it('queues day 3/7/14/25 jobs and cancels them when answered', async () => {
    await proposalReminderService.scheduleReminders({
      tenantId: 't-1', proposalId: 'p-1', leadId: 'l-1', leadName: 'Ann Lee', proposalLink: '/proposal-view/x',
      sentAt: new Date('2026-12-01T10:00:00Z'),
    });
    expect(mockPrisma.scheduledJob.createMany.mock.calls[0][0].data.map((r: any) => r.payload.day)).toEqual([3, 7, 14, 25]);

    mockPrisma.scheduledJob.updateMany.mockClear();
    await proposalReminderService.cancelReminders('t-1', 'p-1');
    expect(mockPrisma.scheduledJob.updateMany).toHaveBeenCalledWith({
      where: { tenantId: 't-1', type: { in: [PROPOSAL_REMINDER_JOB] }, status: 'PENDING', payload: { path: ['proposalId'], equals: 'p-1' } },
      data: { status: 'CANCELLED' },
    });
  });

  it('an accepted proposal gets no reminder', async () => {
    mockPrisma.proposal.findFirst.mockResolvedValue({ status: 'ACCEPTED' });
    await proposalReminderService.handleJob(
      job({ type: PROPOSAL_REMINDER_JOB, payload: { proposalId: 'p-1', day: 3, sentAt: new Date().toISOString(), leadName: 'A', leadEmail: 'a@b.c', proposalLink: '/x' } }),
    );
    expect(tenantMailerService.sendTenantEmail).not.toHaveBeenCalled();
  });
});

describe('advisory lock for app-wide sweeps', () => {
  it('runs the sweep only when this process wins the lock', async () => {
    const tx = { $queryRaw: jest.fn() };
    mockPrisma.$transaction.mockImplementation((fn: any) => fn(tx));
    const sweep = jest.fn().mockResolvedValue('done');

    tx.$queryRaw.mockResolvedValueOnce([{ locked: true }]);
    await expect(withAdvisoryLock('invoice-reminder-sweep', sweep)).resolves.toEqual({ acquired: true, result: 'done' });

    tx.$queryRaw.mockResolvedValueOnce([{ locked: false }]);
    await expect(withAdvisoryLock('invoice-reminder-sweep', sweep)).resolves.toEqual({ acquired: false });
    expect(sweep).toHaveBeenCalledTimes(1);
    expect((tx.$queryRaw.mock.calls[0][0] as string[]).join('?')).toMatch(/pg_try_advisory_xact_lock\(hashtext\(\?\)\)/);
  });
});
