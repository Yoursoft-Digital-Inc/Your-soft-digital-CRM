jest.mock('../../src/config/database', () => ({
  prisma: {
    employee: { findMany: jest.fn() },
    chatRoom: { findMany: jest.fn(), findFirst: jest.fn(), count: jest.fn(), update: jest.fn(), create: jest.fn() },
    chatParticipant: { findFirst: jest.fn(), findMany: jest.fn(), updateMany: jest.fn(), update: jest.fn() },
    chatMessage: { create: jest.fn(), findMany: jest.fn(), findFirst: jest.fn(), count: jest.fn(), update: jest.fn() },
    $transaction: jest.fn(),
  },
}));
jest.mock('../../src/modules/notifications/notifications.manager', () => ({
  notificationManager: { notifyNewChatMessage: jest.fn() },
}));
jest.mock('../../src/common/utils/logger', () => ({ logger: { warn: jest.fn() } }));

import type { Request, Response } from 'express';
import { prisma } from '../../src/config/database';
import { notificationManager } from '../../src/modules/notifications/notifications.manager';
import { ChatRepository } from '../../src/modules/chat/chat.repository';
import { ChatController } from '../../src/modules/chat/chat.controller';
import { ChatService } from '../../src/modules/chat/chat.service';
import { presenceSessionsSelect } from '../../src/modules/chat/chat-presence';
import { requirePermission } from '../../src/common/middleware/permission.middleware';
import { getRoleDefinition } from '../../src/common/constants/roles';
import { getMessageStatus, toConversationResponseDto, toMessageResponseDto, type MessageWithSender, type ParticipantWithEmployee, type ChatRoomWithRelations } from '../../src/modules/chat/chat.dto';

const db = prisma as unknown as {
  employee: { findMany: jest.Mock };
  chatRoom: Record<'findMany' | 'findFirst' | 'count' | 'update' | 'create', jest.Mock>;
  chatParticipant: Record<'findFirst' | 'findMany' | 'updateMany' | 'update', jest.Mock>;
  chatMessage: Record<'create' | 'findMany' | 'findFirst' | 'count' | 'update', jest.Mock>;
  $transaction: jest.Mock;
};
const notify = notificationManager.notifyNewChatMessage as jest.Mock;
const repository = new ChatRepository();
const sentAt = new Date('2026-09-19T10:00:00Z');
const before = new Date('2026-09-19T09:00:00Z');
const after = new Date('2026-09-19T11:00:00Z');
const message = { id: 'message-1', roomId: 'room-1', senderId: 'sender', content: 'Hello', messageType: 'text', attachments: [], isEdited: false, editedAt: null, createdAt: sentAt, deletedAt: null } as MessageWithSender;

function participant(employeeId: string, extra: Partial<ParticipantWithEmployee> = {}): ParticipantWithEmployee {
  return {
    id: `participant-${employeeId}`, roomId: 'room-1', employeeId, joinedAt: before, leftAt: null,
    lastReadAt: null, lastDeliveredAt: null, unreadCount: 1, isMuted: false, isPinned: false, isArchived: false,
    employee: { id: employeeId, isActive: true, user: { id: `user-${employeeId}`, firstName: employeeId, email: `${employeeId}@example.test`, lastLoginAt: null } },
    ...extra,
  } as ParticipantWithEmployee;
}
function room(participants: ParticipantWithEmployee[]): ChatRoomWithRelations {
  return { id: 'room-1', tenantId: 'tenant-a', name: null, isGroup: false, lastMessageAt: sentAt, lastMessagePreview: 'Hello', participants, messages: [message], createdAt: before, updatedAt: sentAt } as ChatRoomWithRelations;
}
function response() {
  return { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() };
}

beforeEach(() => {
  jest.resetAllMocks();
  db.$transaction.mockImplementation(async (callback: (tx: typeof db) => unknown) => callback(db));
  db.chatParticipant.updateMany.mockResolvedValue({ count: 1 });
  db.chatMessage.count.mockResolvedValue(0);
});

describe('TK-0114 message status', () => {
  it.each([
    ['sent', []],
    ['sent', [participant('recipient')]],
    ['sent', [participant('recipient', { lastDeliveredAt: before })]],
    ['delivered', [participant('recipient', { lastDeliveredAt: sentAt })]],
    ['read', [participant('recipient', { lastReadAt: sentAt })]],
    ['sent', [participant('sender', { lastReadAt: after })]],
    ['sent', [participant('recipient', { joinedAt: after, lastReadAt: after })]],
    ['sent', [participant('one', { lastReadAt: after }), participant('two')]],
    ['delivered', [participant('one', { lastReadAt: after }), participant('two', { lastDeliveredAt: after })]],
    ['read', [participant('one', { lastReadAt: after }), participant('two', { lastReadAt: after })]],
  ] as const)('derives %s from recipient acknowledgements %#', (expected, recipients) => {
    expect(getMessageStatus({ ...message, recipients: [...recipients] })).toBe(expected);
  });

  it('exposes the same receipt in message and conversation DTOs', () => {
    const participants = [participant('sender'), participant('recipient', { lastReadAt: after })];
    expect(toMessageResponseDto({ ...message, recipients: participants }).status).toBe('read');
    expect(toConversationResponseDto(room(participants), 'sender').lastMessage?.status).toBe('read');
  });
});

describe('TK-0114 staff directory and tenant isolation', () => {
  it('permits chat for an explicitly granted staff role without granting the employee directory', async () => {
    const req = { permissions: ['chat.view', 'chat.create'], user: { userId: 'staff' } } as unknown as Request;
    for (const permission of ['chat.view', 'chat.create']) {
      const next = jest.fn();
      await requirePermission(permission)(req, {} as Response, next);
      expect(next).toHaveBeenCalledWith();
    }
    const denied = jest.fn();
    await requirePermission('employees.view')(req, {} as Response, denied);
    expect(denied.mock.calls[0][0]).toMatchObject({ statusCode: 403 });
  });

  it('does not infer chat-send permission from the default Employee or Viewer role name', async () => {
    for (const name of ['Employee', 'Viewer']) {
      const next = jest.fn();
      const permissions = getRoleDefinition(name)!.permissions;
      await requirePermission('chat.create')({ permissions } as Request, {} as Response, next);
      expect(next.mock.calls[0][0]).toMatchObject({ statusCode: 403 });
    }
    expect(getRoleDefinition('Employee')!.permissions).not.toContain('chat.view');
    expect(getRoleDefinition('Manager')!.permissions).toEqual(expect.arrayContaining(['chat.view', 'chat.create', 'employees.view']));
  });

  it.each(['tenant-a', 'tenant-b'])('uses only the authenticated tenant %s and projects chat-safe fields', async (tenantId) => {
    db.employee.findMany.mockResolvedValue([{ id: 'staff-1', isActive: true, user: { email: 'staff@example.test', refreshTokens: [] } }]);
    const req = { context: { tenantId }, query: { tenantId: 'attacker-tenant' }, body: { tenantId: 'attacker-tenant' } } as unknown as Request;
    const res = response();
    const next = jest.fn();
    await new ChatController().getDirectory(req, res as unknown as Response, next);
    expect(next).not.toHaveBeenCalled();
    expect(db.employee.findMany).toHaveBeenCalledWith({
      where: { tenantId, isActive: true },
      select: { id: true, department: true, position: true, isActive: true, user: { select: { firstName: true, lastName: true, email: true, avatar: true, refreshTokens: presenceSessionsSelect } } },
      orderBy: { id: 'asc' }, take: 200,
    });
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ data: [{ id: 'staff-1', isActive: true, user: { email: 'staff@example.test' }, status: 'offline', lastSeen: null }] }));
    expect(JSON.stringify(res.json.mock.calls)).not.toContain('refreshTokens');
  });

  it('rejects cross-tenant participants before creating a room', async () => {
    db.employee.findMany.mockResolvedValue([{ id: 'sender' }]);
    await expect(repository.createConversation('tenant-a', { participantIds: ['foreign-staff'] }, 'sender')).rejects.toThrow('unavailable for chat');
    expect(db.employee.findMany.mock.calls[0][0].where).toEqual({ tenantId: 'tenant-a', id: { in: ['sender', 'foreign-staff'] }, isActive: true });
    expect(db.chatRoom.create).not.toHaveBeenCalled();
  });

  it('rejects an inaccessible room before reading or saving messages', async () => {
    db.chatParticipant.findFirst.mockResolvedValue(null);
    await expect(repository.findMessages('foreign-room', 'tenant-a', 'sender', {})).rejects.toThrow('access');
    await expect(repository.sendMessage('foreign-room', 'tenant-a', 'sender', { content: 'Hello' })).rejects.toThrow('access');
    expect(db.chatParticipant.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { roomId: 'foreign-room', employeeId: 'sender', leftAt: null, room: { tenantId: 'tenant-a' } } }));
    expect(db.chatMessage.findMany).not.toHaveBeenCalled();
    expect(db.chatMessage.create).not.toHaveBeenCalled();
  });
});

describe('TK-0114 committed message and receipts', () => {
  it.each(['reject', 'throw'])('returns HTTP 201 when a notification fails by %s after commit', async (failure) => {
    let committed = false;
    const participants = [participant('sender'), participant('recipient'), participant('muted', { isMuted: true })];
    db.chatParticipant.findFirst.mockResolvedValue(participants[0]);
    db.chatMessage.create.mockResolvedValue(message);
    db.chatRoom.findFirst.mockResolvedValue(room(participants));
    db.$transaction.mockImplementation(async (callback: (tx: typeof db) => unknown) => {
      const value = await callback(db);
      committed = true;
      return value;
    });
    notify.mockImplementation(() => {
      expect(committed).toBe(true);
      if (failure === 'throw') throw new Error('Mock notification failure');
      return Promise.reject(new Error('Mock notification failure'));
    });
    const req = { context: { tenantId: 'tenant-a' }, user: { employeeId: 'sender' }, params: { id: 'room-1' }, body: { content: 'Hello' } } as unknown as Request;
    const res = response();
    const next = jest.fn();
    await new ChatController().sendMessage(req, res as unknown as Response, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true, data: expect.objectContaining({ id: 'message-1', status: 'sent' }) }));
    expect(db.chatMessage.create).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith('user-recipient', 'tenant-a', 'room-1', 'sender', 'Hello');
  });

  it('still fails a database save and never sends notifications', async () => {
    db.chatParticipant.findFirst.mockResolvedValue(participant('sender'));
    db.chatMessage.create.mockRejectedValue(new Error('Mock save failure'));
    await expect(new ChatService().sendMessage('room-1', 'tenant-a', 'sender', { content: 'Hello' })).rejects.toThrow('Mock save failure');
    expect(notify).not.toHaveBeenCalled();
  });

  it('preserves read status in the edit response', async () => {
    const participants = [participant('sender'), participant('recipient', { lastReadAt: after })];
    db.chatMessage.findFirst.mockResolvedValue(message);
    db.chatMessage.update.mockResolvedValue({ ...message, content: 'Edited', isEdited: true });
    db.chatRoom.findFirst.mockResolvedValue(room(participants));
    const result = await new ChatService().updateMessage('room-1', 'message-1', 'tenant-a', 'sender', { content: 'Edited' });
    expect(result.status).toBe('read');
    expect(result.content).toBe('Edited');
  });

  it('acknowledges only fetched conversation snapshots, monotonically', async () => {
    db.chatRoom.findMany.mockResolvedValue([room([participant('recipient')]), { id: 'empty', lastMessageAt: null }]);
    db.chatRoom.count.mockResolvedValue(2);
    await repository.findConversations('tenant-a', 'recipient', {});
    expect(db.chatRoom.findMany.mock.calls[0][0].where.tenantId).toBe('tenant-a');
    expect(db.chatParticipant.updateMany).toHaveBeenCalledTimes(1);
    expect(db.chatParticipant.updateMany).toHaveBeenCalledWith({ where: { roomId: 'room-1', employeeId: 'recipient', leftAt: null, OR: [{ lastDeliveredAt: null }, { lastDeliveredAt: { lt: sentAt } }] }, data: { lastDeliveredAt: sentAt } });
  });

  it.each([0, 1])('keeps newer read cursors and unread arrivals intact (updated=%s)', async (count) => {
    db.chatParticipant.findFirst.mockResolvedValue(participant('recipient'));
    db.chatMessage.findMany.mockResolvedValue([message]);
    db.chatParticipant.findMany.mockResolvedValue([participant('sender'), participant('recipient')]);
    db.chatParticipant.updateMany.mockResolvedValue({ count });
    db.chatMessage.count.mockResolvedValue(2);
    await repository.findMessages('room-1', 'tenant-a', 'recipient', {});
    expect(db.chatParticipant.updateMany).toHaveBeenCalledWith({ where: { id: 'participant-recipient', OR: [{ lastReadAt: null }, { lastReadAt: { lt: sentAt } }] }, data: { lastReadAt: sentAt } });
    if (count) {
      expect(db.chatParticipant.update).toHaveBeenCalledWith({ where: { id: 'participant-recipient' }, data: { unreadCount: 2 } });
      expect(db.chatMessage.count).toHaveBeenLastCalledWith({ where: { roomId: 'room-1', deletedAt: null, senderId: { not: 'recipient' }, createdAt: { gt: sentAt } } });
    } else expect(db.chatParticipant.update).not.toHaveBeenCalled();
  });
});
