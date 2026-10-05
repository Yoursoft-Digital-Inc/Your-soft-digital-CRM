jest.mock('../../src/config/database', () => ({ prisma: { email: { findMany: jest.fn(), updateMany: jest.fn() } } }));
jest.mock('../../src/modules/emails/mailbox.repository', () => ({ mailboxRepository: { getRuntimeConfig: jest.fn() } }));
jest.mock('../../src/common/services/mailer.service', () => ({ mailerService: { sendMailWithConfigDetailed: jest.fn() } }));
jest.mock('../../src/common/services/activity-logger.service', () => ({ activityLogger: { log: jest.fn() } }));
jest.mock('../../src/config', () => ({ config: { upload: { uploadPath: '/synthetic/uploads' } } }));
jest.mock('fs/promises', () => ({ __esModule: true, default: { readFile: jest.fn(), unlink: jest.fn() } }));

import { prisma } from '../../src/config/database';
import { EmailsService } from '../../src/modules/emails/emails.service';
import { emailsRepository } from '../../src/modules/emails/emails.repository';
import { mailboxRepository } from '../../src/modules/emails/mailbox.repository';
import { mailerService } from '../../src/common/services/mailer.service';

const db = prisma.email as unknown as { findMany: jest.Mock; updateMany: jest.Mock };
const send = mailerService.sendMailWithConfigDetailed as jest.Mock;
const mailbox = mailboxRepository.getRuntimeConfig as jest.Mock;
const dueAt = new Date('2020-01-01T00:00:00Z');
const original = () => ({
  id: 'draft-a', tenantId: 'tenant-a', mailboxOwnerUserId: 'owner-a',
  status: 'DRAFT', folder: 'DRAFTS', deletedAt: null, scheduledFor: dueAt,
  updatedAt: new Date('2019-12-01T00:00:00Z'), messageId: null,
  subject: 'Synthetic scheduled QA', toAddresses: [{ email: 'recipient@example.invalid' }],
  attachments: [],
});
let row: Record<string, any>;
const worker = () => new EmailsService().sendDueScheduledDrafts();

beforeEach(() => {
  row = original();
  mailbox.mockResolvedValue({ tenantId: 'tenant-a', smtp: { host: 'smtp.example.invalid', port: 587, user: 'sender@example.invalid', pass: 'synthetic-only' } });
  send.mockImplementation(async (_config, options) => ({ sent: true, messageId: options.messageId }));
  db.findMany.mockImplementation(async () => row.status === 'DRAFT' && row.scheduledFor ? [{ ...row }] : []);
  // Model the DB's atomic updateMany predicate against one shared row. Two
  // service instances use the real repository, not a mocked claim result.
  db.updateMany.mockImplementation(async ({ where, data }) => {
    const matches = Object.entries(where).every(([key, expected]: [string, any]) => {
      if (key === 'scheduledFor' && expected !== null) {
        return row.scheduledFor?.getTime() === expected.equals.getTime()
          && row.scheduledFor <= expected.lte;
      }
      if (expected instanceof Date) return row[key]?.getTime() === expected.getTime();
      return row[key] === expected;
    });
    if (!matches) return { count: 0 };
    Object.assign(row, data, { updatedAt: new Date() });
    return { count: 1 };
  });
});

it('two workers reading the same due snapshot issue only one SMTP attempt', async () => {
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  send.mockImplementation(async (_config, options) => {
    expect(row).toMatchObject({ status: 'FAILED', scheduledFor: null, messageId: options.messageId });
    await pending;
    return { sent: true, messageId: options.messageId };
  });
  const first = worker();
  const second = worker();
  await second;
  expect(send).toHaveBeenCalledTimes(1);
  release();
  await first;
  await worker();
  expect(send).toHaveBeenCalledTimes(1);
  expect(row).toMatchObject({ status: 'SENT', folder: 'SENT', scheduledFor: null });
  const claims = db.updateMany.mock.calls.filter(([args]) => args.data.status === 'FAILED');
  expect(claims).toHaveLength(2);
  expect(claims[0][0].where).toMatchObject({
    id: 'draft-a', tenantId: 'tenant-a', mailboxOwnerUserId: 'owner-a', status: 'DRAFT',
    folder: 'DRAFTS', deletedAt: null, scheduledFor: { equals: dueAt, lte: expect.any(Date) },
    updatedAt: original().updatedAt,
  });
  expect(db.findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 25 }));
});

it.each(['unknown', 'partial', 'rejected'])('%s SMTP outcome is never automatically retried on later ticks', async outcome => {
  send.mockResolvedValue({ sent: false, outcome });
  await Promise.all([worker(), worker()]);
  await worker();
  expect(send).toHaveBeenCalledTimes(1);
  expect(row).toMatchObject({ status: 'FAILED', folder: 'DRAFTS', scheduledFor: null, messageId: expect.any(String) });
});

it('a thrown SMTP error leaves a durable unscheduled attempt without a blind retry', async () => {
  send.mockRejectedValue(new Error('Synthetic ambiguous provider failure'));
  await worker();
  await worker();
  expect(send).toHaveBeenCalledTimes(1);
  expect(row).toMatchObject({ status: 'FAILED', scheduledFor: null });
});

it('a DB failure after SMTP acceptance cannot enqueue a duplicate', async () => {
  const update = db.updateMany.getMockImplementation()!;
  db.updateMany.mockImplementation(async args => {
    if (args.data.status === 'SENT') throw new Error('Synthetic DB outage');
    return update(args);
  });
  await worker();
  await worker();
  expect(send).toHaveBeenCalledTimes(1);
  expect(row).toMatchObject({ status: 'FAILED', scheduledFor: null });
});

it('a lost claim response does not permit SMTP or a later retry', async () => {
  const update = db.updateMany.getMockImplementation()!;
  db.updateMany.mockImplementation(async args => {
    await update(args);
    throw new Error('Synthetic connection lost after commit');
  });
  await worker();
  await worker();
  expect(send).not.toHaveBeenCalled();
  expect(row).toMatchObject({ status: 'FAILED', scheduledFor: null });
});

it.each(['scheduledFor', 'updatedAt', 'mailboxOwnerUserId', 'tenantId', 'deletedAt', 'folder'])('rejects a stale %s snapshot before sending', async field => {
  db.findMany.mockImplementation(async () => {
    const snapshot = { ...row };
    row[field] = ['scheduledFor', 'updatedAt', 'deletedAt'].includes(field) ? new Date('2099-01-01') : 'changed';
    return [snapshot];
  });
  await worker();
  expect(send).not.toHaveBeenCalled();
});

it('cannot claim a future or unscheduled draft', async () => {
  row.scheduledFor = new Date('2099-01-01');
  await expect(emailsRepository.claimScheduledDraft(row as never, 'attempt')).resolves.toBe(false);
  row.scheduledFor = null;
  await expect(emailsRepository.claimScheduledDraft(row as never, 'attempt')).resolves.toBe(false);
  expect(db.updateMany).toHaveBeenCalledTimes(1);
});

it('a stale attempt token cannot finalize another attempt', async () => {
  row = { ...row, status: 'FAILED', scheduledFor: null, messageId: 'current-attempt' };
  await expect(emailsRepository.markDraftSent({ id: row.id, tenantId: row.tenantId, mailboxOwnerUserId: row.mailboxOwnerUserId, messageId: 'stale-attempt' }, {
    fromName: 'Synthetic QA', fromAddress: 'sender@example.invalid', sentAt: new Date(),
  })).resolves.toBe(false);
  expect(row.status).toBe('FAILED');
});

it('a draft removed during SMTP is not moved back into Sent', async () => {
  send.mockImplementation(async (_config, options) => {
    row.deletedAt = new Date();
    return { sent: true, messageId: options.messageId };
  });
  await worker();
  await worker();
  expect(send).toHaveBeenCalledTimes(1);
  expect(row.status).toBe('FAILED');
  expect(row.deletedAt).toBeInstanceOf(Date);
});

it('mailbox preflight failure does not consume the schedule or attempt SMTP', async () => {
  mailbox.mockResolvedValue({ tenantId: 'tenant-a', smtp: {} });
  await worker();
  expect(send).not.toHaveBeenCalled();
  expect(db.updateMany).not.toHaveBeenCalled();
  expect(row).toMatchObject({ status: 'DRAFT', scheduledFor: dueAt });
});
