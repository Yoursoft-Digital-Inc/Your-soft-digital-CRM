// src/pages/LeadSources/LeadSourceDetail.tsx
// Lead source detail in the Planora template layout (a workflow-style detail:
// page head with status and actions, KPI strip, segmented sections, settings
// rows with toggles, connection card and an event log table). Data loading,
// saving, test/pause/resume and webhook secret handling are unchanged.
import { canPerformAction } from "@/lib/access-control";
import { useEffect, useState, type CSSProperties } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api from "@/lib/axios";
import { useToast } from "@/components/ui/use-toast";
import TplIcon from "@/components/planora/tpl/Icon";
import { Card, CardHead, Chip, Empty, Field, PageHead, Segmented, Toggle } from "@/components/planora/tpl/ui";
import { KpiRow, TplLoading, TplNotice, TplPage } from "../Leads/tpl-kit";
import "./lead-sources-planora.css";

// ── LABEL & COLOR MAPS ─────────────────────────────────────────
const sourceTypeColors: Record<string, string> = {
    COLD_CALL: "#6366F1", EMAIL_CAMPAIGN: "#EC4899", GOOGLE_ADS: "#4285F4", REFERRAL: "#10B981",
    SOCIAL_MEDIA: "#3B82F6", TRADE_SHOW: "#F59E0B", WALK_IN: "#8B5CF6", WEBSITE: "#01ACE2",
};
const sourceTypeLabels: Record<string, string> = {
    COLD_CALL: "Cold Call", EMAIL_CAMPAIGN: "Email Campaign", GOOGLE_ADS: "Google Ads",
    REFERRAL: "Referral", SOCIAL_MEDIA: "Social Media", TRADE_SHOW: "Trade Show",
    WALK_IN: "Walk-In", WEBSITE: "Website",
};

const CONNECTION_CHIP: Record<string, { tone: string; label: string }> = {
    CONNECTED: { tone: "green", label: "Connected" },
    DISCONNECTED: { tone: "muted", label: "Disconnected" },
    CONNECTING: { tone: "blue", label: "Connecting..." },
    ERROR: { tone: "red", label: "Error" },
    EXPIRED: { tone: "amber", label: "Expired" },
};

// ── TYPES ──────────────────────────────────────────────────────
interface SourceDetail {
    id: string;
    name: string;
    slug?: string;
    description?: string;
    sourceType: string;
    category: string;
    icon?: string;
    color?: string;
    integrationStatus: string;
    integrationConfig?: any;
    webhookUrl?: string;
    apiEndpoint?: string;
    status: string;
    totalLeads: number;
    convertedLeads: number;
    totalRevenue?: number;
    costPerLead?: number;
    monthlyBudget?: number;
    autoAssign: boolean;
    assignmentMethod: string;
    assignedUserId?: string;
    sendWelcomeEmail: boolean;
    sendWelcomeSms: boolean;
    createFollowupTask: boolean;
    followupDelayMinutes: number;
    notifyAssignee: boolean;
    notificationChannels: string[];
    fieldMapping?: any;
    lastLeadAt?: string;
    lastSyncAt?: string;
    lastError?: string;
    lastErrorAt?: string;
    errorCount: number;
    createdAt: string;
    updatedAt: string;
}

interface LogEntry {
    id: string;
    eventType: string;
    status: string;
    direction: string;
    errorMessage?: string;
    processingTimeMs?: number;
    leadId?: string;
    createdAt: string;
}

// ── MAIN COMPONENT ──────────────────────────────────────────────
const LeadSourceDetail = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const canUpdateSource = canPerformAction("lead-sources", "update");
    const { toast } = useToast();

    const [source, setSource] = useState<SourceDetail | null>(null);
    const [logs, setLogs] = useState<LogEntry[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [copiedKey, setCopiedKey] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState("overview");
    const [webhookSecret, setWebhookSecret] = useState("");
    const [regeneratingSecret, setRegeneratingSecret] = useState(false);

    // Editable fields
    const [editName, setEditName] = useState("");
    const [editDescription, setEditDescription] = useState("");
    const [editCostPerLead, setEditCostPerLead] = useState("");
    const [editMonthlyBudget, setEditMonthlyBudget] = useState("");
    const [editAutoAssign, setEditAutoAssign] = useState(false);
    const [editAssignmentMethod, setEditAssignmentMethod] = useState("MANUAL_ASSIGN");
    const [editSendWelcomeEmail, setEditSendWelcomeEmail] = useState(false);
    const [editCreateFollowupTask, setEditCreateFollowupTask] = useState(true);
    const [editNotifyAssignee, setEditNotifyAssignee] = useState(true);

    const fetchSource = async () => {
        if (!id) return;
        try {
            setLoading(true);
            const [sourceRes, logsRes] = await Promise.all([
                api.get(`/lead-sources/${id}`),
                api.get(`/lead-sources/${id}/logs`, { params: { limit: 20 } }),
            ]);
            const data = sourceRes.data?.data;
            if (data) {
                setSource(data);
                setEditName(data.name);
                setEditDescription(data.description || "");
                setEditCostPerLead(data.costPerLead?.toString() || "");
                setEditMonthlyBudget(data.monthlyBudget?.toString() || "");
                setEditAutoAssign(data.autoAssign);
                setEditAssignmentMethod(data.assignmentMethod);
                setEditSendWelcomeEmail(data.sendWelcomeEmail);
                setEditCreateFollowupTask(data.createFollowupTask);
                setEditNotifyAssignee(data.notifyAssignee);
            }
            setLogs(logsRes.data?.data || []);
        } catch {
            toast({ title: "Error", description: "Failed to load source details", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { fetchSource(); }, [id]);

    const handleSave = async () => {
        if (!id) return;
        setSaving(true);
        try {
            await api.put(`/lead-sources/${id}`, {
                name: editName,
                description: editDescription || null,
                costPerLead: editCostPerLead ? parseFloat(editCostPerLead) : null,
                monthlyBudget: editMonthlyBudget ? parseFloat(editMonthlyBudget) : null,
                autoAssign: editAutoAssign,
                assignmentMethod: editAssignmentMethod,
                sendWelcomeEmail: editSendWelcomeEmail,
                createFollowupTask: editCreateFollowupTask,
                notifyAssignee: editNotifyAssignee,
            });
            toast({ title: "Saved", description: "Settings updated successfully" });
            fetchSource();
        } catch (error: any) {
            toast({
                title: "Error",
                description: error?.response?.data?.message || "Failed to save",
                variant: "destructive",
            });
        } finally {
            setSaving(false);
        }
    };

    const handleAction = async (action: string) => {
        if (!id) return;
        try {
            if (action === "pause") await api.post(`/lead-sources/${id}/pause`);
            if (action === "resume") await api.post(`/lead-sources/${id}/resume`);
            if (action === "test") {
                const res = await api.post(`/lead-sources/${id}/test`);
                toast({ title: res.data?.data?.success ? "OK" : "Issue", description: res.data?.data?.message });
                fetchSource();
                return;
            }
            toast({ title: "Success", description: `Source ${action}d` });
            fetchSource();
        } catch {
            toast({ title: "Error", description: `Failed to ${action}`, variant: "destructive" });
        }
    };

    const copyToClipboard = (text: string, key: string) => {
        navigator.clipboard.writeText(text);
        setCopiedKey(key);
        setTimeout(() => setCopiedKey(null), 2000);
    };

    const regenerateWebhookSecret = async () => {
        if (!id) return;
        try {
            setRegeneratingSecret(true);
            const response = await api.post(`/lead-sources/${id}/webhook/regenerate`);
            const secret = response.data?.data?.webhookSecret || "";
            const nextWebhookUrl = response.data?.data?.webhookUrl || source?.webhookUrl || "";
            setWebhookSecret(secret);
            if (source) {
                setSource({
                    ...source,
                    webhookUrl: nextWebhookUrl,
                });
            }
            toast({
                title: "Webhook secret regenerated",
                description: "Copy the new secret now and update your Google Ads or social integration bridge.",
            });
        } catch (error: any) {
            toast({
                title: "Error",
                description: error?.response?.data?.message || "Failed to regenerate webhook secret",
                variant: "destructive",
            });
        } finally {
            setRegeneratingSecret(false);
        }
    };

    if (loading) {
        return (
            <TplPage root="lp-page lead-source-detail-page">
                <Card>
                    <TplLoading rows={4} />
                </Card>
            </TplPage>
        );
    }

    if (!source) {
        return (
            <TplPage root="lp-page lead-source-detail-page">
                <Card>
                    <Empty
                        icon="info"
                        title="Source not found"
                        action={
                            <button type="button" className="btn soft sm" onClick={() => navigate("/leads/sources")}>
                                <TplIcon name="arrowLeft" size={15} /> Go Back
                            </button>
                        }
                    />
                </Card>
            </TplPage>
        );
    }

    const color = source.color || sourceTypeColors[source.sourceType] || "var(--accent)";
    const conn = CONNECTION_CHIP[source.integrationStatus] || CONNECTION_CHIP.DISCONNECTED;
    const conversionRate = source.totalLeads > 0 ? Math.round((source.convertedLeads / source.totalLeads) * 100) : 0;
    const settingRow = (title: string, body: string, on: boolean, set: (v: boolean) => void, icon: string, i: number) => (
        <div className="st-row rv" style={{ "--i": i } as CSSProperties}>
            <span className="st-row-ic">
                <TplIcon name={icon} size={18} />
            </span>
            <div>
                <strong>{title}</strong>
                <small>{body}</small>
            </div>
            <span>
                <Toggle on={on} onChange={set} label={title} />
            </span>
        </div>
    );

    return (
        <TplPage root="lp-page lead-source-detail-page" testId="lead-source-detail-page">
            <div>
                <button type="button" className="link-btn lsx-back" onClick={() => navigate("/leads/sources")}>
                    <TplIcon name="arrowLeft" size={14} /> Lead Sources
                </button>
            </div>
            <PageHead
                eyebrow={`${sourceTypeLabels[source.sourceType] || source.sourceType} · ${source.category === "DIGITAL" ? "Digital" : "Manual"}`}
                title={source.name}
                sub={source.description || "Lead source settings, connection and event history."}
            >
                <Chip tone={conn.tone} dot>
                    {conn.label}
                </Chip>
                {source.status !== "ACTIVE" ? <Chip tone="amber">{source.status}</Chip> : null}
                {canUpdateSource && (
                <button type="button" className="btn outline" onClick={() => handleAction("test")}>
                    <TplIcon name="zap" size={16} /> Test
                </button>
                )}
                {!canUpdateSource ? null : source.status === "ACTIVE" ? (
                    <button type="button" className="btn outline" onClick={() => handleAction("pause")}>
                        <TplIcon name="pause" size={16} /> Pause
                    </button>
                ) : (
                    <button type="button" className="btn outline" onClick={() => handleAction("resume")}>
                        <TplIcon name="play" size={16} /> Resume
                    </button>
                )}
            </PageHead>

            <KpiRow
                cards={[
                    { id: "leads", label: "Total Leads", icon: "users", value: source.totalLeads, note: `${source.convertedLeads} converted`, color },
                    { id: "conv", label: "Conversion Rate", icon: "trend", value: conversionRate, fmt: (n) => `${n}%`, note: "Converted ÷ total", color: "var(--green)", ring: conversionRate / 100 },
                    {
                        id: "revenue",
                        label: "Revenue",
                        icon: "dollar",
                        value: Math.round(Number(source.totalRevenue || 0)),
                        fmt: (n) => `$${Math.round(n).toLocaleString()}`,
                        note: "Total attributed",
                        color: "var(--amber)",
                    },
                    {
                        id: "last",
                        label: "Last Lead",
                        icon: "clock",
                        value: 0,
                        display: source.lastLeadAt ? new Date(source.lastLeadAt).toLocaleDateString() : "—",
                        note: source.lastSyncAt ? `Last sync ${new Date(source.lastSyncAt).toLocaleDateString()}` : "No sync yet",
                        color: "var(--blue)",
                    },
                ]}
            />

            <div>
                <Segmented
                    label="Lead source sections"
                    value={activeTab}
                    onChange={setActiveTab}
                    items={[
                        { value: "overview", label: "Settings", icon: "gear" },
                        { value: "connection", label: "Connection", icon: "zap" },
                        { value: "logs", label: `Logs (${logs.length})`, icon: "file" },
                    ]}
                />
            </div>

            {/* ── SETTINGS TAB ─────────────────────────── */}
            {activeTab === "overview" ? (
                <Card className="st-card" d={200}>
                    <CardHead title="General settings" sub="Name, cost per lead and marketing budget for this channel" />
                    <div className="form">
                        <div className="field-row">
                            <Field label="Source Name">
                                <input className="input" value={editName} onChange={(e) => setEditName(e.target.value)} />
                            </Field>
                            <Field label="Description">
                                <input className="input" value={editDescription} onChange={(e) => setEditDescription(e.target.value)} placeholder="Optional" />
                            </Field>
                        </div>
                        <div className="field-row">
                            <Field label="Cost Per Lead ($)">
                                <input className="input" type="number" value={editCostPerLead} onChange={(e) => setEditCostPerLead(e.target.value)} />
                            </Field>
                            <Field label="Monthly Budget ($)">
                                <input className="input" type="number" value={editMonthlyBudget} onChange={(e) => setEditMonthlyBudget(e.target.value)} />
                            </Field>
                        </div>
                    </div>
                    <CardHead title="Assignment" sub="How new leads from this source are routed" i={2} />
                    {settingRow("Auto-Assign Leads", "Assign new roofing leads to an estimator automatically.", editAutoAssign, setEditAutoAssign, "userPlus", 3)}
                    <CardHead title="Automation" sub="What happens when a lead arrives" i={4} />
                    {settingRow("Send Welcome Email", "Email the homeowner right away.", editSendWelcomeEmail, setEditSendWelcomeEmail, "mail", 5)}
                    {settingRow("Create Follow-Up Task", "Add a follow-up task, such as booking the inspection.", editCreateFollowupTask, setEditCreateFollowupTask, "check", 6)}
                    {settingRow("Notify Assigned Rep", "Send the assigned rep a notification.", editNotifyAssignee, setEditNotifyAssignee, "bell", 7)}
                    <div className="st-actions">
                        <button type="button" className="btn accent" onClick={handleSave} disabled={saving || !canUpdateSource}>
                            <TplIcon name={saving ? "refresh" : "check"} size={16} stroke={2.4} className={saving ? "spin" : undefined} />
                            Save Changes
                        </button>
                    </div>
                </Card>
            ) : null}

            {/* ── CONNECTION TAB ─────────────────────────── */}
            {activeTab === "connection" ? (
                <Card className="st-card" d={200}>
                    <CardHead title="Connection details" sub="Webhook, API endpoint and status" />
                    <TplNotice tone={source.integrationStatus === "CONNECTED" ? "accent" : source.integrationStatus === "ERROR" ? "red" : "amber"}>
                        {conn.label}
                        {source.lastError ? ` — Last error: ${source.lastError}` : ""}
                    </TplNotice>
                    <div className="form" style={{ marginTop: 18 }}>
                        {source.webhookUrl ? (
                            <Field label="Webhook URL" hint="Send a POST request with lead data to this URL to create leads automatically.">
                                <span className="lsx-copy-row">
                                    <input className="input lsx-mono" value={source.webhookUrl} readOnly />
                                    <button type="button" className="icon-btn" aria-label="Copy webhook URL" onClick={() => copyToClipboard(source.webhookUrl || "", "webhook-url")}>
                                        <TplIcon name={copiedKey === "webhook-url" ? "check" : "copy"} size={16} />
                                    </button>
                                </span>
                            </Field>
                        ) : null}
                        {source.webhookUrl ? (
                            <Field label="Webhook Secret" hint="Include this in the X-Webhook-Secret header when posting Google Ads, Meta, or website leads.">
                                <span className="lsx-copy-row">
                                    <input
                                        className="input lsx-mono"
                                        value={webhookSecret || "Click Regenerate to reveal a fresh webhook secret"}
                                        readOnly
                                    />
                                    <button type="button" className="icon-btn" aria-label="Copy webhook secret" onClick={() => copyToClipboard(webhookSecret, "webhook-secret")} disabled={!webhookSecret}>
                                        <TplIcon name={copiedKey === "webhook-secret" ? "check" : "copy"} size={16} />
                                    </button>
                                    <button type="button" className="btn outline sm" onClick={regenerateWebhookSecret} disabled={regeneratingSecret || !canUpdateSource}>
                                        <TplIcon name="refresh" size={14} className={regeneratingSecret ? "spin" : undefined} /> Regenerate
                                    </button>
                                </span>
                            </Field>
                        ) : null}
                        {source.apiEndpoint ? (
                            <Field label="API Endpoint">
                                <input className="input lsx-mono" value={source.apiEndpoint} readOnly />
                            </Field>
                        ) : null}
                    </div>
                    <dl className="lp-kv" style={{ marginTop: 18 }}>
                        <div>
                            <dt>Source Type</dt>
                            <dd>{sourceTypeLabels[source.sourceType] || source.sourceType}</dd>
                        </div>
                        <div>
                            <dt>Category</dt>
                            <dd>{source.category}</dd>
                        </div>
                        <div>
                            <dt>Connection Mode</dt>
                            <dd style={{ textTransform: "capitalize" }}>
                                {source.integrationConfig?.connection_method || (source.apiEndpoint ? "api" : source.webhookUrl ? "webhook" : "manual")}
                            </dd>
                        </div>
                        <div>
                            <dt>Created</dt>
                            <dd>{new Date(source.createdAt).toLocaleDateString()}</dd>
                        </div>
                        <div>
                            <dt>Error Count</dt>
                            <dd>{source.errorCount}</dd>
                        </div>
                    </dl>
                </Card>
            ) : null}

            {/* ── LOGS TAB ─────────────────────────────────── */}
            {activeTab === "logs" ? (
                <Card className="ct-table-card" d={200}>
                    <CardHead title="Webhook & event logs" sub={`${logs.length} recent events`} />
                    {logs.length === 0 ? (
                        <Empty icon="file" title="No logs yet" body="Events will appear here when webhooks are received or actions are taken." />
                    ) : (
                        <div className="table-wrap">
                            <table className="table ct-table">
                                <thead>
                                    <tr>
                                        <th>Event</th>
                                        <th>Status</th>
                                        <th className="hide-sm">Direction</th>
                                        <th className="hide-md">Processing</th>
                                        <th>When</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {logs.map((log, index) => (
                                        <tr key={log.id} style={{ "--i": index } as CSSProperties}>
                                            <td>
                                                <strong style={{ textTransform: "capitalize" }}>{log.eventType.replace(/_/g, " ")}</strong>
                                                {log.errorMessage ? (
                                                    <small style={{ display: "block", color: "var(--red)" }}>{log.errorMessage}</small>
                                                ) : null}
                                            </td>
                                            <td>
                                                <Chip tone={log.status === "success" ? "green" : log.status === "failed" ? "red" : "amber"} dot>
                                                    {log.status}
                                                </Chip>
                                            </td>
                                            <td className="hide-sm muted" style={{ textTransform: "capitalize" }}>{log.direction || "—"}</td>
                                            <td className="hide-md muted">{log.processingTimeMs != null ? `${log.processingTimeMs}ms` : "—"}</td>
                                            <td className="muted nowrap">{new Date(log.createdAt).toLocaleString()}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </Card>
            ) : null}
        </TplPage>
    );
};

export default LeadSourceDetail;
