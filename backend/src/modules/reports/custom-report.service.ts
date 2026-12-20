import { Prisma } from '@prisma/client';
import { prisma } from '../../config/database';
import { getTenantTimezone } from '../../common/utils/tenant-time';
import {
  bucketSql,
  isTimeBucket,
  listBuckets,
  rangeSql,
  startOfLocalMonth,
  type PaidRevenueRange,
  type TimeBucket,
} from '../../common/utils/paid-revenue';
import { buildDateFilter } from './reports.service';
import { getTenantInvoiceDefaults } from '../invoices/invoice-defaults';

// ─── Custom report (#114) ───────────────────────────────────────────────────
// Slice by time (day / ISO week / month, in the tenant's timezone) and/or by
// area (city / province / postal-code FSA), with filters for area, lead
// source and sales rep. Every metric is aggregated in Postgres; revenue uses
// the same definition as Dashboard, Analytics and Reports (paid-revenue.ts).

export type AreaKind = 'city' | 'region' | 'fsa';

export function isAreaKind(value: unknown): value is AreaKind {
  return value === 'city' || value === 'region' || value === 'fsa';
}

export const UNKNOWN_AREA = 'Unknown';

/** Province/territory names → codes, so "ONTARIO" and "ON" are one row. */
export const PROVINCE_CODES: Record<string, string> = {
  'ALBERTA': 'AB', 'BRITISH COLUMBIA': 'BC', 'MANITOBA': 'MB', 'NEW BRUNSWICK': 'NB',
  'NEWFOUNDLAND AND LABRADOR': 'NL', 'NEWFOUNDLAND': 'NL', 'NOVA SCOTIA': 'NS',
  'NORTHWEST TERRITORIES': 'NT', 'NUNAVUT': 'NU', 'ONTARIO': 'ON', 'PRINCE EDWARD ISLAND': 'PE',
  'QUEBEC': 'QC', 'QUÉBEC': 'QC', 'SASKATCHEWAN': 'SK', 'YUKON': 'YT', 'YUKON TERRITORY': 'YT',
};
const ALL = 'All';

/**
 * Normalised area key, the JS twin of {@link areaSql}: city in title case,
 * province upper case, FSA = first 3 characters of the postal code with
 * spaces removed, upper case. Blank → "Unknown".
 */
export function areaKey(kind: AreaKind, raw: string | null | undefined): string {
  const value = String(raw ?? '').trim().replace(/\s+/g, ' ');
  if (!value) return UNKNOWN_AREA;
  if (kind === 'fsa') {
    const compact = value.replace(/\s/g, '').toUpperCase();
    return compact ? compact.slice(0, 3) : UNKNOWN_AREA;
  }
  if (kind === 'region') {
    const upper = value.toUpperCase().replace(/\./g, '');
    return PROVINCE_CODES[upper] || upper;
  }
  // Same as Postgres INITCAP: upper-case the first letter of each run of letters/digits.
  return value.toLowerCase().replace(/(^|[^a-z0-9])([a-z])/g, (_m, sep: string, ch: string) => sep + ch.toUpperCase());
}

/** SQL twin of {@link areaKey} for the first non-blank of `columns`. */
export function areaSql(kind: AreaKind, columns: Prisma.Sql[]): Prisma.Sql {
  const raw = Prisma.sql`COALESCE(${Prisma.join(columns.map((c) => Prisma.sql`NULLIF(BTRIM(${c}), '')`))})`;
  const spaced = Prisma.sql`REGEXP_REPLACE(BTRIM(${raw}), '\\s+', ' ', 'g')`;
  let value: Prisma.Sql;
  if (kind === 'fsa') value = Prisma.sql`NULLIF(LEFT(UPPER(REGEXP_REPLACE(${raw}, '\\s', '', 'g')), 3), '')`;
  else if (kind === 'region') {
    const upper = Prisma.sql`REPLACE(UPPER(${spaced}), '.', '')`;
    const cases = Object.entries(PROVINCE_CODES).map(([name, code]) => Prisma.sql`WHEN ${name} THEN ${code}`);
    value = Prisma.sql`(CASE ${upper} ${Prisma.join(cases, ' ')} ELSE ${upper} END)`;
  }
  else value = Prisma.sql`INITCAP(${spaced})`;
  return Prisma.sql`COALESCE(${value}, ${UNKNOWN_AREA}::text)`;
}

export interface CustomReportQuery {
  groupBy?: TimeBucket;
  area?: AreaKind;
  from?: string;
  to?: string;
  /** Only rows in this area (compared after normalising, for the chosen `area`). */
  areaValue?: string;
  leadSourceId?: string;
  salesRepId?: string;
}

export interface CustomReportRow {
  period: string;
  area: string;
  leadsCreated: number;
  jobsCreated: number;
  jobsWon: number;
  contractValue: number;
  revenue: number;
  outstanding: number;
}

const METRICS = ['leadsCreated', 'jobsCreated', 'jobsWon', 'contractValue', 'revenue', 'outstanding'] as const;
type Metric = typeof METRICS[number];

const OUTSTANDING_STATUSES = ['SENT', 'VIEWED', 'PARTIALLY_PAID', 'OVERDUE'];
const roundMoney = (value: number) => Math.round(value * 100) / 100;

class CustomReportService {
  async getReport(tenantId: string, query: CustomReportQuery) {
    const timeZone = await getTenantTimezone(tenantId);
    const now = new Date();
    const groupBy = isTimeBucket(query.groupBy) ? query.groupBy : undefined;
    const area = isAreaKind(query.area) ? query.area : undefined;
    const range: PaidRevenueRange = buildDateFilter(query.from, query.to) ?? { gte: startOfLocalMonth(now, timeZone, 11), lte: now };
    const areaValue = area && query.areaValue?.trim() ? areaKey(area, query.areaValue) : undefined;

    const period = (column: Prisma.Sql) => (groupBy ? bucketSql(column, groupBy, timeZone) : Prisma.sql`${ALL}::text`);
    const areaOf = (columns: Prisma.Sql[]) => (area ? areaSql(area, columns) : Prisma.sql`${ALL}::text`);
    const areaFilter = (columns: Prisma.Sql[]) => (area && areaValue ? [Prisma.sql`${areaSql(area, columns)} = ${areaValue}`] : []);
    const where = (parts: Prisma.Sql[]) => Prisma.join(parts, ' AND ');

    // Job (project) area: job site first, then the client's address.
    const jobColumns: Record<AreaKind, Prisma.Sql[]> = {
      city: [Prisma.sql`p."jobSiteCity"`, Prisma.sql`c."city"`],
      region: [Prisma.sql`p."jobSiteState"`, Prisma.sql`c."province"`],
      fsa: [Prisma.sql`p."jobSiteZip"`, Prisma.sql`c."postalCode"`],
    };
    const leadColumns: Record<AreaKind, Prisma.Sql[]> = {
      city: [Prisma.sql`l."city"`],
      region: [Prisma.sql`l."state"`],
      fsa: [Prisma.sql`l."zipCode"`],
    };
    const jobCols = area ? jobColumns[area] : [];
    const leadCols = area ? leadColumns[area] : [];

    const realJob = [
      Prisma.sql`p."tenantId" = ${tenantId}`,
      Prisma.sql`p."deletedAt" IS NULL`,
      Prisma.sql`p."archivedAt" IS NULL`,
      Prisma.sql`p."status"::text <> 'ARCHIVED'`,
      Prisma.sql`COALESCE(p."customFields"->>'jobTemplate', 'false') <> 'true'`,
    ];
    const jobScope = [
      ...(query.salesRepId ? [Prisma.sql`p."salesRepId" = ${query.salesRepId}`] : []),
      ...(query.leadSourceId ? [Prisma.sql`pl."leadSourceId" = ${query.leadSourceId}`] : []),
    ];

    const [leads, jobsCreated, jobsWon, revenue, outstanding, currencies] = await Promise.all([
      prisma.$queryRaw<Array<{ period: string; area: string; value: unknown }>>`
        SELECT ${period(Prisma.sql`l."createdAt"`)} AS period, ${areaOf(leadCols)} AS area, COUNT(*) AS value
        FROM "Lead" l
        WHERE ${where([
          Prisma.sql`l."tenantId" = ${tenantId}`,
          ...rangeSql(Prisma.sql`l."createdAt"`, range),
          ...(query.salesRepId ? [Prisma.sql`l."assignedToId" = ${query.salesRepId}`] : []),
          ...(query.leadSourceId ? [Prisma.sql`l."leadSourceId" = ${query.leadSourceId}`] : []),
          ...areaFilter(leadCols),
        ])}
        GROUP BY 1, 2`,
      prisma.$queryRaw<Array<{ period: string; area: string; value: unknown; amount: unknown }>>`
        SELECT ${period(Prisma.sql`p."createdAt"`)} AS period, ${areaOf(jobCols)} AS area,
               COUNT(*) AS value, COALESCE(SUM(p."contractValue"), 0) AS amount
        FROM "Project" p
        LEFT JOIN "Client" c ON c."id" = p."clientId"
        LEFT JOIN "Lead" pl ON pl."id" = p."leadId"
        WHERE ${where([...realJob, ...rangeSql(Prisma.sql`p."createdAt"`, range), ...jobScope, ...areaFilter(jobCols)])}
        GROUP BY 1, 2`,
      prisma.$queryRaw<Array<{ period: string; area: string; value: unknown }>>`
        SELECT ${period(Prisma.sql`p."completedAt"`)} AS period, ${areaOf(jobCols)} AS area, COUNT(*) AS value
        FROM "Project" p
        LEFT JOIN "Client" c ON c."id" = p."clientId"
        LEFT JOIN "Lead" pl ON pl."id" = p."leadId"
        WHERE ${where([
          ...realJob,
          Prisma.sql`p."status"::text = 'COMPLETED'`,
          Prisma.sql`p."completedAt" IS NOT NULL`,
          ...rangeSql(Prisma.sql`p."completedAt"`, range),
          ...jobScope,
          ...areaFilter(jobCols),
        ])}
        GROUP BY 1, 2`,
      // Revenue (paid): same rules as paid-revenue.ts — payments by payment
      // date, amount > 0, refunded invoices left out.
      prisma.$queryRaw<Array<{ period: string; area: string; value: unknown }>>`
        SELECT ${period(Prisma.sql`ip."paymentDate"`)} AS period, ${areaOf(jobCols)} AS area,
               COALESCE(SUM(ip."amount"), 0) AS value
        FROM "InvoicePayment" ip
        JOIN "Invoice" i ON i."id" = ip."invoiceId"
        LEFT JOIN "Project" p ON p."id" = i."projectId"
        LEFT JOIN "Client" c ON c."id" = i."clientId"
        LEFT JOIN "Lead" pl ON pl."id" = p."leadId"
        WHERE ${where([
          Prisma.sql`ip."tenantId" = ${tenantId}`,
          Prisma.sql`i."tenantId" = ${tenantId}`,
          Prisma.sql`ip."amount" > 0`,
          Prisma.sql`i."status"::text <> 'REFUNDED'`,
          ...rangeSql(Prisma.sql`ip."paymentDate"`, range),
          ...jobScope,
          ...areaFilter(jobCols),
        ])}
        GROUP BY 1, 2`,
      prisma.$queryRaw<Array<{ period: string; area: string; value: unknown }>>`
        SELECT ${period(Prisma.sql`i."issueDate"`)} AS period, ${areaOf(jobCols)} AS area,
               COALESCE(SUM(i."amountDue"), 0) AS value
        FROM "Invoice" i
        LEFT JOIN "Project" p ON p."id" = i."projectId"
        LEFT JOIN "Client" c ON c."id" = i."clientId"
        LEFT JOIN "Lead" pl ON pl."id" = p."leadId"
        WHERE ${where([
          Prisma.sql`i."tenantId" = ${tenantId}`,
          Prisma.sql`i."status"::text IN (${Prisma.join(OUTSTANDING_STATUSES)})`,
          ...rangeSql(Prisma.sql`i."issueDate"`, range),
          ...jobScope,
          ...areaFilter(jobCols),
        ])}
        GROUP BY 1, 2`,
      // Currencies of the invoices behind the money figures in the range.
      prisma.invoice.findMany({
        where: {
          tenantId,
          OR: [
            { payments: { some: { paymentDate: range as Prisma.DateTimeFilter } } },
            { status: { in: OUTSTANDING_STATUSES as any }, issueDate: range as Prisma.DateTimeFilter },
          ],
        },
        distinct: ['currency'],
        select: { currency: true },
      }),
    ]);
    // Money is shown in the records' own currency; mixed (or none) falls back
    // to the workspace invoice default (CAD unless set otherwise).
    const currency = currencies.length === 1
      ? String(currencies[0].currency)
      : (await getTenantInvoiceDefaults(tenantId)).currency;

    const rows = new Map<string, CustomReportRow>();
    const rowFor = (periodKey: string, areaName: string) => {
      const key = `${periodKey}\u0000${areaName}`;
      let row = rows.get(key);
      if (!row) {
        row = { period: periodKey, area: areaName, leadsCreated: 0, jobsCreated: 0, jobsWon: 0, contractValue: 0, revenue: 0, outstanding: 0 };
        rows.set(key, row);
      }
      return row;
    };
    const add = (list: Array<{ period: string; area: string; value: unknown }>, metric: Metric) => {
      for (const item of list) rowFor(String(item.period), String(item.area))[metric] += Number(item.value ?? 0);
    };
    add(leads, 'leadsCreated');
    add(jobsCreated, 'jobsCreated');
    for (const item of jobsCreated) rowFor(String(item.period), String(item.area)).contractValue += Number(item.amount ?? 0);
    add(jobsWon, 'jobsWon');
    add(revenue, 'revenue');
    add(outstanding, 'outstanding');

    // Without an area, show every period in the range, empty ones included.
    if (groupBy && !area && range.gte) {
      for (const key of listBuckets(range.gte, range.lte ?? range.lt ?? now, groupBy, timeZone)) rowFor(key, ALL);
    }

    const sorted = [...rows.values()]
      .map((row) => ({ ...row, contractValue: roundMoney(row.contractValue), revenue: roundMoney(row.revenue), outstanding: roundMoney(row.outstanding) }))
      .sort((a, b) => a.period.localeCompare(b.period) || a.area.localeCompare(b.area));

    const totals = METRICS.reduce((acc, metric) => {
      acc[metric] = sorted.reduce((sum, row) => sum + row[metric], 0);
      return acc;
    }, {} as Record<Metric, number>);
    totals.contractValue = roundMoney(totals.contractValue);
    totals.revenue = roundMoney(totals.revenue);
    totals.outstanding = roundMoney(totals.outstanding);

    return {
      groupBy: groupBy ?? null,
      area: area ?? null,
      timeZone,
      currency,
      mixedCurrencies: currencies.length > 1,
      from: range.gte?.toISOString() ?? null,
      to: (range.lte ?? range.lt)?.toISOString() ?? null,
      rows: sorted,
      totals,
    };
  }
}

export const customReportService = new CustomReportService();
