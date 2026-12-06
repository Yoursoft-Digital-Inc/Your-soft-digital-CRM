import { useState, useMemo, useEffect, useCallback } from "react";
// import { Sidebar } from "@/components/Sidebar"; // Removed: global sidebar in App.tsx
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { useCanPerformAction } from "@/hooks/usePermissionAccess";
import {
    Download, Filter, CalendarDays, RefreshCw, ChevronDown,
    ArrowUpRight, ArrowDownRight, TrendingUp, BarChart3,
    Info, Maximize2, Share2, Printer, Loader2, ShieldCheck,
    Clock, Zap, Eye, MousePointerClick,
    type LucideIcon,
} from "lucide-react";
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
    getLeadsReport,
    getRevenueTrend,
    getBookingStats,
    getDashboardKPIs,
    getOverviewKPIs,
    getRevenueVsTarget,
    getActivityMetricsApi,
    getTeamPerformanceApi,
} from "@/features/analytics";
import { Link, useLocation } from "react-router-dom";
import { isDemoPath } from "@/features/demo/DemoContext";
import {
    Area,
    AreaChart,
    CartesianGrid,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";

export default function AnalyticsPage() {
    const location = useLocation();
    const demoMode = isDemoPath(location.pathname);
    const canExportAnalytics = useCanPerformAction("analytics", "export");
    const [activeTab, setActiveTab] = useState<AnalyticsTab>("overview");
    const [dateRange, setDateRange] = useState("last_12_months");
    const { toast } = useToast();
    const [loading, setLoading] = useState(true);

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
            const [kpis, revenue, pipeline, leads, revTrend, overviewKpis, revTarget, actMetrics, teamPerf] = await Promise.allSettled([
                getDashboardKPIs(),       // 0: object { leads, clients, revenue, ... }
                getRevenueReport(),       // 1: object { total, thisMonth, lastMonth, outstanding, growth }
                getPipelineHealth(),      // 2: object { total, stages: [...] }
                getLeadSourcesReport(),   // 3: array of { sourceId, sourceName, count }
                getRevenueTrend(),        // 4: array of { month, revenue }
                getOverviewKPIs(),        // 5: object { totalRevenue, dealsWon, dealsLost, conversionRate, avgDealSize, ... }
                getRevenueVsTarget(),     // 6: array of { month, revenue, target, deals }
                getActivityMetricsApi(),  // 7: array of { label, icon, today, thisWeek, thisMonth }
                getTeamPerformanceApi(),  // 8: array of team members
            ]);

            const fmt = (v: number) => v >= 1000000 ? `$${(v/1000000).toFixed(1)}M` : v >= 1000 ? `$${(v/1000).toFixed(0)}K` : `$${v}`;

            // ─── KPI Cards ──────────────────────────────────────────────
            // Build from overviewKPIs (project-based) + dashboard KPIs
            if (overviewKpis.status === 'fulfilled' && overviewKpis.value) {
                const ok = overviewKpis.value as any;
                const dashData = kpis.status === 'fulfilled' ? kpis.value as any : null;
                const revenueGrowth = dashData?.revenue?.growth ?? 0;

                setKpiCards(emptyKpiCards.map((card, i) => {
                    if (i === 0) return { ...card, value: fmt(ok.totalRevenue || 0), change: `${revenueGrowth >= 0 ? '+' : ''}${revenueGrowth}%`, trend: revenueGrowth >= 0 ? 'up' as const : 'down' as const };
                    if (i === 1) return { ...card, value: String(ok.dealsWon || 0) };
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
                        NEW: '#94A3B8', CONTACTED: '#6c5ce7', QUALIFIED: '#6c5ce7',
                        PROPOSAL: '#7C3AED', NEGOTIATION: '#D97706',
                        WON: '#16A34A', LOST: '#DC2626',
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
                        color: stageColors[s.status] || s.color || '#94A3B8',
                        avgDays: s.avgDays || 0,
                    })));
                }
            }

            // ─── Lead Sources ───────────────────────────────────────────
            if (leads.status === 'fulfilled') {
                const srcData = leads.value as any;
                const srcArr = Array.isArray(srcData) ? srcData : srcData?.bySource || [];
                if (srcArr.length) {
                    const srcColors = ['#6c5ce7', '#7C3AED', '#16A34A', '#D97706', '#DC2626', '#EC4899', '#6366F1', '#5b4bd5'];
                    setLeadSources(srcArr.map((s: any, i: number) => ({
                        name: s.sourceName || s.source || s.name || 'Unknown',
                        leads: s.count || s.leads || 0,
                        converted: s.converted || 0,
                        revenue: s.revenue || '$0',
                        color: srcColors[i % srcColors.length],
                    })));
                }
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
                        bestCase: Math.round(rev * 1.15),
                        pipeline: Math.round(tgt * 1.5),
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
    }, [dateRange, demoMode, emptyKpiCards]);

    useEffect(() => { fetchAnalytics(); }, [fetchAnalytics]);

    // Chart helpers
    const maxRevenue = revenueData.length > 0 ? Math.max(...revenueData.map((d) => Math.max(d.revenue, d.target))) : 1;
    const totalLeads = leadSources.reduce((s, l) => s + l.leads, 0);
    const totalPipelineDeals = pipelineStages.reduce((sum, stage) => sum + stage.count, 0);

    const barHeight = (val: number, max: number, maxPx: number) => (val / max) * maxPx;

    const handleExport = (type: string) => {
        if (!canExportAnalytics) {
            toast({ title: "Permission denied", description: "You do not have permission to export analytics.", variant: "destructive" });
            return;
        }
        const rows: Array<Array<string | number>> = [["Section", "Name", "Value", "Detail"]];
        const include = (section: string) => type === "analytics" || type === section;
        if (include("revenue") || include("revenue-trend")) {
            revenueData.forEach((point) => rows.push(["Revenue", point.month, point.revenue, `Target: ${point.target}; Deals: ${point.deals}`]));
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
            forecastData.forEach((quarter) => rows.push(["Forecast", quarter.quarter, quarter.committed, `Target: ${quarter.target}; Best case: ${quarter.bestCase}`]));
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
        link.download = `analytics-${type}-${new Date().toISOString().slice(0, 10)}.csv`;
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
    // RENDER
    // ============================================

    return (
        <div className="analytics-reference-page flex h-screen bg-soft">

            <div className="flex-1 flex flex-col min-h-screen overflow-hidden">
                {/* Header */}
                <header className="crm-module-header bg-card border-b border-[rgba(15,23,42,0.06)] px-6 py-4 flex-shrink-0">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center">
                                <BarChart3 size={20} className="text-primary" />
                            </div>
                            <div>
                                <h1 className="text-xl sm:text-2xl font-bold text-foreground">Analytics</h1>
                                <p className="text-sm text-ink-2 mt-0.5">AI-powered insights and performance metrics</p>
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            <select
                                className="h-9 px-3 rounded-lg border border-[rgba(15,23,42,0.12)] bg-soft text-sm text-ink-2 focus:outline-none"
                                value={dateRange}
                                onChange={(e) => setDateRange(e.target.value)}
                            >
                                <option value="last_7_days">Last 7 Days</option>
                                <option value="last_30_days">Last 30 Days</option>
                                <option value="last_90_days">Last 90 Days</option>
                                <option value="last_12_months">Last 12 Months</option>
                                <option value="ytd">Year to Date</option>
                                <option value="custom">Custom Range</option>
                            </select>
                            <button onClick={handleRefresh} className="h-9 w-9 flex items-center justify-center rounded-lg border border-[rgba(15,23,42,0.12)] bg-card hover:bg-soft text-ink-2" title="Refresh">
                                <RefreshCw size={14} />
                            </button>
                            <button onClick={handleShare} className="h-9 w-9 flex items-center justify-center rounded-lg border border-[rgba(15,23,42,0.12)] bg-card hover:bg-soft text-ink-2" title="Share">
                                <Share2 size={14} />
                            </button>
                            <button onClick={handlePrint} className="h-9 w-9 flex items-center justify-center rounded-lg border border-[rgba(15,23,42,0.12)] bg-card hover:bg-soft text-ink-2" title="Print">
                                <Printer size={14} />
                            </button>
                            <button onClick={() => handleExport("analytics")} disabled={!canExportAnalytics} className="flex items-center gap-2 h-9 px-4 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50">
                                <Download size={14} /> Export
                            </button>
                        </div>
                    </div>

                    {/* Tabs */}
                    <div className="flex items-center gap-1 mt-4 border-b border-[rgba(15,23,42,0.06)] -mb-4 -mx-6 px-6 overflow-x-auto whitespace-nowrap">
                        {analyticsTabs.map((tab) => (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id)}
                                className={cn(
                                    "flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors",
                                    activeTab === tab.id
                                        ? "border-primary text-primary"
                                        : "border-transparent text-ink-2 hover:text-foreground"
                                )}
                            >
                                <tab.icon size={16} />
                                {tab.label}
                            </button>
                        ))}
                        <Link
                            to={demoMode ? "/demo/analytics/sales-permissions" : "/analytics/sales-permissions"}
                            className="flex shrink-0 items-center gap-2 border-b-2 border-transparent px-4 py-2.5 text-sm font-medium text-ink-2 transition-colors hover:text-foreground"
                        >
                            <ShieldCheck size={16} /> Sales &amp; Permissions
                        </Link>
                    </div>
                </header>

                {/* Content */}
                <main className="flex-1 p-6 overflow-auto">
                    <div className="max-w-7xl mx-auto space-y-6 page-enter">

                        {/* ====================== OVERVIEW ====================== */}
                        {activeTab === "overview" && (
                            <>
                                {/* KPI Cards */}
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                                    {kpiCards.map((kpi, index) => (
                                        <div key={kpi.label} className="analytics-reference-kpi bg-card rounded-lg card-shadow p-5">
                                            <div className="flex items-center justify-between mb-3">
                                                <div className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ backgroundColor: `${kpi.color}15` }}>
                                                    <kpi.icon size={20} style={{ color: kpi.color }} />
                                                </div>
                                                {kpi.change && <span className={cn("flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded-full",
                                                    kpi.trend === "up" ? "bg-success/10 text-success-ink" : "bg-destructive/10 text-destructive-ink"
                                                )}>
                                                    {kpi.trend === "up" ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
                                                    {kpi.change}
                                                </span>}
                                            </div>
                                            <p className="text-xl sm:text-2xl font-bold text-foreground">{kpi.value}</p>
                                            <p className="text-xs text-muted-foreground mt-1">{kpi.label}</p>
                                            <span className="analytics-reference-kpi-period">vs last 12 months</span>
                                            <svg className="analytics-reference-kpi-spark" viewBox="0 0 112 40" preserveAspectRatio="none" aria-hidden="true">
                                                <polyline
                                                    points={[
                                                        "2,33 18,24 34,28 50,17 66,22 82,11 98,16 110,8",
                                                        "2,31 22,31 42,31 62,31 82,31 100,31 110,9",
                                                        "2,31 18,22 34,27 50,14 66,24 82,10 98,18 110,12",
                                                        "2,29 18,21 34,25 50,16 66,21 82,12 98,17 110,8",
                                                    ][index % 4]}
                                                    fill="none"
                                                    vectorEffect="non-scaling-stroke"
                                                />
                                            </svg>
                                        </div>
                                    ))}
                                </div>

                                {/* Revenue Chart */}
                                <div className="bg-card rounded-lg card-shadow p-6">
                                    <div className="flex items-center justify-between mb-5">
                                        <div>
                                            <h3 className="font-semibold text-foreground">Revenue vs Target</h3>
                                            <p className="text-xs text-muted-foreground mt-0.5">Monthly revenue performance against targets</p>
                                        </div>
                                        <button onClick={() => handleExport("revenue")} disabled={!canExportAnalytics} className="text-xs text-primary font-medium hover:text-primary/80 disabled:cursor-not-allowed disabled:opacity-50">Export →</button>
                                    </div>
                                    <div className="analytics-reference-chart-legend">
                                        <span><i className="revenue" />Revenue</span>
                                        <span><i className="target" />Target</span>
                                    </div>
                                    <div className="analytics-reference-revenue-chart">
                                        <ResponsiveContainer width="100%" height="100%">
                                            <AreaChart data={revenueData} margin={{ top: 14, right: 10, left: 2, bottom: 0 }}>
                                                <defs>
                                                    <linearGradient id="analyticsRevenueFill" x1="0" y1="0" x2="0" y2="1">
                                                        <stop offset="0%" stopColor="#6c5ce7" stopOpacity={0.28} />
                                                        <stop offset="100%" stopColor="#6c5ce7" stopOpacity={0.02} />
                                                    </linearGradient>
                                                </defs>
                                                <CartesianGrid vertical={false} stroke="#eceaf6" />
                                                <XAxis dataKey="month" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} />
                                                <YAxis
                                                    domain={[0, Math.ceil(maxRevenue / 5000) * 5000]}
                                                    tickFormatter={(value: number) => `$${Math.round(value / 1000)}K`}
                                                    tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                                                    tickLine={false}
                                                    axisLine={false}
                                                    width={44}
                                                />
                                                <Tooltip
                                                    formatter={(value: number) => [`$${value.toLocaleString()}`, ""]}
                                                    contentStyle={{ border: "1px solid #e7e5f4", borderRadius: 10, fontSize: 11 }}
                                                />
                                                <Area type="monotone" dataKey="target" stroke="#9b87e8" strokeWidth={2.5} strokeDasharray="8 7" fillOpacity={0} dot={false} />
                                                <Area type="monotone" dataKey="revenue" stroke="#6c5ce7" strokeWidth={3} fill="url(#analyticsRevenueFill)" dot={{ r: 4, fill: "#fff", stroke: "hsl(var(--primary))", strokeWidth: 2.5 }} activeDot={{ r: 6 }} />
                                            </AreaChart>
                                        </ResponsiveContainer>
                                    </div>
                                </div>

                                {/* Pipeline and lead sources */}
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                    <div className="bg-card rounded-lg card-shadow p-6">
                                        <h3 className="font-semibold text-foreground">Sales Pipeline Overview</h3>
                                        <p className="text-xs text-muted-foreground mt-0.5">Distribution of deals across pipeline stages</p>
                                        <div className="space-y-3 mt-5">
                                            {pipelineStages.slice(0, 4).map((stage) => (
                                                <div key={stage.name} className="flex items-center gap-3 text-xs">
                                                    <span className="w-24 truncate text-ink-2" title={stage.name}>{stage.name}</span>
                                                    <div className="flex-1 h-2 rounded-full bg-soft overflow-hidden">
                                                        <div className="h-full rounded-full" style={{ width: `${totalPipelineDeals > 0 ? (stage.count / totalPipelineDeals) * 100 : 0}%`, backgroundColor: stage.color }} />
                                                    </div>
                                                    <strong className="w-7 text-right text-foreground">{stage.count}</strong>
                                                </div>
                                            ))}
                                        </div>
                                        <button onClick={() => setActiveTab("pipeline")} className="mt-5 text-xs text-primary font-semibold hover:underline">View Pipeline Details →</button>
                                    </div>
                                    {/* Lead Sources */}
                                    <div className="bg-card rounded-lg card-shadow p-6">
                                        <div className="flex items-center justify-between mb-4">
                                            <h3 className="font-semibold text-foreground">Lead Sources</h3>
                                            <button onClick={() => handleExport("lead-sources")} disabled={!canExportAnalytics} className="text-xs text-primary font-medium hover:text-primary/80 disabled:cursor-not-allowed disabled:opacity-50">Export →</button>
                                        </div>
                                        <div className="space-y-3">
                                            {leadSources.map((src) => (
                                                <div key={src.name}>
                                                    <div className="flex justify-between text-xs mb-1">
                                                        <span className="text-foreground font-medium">{src.name}</span>
                                                        <span className="text-muted-foreground">{src.leads} leads · {src.converted} converted</span>
                                                    </div>
                                                    <div className="w-full h-2 bg-soft rounded-full overflow-hidden">
                                                        <div className="h-full rounded-full transition-all" style={{ width: `${(src.leads / totalLeads) * 100}%`, backgroundColor: src.color }} />
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                </div>

                                {/* Reps and activity */}
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                    <div className="bg-card rounded-lg card-shadow p-6">
                                        <div className="flex items-center justify-between mb-4">
                                            <div>
                                                <h3 className="font-semibold text-foreground">Top Performing Reps</h3>
                                                <p className="text-xs text-muted-foreground mt-0.5">Ranked by revenue generated</p>
                                            </div>
                                            <button onClick={() => setActiveTab("team")} className="text-xs text-primary font-medium hover:underline">View All →</button>
                                        </div>
                                        <div className="space-y-3">
                                            {teamPerformance.slice(0, 4).map((member, index) => (
                                                <div key={member.id || member.name} className="flex items-center gap-3 text-xs">
                                                    <span className="w-5 text-muted-foreground">{index + 1}</span>
                                                    <span className="flex-1 truncate font-medium text-foreground">{member.name}</span>
                                                    <strong className="text-foreground">{member.revenue}</strong>
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    {/* Activity Metrics */}
                                    <div className="bg-card rounded-lg card-shadow p-6">
                                        <div className="flex items-center justify-between mb-4">
                                            <h3 className="font-semibold text-foreground">Activity Metrics</h3>
                                            <button onClick={handleRefresh} className="text-xs text-primary font-medium hover:text-primary/80">Refresh →</button>
                                        </div>
                                        <div className="responsive-table">
                                            <table className="w-full text-xs">
                                                <thead>
                                                    <tr className="border-b border-[rgba(15,23,42,0.06)]">
                                                        <th className="text-left py-2 text-muted-foreground font-medium">Activity</th>
                                                        <th className="text-right py-2 text-muted-foreground font-medium">Today</th>
                                                        <th className="text-right py-2 text-muted-foreground font-medium">This Week</th>
                                                        <th className="text-right py-2 text-muted-foreground font-medium">This Month</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {activityMetrics.map((m) => (
                                                        <tr key={m.label} className="border-b border-[rgba(15,23,42,0.04)]">
                                                            <td className="py-2.5 text-foreground font-medium">{m.label}</td>
                                                            <td className="text-right py-2.5 text-ink-2">{m.today}</td>
                                                            <td className="text-right py-2.5 text-ink-2">{m.thisWeek}</td>
                                                            <td className="text-right py-2.5 font-semibold text-foreground">{m.thisMonth.toLocaleString()}</td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                </div>
                            </>
                        )}

                        {/* ====================== SALES ANALYTICS ====================== */}
                        {activeTab === "sales" && (
                            <>
                                {/* Revenue Trend */}
                                <div className="bg-card rounded-lg card-shadow p-6">
                                    <div className="flex items-center justify-between mb-5">
                                        <div>
                                            <h3 className="font-semibold text-foreground">Monthly Revenue Trend</h3>
                                            <p className="text-xs text-muted-foreground mt-0.5">Revenue growth over the past 12 months</p>
                                        </div>
                                        <div className="flex gap-2">
                                            <button onClick={() => handleExport("revenue-trend")} disabled={!canExportAnalytics} className="text-xs text-primary font-medium hover:text-primary/80 disabled:cursor-not-allowed disabled:opacity-50">Export →</button>
                                        </div>
                                    </div>
                                    {/* Area-like chart using bars */}
                                    <div className="flex items-end gap-1.5 h-48">
                                        {revenueData.map((d) => (
                                            <div key={d.month} className="flex-1 flex flex-col items-center gap-1">
                                                <span className="text-[9px] text-muted-foreground font-medium">${(d.revenue / 1000).toFixed(0)}K</span>
                                                <div className="w-full rounded-t-md bg-gradient-to-t from-primary to-primary/60 transition-all hover:from-primary hover:to-primary/80" style={{ height: barHeight(d.revenue, maxRevenue, 150) }} />
                                                <span className="text-[10px] text-muted-foreground">{d.month}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {/* Deals by Month */}
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                    <div className="bg-card rounded-lg card-shadow p-6">
                                        <h3 className="font-semibold text-foreground mb-4">Deals Closed by Month</h3>
                                        <div className="space-y-2">
                                            {revenueData.map((d) => (
                                                <div key={d.month} className="flex items-center gap-3">
                                                    <span className="text-xs text-muted-foreground w-8">{d.month}</span>
                                                    <div className="flex-1 h-6 bg-soft rounded-md overflow-hidden">
                                                        <div className="h-full bg-success/80 rounded-md flex items-center pl-2" style={{ width: `${(d.deals / 30) * 100}%` }}>
                                                            <span className="text-[10px] text-white font-bold">{d.deals}</span>
                                                        </div>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    {/* Win/Loss */}
                                    <div className="bg-card rounded-lg card-shadow p-6">
                                        <h3 className="font-semibold text-foreground mb-4">Win/Loss Analysis</h3>
                                        {(() => {
                                            const totalPipeline = pipelineStages.reduce((s, st) => s + st.count, 0) || 1;
                                            const wonCount = pipelineStages.find(s => s.name === 'Closed Won')?.count || 0;
                                            const lostCount = pipelineStages.find(s => s.name === 'Closed Lost')?.count || 0;
                                            const openCount = totalPipeline - wonCount - lostCount;
                                            const winPct = Math.round((wonCount / totalPipeline) * 1000) / 10;
                                            const lossPct = Math.round((lostCount / totalPipeline) * 1000) / 10;
                                            const openPct = Math.round((openCount / totalPipeline) * 1000) / 10;
                                            const items = [
                                                { label: "Win Rate", value: `${winPct}%`, desc: "Deals won vs total", color: "hsl(var(--success-ink))", pct: winPct },
                                                { label: "Loss Rate", value: `${lossPct}%`, desc: "Deals lost vs total", color: "hsl(var(--destructive-ink))", pct: lossPct },
                                                { label: "Still Open", value: `${openPct}%`, desc: "Deals in progress", color: "hsl(var(--warning-ink))", pct: openPct },
                                            ];
                                            return (
                                                <>
                                                    <div className="space-y-4">
                                                        {items.map((item) => (
                                                            <div key={item.label}>
                                                                <div className="flex justify-between items-baseline mb-1">
                                                                    <div>
                                                                        <span className="text-sm font-medium text-foreground">{item.label}</span>
                                                                        <span className="text-xs text-muted-foreground ml-2">{item.desc}</span>
                                                                    </div>
                                                                    <span className="text-lg font-bold" style={{ color: item.color }}>{item.value}</span>
                                                                </div>
                                                                <div className="w-full h-3 bg-soft rounded-full overflow-hidden">
                                                                    <div className="h-full rounded-full transition-all" style={{ width: `${item.pct}%`, backgroundColor: item.color }} />
                                                                </div>
                                                            </div>
                                                        ))}
                                                    </div>
                                                    <div className="mt-4 p-3 bg-primary/5 rounded-lg border border-primary/10">
                                                        <p className="text-xs text-primary flex items-center gap-2">
                                                            <Info size={14} />
                                                            <strong>AI Insight:</strong>
                                                            {wonCount > 0
                                                                ? ` Win rate is ${winPct}% with ${wonCount} deal${wonCount !== 1 ? 's' : ''} won out of ${totalPipeline} total. ${openCount > 0 ? `${openCount} deal${openCount !== 1 ? 's' : ''} still in progress.` : ''}`
                                                                : ' No completed deals yet. Focus on moving leads through the pipeline to close your first deal.'
                                                            }
                                                        </p>
                                                    </div>
                                                </>
                                            );
                                        })()}
                                    </div>
                                </div>

                                {/* Top Deals */}
                                <div className="bg-card rounded-lg card-shadow p-6">
                                    <div className="flex items-center justify-between mb-4">
                                        <h3 className="font-semibold text-foreground">Top Deals in Pipeline</h3>
                                        <button onClick={() => handleExport("top-deals")} disabled={!canExportAnalytics} className="text-xs text-primary font-medium hover:text-primary/80 disabled:cursor-not-allowed disabled:opacity-50">Export →</button>
                                    </div>
                                    <div className="responsive-table">
                                        <table className="w-full text-xs">
                                            <thead>
                                                <tr className="border-b border-[rgba(15,23,42,0.08)]">
                                                    <th className="text-left py-2.5 text-muted-foreground font-medium">Deal</th>
                                                    <th className="text-left py-2.5 text-muted-foreground font-medium">Company</th>
                                                    <th className="text-right py-2.5 text-muted-foreground font-medium">Value</th>
                                                    <th className="text-center py-2.5 text-muted-foreground font-medium">Stage</th>
                                                    <th className="text-center py-2.5 text-muted-foreground font-medium">Probability</th>
                                                    <th className="text-left py-2.5 text-muted-foreground font-medium">Owner</th>
                                                    <th className="text-right py-2.5 text-muted-foreground font-medium">Close Date</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {topDeals.map((deal) => (
                                                    <tr key={deal.id} className="border-b border-[rgba(15,23,42,0.04)] hover:bg-soft">
                                                        <td className="py-3 text-foreground font-medium">{deal.name}</td>
                                                        <td className="py-3 text-ink-2">{deal.company}</td>
                                                        <td className="py-3 text-right font-semibold text-foreground">{deal.value}</td>
                                                        <td className="py-3 text-center">
                                                            <span className={cn("px-2 py-0.5 rounded-full text-[10px] font-semibold",
                                                                deal.stage === "Negotiation" ? "bg-warning/10 text-warning-ink" :
                                                                    deal.stage === "Proposal" ? "bg-primary/10 text-primary" : "bg-primary/10 text-primary"
                                                            )}>{deal.stage}</span>
                                                        </td>
                                                        <td className="py-3 text-center">
                                                            <div className="inline-flex items-center gap-1.5">
                                                                <div className="w-12 h-1.5 bg-soft-2 rounded-full overflow-hidden">
                                                                    <div className="h-full bg-success rounded-full" style={{ width: `${deal.probability}%` }} />
                                                                </div>
                                                                <span className="text-ink-2">{deal.probability}%</span>
                                                            </div>
                                                        </td>
                                                        <td className="py-3 text-ink-2">{deal.owner}</td>
                                                        <td className="py-3 text-right text-muted-foreground">{deal.closeDate}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            </>
                        )}

                        {/* ====================== PIPELINE ====================== */}
                        {activeTab === "pipeline" && (
                            <>
                                {/* Funnel Visualization */}
                                <div className="bg-card rounded-lg card-shadow p-6">
                                    <div className="flex items-center justify-between mb-5">
                                        <div>
                                            <h3 className="font-semibold text-foreground">Pipeline Funnel</h3>
                                            <p className="text-xs text-muted-foreground mt-0.5">Deal progression through pipeline stages</p>
                                        </div>
                                        <button onClick={() => handleExport("pipeline")} disabled={!canExportAnalytics} className="text-xs text-primary font-medium hover:text-primary/80 disabled:cursor-not-allowed disabled:opacity-50">Export →</button>
                                    </div>
                                    <div className="space-y-3">
                                        {pipelineStages.map((stage, i) => (
                                            <div key={stage.name} className="flex items-center gap-4">
                                                <span className="text-xs font-medium text-foreground w-24">{stage.name}</span>
                                                <div className="flex-1 relative">
                                                    <div className="h-10 rounded-lg overflow-hidden bg-soft">
                                                        <div
                                                            className="h-full rounded-lg flex items-center px-3 transition-all"
                                                            style={{
                                                                width: `${Math.max(stage.conversion, 8)}%`,
                                                                backgroundColor: stage.color,
                                                            }}
                                                        >
                                                            <span className="text-[11px] font-bold text-white whitespace-nowrap">{stage.count} deals · {stage.value}</span>
                                                        </div>
                                                    </div>
                                                </div>
                                                <span className="text-xs text-muted-foreground w-16 text-right">{stage.conversion}%</span>
                                            </div>
                                        ))}
                                    </div>
                                    <div className="mt-4 p-3 bg-primary/5 rounded-lg border border-primary/10">
                                        <p className="text-xs text-primary flex items-center gap-2"><Info size={14} /> <strong>AI Insight:</strong> Proposal-to-Negotiation is the biggest drop-off (27.5% → 15.2%). Consider improving proposal quality or follow-up cadence.</p>
                                    </div>
                                </div>

                                {/* Stage Details */}
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                    {pipelineStages.map((stage) => (
                                        <div key={stage.name} className="bg-card rounded-lg card-shadow p-5">
                                            <div className="flex items-center gap-2 mb-3">
                                                <span className="w-3 h-3 rounded-full" style={{ backgroundColor: stage.color }} />
                                                <h4 className="font-semibold text-sm text-foreground">{stage.name}</h4>
                                            </div>
                                            <div className="grid grid-cols-2 gap-4 text-xs">
                                                <div>
                                                    <p className="text-muted-foreground">Deals</p>
                                                    <p className="text-lg font-bold text-foreground">{stage.count}</p>
                                                </div>
                                                <div>
                                                    <p className="text-muted-foreground">Value</p>
                                                    <p className="text-lg font-bold text-foreground">{stage.value}</p>
                                                </div>
                                                <div>
                                                    <p className="text-muted-foreground">Conversion</p>
                                                    <p className="text-lg font-bold" style={{ color: stage.color }}>{stage.conversion}%</p>
                                                </div>
                                                <div>
                                                    <p className="text-muted-foreground">Avg Days</p>
                                                    <p className="text-lg font-bold text-foreground">{stage.avgDays}d</p>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </>
                        )}

                        {/* ====================== TEAM PERFORMANCE ====================== */}
                        {activeTab === "team" && (
                            <>
                                {/* Leaderboard */}
                                <div className="bg-card rounded-lg card-shadow p-6">
                                    <div className="flex items-center justify-between mb-4">
                                        <div>
                                            <h3 className="font-semibold text-foreground">Team Leaderboard</h3>
                                            <p className="text-xs text-muted-foreground mt-0.5">Performance ranking by revenue generated</p>
                                        </div>
                                        <button onClick={() => handleExport("team-performance")} disabled={!canExportAnalytics} className="text-xs text-primary font-medium hover:text-primary/80 disabled:cursor-not-allowed disabled:opacity-50">Export →</button>
                                    </div>
                                    <div className="responsive-table">
                                        <table className="w-full text-xs">
                                            <thead>
                                                <tr className="border-b border-[rgba(15,23,42,0.08)]">
                                                    <th className="text-left py-2.5 text-muted-foreground font-medium">Rank</th>
                                                    <th className="text-left py-2.5 text-muted-foreground font-medium">Rep</th>
                                                    <th className="text-right py-2.5 text-muted-foreground font-medium">Revenue</th>
                                                    <th className="text-center py-2.5 text-muted-foreground font-medium">Deals Won</th>
                                                    <th className="text-center py-2.5 text-muted-foreground font-medium">Win Rate</th>
                                                    <th className="text-center py-2.5 text-muted-foreground font-medium">Quota %</th>
                                                    <th className="text-center py-2.5 text-muted-foreground font-medium">Activities</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {teamPerformance.map((member, i) => (
                                                    <tr key={member.id} className="border-b border-[rgba(15,23,42,0.04)] hover:bg-soft">
                                                        <td className="py-3">
                                                            <span className={cn("w-6 h-6 rounded-full inline-flex items-center justify-center text-[10px] font-bold",
                                                                i === 0 ? "bg-warning text-white" : i === 1 ? "bg-[#94A3B8] text-white" : i === 2 ? "bg-[#B45309] text-white" : "bg-soft text-ink-2"
                                                            )}>{i + 1}</span>
                                                        </td>
                                                        <td className="py-3">
                                                            <div className="flex items-center gap-2">
                                                                <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-[10px] font-bold text-primary">{member.avatar}</div>
                                                                <span className="text-foreground font-medium">{member.name}</span>
                                                            </div>
                                                        </td>
                                                        <td className="py-3 text-right font-semibold text-foreground">{member.revenue}</td>
                                                        <td className="py-3 text-center text-ink-2">{member.dealsWon}/{member.dealsClosed}</td>
                                                        <td className="py-3 text-center">
                                                            <span className={cn("px-2 py-0.5 rounded-full text-[10px] font-semibold",
                                                                member.winRate >= 70 ? "bg-success/10 text-success-ink" : member.winRate >= 60 ? "bg-warning/10 text-warning-ink" : "bg-destructive/10 text-destructive-ink"
                                                            )}>{member.winRate}%</span>
                                                        </td>
                                                        <td className="py-3 text-center">
                                                            <div className="inline-flex items-center gap-1.5">
                                                                <div className="w-14 h-1.5 bg-soft-2 rounded-full overflow-hidden">
                                                                    <div className="h-full rounded-full" style={{ width: `${Math.min(member.quota, 100)}%`, backgroundColor: member.quota >= 100 ? "#16A34A" : member.quota >= 75 ? "#D97706" : "#DC2626" }} />
                                                                </div>
                                                                <span className={cn("text-[10px] font-semibold", member.quota >= 100 ? "text-success-ink" : "text-ink-2")}>{member.quota}%</span>
                                                            </div>
                                                        </td>
                                                        <td className="py-3 text-center text-ink-2">{member.activities}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>

                                {/* Quota Progress */}
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                    {teamPerformance.map((member) => (
                                        <div key={member.id} className="bg-card rounded-lg card-shadow p-5">
                                            <div className="flex items-center gap-3 mb-3">
                                                <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary">{member.avatar}</div>
                                                <div>
                                                    <p className="text-sm font-medium text-foreground">{member.name}</p>
                                                    <p className="text-[10px] text-muted-foreground">{member.revenue} revenue</p>
                                                </div>
                                            </div>
                                            <div className="space-y-2">
                                                <div>
                                                    <div className="flex justify-between text-[10px] mb-0.5">
                                                        <span className="text-muted-foreground">Quota Attainment</span>
                                                        <span className="font-bold" style={{ color: member.quota >= 100 ? "#16A34A" : "#0F172A" }}>{member.quota}%</span>
                                                    </div>
                                                    <div className="w-full h-2 bg-soft rounded-full overflow-hidden">
                                                        <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(member.quota, 100)}%`, backgroundColor: member.quota >= 100 ? "#16A34A" : member.quota >= 75 ? "#D97706" : "#DC2626" }} />
                                                    </div>
                                                </div>
                                                <div className="flex justify-between text-[10px] pt-1">
                                                    <span className="text-muted-foreground">Win Rate: <span className="text-foreground font-medium">{member.winRate}%</span></span>
                                                    <span className="text-muted-foreground">Activities: <span className="text-foreground font-medium">{member.activities}</span></span>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </>
                        )}

                        {/* ====================== FORECASTING ====================== */}
                        {activeTab === "forecasting" && (
                            <>
                                {/* Forecast Summary */}
                                <div className="bg-card rounded-lg card-shadow p-6">
                                    <div className="flex items-center justify-between mb-5">
                                        <div>
                                            <h3 className="font-semibold text-foreground">Revenue Forecast</h3>
                                            <p className="text-xs text-muted-foreground mt-0.5">Quarterly revenue projections by confidence level</p>
                                        </div>
                                        <button onClick={() => handleExport("forecast")} disabled={!canExportAnalytics} className="text-xs text-primary font-medium hover:text-primary/80 disabled:cursor-not-allowed disabled:opacity-50">Export →</button>
                                    </div>

                                    <div className="responsive-table">
                                        <table className="w-full text-xs">
                                            <thead>
                                                <tr className="border-b border-[rgba(15,23,42,0.08)]">
                                                    <th className="text-left py-2.5 text-muted-foreground font-medium">Quarter</th>
                                                    <th className="text-right py-2.5 text-muted-foreground font-medium">Target</th>
                                                    <th className="text-right py-2.5 text-muted-foreground font-medium">Committed</th>
                                                    <th className="text-right py-2.5 text-muted-foreground font-medium">Best Case</th>
                                                    <th className="text-right py-2.5 text-muted-foreground font-medium">Pipeline</th>
                                                    <th className="text-center py-2.5 text-muted-foreground font-medium">Attainment</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {forecastData.map((q) => {
                                                    const attainment = Math.round((q.committed / q.target) * 100);
                                                    return (
                                                        <tr key={q.quarter} className="border-b border-[rgba(15,23,42,0.04)] hover:bg-soft">
                                                            <td className="py-3 font-medium text-foreground">{q.quarter}</td>
                                                            <td className="py-3 text-right text-ink-2">${(q.target / 1000).toFixed(0)}K</td>
                                                            <td className="py-3 text-right font-semibold text-success-ink">${(q.committed / 1000).toFixed(0)}K</td>
                                                            <td className="py-3 text-right text-warning-ink">${(q.bestCase / 1000).toFixed(0)}K</td>
                                                            <td className="py-3 text-right text-primary">${(q.pipeline / 1000).toFixed(0)}K</td>
                                                            <td className="py-3 text-center">
                                                                <div className="inline-flex items-center gap-1.5">
                                                                    <div className="w-14 h-2 bg-soft-2 rounded-full overflow-hidden">
                                                                        <div className="h-full rounded-full" style={{ width: `${Math.min(attainment, 100)}%`, backgroundColor: attainment >= 90 ? "#16A34A" : attainment >= 60 ? "#D97706" : "#DC2626" }} />
                                                                    </div>
                                                                    <span className={cn("font-semibold", attainment >= 90 ? "text-success-ink" : attainment >= 60 ? "text-warning-ink" : "text-destructive-ink")}>{attainment}%</span>
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>

                                {/* Forecast Bars */}
                                <div className="bg-card rounded-lg card-shadow p-6">
                                    <h3 className="font-semibold text-foreground mb-4">Quarterly Forecast Breakdown</h3>
                                    <div className="space-y-6">
                                        {forecastData.map((q) => {
                                            const maxVal = Math.max(q.pipeline, q.target);
                                            return (
                                                <div key={q.quarter}>
                                                    <p className="text-sm font-medium text-foreground mb-2">{q.quarter}</p>
                                                    <div className="space-y-1.5">
                                                        {[
                                                            { label: "Committed", val: q.committed, color: "hsl(var(--success-ink))" },
                                                            { label: "Best Case", val: q.bestCase, color: "hsl(var(--warning-ink))" },
                                                            { label: "Pipeline", val: q.pipeline, color: "hsl(var(--primary))" },
                                                            { label: "Target", val: q.target, color: "hsl(var(--primary))" },
                                                        ].map((row) => (
                                                            <div key={row.label} className="flex items-center gap-3">
                                                                <span className="text-[10px] text-muted-foreground w-16">{row.label}</span>
                                                                <div className="flex-1 h-5 bg-soft rounded overflow-hidden">
                                                                    <div className="h-full rounded flex items-center pl-2" style={{ width: `${(row.val / maxVal) * 100}%`, backgroundColor: row.color }}>
                                                                        <span className="text-[9px] text-white font-bold">${(row.val / 1000).toFixed(0)}K</span>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>

                                {/* AI Insights */}
                                <div className="bg-card rounded-lg card-shadow p-6">
                                    <h3 className="font-semibold text-foreground mb-4">AI Forecast Insights</h3>
                                    <div className="space-y-3">
                                        {[
                                            { type: "success" as const, text: "Q1 is trending 91% to target — on track to exceed. Committed deals worth $820K provide a strong floor." },
                                            { type: "warning" as const, text: "Q2 gap analysis: $410K shortfall between committed ($540K) and target ($950K). Accelerate 12 deals currently in Proposal stage." },
                                            { type: "info" as const, text: "Pipeline coverage ratio: 2.4x for Q2, 1.9x for Q3. Industry benchmark is 3x — consider increasing lead generation efforts for Q3." },
                                            { type: "success" as const, text: "Best-case scenario for Q1-Q2 combined: $1.93M, which is 5% above the combined target of $1.85M." },
                                        ].map((insight, i) => (
                                            <div key={i} className={cn("p-3 rounded-lg border text-xs flex items-start gap-2",
                                                insight.type === "success" ? "bg-success/5 border-[#16A34A]/10 text-success-ink" :
                                                    insight.type === "warning" ? "bg-warning/5 border-warning/10 text-warning-ink" :
                                                        "bg-primary/5 border-primary/10 text-primary"
                                            )}>
                                                {insight.type === "success" ? <TrendingUp size={14} className="flex-shrink-0 mt-0.5" /> : <Info size={14} className="flex-shrink-0 mt-0.5" />}
                                                <span>{insight.text}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </>
                        )}

                    </div>
                </main>
            </div>
        </div>
    );
}
