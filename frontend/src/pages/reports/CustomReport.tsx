// /reports/custom — slice the business by time period and by area (#114).
// Every number comes from GET /reports/custom, which aggregates in SQL; this
// page only lays the rows out, charts them and exports them.
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import Icon from "@/components/planora/tpl/Icon";
import { Card, CardHead, Empty, Field, PageHead, Segmented } from "@/components/planora/tpl/ui";
import { Bars } from "@/components/planora/tpl/Charts";
import {
  getCustomReport, getSalesReps,
  type CustomArea, type CustomGroupBy, type CustomReport as CustomReportData, type CustomReportRow, type SalesRep,
} from "@/features/reports/services/reports-service";
import { getLeadSources } from "@/features/leads/services/lead-sources-service";
import { getGeneralSettings } from "@/features/settings/services/settings-service";
import { StateCard } from "../analytics/parts";
import "../analytics/analytics-page.css";
import { presets, getDateRange, getCustomRange, localDateStamp, type DatePreset } from "./report-dates";

type Metric = keyof CustomReportData["totals"];

const METRICS: { key: Metric; label: string; money?: boolean }[] = [
  { key: "leadsCreated", label: "Leads created" },
  { key: "jobsCreated", label: "Jobs created" },
  { key: "jobsWon", label: "Jobs won" },
  { key: "contractValue", label: "Contract value", money: true },
  { key: "revenue", label: "Revenue (paid)", money: true },
  { key: "outstanding", label: "Invoices outstanding", money: true },
];

const TIME_OPTIONS: { value: "" | CustomGroupBy; label: string }[] = [
  { value: "", label: "No time grouping" },
  { value: "day", label: "Daily" },
  { value: "week", label: "Weekly (Mon start)" },
  { value: "month", label: "Monthly" },
];

const AREA_OPTIONS: { value: "" | CustomArea; label: string }[] = [
  { value: "", label: "No area grouping" },
  { value: "city", label: "City" },
  { value: "region", label: "Province / region" },
  { value: "fsa", label: "Postal code (FSA)" },
];

const formatValue = (metric: Metric, value: number, currency: string) =>
  (METRICS.find((m) => m.key === metric)?.money
    ? new Intl.NumberFormat("en-CA", { style: "currency", currency, maximumFractionDigits: 0 }).format(value)
    : value.toLocaleString());

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Bucket key (YYYY-MM-DD of the bucket's first day) as a short label. */
export function periodLabel(period: string, groupBy: CustomGroupBy | null): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(period);
  if (!match || !groupBy) return period === "All" ? "Whole range" : period;
  const [, y, m, d] = match;
  const month = MONTHS[Number(m) - 1];
  if (groupBy === "month") return `${month} ${y}`;
  if (groupBy === "week") return `Week of ${month} ${Number(d)}, ${y}`;
  return `${month} ${Number(d)}, ${y}`;
}

/** Every bucket key from `first` to `last` (inclusive), so empty periods
 * show as zero bars instead of disappearing from the time axis. */
export function fillPeriods(first: string, last: string, groupBy: CustomGroupBy, cap = 120): string[] {
  const parse = (key: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
    return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null;
  };
  const start = parse(first);
  const end = parse(last);
  if (!start || !end || start > end) return [first, last].filter((k, i, a) => a.indexOf(k) === i);
  const keys: string[] = [];
  const cursor = new Date(start);
  while (cursor <= end && keys.length < cap) {
    keys.push(cursor.toISOString().slice(0, 10));
    if (groupBy === "month") cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    else cursor.setUTCDate(cursor.getUTCDate() + (groupBy === "week" ? 7 : 1));
  }
  return keys;
}

function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function customReportCsv(report: CustomReportData): string {
  const header = ["Period", "Area", ...METRICS.map((m) => m.label)];
  const lines = report.rows.map((row) => [
    periodLabel(row.period, report.groupBy),
    row.area,
    ...METRICS.map((m) => row[m.key]),
  ]);
  lines.push(["Total", "", ...METRICS.map((m) => report.totals[m.key])]);
  return [header, ...lines].map((line) => line.map(csvCell).join(",")).join("\n");
}

export default function CustomReport() {
  const [preset, setPreset] = useState<DatePreset>("90d");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [groupBy, setGroupBy] = useState<"" | CustomGroupBy>("month");
  const [area, setArea] = useState<"" | CustomArea>("city");
  const [areaValue, setAreaValue] = useState("");
  const [leadSourceId, setLeadSourceId] = useState("");
  const [salesRepId, setSalesRepId] = useState("");
  const [chartMetric, setChartMetric] = useState<Metric>("revenue");
  const [report, setReport] = useState<CustomReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reps, setReps] = useState<SalesRep[]>([]);
  const [sources, setSources] = useState<{ id: string; name: string }[]>([]);
  const [currency, setCurrency] = useState("CAD");
  // The records' own currency from the server wins over the workspace setting.
  const shownCurrency = report?.currency && /^[A-Z]{3}$/.test(report.currency) ? report.currency : currency;
  const formatMetric = useCallback((metric: Metric, value: number) => formatValue(metric, value, shownCurrency), [shownCurrency]);

  useEffect(() => {
    getSalesReps().then(setReps).catch(() => setReps([]));
    getGeneralSettings()
      .then((settings) => {
        const code = String(settings?.currency || "").toUpperCase();
        if (/^[A-Z]{3}$/.test(code)) setCurrency(code);
      })
      .catch(() => undefined);
    getLeadSources()
      .then((list) => setSources(list.map((s) => ({ id: String(s.id), name: String(s.name ?? s.id) }))))
      .catch(() => setSources([]));
  }, []);

  const range = useMemo(
    () => (preset === "custom" ? getCustomRange(customFrom, customTo) : getDateRange(preset)),
    [preset, customFrom, customTo],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      setReport(await getCustomReport({
        groupBy: groupBy || undefined,
        area: area || undefined,
        from: range.dateFrom,
        to: range.dateTo,
        areaValue: area ? areaValue.trim() || undefined : undefined,
        leadSourceId: leadSourceId || undefined,
        salesRepId: salesRepId || undefined,
      }));
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [groupBy, area, range, areaValue, leadSourceId, salesRepId]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 250);
    return () => clearTimeout(timer);
  }, [load]);

  // Chart: the chosen metric per period (areas added together), or per area
  // when there is no time grouping.
  const chartData = useMemo(() => {
    if (!report) return [];
    const byKey = new Map<string, number>();
    for (const row of report.rows) {
      const key = report.groupBy ? row.period : row.area;
      byKey.set(key, (byKey.get(key) ?? 0) + row[chartMetric]);
    }
    const entries = [...byKey.entries()].sort(([a], [b]) => a.localeCompare(b));
    if (report.groupBy && entries.length > 1) {
      const keys = fillPeriods(entries[0][0], entries[entries.length - 1][0], report.groupBy);
      if (keys.every((key) => /^\d{4}-\d{2}-\d{2}$/.test(key))) {
        return keys.slice(-24).map((key) => ({ label: periodLabel(key, report.groupBy), v: byKey.get(key) ?? 0 }));
      }
    }
    return entries
      .slice(-24)
      .map(([key, v]) => ({ label: report.groupBy ? periodLabel(key, report.groupBy) : key, v }));
  }, [report, chartMetric]);
  const compactMetric = useCallback(
    (value: number) =>
      METRICS.find((m) => m.key === chartMetric)?.money
        ? new Intl.NumberFormat("en-CA", { style: "currency", currency: shownCurrency, currencyDisplay: "narrowSymbol", notation: "compact", maximumFractionDigits: 1 }).format(value)
        : value.toLocaleString("en-CA"),
    [chartMetric, shownCurrency],
  );

  const exportCsv = () => {
    if (!report) return;
    const blob = new Blob([customReportCsv(report)], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `custom-report-${localDateStamp()}.csv`;
    link.click();
    window.URL.revokeObjectURL(url);
  };

  const selectCls = "input";
  const showRows: CustomReportRow[] = report?.rows ?? [];

  return (
    <div className="pl-tpl" data-testid="reports-page">
      <div className="analytics">
        <PageHead title="Custom Report" eyebrow="Reports" sub="Leads, jobs and money by time period and area">
          <Segmented items={presets} value={preset} onChange={setPreset} label="Date range" />
          <button type="button" className="btn ghost sm" onClick={exportCsv} disabled={!report || loading}>
            <Icon name="download" size={16} /> Export CSV
          </button>
          <button type="button" className="icon-btn" onClick={() => void load()} disabled={loading} aria-label="Refresh" data-tip="Refresh">
            <Icon name="refresh" size={18} className={loading ? "spin" : ""} />
          </button>
        </PageHead>

        <Card className="an-range-card" d={60}>
          <div className="an-range form" style={{ flexWrap: "wrap" }}>
            {preset === "custom" ? (
              <>
                <Field label="From">
                  <input type="date" className="input" value={customFrom} max={customTo || undefined} onChange={(e) => setCustomFrom(e.target.value)} aria-label="From date" />
                </Field>
                <Field label="To">
                  <input type="date" className="input" value={customTo} min={customFrom || undefined} onChange={(e) => setCustomTo(e.target.value)} aria-label="To date" />
                </Field>
              </>
            ) : null}
            <Field label="Group by time">
              <select className={selectCls} value={groupBy} onChange={(e) => setGroupBy(e.target.value as "" | CustomGroupBy)} aria-label="Group by time">
                {TIME_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </Field>
            <Field label="Group by area">
              <select className={selectCls} value={area} onChange={(e) => setArea(e.target.value as "" | CustomArea)} aria-label="Group by area">
                {AREA_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </Field>
            {area ? (
              <Field label="Only this area">
                <input
                  className="input"
                  value={areaValue}
                  onChange={(e) => setAreaValue(e.target.value)}
                  placeholder={area === "fsa" ? "e.g. M5V" : area === "region" ? "e.g. ON" : "e.g. Toronto"}
                  aria-label="Area filter"
                />
              </Field>
            ) : null}
            <Field label="Lead source">
              <select className={selectCls} value={leadSourceId} onChange={(e) => setLeadSourceId(e.target.value)} aria-label="Lead source">
                <option value="">All sources</option>
                {sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
            <Field label="Sales rep">
              <select className={selectCls} value={salesRepId} onChange={(e) => setSalesRepId(e.target.value)} aria-label="Sales rep">
                <option value="">All reps</option>
                {reps.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </Field>
          </div>
        </Card>

        {loading && !report ? (
          <StateCard icon="chart" title="Loading report…" />
        ) : error && !report ? (
          <StateCard
            alert
            icon="info"
            title="The report could not be loaded."
            body="Check your connection and try again."
            action={<button type="button" className="btn accent sm" onClick={() => void load()}>Retry</button>}
          />
        ) : report ? (
          <>
            <div className="an-kpis">
              {METRICS.map((metric, idx) => (
                <Card as="div" key={metric.key} className="an-kpi rp-kpi reports-reference-stat" d={80 + idx * 40} style={{ "--kc": "var(--accent)" } as CSSProperties}>
                  <strong className="an-kpi-val">{formatMetric(metric.key, report.totals[metric.key])}</strong>
                  <div className="an-kpi-top"><span>{metric.label}</span></div>
                </Card>
              ))}
            </div>

            <Card className="an-rev" d={320}>
              <CardHead
                title={METRICS.find((m) => m.key === chartMetric)?.label}
                sub={report.groupBy ? `By ${report.groupBy} · ${report.timeZone}` : "By area"}
              >
                <select className="input" value={chartMetric} onChange={(e) => setChartMetric(e.target.value as Metric)} aria-label="Chart metric">
                  {METRICS.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
                </select>
              </CardHead>
              {chartData.some((d) => d.v > 0) ? (
                <>
                  {/* Each bar's value, aligned with the bar columns below. */}
                  <div className="cr-bar-values" aria-hidden="true">
                    {chartData.map((d) => <span key={d.label}>{compactMetric(d.v)}</span>)}
                  </div>
                  <Bars data={chartData} height={260} format={(v: number) => formatMetric(chartMetric, v)} />
                </>
              ) : (
                <div className="an-chart-empty"><Empty icon="chart" title="Nothing in this range" /></div>
              )}
            </Card>

            <Card className="an-table-card" d={400}>
              <CardHead title="Breakdown" sub={`${showRows.length} row${showRows.length === 1 ? "" : "s"}`} />
              {showRows.length ? (
                <div className="table-wrap">
                  <table className="table an-table">
                    <thead>
                      <tr>
                        {report.groupBy ? <th>Period</th> : null}
                        {report.area ? <th>Area</th> : null}
                        {METRICS.map((m) => <th key={m.key} className="num">{m.label}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {showRows.map((row) => (
                        <tr key={`${row.period}|${row.area}`}>
                          {report.groupBy ? <td>{periodLabel(row.period, report.groupBy)}</td> : null}
                          {report.area ? <td><strong>{row.area}</strong></td> : null}
                          {METRICS.map((m) => <td key={m.key} className="num">{formatMetric(m.key, row[m.key])}</td>)}
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        {report.groupBy ? <td><strong>Total</strong></td> : null}
                        {report.area ? <td>{report.groupBy ? "" : <strong>Total</strong>}</td> : null}
                        {METRICS.map((m) => <td key={m.key} className="num"><strong>{formatMetric(m.key, report.totals[m.key])}</strong></td>)}
                      </tr>
                    </tfoot>
                  </table>
                </div>
              ) : (
                <Empty icon="chart" title="Nothing to show" body="No leads, jobs or payments match these filters." />
              )}
            </Card>
          </>
        ) : null}
      </div>
    </div>
  );
}
