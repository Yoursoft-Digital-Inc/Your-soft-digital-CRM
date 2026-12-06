jest.mock('../../src/config/database', () => ({ prisma: { employee: { findFirst: jest.fn() } } }));
jest.mock('../../src/modules/projects/projects.repository', () => ({ projectsRepository: { findById: jest.fn(), update: jest.fn(), getTasks: jest.fn(), createTask: jest.fn() } }));
jest.mock('../../src/modules/projects/live-invoice-sync.service', () => ({ liveInvoiceSyncService: {} }));
jest.mock('../../src/modules/projects/seed-project-stages', () => ({ seedProjectStages: jest.fn() }));

import { ProjectsService } from '../../src/modules/projects/projects.service';
import { projectsRepository } from '../../src/modules/projects/projects.repository';
import { BadRequestError, NotFoundError } from '../../src/common/errors/HttpErrors';
import { prisma } from '../../src/config/database';

it.each(['user-1', 'employee-1'])('resolves creator %s to a tenant employee before assigning template tasks', async creatorId => {
  (prisma.employee.findFirst as jest.Mock).mockResolvedValue({ id: 'employee-1' });
  (projectsRepository.getTasks as jest.Mock).mockResolvedValue([]);
  await (new ProjectsService() as any).runPostCreateActions({ id: 'project-1' }, 'tenant-1', creatorId);
  expect(prisma.employee.findFirst).toHaveBeenCalledWith({
    where: { tenantId: 'tenant-1', OR: [{ id: creatorId }, { userId: creatorId }] }, select: { id: true },
  });
  expect(projectsRepository.createTask).toHaveBeenCalledWith('project-1', 'tenant-1', expect.objectContaining({ assignedToId: 'employee-1' }), creatorId);
});

it('preserves the 404 status of a missing project', async () => {
  (projectsRepository.findById as jest.Mock).mockResolvedValue(null);
  await expect(new ProjectsService().getById('missing', 'tenant-1')).rejects.toMatchObject({ statusCode: 404, message: 'Project not found' });
});

it.each([new BadRequestError('Invalid reference'), new NotFoundError('Missing child')])('preserves application error status and code', async error => {
  await expect((new ProjectsService() as any).guarded(async () => { throw error; })).rejects.toBe(error);
});
