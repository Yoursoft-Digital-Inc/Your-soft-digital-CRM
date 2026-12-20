import { Prisma } from '@prisma/client';
import { prisma } from '../../config/database';
import { zonedParts, zonedTimeToUtc } from './tenant-time';

/**
 * Revenue, as the owner defined it (#119): money received on invoices.
 *
 * - Counted from InvoicePayment rows, by payment date (not invoice date).
 * - Partial payments count by the amount paid.
 * - Refunds are excluded: payments on REFUNDED invoices are left out, and a
 *   Stripe refund/dispute already lowers its payment to the net amount, so a
 *   payment reversed to 0 drops out through `amount > 0`.
 *
 * Dashboard, Analytics, Reports and the Custom report all go through this
 * file so they always show the same number for the same range.
 */

export interface PaidRevenueRange {
  gte?: Date;
  lte?: Date;
  lt?: Date;
}

export interface PaidRevenueScope {
  /** Only payments on invoices of jobs sold by this sales rep (employee id). */
  salesRepId?: string;
}

const EXCLUDED_INVOICE_STATUSES = ['REFUNDED'] as const;

const roundMoney = (value: number) => Math.round(value * 100) / 100;

function hasRange(range?: PaidRevenueRange): range is PaidRevenueRange {
  return Boolean(range && (range.gte || range.lte || range.lt));
}

export function paidRevenueWhere(
  tenantId: string,
  range?: PaidRevenueRange,
  scope: PaidRevenueScope = {},
): Prisma.InvoicePaymentWhereInput {
  const invoice: Prisma.InvoiceWhereInput = {
    tenantId,
    status: { notIn: [...EXCLUDED_INVOICE_STATUSES] },
  };
  if (scope.salesRepId) invoice.project = { is: { salesRepId: scope.salesRepId } };

  return {
    tenantId,
    amount: { gt: 0 },
    invoice: { is: invoice },
    ...(hasRange(range) ? { paymentDate: { ...range } } : {}),
  };
}

export async function sumPaidRevenue(
  tenantId: string,
  range?: PaidRevenueRange,
  scope: PaidRevenueScope = {},
): Promise<number> {
  const agg = await prisma.invoicePayment.aggregate({
    where: paidRevenueWhere(tenantId, range, scope),
    _sum: { amount: true },
  });
  return roundMoney(Number(agg._sum.amount ?? 0));
}

/** Paid revenue per client (largest first), for client lifetime value. */
export async function paidRevenueByClient(tenantId: string, limit: number, range?: PaidRevenueRange) {
  const rows = await prisma.invoicePayment.groupBy({
    by: ['clientId'],
    where: paidRevenueWhere(tenantId, range),
    _sum: { amount: true },
    _count: { _all: true },
    orderBy: { _sum: { amount: 'desc' } },
    take: limit,
  });
  return rows.map((row) => ({
    clientId: row.clientId,
    revenue: roundMoney(Number(row._sum.amount ?? 0)),
    payments: row._count._all,
  }));
}

// ── Time buckets in the tenant's timezone ─────────────────────────────────

export type TimeBucket = 'day' | 'week' | 'month';

export function isTimeBucket(value: unknown): value is TimeBucket {
  return value === 'day' || value === 'week' || value === 'month';
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * The bucket a moment falls in, as the local date (YYYY-MM-DD) the bucket
 * starts on in `timeZone`. Weeks are ISO weeks (Monday start); months start
 * on the 1st. Mirrors {@link bucketSql}, which does the same in Postgres.
 */
export function bucketStart(date: Date, unit: TimeBucket, timeZone: string): string {
  const p = zonedParts(date, timeZone);
  if (unit === 'month') return `${p.year}-${pad(p.month)}-01`;
  if (unit === 'week') {
    const local = new Date(Date.UTC(p.year, p.month - 1, p.day));
    const sinceMonday = (local.getUTCDay() + 6) % 7;
    local.setUTCDate(local.getUTCDate() - sinceMonday);
    return `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}`;
  }
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** Every bucket from `from` to `to` (inclusive), so empty periods still show. */
export function listBuckets(from: Date, to: Date, unit: TimeBucket, timeZone: string, max = 1000): string[] {
  const keys: string[] = [];
  let key = bucketStart(from, unit, timeZone);
  const last = bucketStart(to, unit, timeZone);
  while (key <= last && keys.length < max) {
    keys.push(key);
    const [y, m, d] = key.split('-').map(Number);
    const next = unit === 'month'
      ? new Date(Date.UTC(y, m, 1))
      : new Date(Date.UTC(y, m - 1, d + (unit === 'week' ? 7 : 1)));
    key = `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}`;
  }
  return keys;
}

/** Start of the local day `date` falls on, in `timeZone`, as a UTC instant. */
export function startOfLocalDay(date: Date, timeZone: string): Date {
  const p = zonedParts(date, timeZone);
  return zonedTimeToUtc(timeZone, p.year, p.month, p.day);
}

/** Start of the local month `monthsAgo` months before `date`'s month. */
export function startOfLocalMonth(date: Date, timeZone: string, monthsAgo = 0): Date {
  const p = zonedParts(date, timeZone);
  const first = new Date(Date.UTC(p.year, p.month - 1 - monthsAgo, 1));
  return zonedTimeToUtc(timeZone, first.getUTCFullYear(), first.getUTCMonth() + 1, 1);
}

/**
 * SQL for the bucket a timestamp column falls in, in the tenant's timezone,
 * as 'YYYY-MM-DD' of the bucket's first day. Columns are Prisma DateTime
 * (UTC, without time zone). date_trunc('week') is ISO: weeks start Monday.
 */
export function bucketSql(column: Prisma.Sql, unit: TimeBucket, timeZone: string): Prisma.Sql {
  if (!isTimeBucket(unit)) throw new Error(`Unsupported bucket: ${String(unit)}`);
  return Prisma.sql`to_char(date_trunc(${Prisma.raw(`'${unit}'`)}, (${column} AT TIME ZONE 'UTC') AT TIME ZONE ${timeZone}), 'YYYY-MM-DD')`;
}

/**
 * Range conditions for a Prisma DateTime column in raw SQL. Date parameters
 * reach Postgres as timestamptz while the column is a UTC timestamp without
 * zone, so the column is read as UTC first; a bare comparison would apply the
 * session timezone to the column and shift the range.
 */
export function rangeSql(column: Prisma.Sql, range: PaidRevenueRange): Prisma.Sql[] {
  const utc = Prisma.sql`(${column} AT TIME ZONE 'UTC')`;
  const out: Prisma.Sql[] = [];
  if (range.gte) out.push(Prisma.sql`${utc} >= ${range.gte}`);
  if (range.lte) out.push(Prisma.sql`${utc} <= ${range.lte}`);
  if (range.lt) out.push(Prisma.sql`${utc} < ${range.lt}`);
  return out;
}

/** Paid revenue per time bucket (tenant timezone), aggregated in SQL. */
export async function paidRevenueSeries(
  tenantId: string,
  range: PaidRevenueRange,
  unit: TimeBucket,
  timeZone: string,
  scope: PaidRevenueScope = {},
): Promise<Array<{ bucket: string; revenue: number; count: number }>> {
  const conditions: Prisma.Sql[] = [
    Prisma.sql`ip."tenantId" = ${tenantId}`,
    Prisma.sql`i."tenantId" = ${tenantId}`,
    Prisma.sql`ip."amount" > 0`,
    Prisma.sql`i."status"::text NOT IN (${Prisma.join([...EXCLUDED_INVOICE_STATUSES])})`,
  ];
  conditions.push(...rangeSql(Prisma.sql`ip."paymentDate"`, range));
  if (scope.salesRepId) conditions.push(Prisma.sql`p."salesRepId" = ${scope.salesRepId}`);

  const bucket = bucketSql(Prisma.sql`ip."paymentDate"`, unit, timeZone);
  const rows = await prisma.$queryRaw<Array<{ bucket: string; revenue: unknown; count: unknown }>>`
    SELECT ${bucket} AS bucket, COALESCE(SUM(ip."amount"), 0) AS revenue, COUNT(*) AS count
    FROM "InvoicePayment" ip
    JOIN "Invoice" i ON i."id" = ip."invoiceId"
    LEFT JOIN "Project" p ON p."id" = i."projectId"
    WHERE ${Prisma.join(conditions, ' AND ')}
    GROUP BY 1
    ORDER BY 1`;

  return rows.map((row) => ({
    bucket: String(row.bucket),
    revenue: roundMoney(Number(row.revenue ?? 0)),
    count: Number(row.count ?? 0),
  }));
}

/**
 * Money received in the range per lead source: the job's lead, else the lead
 * that was converted into the invoice's client. Unattributed money is left out.
 */
export async function paidRevenueByLeadSource(tenantId: string, range?: PaidRevenueRange): Promise<Map<string, number>> {
  const payments = await prisma.invoicePayment.findMany({
    where: paidRevenueWhere(tenantId, range),
    select: {
      amount: true,
      invoice: { select: { clientId: true, project: { select: { lead: { select: { leadSourceId: true } } } } } },
    },
  });
  const clientIds = [...new Set(payments
    .filter((p) => !p.invoice?.project?.lead?.leadSourceId && p.invoice?.clientId)
    .map((p) => p.invoice!.clientId as string))];
  const convertedLeads = clientIds.length
    ? await prisma.lead.findMany({
      where: { tenantId, convertedToClientId: { in: clientIds }, leadSourceId: { not: null } },
      select: { convertedToClientId: true, leadSourceId: true },
    })
    : [];
  const sourceByClient = new Map(convertedLeads.map((lead) => [lead.convertedToClientId as string, lead.leadSourceId as string]));

  const totals = new Map<string, number>();
  for (const payment of payments) {
    const sourceId = payment.invoice?.project?.lead?.leadSourceId
      || (payment.invoice?.clientId ? sourceByClient.get(payment.invoice.clientId) : undefined);
    if (!sourceId) continue;
    totals.set(sourceId, roundMoney((totals.get(sourceId) || 0) + Number(payment.amount || 0)));
  }
  return totals;
}
