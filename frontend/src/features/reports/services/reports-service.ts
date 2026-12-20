import api from "@/lib/axios";
import { localDateStamp } from "@/pages/reports/report-dates";

// ─── Types ──────────────────────────────────────────────────────────────────────

export interface SalesSummary {
  totalProjects: number;
  completedProjects: number;
  cancelledProjects: number;
  openProjects: number;
  /** Revenue (paid): payments received on invoices in the range. */
  totalRevenue: number;
  /** Completed jobs and their contract value — separate from revenue. */
  dealsWon?: number;
  dealsWonValue?: number;
  dealsLost?: number;
  winRate: number;
  avgDealCycle: number;
  avgDealSize: number;
}

export interface SalesRepPerformance {
  salesRepId: string;
  name: string;
  totalProjects: number;
  wonProjects: number;
  dealsWon?: number;
  dealsLost?: number;
  lostProjects: number;
  openProjects: number;
  /** Revenue (paid) on invoices of this rep's jobs. */
  revenue: number;
  /** Contract value of the rep's completed jobs. */
  wonValue?: number;
  pipeline: number;
  winRate: number;
  avgDealSize: number;
}

export interface RevenueDataPoint {
  period: string;
  revenue: number;
  count: number;
}

export interface SalesRep {
  id: string;
  name: string;
}

export interface ReportFilters {
  dateFrom?: string;
  dateTo?: string;
  salesRepId?: string;
  granularity?: "week" | "month";
}

export type ReportType = "sales" | "revenue";

// ─── Helpers ────────────────────────────────────────────────────────────────────

function extractData<T>(responseData: unknown): T {
  const raw = responseData as { data?: T };
  return (raw?.data ?? responseData) as T;
}

// ─── API calls ──────────────────────────────────────────────────────────────────

export async function getSalesSummary(filters: ReportFilters = {}): Promise<SalesSummary> {
  const response = await api.get("/reports/sales-summary", { params: filters });
  return extractData<SalesSummary>(response.data);
}

export async function getSalesRepPerformance(filters: ReportFilters = {}): Promise<SalesRepPerformance[]> {
  const response = await api.get("/reports/sales-rep-performance", { params: filters });
  const data = extractData<SalesRepPerformance[] | { items: SalesRepPerformance[] }>(response.data);
  return Array.isArray(data) ? data : (data as any).items || [];
}

export async function getRevenueOverTime(filters: ReportFilters = {}): Promise<RevenueDataPoint[]> {
  const response = await api.get("/reports/revenue-over-time", { params: filters });
  const data = extractData<RevenueDataPoint[] | { items: RevenueDataPoint[] }>(response.data);
  return Array.isArray(data) ? data : (data as any).items || [];
}

export async function getSalesReps(): Promise<SalesRep[]> {
  const response = await api.get("/reports/sales-reps");
  const data = extractData<SalesRep[] | { items: SalesRep[] }>(response.data);
  return Array.isArray(data) ? data : (data as any).items || [];
}

export async function exportReportCsv(
  filters: ReportFilters = {},
  reportType: ReportType = "sales",
): Promise<void> {
  const response = await api.get("/reports/export-csv", {
    params: { ...filters, reportType },
    responseType: "blob",
  });
  const blob = new Blob([response.data as BlobPart], { type: "text/csv" });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${reportType}-report-${localDateStamp()}.csv`;
  a.click();
  window.URL.revokeObjectURL(url);
}

// ─── Custom report (#114) ───────────────────────────────────────────────────────

export type CustomGroupBy = "day" | "week" | "month";
export type CustomArea = "city" | "region" | "fsa";

export interface CustomReportParams {
  groupBy?: CustomGroupBy;
  area?: CustomArea;
  from?: string;
  to?: string;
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

export interface CustomReport {
  groupBy: CustomGroupBy | null;
  area: CustomArea | null;
  timeZone: string;
  /** Currency of the invoices in the range (workspace default when mixed). */
  currency?: string | null;
  from: string | null;
  to: string | null;
  rows: CustomReportRow[];
  totals: Omit<CustomReportRow, "period" | "area">;
}

/** Aggregated on the server (SQL); the page never sums a capped list. */
export async function getCustomReport(params: CustomReportParams): Promise<CustomReport> {
  const clean = Object.fromEntries(Object.entries(params).filter(([, value]) => value !== undefined && value !== ""));
  const response = await api.get("/reports/custom", { params: clean });
  const data = extractData<Partial<CustomReport> | null>(response.data);
  const empty = { leadsCreated: 0, jobsCreated: 0, jobsWon: 0, contractValue: 0, revenue: 0, outstanding: 0 };
  return {
    groupBy: data?.groupBy ?? null,
    area: data?.area ?? null,
    timeZone: data?.timeZone ?? "",
    currency: typeof data?.currency === "string" ? data.currency : null,
    from: data?.from ?? null,
    to: data?.to ?? null,
    rows: Array.isArray(data?.rows) ? data!.rows! : [],
    totals: { ...empty, ...(data?.totals ?? {}) },
  };
}
