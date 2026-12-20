jest.mock('../../src/config/database', () => ({ prisma: {
    folder: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) },
} }));

import { prisma } from '../../src/config/database';
import { foldersRepository } from '../../src/modules/folders/folders.repository';
import { buildFileAccessWhere } from '../../src/common/access/data-access';

const findMany = prisma.folder.findMany as jest.Mock;

describe('folder list scope', () => {
    beforeEach(() => findMany.mockClear());

    it('lists every company folder when no file scope is given (folders.view)', async () => {
        await foldersRepository.findMany('t1', { page: 1, limit: 50 } as any);
        const where = findMany.mock.calls[0][0].where;
        expect(where.tenantId).toBe('t1');
        expect(where.files).toBeUndefined();
    });

    it('limits the list to folders holding a visible, non-deleted file', async () => {
        const scope = buildFileAccessWhere({ hasFullAccess: false, allowedClientIds: ['c1'], allowedProjectIds: [], employeeId: 'e1' });
        await foldersRepository.findMany('t1', { page: 1, limit: 50 } as any, scope);
        const where = findMany.mock.calls[0][0].where;
        expect(where.tenantId).toBe('t1');
        expect(where.files).toEqual({ some: { deletedAt: null, ...scope } });
        expect(scope).toHaveProperty('OR');
    });
});
