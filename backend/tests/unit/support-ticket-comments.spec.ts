jest.mock('../../src/config/database', () => ({ prisma: { $transaction: jest.fn() } }));

import { prisma } from '../../src/config/database';
import { SupportTicketsRepository } from '../../src/modules/support-tickets/support-tickets.repository';

const repository = new SupportTicketsRepository();
const requester = { userId: 'owner', email: 'owner@example.test' };
const message = { sender: 'Owner', message: 'Additional details', isStaff: false };
let tx: any;
let ticket: any;

beforeEach(() => {
  ticket = { id: 'ticket', tenantId: 'tenant-a', status: 'OPEN', resolvedAt: null, messagesCount: 0 };
  tx = {
    supportTicket: {
      findFirst: jest.fn(async () => ({ ...ticket })),
      update: jest.fn(async ({ data }) => {
        const { messagesCount, ...fields } = data;
        Object.assign(ticket, fields);
        ticket.messagesCount += messagesCount?.increment || 0;
        return { ...ticket };
      }),
      updateMany: jest.fn(async ({ where, data }) => {
        if (!where.status.in.includes(ticket.status)) return { count: 0 };
        Object.assign(ticket, data);
        return { count: 1 };
      }),
      findUniqueOrThrow: jest.fn(async () => ({ ...ticket })),
    },
    ticketMessage: { create: jest.fn() },
  };
  (prisma.$transaction as jest.Mock).mockImplementation(callback => callback(tx));
});

it.each([
  ['OPEN', 'CLOSED'], ['CLOSED', 'OPEN'], ['WAITING', 'RESOLVED'],
])('a requester comment does not undo a concurrent %s -> %s transition', async (oldStatus, newStatus) => {
  ticket.status = oldStatus;
  ticket.resolvedAt = oldStatus === 'CLOSED' ? new Date('2026-10-01T00:00:00Z') : null;
  const resolvedAt = newStatus === 'OPEN' ? null : new Date('2026-10-05T00:00:00Z');
  tx.ticketMessage.create.mockImplementation(async () => {
    ticket.status = newStatus;
    ticket.resolvedAt = resolvedAt;
  });
  const result = await repository.addMessageForRequester('ticket', 'tenant-a', requester, message);
  expect(result).toMatchObject({ status: newStatus, resolvedAt, messagesCount: 1 });
  expect(tx.supportTicket.update).toHaveBeenCalledWith({ where: { id: 'ticket' }, data: { messagesCount: { increment: 1 } } });
});

it('returns 404 for an inaccessible ticket without saving a comment', async () => {
  tx.supportTicket.findFirst.mockResolvedValue(null);
  await expect(repository.addMessageForRequester('foreign', 'tenant-a', requester, message)).rejects.toMatchObject({ statusCode: 404 });
  expect(tx.ticketMessage.create).not.toHaveBeenCalled();
  expect(tx.supportTicket.update).not.toHaveBeenCalled();
});

it('scopes requester comments and never accepts staff/internal flags from a customer', async () => {
  await repository.addMessageForRequester('ticket', 'tenant-a', requester, { ...message, isStaff: true, isInternal: true });
  expect(tx.supportTicket.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: {
    id: 'ticket', AND: [{ tenantId: 'tenant-a', deletedAt: null, OR: [
      { requesterUserId: 'owner' }, { requesterEmail: 'owner@example.test' },
    ] }],
  } }));
  expect(tx.ticketMessage.create).toHaveBeenCalledWith({ data: {
    ticketId: 'ticket', sender: 'Owner', message: 'Additional details', isStaff: false, isInternal: false,
  } });
});

it.each([false, true])('a staff comment (internal=%s) does not undo a concurrent close', async isInternal => {
  const resolvedAt = new Date('2026-10-05T00:00:00Z');
  tx.ticketMessage.create.mockImplementationOnce(async () => {
    ticket.status = 'CLOSED';
    ticket.resolvedAt = resolvedAt;
  });
  const result = await repository.addMessageForAdmin('ticket', { ...message, isStaff: true, isInternal });
  expect(result).toMatchObject({ status: 'CLOSED', resolvedAt, messagesCount: isInternal ? 0 : 1 });
  expect(tx.ticketMessage.create).toHaveBeenCalledTimes(1);
});

it.each(['OPEN', 'WAITING'])('still advances %s when a public staff reply is saved', async status => {
  ticket.status = status;
  const result = await repository.addMessageForAdmin('ticket', { ...message, isStaff: true });
  expect(result).toMatchObject({ status: 'IN_PROGRESS', resolvedAt: null, messagesCount: 1 });
  expect(tx.supportTicket.updateMany).toHaveBeenCalledWith({
    where: { id: 'ticket', status: { in: ['OPEN', 'WAITING'] } },
    data: { status: 'IN_PROGRESS', resolvedAt: null },
  });
  expect(tx.ticketMessage.create).toHaveBeenCalledTimes(2);
  expect(tx.ticketMessage.create).toHaveBeenLastCalledWith({ data: expect.objectContaining({ sender: 'System', isInternal: true }) });
});

it.each(['CLOSED', 'RESOLVED'])('does not reopen %s with an ordinary staff reply', async status => {
  ticket.status = status;
  ticket.resolvedAt = new Date('2026-10-01T00:00:00Z');
  const result = await repository.addMessageForAdmin('ticket', { ...message, isStaff: true });
  expect(result).toMatchObject({ status, resolvedAt: ticket.resolvedAt, messagesCount: 1 });
  expect(tx.ticketMessage.create).toHaveBeenCalledTimes(1);
});

it('keeps internal notes out of the public count without advancing an open ticket', async () => {
  const result = await repository.addMessageForAdmin('ticket', { ...message, isStaff: true, isInternal: true });
  expect(result).toMatchObject({ status: 'OPEN', messagesCount: 0 });
  expect(tx.supportTicket.updateMany).not.toHaveBeenCalled();
});
