jest.mock('../../src/config/database', () => ({ prisma: {
  task: { findMany: jest.fn(), count: jest.fn() },
  client: { count: jest.fn() }, project: { count: jest.fn() },
} }));
jest.mock('../../src/common/services/activity-logger.service', () => ({ activityLogger: { log: jest.fn() } }));
jest.mock('../../src/common/events/event-bus', () => ({ eventBus: { emit: jest.fn() } }));

import { prisma } from '../../src/config/database';
import { tasksRepository } from '../../src/modules/tasks/tasks.repository';
import { TasksService } from '../../src/modules/tasks/tasks.service';
import { activityLogger } from '../../src/common/services/activity-logger.service';

const db = prisma as any;
afterEach(() => jest.restoreAllMocks());

it('does not send an Employee ID as the audit User foreign key on creation', async () => {
  jest.spyOn(tasksRepository, 'create').mockResolvedValue({ id: 'task-1', title: 'QA', tags: [] } as any);
  await new TasksService().create('tenant-1', { title: 'QA' }, 'employee-1');
  expect(activityLogger.log).toHaveBeenCalledWith(expect.not.objectContaining({ userId: 'employee-1' }));
  expect(tasksRepository.create).toHaveBeenCalledWith('tenant-1', { title: 'QA' }, 'employee-1');
});

it('keeps supported pending/completed status aliases visible in Kanban', async () => {
  db.task.findMany.mockResolvedValue([{ id: 'pending', status: 'PENDING' }, { id: 'done', status: 'COMPLETED' }]);
  const columns = await tasksRepository.getKanban('tenant-1');
  expect(columns.find(c => c.status === 'TODO')?.tasks.map(t => t.id)).toEqual(['pending']);
  expect(columns.find(c => c.status === 'DONE')?.tasks.map(t => t.id)).toEqual(['done']);
});

it('counts status aliases and excludes cancelled and completed work from overdue', async () => {
  db.task.count.mockResolvedValue(0);
  await tasksRepository.getStatistics('tenant-1');
  const filters = db.task.count.mock.calls.map(([args]: any) => args.where);
  expect(filters[1].status).toEqual({ in: ['TODO', 'PENDING'] });
  expect(filters[4].status).toEqual({ in: ['DONE', 'COMPLETED'] });
  expect(filters[5].status).toEqual({ notIn: ['DONE', 'COMPLETED', 'CANCELLED'] });
  expect(filters.every((where: any) => where.tenantId === 'tenant-1' && where.parentTaskId === null)).toBe(true);
});

it.each(['create', 'update'] as const)('rejects foreign clients on task %s before writing', async method => {
  db.client.count.mockResolvedValue(0);
  jest.spyOn(tasksRepository, 'findById').mockResolvedValue({ id: 'task-1' } as any);
  const write = jest.spyOn(tasksRepository, method).mockResolvedValue({} as any);
  const service = new TasksService();
  const data = { title: 'QA', clientId: 'foreign-client' };
  const result = method === 'create' ? service.create('tenant-1', data) : service.update('task-1', 'tenant-1', data);
  await expect(result).rejects.toThrow('Client not found');
  expect(db.client.count).toHaveBeenCalledWith({ where: { id: 'foreign-client', tenantId: 'tenant-1' } });
  expect(write).not.toHaveBeenCalled();
});

it('cannot attach tasks to deleted projects', async () => {
  db.project.count.mockResolvedValue(0);
  expect(await tasksRepository.projectExists('project-1', 'tenant-1')).toBe(false);
  expect(db.project.count).toHaveBeenCalledWith({ where: { id: 'project-1', tenantId: 'tenant-1', deletedAt: null } });
});
