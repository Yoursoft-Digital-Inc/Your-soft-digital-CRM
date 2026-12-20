// src/pages/LeadSources/LeadSources.tsx
// Lead sources in the Planora template layout: word-by-word page head, a KPI
// strip, the Contacts company-card grid for the channel overview, a donut
// card, the Contacts table card for every source and two insight cards.
// Data, actions, demo preview and dialogs are unchanged.
import { useEffect, useState, useMemo, type CSSProperties } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import api from "@/lib/axios";
import { useToast } from "@/components/ui/use-toast";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
    Drawer,
    DrawerContent,
    DrawerDescription,
    DrawerFooter,
    DrawerHeader,
    DrawerTitle,
} from "@/components/ui/drawer";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Plus } from "lucide-react";
import { useIsMobile } from "@/hooks/useIsMobile";
import { MobileCreateFab, SwipeActionCard } from "@/features/clients/components/responsive-helpers";
import { isDemoPath } from "@/features/demo/DemoContext";
import TplIcon from "@/components/planora/tpl/Icon";
import { Card, CardHead, Chip, CountUp, Empty, Menu, PageHead, Progress as TProgress, SearchInput } from "@/components/planora/tpl/ui";
import { Donut } from "@/components/planora/tpl/Charts";
import AddSourceDialog from "./AddSourceDialog";
import { canPerformAction } from "@/lib/access-control";
import { TplLoading, TplNotice, TplPage } from "../Leads/tpl-kit";
import "./lead-sources-planora.css";

// ── TYPES ──────────────────────────────────────────────────────────
interface LeadSourceItem {
    id: string;
    name: string;
    slug?: string;
    description?: string;
    sourceType: string;
    category: string;
    icon?: string;
    color?: string;
    integrationStatus: string;
    status: string;
    totalLeads: number;
    convertedLeads: number;
    totalRevenue?: number;
    costPerLead?: number;
    lastLeadAt?: string;
    webhookUrl?: string;
    autoAssign: boolean;
    sendWelcomeEmail: boolean;
    createFollowupTask: boolean;
    leadCount?: number;
    createdAt: string;
}

interface StatsSummary {
    totalSources: number;
    activeSources: number;
    totalLeads: number;
    totalConverted: number;
    totalRevenue: number;
    avgConversionRate: number;
}

// ── SOURCE TYPES ───────────────────────────────────────────────────
const sourceTypeTplIcons: Record<string, string> = {
    COLD_CALL: "phone",
    EMAIL_CAMPAIGN: "mail",
    GOOGLE_ADS: "target",
    REFERRAL: "userPlus",
    SOCIAL_MEDIA: "share",
    TRADE_SHOW: "monitor",
    WALK_IN: "pin",
    WEBSITE: "globe",
};

const sourceTypeColors: Record<string, string> = {
    COLD_CALL: "#6366F1",
    EMAIL_CAMPAIGN: "#EC4899",
    GOOGLE_ADS: "#4285F4",
    REFERRAL: "#10B981",
    SOCIAL_MEDIA: "#3B82F6",
    TRADE_SHOW: "#F59E0B",
    WALK_IN: "#8B5CF6",
    WEBSITE: "#01ACE2",
};

const sourceTypeLabels: Record<string, string> = {
    COLD_CALL: "Cold Call",
    EMAIL_CAMPAIGN: "Email Campaign",
    GOOGLE_ADS: "Google Ads",
    REFERRAL: "Referral",
    SOCIAL_MEDIA: "Social Media",
    TRADE_SHOW: "Trade Show",
    WALK_IN: "Walk-In",
    WEBSITE: "Website",
};

/** How each channel usually brings in roofing work. */
const sourceTypeHints: Record<string, string> = {
    COLD_CALL: "Calls & door knocking",
    EMAIL_CAMPAIGN: "Seasonal roof campaigns",
    GOOGLE_ADS: "Repair & replacement ads",
    REFERRAL: "Homeowner & trade referrals",
    SOCIAL_MEDIA: "Social inquiries",
    TRADE_SHOW: "Home shows & events",
    WALK_IN: "Office walk-ins",
    WEBSITE: "Roof quote forms",
};

const MANUAL_TYPES = ["COLD_CALL", "REFERRAL", "TRADE_SHOW", "WALK_IN"];

const sourceColorOf = (source: { color?: string; sourceType: string }) =>
    source.color || sourceTypeColors[source.sourceType] || "var(--accent)";

const compactMoney = (value: number) =>
    new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", notation: "compact", maximumFractionDigits: 1 }).format(value);

const rateOf = (source: LeadSourceItem) => (source.totalLeads > 0 ? Math.round((source.convertedLeads / source.totalLeads) * 100) : 0);

const relTime = (iso?: string) => {
    if (!iso) return "No leads yet";
    const t = new Date(iso).getTime();
    if (!Number.isFinite(t)) return "No leads yet";
    const days = Math.floor((Date.now() - t) / 86400000);
    if (days <= 0) return "Last lead today";
    if (days === 1) return "Last lead yesterday";
    if (days < 30) return `Last lead ${days}d ago`;
    return `Last lead ${new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
};

// ── CONNECTION STATUS CHIP ─────────────────────────────────────────
const CONNECTION_CHIP: Record<string, { tone: string; label: string }> = {
    CONNECTED: { tone: "green", label: "Connected" },
    DISCONNECTED: { tone: "muted", label: "Disconnected" },
    CONNECTING: { tone: "blue", label: "Connecting..." },
    ERROR: { tone: "red", label: "Error" },
    EXPIRED: { tone: "amber", label: "Expired" },
};

const ConnectionBadge = ({ status }: { status: string }) => {
    const c = CONNECTION_CHIP[status] || CONNECTION_CHIP.DISCONNECTED;
    return (
        <Chip tone={c.tone} dot>
            {c.label}
        </Chip>
    );
};

type SourceActions = {
    onView: () => void;
    onEdit: () => void;
    onPause: () => void;
    onResume: () => void;
    onDelete: () => void;
    onTest: () => void;
    /** What the signed-in user may do; actions they can't use are not shown. */
    canUpdate: boolean;
    canDelete: boolean;
};

const sourceMenu = (source: LeadSourceItem, p: SourceActions) => [
    { label: "View Details", icon: "eye", run: p.onView },
    ...(p.canUpdate ? [
        { label: "Edit", icon: "edit", run: p.onEdit },
        { label: "Test Connection", icon: "zap", run: p.onTest },
        "divider",
        source.status === "ACTIVE" ? { label: "Pause", icon: "pause", run: p.onPause } : { label: "Resume", icon: "play", run: p.onResume },
    ] : []),
    ...(p.canDelete ? ["divider", { label: "Delete", icon: "trash", tone: "danger", run: p.onDelete }] : []),
];

// ── SOURCE CARD (template `.co-card`) ──────────────────────────────
const SourceCard = ({ source, index = 0, ...p }: SourceActions & { source: LeadSourceItem; index?: number }) => {
    const color = sourceColorOf(source);
    const conversionRate = rateOf(source);
    const isPaused = source.status === "PAUSED";

    return (
        <Card
            as="article"
            className="co-card lsx-card"
            style={{ "--i": index, "--lc": color, opacity: isPaused ? 0.75 : undefined }}
            role="button"
            tabIndex={0}
            onClick={p.onView}
            onKeyDown={(event: React.KeyboardEvent) => {
                if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return;
                event.preventDefault();
                p.onView();
            }}
        >
            <span className="co-band" />
            <div className="co-top">
                <span className="lp-ic" style={{ "--kc": color, width: 44, height: 44, borderRadius: 14 } as CSSProperties}>
                    <TplIcon name={sourceTypeTplIcons[source.sourceType] || "globe"} size={19} />
                </span>
                <div className="co-name">
                    <h3 title={source.name}>{source.name}</h3>
                    <small>{sourceTypeHints[source.sourceType] || sourceTypeLabels[source.sourceType] || source.sourceType}</small>
                </div>
                <span onClick={(e) => e.stopPropagation()}>
                    <Menu icon="dotsV" size={18} label={`More options for ${source.name}`} items={sourceMenu(source, p)} />
                </span>
            </div>
            <div className="lp-chips lsx-chips">
                <ConnectionBadge status={source.integrationStatus} />
                <Chip tone={source.category === "DIGITAL" ? "blue" : "amber"}>{source.category === "DIGITAL" ? "Digital" : "Manual"}</Chip>
                {isPaused ? <Chip tone="amber">Paused</Chip> : null}
            </div>
            <dl className="co-stats">
                <div>
                    <dt>Leads</dt>
                    <dd>{source.totalLeads.toLocaleString("en-US")}</dd>
                </div>
                <div>
                    <dt>Conv. Rate</dt>
                    <dd>{conversionRate}%</dd>
                </div>
                <div>
                    <dt>Revenue</dt>
                    <dd title={`$${Math.round(Number(source.totalRevenue || 0)).toLocaleString()}`}>{compactMoney(Number(source.totalRevenue || 0))}</dd>
                </div>
            </dl>
            <TProgress value={conversionRate} color={color} thin />
            <div className="co-foot">
                <span className="muted">{relTime(source.lastLeadAt)}</span>
                <span className="muted">{source.autoAssign ? "Auto-assign on" : "Manual assign"}</span>
            </div>
        </Card>
    );
};

const SuggestedSourceCard = ({ sourceType, onAdd, index = 0 }: { sourceType: string; onAdd: () => void; index?: number }) => {
    const color = sourceTypeColors[sourceType] || "var(--accent)";
    const label = sourceTypeLabels[sourceType] || sourceType;
    const manual = MANUAL_TYPES.includes(sourceType);
    return (
        <Card
            as="button"
            type="button"
            className="co-card lsx-card lsx-suggested"
            style={{ "--i": index, "--lc": color }}
            onClick={onAdd}
            aria-label={`Add ${label} source`}
        >
            <span className="co-band" />
            <div className="co-top">
                <span className="lp-ic" style={{ "--kc": color, width: 44, height: 44, borderRadius: 14 } as CSSProperties}>
                    <TplIcon name={sourceTypeTplIcons[sourceType] || "globe"} size={19} />
                </span>
                <div className="co-name">
                    <h3>{label}</h3>
                    <small>{sourceTypeHints[sourceType] || "Suggested channel"}</small>
                </div>
            </div>
            <div className="lp-chips lsx-chips">
                <Chip tone="muted">Not added</Chip>
                <Chip tone={manual ? "amber" : "blue"}>{manual ? "Manual" : "Digital"}</Chip>
            </div>
            <div className="co-foot">
                <span className="lp-link">
                    <TplIcon name="plus" size={14} /> Add source
                </span>
            </div>
        </Card>
    );
};

const MobileSourceCard = ({ source, ...actions }: SourceActions & { source: LeadSourceItem }) => (
    actions.canDelete ? (
        <SwipeActionCard onView={actions.onView} onDelete={actions.onDelete} primaryLabel="View" secondaryLabel="Delete">
            <SourceCard source={source} {...actions} />
        </SwipeActionCard>
    ) : (
        <SourceCard source={source} {...actions} />
    )
);

// ── MAIN PAGE COMPONENT ────────────────────────────────────────────
const LeadSourcesPage = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const demoMode = isDemoPath(location.pathname);
    const { toast } = useToast();
    const { isMobile } = useIsMobile();

    const [sources, setSources] = useState<LeadSourceItem[]>([]);
    const [stats, setStats] = useState<StatsSummary | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState("");
    const [filterType, setFilterType] = useState("all");
    const [filterStatus, setFilterStatus] = useState("all");
    const [addDialogOpen, setAddDialogOpen] = useState(false);
    const [suggestedType, setSuggestedType] = useState<string | null>(null);
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
    const [sourceToDelete, setSourceToDelete] = useState<LeadSourceItem | null>(null);
    const [previewSource, setPreviewSource] = useState<LeadSourceItem | null>(null);
    const [filtersOpen, setFiltersOpen] = useState(false);
    const canCreateSources = canPerformAction("lead-sources", "create");
    const canUpdateSources = canPerformAction("lead-sources", "update");
    const canDeleteSources = canPerformAction("lead-sources", "delete");

    // Shell top bar "Add Lead Source"
    useEffect(() => {
        const openSourceForm = () => { setSuggestedType(null); setAddDialogOpen(true); };
        window.addEventListener("zodo:lead-sources-create", openSourceForm);
        return () => window.removeEventListener("zodo:lead-sources-create", openSourceForm);
    }, []);

    // Fetch sources and stats
    const fetchData = async () => {
        setIsLoading(true);
        try {
            const [sourcesRes, statsRes] = await Promise.all([
                api.get("/lead-sources", { params: { limit: 100 } }),
                api.get("/lead-sources/stats/summary"),
            ]);
            setSources(sourcesRes.data?.data || []);
            setStats(statsRes.data?.data || null);
        } catch (error) {
            console.error("Failed to fetch lead sources:", error);
            toast({ title: "Error", description: "Failed to load lead sources", variant: "destructive" });
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => { fetchData(); }, []);

    // Filtered sources
    const filteredSources = useMemo(() => {
        let result = [...sources];
        if (searchTerm) {
            const term = searchTerm.toLowerCase();
            result = result.filter(
                (s) =>
                    s.name.toLowerCase().includes(term) ||
                    (s.description || "").toLowerCase().includes(term) ||
                    sourceTypeLabels[s.sourceType]?.toLowerCase().includes(term)
            );
        }
        if (filterType !== "all") result = result.filter((s) => s.category.toLowerCase() === filterType);
        if (filterStatus !== "all") result = result.filter((s) => s.integrationStatus === filterStatus);
        return result;
    }, [sources, searchTerm, filterType, filterStatus]);

    const topSources = useMemo(() => [...sources]
        .filter((source) => source.totalLeads > 0)
        .sort((a, b) => (b.convertedLeads / b.totalLeads) - (a.convertedLeads / a.totalLeads))
        .slice(0, 3), [sources]);
    const overviewSources = filteredSources.slice(0, 4);
    const suggestedOverviewTypes = searchTerm || filterType !== "all" || filterStatus !== "all"
        ? []
        : ["REFERRAL", "COLD_CALL", "WEBSITE", "GOOGLE_ADS"]
            .filter((type) => !sources.some((source) => source.sourceType === type))
            .slice(0, Math.max(0, 4 - overviewSources.length));
    const sourceBreakdown = [...sources].filter((source) => source.totalLeads > 0).sort((a, b) => b.totalLeads - a.totalLeads);
    const sourceCountTotal = sourceBreakdown.reduce((sum, source) => sum + source.totalLeads, 0);

    // Actions
    const handlePause = async (id: string) => {
        try {
            await api.post(`/lead-sources/${id}/pause`);
            toast({ title: "Paused", description: "Lead source paused successfully" });
            fetchData();
        } catch { toast({ title: "Error", description: "Failed to pause", variant: "destructive" }); }
    };

    const handleResume = async (id: string) => {
        try {
            await api.post(`/lead-sources/${id}/resume`);
            toast({ title: "Resumed", description: "Lead source resumed" });
            fetchData();
        } catch { toast({ title: "Error", description: "Failed to resume", variant: "destructive" }); }
    };

    const handleTest = async (id: string) => {
        try {
            const res = await api.post(`/lead-sources/${id}/test`);
            const data = res.data?.data;
            toast({
                title: data?.success ? "Connection OK" : "Connection Issue",
                description: data?.message || "Test completed",
                variant: data?.success ? "default" : "destructive",
            });
        } catch { toast({ title: "Error", description: "Test failed", variant: "destructive" }); }
    };

    const handleDelete = async () => {
        if (!sourceToDelete) return;
        try {
            await api.delete(`/lead-sources/${sourceToDelete.id}`);
            toast({ title: "Deleted", description: `"${sourceToDelete.name}" has been deleted` });
            fetchData();
        } catch (error: any) {
            toast({
                title: "Error",
                description: error?.response?.data?.message || "Failed to delete",
                variant: "destructive",
            });
        } finally {
            setDeleteDialogOpen(false);
            setSourceToDelete(null);
        }
    };

    const handleSourceCreated = () => {
        setAddDialogOpen(false);
        fetchData();
    };

    const openSource = (source: LeadSourceItem) => {
        if (demoMode) {
            setPreviewSource(source);
        } else {
            navigate(`/lead-sources/${source.id}`);
        }
    };

    const openDelete = (source: LeadSourceItem) => {
        setSourceToDelete(source);
        setDeleteDialogOpen(true);
    };

    const handleExportSources = () => {
        const csvCell = (value: string | number) => {
            const safe = String(value).replace(/^(\s*)([=+@-])/, "$1'$2");
            return `"${safe.replace(/"/g, '""')}"`;
        };
        const rows = [["Source", "Type", "Status", "Leads", "Converted", "Revenue", "Conversion Rate"], ...filteredSources.map((source) => [source.name, source.category, source.status, source.totalLeads, source.convertedLeads, source.totalRevenue || 0, source.totalLeads ? Math.round(source.convertedLeads / source.totalLeads * 100) : 0])];
        const url = URL.createObjectURL(new Blob([rows.map((row) => row.map(csvCell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = "lead-sources.csv";
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    const actionsFor = (source: LeadSourceItem): SourceActions => ({
        onView: () => openSource(source),
        onEdit: () => openSource(source),
        onPause: () => handlePause(source.id),
        onResume: () => handleResume(source.id),
        onTest: () => handleTest(source.id),
        onDelete: () => openDelete(source),
        canUpdate: canUpdateSources,
        canDelete: canDeleteSources,
    });
    const donutData = sourceBreakdown.map((source) => ({ name: source.name, v: source.totalLeads }));
    const donutColors = sourceBreakdown.map((source) => sourceColorOf(source));
    const activeFilters = Number(filterType !== "all") + Number(filterStatus !== "all");

    const statCards = stats ? [
        { id: "sources", label: "Total Sources", value: stats.totalSources, note: "All channels", icon: "layers", color: "var(--accent)" },
        { id: "active", label: "Active Sources", value: stats.activeSources, note: "Receiving leads", icon: "zap", color: "var(--green)" },
        { id: "leads", label: "Total Leads", value: stats.totalLeads, note: "All time", icon: "users", color: "var(--blue)" },
        { id: "converted", label: "Converted", value: stats.totalConverted, note: "Won jobs", icon: "trophy", color: "var(--amber)" },
        { id: "revenue", label: "Revenue Generated", value: Math.round(stats.totalRevenue), fmt: (n: number) => `$${Math.round(n).toLocaleString()}`, note: "Total attributed", icon: "dollar", color: "var(--teal)" },
        { id: "rate", label: "Conversion Rate", value: Number(stats.avgConversionRate || 0), fmt: (n: number) => `${Math.round(n)}%`, note: "Avg rate", icon: "percent", color: "var(--pink)" },
    ] : [];

    const filterSelects = (
        <>
            <Select value={filterType} onValueChange={setFilterType}>
                <SelectTrigger className="lsx-select" aria-label="Source type">
                    <TplIcon name="filter" size={15} />
                    <SelectValue placeholder="Type" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                    <SelectItem value="all" className="rounded-lg">All Types</SelectItem>
                    <SelectItem value="manual" className="rounded-lg">Manual</SelectItem>
                    <SelectItem value="digital" className="rounded-lg">Digital</SelectItem>
                </SelectContent>
            </Select>
            <Select value={filterStatus} onValueChange={setFilterStatus}>
                <SelectTrigger className="lsx-select" aria-label="Connection status">
                    <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                    <SelectItem value="all" className="rounded-lg">All Status</SelectItem>
                    <SelectItem value="CONNECTED" className="rounded-lg">Connected</SelectItem>
                    <SelectItem value="DISCONNECTED" className="rounded-lg">Disconnected</SelectItem>
                    <SelectItem value="ERROR" className="rounded-lg">Error</SelectItem>
                </SelectContent>
            </Select>
        </>
    );

    // ── RENDER ─────────────────────────────────────────────────────
    return (
        <TplPage root="lp-page lsx-page" testId="lead-sources-page">
            <PageHead
                eyebrow="Lead source management"
                title="Lead Sources"
                sub={`Track where roofing jobs come from: referrals, door knocking, ads and your website. Performance across ${stats?.totalSources || 0} sources.`}
            >
                <button type="button" className="btn outline" onClick={handleExportSources} aria-label="Export lead sources">
                    <TplIcon name="download" size={16} /> Export
                </button>
                <button type="button" className="icon-btn" onClick={() => navigate(demoMode ? "/demo/workspace/integrations" : "/workspace/integrations")} aria-label="Integration settings" data-tip="Integrations">
                    <TplIcon name="gear" size={18} />
                </button>
            </PageHead>

            {stats ? (
                <section className="lsx-kpis" aria-label="Lead source totals">
                    {statCards.map((card, i) => (
                        <Card key={card.id} className="dk lead-sources-stat-card" d={i * 60} style={{ "--kc": card.color }}>
                            <div className="dk-main">
                                <span className="dk-label rv" style={{ "--i": 0 } as CSSProperties}>
                                    <span className="dk-ic"><TplIcon name={card.icon} size={16} stroke={2} /></span>
                                    {card.label}
                                </span>
                                <strong className="dk-val rv" style={{ "--i": 1 } as CSSProperties}>
                                    <CountUp value={card.value} format={card.fmt} delay={i * 80} />
                                </strong>
                                <small className="dk-note rv" style={{ "--i": 2 } as CSSProperties}>{card.note}</small>
                            </div>
                        </Card>
                    ))}
                </section>
            ) : null}

            <div className="lp-split rev">
                <Card d={200} className="lsx-overview" aria-label="Lead sources overview">
                    <header className="card-head rv" style={{ "--i": 0 } as CSSProperties}>
                        <div>
                            <h2>Lead Sources Overview</h2>
                            <p>Performance by channel</p>
                        </div>
                    </header>
                    {isLoading ? (
                        <TplLoading rows={3} />
                    ) : filteredSources.length === 0 ? (
                        <Empty
                            icon="target"
                            title={sources.length === 0 ? "No lead sources yet" : "No matching sources"}
                            body={sources.length === 0
                                ? "Add your first lead source to start tracking where your roofing leads come from."
                                : "Try adjusting your search or filters."}
                            action={sources.length === 0 && canCreateSources ? (
                                <button type="button" className="btn accent sm" onClick={() => { setSuggestedType(null); setAddDialogOpen(true); }}>
                                    <TplIcon name="plus" size={15} /> Add Your First Source
                                </button>
                            ) : null}
                        />
                    ) : isMobile ? (
                        <div className="lp-stack lsx-stack">
                            {filteredSources.map((source) => (
                                <MobileSourceCard key={source.id} source={source} {...actionsFor(source)} />
                            ))}
                        </div>
                    ) : (
                        <div className="co-grid lp-grid lsx-grid">
                            {overviewSources.map((source, index) => (
                                <SourceCard key={source.id} source={source} index={index} {...actionsFor(source)} />
                            ))}
                            {canCreateSources && suggestedOverviewTypes.map((type, index) => (
                                <SuggestedSourceCard
                                    key={type}
                                    sourceType={type}
                                    index={overviewSources.length + index}
                                    onAdd={() => { setSuggestedType(type); setAddDialogOpen(true); }}
                                />
                            ))}
                        </div>
                    )}
                </Card>

                <Card d={260} aria-label="Leads by source">
                    <CardHead title="Leads by Source" sub="Share of all attributed leads" />
                    {sourceBreakdown.length ? (
                        <>
                            <div className="lsx-donut">
                                <Donut data={donutData} colors={donutColors} size={168} stroke={22}>
                                    <span className="donut-txt">
                                        <small>Total</small>
                                        <strong>
                                            <CountUp value={sourceCountTotal} delay={300} />
                                        </strong>
                                        <em>leads</em>
                                    </span>
                                </Donut>
                            </div>
                            <ul className="lp-rows">
                                {sourceBreakdown.map((source) => (
                                    <li key={source.id}>
                                        <button type="button" className="lp-row" onClick={() => openSource(source)}>
                                            <i className="lp-dot" style={{ background: sourceColorOf(source) }} />
                                            <span>{source.name}</span>
                                            <b>{source.totalLeads}</b>
                                            <em>{Math.round((source.totalLeads / sourceCountTotal) * 100)}%</em>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        </>
                    ) : (
                        <p className="lp-muted">No leads attributed yet.</p>
                    )}
                </Card>
            </div>

            <Card className="ct-table-card" d={320} aria-label="All lead sources">
                <CardHead title={`All Lead Sources · ${filteredSources.length}`} sub="All channels in one place" />
                <div className="toolbar lead-sources-filter-bar">
                    <SearchInput value={searchTerm} onChange={setSearchTerm} placeholder="Search sources..." />
                    <span className="grow" />
                    {isMobile ? (
                        <button type="button" className="btn outline" onClick={() => setFiltersOpen(true)}>
                            <TplIcon name="filter" size={16} /> Filters
                            {activeFilters ? <Chip tone="accent">{activeFilters}</Chip> : null}
                        </button>
                    ) : filterSelects}
                </div>
                <div className="table-wrap">
                    <table className="table ct-table">
                        <thead>
                            <tr>
                                <th>Source Name</th>
                                <th className="hide-sm">Type</th>
                                <th>Status</th>
                                <th className="num">Leads</th>
                                <th className="num hide-sm">Converted</th>
                                <th className="num hide-md">Revenue</th>
                                <th className="hide-md">Conversion Rate</th>
                                <th className="hide-md">Trend</th>
                                <th className="td-menu" aria-label="Actions" />
                            </tr>
                        </thead>
                        <tbody>
                            {filteredSources.map((source, index) => {
                                const isConnected = source.integrationStatus === "CONNECTED";
                                const rate = rateOf(source);
                                const color = sourceColorOf(source);
                                return (
                                    <tr key={source.id} className="click" style={{ "--i": index } as CSSProperties} onClick={() => openSource(source)}>
                                        <td className="td-person">
                                            <div className="person">
                                                <span className="lp-ic" style={{ "--kc": color } as CSSProperties}>
                                                    <TplIcon name={sourceTypeTplIcons[source.sourceType] || "globe"} size={16} />
                                                </span>
                                                <div>
                                                    <strong>{source.name}</strong>
                                                    <small>{sourceTypeLabels[source.sourceType] || source.sourceType}</small>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="hide-sm">
                                            <Chip tone={source.category === "DIGITAL" ? "blue" : "amber"}>{source.category === "DIGITAL" ? "Digital" : "Manual"}</Chip>
                                        </td>
                                        <td>
                                            <Chip tone={isConnected ? "green" : "muted"} dot>
                                                {isConnected ? "Connected" : <span style={{ textTransform: "capitalize" }}>{source.integrationStatus.toLowerCase()}</span>}
                                            </Chip>
                                        </td>
                                        <td className="num">{source.totalLeads}</td>
                                        <td className="num hide-sm">{source.convertedLeads}</td>
                                        <td className="num hide-md">${Math.round(source.totalRevenue || 0).toLocaleString()}</td>
                                        <td className="hide-md">
                                            <span className="lp-score">
                                                <TProgress value={rate} color={color} thin />
                                                <b>{rate}%</b>
                                            </span>
                                        </td>
                                        <td className="hide-md muted" aria-label="Trend history unavailable">—</td>
                                        <td className="td-menu" onClick={(event) => event.stopPropagation()}>
                                            <span className="lp-acts">
                                                <button type="button" className="icon-btn sm" aria-label={`View ${source.name}`} onClick={() => openSource(source)}>
                                                    <TplIcon name="eye" size={16} />
                                                </button>
                                                {canUpdateSources && (
                                                    <button type="button" className="icon-btn sm" aria-label={`Edit ${source.name}`} onClick={() => openSource(source)}>
                                                        <TplIcon name="edit" size={16} />
                                                    </button>
                                                )}
                                                {(canUpdateSources || canDeleteSources) && (
                                                    <Menu
                                                        label={`More options for ${source.name}`}
                                                        items={[
                                                            ...(canUpdateSources ? [
                                                                { label: "Test Connection", icon: "zap", run: () => handleTest(source.id) },
                                                                { label: source.status === "ACTIVE" ? "Pause" : "Resume", icon: source.status === "ACTIVE" ? "pause" : "play", run: () => (source.status === "ACTIVE" ? handlePause(source.id) : handleResume(source.id)) },
                                                            ] : []),
                                                            ...(canUpdateSources && canDeleteSources ? ["divider"] : []),
                                                            ...(canDeleteSources ? [{ label: "Delete", icon: "trash", tone: "danger", run: () => openDelete(source) }] : []),
                                                        ]}
                                                    />
                                                )}
                                            </span>
                                        </td>
                                    </tr>
                                );
                            })}
                            {filteredSources.length === 0 && (
                                <tr>
                                    <td colSpan={9} className="muted" style={{ textAlign: "center", padding: 24 }}>No lead sources match the current filters.</td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>

            {!isLoading && topSources.length > 0 && (
                <section className="lp-cards" aria-label="Lead source insights">
                    <Card d={380}>
                        <CardHead title="Top Performing Sources" sub="Highest conversion rate" />
                        <ul className="lp-rows">
                            {topSources.map((source) => {
                                const rate = rateOf(source);
                                return (
                                    <li key={source.id}>
                                        <button type="button" className="lp-row lsx-top" onClick={() => openSource(source)} style={{ "--kc": sourceColorOf(source) } as CSSProperties}>
                                            <span className="lp-ic">
                                                <TplIcon name={sourceTypeTplIcons[source.sourceType] || "globe"} size={16} />
                                            </span>
                                            <span>
                                                <strong>{source.name}</strong>
                                                <TProgress value={Math.max(0, Math.min(100, rate))} color={sourceColorOf(source)} thin />
                                            </span>
                                            <em>{rate}% conversion</em>
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    </Card>
                    <Card d={440}>
                        <CardHead title="Insights" sub="From your source performance" />
                        <TplNotice tone="accent">
                            Your best performing source is <strong>{topSources[0].name}</strong> with {rateOf(topSources[0])}% conversion.
                        </TplNotice>
                    </Card>
                </section>
            )}

            {isMobile && canCreateSources && (
                <MobileCreateFab
                    onClick={() => { setSuggestedType(null); setAddDialogOpen(true); }}
                    ariaLabel="Add Lead Source"
                    className="bg-primary shadow-[0_16px_36px_rgba(1,172,226,0.35)] hover:bg-primary/90"
                >
                    <Plus size={22} />
                </MobileCreateFab>
            )}

            {/* Add Source Dialog */}
            <AddSourceDialog
                isOpen={addDialogOpen}
                onClose={() => { setAddDialogOpen(false); setSuggestedType(null); }}
                onCreated={handleSourceCreated}
                initialType={suggestedType}
            />

            <Dialog open={Boolean(previewSource)} onOpenChange={(open) => { if (!open) setPreviewSource(null); }}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{previewSource?.name}</DialogTitle>
                        <DialogDescription>Lead source preview</DialogDescription>
                    </DialogHeader>
                    {previewSource && <div className="grid grid-cols-2 gap-4 text-sm">
                        <div><span className="text-muted-foreground">Type</span><p className="font-semibold">{previewSource.category === "DIGITAL" ? "Digital" : "Manual"}</p></div>
                        <div><span className="text-muted-foreground">Connection</span><p className="font-semibold capitalize">{previewSource.integrationStatus.toLowerCase()}</p></div>
                        <div><span className="text-muted-foreground">Leads</span><p className="font-semibold">{previewSource.totalLeads}</p></div>
                        <div><span className="text-muted-foreground">Converted</span><p className="font-semibold">{previewSource.convertedLeads}</p></div>
                        <div><span className="text-muted-foreground">Revenue</span><p className="font-semibold">${Math.round(previewSource.totalRevenue || 0).toLocaleString()}</p></div>
                        <div><span className="text-muted-foreground">Conversion rate</span><p className="font-semibold">{previewSource.totalLeads ? Math.round(previewSource.convertedLeads / previewSource.totalLeads * 100) : 0}%</p></div>
                    </div>}
                </DialogContent>
            </Dialog>

            <Drawer open={isMobile && filtersOpen} onOpenChange={setFiltersOpen}>
                <DrawerContent className="max-h-[85dvh]">
                    <DrawerHeader>
                        <DrawerTitle>Filter Sources</DrawerTitle>
                        <DrawerDescription>Refine the mobile lead source list.</DrawerDescription>
                    </DrawerHeader>
                    <div className="space-y-4 px-4 pb-4">
                        <div className="space-y-2">
                            <Label className="text-xs font-medium text-ink-2">Source Type</Label>
                            <Select value={filterType} onValueChange={setFilterType}>
                                <SelectTrigger className="rounded-xl">
                                    <SelectValue placeholder="All Types" />
                                </SelectTrigger>
                                <SelectContent className="rounded-xl">
                                    <SelectItem value="all" className="rounded-lg">All Types</SelectItem>
                                    <SelectItem value="manual" className="rounded-lg">Manual</SelectItem>
                                    <SelectItem value="digital" className="rounded-lg">Digital</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <Label className="text-xs font-medium text-ink-2">Status</Label>
                            <Select value={filterStatus} onValueChange={setFilterStatus}>
                                <SelectTrigger className="rounded-xl">
                                    <SelectValue placeholder="All Status" />
                                </SelectTrigger>
                                <SelectContent className="rounded-xl">
                                    <SelectItem value="all" className="rounded-lg">All Status</SelectItem>
                                    <SelectItem value="CONNECTED" className="rounded-lg">Connected</SelectItem>
                                    <SelectItem value="DISCONNECTED" className="rounded-lg">Disconnected</SelectItem>
                                    <SelectItem value="ERROR" className="rounded-lg">Error</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                    <DrawerFooter className="border-t bg-card">
                        <Button
                            variant="outline"
                            className="rounded-xl"
                            onClick={() => {
                                setFilterType("all");
                                setFilterStatus("all");
                            }}
                        >
                            Clear Filters
                        </Button>
                        <Button className="rounded-xl bg-primary hover:bg-primary/90" onClick={() => setFiltersOpen(false)}>
                            Apply Filters
                        </Button>
                    </DrawerFooter>
                </DrawerContent>
            </Drawer>

            {/* Delete Confirmation */}
            <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
                <AlertDialogContent className="rounded-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete Lead Source</AlertDialogTitle>
                        <AlertDialogDescription>
                            Are you sure you want to delete "{sourceToDelete?.name}"? This cannot be undone.
                            Sources with existing leads cannot be deleted.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel className="rounded-xl">Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDelete} className="bg-red-600 hover:bg-red-700 rounded-xl">
                            Delete
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </TplPage>
    );
};

export default LeadSourcesPage;
