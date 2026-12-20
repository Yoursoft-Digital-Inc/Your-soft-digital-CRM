// /analytics — the Planora template's Analytics page (pages/Analytics.jsx)
// fed by the roofing CRM's analytics service. The template's single page is
// the "Overview" section; the CRM's other sections (sales, pipeline, team,
// forecasting) are built from the same template parts (./parts) and reached
// through the section switcher. Every figure comes from the API (or, under
// /demo, from the demo sample below).
import { useState, useMemo, useEffect, useCallback, type CSSProperties, type ReactNode } from "react";
import { localDateStamp } from "../reports/report-dates";
import { useToast } from "@/hooks/use-toast";
import { useCanPerformAction } from "@/hooks/usePermissionAccess";
import { Clock, Zap, Eye, MousePointerClick, type LucideIcon } from "lucide-react";
import Icon from "@/components/planora/tpl/Icon";
import { AreaChart, Bars } from "@/components/planora/tpl/Charts";
import { Avatar, Card, CardHead, Empty, PageHead, Progress, Ring, Segmented, Select } from "@/components/planora/tpl/ui";
import { compact, cx, hueOf } from "@/components/planora/tpl/format";
import {
    analyticsTabs,
    kpiCards as defaultKpiCards,
    revenueData as defaultRevenueData,
    pipelineStages as defaultPipelineStages,
    topDeals as defaultTopDeals,
    teamPerformance as defaultTeamPerformance,
    leadSources as defaultLeadSources,
    activityMetrics as defaultActivityMetrics,
    forecastData as defaultForecastData,
    type AnalyticsTab,
    type KpiCard,
    type RevenueDataPoint,
    type PipelineStage,
    type TopDeal,
    type TeamPerformance,
    type LeadSource,
    type ActivityMetric,
    type ForecastQuarter,
} from "./data";
import {
    getRevenueReport,
    getPipelineHealth,
    getLeadSourcesReport,
    getRevenueTrend,
    getDashboardKPIs,
    getOverviewKPIs,
    getRevenueVsTarget,
    getActivityMetricsApi,
    getTeamPerformanceApi,
    getTopDeals,
    type AnalyticsDateRange,
} from "@/features/analytics";
import { Link, useLocation } from "react-router-dom";
import { isDemoPath } from "@/features/demo/DemoContext";
import { AnKpi, AnNote, DonutLegend, Leaderboard, SafeFunnel, TableCard, TrendChip, ringColor, toNumber } from "./parts";
import "./analytics-page.css";

// ─── Template icon names for the CRM's tabs, KPI tiles and activity rows ──────

const TAB_ICONS: Record<AnalyticsTab, string> = {
    overview: "grid",
    sales: "dollar",
    pipeline: "board",
    team: "users",
    forecasting: "trend",
};
const KPI_LOOK = [
    { icon: "dollar", color: "var(--accent)", note: "Payments received on invoices" },
    { icon: "briefcase", color: "var(--green)", note: "Completed jobs" },
    { icon: "target", color: "var(--pink)", note: "Leads that became jobs" },
    { icon: "trend", color: "var(--amber)", note: "Average job value" },
];
const activityIcon = (label: string) => {
    const l = label.toLowerCase();
    if (l.includes("call")) return "phone";
    if (l.includes("email") || l.includes("mail")) return "mail";
    if (l.includes("inspection")) return "home";
    if (l.includes("meeting") || l.includes("appointment")) return "calendar";
    if (l.includes("task")) return "checkCircle";
    if (l.includes("note") || l.includes("estimate") || l.includes("quote")) return "file";
    return "zap";
};

const DATE_RANGES = [
    { value: "last_7_days", label: "Last 7 Days" },
    { value: "last_30_days", label: "Last 30 Days" },
    { value: "last_90_days", label: "Last 90 Days" },
    { value: "last_12_months", label: "Last 12 Months" },
    { value: "ytd", label: "Year to Date" },
    { value: "custom", label: "Custom Range" },
];

/** The picker's choice as local-day bounds, sent to the API as ISO timestamps. */
function analyticsRange(value: string, customFrom: string, customTo: string): AnalyticsDateRange | undefined {
    const dayStart = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
    const dayEnd = (d: Date) => { const x = new Date(d); x.setHours(23, 59, 59, 999); return x; };
    const parse = (v: string) => {
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
        return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
    };
    const now = new Date();
    let from: Date | null = null;
    let to: Date | null = now;
    if (value === "last_7_days") { from = new Date(now); from.setDate(now.getDate() - 6); }
    else if (value === "last_30_days") { from = new Date(now); from.setDate(now.getDate() - 29); }
    else if (value === "last_90_days") { from = new Date(now); from.setDate(now.getDate() - 89); }
    else if (value === "last_12_months") { from = new Date(now); from.setFullYear(now.getFullYear() - 1); }
    else if (value === "ytd") { from = new Date(now.getFullYear(), 0, 1); }
    else if (value === "custom") {
        from = parse(customFrom);
        to = parse(customTo);
        if (from && to && from > to) [from, to] = [to, from];
    }
    if (!from && !to) return undefined;
    return {
        ...(from && { startDate: dayStart(from).toISOString() }),
        ...(to && { endDate: dayEnd(to).toISOString() }),
    };
}

/** Chart labels are React keys: make repeats unique without changing the first one. */
const uniqueKeys = (labels: string[]) => labels.map((label, i) => (labels.indexOf(label) === i ? label : `${label} ${i + 1}`));
const k$ = (v: number) => compact(toNumber(v));

export default function AnalyticsPage() {
    const location = useLocation();
    const demoMode = isDemoPath(location.pathname);
    const canExportAnalytics = useCanPerformAction("analytics", "export");
    const [activeTab, setActiveTab] = useState<AnalyticsTab>("overview");
    const [dateRange, setDateRange] = useState("last_12_months");
    const [customFrom, setCustomFrom] = useState("");
    const [customTo, setCustomTo] = useState("");
    const range = useMemo(() => analyticsRange(dateRange, customFrom, customTo), [dateRange, customFrom, customTo]);
    const { toast } = useToast();
    const [loading, setLoading] = useState(true);
    const [hideTarget, setHideTarget] = useState(false);
    const [activeSource, setActiveSource] = useState<number | null>(null);

    // Sample values belong to the demo only. Live pages start with empty data.
    const emptyKpiCards = useMemo(() => defaultKpiCards.map((card) => ({ ...card, value: "—", change: "" })), []);
    const [kpiCards, setKpiCards] = useState<KpiCard[]>(demoMode ? defaultKpiCards : emptyKpiCards);
    const [revenueData, setRevenueData] = useState<RevenueDataPoint[]>(demoMode ? defaultRevenueData : []);
    const [pipelineStages, setPipelineStages] = useState<PipelineStage[]>(demoMode ? defaultPipelineStages : []);
    const [topDeals, setTopDeals] = useState<TopDeal[]>(demoMode ? defaultTopDeals : []);
    const [teamPerformance, setTeamPerformance] = useState<TeamPerformance[]>(demoMode ? defaultTeamPerformance : []);
    const [leadSources, setLeadSources] = useState<LeadSource[]>(demoMode ? defaultLeadSources : []);
    const [activityMetrics, setActivityMetrics] = useState<ActivityMetric[]>(demoMode ? defaultActivityMetrics : []);
    const [forecastData, setForecastData] = useState<ForecastQuarter[]>(demoMode ? defaultForecastData : []);
    /** Deals won / lost in the period, from the shared deals-won definition (#119). */
    const [wonLost, setWonLost] = useState<{ won: number; lost: number } | null>(null);

    // Fetch from backend
    const fetchAnalytics = useCallback(async () => {
        if (demoMode) {
            setLoading(true);
            setKpiCards(defaultKpiCards.map((card, index) => ({
                ...card,
                value: ["$84.5K", "12", "28%", "$18.7K"][index],
                change: ["+28.6%", "+20%", "+6.4%", "+12.2%"][index],
            })));
            setRevenueData([
                { month: "Sep", revenue: 6400, target: 9000, deals: 1 }, { month: "Oct", revenue: 8500, target: 11000, deals: 2 },
                { month: "Nov", revenue: 12300, target: 14000, deals: 2 }, { month: "Dec", revenue: 9800, target: 12500, deals: 1 },
                { month: "Jan", revenue: 15100, target: 16000, deals: 3 }, { month: "Feb", revenue: 17500, target: 17600, deals: 3 },
                { month: "Mar", revenue: 12600, target: 17600, deals: 2 }, { month: "Apr", revenue: 9600, target: 17600, deals: 1 },
                { month: "May", revenue: 11900, target: 17600, deals: 2 }, { month: "Jun", revenue: 10500, target: 17600, deals: 2 },
                { month: "Jul", revenue: 14800, target: 17600, deals: 3 }, { month: "Aug", revenue: 16900, target: 17600, deals: 3 },
            ]);
            setPipelineStages([
                { name: "New Leads", count: 42, value: "$84.5K", conversion: 100, color: "hsl(var(--primary))", avgDays: 2 },
                { name: "Inspection", count: 18, value: "$62.4K", conversion: 43, color: "hsl(var(--info-ink))", avgDays: 4 },
                { name: "Estimate Sent", count: 11, value: "$54K", conversion: 26, color: "hsl(var(--warning-ink))", avgDays: 5 },
                { name: "Approved", count: 7, value: "$39K", conversion: 17, color: "hsl(var(--success-ink))", avgDays: 3 },
            ]);
            setLeadSources([
                { name: "Google Local Services", leads: 18, converted: 7, revenue: "$34K", color: "hsl(var(--primary))" },
                { name: "Customer Referral", leads: 12, converted: 5, revenue: "$26K", color: "hsl(var(--info-ink))" },
                { name: "Storm Campaign", leads: 8, converted: 3, revenue: "$18K", color: "hsl(var(--warning-ink))" },
                { name: "Website", leads: 4, converted: 2, revenue: "$9K", color: "hsl(var(--success-ink))" },
            ]);
            setActivityMetrics([
                { label: "Calls", today: 14, thisWeek: 52, thisMonth: 186, icon: MousePointerClick },
                { label: "Emails", today: 9, thisWeek: 41, thisMonth: 142, icon: Zap },
                { label: "Inspections", today: 3, thisWeek: 11, thisMonth: 38, icon: Eye },
            ]);
            setLoading(false);
            return;
        }
        try {
            setLoading(true);
            setKpiCards(emptyKpiCards);
            setRevenueData([]);
            setPipelineStages([]);
            setTopDeals([]);
            setTeamPerformance([]);
            setLeadSources([]);
            setActivityMetrics([]);
            setForecastData([]);
            setWonLost(null);
            const [kpis, , pipeline, leads, revTrend, overviewKpis, revTarget, actMetrics, teamPerf, topDealRows] = await Promise.allSettled([
                getDashboardKPIs(),       // 0: object { leads, clients, revenue, ... }
                getRevenueReport(),       // 1: object { total, thisMonth, lastMonth, outstanding, growth }
                getPipelineHealth(range), // 2: object { total, stages: [...] }
                getLeadSourcesReport(range), // 3: array of { sourceId, sourceName, count }
                getRevenueTrend(),        // 4: array of { month, revenue }
                getOverviewKPIs(range),   // 5: object { totalRevenue, dealsWon, dealsLost, conversionRate, avgDealSize, ... }
                getRevenueVsTarget(),     // 6: array of { month, revenue, target, deals }
                getActivityMetricsApi(),  // 7: array of { label, icon, today, thisWeek, thisMonth }
                getTeamPerformanceApi(range), // 8: array of team members
                getTopDeals(10),          // 9: largest open jobs by contract value
            ]);

            const fmt = (v: number) => v >= 1000000 ? `$${(v/1000000).toFixed(1)}M` : v >= 1000 ? `$${(v/1000).toFixed(0)}K` : `$${v}`;

            // ─── KPI Cards ──────────────────────────────────────────────
            // Build from overviewKPIs (project-based) + dashboard KPIs
            if (overviewKpis.status === 'fulfilled' && overviewKpis.value) {
                const ok = overviewKpis.value as any;
                const dashData = kpis.status === 'fulfilled' ? kpis.value as any : null;
                const revenueGrowth = dashData?.revenue?.growth ?? 0;
                setWonLost({ won: Number(ok.dealsWon) || 0, lost: Number(ok.dealsLost) || 0 });

                setKpiCards(emptyKpiCards.map((card, i) => {
                    if (i === 0) return { ...card, value: fmt(ok.totalRevenue || 0), change: `${revenueGrowth >= 0 ? '+' : ''}${revenueGrowth}%`, trend: revenueGrowth >= 0 ? 'up' as const : 'down' as const };
                    if (i === 1) return { ...card, value: String(ok.dealsWon || 0), note: `${fmt(ok.dealsWonValue || 0)} · won or signed in this period` };
                    if (i === 2) return { ...card, value: `${ok.conversionRate || 0}%` };
                    if (i === 3) return { ...card, value: fmt(ok.avgDealSize || 0) };
                    return card;
                }));
            } else if (kpis.status === 'fulfilled' && kpis.value) {
                // Fallback: use dashboard KPIs
                const d = kpis.value as any;
                setKpiCards(emptyKpiCards.map((card, i) => {
                    if (i === 0) return { ...card, value: fmt(d.revenue?.total || 0), change: `${(d.revenue?.growth ?? 0) >= 0 ? '+' : ''}${d.revenue?.growth ?? 0}%`, trend: (d.revenue?.growth ?? 0) >= 0 ? 'up' as const : 'down' as const };
                    if (i === 1) return { ...card, value: String(d.leads?.converted || 0) };
                    if (i === 2) return { ...card, value: `${d.leads?.conversionRate || 0}%` };
                    if (i === 3) return { ...card, value: fmt(d.projects?.total || 0) };
                    return card;
                }));
            }

            // ─── Revenue Trend Data ─────────────────────────────────────
            if (revTarget.status === 'fulfilled' && Array.isArray(revTarget.value) && revTarget.value.length) {
                setRevenueData(revTarget.value.map((d: any) => ({
                    month: d.month || '',
                    revenue: Number(d.revenue) || 0,
                    target: Number(d.target) || 0,
                    deals: Number(d.deals) || 0,
                })));
            } else if (revTrend.status === 'fulfilled' && Array.isArray(revTrend.value) && revTrend.value.length) {
                setRevenueData(revTrend.value.map((d: any) => ({
                    month: d.month || '',
                    revenue: Number(d.revenue) || 0,
                    target: 0,
                    deals: 0,
                })));
            }

            // ─── Pipeline Stages ────────────────────────────────────────
            if (pipeline.status === 'fulfilled' && pipeline.value) {
                const pData = pipeline.value as any;
                const stages = Array.isArray(pData) ? pData : pData?.stages;
                if (Array.isArray(stages) && stages.length) {
                    const stageColors: Record<string, string> = {
                        NEW: 'var(--muted)', CONTACTED: 'var(--accent)', QUALIFIED: 'var(--accent)',
                        PROPOSAL: 'var(--pink)', NEGOTIATION: 'var(--amber)',
                        WON: 'var(--green)', LOST: 'var(--red)',
                    };
                    const stageNames: Record<string, string> = {
                        NEW: 'Leads', CONTACTED: 'Contacted', QUALIFIED: 'Qualified',
                        PROPOSAL: 'Proposal', NEGOTIATION: 'Negotiation',
                        WON: 'Closed Won', LOST: 'Closed Lost',
                    };
                    const total = stages.reduce((s: number, st: any) => s + (st.count || 0), 0);
                    setPipelineStages(stages.map((s: any) => ({
                        name: stageNames[s.status] || s.status || s.name || 'Unknown',
                        count: s.count || 0,
                        value: fmt(s.value || 0),
                        conversion: s.percentage ?? (total > 0 ? Math.round((s.count / total) * 100) : 0),
                        color: stageColors[s.status] || s.color || 'var(--muted)',
                        avgDays: s.avgDays || 0,
                    })));
                }
            }

            // ─── Lead Sources ───────────────────────────────────────────
            if (leads.status === 'fulfilled') {
                const srcData = leads.value as any;
                const srcArr = Array.isArray(srcData) ? srcData : srcData?.bySource || [];
                if (srcArr.length) {
                    setLeadSources(srcArr.map((s: any, i: number) => ({
                        name: s.sourceName || s.source || s.name || 'Unknown',
                        leads: s.count || s.leads || 0,
                        converted: s.converted || 0,
                        // Money received from this source's jobs in the period.
                        revenue: typeof s.revenue === 'number' ? fmt(s.revenue) : (s.revenue || '—'),
                        color: `var(--c${(i % 6) + 1})`,
                    })));
                }
            }

            // ─── Top Deals (largest open jobs) ──────────────────────────
            if (topDealRows.status === 'fulfilled' && Array.isArray(topDealRows.value)) {
                setTopDeals((topDealRows.value as any[]).map((d) => ({
                    id: String(d.id),
                    name: d.name || 'Untitled job',
                    company: d.company || '—',
                    value: fmt(Number(d.value) || 0),
                    stage: d.stage || '—',
                    probability: Number(d.probability) || 0,
                    owner: d.owner || '—',
                    closeDate: d.closeDate ? new Date(d.closeDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—',
                })));
            }

            // ─── Activity Metrics ───────────────────────────────────────
            if (actMetrics.status === 'fulfilled' && Array.isArray(actMetrics.value) && actMetrics.value.length) {
                const iconMap: Record<string, LucideIcon> = {
                    Mail: Zap, CheckSquare: Clock, FileText: Eye,
                    Calendar: Clock, PhoneCall: MousePointerClick,
                };
                setActivityMetrics(actMetrics.value.map((m: any) => ({
                    label: m.label || 'Unknown',
                    today: m.today || 0,
                    thisWeek: m.thisWeek || 0,
                    thisMonth: m.thisMonth || 0,
                    icon: iconMap[m.icon] || Zap,
                })));
            }

            // ─── Team Performance ───────────────────────────────────────
            if (teamPerf.status === 'fulfilled' && Array.isArray(teamPerf.value) && teamPerf.value.length) {
                setTeamPerformance(teamPerf.value.map((t: any) => ({
                    id: t.id || '',
                    name: t.name || 'Unknown',
                    avatar: t.avatar || '??',
                    dealsWon: t.dealsWon || 0,
                    dealsClosed: t.dealsClosed || 0,
                    revenue: typeof t.revenue === 'string' ? t.revenue : fmt(t.revenueRaw || t.revenue || 0),
                    quota: t.quota || 0,
                    activities: t.activities || 0,
                    winRate: t.winRate || 0,
                })));
            }

            // ─── Forecast (derived from revenue data) ───────────────────
            if (revTarget.status === 'fulfilled' && Array.isArray(revTarget.value) && revTarget.value.length) {
                const months = revTarget.value as any[];
                const quarterLabels = ['Q1', 'Q2', 'Q3', 'Q4'];
                const year = new Date().getFullYear();
                const quarters: ForecastQuarter[] = quarterLabels.map((q, qi) => {
                    const qMonths = months.filter((_: any, idx: number) => Math.floor(idx / 3) === qi);
                    const rev = qMonths.reduce((s: number, m: any) => s + (Number(m.revenue) || 0), 0);
                    const tgt = qMonths.reduce((s: number, m: any) => s + (Number(m.target) || 0), 0);
                    return {
                        quarter: `${q} ${year}`,
                        committed: Math.round(rev),
                        // No forecast model exists: best case and pipeline
                        // are not invented from multipliers of other figures.
                        bestCase: 0,
                        pipeline: 0,
                        target: Math.round(tgt),
                    };
                });
                setForecastData(quarters);
            }
        } catch (err) {
            console.error('Analytics fetch failed', err);
        } finally {
            setLoading(false);
        }
    }, [range, demoMode, emptyKpiCards]);

    useEffect(() => { fetchAnalytics(); }, [fetchAnalytics]);

    const handleExport = (type: string) => {
        if (!canExportAnalytics) {
            toast({ title: "Permission denied", description: "You do not have permission to export analytics.", variant: "destructive" });
            return;
        }
        const rows: Array<Array<string | number>> = [["Section", "Name", "Value", "Detail"]];
        const include = (section: string) => type === "analytics" || type === section;
        if (include("revenue") || include("revenue-trend")) {
            revenueData.forEach((point) => rows.push(["Revenue (paid)", point.month, point.revenue, `Target: ${point.target}; Deals: ${point.deals}`]));
        }
        if (include("pipeline")) {
            pipelineStages.forEach((stage) => rows.push(["Pipeline", stage.name, stage.count, `Value: ${stage.value}; Conversion: ${stage.conversion}%`]));
        }
        if (include("lead-sources")) {
            leadSources.forEach((source) => rows.push(["Lead Sources", source.name, source.leads, `Converted: ${source.converted}; Revenue: ${source.revenue}`]));
        }
        if (include("top-deals")) {
            topDeals.forEach((deal) => rows.push(["Top Deals", deal.name, deal.value, `Company: ${deal.company}; Stage: ${deal.stage}`]));
        }
        if (include("team-performance")) {
            teamPerformance.forEach((member) => rows.push(["Team Performance", member.name, member.revenue, `Deals won: ${member.dealsWon}; Win rate: ${member.winRate}%`]));
        }
        if (include("forecast")) {
            forecastData.forEach((quarter) => rows.push(["Forecast", quarter.quarter, quarter.committed, `Target: ${quarter.target}`]));
        }
        if (include("analytics")) {
            kpiCards.forEach((card) => rows.push(["Overview", card.label, card.value, card.change]));
            activityMetrics.forEach((metric) => rows.push(["Activity", metric.label, metric.thisMonth, `Today: ${metric.today}; This week: ${metric.thisWeek}`]));
        }
        if (rows.length === 1) {
            toast({ title: "No data to export", description: "There are no report rows for this selection." });
            return;
        }
        const quote = (value: string | number) => {
            const text = String(value);
            const safe = typeof value === "string" && /^\s*[=+\-@]/.test(text) ? `'${text}` : text;
            return `"${safe.replace(/"/g, '""')}"`;
        };
        const blob = new Blob([rows.map((row) => row.map(quote).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `analytics-${type}-${localDateStamp()}.csv`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        toast({ title: "Report downloaded", description: `Saved ${rows.length - 1} ${type} rows as CSV.` });
    };

    const handleRefresh = () => {
        fetchAnalytics();
        toast({ title: "Data Refreshed", description: "Analytics data has been updated." });
    };

    const handleShare = async () => {
        try {
            await navigator.clipboard.writeText(window.location.href);
            toast({ title: "Share link copied", description: "The analytics page link is on your clipboard." });
        } catch {
            toast({ title: "Could not copy link", description: "Copy the address from your browser instead.", variant: "destructive" });
        }
    };

    const handlePrint = () => {
        toast({ title: "Preparing Print", description: "Opening print preview…" });
        window.print();
    };

    // ============================================
    // DERIVED (only from the loaded data)
    // ============================================

    const monthLabels = uniqueKeys(revenueData.map((d) => d.month || "—"));
    const revenueValues = revenueData.map((d) => toNumber(d.revenue));
    const targetValues = revenueData.map((d) => toNumber(d.target));
    const hasTarget = targetValues.some((v) => v > 0);
    const revenueTotal = revenueValues.reduce((s, v) => s + v, 0);
    const targetTotal = targetValues.reduce((s, v) => s + v, 0);
    const jobsTotal = revenueData.reduce((s, d) => s + toNumber(d.deals), 0);
    const bestMonth = revenueData.length ? revenueData.reduce((best, d) => (d.revenue > best.revenue ? d : best)).month : "—";
    const revSeries = [
        { name: "Revenue (paid)", values: revenueValues, color: "var(--accent)", fill: true },
        ...(hasTarget && !hideTarget ? [{ name: "Target", values: targetValues, color: "var(--green)", dashed: true }] : []),
    ];
    const totalLeads = leadSources.reduce((s, l) => s + l.leads, 0);
    const totalConverted = leadSources.reduce((s, l) => s + l.converted, 0);

    const funnelData = pipelineStages.map((stage) => ({ label: stage.name, v: toNumber(stage.count), rate: toNumber(stage.conversion), note: stage.value }));
    // The biggest step-to-step drop between consecutive stages (open stages only).
    const drop = useMemo(() => {
        const open = pipelineStages.filter((s) => !/lost/i.test(s.name));
        let worst: { from: string; to: string; rate: number } | null = null;
        for (let i = 1; i < open.length; i++) {
            const prev = toNumber(open[i - 1].count);
            if (prev <= 0) continue;
            const rate = toNumber(open[i].count) / prev;
            if (rate < 1 && (!worst || rate < worst.rate)) worst = { from: open[i - 1].name, to: open[i].name, rate };
        }
        return worst;
    }, [pipelineStages]);

    const winLoss = useMemo(() => {
        // Won/lost come from the shared deals-won figure (same as the Deals
        // Won card and Reports); open = leads still in an open stage.
        const stageWon = pipelineStages.find(s => s.name === 'Closed Won')?.count || 0;
        const stageLost = pipelineStages.find(s => s.name === 'Closed Lost')?.count || 0;
        const openCount = Math.max(0, pipelineStages.reduce((s, st) => s + st.count, 0) - stageWon - stageLost);
        const wonCount = wonLost ? wonLost.won : stageWon;
        const lostCount = wonLost ? wonLost.lost : stageLost;
        const totalPipeline = wonCount + lostCount + openCount || 1;
        // Win/loss rate = won (lost) ÷ decided deals, the same basis as Reports.
        const decided = wonCount + lostCount || 1;
        const winPct = Math.round((wonCount / decided) * 1000) / 10;
        const lossPct = Math.round((lostCount / decided) * 1000) / 10;
        const openPct = Math.round((openCount / totalPipeline) * 1000) / 10;
        return { totalPipeline, wonCount, lostCount, openCount, winPct, lossPct, openPct };
    }, [pipelineStages, wonLost]);

    const forecastInsights = forecastData
        .filter((q) => q.target > 0)
        .map((q) => {
            const attainment = Math.round((q.committed / q.target) * 100);
            const gap = q.target - q.committed;
            return {
                key: q.quarter,
                tone: attainment < 60 ? ("warn" as const) : undefined,
                text: gap > 0
                    ? `${q.quarter} is at ${attainment}% of target — ${k$(q.committed)} committed against ${k$(q.target)}, a ${k$(gap)} gap.`
                    : `${q.quarter} reached ${attainment}% of target with ${k$(q.committed)} committed.`,
            };
        });

    const exportBtn = (type: string) => (
        <button type="button" className="link-btn" onClick={() => handleExport(type)} disabled={!canExportAnalytics}>
            <Icon name="download" size={15} /> Export
        </button>
    );

    // ============================================
    // SECTION BODIES
    // ============================================

    const revenueCard = (
        <Card className="an-rev" d={320}>
            <CardHead title="Revenue (paid) vs Target" sub="Payments received each month against targets">
                <div className="legend">
                    <span><i className="sw" style={{ background: "var(--accent)" }} /> Revenue</span>
                    {hasTarget ? (
                        <button type="button" className={hideTarget ? "off" : ""} onClick={() => setHideTarget((h) => !h)} aria-pressed={!hideTarget}>
                            <i className="sw dash" style={{ color: "var(--green)" }} /> Target
                        </button>
                    ) : null}
                </div>
                {exportBtn("revenue")}
            </CardHead>
            {revenueData.length ? (
                <>
                    <div className="an-rev-sum rv" style={{ "--i": 1 } as CSSProperties}>
                        <div><small>Total</small><strong>{k$(revenueTotal)}</strong></div>
                        <div>
                            <small>Target hit</small>
                            <strong className={targetTotal > 0 && revenueTotal >= targetTotal ? "good" : ""}>
                                {targetTotal > 0 ? `${Math.round((revenueTotal / targetTotal) * 100)}%` : "—"}
                            </strong>
                        </div>
                        <div><small>Best month</small><strong>{bestMonth}</strong></div>
                        <div><small>Jobs closed</small><strong>{jobsTotal.toLocaleString("en-US")}</strong></div>
                    </div>
                    <div className="rv" style={{ "--i": 2 } as CSSProperties}>
                        {revenueData.length > 1 ? (
                            <AreaChart key={`rev-${hideTarget}`} labels={monthLabels} series={revSeries} height={260} format={k$} />
                        ) : (
                            <Bars data={revenueData.map((d, i) => ({ label: monthLabels[i], v: toNumber(d.revenue) }))} height={260} format={k$} />
                        )}
                    </div>
                </>
            ) : (
                <div className="an-chart-empty">
                    <Empty icon="dollar" title={loading ? "Loading revenue…" : "No revenue yet"} body={loading ? undefined : "Completed roofing jobs chart here month by month."} />
                </div>
            )}
        </Card>
    );

    const funnelCard = (title: string, sub: string, d: number, action: ReactNode) => (
        <Card className="an-funnel" d={d}>
            <CardHead title={title} sub={sub}>{action}</CardHead>
            {funnelData.length ? (
                <SafeFunnel data={funnelData} />
            ) : (
                <div className="an-chart-empty">
                    <Empty icon="board" title="No pipeline data yet" body="Leads move through inspection, estimate and approval stages here." />
                </div>
            )}
            {drop ? (
                <AnNote>
                    Biggest drop-off: <b>{drop.from} → {drop.to}</b> ({Math.round(drop.rate * 1000) / 10}% carry through).
                </AnNote>
            ) : null}
        </Card>
    );

    const overviewSection = (
        <>
            <div className="an-kpis">
                {kpiCards.map((kpi, i) => (
                    <AnKpi
                        key={kpi.label}
                        label={kpi.label}
                        display={kpi.value}
                        icon={KPI_LOOK[i % KPI_LOOK.length].icon}
                        color={KPI_LOOK[i % KPI_LOOK.length].color}
                        badge={<TrendChip change={kpi.change} trend={kpi.trend} />}
                        note={kpi.note ?? (kpi.change ? `${KPI_LOOK[i % KPI_LOOK.length].note} · vs last period` : KPI_LOOK[i % KPI_LOOK.length].note)}
                        d={140 + i * 80}
                    />
                ))}
            </div>

            <div className="an-row r1">
                {revenueCard}
                {funnelCard(
                    "Sales Pipeline Overview",
                    "Jobs across pipeline stages",
                    400,
                    <button type="button" className="link-btn" onClick={() => setActiveTab("pipeline")}>
                        View Pipeline Details <Icon name="arrowRight" size={14} />
                    </button>,
                )}
            </div>

            <div className="an-row r2">
                <Card className="an-ind" d={480}>
                    <CardHead title="Lead Sources" sub={`${totalLeads.toLocaleString("en-US")} leads · ${totalConverted.toLocaleString("en-US")} converted`}>
                        {exportBtn("lead-sources")}
                    </CardHead>
                    {leadSources.length ? (
                        <DonutLegend
                            items={leadSources.map((src) => ({ name: src.name, v: toNumber(src.leads) }))}
                            active={activeSource}
                            onActive={setActiveSource}
                            centerLabel="Leads"
                            centerNote={`${totalConverted.toLocaleString("en-US")} converted`}
                            format={(v) => Math.round(v).toLocaleString("en-US")}
                        />
                    ) : (
                        <div className="an-chart-empty">
                            <Empty icon="target" title="No lead sources yet" body="Referrals, storm campaigns and local ads appear here once leads come in." />
                        </div>
                    )}
                </Card>
                <TableCard
                    title="Close Rate by Lead Source"
                    sub="Converted leads ÷ leads from each source"
                    d={560}
                    columns={[{ label: "Source" }, { label: "Leads", num: true }, { label: "Converted", num: true }, { label: "Close rate" }, { label: "Revenue", num: true, hide: true }]}
                    rows={leadSources.map((src) => {
                        const rate = src.leads > 0 ? (src.converted / src.leads) * 100 : 0;
                        return {
                            key: src.name,
                            cells: [
                                src.name,
                                src.leads.toLocaleString("en-US"),
                                src.converted.toLocaleString("en-US"),
                                <span className="lb-att"><Progress value={rate} color={ringColor(rate / 100)} thin /><b>{src.leads > 0 ? `${Math.round(rate)}%` : "—"}</b></span>,
                                src.revenue,
                            ],
                        };
                    })}
                    empty="No lead sources yet."
                />
            </div>

            <div className="an-row half">
                <Card className="an-lb" d={640}>
                    <CardHead title="Top Performing Reps" sub="Ranked by revenue generated">
                        <button type="button" className="link-btn" onClick={() => setActiveTab("team")}>
                            View All <Icon name="arrowRight" size={14} />
                        </button>
                    </CardHead>
                    <Leaderboard
                        rows={teamPerformance.slice(0, 4).map((member) => ({ id: member.id, name: member.name, value: member.revenue, rate: toNumber(member.winRate) }))}
                    />
                </Card>
                <TableCard
                    title="Activity Metrics"
                    sub="Calls, emails and inspections logged by the team"
                    d={720}
                    head={
                        <button type="button" className="link-btn" onClick={handleRefresh}>
                            <Icon name="refresh" size={15} /> Refresh
                        </button>
                    }
                    columns={[{ label: "Activity" }, { label: "Today", num: true }, { label: "This Week", num: true }, { label: "This Month", num: true }]}
                    rows={activityMetrics.map((m) => ({
                        key: m.label,
                        cells: [
                            <span className="an-act"><Icon name={activityIcon(m.label)} size={15} /> {m.label}</span>,
                            m.today.toLocaleString("en-US"),
                            m.thisWeek.toLocaleString("en-US"),
                            m.thisMonth.toLocaleString("en-US"),
                        ],
                    }))}
                    empty="Logged calls, emails and inspections appear here."
                />
            </div>
        </>
    );

    const salesSection = (
        <>
            <Card d={140}>
                <CardHead title="Monthly Revenue Trend" sub="Revenue growth over the past 12 months">
                    {exportBtn("revenue-trend")}
                </CardHead>
                {revenueData.length ? (
                    <div className="rv" style={{ "--i": 1 } as CSSProperties}>
                        <Bars data={revenueData.map((d, i) => ({ label: monthLabels[i], v: toNumber(d.revenue) }))} height={240} format={k$} />
                    </div>
                ) : (
                    <div className="an-chart-empty"><Empty icon="chart" title="No revenue yet" /></div>
                )}
            </Card>

            <div className="an-row half">
                <Card d={220}>
                    <CardHead title="Deals Closed by Month" sub="Roofing jobs closed each month" />
                    {revenueData.some((d) => d.deals > 0) ? (
                        <div className="rv" style={{ "--i": 1 } as CSSProperties}>
                            <Bars data={revenueData.map((d, i) => ({ label: monthLabels[i], v: toNumber(d.deals) }))} height={240} color="var(--green)" format={(v: number) => `${Math.round(v)} jobs`} />
                        </div>
                    ) : (
                        <div className="an-chart-empty"><Empty icon="briefcase" title="No closed jobs yet" /></div>
                    )}
                </Card>
                <Card d={300}>
                    <CardHead title="Win/Loss Analysis" sub={`Deals won ${winLoss.wonCount} · lost ${winLoss.lostCount} in this period · ${winLoss.openCount} open leads`} />
                    <div className="an-split">
                        {[
                            { label: "Win Rate", value: winLoss.winPct, desc: "Won vs won + lost", color: "var(--green)" },
                            { label: "Loss Rate", value: winLoss.lossPct, desc: "Lost vs won + lost", color: "var(--red)" },
                            { label: "Still Open", value: winLoss.openPct, desc: "Open share of all deals", color: "var(--amber)" },
                        ].map((item, i) => (
                            <div key={item.label} className="an-split-row rv" style={{ "--i": i + 1, "--sc": item.color } as CSSProperties}>
                                <div>
                                    <span>{item.label}<small>{item.desc}</small></span>
                                    <b>{pipelineStages.length ? `${item.value}%` : "—"}</b>
                                </div>
                                <Progress value={pipelineStages.length ? item.value : 0} color={item.color} />
                            </div>
                        ))}
                    </div>
                    <AnNote>
                        <strong>AI Insight:</strong>
                        {winLoss.wonCount > 0
                            ? ` Win rate is ${winLoss.winPct}% with ${winLoss.wonCount} deal${winLoss.wonCount !== 1 ? 's' : ''} won out of ${winLoss.wonCount + winLoss.lostCount} decided. ${winLoss.openCount > 0 ? `${winLoss.openCount} deal${winLoss.openCount !== 1 ? 's' : ''} still in progress.` : ''}`
                            : ' No completed deals yet. Focus on moving leads through the pipeline to close your first deal.'}
                    </AnNote>
                </Card>
            </div>

            <TableCard
                title="Top Deals in Pipeline"
                sub="Largest open roofing jobs"
                d={380}
                head={exportBtn("top-deals")}
                columns={[{ label: "Deal" }, { label: "Company", hide: true }, { label: "Value", num: true }, { label: "Stage" }, { label: "Probability" }, { label: "Owner", hide: true }, { label: "Close Date" }]}
                rows={topDeals.map((deal) => ({
                    key: deal.id,
                    cells: [
                        deal.name,
                        <span className="muted">{deal.company}</span>,
                        deal.value,
                        <span className={cx("chip sm", deal.stage === "Negotiation" ? "amber" : "accent")}>{deal.stage}</span>,
                        <span className="lb-att"><Progress value={deal.probability} color="var(--green)" thin /><b>{deal.probability}%</b></span>,
                        <span className="muted">{deal.owner}</span>,
                        <span className="muted">{deal.closeDate}</span>,
                    ],
                }))}
                empty="Open jobs with a value appear here."
            />
        </>
    );

    const pipelineSection = (
        <>
            {funnelCard("Pipeline Funnel", "Leads created in this period, by their current stage", 140, exportBtn("pipeline"))}
            {pipelineStages.length ? (
                <div className="an-tiles">
                    {pipelineStages.map((stage, i) => (
                        <Card key={stage.name} className="an-tile" d={220 + i * 60} style={{ "--tc": stage.color } as CSSProperties}>
                            <div className="an-tile-head">
                                <i className="an-tile-dot" />
                                <strong>{stage.name}</strong>
                            </div>
                            <div className="an-tile-stats">
                                <div><small>Deals</small><b>{stage.count}</b></div>
                                <div><small>Value</small><b>{stage.value}</b></div>
                                <div><small>Conversion</small><b>{stage.conversion}%</b></div>
                                <div><small>Avg Days</small><b>{stage.avgDays}d</b></div>
                            </div>
                        </Card>
                    ))}
                </div>
            ) : null}
        </>
    );

    const teamSection = (
        <>
            <Card className="an-lb" d={140}>
                <CardHead title="Team Leaderboard" sub="Performance ranking by revenue generated">
                    {exportBtn("team-performance")}
                </CardHead>
                <Leaderboard
                    rows={teamPerformance.map((member) => ({
                        id: member.id,
                        name: member.name,
                        value: member.revenue,
                        rate: toNumber(member.winRate),
                        cells: [`${member.dealsWon}/${member.dealsClosed}`, member.quota ? `${member.quota}%` : "—", member.activities.toLocaleString("en-US")],
                    }))}
                    extra={[{ label: "Deals Won" }, { label: "Quota %", hide: true }, { label: "Activities", hide: true }]}
                />
            </Card>
            {teamPerformance.length ? (
                <div className="an-tiles">
                    {teamPerformance.map((member, i) => {
                        const quota = toNumber(member.quota);
                        const color = quota >= 100 ? "var(--green)" : quota >= 75 ? "var(--amber)" : "var(--red)";
                        return (
                            <Card key={member.id || member.name} className="an-tile" d={220 + i * 60}>
                                <div className="an-tile-head">
                                    <Avatar name={member.name} hue={hueOf(member.name)} size={40} />
                                    <div style={{ minWidth: 0, flex: 1 }}>
                                        <strong>{member.name}</strong>
                                        <small>{member.revenue} revenue</small>
                                    </div>
                                    {quota > 0 ? (
                                        <Ring value={Math.min(quota, 100) / 100} size={44} stroke={5} color={color} delay={i * 60}>
                                            <b style={{ fontSize: 11 }}>{quota}%</b>
                                        </Ring>
                                    ) : null}
                                </div>
                                {quota > 0 ? (
                                    <div className="an-split-row" style={{ "--sc": color } as CSSProperties}>
                                        <div><span>Quota Attainment</span><b>{quota}%</b></div>
                                        <Progress value={Math.min(quota, 100)} color={color} thin />
                                    </div>
                                ) : null}
                                <div className="an-tile-foot">
                                    <span>Win Rate: <b>{member.winRate}%</b></span>
                                    <span>Activities: <b>{member.activities}</b></span>
                                </div>
                            </Card>
                        );
                    })}
                </div>
            ) : null}
        </>
    );

    const forecastSection = (
        <>
            <TableCard
                title="Revenue Forecast"
                sub="Quarterly revenue projections by confidence level"
                d={140}
                head={exportBtn("forecast")}
                columns={[{ label: "Quarter" }, { label: "Target", num: true }, { label: "Committed", num: true }, { label: "Attainment" }]}
                rows={forecastData.map((q) => {
                    const attainment = q.target > 0 ? Math.round((q.committed / q.target) * 100) : null;
                    const color = attainment == null ? "var(--muted)" : attainment >= 90 ? "var(--green)" : attainment >= 60 ? "var(--amber)" : "var(--red)";
                    return {
                        key: q.quarter,
                        cells: [
                            q.quarter,
                            k$(q.target),
                            <span style={{ color: "var(--green)" }}>{k$(q.committed)}</span>,
                            <span className="lb-att"><Progress value={Math.min(attainment ?? 0, 100)} color={color} thin /><b>{attainment == null ? "—" : `${attainment}%`}</b></span>,
                        ],
                    };
                })}
                empty="Forecasts appear once monthly revenue and targets are recorded."
            />

            <Card d={220}>
                <CardHead title="Quarterly Forecast Breakdown" sub="Committed revenue and target by quarter">
                    <div className="legend">
                        <span><i className="sw" style={{ background: "var(--green)" }} /> Committed</span>
                        <span><i className="sw dash" style={{ color: "var(--muted)" }} /> Target</span>
                    </div>
                </CardHead>
                {forecastData.length > 1 ? (
                    <AreaChart
                        labels={forecastData.map((q) => q.quarter)}
                        series={[
                            { name: "Committed", values: forecastData.map((q) => q.committed), color: "var(--green)", fill: true },
                            { name: "Target", values: forecastData.map((q) => q.target), color: "var(--muted)", dashed: true },
                        ]}
                        height={240}
                        format={k$}
                    />
                ) : (
                    <div className="an-chart-empty"><Empty icon="trend" title="No forecast data yet" /></div>
                )}
            </Card>

            <Card d={300}>
                <CardHead title="AI Forecast Insights" sub="Read from the quarterly figures above" />
                <div className="an-notes">
                    {forecastInsights.length ? (
                        forecastInsights.map((item) => (
                            <AnNote key={item.key} tone={item.tone} icon={item.tone === "warn" ? "flag" : "sparkle"}>{item.text}</AnNote>
                        ))
                    ) : (
                        <AnNote>Forecast insights appear once monthly revenue targets are recorded.</AnNote>
                    )}
                </div>
            </Card>
        </>
    );

    const bodies: Record<AnalyticsTab, ReactNode> = {
        overview: overviewSection,
        sales: salesSection,
        pipeline: pipelineSection,
        team: teamSection,
        forecasting: forecastSection,
    };

    // ============================================
    // RENDER
    // ============================================

    return (
        <div className="pl-tpl" data-testid="analytics-page">
            <div className="analytics">
                <PageHead title="Analytics" eyebrow="Insights" sub="Trends across leads, jobs, estimates and revenue.">
                    <Select value={dateRange} options={DATE_RANGES} onChange={setDateRange} icon="calendar" label="Date range" align="end" />
                    <button type="button" className="icon-btn" onClick={handleRefresh} aria-label="Refresh" data-tip="Refresh" title="Refresh">
                        <Icon name="refresh" size={18} className={loading ? "spin" : ""} />
                    </button>
                    <button type="button" className="icon-btn" onClick={handleShare} aria-label="Share" data-tip="Share" title="Share">
                        <Icon name="share" size={18} />
                    </button>
                    <button type="button" className="icon-btn" onClick={handlePrint} aria-label="Print" data-tip="Print" title="Print">
                        <Icon name="file" size={18} />
                    </button>
                    <button type="button" className="btn outline" onClick={() => handleExport("analytics")} disabled={!canExportAnalytics}>
                        <Icon name="download" size={17} /> Export
                    </button>
                </PageHead>

                {dateRange === "custom" ? (
                    <Card className="an-range-card" d={60}>
                        <div className="an-range form">
                            <label className="field">
                                <span className="field-label">From</span>
                                <input type="date" className="input" value={customFrom} max={customTo || undefined} onChange={(e) => setCustomFrom(e.target.value)} aria-label="From date" />
                            </label>
                            <label className="field">
                                <span className="field-label">To</span>
                                <input type="date" className="input" value={customTo} min={customFrom || undefined} onChange={(e) => setCustomTo(e.target.value)} aria-label="To date" />
                            </label>
                        </div>
                    </Card>
                ) : null}

                <div className="toolbar an-tabs rv" style={{ "--i": 0 } as CSSProperties}>
                    <Segmented
                        items={analyticsTabs.map((tab) => ({ value: tab.id, label: tab.label, icon: TAB_ICONS[tab.id] }))}
                        value={activeTab}
                        onChange={(value: AnalyticsTab) => setActiveTab(value)}
                        label="Analytics section"
                    />
                    <Link to={demoMode ? "/demo/analytics/sales-permissions" : "/analytics/sales-permissions"} className="link-btn">
                        <Icon name="shield" size={15} /> Sales &amp; Permissions
                    </Link>
                </div>

                {bodies[activeTab]}
            </div>
        </div>
    );
}
