const findUnique = jest.fn();
const updateMany = jest.fn();
const update = jest.fn();

jest.mock('../../src/config/database', () => ({
    prisma: { email: { findUnique, updateMany, update } },
}));

import { emailsRepository } from '../../src/modules/emails/emails.repository';

describe('record email open', () => {
    it('records the first open once and increments the request count', async () => {
        findUnique.mockResolvedValue({ id: 'email-1', status: 'SENT' });
        await emailsRepository.recordOpen('a'.repeat(64));
        expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({
            where: { id: 'email-1', firstOpenedAt: null },
        }));
        expect(update).toHaveBeenCalledWith(expect.objectContaining({
            where: { id: 'email-1' },
            data: expect.objectContaining({ openCount: { increment: 1 } }),
        }));
    });

    it('ignores unknown tokens and unsent messages', async () => {
        findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'draft-1', status: 'DRAFT' });
        await emailsRepository.recordOpen('b'.repeat(64));
        await emailsRepository.recordOpen('c'.repeat(64));
        expect(updateMany).not.toHaveBeenCalled();
        expect(update).not.toHaveBeenCalled();
    });
});
