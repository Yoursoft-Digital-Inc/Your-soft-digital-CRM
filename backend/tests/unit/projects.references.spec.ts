jest.mock('../../src/config/database', () => ({ prisma: {
  project: { findFirst: jest.fn(), findMany: jest.fn(), count: jest.fn(), update: jest.fn() },
  projectStageHistory: { updateMany: jest.fn(), create: jest.fn() },
  client: { findFirst: jest.fn() }, lead: { findFirst: jest.fn() }, quote: { findFirst: jest.fn() },
  employee: { findFirst: jest.fn() }, projectStage: { findFirst: jest.fn() },
  file: { findFirst: jest.fn() }, crew: { findFirst: jest.fn() }, supplier: { findFirst: jest.fn() },
  purchaseOrder: { findFirst: jest.fn() }, projectTask: { findFirst: jest.fn() },
  projectCrewAssignment: { findFirst: jest.fn() }, $transaction: jest.fn(),
} }));

import { prisma } from '../../src/config/database';
import { ProjectsRepository } from '../../src/modules/projects/projects.repository';

const db = prisma as any;
const repository = new ProjectsRepository();
beforeEach(() => {
  jest.resetAllMocks();
  db.project.findFirst.mockResolvedValue({ id: 'project-1' });
  db.$transaction.mockImplementation(async (callback: any) => callback(db));
});

it.each([
  ['clientId', 'client'], ['leadId', 'lead'], ['quoteId', 'quote'],
  ['stageId', 'projectStage'], ['projectManagerId', 'employee'], ['salesRepId', 'employee'],
])('rejects a foreign %s when creating a project', async (field, model) => {
  await expect(repository.create('tenant-1', { name: 'QA project', [field]: 'foreign-id' })).rejects.toThrow(/not found/);
  expect(db[model].findFirst).toHaveBeenCalledWith({ where: { id: 'foreign-id', tenantId: 'tenant-1' }, select: { id: true } });
  expect(db.$transaction).not.toHaveBeenCalled();
});

it('rejects a foreign workflow stage before changing project or history', async () => {
  await expect(repository.updateStage('project-1', 'tenant-1', 'foreign-id')).rejects.toThrow(/not found/);
  expect(db.projectStage.findFirst).toHaveBeenCalledWith({ where: { id: 'foreign-id', tenantId: 'tenant-1' }, select: { slug: true, isCompleted: true } });
  expect(db.projectStageHistory.updateMany).not.toHaveBeenCalled();
  expect(db.projectStageHistory.create).not.toHaveBeenCalled();
  expect(db.project.update).not.toHaveBeenCalled();
});

it.each([
  ['createTask', 'assignedToId', 'employee', false],
  ['createTask', 'parentTaskId', 'projectTask', true],
  ['addLabor', 'taskId', 'projectTask', true],
  ['addLabor', 'crewAssignmentId', 'projectCrewAssignment', true],
  ['assignCrew', 'crewId', 'crew', false],
  ['attachDocument', 'documentId', 'file', false],
  ['addMaterial', 'supplierId', 'supplier', false],
  ['addMaterial', 'purchaseOrderId', 'purchaseOrder', false],
] as const)('checks the tenant and parent for %s.%s', async (method, field, model, sameProject) => {
  await expect(repository[method]('project-1', 'tenant-1', { [field]: 'foreign-id' })).rejects.toThrow(/not found/);
  expect(db[model].findFirst).toHaveBeenCalledWith({
    where: { id: 'foreign-id', tenantId: 'tenant-1', ...(sameProject ? { projectId: 'project-1' } : {}) }, select: { id: true },
  });
});

it('retains date bounds when a project search is also supplied', async () => {
  db.project.findMany.mockResolvedValue([]);
  db.project.count.mockResolvedValue(0);
  await repository.findMany('tenant-1', { search: 'roof', startDate: '2026-01-01', endDate: '2026-12-31' });
  const where = db.project.findMany.mock.calls[0][0].where;
  expect(where.OR[0].estimatedStartDate).toEqual({ gte: new Date('2026-01-01'), lte: new Date('2026-12-31') });
  expect(where.AND[0].OR[0].name.contains).toBe('roof');
  expect(where.tenantId).toBe('tenant-1');
});
