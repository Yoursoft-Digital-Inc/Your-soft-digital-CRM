import React, { useState, useEffect, useMemo } from "react";
import { formatPhoneDisplay } from "@/lib/phone-format";
import { useNavigate } from "react-router-dom";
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
import { useToast } from "@/components/ui/use-toast";
import { downloadFile } from "@/features/files/services/files-service";
import { Loader2, Trash2 } from "lucide-react";
import Icon from "@/components/planora/tpl/Icon";
import Illustration from "@/components/planora/tpl/Illustrations";
import {
    Avatar as TAvatar,
    Card,
    Checkbox as TCheckbox,
    Chip,
    Menu,
    PageHead,
    SearchInput,
    Segmented,
    Select as TSelect,
} from "@/components/planora/tpl/ui";
import { KpiRow, TplLoading, TplNotice, TplPage, toneOfStatus } from "@/pages/Leads/tpl-kit";
import { houseFor } from "@/pages/dashboard/Roofing";
import { ComposeEmailSheet } from "@/features/emails/components/ComposeEmailSheet";
import { deleteInspection, getAllInspections, type InspectionEntity } from "@/features/leads/services/inspections-service";
import type { CompanyProfile } from "@/features/settings/services/settings-service";
import { getCompanyProfile } from "@/features/settings/services/settings-service";
import InspectionReportPreviewDialog from "@/components/inspections/InspectionReportPreviewDialog";
import { ensureInspectionReportFile } from "@/features/leads/utils/ensure-inspection-report-file";
import { useIsMobile } from "@/hooks/useIsMobile";
import { useCanPerformAction } from "@/hooks/usePermissionAccess";
import { cn } from "@/lib/utils";
import "./inspections-planora.css";

// ============================================
// TYPES
// ============================================

type InspectionStatus = "scheduled" | "in_progress" | "pending_report" | "completed" | "follow_up" | "cancelled";

interface Inspection {
    id: string;
    leadId: string | null;
    clientId: string | null;
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    address: string;
    inspectorName: string;
    date: string;
    time: string;
    status: InspectionStatus;
    damageRating: string | null;
    estimateStatus: string | null;
    totalEstimate: number | null;
    insuranceCompany: string | null;
    claimNumber: string | null;
    stormDamage: boolean;
    inspectionType: string;
}

interface EmailComposerState {
    recipientEmail: string;
    recipientName: string;
    subject: string;
    clientId?: string;
    leadId?: string;
    attachments: File[];
}

// ============================================
// HELPERS
// ============================================

const statusConfig: Record<InspectionStatus, { label: string; tone: string }> = {
    scheduled: { label: "Scheduled", tone: "blue" },
    in_progress: { label: "In Progress", tone: "amber" },
    pending_report: { label: "Pending Report", tone: "pink" },
    completed: { label: "Completed", tone: "green" },
    follow_up: { label: "Follow Up", tone: "red" },
    cancelled: { label: "Cancelled", tone: "muted" },
};

/** Template chip tone for an inspection status (falls back to the shared CRM status tones). */
const statusTone = (status: InspectionStatus) => statusConfig[status]?.tone || toneOfStatus(status);

function formatDate(dateStr: string): string {
    try {
        const d = new Date(dateStr);
        return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    } catch {
        return dateStr;
    }
}

function formatTime(dateStr: string): string {
    try {
        const d = new Date(dateStr);
        return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
    } catch {
        return "";
    }
}

function isSameLocalDay(dateStr: string, compareDate: Date): boolean {
    const date = new Date(dateStr);
    return (
        date.getFullYear() === compareDate.getFullYear() &&
        date.getMonth() === compareDate.getMonth() &&
        date.getDate() === compareDate.getDate()
    );
}

function isWithinCurrentWeek(dateStr: string, now: Date): boolean {
    const date = new Date(dateStr);
    const weekStart = new Date(now);
    weekStart.setHours(0, 0, 0, 0);
    weekStart.setDate(now.getDate() - now.getDay());

    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 7);

    return date >= weekStart && date < weekEnd;
}

function mapInspectionStatus(raw: InspectionEntity): InspectionStatus {
    const est = (raw.estimateStatus || "").toLowerCase();
    if (est === "completed" || est === "done") return "completed";
    if (est === "pending" || est === "pending_report") return "pending_report";
    if (est === "in_progress") return "in_progress";
    if (est === "follow_up") return "follow_up";
    if (est === "cancelled") return "cancelled";
    // If has inspection date in the future → scheduled
    if (raw.inspectionDate) {
        const d = new Date(raw.inspectionDate);
        if (d > new Date()) return "scheduled";
    }
    return "scheduled";
}

function mapApiInspection(raw: InspectionEntity): Inspection {
    const lead = raw.lead;
    const client = raw.client;
    const customerName = lead
        ? `${lead.firstName || ""} ${lead.lastName || ""}`.trim() || lead.companyName || "Unknown"
        : client?.clientName || client?.companyName || "Unknown";
    const address = lead
        ? [lead.propertyAddress, lead.city, lead.state, lead.zipCode].filter(Boolean).join(", ")
        : [client?.streetAddress, client?.city, client?.province, client?.postalCode].filter(Boolean).join(", ");

    return {
        id: raw.id,
        leadId: raw.leadId,
        clientId: raw.clientId,
        customerName,
        customerEmail: lead?.email || client?.primaryEmail || "",
        customerPhone: lead?.phone || client?.primaryPhone || "",
        address,
        inspectorName: raw.inspectorName || "Unassigned",
        date: raw.inspectionDate || raw.createdAt,
        time: raw.inspectionDate || raw.createdAt,
        status: mapInspectionStatus(raw),
        damageRating: raw.overallDamageRating,
        estimateStatus: raw.estimateStatus,
        totalEstimate: raw.totalEstimate,
        insuranceCompany: lead?.insuranceCompanyName || client?.insuranceCompanyName || null,
        claimNumber: lead?.claimNumber || null,
        stormDamage: raw.stormDamageFound || false,
        inspectionType: raw.inspectionType || "Initial",
    };
}



// ============================================
// MAIN COMPONENT
// ============================================

const InspectionList = () => {
    const navigate = useNavigate();
    const { toast } = useToast();
    const { isMobile, isTablet } = useIsMobile();
    const canUpdateInspections = useCanPerformAction("leads", "update");
    const canDeleteInspections = useCanPerformAction("leads", "delete");

    // State
    const [inspectionRecords, setInspectionRecords] = useState<InspectionEntity[]>([]);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState("all");
    const [searchQuery, setSearchQuery] = useState("");
    const [filterInspector, setFilterInspector] = useState("all");
    const [filterStatus, setFilterStatus] = useState("all");
    const [filterInspectionType, setFilterInspectionType] = useState("all");
    const [filterDamageType, setFilterDamageType] = useState("all");
    const [selectedRows, setSelectedRows] = useState<Set<string>>(new Set());
    const [pendingDelete, setPendingDelete] = useState<Inspection[] | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [loadError, setLoadError] = useState(false);
    const [reportGeneratingId, setReportGeneratingId] = useState<string | null>(null);
    const [reportPreviewOpen, setReportPreviewOpen] = useState(false);
    const [reportPreviewUrl, setReportPreviewUrl] = useState<string | null>(null);
    const [reportFileId, setReportFileId] = useState<string | null>(null);
    const [reportFileName, setReportFileName] = useState("inspection-report.pdf");
    const [reportSubtitle, setReportSubtitle] = useState("Inspection report");
    const [emailSheetOpen, setEmailSheetOpen] = useState(false);
    const [emailPrefillInProgress, setEmailPrefillInProgress] = useState(false);
    const [emailPreparingId, setEmailPreparingId] = useState<string | null>(null);
    const [emailComposerState, setEmailComposerState] = useState<EmailComposerState>({
        recipientEmail: "",
        recipientName: "",
        subject: "",
        attachments: [],
    });
    const companyProfileRef = React.useRef<CompanyProfile | null>(null);
    const reportPreviewUrlRef = React.useRef<string | null>(null);

    // Fetch data
    useEffect(() => {
        const fetchData = async () => {
            try {
                setLoading(true);
                const data = await getAllInspections();
                setInspectionRecords(data);
                setLoadError(false);
            } catch {
                setInspectionRecords([]);
                setLoadError(true);
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, []);

    useEffect(() => {
        return () => {
            if (reportPreviewUrlRef.current) {
                URL.revokeObjectURL(reportPreviewUrlRef.current);
                reportPreviewUrlRef.current = null;
            }
        };
    }, []);

    const inspections = useMemo(() => inspectionRecords.map(mapApiInspection), [inspectionRecords]);

    const ensureCompanyProfile = async () => {
        if (companyProfileRef.current) return companyProfileRef.current;
        const profile = await getCompanyProfile();
        companyProfileRef.current = profile;
        return profile;
    };

    const updateReportPreview = (previewUrl: string, fileId: string, fileName: string, subtitle: string) => {
        if (reportPreviewUrlRef.current) {
            URL.revokeObjectURL(reportPreviewUrlRef.current);
        }
        reportPreviewUrlRef.current = previewUrl;
        setReportFileId(fileId);
        setReportFileName(fileName);
        setReportSubtitle(subtitle);
        setReportPreviewUrl(previewUrl);
    };

    const handleDownloadReport = async () => {
        if (!reportFileId) return;

        try {
            await downloadFile(reportFileId, reportFileName);
        } catch {
            toast({
                title: "Download failed",
                description: "We couldn't download the inspection PDF right now.",
                variant: "destructive",
            });
        }
    };

    const handlePreviewReport = async (inspection: Inspection) => {
        const rawInspection = inspectionRecords.find((record) => record.id === inspection.id);
        if (!rawInspection) {
            toast({
                title: "Inspection not found",
                description: "We couldn't find the inspection details needed to build the PDF.",
                variant: "destructive",
            });
            return;
        }

        setReportGeneratingId(inspection.id);
        setReportPreviewOpen(true);
        if (reportPreviewUrlRef.current) {
            URL.revokeObjectURL(reportPreviewUrlRef.current);
            reportPreviewUrlRef.current = null;
        }
        setReportPreviewUrl(null);
        setReportFileId(null);

        try {
            const companyProfile = await ensureCompanyProfile();
            const result = await ensureInspectionReportFile({
                inspection: rawInspection,
                companyProfile,
                reuseExisting: true,
                snapshotOverrides: {
                    customerName: inspection.customerName,
                    customerEmail: inspection.customerEmail,
                    customerPhone: inspection.customerPhone,
                    propertyAddress: inspection.address,
                    insuranceCompany: inspection.insuranceCompany,
                    claimNumber: inspection.claimNumber,
                },
            });
            updateReportPreview(
                result.previewUrl,
                result.fileId,
                result.fileName,
                inspection.customerName || "Inspection report",
            );
            toast({
                title: result.created ? "Inspection PDF ready" : "Inspection PDF opened",
                description: result.created
                    ? "The report was generated, saved to CRM files, and opened here for review."
                    : "The saved inspection PDF is open here for review.",
            });
        } catch {
            setReportPreviewOpen(false);
            toast({
                title: "PDF generation failed",
                description: "We couldn't open the inspection PDF right now.",
                variant: "destructive",
            });
        } finally {
            setReportGeneratingId(null);
        }
    };

    const handleEmailReport = async (inspection: Inspection) => {
        const rawInspection = inspectionRecords.find((record) => record.id === inspection.id);
        if (!rawInspection) {
            toast({
                title: "Inspection not found",
                description: "We couldn't find the inspection details needed to prepare the email.",
                variant: "destructive",
            });
            return;
        }

        if (!inspection.customerEmail.trim()) {
            toast({
                title: "Customer email missing",
                description: "Add a customer email address before sending the inspection report.",
                variant: "destructive",
            });
            return;
        }

        setEmailComposerState({
            recipientEmail: inspection.customerEmail,
            recipientName: inspection.customerName,
            subject: `Inspection Report - ${inspection.customerName || "Customer"}`,
            clientId: rawInspection.clientId || undefined,
            leadId: rawInspection.leadId || undefined,
            attachments: [],
        });
        setEmailSheetOpen(true);
        setEmailPrefillInProgress(true);
        setEmailPreparingId(inspection.id);

        let previewUrlToCleanup: string | null = null;

        try {
            const companyProfile = await ensureCompanyProfile();
            const result = await ensureInspectionReportFile({
                inspection: rawInspection,
                companyProfile,
                reuseExisting: true,
                snapshotOverrides: {
                    customerName: inspection.customerName,
                    customerEmail: inspection.customerEmail,
                    customerPhone: inspection.customerPhone,
                    propertyAddress: inspection.address,
                    insuranceCompany: inspection.insuranceCompany,
                    claimNumber: inspection.claimNumber,
                },
            });

            previewUrlToCleanup = result.previewUrl;
            const response = await fetch(result.previewUrl);
            const reportBlob = await response.blob();
            const reportAttachment = new File([reportBlob], result.fileName, {
                type: "application/pdf",
            });

            setEmailComposerState({
                recipientEmail: inspection.customerEmail,
                recipientName: inspection.customerName,
                subject: `Inspection Report - ${inspection.customerName || "Customer"}`,
                clientId: rawInspection.clientId || undefined,
                leadId: rawInspection.leadId || undefined,
                attachments: [reportAttachment],
            });

            toast({
                title: result.created ? "Inspection PDF attached" : "Inspection report attached",
                description: result.created
                    ? "The report was generated and attached to the email draft."
                    : "The latest saved inspection report is attached to the email draft.",
            });
        } catch {
            toast({
                title: "Email draft incomplete",
                description: "We opened the email panel, but couldn't attach the inspection PDF right now.",
                variant: "destructive",
            });
        } finally {
            if (previewUrlToCleanup) {
                URL.revokeObjectURL(previewUrlToCleanup);
            }
            setEmailPrefillInProgress(false);
            setEmailPreparingId(null);
        }
    };

    // Computed values
    const inspectors = useMemo(() => {
        const names = new Set(inspections.map((i) => i.inspectorName));
        return Array.from(names).filter(Boolean);
    }, [inspections]);

    const inspectionTypes = useMemo(() => {
        return Array.from(new Set(inspections.map((inspection) => inspection.inspectionType))).filter(Boolean).sort();
    }, [inspections]);

    const stats = useMemo(() => {
        const now = new Date();
        return {
            total: inspections.length,
            todayScheduled: inspections.filter((i) => isSameLocalDay(i.date, now)).length,
            thisWeek: inspections.filter((i) => isWithinCurrentWeek(i.date, now)).length,
            pendingReport: inspections.filter((i) => i.status === "pending_report").length,
            completed: inspections.filter((i) => i.status === "completed").length,
            followUp: inspections.filter((i) => i.status === "follow_up").length,
            damageFound: inspections.filter((i) => i.stormDamage || i.damageRating === "HIGH").length,
        };
    }, [inspections]);

    /** Inspections per month for the last six months (KPI sparklines). */
    const monthlySeries = (match: (inspection: Inspection) => boolean) => {
        const now = new Date();
        return Array.from({ length: 6 }, (_, offset) => {
            const month = new Date(now.getFullYear(), now.getMonth() - (5 - offset), 1);
            return inspections.filter((inspection) => {
                const date = new Date(inspection.date);
                return date.getFullYear() === month.getFullYear() && date.getMonth() === month.getMonth() && match(inspection);
            }).length;
        });
    };

    const filteredInspections = useMemo(() => {
        let list = [...inspections];

        // Tab filter
        if (activeTab === "today") {
            const now = new Date();
            list = list.filter((i) => isSameLocalDay(i.date, now));
        } else if (activeTab === "this_week") {
            const now = new Date();
            list = list.filter((i) => isWithinCurrentWeek(i.date, now));
        } else if (activeTab === "pending_report") {
            list = list.filter((i) => i.status === "pending_report");
        } else if (activeTab === "completed") {
            list = list.filter((i) => i.status === "completed");
        }

        // Search
        if (searchQuery) {
            const q = searchQuery.toLowerCase();
            list = list.filter(
                (i) =>
                    i.customerName.toLowerCase().includes(q) ||
                    i.id.toLowerCase().includes(q) ||
                    i.address.toLowerCase().includes(q) ||
                    i.inspectorName.toLowerCase().includes(q) ||
                    i.customerEmail.toLowerCase().includes(q) ||
                    i.inspectionType.toLowerCase().includes(q)
            );
        }

        // Filters
        if (filterInspector !== "all") list = list.filter((i) => i.inspectorName === filterInspector);
        if (filterStatus !== "all") list = list.filter((i) => i.status === filterStatus);
        if (filterInspectionType !== "all") list = list.filter((i) => i.inspectionType === filterInspectionType);
        if (filterDamageType !== "all") {
            if (filterDamageType === "storm") list = list.filter((i) => i.stormDamage);
            else if (filterDamageType === "hail") list = list.filter((i) => i.damageRating === "HIGH");
            else if (filterDamageType === "insurance") list = list.filter((i) => i.insuranceCompany);
        }

        return list;
    }, [inspections, activeTab, searchQuery, filterInspector, filterStatus, filterInspectionType, filterDamageType]);

    const toggleSelectAll = () => {
        if (selectedRows.size === filteredInspections.length) {
            setSelectedRows(new Set());
        } else {
            setSelectedRows(new Set(filteredInspections.map((i) => i.id)));
        }
    };

    const toggleSelectRow = (id: string) => {
        setSelectedRows((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const tabs = [
        { id: "all", label: "All", count: stats.total },
        { id: "today", label: "Today", count: stats.todayScheduled },
        { id: "this_week", label: "This Week", count: stats.thisWeek },
        { id: "pending_report", label: "Pending Report", count: stats.pendingReport },
        { id: "completed", label: "Completed", count: stats.completed },
    ];

    const exportInspections = () => {
        const rows = [
            ["Inspection ID", "Client", "Property Address", "Inspector", "Type", "Date", "Status", "Damage Rating"],
            ...filteredInspections.map((inspection) => [
                inspection.id,
                inspection.customerName,
                inspection.address,
                inspection.inspectorName,
                inspection.inspectionType,
                formatDate(inspection.date),
                statusConfig[inspection.status].label,
                inspection.damageRating || "",
            ]),
        ];
        const csv = rows.map((row) => row.map((value) => {
            const text = String(value);
            const safe = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
            return `"${safe.replace(/"/g, '""')}"`;
        }).join(",")).join("\r\n");
        const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = "inspections.csv";
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    const confirmDelete = async () => {
        if (!pendingDelete?.length || deleting || !canDeleteInspections) return;
        setDeleting(true);
        const deletedIds: string[] = [];
        try {
            for (const inspection of pendingDelete) {
                await deleteInspection(inspection.id);
                deletedIds.push(inspection.id);
            }
            toast({ title: deletedIds.length === 1 ? "Inspection deleted" : `${deletedIds.length} inspections deleted` });
        } catch {
            toast({
                title: "Could not delete every inspection",
                description: `${deletedIds.length} of ${pendingDelete.length} removed. Check your access and try again.`,
                variant: "destructive",
            });
        } finally {
            if (deletedIds.length) {
                const removed = new Set(deletedIds);
                setInspectionRecords((records) => records.filter((record) => !removed.has(record.id)));
                setSelectedRows((rows) => new Set([...rows].filter((id) => !removed.has(id))));
            }
            setPendingDelete(null);
            setDeleting(false);
        }
    };

    const statusOptions = [
        { value: "all", label: "All statuses" },
        ...Object.entries(statusConfig).map(([value, config]) => ({ value, label: config.label })),
    ];
    const inspectorOptions = [{ value: "all", label: "All inspectors" }, ...inspectors.map((name) => ({ value: name, label: name }))];
    const typeOptions = [{ value: "all", label: "All types" }, ...inspectionTypes.map((type) => ({ value: type, label: type }))];
    const damageOptions = [
        { value: "all", label: "All damage / claims" },
        { value: "storm", label: "Storm damage" },
        { value: "hail", label: "High damage rating" },
        { value: "insurance", label: "Insurance claims" },
    ];
    const hasFilters = Boolean(searchQuery) || filterInspector !== "all" || filterStatus !== "all" || filterInspectionType !== "all" || filterDamageType !== "all" || activeTab !== "all";
    const clearFilters = () => {
        setSearchQuery("");
        setFilterInspector("all");
        setFilterStatus("all");
        setFilterInspectionType("all");
        setFilterDamageType("all");
        setActiveTab("all");
    };
    const allSelected = filteredInspections.length > 0 && selectedRows.size === filteredInspections.length;
    const someSelected = selectedRows.size > 0 && !allSelected;
    const compactLayout = isMobile || isTablet;

    const inspectionMenu = (inspection: Inspection) => [
        { label: "View Report", icon: "eye", run: () => void handlePreviewReport(inspection) },
        canUpdateInspections ? { label: "Edit", icon: "edit", run: () => navigate(`/inspections/${inspection.id}`) } : null,
        {
            label: emailPreparingId === inspection.id ? "Preparing email..." : "Email Report",
            icon: "mail",
            run: () => {
                if (emailPreparingId !== inspection.id) void handleEmailReport(inspection);
            },
        },
        ...(canDeleteInspections ? ["divider", { label: "Delete", icon: "trash", tone: "danger", run: () => setPendingDelete([inspection]) }] : []),
    ].filter(Boolean);

    const renderInspectionActions = (inspection: Inspection) => (
        <span className="insp-acts">
            <button
                type="button"
                className="icon-btn sm"
                onClick={() => void handlePreviewReport(inspection)}
                disabled={reportGeneratingId === inspection.id}
                aria-label={`View PDF for ${inspection.customerName}`}
                data-tip="View PDF"
            >
                {reportGeneratingId === inspection.id ? <Loader2 size={15} className="animate-spin" /> : <Icon name="eye" size={16} />}
            </button>
            {canUpdateInspections ? (
                <button
                    type="button"
                    className="icon-btn sm"
                    onClick={() => navigate(`/inspections/${inspection.id}`)}
                    aria-label={`Edit ${inspection.customerName} inspection`}
                    data-tip="Edit"
                >
                    <Icon name="edit" size={16} />
                </button>
            ) : null}
            <Menu label={`Actions for ${inspection.customerName}`} items={inspectionMenu(inspection)} />
        </span>
    );

    const emptyState = (
        <div className="empty insp-empty">
            <Illustration name="inspection" className="insp-empty-art" />
            <strong>{inspections.length === 0 ? "No inspections yet" : "No inspections found"}</strong>
            <p>{inspections.length === 0 ? "Scheduled roof inspections and their reports will appear here." : "Try adjusting your filters"}</p>
            {hasFilters && inspections.length > 0 ? (
                <button type="button" className="btn sm soft" onClick={clearFilters}>
                    Clear filters
                </button>
            ) : null}
        </div>
    );

    let listBody: React.ReactNode;
    if (loading) {
        listBody = <TplLoading rows={5} />;
    } else if (filteredInspections.length === 0) {
        listBody = emptyState;
    } else if (compactLayout) {
        listBody = (
            <div className="insp-mlist">
                <div className="insp-mlist-head">
                    <span>
                        <b>{filteredInspections.length}</b> inspection{filteredInspections.length === 1 ? "" : "s"}
                    </span>
                    <TCheckbox checked={allSelected} mixed={someSelected} onChange={toggleSelectAll} label="Select all inspections" />
                </div>
                {filteredInspections.map((inspection, index) => {
                    const status = statusConfig[inspection.status];
                    return (
                        <article key={inspection.id} className={cn("insp-mcard", selectedRows.has(inspection.id) && "sel")} style={{ "--i": index } as React.CSSProperties}>
                            <div className="insp-mcard-top">
                                <button type="button" className="insp-mcard-main" onClick={() => navigate(`/inspections/${inspection.id}`)}>
                                    <span className="insp-house" aria-hidden="true">
                                        <img src={houseFor(index)} alt="" loading="lazy" />
                                    </span>
                                    <span className="insp-mcard-name">
                                        <strong>{inspection.customerName}</strong>
                                        <small>{formatPhoneDisplay(inspection.customerPhone) || inspection.customerEmail || "No contact info"}</small>
                                    </span>
                                </button>
                                <TCheckbox checked={selectedRows.has(inspection.id)} onChange={() => toggleSelectRow(inspection.id)} label={`Select ${inspection.customerName}`} />
                            </div>
                            <p className="insp-addr">
                                <Icon name="pin" size={14} />
                                <span>{inspection.address || "No address added"}</span>
                            </p>
                            <div className="insp-chips">
                                <Chip tone={statusTone(inspection.status)} dot>{status.label}</Chip>
                                <Chip tone="muted">{inspection.inspectionType}</Chip>
                                {inspection.damageRating ? <Chip tone="pink">Damage: {inspection.damageRating}</Chip> : null}
                                {inspection.stormDamage ? <Chip tone="red">Storm Damage</Chip> : null}
                                {inspection.insuranceCompany ? <Chip tone="amber">Insurance</Chip> : null}
                            </div>
                            <dl className="insp-kv">
                                <div><dt>Inspector</dt><dd>{inspection.inspectorName}</dd></div>
                                <div><dt>Date</dt><dd>{formatDate(inspection.date)}</dd></div>
                                <div><dt>Time</dt><dd>{formatTime(inspection.time) || "Time pending"}</dd></div>
                            </dl>
                            <div className="insp-mcard-foot">{renderInspectionActions(inspection)}</div>
                        </article>
                    );
                })}
            </div>
        );
    } else {
        listBody = (
            <div className="table-wrap rv" style={{ "--i": 2 } as React.CSSProperties}>
                <table className="table ct-table insp-table">
                    <thead>
                        <tr>
                            <th className="th-check">
                                <TCheckbox checked={allSelected} mixed={someSelected} onChange={toggleSelectAll} label="Select all inspections" />
                            </th>
                            <th>Property</th>
                            <th>Client</th>
                            <th>Inspector</th>
                            <th className="hide-md">Type</th>
                            <th>Date / Time</th>
                            <th>Status</th>
                            <th className="hide-md">Damage</th>
                            <th aria-label="Actions" />
                        </tr>
                    </thead>
                    <tbody key={activeTab}>
                        {filteredInspections.map((inspection, index) => {
                            const status = statusConfig[inspection.status];
                            return (
                                <tr
                                    key={inspection.id}
                                    className={cn("click", selectedRows.has(inspection.id) && "sel")}
                                    style={{ "--i": index } as React.CSSProperties}
                                    onClick={() => navigate(`/inspections/${inspection.id}`)}
                                >
                                    <td className="th-check" onClick={(event) => event.stopPropagation()}>
                                        <TCheckbox checked={selectedRows.has(inspection.id)} onChange={() => toggleSelectRow(inspection.id)} label={`Select ${inspection.customerName}`} />
                                    </td>
                                    <td>
                                        <span className="insp-prop">
                                            <span className="insp-house" aria-hidden="true">
                                                <img src={houseFor(index)} alt="" loading="lazy" />
                                            </span>
                                            <span>
                                                <strong title={inspection.address}>{inspection.address || "No address added"}</strong>
                                                <small title={inspection.id}>Inspection {inspection.id.length > 14 ? `${inspection.id.slice(0, 12)}…` : inspection.id}</small>
                                            </span>
                                        </span>
                                    </td>
                                    <td>
                                        <div className="person">
                                            <div>
                                                <strong>{inspection.customerName}</strong>
                                                <small>{formatPhoneDisplay(inspection.customerPhone) || inspection.customerEmail || "—"}</small>
                                            </div>
                                        </div>
                                    </td>
                                    <td>
                                        <span className="insp-owner">
                                            <TAvatar name={inspection.inspectorName} size={26} />
                                            <span>{inspection.inspectorName}</span>
                                        </span>
                                    </td>
                                    <td className="hide-md">
                                        <Chip tone="accent" className="sm">{inspection.inspectionType}</Chip>
                                    </td>
                                    <td className="nowrap">
                                        <span className="insp-when">
                                            <strong>{formatDate(inspection.date)}</strong>
                                            <small>{formatTime(inspection.time)}</small>
                                        </span>
                                    </td>
                                    <td>
                                        <Chip tone={statusTone(inspection.status)} dot>{status.label}</Chip>
                                    </td>
                                    <td className="hide-md">
                                        <span className="insp-damage">
                                            {inspection.damageRating || "—"}
                                            {inspection.stormDamage ? <Chip tone="red" className="sm">Storm</Chip> : null}
                                        </span>
                                    </td>
                                    <td className="td-menu" onClick={(event) => event.stopPropagation()}>
                                        {renderInspectionActions(inspection)}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        );
    }

    return (
        <TplPage root="lp-page insp-page inspection-list-page">
            <PageHead title="Inspections" eyebrow="Field" sub="Manage roof inspections and damage assessments">
                <button
                    type="button"
                    className="btn outline"
                    onClick={exportInspections}
                    disabled={loading || loadError}
                    aria-label="Export"
                    data-tip="Export CSV"
                >
                    <Icon name="download" size={17} />
                    <span className="insp-hide-sm">Export</span>
                </button>
                {canUpdateInspections ? (
                    <button type="button" className="btn accent insp-show-sm" onClick={() => navigate("/inspections/new")}>
                        <Icon name="plus" size={17} />
                        Schedule
                    </button>
                ) : null}
            </PageHead>

            {loadError ? <TplNotice tone="red">Inspections could not be loaded. Refresh the page to try again.</TplNotice> : null}

            <KpiRow
                className="insp-kpis"
                cards={[
                    { id: "total", label: "Total Inspections", icon: "note", value: stats.total, note: "Inspections by month", color: "var(--accent)", bars: monthlySeries(() => true), onClick: () => setActiveTab("all") },
                    { id: "week", label: "This Week", icon: "calendar", value: stats.thisWeek, note: `${stats.todayScheduled} scheduled today`, color: "var(--blue)", onClick: () => setActiveTab("this_week") },
                    { id: "pending", label: "Pending Report", icon: "file", value: stats.pendingReport, note: "Waiting for a report", color: "var(--amber)", onClick: () => setActiveTab("pending_report") },
                    { id: "completed", label: "Completed", icon: "checkCircle", value: stats.completed, note: "Of all inspections", color: "var(--green)", ring: stats.total ? stats.completed / stats.total : 0, onClick: () => setActiveTab("completed") },
                    { id: "damage", label: "Damage Found", icon: "zap", value: stats.damageFound, note: `${stats.followUp} need follow up`, color: "var(--red)", spark: monthlySeries((inspection) => inspection.stormDamage || inspection.damageRating === "HIGH") },
                ]}
            />

            <Card className="ct-table-card insp-card" d={300}>
                <div className="ct-status rv" style={{ "--i": 0 } as React.CSSProperties}>
                    <Segmented
                        size="sm"
                        label="Inspection views"
                        value={activeTab}
                        onChange={setActiveTab}
                        items={tabs.map((tab) => ({ value: tab.id, label: tab.label, count: tab.count }))}
                    />
                </div>

                <div className="toolbar insp-toolbar rv" style={{ "--i": 1 } as React.CSSProperties}>
                    <SearchInput value={searchQuery} onChange={setSearchQuery} placeholder="Search by ID, client, inspector, or address..." />
                    <span className="grow" />
                    <TSelect value={filterInspector} onChange={setFilterInspector} label="Inspector" icon="user" options={inspectorOptions} />
                    <TSelect value={filterStatus} onChange={setFilterStatus} label="Status" options={statusOptions} />
                    <TSelect value={filterInspectionType} onChange={setFilterInspectionType} label="Inspection Type" options={typeOptions} />
                    <TSelect value={filterDamageType} onChange={setFilterDamageType} label="Damage / Claims" icon="zap" align="end" options={damageOptions} />
                </div>

                {selectedRows.size > 0 ? (
                    <div className="bulkbar">
                        <TCheckbox checked mixed={!allSelected} onChange={() => setSelectedRows(new Set())} label="Clear selection" />
                        <span className="grow">{selectedRows.size} selected</span>
                        <button type="button" className="btn sm outline" onClick={() => setSelectedRows(new Set())}>
                            Clear
                        </button>
                        {canDeleteInspections ? (
                            <button type="button" className="btn sm outline insp-danger" onClick={() => setPendingDelete(inspections.filter((inspection) => selectedRows.has(inspection.id)))}>
                                <Icon name="trash" size={15} /> Delete
                            </button>
                        ) : null}
                    </div>
                ) : null}

                {listBody}
            </Card>

            <AlertDialog open={pendingDelete !== null} onOpenChange={(open) => { if (!open && !deleting) setPendingDelete(null); }}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete {pendingDelete?.length === 1 ? "inspection" : "inspections"}?</AlertDialogTitle>
                        <AlertDialogDescription>
                            {pendingDelete?.length === 1
                                ? "This inspection record will be permanently removed."
                                : `${pendingDelete?.length || 0} selected inspection records will be permanently removed.`}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
                        <AlertDialogAction disabled={deleting || !canDeleteInspections} className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={(event) => { event.preventDefault(); void confirmDelete(); }}>
                            {deleting ? <Loader2 size={15} className="mr-2 animate-spin" /> : <Trash2 size={15} className="mr-2" />}
                            {deleting ? "Deleting..." : "Delete"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <InspectionReportPreviewDialog
                open={reportPreviewOpen}
                onOpenChange={setReportPreviewOpen}
                pdfUrl={reportPreviewUrl}
                fileName={reportFileName}
                title="Inspection Report Preview"
                subtitle={reportSubtitle}
                loading={reportGeneratingId !== null}
                onDownload={() => void handleDownloadReport()}
            />

            <ComposeEmailSheet
                isOpen={emailSheetOpen}
                onClose={() => {
                    setEmailSheetOpen(false);
                    setEmailPrefillInProgress(false);
                }}
                defaultRecipientEmail={emailComposerState.recipientEmail}
                defaultRecipientName={emailComposerState.recipientName}
                defaultSubject={emailComposerState.subject}
                initialAttachments={emailComposerState.attachments}
                prefillInProgress={emailPrefillInProgress}
                prefillStatusText="Generating the latest inspection PDF and attaching it to this email."
                clientId={emailComposerState.clientId}
                leadId={emailComposerState.leadId}
            />
        </TplPage>
    );
};

export default InspectionList;
