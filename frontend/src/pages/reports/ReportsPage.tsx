// Planora template Analytics layout (pages/Analytics.jsx) for the roofing
// reports. Serves /reports, /reports/sales, /reports/revenue,
// /reports/expenses and /reports/custom with the CRM's report data; the parts
// are shared with the Analytics page (../analytics/parts).
import { useState, useEffect, useMemo, useCallback, type CSSProperties } from "react";
import { Link, useLocation } from "react-router-dom";
import Icon from "@/components/planora/tpl/Icon";
import { Avatar, Card, CardHead, Empty, Field, PageHead, Progress, Segmented, Select } from "@/components/planora/tpl/ui";
import { AreaChart, Bars } from "@/components/planora/tpl/Charts";
import { cx, hueOf } from "@/components/planora/tpl/format";
import {
  getSalesSummary, getSalesRepPerformance, getRevenueOverTime,
  getSalesReps, exportReportCsv,
  type SalesSummary, type SalesRepPerformance, type RevenueDataPoint, type SalesRep,
} from "@/features/reports/services/reports-service";
import { DonutLegend, StateCard, toNumber, uniqueLabels } from "../analytics/parts";
import "../analytics/analytics-page.css";

// ─── Date preset helpers ────────────────────────────────────────────────────────

type DatePreset = "7d" | "30d" | "90d" | "1y" | "all" | "custom";

const presets: { value: DatePreset; label: string }[] = [
  { value: "all", label: "All time" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "1y", label: "Last year" },
  { value: "custom", label: "Custom" },
];

function getDateRange(preset: DatePreset): { dateFrom?: string; dateTo?: string } {
  if (preset === "all") return {};
  const now = new Date();
  const from = new Date();
  if (preset === "7d") from.setDate(now.getDate() - 7);
  else if (preset === "30d") from.setDate(now.getDate() - 30);
  else if (preset === "90d") from.setDate(now.getDate() - 90);
  else if (preset === "1y") from.setFullYear(now.getFullYear() - 1);
  return { dateFrom: from.toISOString().split("T")[0], dateTo: now.toISOString().split("T")[0] };
}

// ─── Formatters ─────────────────────────────────────────────────────────────────

function formatCurrency(v: number): string {
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `$${(v / 1_000).toFixed(1)}K`;
  return `$${v.toLocaleString()}`;
}

function formatNumber(v: number): string {
  return v.toLocaleString();
}

const COLUMNS: { key: keyof SalesRepPerformance; label: string; num?: boolean }[] = [
  { key: "name", label: "Rep Name" },
  { key: "totalProjects", label: "Total", num: true },
  { key: "wonProjects", label: "Won", num: true },
  { key: "lostProjects", label: "Lost", num: true },
  { key: "openProjects", label: "Open", num: true },
  { key: "winRate", label: "Win Rate" },
  { key: "revenue", label: "Revenue", num: true },
  { key: "avgDealSize", label: "Avg Size", num: true },
  { key: "pipeline", label: "Pipeline", num: true },
];

// ─── Component ──────────────────────────────────────────────────────────────────

export default function ReportsPage() {
  const location = useLocation();
  const isRevenueReport = location.pathname.includes("/reports/revenue");
  const demoMode = location.pathname.startsWith("/demo/");

  // State
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [datePreset, setDatePreset] = useState<DatePreset>("all");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [selectedRep, setSelectedRep] = useState("");
  const [granularity, setGranularity] = useState<"week" | "month">("month");
  const [sortField, setSortField] = useState<keyof SalesRepPerformance>("revenue");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [activeStage, setActiveStage] = useState<number | null>(null);

  // Data
  const [summary, setSummary] = useState<SalesSummary | null>(null);
  const [repPerf, setRepPerf] = useState<SalesRepPerformance[]>([]);
  const [revOverTime, setRevOverTime] = useState<RevenueDataPoint[]>([]);
  const [salesReps, setSalesReps] = useState<SalesRep[]>([]);
  const [exporting, setExporting] = useState(false);

  // Filters
  const filters = useMemo(() => {
    const range = datePreset === "custom" ? { dateFrom: customFrom || undefined, dateTo: customTo || undefined } : getDateRange(datePreset);
    return { ...range, salesRepId: selectedRep || undefined, granularity };
  }, [datePreset, customFrom, customTo, selectedRep, granularity]);

  // Fetch data
  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const [s, r, rot, reps] = await Promise.all([
        getSalesSummary(filters),
        getSalesRepPerformance(filters),
        getRevenueOverTime(filters),
        getSalesReps(),
      ]);
      setSummary(s);
      setRepPerf(r);
      setRevOverTime(rot);
      setSalesReps(reps);
    } catch (err) {
      console.error("Failed to load reports:", err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => { loadData(); }, [loadData]);

  // The shell top bar's "Refresh" action
  useEffect(() => {
    const refreshReport = () => void loadData();
    window.addEventListener("zodo:reports-refresh", refreshReport);
    return () => window.removeEventListener("zodo:reports-refresh", refreshReport);
  }, [loadData]);

  // Sorted rep performance
  const sortedReps = useMemo(() => {
    return [...repPerf].sort((a, b) => {
      const aVal = a[sortField] ?? 0;
      const bVal = b[sortField] ?? 0;
      if (typeof aVal === "string" && typeof bVal === "string") return sortDir === "asc" ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
      return sortDir === "asc" ? (aVal as number) - (bVal as number) : (bVal as number) - (aVal as number);
    });
  }, [repPerf, sortField, sortDir]);

  const handleSort = (field: keyof SalesRepPerformance) => {
    if (sortField === field) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortField(field); setSortDir("desc"); }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      await exportReportCsv(filters, isRevenueReport ? "revenue" : "sales");
    } catch (err) {
      console.error("Export failed:", err);
    } finally {
      setExporting(false);
    }
  };

  // Derived values — every figure comes from the report service
  const totalRevenueFromSeries = useMemo(
    () => revOverTime.reduce((sum, point) => sum + toNumber(point.revenue), 0),
    [revOverTime],
  );
  const totalCompletedFromSeries = useMemo(
    () => revOverTime.reduce((sum, point) => sum + toNumber(point.count), 0),
    [revOverTime],
  );
  const topRevenueRep = useMemo(
    () => [...repPerf].sort((left, right) => right.revenue - left.revenue)[0] || null,
    [repPerf],
  );
  const pipelineBreakdown = summary ? [
    { name: "Open", v: summary.openProjects },
    { name: "Won", v: summary.completedProjects },
    { name: "Lost", v: summary.cancelledProjects },
    { name: "Other", v: Math.max(0, summary.totalProjects - summary.openProjects - summary.completedProjects - summary.cancelledProjects) },
  ].filter((item) => item.v > 0) : [];
  const repPipelineValue = repPerf.reduce((sum, rep) => sum + toNumber(rep.pipeline), 0);
  const revValues = revOverTime.map((point) => toNumber(point.revenue));
  const bestPoint = revOverTime.length
    ? revOverTime.reduce((best, point) => (toNumber(point.revenue) > toNumber(best.revenue) ? point : best))
    : null;
  const repChartRows = repPerf.slice(0, 8);
  const repLabels = uniqueLabels(repChartRows.map((rep) => rep.name));
  const repBars = repChartRows.map((rep, i) => ({
    label: repLabels[i],
    v: isRevenueReport ? toNumber(rep.revenue) : toNumber(rep.winRate),
  }));
  const topBar = repBars.reduce((best, row, i) => (row.v > (repBars[best]?.v ?? -1) ? i : best), 0);

  const statCards = summary
    ? (
        isRevenueReport
          ? [
              { label: "Total Revenue", value: formatCurrency(totalRevenueFromSeries), icon: "dollar", color: "var(--green)", context: `${revOverTime.length} periods` },
              { label: "Closed Jobs", value: formatNumber(totalCompletedFromSeries), icon: "target", color: "var(--accent)", context: `${repPerf.filter((rep) => rep.revenue > 0).length} reps with revenue` },
              { label: "Avg Deal Size", value: formatCurrency(totalCompletedFromSeries > 0 ? totalRevenueFromSeries / totalCompletedFromSeries : 0), icon: "chart", color: "var(--amber)", context: `${summary.openProjects} open jobs` },
              { label: "Top Revenue Rep", value: topRevenueRep ? formatCurrency(topRevenueRep.revenue) : "$0", icon: "users", color: "var(--blue)", context: topRevenueRep?.name || "No revenue yet" },
            ]
          : [
              { label: "Total Projects", value: formatNumber(summary.totalProjects), icon: "home", color: "var(--accent)", context: `${summary.completedProjects} completed` },
              { label: "Revenue Generated", value: formatCurrency(summary.totalRevenue), icon: "dollar", color: "var(--green)", context: "Completed project contract value" },
              { label: "Win Rate", value: `${summary.winRate}%`, icon: "target", color: "var(--amber)", context: `${summary.completedProjects + summary.cancelledProjects} decided projects` },
              { label: "Avg Deal Cycle", value: `${summary.avgDealCycle} days`, icon: "clock", color: "var(--pink)", context: "Completed projects with a close date" },
              { label: "Active Deals", value: formatNumber(summary.openProjects), icon: "briefcase", color: "var(--blue)", context: "Open projects in selected scope" },
            ]
      )
    : [];

  const title = isRevenueReport ? "Revenue Report" : "Sales Performance";
  const sub = isRevenueReport ? "Revenue trends across completed jobs and top-producing reps" : "Real-time insights across your pipeline";
  const presetText = presets.find((p) => p.value === datePreset)?.label ?? "All time";
  const repOptions = [
    { value: "", label: "All Sales Reps" },
    ...salesReps.map((rep) => ({ value: rep.id, label: rep.name })),
  ];

  const revenueCard = (
    <Card className="an-rev" d={320}>
      <CardHead
        title="Revenue Over Time"
        sub={`${isRevenueReport ? "Recognized revenue from completed jobs by period" : "Completed project revenue by period"} · ${presetText}`}
      >
        <Segmented
          size="sm"
          items={[{ value: "week", label: "Week" }, { value: "month", label: "Month" }]}
          value={granularity}
          onChange={setGranularity}
          label="Granularity"
        />
      </CardHead>
      {revOverTime.length > 0 ? (
        <>
          <div className="an-rev-sum rv" style={{ "--i": 1 } as CSSProperties}>
            <div><small>Total</small><strong>{formatCurrency(totalRevenueFromSeries)}</strong></div>
            <div><small>Jobs completed</small><strong>{formatNumber(totalCompletedFromSeries)}</strong></div>
            <div><small>Best period</small><strong>{bestPoint?.period ?? "—"}</strong></div>
            <div><small>Average</small><strong>{formatCurrency(Math.round(totalRevenueFromSeries / Math.max(1, revOverTime.length)))}</strong></div>
          </div>
          <div className="rv" style={{ "--i": 2 } as CSSProperties}>
            {revOverTime.length > 1 ? (
              <AreaChart
                labels={revOverTime.map((point) => point.period)}
                series={[{ name: "Revenue", values: revValues, color: "var(--accent)", fill: true }]}
                height={260}
                format={formatCurrency}
              />
            ) : (
              <Bars data={revOverTime.map((point) => ({ label: point.period, v: toNumber(point.revenue) }))} height={260} format={formatCurrency} />
            )}
          </div>
        </>
      ) : (
        <div className="an-chart-empty">
          <Empty icon="chart" title="No revenue data for this period" body="Completed jobs with a contract value appear here by period." />
        </div>
      )}
    </Card>
  );

  const repChartCard = (
    <Card className={isRevenueReport ? "an-ind" : undefined} d={isRevenueReport ? 400 : 480}>
      <CardHead
        title={isRevenueReport ? "Revenue by Sales Rep" : "Win Rate by Sales Rep"}
        sub={isRevenueReport ? "Top-producing reps ranked by closed revenue" : "Percentage of closed deals won per rep"}
      />
      {repBars.length > 0 ? (
        <div className="rv" style={{ "--i": 1 } as CSSProperties}>
          <Bars
            data={repBars}
            height={isRevenueReport ? 300 : 268}
            highlight={topBar}
            format={isRevenueReport ? formatCurrency : (v: number) => `${Math.round(v)}%`}
          />
        </div>
      ) : (
        <div className="an-chart-empty">
          <Empty icon="users" title="No rep data available" />
        </div>
      )}
    </Card>
  );

  // ─── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="pl-tpl" data-testid="reports-page">
      <div className="analytics">
        <PageHead title={title} eyebrow="Reports" sub={sub}>
          <Segmented items={presets} value={datePreset} onChange={setDatePreset} label="Date range" />
          <Select value={selectedRep} options={repOptions} onChange={setSelectedRep} icon="users" label="Sales rep" align="end" />
          <button type="button" className="icon-btn" onClick={() => void loadData()} disabled={loading} aria-label="Refresh" data-tip="Refresh">
            <Icon name="refresh" size={18} className={loading ? "spin" : ""} />
          </button>
          <button type="button" className="btn outline" onClick={handleExport} disabled={exporting}>
            <Icon name={exporting ? "refresh" : "download"} size={17} className={exporting ? "spin" : ""} />{" "}
            Export CSV
          </button>
        </PageHead>

        {datePreset === "custom" ? (
          <Card className="an-range-card" d={60}>
            <div className="an-range form">
              <Field label="From">
                <input type="date" className="input" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} aria-label="From date" />
              </Field>
              <Field label="To">
                <input type="date" className="input" value={customTo} onChange={(e) => setCustomTo(e.target.value)} aria-label="To date" />
              </Field>
            </div>
          </Card>
        ) : null}

        {loading && !summary ? (
          <StateCard icon="chart" title="Loading report…" />
        ) : loadError && !summary ? (
          <StateCard
            alert
            icon="info"
            title="Reports could not be loaded."
            body="Check your connection and try again."
            action={<button type="button" className="btn accent sm" onClick={() => void loadData()}>Retry</button>}
          />
        ) : summary ? (
          <>
            {/* Stat cards: value first in the DOM, drawn under the label */}
            <div className={cx("an-kpis", !isRevenueReport && "five")}>
              {statCards.map((card, idx) => (
                <Card
                  as="div"
                  key={card.label}
                  className="an-kpi rp-kpi reports-reference-stat"
                  d={80 + idx * 60}
                  style={{ "--kc": card.color } as CSSProperties}
                >
                  <strong className="an-kpi-val rv" style={{ "--i": 1 } as CSSProperties}>{card.value}</strong>
                  <div className="an-kpi-top rv" style={{ "--i": 0 } as CSSProperties}>
                    <span className="an-kpi-ic"><Icon name={card.icon} size={17} stroke={2} /></span>
                    <span>{card.label}</span>
                  </div>
                  <small className="rv" style={{ "--i": 2 } as CSSProperties}>{card.context}</small>
                </Card>
              ))}
            </div>

            <div className="an-row r1">
              {revenueCard}
              {isRevenueReport ? repChartCard : (
                <Card className="an-ind" d={400}>
                  <CardHead title="Sales Pipeline Overview" sub="Projects in the selected scope">
                    <Link to={demoMode ? "/demo/leads/pipeline" : "/leads/pipeline"} className="link-btn">
                      View Pipeline Details <Icon name="arrowRight" size={14} />
                    </Link>
                  </CardHead>
                  {pipelineBreakdown.length > 0 ? (
                    <DonutLegend
                      items={pipelineBreakdown}
                      active={activeStage}
                      onActive={setActiveStage}
                      centerLabel="Projects"
                      centerNote={`${formatCurrency(repPipelineValue)} rep pipeline`}
                      format={(v) => formatNumber(v)}
                    />
                  ) : (
                    <div className="an-chart-empty">
                      <Empty icon="home" title="No projects in this period" />
                    </div>
                  )}
                </Card>
              )}
            </div>

            {!isRevenueReport ? repChartCard : null}

            {/* Sales Rep Performance Table */}
            <Card className="an-table-card" d={540}>
              <CardHead
                title={isRevenueReport ? "Revenue by Sales Rep" : "Sales Rep Performance"}
                sub={`${repPerf.length} reps · Sorted by ${sortField} · Click headers to sort`}
              />
              {sortedReps.length ? (
                <div className="table-wrap">
                  <table className="table an-table">
                    <thead>
                      <tr>
                        {COLUMNS.map((col) => (
                          <th
                            key={col.key}
                            className={cx(col.num && "num")}
                            aria-sort={sortField === col.key ? (sortDir === "asc" ? "ascending" : "descending") : undefined}
                          >
                            <button type="button" className={cx("th-sort", sortField === col.key && "on")} onClick={() => handleSort(col.key)}>
                              {col.label}
                              {sortField === col.key ? <Icon name={sortDir === "asc" ? "chevUp" : "chevDown"} size={13} stroke={2.4} /> : null}
                            </button>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {sortedReps.map((rep, i) => (
                        <tr key={rep.salesRepId} style={{ "--i": i } as CSSProperties}>
                          <td>
                            <div className="person">
                              <Avatar name={rep.name} hue={hueOf(rep.name)} size={30} />
                              <strong>{rep.name}</strong>
                            </div>
                          </td>
                          <td className="num">{rep.totalProjects}</td>
                          <td className="num"><span className="chip green sm">{rep.wonProjects}</span></td>
                          <td className="num"><span className="chip red sm">{rep.lostProjects}</span></td>
                          <td className="num">{rep.openProjects}</td>
                          <td>
                            <span className="lb-att">
                              <Progress value={Math.min(toNumber(rep.winRate), 100)} thin />
                              <b>{rep.winRate}%</b>
                            </span>
                          </td>
                          <td className="num">{formatCurrency(rep.revenue)}</td>
                          <td className="num">{formatCurrency(rep.avgDealSize)}</td>
                          <td className="num">{formatCurrency(rep.pipeline)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <Empty icon="users" title="Nothing to show" body="No sales rep data found for the selected filters." />
              )}
            </Card>
          </>
        ) : null}
      </div>
    </div>
  );
}
