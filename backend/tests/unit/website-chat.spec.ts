jest.mock('../../src/config/database', () => ({ prisma: {
  websiteConversation: { create: jest.fn(), findFirst: jest.fn(), findUnique: jest.fn(), updateMany: jest.fn(), findMany: jest.fn(), count: jest.fn() },
  websiteChatMessage: { findUnique: jest.fn(), create: jest.fn() }, websiteChatPresence: { count: jest.fn(), upsert: jest.fn(), deleteMany: jest.fn() }, $transaction: jest.fn(),
} }));
import { prisma } from '../../src/config/database';
import { websiteChatService as service, websiteTokenHash } from '../../src/modules/public/website-chat.service';
const db = prisma as unknown as Record<string, any>;
beforeEach(() => { jest.clearAllMocks(); db.$transaction.mockImplementation((fn: any) => fn(db)); db.websiteConversation.findFirst.mockResolvedValue({ id: 'one', name: 'Visitor', status: 'OPEN' }); db.websiteChatMessage.findUnique.mockResolvedValue(null); db.websiteConversation.updateMany.mockResolvedValue({ count: 1 }); });
describe('private website conversations', () => {
  it('stores only the token hash and returns the token once', async () => {
    db.websiteConversation.create.mockResolvedValue({ id: 'one', messages: [] });
    const result = await service.create({ name: 'Visitor', site: 'zodo', pagePath: '/contact', message: 'Hello', clientMessageId: 'uuid' });
    expect(result.token).toMatch(/^[a-f0-9]{64}$/);
    const args = db.websiteConversation.create.mock.calls[0][0];
    expect(args.data.tokenHash).toBe(websiteTokenHash(result.token)); expect(args.select.tokenHash).toBeUndefined(); expect(args.data.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });
  it('requires matching conversation ID, token hash and unexpired session', async () => {
    await service.getVisitor('one', 'private');
    expect(db.websiteConversation.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'one', tokenHash: websiteTokenHash('private'), expiresAt: { gt: expect.any(Date) } } }));
  });
  it('rejects unknown or expired tokens', async () => { db.websiteConversation.findFirst.mockResolvedValue(null); await expect(service.getVisitor('one', 'other')).rejects.toThrow('not found'); });
  it('does not write or look up messages before visitor authorization', async () => { db.websiteConversation.findFirst.mockResolvedValue(null); await expect(service.addMessage('one', {message:'Hi',clientMessageId:'x'}, {token:'bad'})).rejects.toThrow('not found'); expect(db.websiteChatMessage.findUnique).not.toHaveBeenCalled(); expect(db.$transaction).not.toHaveBeenCalled(); });
  it('safely ignores retries of the same message', async () => { db.websiteChatMessage.findUnique.mockResolvedValue({id:'same'}); await service.addMessage('one', {message:'Hi',clientMessageId:'x'}, {token:'valid'}); expect(db.$transaction).not.toHaveBeenCalled(); });
  it('rejects new messages to a closed chat', async () => { db.websiteConversation.findFirst.mockResolvedValue({id:'one',status:'CLOSED'}); await expect(service.addMessage('one', {message:'Hi',clientMessageId:'x'}, {token:'valid'})).rejects.toThrow('closed'); });
  it('enforces the message cap atomically', async () => { db.websiteConversation.updateMany.mockResolvedValue({count:0}); await expect(service.addMessage('one',{message:'Hi',clientMessageId:'x'},{token:'valid'})).rejects.toThrow('limit'); expect(db.websiteChatMessage.create).not.toHaveBeenCalled(); });
  it('marks visitor messages as non-staff', async () => { await service.addMessage('one',{message:'Hi',clientMessageId:'x'},{token:'valid'}); expect(db.websiteChatMessage.create).toHaveBeenCalledWith({data:expect.objectContaining({isStaff:false,senderName:'Visitor'})}); });
  it('marks authenticated staff replies distinctly', async () => { await service.addMessage('one',{message:'Reply',clientMessageId:'x'},{adminName:'Support'}); expect(db.websiteChatMessage.create).toHaveBeenCalledWith({data:expect.objectContaining({isStaff:true,senderName:'Support'})}); });
  it('presence expires after one minute without a heartbeat', async () => { db.websiteChatPresence.count.mockResolvedValue(0); expect(await service.availability()).toEqual({online:false}); expect(db.websiteChatPresence.count.mock.calls[0][0].where.lastSeenAt.gt.getTime()).toBeGreaterThan(Date.now()-61000); });
  it('clears presence when staff leave the inbox', async () => { await service.heartbeat('admin',false); expect(db.websiteChatPresence.deleteMany).toHaveBeenCalledWith({where:{adminId:'admin'}}); });
  it('rejects status changes on missing conversations', async () => { db.websiteConversation.updateMany.mockResolvedValue({count:0}); await expect(service.setStatus('missing','CLOSED')).rejects.toThrow('not found'); });
});
