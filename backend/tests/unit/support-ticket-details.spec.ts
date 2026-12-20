jest.mock('../../src/config/database', () => ({ prisma: { $transaction: jest.fn() } }));
import { prisma } from '../../src/config/database';
import { SupportTicketsRepository } from '../../src/modules/support-tickets/support-tickets.repository';
import { createSupportTicketSchema, updateSupportTicketStatusSchema } from '../../src/modules/support-tickets/support-tickets.validators';
import { toSupportTicketDto } from '../../src/modules/support-tickets/support-tickets.dto';

const repository = new SupportTicketsRepository();
const url = 'https://roofing.zodo.ca/settings/general?tab=workspace';
const oldFile = { name: 'before.png', url: 'https://api.zodo.ca/uploads/test/before.png' };
const newFile = { name: 'after.png', url: 'https://api.zodo.ca/uploads/test/after.png' };
let tx: any, ticket: any;
beforeEach(() => {
  ticket = { id: 'ticket', tenantId: 'tenant', status: 'RESOLVED', attachments: [oldFile], pageUrl: url,
    createdAt: new Date(), updatedAt: new Date(), messages: [], tags: [] };
  tx = { supportTicket: { count: jest.fn().mockResolvedValue(1), findMany: jest.fn().mockResolvedValue([{ ticketNumber: 'TK-0001' }]), create: jest.fn(), findFirst: jest.fn().mockResolvedValue(ticket),
    updateMany: jest.fn().mockResolvedValue({ count: 1 }), findUniqueOrThrow: jest.fn().mockResolvedValue(ticket) }, ticketMessage: { create: jest.fn() } };
  (prisma.$transaction as jest.Mock).mockImplementation(fn => fn(tx));
});

it.each(['javascript:alert(1)', 'file:///tmp/example', 'https://user:secret@example.com', 'not-a-url', 'ftp://example.com', 'https://example.com/' + 'x'.repeat(2048)])('rejects unsafe or invalid page URL %s', value => {
  expect(createSupportTicketSchema.safeParse({ body: { subject: 'Issue', description: 'Example description', pageUrl: value } }).success).toBe(false);
  expect(updateSupportTicketStatusSchema.safeParse({ body: { status: 'OPEN', comment: 'Still broken', pageUrl: value } }).success).toBe(false);
});
it('normalizes URLs and keeps older API clients compatible', () => {
  expect(createSupportTicketSchema.parse({ body: { subject: 'Issue', description: 'Example description', pageUrl: ` ${url} ` } }).body.pageUrl).toBe(url);
  expect(updateSupportTicketStatusSchema.safeParse({ body: { status: 'CLOSED' } }).success).toBe(true);
});
it('stores the create page URL and attachments', async () => {
  await repository.create('tenant', { userId: 'owner', requesterName: 'Owner', requesterEmail: 'owner@example.test' }, { subject: 'Issue', description: 'Details', pageUrl: url, attachments: [oldFile] });
  expect(tx.supportTicket.create.mock.calls[0][0].data).toMatchObject({ pageUrl: url, attachments: [oldFile] });
  expect(tx.supportTicket.create.mock.calls[0][0].data).toMatchObject({ messagesCount: 1, messages: { create: { message: `Page URL: ${url}`, isInternal: false } } });
});
it.each(['RESOLVED', 'CLOSED'])('reopens %s atomically while preserving older files and recording the page URL in history', async status => {
  ticket.status = status;
  await repository.updateStatusForRequester('ticket', 'tenant', { userId: 'owner' }, 'OPEN', 'Owner', ' Still broken ', { pageUrl: url, attachments: [newFile] });
  expect(tx.supportTicket.findFirst.mock.calls[0][0].where).toEqual({ id: 'ticket', AND: [{ tenantId: 'tenant', deletedAt: null, OR: [{ requesterUserId: 'owner' }] }] });
  expect(tx.supportTicket.updateMany).toHaveBeenCalledWith({ where: { id: 'ticket', status, updatedAt: ticket.updatedAt }, data: {
    status: 'OPEN', resolvedAt: null, pageUrl: url, attachments: [oldFile, newFile], messagesCount: { increment: 1 },
  } });
  expect(tx.ticketMessage.create.mock.calls[0][0].data).toMatchObject({ message: `Still broken\n\nPage URL: ${url}\n\nAttached 1 file(s) when reopening.`, isInternal: false });
});
it('does not mutate another requester or tenant ticket', async () => {
  tx.supportTicket.findFirst.mockResolvedValue(null);
  await expect(repository.updateStatusForRequester('other', 'tenant', { userId: 'owner' }, 'OPEN', 'Owner', 'Issue', { attachments: [newFile] })).rejects.toMatchObject({ statusCode: 404 });
  expect(tx.supportTicket.updateMany).not.toHaveBeenCalled();
});
it('requires a reopening comment even with a URL and attachment', async () => {
  await expect(repository.updateStatusForRequester('ticket', 'tenant', { userId: 'owner' }, 'OPEN', 'Owner', ' ', { pageUrl: url, attachments: [newFile] })).rejects.toThrow('comment');
  expect(tx.supportTicket.updateMany).not.toHaveBeenCalled();
});
it('rejects attachment uploads on closing', async () => {
  await expect(repository.updateStatusForRequester('ticket', 'tenant', { userId: 'owner' }, 'CLOSED', 'Owner', 'Done', { attachments: [newFile] })).rejects.toThrow('only');
});
it('rejects stale status versions without adding the reopening message', async () => {
  tx.supportTicket.updateMany.mockResolvedValue({ count: 0 });
  await expect(repository.updateStatusForRequester('ticket', 'tenant', { userId: 'owner' }, 'OPEN', 'Owner', 'Issue', { attachments: [newFile] })).rejects.toThrow('changed');
  expect(tx.ticketMessage.create).not.toHaveBeenCalled();
});
it('does not silently discard files when a duplicate reopening arrives', async () => {
  ticket.status = 'OPEN';
  await expect(repository.updateStatusForRequester('ticket', 'tenant', { userId: 'owner' }, 'OPEN', 'Owner', 'Issue', { attachments: [newFile] })).rejects.toThrow('status changed');
});
it.each(['crm', 'admin'] as const)('exposes page URL and attachments to the authorized %s viewer', viewer => {
  expect(toSupportTicketDto(ticket, { viewer })).toMatchObject({ pageUrl: url, attachments: [oldFile] });
});
