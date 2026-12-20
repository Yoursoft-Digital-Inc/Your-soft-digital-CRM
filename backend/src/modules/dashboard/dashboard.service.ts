import {
  buildClientAccessWhere,
  buildLeadAccessWhere,
  type DataAccessContext,
} from '../../common/access/data-access';
import { PERMISSIONS } from '../../common/constants/permissions';
import { logger } from '../../common/utils/logger';
import { prisma } from '../../config/database';
import { getTenantTimezone } from '../../common/utils/tenant-time';
import { paidRevenueSeries, startOfLocalDay, sumPaidRevenue, type PaidRevenueRange } from '../../common/utils/paid-revenue';
import { clientsService } from '../clients/clients.service';
import { leadsService } from '../leads/leads.service';
import { invoicesService } from '../invoices/invoices.service';
import { projectsService } from '../projects/projects.service';
import { quotesService } from '../quotes/quotes.service';
import { tasksService } from '../tasks/tasks.service';

type LeadsListResult = Awaited<ReturnType<typeof leadsService.getMany>>;
type ClientsListResult = Awaited<ReturnType<typeof clientsService.getMany>>;
type ProjectsListResult = Awaited<ReturnType<typeof projectsService.getMany>>;
type InvoicesListResult = Awaited<ReturnType<typeof invoicesService.getMany>>;
type QuotesListResult = Awaited<ReturnType<typeof quotesService.getMany>>;
type TaskStatsResult = Awaited<ReturnType<typeof tasksService.getStatistics>>;

interface InspectionItem {
  id: string;
  inspectionDate: Date | null;
  inspectionType?: string | null;
  totalEstimate?: number | null;
  leadId: string | null;
  clientId?: string | null;
  lead?: {
    id: string;
    firstName?: string;
    lastName?: string;
    companyName?: string | null;
    propertyAddress?: string | null;
    city?: string | null;
    state?: string | null;
    zipCode?: string | null;
  } | null;
  client?: {
    id: string;
    clientName?: string | null;
    companyName?: string | null;
    primaryEmail?: string | null;
    primaryPhone?: string | null;
    streetAddress?: string | null;
    city?: string | null;
    province?: string | null;
    postalCode?: string | null;
  } | null;
}

export interface DashboardSummaryIncludes {
  includeLeads?: boolean;
  includeInvoices?: boolean;
  includeProjects?: boolean;
  includeClients?: boolean;
  includeTasks?: boolean;
  includeQuotes?: boolean;
  includeInspections?: boolean;
}

export interface DashboardSummaryDto {
  leads: LeadsListResult['data'];
  invoices: InvoicesListResult['data'];
  projects: ProjectsListResult['data'];
  quotes: QuotesListResult['data'];
  inspections: InspectionItem[];
  clients: ClientsListResult['data'];
  projectsCount: number;
  clientsCount: number;
  pendingTasks: number;
  /** Revenue (paid) in `paidRevenue.from`–`to`; same helper as Analytics and Reports. */
  totalEarnings: number;
  paidRevenue: {
    total: number;
    from: string;
    to: string;
    /** Paid revenue per local day (tenant timezone), only days with payments. */
    daily: Array<{ date: string; revenue: number }>;
  } | null;
  /** Every open (sent, viewed, partly paid, overdue) invoice's balance due, not just the newest 20. */
  pendingPayments: {
    total: number;
    count: number;
    invoices: Array<{ id: string; invoiceNumber: string; amountDue: number; total: number; dueDate: Date | null; status: string; client: { clientName: string | null } | null }>;
  } | null;
}

const OPEN_INVOICE_STATUSES = ['SENT', 'VIEWED', 'PARTIALLY_PAID', 'OVERDUE'] as const;

const EMPTY_LEADS_RESULT: LeadsListResult = {
  data: [],
  meta: {
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0,
    hasNextPage: false,
    hasPrevPage: false,
  },
};

const EMPTY_CLIENTS_RESULT: ClientsListResult = {
  data: [],
  meta: {
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0,
    hasNextPage: false,
    hasPrevPage: false,
  },
};

const EMPTY_PROJECTS_RESULT: ProjectsListResult = {
  data: [],
  meta: {
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0,
    hasNextPage: false,
    hasPrevPage: false,
  },
};

const EMPTY_INVOICES_RESULT: InvoicesListResult = {
  data: [],
  meta: {
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0,
    hasNextPage: false,
    hasPrevPage: false,
  },
};

const EMPTY_QUOTES_RESULT: QuotesListResult = {
  data: [],
  meta: {
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0,
    hasNextPage: false,
    hasPrevPage: false,
  },
};

const EMPTY_TASK_STATS: TaskStatsResult = {
  total: 0,
  todo: 0,
  inProgress: 0,
  review: 0,
  done: 0,
  overdue: 0,
};

export class DashboardService {
  private shouldLoad(
    enabled: boolean | undefined,
    permissions: Set<string>,
    permissionCode: string,
  ): boolean {
    return enabled !== false && permissions.has(permissionCode);
  }

  private async safeLoad<T>(label: string, fallback: T, loader: () => Promise<T>): Promise<T> {
    try {
      return await loader();
    } catch (error) {
      logger.warn('[DashboardService] Failed to load summary segment', {
        segment: label,
        error: error instanceof Error ? error.message : String(error),
      });
      return fallback;
    }
  }

  private async getRecentInspections(tenantId: string, dataAccess?: DataAccessContext): Promise<InspectionItem[]> {
    const leadAccessWhere = buildLeadAccessWhere(dataAccess);
    const clientAccessWhere = buildClientAccessWhere(dataAccess);
    const inspections = await prisma.leadInspection.findMany({
      where: {
        tenantId,
        inspectionDate: { not: null },
        ...(
          dataAccess?.hasFullAccess
            ? {}
            : {
                OR: [
                  ...(Object.keys(leadAccessWhere).length > 0 ? [{ lead: leadAccessWhere }] : []),
                  ...(Object.keys(clientAccessWhere).length > 0 ? [{ client: clientAccessWhere }] : []),
                ],
              }
        ),
      },
      include: {
        lead: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            companyName: true,
            propertyAddress: true,
            city: true,
            state: true,
            zipCode: true,
          },
        },
        client: {
          select: {
            id: true,
            clientName: true,
            companyName: true,
            primaryEmail: true,
            primaryPhone: true,
            streetAddress: true,
            city: true,
            province: true,
            postalCode: true,
          },
        },
      },
      orderBy: [{ inspectionDate: 'asc' }, { createdAt: 'desc' }],
      take: 20,
    });

    return inspections.map((inspection) => ({
      id: inspection.id,
      inspectionDate: inspection.inspectionDate,
      inspectionType: inspection.inspectionType,
      totalEstimate: inspection.totalEstimate ? Number(inspection.totalEstimate) : null,
      leadId: inspection.leadId,
      clientId: inspection.clientId,
      lead: inspection.lead
        ? {
            id: inspection.lead.id,
            firstName: inspection.lead.firstName,
            lastName: inspection.lead.lastName,
            companyName: inspection.lead.companyName,
            propertyAddress: inspection.lead.propertyAddress,
            city: inspection.lead.city,
            state: inspection.lead.state,
            zipCode: inspection.lead.zipCode,
          }
        : null,
      client: inspection.client
        ? {
            id: inspection.client.id,
            clientName: inspection.client.clientName,
            companyName: inspection.client.companyName,
            primaryEmail: inspection.client.primaryEmail,
            primaryPhone: inspection.client.primaryPhone,
            streetAddress: inspection.client.streetAddress,
            city: inspection.client.city,
            province: inspection.client.province,
            postalCode: inspection.client.postalCode,
          }
        : null,
    }));
  }

  async getSummary(input: {
    tenantId: string;
    permissions: string[];
    dataAccess?: DataAccessContext;
    includes?: DashboardSummaryIncludes;
    /** Revenue range; defaults to the last 365 days. */
    revenueRange?: PaidRevenueRange;
  }): Promise<DashboardSummaryDto> {
    const permissions = new Set(input.permissions);
    const includes = input.includes ?? {};

    const leadsPromise = this.shouldLoad(includes.includeLeads, permissions, PERMISSIONS.LEADS_VIEW)
      ? this.safeLoad('leads', EMPTY_LEADS_RESULT, () => leadsService.getMany(input.tenantId, {
          limit: 20,
          sortBy: 'createdAt',
          sortOrder: 'desc',
        }, input.dataAccess))
      : Promise.resolve(EMPTY_LEADS_RESULT);

    const invoicesPromise = this.shouldLoad(includes.includeInvoices, permissions, PERMISSIONS.INVOICES_VIEW)
      ? this.safeLoad('invoices', EMPTY_INVOICES_RESULT, () => invoicesService.getMany(input.tenantId, {
          limit: 20,
          sortBy: 'issueDate',
          sortOrder: 'desc',
        }))
      : Promise.resolve(EMPTY_INVOICES_RESULT);

    const projectsPromise = this.shouldLoad(includes.includeProjects, permissions, PERMISSIONS.PROJECTS_VIEW)
      ? this.safeLoad('projects', EMPTY_PROJECTS_RESULT, () => projectsService.getMany(input.tenantId, {
          limit: 20,
          sortBy: 'createdAt',
          sortOrder: 'desc',
        }, input.dataAccess))
      : Promise.resolve(EMPTY_PROJECTS_RESULT);

    const clientsPromise = this.shouldLoad(includes.includeClients, permissions, PERMISSIONS.CLIENTS_VIEW)
      ? this.safeLoad('clients', EMPTY_CLIENTS_RESULT, () => clientsService.getMany(input.tenantId, {
          limit: 20,
          sortBy: 'createdAt',
          sortOrder: 'desc',
        }, input.dataAccess))
      : Promise.resolve(EMPTY_CLIENTS_RESULT);

    const tasksPromise = this.shouldLoad(includes.includeTasks, permissions, PERMISSIONS.TASKS_VIEW)
      ? this.safeLoad('tasks', EMPTY_TASK_STATS, () => tasksService.getStatistics(input.tenantId, input.dataAccess))
      : Promise.resolve(EMPTY_TASK_STATS);

    const quotesPromise = this.shouldLoad(includes.includeQuotes, permissions, PERMISSIONS.QUOTES_VIEW)
      ? this.safeLoad('quotes', EMPTY_QUOTES_RESULT, () => quotesService.getMany(input.tenantId, {
          limit: 20,
          sortBy: 'createdAt',
          sortOrder: 'desc',
        }))
      : Promise.resolve(EMPTY_QUOTES_RESULT);

    const inspectionsPromise = this.shouldLoad(includes.includeInspections, permissions, PERMISSIONS.LEADS_VIEW)
      ? this.safeLoad('inspections', [], () => this.getRecentInspections(input.tenantId, input.dataAccess))
      : Promise.resolve([]);

    // Revenue = payments received on invoices, from the shared helper, not a
    // sum over the 20 newest invoices (#119).
    const revenuePromise = this.shouldLoad(includes.includeInvoices, permissions, PERMISSIONS.INVOICES_VIEW)
      ? this.safeLoad('paidRevenue', null, () => this.getPaidRevenue(input.tenantId, input.revenueRange))
      : Promise.resolve(null);

    // Job templates are stored as projects but are not jobs.
    const templateCountPromise = this.shouldLoad(includes.includeProjects, permissions, PERMISSIONS.PROJECTS_VIEW)
      ? this.safeLoad('jobTemplates', 0, () => prisma.project.count({
          where: { tenantId: input.tenantId, deletedAt: null, customFields: { path: ['jobTemplate'], equals: true } },
        }))
      : Promise.resolve(0);

    const pendingPromise = this.shouldLoad(includes.includeInvoices, permissions, PERMISSIONS.INVOICES_VIEW)
      ? this.safeLoad('pendingPayments', null, () => this.getPendingPayments(input.tenantId))
      : Promise.resolve(null);

    const [leadsResult, invoicesResult, projectsResult, clientsResult, taskStats, quotesResult, inspections, paidRevenue, pendingPayments, templateCount] =
      await Promise.all([
        leadsPromise,
        invoicesPromise,
        projectsPromise,
        clientsPromise,
        tasksPromise,
        quotesPromise,
        inspectionsPromise,
        revenuePromise,
        pendingPromise,
        templateCountPromise,
      ]);

    const totalEarnings = paidRevenue?.total ?? 0;

    return {
      leads: leadsResult.data,
      invoices: invoicesResult.data,
      projects: projectsResult.data.filter((project: any) => (project?.customFields as any)?.jobTemplate !== true),
      quotes: quotesResult.data,
      inspections,
      clients: clientsResult.data,
      projectsCount: Math.max(0, projectsResult.meta.total - templateCount),
      clientsCount: clientsResult.meta.total,
      pendingTasks: taskStats.todo + taskStats.inProgress,
      totalEarnings,
      paidRevenue,
      pendingPayments,
    };
  }

  async getPendingPayments(tenantId: string): Promise<NonNullable<DashboardSummaryDto['pendingPayments']>> {
    const where = { tenantId, status: { in: [...OPEN_INVOICE_STATUSES] }, amountDue: { gt: 0 } };
    const [aggregate, rows] = await Promise.all([
      prisma.invoice.aggregate({ where, _sum: { amountDue: true }, _count: { _all: true } }),
      prisma.invoice.findMany({
        where,
        orderBy: [{ dueDate: 'asc' }, { issueDate: 'desc' }],
        take: 10,
        select: { id: true, invoiceNumber: true, amountDue: true, total: true, dueDate: true, status: true, client: { select: { clientName: true } } },
      }),
    ]);
    return {
      total: Math.round(Number(aggregate._sum.amountDue || 0) * 100) / 100,
      count: aggregate._count._all,
      invoices: rows.map((row) => ({ ...row, amountDue: Number(row.amountDue), total: Number(row.total), status: String(row.status) })),
    };
  }

  async getPaidRevenue(tenantId: string, range?: PaidRevenueRange): Promise<NonNullable<DashboardSummaryDto['paidRevenue']>> {
    const timeZone = await getTenantTimezone(tenantId);
    const now = new Date();
    const resolved: PaidRevenueRange = range && (range.gte || range.lte)
      ? range
      : { gte: startOfLocalDay(new Date(now.getTime() - 365 * 86400000), timeZone), lte: now };
    const [total, daily] = await Promise.all([
      sumPaidRevenue(tenantId, resolved),
      paidRevenueSeries(tenantId, resolved, 'day', timeZone),
    ]);
    return {
      total,
      from: (resolved.gte ?? new Date(0)).toISOString(),
      to: (resolved.lte ?? now).toISOString(),
      daily: daily.map((row) => ({ date: row.bucket, revenue: row.revenue })),
    };
  }
}

export const dashboardService = new DashboardService();
