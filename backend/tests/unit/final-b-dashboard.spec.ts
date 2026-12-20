// Final-B: Dashboard "Pending Payments" read only the newest 20 invoices and
// showed $0 while 4 older invoices were open; Total Jobs counted templates.

const mockDb: any = {
  invoice: { aggregate: jest.fn(), findMany: jest.fn() },
  project: { count: jest.fn() },
};
jest.mock('../../src/config/database', () => ({ prisma: mockDb }));
const emptyList = { data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0, hasNextPage: false, hasPrevPage: false } };
jest.mock('../../src/modules/leads/leads.service', () => ({ leadsService: { getMany: jest.fn(async () => emptyList) } }));
jest.mock('../../src/modules/clients/clients.service', () => ({ clientsService: { getMany: jest.fn(async () => emptyList) } }));
jest.mock('../../src/modules/invoices/invoices.service', () => ({ invoicesService: { getMany: jest.fn(async () => emptyList) } }));
jest.mock('../../src/modules/projects/projects.service', () => ({
  projectsService: { getMany: jest.fn(async () => ({ data: [{ id: 'p1', customFields: {} }, { id: 't1', customFields: { jobTemplate: true } }], meta: { ...emptyList.meta, total: 5 } })) },
}));
jest.mock('../../src/modules/quotes/quotes.service', () => ({ quotesService: { getMany: jest.fn(async () => emptyList) } }));
jest.mock('../../src/modules/tasks/tasks.service', () => ({ tasksService: { getStatistics: jest.fn(async () => ({ todo: 0, inProgress: 0 })) } }));

import { PERMISSIONS } from '../../src/common/constants/permissions';
import { dashboardService } from '../../src/modules/dashboard/dashboard.service';

beforeEach(() => jest.clearAllMocks());

it('pending payments sum every open invoice balance on the server', async () => {
  mockDb.invoice.aggregate.mockResolvedValue({ _sum: { amountDue: 1934.03 }, _count: { _all: 4 } });
  mockDb.invoice.findMany.mockResolvedValue([{ id: 'i1', invoiceNumber: 'INV-1', amountDue: 678, total: 678, dueDate: null, status: 'SENT', client: null }]);
  const result = await dashboardService.getPendingPayments('tenant-1');
  expect(result).toMatchObject({ total: 1934.03, count: 4 });
  const where = mockDb.invoice.aggregate.mock.calls[0][0].where;
  expect(where).toEqual({ tenantId: 'tenant-1', status: { in: ['SENT', 'VIEWED', 'PARTIALLY_PAID', 'OVERDUE'] }, amountDue: { gt: 0 } });
  expect(mockDb.invoice.findMany.mock.calls[0][0].take).toBe(10);
});

it('Total Jobs leaves job templates out', async () => {
  mockDb.project.count.mockResolvedValue(1);
  const summary = await dashboardService.getSummary({
    tenantId: 'tenant-1',
    permissions: [PERMISSIONS.PROJECTS_VIEW],
    includes: { includeLeads: false, includeInvoices: false, includeClients: false, includeTasks: false, includeQuotes: false, includeInspections: false },
  });
  expect(summary.projectsCount).toBe(4);
  expect(summary.projects.map((p: any) => p.id)).toEqual(['p1']);
});
