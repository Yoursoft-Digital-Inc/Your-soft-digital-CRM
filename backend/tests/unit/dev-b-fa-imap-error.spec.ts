jest.mock('imapflow', () => ({
  ImapFlow: jest.fn().mockImplementation(() => ({
    connect: jest.fn().mockRejectedValue(new Error('getaddrinfo ENOTFOUND imap.qa-fa-unreachable.invalid')),
    logout: jest.fn().mockResolvedValue(undefined),
  })),
}));
jest.mock('../../src/config/database', () => ({ prisma: { email: { count: jest.fn().mockResolvedValue(0) } } }));
jest.mock('../../src/common/utils/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), debug: jest.fn(), error: jest.fn() } }));
jest.mock('../../src/modules/emails/mailbox.repository', () => ({
  mailboxRepository: {
    getRuntimeConfig: jest.fn().mockResolvedValue({ tenantId: 't1', userId: 'u1', imap: { host: 'imap.qa-fa-unreachable.invalid', port: 993, user: 'a', pass: 'b', encryption: 'SSL' } }),
  },
}));

import { imapService } from '../../src/common/services/imap.service';
import { imapPoller } from '../../src/common/services/imap-poller.service';

describe('#102 an unreachable IMAP host is reported, not swallowed', () => {
  beforeAll(() => jest.spyOn(console, 'error').mockImplementation(() => undefined));

  it('fetchNewEmails throws with the connection reason', async () => {
    await expect(imapService.fetchNewEmails('t1', 'u1', { host: 'imap.qa-fa-unreachable.invalid', port: 993, user: 'a', pass: 'b' } as any))
      .rejects.toThrow(/IMAP connection failed: .*ENOTFOUND/);
  });

  it('fetch-now returns the error so the mailbox shows as in error', async () => {
    const result = await imapPoller.fetchForUser('u1');
    expect(result.fetched).toBe(0);
    expect(result.error).toMatch(/ENOTFOUND/);
  });
});
