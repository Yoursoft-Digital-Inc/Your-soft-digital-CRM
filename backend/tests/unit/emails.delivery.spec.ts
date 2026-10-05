jest.mock('../../src/modules/emails/emails.repository', () => ({ emailsRepository: {
  send: jest.fn(), saveDraft: jest.fn(), findScheduledDraftsDue: jest.fn(), claimScheduledDraft: jest.fn(), markDraftSent: jest.fn(), findById: jest.fn(),
  updateReadStatus: jest.fn(), toggleStar: jest.fn(), toggleImportant: jest.fn(), setLabels: jest.fn(), snooze: jest.fn(),
  moveToFolder: jest.fn(), delete: jest.fn(), permanentlyDelete: jest.fn(),
} }));
jest.mock('../../src/modules/emails/mailbox.repository', () => ({ mailboxRepository: { getRuntimeConfig: jest.fn() } }));
jest.mock('../../src/common/services/mailer.service', () => ({ mailerService: { sendMailWithConfigDetailed: jest.fn() } }));
jest.mock('../../src/common/services/activity-logger.service', () => ({ activityLogger: { log: jest.fn() } }));
jest.mock('../../src/config', () => ({ config: { upload: { uploadPath: '/synthetic/uploads' } } }));
jest.mock('fs/promises', () => ({ __esModule: true, default: { readFile: jest.fn(), unlink: jest.fn() } }));

import fs from 'fs/promises';
import { EmailsService } from '../../src/modules/emails/emails.service';
import { emailsRepository } from '../../src/modules/emails/emails.repository';
import { mailboxRepository } from '../../src/modules/emails/mailbox.repository';
import { mailerService } from '../../src/common/services/mailer.service';

const repo = emailsRepository as jest.Mocked<typeof emailsRepository>;
const mailbox = mailboxRepository.getRuntimeConfig as jest.Mock;
const send = mailerService.sendMailWithConfigDetailed as jest.Mock;
const service = new EmailsService();
const message = { toAddresses: [{ email: 'recipient@example.invalid' }], subject: 'Synthetic QA', bodyText: 'Local test' };
const config = () => ({ tenantId: 'tenant-a', userId: 'owner-a', smtp: { host: 'smtp.example.invalid', port: 587, user: 'sender@example.invalid', pass: 'synthetic-only' } });
const file = { originalname: 'synthetic.txt', filename: 'test.txt', path: '/synthetic/temp.txt', size: 4, mimetype: 'text/plain' } as Express.Multer.File;
beforeEach(() => {
  mailbox.mockResolvedValue(config());
  send.mockResolvedValue({ sent: true, messageId: 'synthetic-message' });
  repo.send.mockResolvedValue({ id: 'email-a', ...message, folder: 'SENT', attachments: [], labels: [] } as never);
  repo.saveDraft.mockResolvedValue({ id: 'draft-a', ...message, folder: 'DRAFTS', attachments: [], labels: [] } as never);
  repo.findScheduledDraftsDue.mockResolvedValue([{ id: 'draft-a', tenantId: 'tenant-a', mailboxOwnerUserId: 'owner-a', ...message, attachments: [] }] as never);
  repo.claimScheduledDraft.mockResolvedValue(true);
  repo.markDraftSent.mockResolvedValue(true);
  (fs.readFile as jest.Mock).mockResolvedValue(Buffer.from('test'));
});

it.each(['send', 'draft'])('%s rejects a mailbox from another tenant before provider or persistence calls', async action => {
  mailbox.mockResolvedValue({ ...config(), tenantId: 'tenant-b' });
  const operation = action === 'send' ? service.sendEmail.bind(service) : service.saveDraft.bind(service);
  await expect(operation('tenant-a', 'owner-a', message, undefined, [file])).rejects.toMatchObject({ statusCode: 400 });
  expect(send).not.toHaveBeenCalled();
  expect(repo.send).not.toHaveBeenCalled(); expect(repo.saveDraft).not.toHaveBeenCalled();
  expect(fs.unlink).toHaveBeenCalledWith(file.path);
});

it('a failed immediate delivery is not persisted as sent and uploaded files are cleaned', async () => {
  send.mockResolvedValue({ sent: false, error: 'SMTP unavailable' });
  await expect(service.sendEmail('tenant-a', 'owner-a', message, undefined, [file])).rejects.toMatchObject({ statusCode: 503 });
  expect(repo.send).not.toHaveBeenCalled();
  expect(fs.unlink).toHaveBeenCalledWith(file.path);
});

it('an accepted immediate delivery persists provider id and attachment metadata, not raw content', async () => {
  await service.sendEmail('tenant-a', 'owner-a', message, { userId: 'owner-a' }, [file]);
  expect(send).toHaveBeenCalledTimes(1);
  expect(repo.send).toHaveBeenCalledWith('tenant-a', expect.objectContaining({ messageId: 'synthetic-message', attachments: [{
    filename: 'synthetic.txt', mimeType: 'text/plain', size: 4, path: '/uploads/tenant-a/emails/test.txt',
  }] }), expect.objectContaining({ mailboxOwnerUserId: 'owner-a' }));
  expect(fs.unlink).not.toHaveBeenCalled();
});

it('saving a draft preserves scheduling without sending', async () => {
  await service.saveDraft('tenant-a', 'owner-a', { ...message, scheduledFor: '2027-01-01T00:00:00.000Z' });
  expect(repo.saveDraft).toHaveBeenCalledWith('tenant-a', expect.objectContaining({ scheduledFor: '2027-01-01T00:00:00.000Z' }), expect.objectContaining({ mailboxOwnerUserId: 'owner-a' }));
  expect(send).not.toHaveBeenCalled();
});

it('scheduled delivery refuses an owner whose mailbox now belongs to another tenant', async () => {
  mailbox.mockResolvedValue({ ...config(), tenantId: 'tenant-b' });
  await service.sendDueScheduledDrafts();
  expect(send).not.toHaveBeenCalled(); expect(repo.markDraftSent).not.toHaveBeenCalled();
});

it('failed scheduled delivery remains unsent without finalizing the claim', async () => {
  send.mockResolvedValueOnce({ sent: false });
  await service.sendDueScheduledDrafts();
  expect(repo.markDraftSent).not.toHaveBeenCalled();
  expect(repo.claimScheduledDraft).toHaveBeenCalledTimes(1);
});

it('successful scheduled delivery finalizes only its own claim', async () => {
  await service.sendDueScheduledDrafts();
  expect(repo.markDraftSent).toHaveBeenCalledWith(expect.objectContaining({ id: 'draft-a', tenantId: 'tenant-a', mailboxOwnerUserId: 'owner-a', messageId: expect.any(String) }), expect.objectContaining({ messageId: 'synthetic-message' }));
});

it.each(['partial', 'unknown'])('%s immediate delivery is a non-retryable conflict, never falsely persisted as sent', async outcome => {
  send.mockResolvedValue({ sent: false, outcome, error: 'Check provider records before retrying.' });
  await expect(service.sendEmail('tenant-a', 'owner-a', message, undefined, [file])).rejects.toMatchObject({ statusCode: 409, message: 'Check provider records before retrying.' });
  expect(repo.send).not.toHaveBeenCalled();
  expect(send).toHaveBeenCalledTimes(1);
  expect(fs.unlink).toHaveBeenCalledWith(file.path);
});

it.each(['markAsRead', 'toggleStar', 'toggleImportant', 'setLabels', 'snooze', 'moveToFolder', 'deleteEmail', 'permanentlyDeleteEmail'] as const)('%s does not mutate another mailbox or tenant', async action => {
  repo.findById.mockResolvedValue(null);
  const invoke = service[action] as (...args: any[]) => Promise<unknown>;
  await expect(invoke.call(service, 'foreign-email', 'tenant-a', 'owner-a')).rejects.toMatchObject({ statusCode: 404 });
  expect(repo.findById).toHaveBeenCalledWith('foreign-email', 'tenant-a', 'owner-a');
  for (const method of ['updateReadStatus', 'toggleStar', 'toggleImportant', 'setLabels', 'snooze', 'moveToFolder', 'delete', 'permanentlyDelete'] as const) expect(repo[method]).not.toHaveBeenCalled();
});
