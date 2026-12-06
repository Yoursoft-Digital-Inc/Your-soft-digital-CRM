import { createHash, randomBytes } from 'crypto';
import { prisma } from '../../config/database';
import { BadRequestError, NotFoundError } from '../../common/errors/HttpErrors';

export const websiteTokenHash = (token: string) => createHash('sha256').update(token).digest('hex');
export const websiteToken = () => randomBytes(32).toString('hex');
const messages = { orderBy: { createdAt: 'asc' as const }, take: 200,
  select: { id: true, clientMessageId: true, message: true, isStaff: true, senderName: true, createdAt: true } };
const publicSelect = { id: true, status: true, expiresAt: true, messages };
const isDuplicate = (error: unknown) => typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';

export const websiteChatService = {
  async availability() {
    const count = await prisma.websiteChatPresence.count({ where: { lastSeenAt: { gt: new Date(Date.now() - 60000) } } });
    return { online: count > 0 };
  },
  async heartbeat(adminId: string, online: boolean) {
    if (!online) { await prisma.websiteChatPresence.deleteMany({ where: { adminId } }); return; }
    await prisma.websiteChatPresence.upsert({ where: { adminId }, create: { adminId }, update: { lastSeenAt: new Date() } });
  },
  async create(input: { name: string; email?: string; site: string; pagePath: string; message: string; clientMessageId: string }) {
    const token = websiteToken();
    const conversation = await prisma.websiteConversation.create({ data: {
      tokenHash: websiteTokenHash(token), name: input.name, email: input.email || null,
      site: input.site, pagePath: input.pagePath, messageCount: 1,
      expiresAt: new Date(Date.now() + 30 * 86400000),
      messages: { create: { message: input.message, clientMessageId: input.clientMessageId, senderName: input.name } },
    }, select: publicSelect });
    return { ...conversation, token };
  },
  async getVisitor(id: string, token: string) {
    const conversation = await prisma.websiteConversation.findFirst({ where: { id, tokenHash: websiteTokenHash(token), expiresAt: { gt: new Date() } }, select: publicSelect });
    if (!conversation) throw new NotFoundError('Conversation not found or expired');
    return conversation;
  },
  async addMessage(id: string, input: { message: string; clientMessageId: string }, actor: { token: string } | { adminName: string }) {
    const isStaff = 'adminName' in actor;
    const where = isStaff ? { id } : { id, tokenHash: websiteTokenHash(actor.token), expiresAt: { gt: new Date() } };
    const conversation = await prisma.websiteConversation.findFirst({ where, select: { id: true, name: true, status: true } });
    if (!conversation) throw new NotFoundError('Conversation not found or expired');
    const duplicate = await prisma.websiteChatMessage.findUnique({ where: { conversationId_clientMessageId: { conversationId: id, clientMessageId: input.clientMessageId } } });
    if (duplicate) return;
    if (conversation.status !== 'OPEN') throw new BadRequestError('This conversation is closed. Start a new chat.');
    try {
      await prisma.$transaction(async tx => {
        const reserved = await tx.websiteConversation.updateMany({ where: { ...where, status: 'OPEN', messageCount: { lt: 200 } }, data: { messageCount: { increment: 1 }, updatedAt: new Date() } });
        if (!reserved.count) throw new BadRequestError('Conversation closed or message limit reached. Start a new chat.');
        await tx.websiteChatMessage.create({ data: { conversationId: id, ...input, isStaff, senderName: isStaff ? actor.adminName : conversation.name } });
      });
    } catch (error) { if (!isDuplicate(error)) throw error; }
  },
  async list(status: 'OPEN' | 'CLOSED', page: number) {
    const where = { status };
    const [data, total] = await Promise.all([
      prisma.websiteConversation.findMany({ where, orderBy: { updatedAt: 'desc' }, skip: (page - 1) * 30, take: 30,
        select: { id: true, name: true, email: true, site: true, status: true, updatedAt: true, messageCount: true, messages: { orderBy: { createdAt: 'desc' }, take: 1, select: { message: true, isStaff: true } } } }),
      prisma.websiteConversation.count({ where }),
    ]);
    return { data, total, page };
  },
  async getAdmin(id: string) {
    const conversation = await prisma.websiteConversation.findUnique({ where: { id }, select: { ...publicSelect, name: true, email: true, site: true, pagePath: true, createdAt: true } });
    if (!conversation) throw new NotFoundError('Conversation not found');
    return conversation;
  },
  async setStatus(id: string, status: 'OPEN' | 'CLOSED') {
    const result = await prisma.websiteConversation.updateMany({ where: { id }, data: { status } });
    if (!result.count) throw new NotFoundError('Conversation not found');
  },
};
