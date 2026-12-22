// src/pages/RoofEstimator.tsx — AI Roof Estimator list (Planora template page)
//
// Presentation follows the Planora template's Contacts page: page head, KPI
// strip, a toolbar + table card and the wallet history card. Data loading,
// permissions, demo mode and the Stripe wallet top-up flow are unchanged.

import { useEffect, useState, useMemo, useCallback, useRef, type CSSProperties, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  getEstimates,
  getEstimateStatistics,
  deleteEstimate,
  type RoofEstimate,
  type EstimateStatistics,
} from "@/features/roof-estimator/services/roof-estimator-service";
import {
  getWallet,
  getTransactions,
  type WalletInfo,
  type WalletTransaction,
} from "@/features/wallet/services/wallet-service";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import useIsMobile from "@/hooks/useIsMobile";
import {
  PullToRefreshIndicator,
  SwipeActionCard,
  usePullToRefresh,
} from "@/features/clients/components/responsive-helpers";
import { useCanPerformAction, useHasPermission } from "@/hooks/usePermissionAccess";
import { isDemoPath } from "@/features/demo/DemoContext";
import { useStripeBilling } from "@/features/billing/useStripeBilling";
import { getBillingAccessContext } from "@/features/billing/services/stripe-billing-service";
import { Card, CardHead, Checkbox as TplCheckbox, Chip, CountUp, PageHead, Ring, Segmented } from "@/components/planora/tpl/ui";
import Icon from "@/components/planora/tpl/Icon";
import Illustration from "@/components/planora/tpl/Illustrations";
import "./roof-estimator-planora.css";

/* ─── Helpers ──────────────────────────────────────────────── */

const fmt = (n: number | null | undefined) =>
  n != null ? `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "—";
const fmtArea = (n: number | null | undefined) =>
  n != null ? `${n.toLocaleString("en-US", { maximumFractionDigits: 0 })} sq ft` : "—";
const fmtPct = (n: number | null | undefined) =>
  n != null ? `${n.toFixed(1)}%` : "—";
const short = (id: string) => id.slice(0, 8).toUpperCase();
const fmtDate = (d: string) =>
  new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

const withTimeout = <T,>(promise: Promise<T>, ms: number, label: string): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | null = null;

  return new Promise<T>((resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} took too long to load.`)), ms);

    promise
      .then(resolve)
      .catch(reject)
      .finally(() => {
        if (timer) clearTimeout(timer);
      });
  });
};

const getEstimatePartyName = (estimate: RoofEstimate) => {
  const leadName = `${estimate.lead?.firstName || ""} ${estimate.lead?.lastName || ""}`.trim();
  return estimate.client?.clientName || leadName || estimate.lead?.companyName || "—";
};

const cx = (...parts: unknown[]) => parts.filter(Boolean).join(" ");
const estimatePrice = (est: RoofEstimate) => est.finalEstimatePrice ?? est.totalEstimate;

/* ─── Page styles (scoped to .re-page inside the template scope) ─── */


/* ─── KPI strip (template Contacts `.ct-kpis`) ───────────────── */

type KpiTile = {
  id: string;
  label: string;
  value: number | string;
  icon: string;
  tone?: string;
  note?: ReactNode;
  ring?: number;
};

function KpiStrip({ tiles }: { tiles: KpiTile[] }) {
  return (
    <div className="ct-kpis re-kpis">
      {tiles.map((t, i) => {
        const tone = t.tone ?? "var(--accent)";
        const ring = t.ring != null ? Math.max(0, Math.min(1, t.ring)) : null;
        return (
          <Card key={t.id} className={cx("ct-kpi", ring != null && "score")} d={160 + i * 80} style={{ "--kc": tone } as CSSProperties}>
            {ring != null ? (
              <Ring value={ring} size={62} stroke={7} color={tone}>
                <b className="ct-ring-val">{Math.round(ring * 100)}%</b>
              </Ring>
            ) : (
              <span className="ct-kpi-ic rv" style={{ "--i": 0 } as CSSProperties}>
                <Icon name={t.icon} size={19} stroke={2} />
              </span>
            )}
            <div>
              <small className="rv" style={{ "--i": 1 } as CSSProperties}>{t.label}</small>
              <strong className="rv" style={{ "--i": 2 } as CSSProperties}>
                {typeof t.value === "number" ? <CountUp value={t.value} delay={i * 90} /> : t.value}
              </strong>
              {t.note ? <em className="rv" style={{ "--i": 3 } as CSSProperties}>{t.note}</em> : null}
            </div>
          </Card>
        );
      })}
    </div>
  );
}

/* ─── Status chip ────────────────────────────────────────────── */

const STATUS_TONE: Record<string, string> = { completed: "green", sent: "accent", draft: "amber" };

function StatusBadge({ status }: { status: string }) {
  return (
    <Chip tone={STATUS_TONE[status.toLowerCase()] ?? "muted"} dot className="sm" style={{ textTransform: "capitalize" }}>
      {status}
    </Chip>
  );
}

type EstimateItemProps = {
  est: RoofEstimate;
  isSelected: boolean;
  onSelect: (checked: boolean) => void;
  onView: () => void;
  onEdit: () => void;
  onDelete: () => void;
  canUpdate: boolean;
  canDelete: boolean;
};

function EstimateActions({ est, onEdit, onDelete, canUpdate, canDelete }: EstimateItemProps) {
  return (
    <span className="re-acts" onClick={(e) => e.stopPropagation()}>
      {est.pdfUrl && (
        <a href={est.pdfUrl} target="_blank" rel="noreferrer" className="icon-btn sm" title="View Report" aria-label="View Report" data-tip="View Report">
          <Icon name="eye" size={16} />
        </a>
      )}
      {canUpdate ? (
        <button type="button" onClick={onEdit} className="icon-btn sm" title="Edit" aria-label="Edit" data-tip="Edit">
          <Icon name="edit" size={16} />
        </button>
      ) : null}
      {canDelete ? (
        <button type="button" onClick={onDelete} className="icon-btn sm danger" title="Delete" aria-label="Delete" data-tip="Delete">
          <Icon name="trash" size={16} />
        </button>
      ) : null}
    </span>
  );
}

/* ─── Estimate Row (Table View) ──────────────────────────── */

function EstimateRow(props: EstimateItemProps & { index: number }) {
  const { est, isSelected, onSelect, onView, index } = props;
  return (
    <tr className={cx("click", isSelected && "sel")} style={{ "--i": index } as CSSProperties} onClick={onView}>
      <td className="th-check" onClick={(e) => e.stopPropagation()}>
        <TplCheckbox checked={isSelected} onChange={onSelect} label={`Select estimate ${short(est.id)}`} />
      </td>
      <td className="td-person">
        <div className="person">
          <span className="re-ic"><Icon name="home" size={17} /></span>
          <div>
            <strong className="re-id">{short(est.id)}</strong>
            <small>{fmtDate(est.createdAt)}</small>
          </div>
        </div>
      </td>
      <td><strong style={{ fontWeight: 650 }}>{getEstimatePartyName(est)}</strong></td>
      <td className="hide-md"><span className="re-addr">{est.address}</span></td>
      <td className="num">{fmtArea(est.roofAreaSqft)}</td>
      <td className="num">{fmt(estimatePrice(est))}</td>
      <td><StatusBadge status={est.status || "draft"} /></td>
      <td className="td-menu"><EstimateActions {...props} /></td>
    </tr>
  );
}

/* ─── Estimate Card (Grid / Mobile View) ─────────────────────── */

function EstimateCard(props: EstimateItemProps & { swipe?: boolean }) {
  const { est, isSelected, onSelect, onView, canDelete, onDelete, swipe } = props;
  const content = (
    <div className={cx("re-card", isSelected && "sel")} onClick={onView}>
      <div className="re-card-top">
        <TplCheckbox checked={isSelected} onChange={onSelect} label={`Select estimate ${short(est.id)}`} />
        <span className="re-ic"><Icon name="home" size={17} /></span>
        <div className="re-card-name">
          <small className="re-id">{short(est.id)}</small>
          <strong>{getEstimatePartyName(est)}</strong>
          <small>{est.address}</small>
        </div>
      </div>
      <div><StatusBadge status={est.status || "draft"} /></div>
      <div className="re-card-stats">
        <div><small>Roof Area</small><b>{fmtArea(est.roofAreaSqft)}</b></div>
        <div><small>Price</small><b>{fmt(estimatePrice(est))}</b></div>
      </div>
      <div className="re-card-foot">
        <span>{fmtDate(est.createdAt)}</span>
        <EstimateActions {...props} />
      </div>
    </div>
  );

  return swipe && canDelete ? (
    <SwipeActionCard onView={onView} onDelete={onDelete} className="rounded-[20px]">
      {content}
    </SwipeActionCard>
  ) : (
    content
  );
}

/* ─── Main Component ──────────────────────────────────────── */

type ViewMode = "grid" | "table";

export default function RoofEstimator() {
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  const { isMobile, isTablet } = useIsMobile();
  const productionCanCreateEstimates = useCanPerformAction("roof-estimator", "create");
  const canUpdateEstimates = useCanPerformAction("roof-estimator", "update");
  const canDeleteEstimates = useCanPerformAction("roof-estimator", "delete");
  const canManageWallet = useHasPermission("roof-estimator.settings");
  const demoMode = isDemoPath(location.pathname);
  const canCreateEstimates = demoMode || productionCanCreateEstimates;

  const [estimates, setEstimates] = useState<RoofEstimate[]>([]);
  const [stats, setStats] = useState<EstimateStatistics | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [viewMode, setViewMode] = useState<ViewMode>("table");
  const [selectedEstimates, setSelectedEstimates] = useState<Set<string>>(new Set());

  // Delete dialog
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Wallet state
  const [wallet, setWallet] = useState<WalletInfo | null>(null);
  const walletReadVersion = useRef(0);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [showAddFunds, setShowAddFunds] = useState(false);
  const [fundAmount, setFundAmount] = useState("");
  const [demoAnalysisStage, setDemoAnalysisStage] = useState<string | null>(null);
  const [demoResultVisible, setDemoResultVisible] = useState(false);

  const refreshWallet = useCallback(async () => {
    const context = getBillingAccessContext();
    const version = ++walletReadVersion.current;
    const [nextWallet, nextTransactions] = await Promise.all([getWallet(), getTransactions(1, 10)]);
    if (context && getBillingAccessContext() === context && version === walletReadVersion.current) {
      setWallet(nextWallet);
      setTransactions(nextTransactions.data);
    }
  }, []);
  const stripe = useStripeBilling({ kind: "WALLET", canManage: canManageWallet, demoMode, search: location.search, refreshAccount: refreshWallet });

  const runDemoAnalysis = async () => {
    setDemoResultVisible(false);
    for (const stage of ["Preparing property data", "Analyzing roof", "Calculating area", "Generating estimate"]) {
      setDemoAnalysisStage(stage);
      await new Promise((resolve) => window.setTimeout(resolve, 350));
    }
    setDemoAnalysisStage(null);
    setDemoResultVisible(true);
    toast({ title: "Sample estimate ready", description: "Johnson Residence was analyzed locally in demo mode." });
  };

  const showPermissionDenied = (description: string) => {
    toast({
      title: "Permission denied",
      description,
      variant: "destructive",
    });
  };

  const loadEstimatorData = useMemo(() => async () => {
    setLoading(true);
    try {
      const estimateList = await withTimeout(getEstimates(), 45000, "Estimator list");
      setEstimates(estimateList);
    } catch (error: any) {
      setEstimates([]);
      toast({
        title: "Estimator unavailable",
        description: error?.message || "Failed to load estimator records.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }

    const walletVersion = ++walletReadVersion.current;
    const secondaryResults = await Promise.allSettled([
      withTimeout(getEstimateStatistics(), 15000, "Estimator statistics"),
      withTimeout(getWallet().catch(() => null), 8000, "Wallet"),
      withTimeout(
        getTransactions(1, 10).catch(() => ({ data: [], total: 0, page: 1, limit: 10 })),
        8000,
        "Wallet transactions",
      ),
    ]);

    const [statsResult, walletResult, transactionsResult] = secondaryResults;

    setStats(statsResult.status === "fulfilled" ? statsResult.value : null);
    if (walletVersion === walletReadVersion.current) {
      setWallet(walletResult.status === "fulfilled" && walletResult.value ? walletResult.value : null);
      setTransactions(transactionsResult.status === "fulfilled" ? transactionsResult.value.data || [] : []);
    }
  }, [toast]);

  // Load data
  useEffect(() => {
    let isMounted = true;

    (async () => {
      await loadEstimatorData();
      if (!isMounted) return;
    })();

    return () => {
      isMounted = false;
    };
  }, [loadEstimatorData]);

  // Filtered list
  const filtered = useMemo(() => {
    let list = estimates;
    if (filterStatus !== "all") list = list.filter((e) => String(e.status).toLowerCase() === filterStatus);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (e) =>
          e.address.toLowerCase().includes(q) ||
          getEstimatePartyName(e).toLowerCase().includes(q) ||
          e.id.toLowerCase().includes(q)
      );
    }
    return list;
  }, [estimates, filterStatus, search]);

  // Delete handler
  const handleDelete = async () => {
    if (!canDeleteEstimates) {
      showPermissionDenied("You no longer have permission to delete roof estimates.");
      return;
    }

    if (!deleteId) return;
    setDeleting(true);
    try {
      await deleteEstimate(deleteId);
      setEstimates((prev) => prev.filter((e) => e.id !== deleteId));
      toast({ title: "Deleted", description: "Estimate removed successfully" });
    } catch {
      toast({ title: "Error", description: "Failed to delete estimate", variant: "destructive" });
    } finally {
      setDeleting(false);
      setDeleteId(null);
    }
  };

  // Checkout never credits the wallet locally; only verified backend state can change the balance.
  const handleAddFunds = async () => {
    await stripe.startCheckout({ amount: Number(fundAmount) });
  };

  /* counts */
  const draftCount = estimates.filter((e) => String(e.status).toLowerCase() === "draft").length;
  const completedCount = estimates.filter((e) => String(e.status).toLowerCase() === "completed").length;
  const sentCount = estimates.filter((e) => String(e.status).toLowerCase() === "sent").length;

  const toggleSelect = (id: string) => {
    setSelectedEstimates((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedEstimates(new Set(filtered.map((e) => e.id)));
    } else {
      setSelectedEstimates(new Set());
    }
  };

  const openEstimateEditor = (estimateId: string) => {
    if (!canUpdateEstimates) {
      showPermissionDenied("You do not have permission to edit roof estimates.");
      return;
    }

    navigate(`/roof-estimator/${estimateId}/edit`);
  };

  const allSelected = filtered.length > 0 && selectedEstimates.size === filtered.length;
  const effectiveViewMode: ViewMode = isMobile ? "grid" : viewMode;
  const { handlers, pullDistance, isRefreshing } = usePullToRefresh({
    enabled: isMobile,
    onRefresh: loadEstimatorData,
  });

  /* KPI figures, from the loaded list and the statistics endpoint */
  const totalSquares = estimates.reduce((sum, e) => sum + (Number(e.roofAreaSqft) || 0), 0) / 100;
  const pricedEstimates = estimates.filter((e) => Number(estimatePrice(e)) > 0);
  const avgValue = pricedEstimates.length
    ? pricedEstimates.reduce((sum, e) => sum + Number(estimatePrice(e)), 0) / pricedEstimates.length
    : null;
  const statusTotal = (status: string) => estimates.filter((e) => (e.status || "draft").toLowerCase() === status).length;
  const kpiCompleted = statusTotal("completed");
  const kpiDrafts = statusTotal("draft");
  const kpiSent = statusTotal("sent");
  const kpiTiles: KpiTile[] = [
    {
      id: "total",
      label: "Estimates",
      value: stats ? stats.totalEstimates : estimates.length,
      icon: "receipt",
      note: stats ? `${fmtPct(stats.avgConfidence)} avg AI confidence` : "All estimates",
    },
    {
      id: "squares",
      label: "Roof Squares",
      value: `${totalSquares.toLocaleString("en-US", { maximumFractionDigits: 1 })} sq`,
      icon: "layers",
      tone: "var(--teal)",
      note: stats ? `Avg ${fmtArea(stats.avgRoofArea)} per roof` : "Measured roof area",
    },
    {
      id: "value",
      label: "Avg Estimate",
      value: avgValue != null ? fmt(avgValue) : "—",
      icon: "dollar",
      tone: "var(--amber)",
      note: stats ? `${fmt(stats.totalRevenue)} booked revenue` : "Booked revenue",
    },
    {
      id: "completed",
      label: "Completed",
      value: kpiCompleted,
      icon: "checkCircle",
      tone: "var(--green)",
      ring: estimates.length ? kpiCompleted / estimates.length : 0,
      note: `${kpiDrafts} draft${kpiDrafts === 1 ? "" : "s"} · ${kpiSent} sent`,
    },
    {
      id: "wallet",
      label: "Wallet Balance",
      value: wallet ? fmt(wallet.balance) : "—",
      icon: "receipt",
      tone: "var(--accent)",
      note: canManageWallet ? (
        <button
          type="button"
          className="btn sm soft"
          onClick={() => setShowAddFunds(true)}
          disabled={!stripe.checkoutAvailable || stripe.busy}
        >
          + Add Funds
        </button>
      ) : "Pay-per-estimate wallet",
    },
  ];

  const itemProps = (est: RoofEstimate) => ({
    est,
    isSelected: selectedEstimates.has(est.id),
    onSelect: () => toggleSelect(est.id),
    onView: () => openEstimateEditor(est.id),
    onEdit: () => openEstimateEditor(est.id),
    onDelete: () => setDeleteId(est.id),
    canUpdate: canUpdateEstimates,
    canDelete: canDeleteEstimates,
  });

  const showStripeNotice = Boolean(stripe.unavailableReason || stripe.message || (stripe.error && !showAddFunds) || (canManageWallet && !demoMode));

  return (
    <div className="pl-tpl" {...(isMobile ? handlers : {})}>
      <div className="main quick settled" style={{ "--base": "0ms", "--stagger": 0.32, paddingBottom: isMobile ? 96 : 34 } as CSSProperties}>
        <div className="contacts re-page">
          {isMobile && <PullToRefreshIndicator pullDistance={pullDistance} isRefreshing={isRefreshing} />}

          <PageHead
            eyebrow="Estimating"
            title="AI Roof Estimator"
            sub={`${estimates.length} ${estimates.length === 1 ? "estimate" : "estimates"} • Manage EagleView roof measurements and pricing`}
          >
            <Chip tone="blue" dot>EagleView</Chip>
            {!isMobile && canCreateEstimates && (
              <button type="button" className="btn accent" onClick={() => navigate("/roof-estimator/new")}>
                <Icon name="plus" size={17} />
                Create Estimate
              </button>
            )}
          </PageHead>

          {demoMode && (
            <Card className="re-demo" d={120} data-testid="demo-roof-analysis">
              <div className="re-demo-top">
                <Illustration name="roofMeasure" />
                <div className="re-demo-copy">
                  <Chip tone="accent" className="sm"><Icon name="sparkle" size={13} /> Sample/demo output</Chip>
                  <h2>Analyze Johnson Residence</h2>
                  <p>Run a safe simulated roof analysis. No paid AI service or production record is used.</p>
                </div>
                <button
                  type="button"
                  className="btn accent"
                  onClick={() => void runDemoAnalysis()}
                  disabled={Boolean(demoAnalysisStage)}
                  data-testid="demo-generate-roof-estimate"
                >
                  <Icon name={demoAnalysisStage ? "refresh" : "sparkle"} size={16} className={demoAnalysisStage ? "tpl-spin" : undefined} />
                  {demoAnalysisStage || "Generate sample estimate"}
                </button>
              </div>
              {demoResultVisible && (
                <div className="re-demo-grid">
                  {[
                    ["Roof type", "Asphalt shingles"],
                    ["Roof area", "2,350 sq ft"],
                    ["Material", "Architectural shingles"],
                    ["Labor", "3 days"],
                    ["Estimated total", "$18,750"],
                    ["Confidence", "92%"],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <small>{label}</small>
                      <strong>{value}</strong>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

          <KpiStrip tiles={kpiTiles} />

          {showStripeNotice && (
            <div className="re-notice rv">
              {stripe.unavailableReason && <p>{stripe.unavailableReason}</p>}
              {stripe.message && <p role="status">{stripe.message}</p>}
              {stripe.error && !showAddFunds && <p role="alert" className="re-err">{stripe.error}</p>}
              <span className="grow" />
              {canManageWallet && !demoMode && (
                <button type="button" className="btn sm outline" onClick={stripe.refresh} disabled={stripe.checking || stripe.busy}>
                  <Icon name="refresh" size={14} className={stripe.checking ? "tpl-spin" : undefined} />
                  {stripe.checking ? "Checking payment..." : "Refresh payment status"}
                </button>
              )}
            </div>
          )}

          {/* ── Estimates: toolbar + table / cards ── */}
          <Card className="ct-table-card" d={300}>
            <div className="toolbar rv" style={{ "--i": 0 } as CSSProperties}>
              <label className="search-input">
                <Icon name="search" size={17} />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by address, client, or ID..."
                  aria-label="Search estimates"
                />
              </label>
              <Segmented
                size="sm"
                label="Estimate status"
                value={filterStatus}
                onChange={setFilterStatus}
                items={[
                  { value: "all", label: "All", count: estimates.length },
                  { value: "draft", label: "Draft", count: draftCount },
                  { value: "completed", label: "Completed", count: completedCount },
                  { value: "sent", label: "Sent", count: sentCount },
                ]}
              />
              <span className="grow" />
              {!isMobile && (
                <Segmented
                  iconOnly
                  size="sm"
                  label="Estimate layout"
                  value={viewMode}
                  onChange={(value: string) => setViewMode(value as ViewMode)}
                  items={[
                    { value: "table", label: "Table view", icon: "list" },
                    { value: "grid", label: "Grid view", icon: "grid" },
                  ]}
                />
              )}
            </div>

            {selectedEstimates.size > 0 && (
              <div className="bulkbar">
                <TplCheckbox checked mixed={!allSelected} onChange={() => setSelectedEstimates(new Set())} label="Clear selection" />
                <span className="grow">{selectedEstimates.size} selected</span>
                <button type="button" className="btn sm outline" onClick={() => setSelectedEstimates(new Set())}>
                  <Icon name="close" size={14} /> Clear Selection
                </button>
              </div>
            )}

            {loading ? (
              <div className="empty" role="status">
                <span className="empty-ic"><Icon name="refresh" size={22} className="tpl-spin" /></span>
                <p>Loading estimates…</p>
              </div>
            ) : filtered.length === 0 ? (
              <div className="empty re-empty">
                <Illustration name="roofMeasure" />
                <strong>No estimates found</strong>
                <p>Create your first roof estimate to get started.</p>
                {canCreateEstimates ? (
                  <button type="button" className="btn accent sm" onClick={() => navigate("/roof-estimator/new")}>
                    <Icon name="plus" size={15} />
                    Create Estimate
                  </button>
                ) : null}
              </div>
            ) : effectiveViewMode === "table" ? (
              <div className="table-wrap rv" style={{ "--i": 2 } as CSSProperties}>
                <table className="table ct-table re-table">
                  <thead>
                    <tr>
                      <th className="th-check">
                        <TplCheckbox
                          checked={allSelected}
                          mixed={selectedEstimates.size > 0 && !allSelected}
                          onChange={toggleSelectAll}
                          label="Select all estimates"
                        />
                      </th>
                      <th>Estimate</th>
                      <th>Client</th>
                      <th className="hide-md">Address</th>
                      <th className="num">Roof Area</th>
                      <th className="num">Price</th>
                      <th>Status</th>
                      <th className="td-menu"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((est, index) => (
                      <EstimateRow key={est.id} index={index} {...itemProps(est)} />
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="re-grid">
                {filtered.map((est) => (
                  <EstimateCard key={est.id} swipe={isMobile} {...itemProps(est)} />
                ))}
              </div>
            )}

            <div className="re-foot">
              <span>Showing {filtered.length} of {estimates.length} estimates</span>
              {!isMobile && <span>{selectedEstimates.size > 0 ? `${selectedEstimates.size} selected` : ""}</span>}
            </div>
          </Card>

          {/* ── Wallet transaction history ── */}
          {transactions.length > 0 && (
            <Card d={380}>
              <CardHead title="Wallet Transactions" sub={`Last ${transactions.length} transactions`} />
              {isMobile ? (
                <div className="re-tx-list">
                  {transactions.map((tx) => (
                    <div key={tx.id} className="re-tx-item">
                      <div>
                        <span className="muted">{fmtDate(tx.createdAt)}</span>
                        <Chip tone={tx.type === "credit" ? "green" : "red"} dot className="sm" style={{ textTransform: "capitalize" }}>{tx.type}</Chip>
                      </div>
                      <strong>{tx.description}</strong>
                      <div>
                        <span className={tx.type === "credit" ? "re-credit" : "re-debit"}>
                          {tx.type === "credit" ? "+" : "-"}{fmt(tx.amount)}
                        </span>
                        <span className="muted">Balance: <b>{fmt(tx.balanceAfter)}</b></span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="table-wrap">
                  <table className="table re-tx-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Type</th>
                        <th className="num">Amount</th>
                        <th>Description</th>
                        <th className="num">Balance After</th>
                      </tr>
                    </thead>
                    <tbody>
                      {transactions.map((tx) => (
                        <tr key={tx.id}>
                          <td className="muted nowrap">{fmtDate(tx.createdAt)}</td>
                          <td>
                            <Chip tone={tx.type === "credit" ? "green" : "red"} dot className="sm" style={{ textTransform: "capitalize" }}>{tx.type}</Chip>
                          </td>
                          <td className={cx("num", tx.type === "credit" ? "re-credit" : "re-debit")}>
                            {tx.type === "credit" ? "+" : "-"}{fmt(tx.amount)}
                          </td>
                          <td><span className="re-addr">{tx.description}</span></td>
                          <td className="num">{fmt(tx.balanceAfter)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}
        </div>
      </div>

      {isMobile && canCreateEstimates && (
        <button
          type="button"
          onClick={() => navigate("/roof-estimator/new")}
          className="mobile-create-fab re-page-fab"
          aria-label="Create Estimate"
        >
          <Icon name="plus" size={22} />
        </button>
      )}

      {/* ── Delete Dialog ─────────────────────────────────── */}
      <AlertDialog open={!!deleteId} onOpenChange={(open) => (!open ? setDeleteId(null) : undefined)}>
        <AlertDialogContent className="rounded-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Estimate</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this estimate? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-md">Cancel</AlertDialogCancel>
            <AlertDialogAction className="rounded-md bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={handleDelete} disabled={deleting}>
              {deleting ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Add Funds Dialog ─────────────────────────────── */}
      <Dialog open={showAddFunds} onOpenChange={(open) => { if (!stripe.busy) setShowAddFunds(open); }}>
        <DialogContent className="rounded-md sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle>Add Funds to Wallet</DialogTitle>
            <DialogDescription>
              Current balance: <strong className="text-primary">{wallet ? fmt(wallet.balance) : "—"}</strong>
              <span className="mt-2 block">Funds are added only after Stripe payment is confirmed by the server.</span>
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Amount (CAD)</Label>
              <Input
                type="number"
                min="20"
                max="5000"
                disabled={stripe.busy}
                step="0.01"
                placeholder="Enter amount..."
                value={fundAmount}
                onChange={(e) => setFundAmount(e.target.value)}
                className="rounded-md"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {[50, 100, 200, 500].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  disabled={stripe.busy}
                  onClick={() => setFundAmount(String(amt))}
                  className={cn(
                    "px-4 py-1.5 rounded-md border text-sm font-semibold transition-all",
                    fundAmount === String(amt)
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-card text-ink-2 border-border hover:border-primary/30"
                  )}
                >
                  ${amt}
                </button>
              ))}
            </div>
          </div>
          {stripe.error && <p role="alert" className="text-sm text-destructive">{stripe.error}</p>}
          {stripe.unavailableReason && <p className="text-sm text-muted-foreground">{stripe.unavailableReason}</p>}
          <DialogFooter>
            <Button variant="outline" className="rounded-md" disabled={stripe.busy} onClick={() => setShowAddFunds(false)}>Cancel</Button>
            <Button className="rounded-md" onClick={handleAddFunds} disabled={stripe.busy || !fundAmount || !stripe.checkoutAvailable}>
              {stripe.busy ? "Opening Stripe..." : "Continue to Stripe"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
