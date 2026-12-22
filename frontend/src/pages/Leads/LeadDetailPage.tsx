import { useEffect, useState, useCallback, useRef, useId } from "react";
import { formatPhoneDisplay } from "@/lib/phone-format";
import { useParams, useNavigate, useLocation, Link } from "react-router-dom";
// import { Sidebar } from "@/components/Sidebar"; // Removed: global sidebar in App.tsx
import {
    Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import AddressAutocompleteInput from "@/components/address/AddressAutocompleteInput";
import InspectionEditor from "@/components/inspections/InspectionEditor";
import {
    Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle
} from "@/components/ui/dialog";
import { FormAside } from "@/components/forms/FormShell";
import { useToast } from "@/hooks/use-toast";
import { canPerformAction } from "@/lib/access-control";
import { getLeadById, updateLead, convertLead, setLeadEstimationMethod, getInspectionsByLeadId, deleteInspection, getInsuranceClaimsByLeadId, createInsuranceClaim, updateInsuranceClaim, deleteInsuranceClaim, type LeadEntity } from "@/features/leads";
import { getFiles, downloadFile, type FileResponse } from "@/features/files/services/files-service";
import { getProjects } from "@/features/projects/services/projects-service";
import { getTasks } from "@/features/tasks/services/tasks-service";
import { getQuotes } from "@/features/quotes/services/quotes-service";
import { getEmails } from "@/features/emails/services/emails-service";
import { ComposeEmailSheet } from "@/features/emails/components/ComposeEmailSheet";
import { ActivityTimeline } from "@/components/ActivityTimeline";
import { useIsMobile } from "@/hooks/useIsMobile";
import {
    readLeadDetailNavigationState,
    saveLeadDetailNavigationState,
    type LeadDetailNavigationState,
} from "@/features/leads/lead-detail-navigation";
import {
    ArrowLeft, Loader2, Mail, Phone, MapPin, Building2, Globe, Briefcase,
    Tag, Calendar, Clock, DollarSign, TrendingUp, Thermometer, User, Users,
    FileText, MessageSquare, CheckSquare, Activity, MoreHorizontal,
    UserPlus, ArrowRightLeft, Star, Pencil, Send, ExternalLink, Flame, Search, Plus, Trash2, Eye,
    Snowflake, Zap, X, CheckCircle2, Home, Wrench, Shield, HardHat,
    ClipboardList, Banknote, AlertTriangle, FolderOpen, Download
} from "lucide-react";

// ── Interfaces ──────────────────────────────────────────────────────────

type LeadData = LeadEntity & { convertedToClientId?: string | null };

function LeadDocumentDownloadButton({ file }: { file: Pick<FileResponse, "id" | "name" | "originalName"> }) {
    const [isDownloading, setIsDownloading] = useState(false);
    const { toast } = useToast();
    const fileName = file.originalName || file.name || "document";

    const handleDownload = async () => {
        if (isDownloading) return;
        setIsDownloading(true);
        try {
            await downloadFile(file.id, fileName);
        } catch {
            toast({
                title: "Download failed",
                description: `Unable to download "${fileName}". Please try again.`,
                variant: "destructive",
            });
        } finally {
            setIsDownloading(false);
        }
    };

    return (
        <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8 shrink-0 text-primary hover:text-teal"
            onClick={handleDownload}
            disabled={isDownloading}
            aria-label={`Download ${fileName}`}
            aria-busy={isDownloading}
            title={`Download ${fileName}`}
        >
            {isDownloading
                ? <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                : <Download size={14} aria-hidden="true" />}
        </Button>
    );
}

interface NoteEntry {
    id: number;
    content: string;
    date: string;
    author: string;
}

const STRUCTURED_NOTE_REGEX = /^\[(.+?) \| (.+?)\]\n([\s\S]+)$/;

// ── Helpers ─────────────────────────────────────────────────────────────

const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
    NEW: { label: "New", color: "text-blue-700", bg: "bg-blue-50 border-blue-200" },
    CONTACTED: { label: "Contacted", color: "text-cyan-700", bg: "bg-cyan-50 border-cyan-200" },
    QUALIFIED: { label: "Qualified", color: "text-violet-700", bg: "bg-violet-50 border-violet-200" },
    PROPOSAL: { label: "Proposal", color: "text-amber-700", bg: "bg-amber-50 border-amber-200" },
    NEGOTIATION: { label: "Negotiation", color: "text-orange-700", bg: "bg-orange-50 border-orange-200" },
    WON: { label: "Won", color: "text-green-700", bg: "bg-green-50 border-green-200" },
    LOST: { label: "Lost", color: "text-red-700", bg: "bg-red-50 border-red-200" },
};

const TEMP_CONFIG: Record<string, { label: string; icon: React.ElementType; color: string; bg: string }> = {
    COLD: { label: "Cold", icon: Snowflake, color: "text-blue-600", bg: "bg-blue-50" },
    WARM: { label: "Warm", icon: Flame, color: "text-amber-600", bg: "bg-amber-50" },
    HOT: { label: "Hot", icon: Zap, color: "text-red-600", bg: "bg-red-50" },
};

const formatCurrency = (val: number | string | null | undefined) => {
    if (!val) return "$0";
    const n = typeof val === "string" ? parseFloat(val) : val;
    return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(n);
};

const formatDate = (d: string | null | undefined) => {
    if (!d) return "—";
    try { return new Date(d).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }); }
    catch { return "—"; }
};

const formatDateTime = (d: string | Date | null | undefined) => {
    if (!d) return "—";
    try {
        return new Date(d).toLocaleString("en-US", {
            year: "numeric",
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
        });
    } catch {
        return "—";
    }
};

const timeAgo = (d: string | null | undefined) => {
    if (!d) return "—";
    try {
        const diff = Date.now() - new Date(d).getTime();
        const mins = Math.floor(diff / 60000);
        if (mins < 60) return `${mins}m ago`;
        const hrs = Math.floor(mins / 60);
        if (hrs < 24) return `${hrs}h ago`;
        const days = Math.floor(hrs / 24);
        if (days < 30) return `${days}d ago`;
        return formatDate(d);
    } catch { return "—"; }
};

const getInitials = (first: string, last: string) =>
    `${(first || "")[0] || ""}${(last || "")[0] || ""}`.toUpperCase() || "LD";

const dedupeById = <T extends { id: string }>(items: T[]) => {
    const seen = new Map<string, T>();
    for (const item of items) {
        seen.set(item.id, item);
    }
    return Array.from(seen.values());
};

const sortByNewest = <T extends Record<string, any>>(items: T[], ...fields: string[]) =>
    [...items].sort((a, b) => {
        const aTime = fields.map((field) => a?.[field]).find(Boolean);
        const bTime = fields.map((field) => b?.[field]).find(Boolean);
        return new Date(bTime || 0).getTime() - new Date(aTime || 0).getTime();
    });

const getStoredUserName = () => {
    if (typeof window === "undefined") return "ZODO Team";
    try {
        const storedUser = JSON.parse(window.localStorage.getItem("user") || "{}");
        const firstName = String(storedUser?.firstName || storedUser?.user?.firstName || "").trim();
        const lastName = String(storedUser?.lastName || storedUser?.user?.lastName || "").trim();
        const fullName = `${firstName} ${lastName}`.trim();
        return fullName || "ZODO Team";
    } catch {
        return "ZODO Team";
    }
};

const parseLeadNotes = (
    rawNotes: string | null | undefined,
    fallbackAuthor: string,
    fallbackDate: string,
): NoteEntry[] => {
    const normalizedNotes = String(rawNotes || "").trim();
    if (!normalizedNotes) return [];

    const blocks = normalizedNotes.split(/\n{2,}(?=\[[^\n]+\s\|\s[^\n]+\]\n)/);

    return blocks
        .map((block, index) => {
            const trimmedBlock = block.trim();
            const match = trimmedBlock.match(STRUCTURED_NOTE_REGEX);

            if (match) {
                return {
                    id: index + 1,
                    date: match[1].trim(),
                    author: match[2].trim(),
                    content: match[3].trim(),
                };
            }

            return {
                id: index + 1,
                date: fallbackDate,
                author: fallbackAuthor,
                content: trimmedBlock,
            };
        })
        .filter((entry) => entry.content);
};

const serializeLeadNotes = (entries: NoteEntry[]) =>
    entries
        .map((entry) => `[${entry.date} | ${entry.author}]\n${entry.content.trim()}`)
        .join("\n\n");

// ── Pipeline Progress ───────────────────────────────────────────────────

const PIPELINE_STAGES = ["NEW", "CONTACTED", "QUALIFIED", "PROPOSAL", "NEGOTIATION"];

const PipelineProgress = ({ currentStatus }: { currentStatus: string }) => {
    const idx = PIPELINE_STAGES.indexOf(currentStatus);
    const isTerminal = currentStatus === "WON" || currentStatus === "LOST";

    // One column per stage: the label sits centred under its own circle at every width.
    return (
        <ol className="grid grid-cols-5" aria-label="Pipeline stage">
            {PIPELINE_STAGES.map((stage, i) => {
                const active = !isTerminal && i <= idx;
                return (
                    <li key={stage} className="relative flex flex-col items-center gap-1.5" aria-current={!isTerminal && i === idx ? "step" : undefined}>
                        {i > 0 && <span aria-hidden className={`absolute left-0 right-1/2 top-3.5 h-0.5 -translate-y-1/2 ${active ? "bg-primary" : "bg-gray-200"}`} />}
                        {i < PIPELINE_STAGES.length - 1 && <span aria-hidden className={`absolute left-1/2 right-0 top-3.5 h-0.5 -translate-y-1/2 ${!isTerminal && i < idx ? "bg-primary" : "bg-gray-200"}`} />}
                        <div className={`relative z-[1] w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold transition-all ${active ? "bg-primary text-primary-foreground shadow-sm" : "bg-gray-100 text-gray-500"}`}>
                            {i + 1}
                        </div>
                        <span className="max-w-full truncate text-center text-[10px] text-muted-foreground">{STATUS_CONFIG[stage]?.label}</span>
                    </li>
                );
            })}
        </ol>
    );
};

// ── Convert Dialog ──────────────────────────────────────────────────────

interface ConvertDialogProps {
    open: boolean;
    onClose: () => void;
    lead: LeadData;
    onSuccess: (clientId: string) => void;
}

const ConvertLeadDialog = ({ open, onClose, lead, onSuccess }: ConvertDialogProps) => {
    const [clientType, setClientType] = useState<"INDIVIDUAL" | "COMPANY">(lead.companyName ? "COMPANY" : "INDIVIDUAL");
    const [createContact, setCreateContact] = useState(true);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const { toast } = useToast();

    const handleConvert = async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await convertLead(lead.id, { clientType, createContact });
            toast({
                title: "🎉 Lead Converted!",
                description: `${lead.firstName} ${lead.lastName} is now a client.`,
            });
            onSuccess(data.clientId);
        } catch (err: any) {
            const msg = err?.response?.data?.message || "Conversion failed. Please try again.";
            setError(msg);
            toast({ title: "Conversion Failed", description: msg, variant: "destructive" });
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onClose}>
            <DialogContent className="zf-dialog zf-scope zf-md p-0 overflow-hidden">
                <div className="zf-split">
                    <div className="zf-split-main">
                <div className="zf-header">
                    <div className="zf-header-icon"><ArrowRightLeft size={20} /></div>
                    <DialogHeader className="zf-header-text">
                        <DialogTitle className="zf-header-title">Convert Lead to Client</DialogTitle>
                        <DialogDescription className="zf-header-desc">
                            This will create a new client from <strong>{lead.firstName} {lead.lastName}</strong>
                            {lead.companyName && <> at <strong>{lead.companyName}</strong></>}.
                            The lead will be marked as <strong>Won</strong>.
                        </DialogDescription>
                    </DialogHeader>
                </div>

                <div className="zf-body space-y-6">
                    {/* Client Type */}
                    <div className="space-y-3">
                        <Label className="text-sm font-semibold text-foreground">Client Type</Label>
                        <div className="grid grid-cols-2 gap-3">
                            <button
                                type="button"
                                onClick={() => setClientType("INDIVIDUAL")}
                                className={`p-4 rounded-lg border-2 text-center transition-all ${clientType === "INDIVIDUAL"
                                    ? "border-primary bg-primary/5 shadow-sm"
                                    : "border-gray-200 hover:border-gray-300"
                                    }`}
                            >
                                <User className={`h-6 w-6 mx-auto mb-2 ${clientType === "INDIVIDUAL" ? "text-primary" : "text-gray-400"}`} />
                                <p className={`text-sm font-medium ${clientType === "INDIVIDUAL" ? "text-primary" : "text-gray-600"}`}>Individual</p>
                                <p className="text-xs text-gray-400 mt-1">Person / Freelancer</p>
                            </button>
                            <button
                                type="button"
                                onClick={() => setClientType("COMPANY")}
                                className={`p-4 rounded-lg border-2 text-center transition-all ${clientType === "COMPANY"
                                    ? "border-primary bg-primary/5 shadow-sm"
                                    : "border-gray-200 hover:border-gray-300"
                                    }`}
                            >
                                <Building2 className={`h-6 w-6 mx-auto mb-2 ${clientType === "COMPANY" ? "text-primary" : "text-gray-400"}`} />
                                <p className={`text-sm font-medium ${clientType === "COMPANY" ? "text-primary" : "text-gray-600"}`}>Company</p>
                                <p className="text-xs text-gray-400 mt-1">Business / Organization</p>
                            </button>
                        </div>
                    </div>

                    {/* Create Contact Toggle */}
                    {clientType === "COMPANY" && (
                        <div className="flex items-center justify-between p-4 rounded-lg bg-soft border">
                            <div>
                                <Label className="text-sm font-medium text-foreground">Create Primary Contact</Label>
                                <p className="text-xs text-gray-500 mt-0.5">
                                    Add {lead.firstName} {lead.lastName} as the contact person
                                </p>
                            </div>
                            <Switch checked={createContact} onCheckedChange={setCreateContact} />
                        </div>
                    )}

                    {/* Preview */}
                    <div className="p-4 rounded-lg border bg-gray-50/50 space-y-2">
                        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">What will be created</p>
                        <div className="space-y-1.5">
                            <div className="flex items-center gap-2 text-sm">
                                <CheckCircle2 className="h-4 w-4 text-green-500" />
                                <span>New <strong>{clientType === "COMPANY" ? "Company" : "Individual"}</strong> client</span>
                            </div>
                            {clientType === "COMPANY" && createContact && (
                                <div className="flex items-center gap-2 text-sm">
                                    <CheckCircle2 className="h-4 w-4 text-green-500" />
                                    <span>Primary contact: <strong>{lead.firstName} {lead.lastName}</strong></span>
                                </div>
                            )}
                            <div className="flex items-center gap-2 text-sm">
                                <CheckCircle2 className="h-4 w-4 text-green-500" />
                                <span>Lead marked as <strong>Won</strong></span>
                            </div>
                        </div>
                    </div>

                    {error && (
                        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>
                    )}
                </div>

                <div className="zf-footer">
                    <Button data-zf-secondary onClick={onClose} disabled={loading}>Cancel</Button>
                    <Button
                        onClick={handleConvert}
                        disabled={loading}
                        data-zf-primary
                        className="gap-2"
                    >
                        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRightLeft className="h-4 w-4" />}
                        {loading ? "Converting..." : "Convert to Client"}
                    </Button>
                </div>
                    </div>
                    <FormAside variant="client" title="Win the deal" caption="Turn a qualified lead into a client record in one click." />
                </div>
            </DialogContent>
        </Dialog>
    );
};

// ── Main Page ───────────────────────────────────────────────────────────

const LeadDetailPage = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const location = useLocation();
    const { toast } = useToast();
    const { isMobile } = useIsMobile();
    const [lead, setLead] = useState<LeadData | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [activeTab, setActiveTab] = useState("overview");
    const [showConvertDialog, setShowConvertDialog] = useState(false);
    const infoSectionRef = useRef<HTMLDivElement | null>(null);
    const notesSectionRef = useRef<HTMLDivElement | null>(null);
    const activitySectionRef = useRef<HTMLDivElement | null>(null);

    // Notes state
    const [notes, setNotes] = useState<NoteEntry[]>([]);
    const [newNote, setNewNote] = useState("");
    const [isSavingNote, setIsSavingNote] = useState(false);

    // Inspections state
    const [inspections, setInspections] = useState<any[]>([]);
    const [inspectionsLoading, setInspectionsLoading] = useState(false);
    const [showInspectionDialog, setShowInspectionDialog] = useState(false);
    const [editingInspection, setEditingInspection] = useState<any | null>(null);

    // Insurance Claims state
    const [insuranceClaims, setInsuranceClaims] = useState<any[]>([]);
    const [claimsLoading, setClaimsLoading] = useState(false);
    const [showClaimDialog, setShowClaimDialog] = useState(false);
    const [editingClaim, setEditingClaim] = useState<any | null>(null);
    const [documents, setDocuments] = useState<FileResponse[]>([]);
    const [loadingDocs, setLoadingDocs] = useState(false);
    const [relatedProjects, setRelatedProjects] = useState<any[]>([]);
    const [loadingProjects, setLoadingProjects] = useState(false);
    const [relatedTasks, setRelatedTasks] = useState<any[]>([]);
    const [loadingTasks, setLoadingTasks] = useState(false);
    const [quotes, setQuotes] = useState<any[]>([]);
    const [loadingQuotes, setLoadingQuotes] = useState(false);
    const [emails, setEmails] = useState<any[]>([]);
    const [loadingEmails, setLoadingEmails] = useState(false);
    const [showComposeEmail, setShowComposeEmail] = useState(false);

    const navigationState = (location.state as LeadDetailNavigationState | null) ?? null;
    const persistedNavigationState = id ? readLeadDetailNavigationState(id) : null;
    const effectiveNavigationState = navigationState?.from ? navigationState : persistedNavigationState;
    const sourcePath = typeof effectiveNavigationState?.from === "string" ? effectiveNavigationState.from : "";
    const backLabel = effectiveNavigationState?.fromLabel || (sourcePath.startsWith("/leads/pipeline") ? "Pipeline" : "Leads");

    useEffect(() => {
        if (id && navigationState?.from) {
            saveLeadDetailNavigationState(id, navigationState);
        }
    }, [id, navigationState]);

    const handleBackNavigation = useCallback(() => {
        const currentPath = `${location.pathname}${location.search}${location.hash}`;

        if (sourcePath && sourcePath !== currentPath) {
            navigate(sourcePath);
            return;
        }

        if (typeof window !== "undefined" && window.history.length > 1) {
            navigate(-1);
            return;
        }

        navigate("/leads");
    }, [location.hash, location.pathname, location.search, navigate, sourcePath]);

    const applyLeadState = useCallback((data: LeadData) => {
        setLead(data);

        const fallbackAuthor = data.createdBy
            ? `${data.createdBy.user.firstName} ${data.createdBy.user.lastName}`.trim() || "ZODO Team"
            : "ZODO Team";
        const fallbackDate = formatDateTime(data.updatedAt || data.createdAt);

        setNotes(parseLeadNotes(data.notes, fallbackAuthor, fallbackDate));
    }, []);

    const fetchLead = useCallback(async () => {
        try {
            setIsLoading(true);
            const data = await getLeadById(id!);
            applyLeadState(data);
        } catch (err) {
            toast({ title: "Error", description: "Failed to load lead details.", variant: "destructive" });
            console.error("Failed to fetch lead:", err);
        } finally {
            setIsLoading(false);
        }
    }, [applyLeadState, id, toast]);

    useEffect(() => { fetchLead(); }, [fetchLead]);

    // Starts the lead's estimation workflow (AI estimate from the property address).
    const [startingEstimate, setStartingEstimate] = useState(false);
    const handleStartAiEstimate = async () => {
        if (!id) return;
        setStartingEstimate(true);
        try {
            const updated = await setLeadEstimationMethod(id, "AI_ESTIMATION");
            if (updated) applyLeadState(updated as LeadData);
            toast({ title: "AI estimate started", description: "The estimate runs in the background; you'll be notified when it's ready." });
        } catch (error: any) {
            toast({ title: "Could not start the estimate", description: error?.response?.data?.message || "Please try again.", variant: "destructive" });
        } finally {
            setStartingEstimate(false);
        }
    };

    // ── Inspections CRUD ─────────────────────────────────────────────────
    const fetchInspections = useCallback(async () => {
        if (!id) return;
        try {
            setInspectionsLoading(true);
            const data = await getInspectionsByLeadId(id);
            setInspections(data);
        } catch {
            console.error("Failed to fetch inspections");
        } finally {
            setInspectionsLoading(false);
        }
    }, [id]);

    useEffect(() => { fetchInspections(); }, [fetchInspections]);

    const handleDeleteInspection = async (inspectionId: string) => {
        if (!confirm("Delete this inspection?")) return;
        try {
            await deleteInspection(id!, inspectionId);
            toast({ title: "Inspection deleted" });
            fetchInspections();
        } catch {
            toast({ title: "Error", description: "Failed to delete inspection.", variant: "destructive" });
        }
    };

    // ── Insurance Claims CRUD ────────────────────────────────────────────
    const fetchClaims = useCallback(async () => {
        if (!id) return;
        try {
            setClaimsLoading(true);
            const data = await getInsuranceClaimsByLeadId(id);
            setInsuranceClaims(data);
        } catch {
            console.error("Failed to fetch insurance claims");
        } finally {
            setClaimsLoading(false);
        }
    }, [id]);

    useEffect(() => { fetchClaims(); }, [fetchClaims]);

    const fetchDocuments = useCallback(async () => {
        if (!id) return;
        try {
            setLoadingDocs(true);
            const data = await getFiles({ leadId: id, limit: 100 });
            setDocuments(Array.isArray(data) ? data : []);
        } catch {
            console.error("Failed to fetch lead documents");
        } finally {
            setLoadingDocs(false);
        }
    }, [id]);

    useEffect(() => { fetchDocuments(); }, [fetchDocuments]);

    const fetchProjects = useCallback(async () => {
        if (!id) return;
        try {
            setLoadingProjects(true);
            const data = await getProjects({ leadId: id, limit: 100 });
            setRelatedProjects(sortByNewest(Array.isArray(data) ? data : [], "updatedAt", "createdAt"));
        } catch {
            console.error("Failed to fetch lead projects");
        } finally {
            setLoadingProjects(false);
        }
    }, [id]);

    useEffect(() => { fetchProjects(); }, [fetchProjects]);

    const fetchTasks = useCallback(async () => {
        if (!relatedProjects.length) {
            setRelatedTasks([]);
            setLoadingTasks(false);
            return;
        }

        try {
            setLoadingTasks(true);
            const taskLists = await Promise.all(
                relatedProjects
                    .map((project) => project?.id)
                    .filter(Boolean)
                    .map((projectId) => getTasks({ projectId, limit: 100 }) as Promise<any[]>),
            );
            const merged = dedupeById(taskLists.flat());
            setRelatedTasks(
                [...merged].sort((a, b) => {
                    const aTime = a?.dueDate || a?.updatedAt || a?.createdAt;
                    const bTime = b?.dueDate || b?.updatedAt || b?.createdAt;
                    return new Date(aTime || 0).getTime() - new Date(bTime || 0).getTime();
                }),
            );
        } catch {
            console.error("Failed to fetch lead tasks");
        } finally {
            setLoadingTasks(false);
        }
    }, [relatedProjects]);

    useEffect(() => { fetchTasks(); }, [fetchTasks]);

    const fetchQuotes = useCallback(async () => {
        if (!id) return;
        try {
            setLoadingQuotes(true);
            const data = await getQuotes({ leadId: id, limit: 100 });
            setQuotes(sortByNewest(Array.isArray(data?.data) ? data.data : [], "updatedAt", "createdAt"));
        } catch {
            console.error("Failed to fetch lead quotes");
        } finally {
            setLoadingQuotes(false);
        }
    }, [id]);

    useEffect(() => { fetchQuotes(); }, [fetchQuotes]);

    const fetchEmails = useCallback(async () => {
        if (!id) return;
        try {
            setLoadingEmails(true);
            const data = await getEmails({ leadId: id, limit: 50 });
            setEmails(sortByNewest(Array.isArray(data) ? data : [], "sentAt", "receivedAt", "createdAt"));
        } catch {
            console.error("Failed to fetch lead emails");
        } finally {
            setLoadingEmails(false);
        }
    }, [id]);

    useEffect(() => { fetchEmails(); }, [fetchEmails]);

    const scrollToSection = useCallback((section: "overview" | "notes" | "activity") => {
        setActiveTab(section);
        const targetMap = {
            overview: infoSectionRef,
            notes: notesSectionRef,
            activity: activitySectionRef,
        } as const;
        targetMap[section].current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, []);

    const handleSaveClaim = async (data: Record<string, unknown>) => {
        try {
            if (editingClaim) {
                await updateInsuranceClaim(id!, editingClaim.id, data);
                toast({ title: "Insurance claim updated" });
            } else {
                await createInsuranceClaim(id!, data);
                toast({ title: "Insurance claim created" });
            }
            setShowClaimDialog(false);
            setEditingClaim(null);
            fetchClaims();
        } catch {
            toast({ title: "Error", description: "Failed to save insurance claim.", variant: "destructive" });
        }
    };

    const handleDeleteClaim = async (claimId: string) => {
        if (!confirm("Delete this insurance claim?")) return;
        try {
            await deleteInsuranceClaim(id!, claimId);
            toast({ title: "Insurance claim deleted" });
            fetchClaims();
        } catch {
            toast({ title: "Error", description: "Failed to delete insurance claim.", variant: "destructive" });
        }
    };

    const handleAddNote = async () => {
        if (!id || !lead || !newNote.trim() || isSavingNote) return;

        const noteEntry: NoteEntry = {
            id: Date.now(),
            content: newNote.trim(),
            date: formatDateTime(new Date()),
            author: getStoredUserName(),
        };
        const nextNotes = [noteEntry, ...notes];

        try {
            setIsSavingNote(true);
            const updatedLead = await updateLead(id, {
                notes: serializeLeadNotes(nextNotes),
            });
            applyLeadState(updatedLead);
            setNewNote("");
            toast({ title: "Note saved" });
        } catch (err) {
            toast({
                title: "Error",
                description: "Failed to save note.",
                variant: "destructive",
            });
            console.error("Failed to save lead note:", err);
        } finally {
            setIsSavingNote(false);
        }
    };

    const handleConvertSuccess = (clientId: string) => {
        setShowConvertDialog(false);
        navigate(`/client-list/${clientId}`);
    };

    // ── Loading / Error ───────────────────────────────────────────────────

    if (isLoading) {
        return (
            <div className="min-h-screen bg-background flex items-center justify-center">
                <Loader2 className="animate-spin text-primary" size={40} />
            </div>
        );
    }

    if (!lead) return null;

    const fullName = `${lead.firstName} ${lead.lastName}`;
    const statusCfg = STATUS_CONFIG[lead.status] || STATUS_CONFIG.NEW;
    const tempCfg = TEMP_CONFIG[lead.temperature] || TEMP_CONFIG.WARM;
    const TempIcon = tempCfg.icon;
    const isConverted = lead.status === "WON" && !!lead.convertedToClientId;
    const canConvert = lead.status !== "WON" && lead.status !== "LOST";
    const canStartEstimate = ["QUALIFIED", "PROPOSAL", "NEGOTIATION"].includes(String(lead.status));
    const ownerName = lead.assignedTo
        ? `${lead.assignedTo.user.firstName} ${lead.assignedTo.user.lastName}`
        : "Unassigned";
    const creatorName = lead.createdBy
        ? `${lead.createdBy.user.firstName} ${lead.createdBy.user.lastName}`.trim() || "ZODO Team"
        : "ZODO Team";
    const leadAge = Math.floor((Date.now() - new Date(lead.createdAt).getTime()) / 86400000);
    const propertyAddr = [lead.propertyAddress, lead.city, lead.state, lead.zipCode].filter(Boolean).join(", ");
    const propertyRows = [
        { l: "Property Address", v: propertyAddr }, { l: "Property Type", v: lead.propertyType },
        { l: "Service Type", v: lead.serviceType }, { l: "Insurance Claim?", v: lead.isInsuranceClaim },
        { l: "Urgency", v: lead.urgencyLevel }, { l: "Homeowner?", v: lead.isHomeowner },
        { l: "Roof Age", v: lead.roofAge }, { l: "Roof Material", v: lead.currentRoofMaterial },
        { l: "Stories", v: lead.numberOfStories }, { l: "Previous Work", v: lead.previousRoofWork },
    ].filter((r) => r.v);
    const openRelatedTasks = relatedTasks.filter((task) => !["DONE", "COMPLETED"].includes(String(task.status || "").toUpperCase())).length;

    // ── Render ────────────────────────────────────────────────────────────

    return (
        <div className="min-h-screen bg-background pb-44 md:pb-0">
            <style>{`
                @keyframes fadeSlideUp { from { opacity:0; transform:translateY(12px); } to { opacity:1; transform:translateY(0); } }
            `}</style>

            {/* ═══════════ STICKY HEADER ═══════════ */}
            <header className="crm-module-header sticky top-0 z-30 bg-card border-b border-border shadow-[0_2px_4px_rgba(0,0,0,0.05)]">
                <div className="px-4 sm:px-6 pt-3 pb-1">
                    <Breadcrumb><BreadcrumbList className="flex-nowrap">
                        <BreadcrumbItem><BreadcrumbLink href="/dashboard" className="text-xs">Dashboard</BreadcrumbLink></BreadcrumbItem>
                        <BreadcrumbSeparator />
                        <BreadcrumbItem>
                            <BreadcrumbLink
                                href={sourcePath || "/leads"}
                                className="text-xs"
                                onClick={(event) => {
                                    event.preventDefault();
                                    handleBackNavigation();
                                }}
                            >
                                {backLabel}
                            </BreadcrumbLink>
                        </BreadcrumbItem>
                        <BreadcrumbSeparator />
                        <BreadcrumbItem className="min-w-0"><BreadcrumbPage className="truncate text-xs font-semibold text-primary">{fullName}</BreadcrumbPage></BreadcrumbItem>
                    </BreadcrumbList></Breadcrumb>
                </div>
                <div className="px-4 sm:px-6 pb-3 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                        <button type="button" onClick={handleBackNavigation} aria-label={`Back to ${backLabel}`} title={`Back to ${backLabel}`} className="p-1.5 rounded-lg hover:bg-soft text-muted-foreground transition-colors flex-shrink-0"><ArrowLeft size={18} /></button>
                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary to-[#0D9488] flex items-center justify-center text-white font-bold text-sm flex-shrink-0 shadow-sm">
                            {getInitials(lead.firstName, lead.lastName)}
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                                <h1 className="text-lg font-bold text-foreground truncate">{fullName}</h1>
                                <Badge variant="outline" className={`${statusCfg.bg} ${statusCfg.color} font-medium text-[10px]`}>{statusCfg.label}</Badge>
                                <Badge variant="outline" className={`${tempCfg.bg} ${tempCfg.color} font-medium text-[10px] gap-0.5`}><TempIcon className="h-3 w-3" />{tempCfg.label}</Badge>
                                {isConverted && <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-success-soft text-success-ink">✓ Converted</span>}
                            </div>
                            <p className="text-[11px] text-muted-foreground mt-0.5">
                                {lead.companyName && <><Building2 className="inline h-3 w-3 mr-0.5" />{lead.companyName} · </>}
                                {ownerName !== "Unassigned" && <>Assigned to <span className="font-medium text-muted-foreground">{ownerName}</span> · </>}
                                Created by <span className="font-medium text-muted-foreground">{creatorName}</span> · {formatDate(lead.createdAt)}
                            </p>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 sm:flex-shrink-0 sm:justify-end">
                        {lead.phone && <a href={`tel:${lead.phone}`} className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border text-xs font-medium text-ink-2 hover:bg-soft transition-all"><Phone size={14} className="text-primary" />Call</a>}
                        {lead.email && <button type="button" onClick={() => setShowComposeEmail(true)} className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border text-xs font-medium text-ink-2 hover:bg-soft transition-all"><Mail size={14} className="text-primary" />Email</button>}
                        {isConverted && <Link to={`/client-list/${lead.convertedToClientId}`}><Button variant="outline" size="sm" className="gap-1.5 text-green-600 border-green-200 hover:bg-green-50 text-xs"><ExternalLink size={14} />View Client</Button></Link>}
                        {canStartEstimate && <Button variant="outline" size="sm" onClick={() => void handleStartAiEstimate()} disabled={startingEstimate} className="gap-1.5 text-xs">{startingEstimate ? <Loader2 size={14} className="animate-spin" /> : <Zap size={14} />}Start AI estimate</Button>}
                        {canConvert && <Button data-guidance="convert-lead" size="sm" onClick={() => setShowConvertDialog(true)} className="bg-green-600 hover:bg-green-700 text-white gap-1.5 text-xs shadow-sm"><ArrowRightLeft size={14} />Convert</Button>}
                    </div>
                </div>
                {/* Pipeline Progress Bar */}
                {!isConverted && lead.status !== "LOST" && (
                    <div className="px-4 sm:px-6 pb-3"><PipelineProgress currentStatus={lead.status} /></div>
                )}
            </header>

            {/* ═══════════ MAIN CONTENT ═══════════ */}
            <div className="p-4 md:p-6 max-w-[1400px] mx-auto space-y-5">

                {/* Convert/Converted Banner */}
                {canConvert && (
                    <div className="rounded-xl border border-green-200 bg-gradient-to-r from-green-50 to-emerald-50 p-4 flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between" style={{ animation: 'fadeSlideUp 0.35s ease both' }}>
                        <div className="min-w-0"><h3 className="font-semibold text-green-800 text-sm">Ready to convert?</h3><p className="text-xs text-green-600 mt-0.5">Turn this lead into a client to unlock projects, invoicing, and more.</p></div>
                        <Button size="sm" onClick={() => setShowConvertDialog(true)} className="shrink-0 bg-green-600 hover:bg-green-700 text-white gap-1.5 text-xs"><ArrowRightLeft size={14} />Convert to Client</Button>
                    </div>
                )}
                {isConverted && (
                    <div className="rounded-xl border border-green-200 bg-green-50 p-4 flex items-center justify-between" style={{ animation: 'fadeSlideUp 0.35s ease both' }}>
                        <div className="flex items-center gap-2"><CheckCircle2 className="h-5 w-5 text-green-600" /><div><h3 className="font-semibold text-green-800 text-sm">Lead Converted</h3><p className="text-xs text-green-600">Converted on {formatDate(lead.convertedAt)}</p></div></div>
                        <Link to={`/client-list/${lead.convertedToClientId}`}><Button variant="outline" size="sm" className="gap-1.5 border-green-300 text-green-700 hover:bg-green-100 text-xs"><ExternalLink size={14} />View Client</Button></Link>
                    </div>
                )}

                {/* ═══════════ KPI STATS ROW ═══════════ */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4" style={{ animation: 'fadeSlideUp 0.35s ease both' }}>
                    {[
                        { icon: <DollarSign size={18} />, bg: "bg-teal-soft", color: "text-teal", label: "Deal Value", value: formatCurrency(lead.potentialValue) },
                        { icon: <TempIcon size={18} />, bg: tempCfg.bg, color: tempCfg.color, label: "Temperature", value: tempCfg.label },
                        { icon: <TrendingUp size={18} />, bg: "bg-primary-soft", color: "text-primary", label: "Lead Source", value: lead.leadSource?.name || "Direct" },
                        { icon: <Clock size={18} />, bg: "bg-info-soft", color: "text-info-ink", label: "Lead Age", value: `${leadAge} day${leadAge !== 1 ? 's' : ''}` },
                    ].map((s, i) => (
                        <div key={i} className="bg-card rounded-xl border border-border p-4 shadow-[0_1px_3px_rgba(0,0,0,0.08)] transition-all duration-200 hover:shadow-[0_4px_12px_rgba(0,0,0,0.12)] hover:-translate-y-0.5" style={{ animation: `fadeSlideUp 0.4s ease ${100 + i * 80}ms both` }}>
                            <div className="flex items-center gap-3">
                                <div className={`w-10 h-10 shrink-0 rounded-lg ${s.bg} flex items-center justify-center ${s.color}`}>{s.icon}</div>
                                <div className="min-w-0"><div className="truncate text-lg font-bold text-foreground sm:text-xl" title={s.value}>{s.value}</div><div className="text-[11px] text-muted-foreground font-medium">{s.label}</div></div>
                            </div>
                        </div>
                    ))}
                </div>

                {isMobile && (
                    <div className="sticky top-0 z-20 -mx-4 overflow-x-auto border-b border-border bg-card px-3 py-2 shadow-sm">
                        <div className="flex gap-2 px-1">
                            {[
                                { id: "overview", label: "Info" },
                                { id: "notes", label: "Notes" },
                                { id: "activity", label: "Activity" },
                            ].map((tab) => (
                                <Button
                                    key={tab.id}
                                    type="button"
                                    variant={activeTab === tab.id ? "default" : "outline"}
                                    size="sm"
                                    className={activeTab === tab.id ? "bg-primary hover:bg-teal" : ""}
                                    onClick={() => scrollToSection(tab.id as "overview" | "notes" | "activity")}
                                >
                                    {tab.label}
                                </Button>
                            ))}
                        </div>
                    </div>
                )}

                {/* ═══════════ CARD GRID ═══════════ */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

                    {/* CARD 1: Contact & Lead Info */}
                    <div ref={infoSectionRef} className="scroll-mt-16 bg-card rounded-xl border border-border p-5 shadow-[0_1px_3px_rgba(0,0,0,0.08)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.12)] hover:-translate-y-0.5 transition-all" style={{ animation: 'fadeSlideUp 0.4s ease 200ms both' }}>
                        <div className="flex items-center justify-between mb-3 pb-3 border-b border-border">
                            <div className="flex items-center gap-2"><div className="w-7 h-7 rounded-lg bg-teal-soft flex items-center justify-center"><User size={14} className="text-teal" /></div><h3 className="text-sm font-semibold text-foreground">Contact Information</h3></div>
                        </div>
                        <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
                            {[
                                { l: "Full Name", v: fullName }, { l: "Email", v: lead.email, href: lead.email ? `mailto:${lead.email}` : undefined },
                                { l: "Phone", v: formatPhoneDisplay(lead.phone), href: lead.phone ? `tel:${lead.phone}` : undefined }, { l: "Secondary Phone", v: formatPhoneDisplay(lead.secondaryPhone) },
                                { l: "Company", v: lead.companyName }, { l: "Job Title", v: lead.jobTitle },
                                { l: "Location", v: lead.location }, { l: "Website", v: lead.website, href: lead.website || undefined },
                                { l: "Preferred Contact", v: lead.preferredContactMethod }, { l: "Best Time", v: lead.bestTimeToContact },
                                { l: "Spouse/Co-Owner", v: lead.spouseCoOwnerName }, { l: "Assigned To", v: ownerName },
                                { l: "Created By", v: creatorName },
                            ].filter(r => r.v).map((r, i) => (
                                <div key={i} className="py-1"><p className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium">{r.l}</p>
                                    {r.href ? <a href={r.href} className="text-primary hover:underline font-medium text-sm" target={r.href.startsWith('http') ? '_blank' : undefined} rel={r.href.startsWith('http') ? 'noreferrer' : undefined}>{r.v}</a> : <p className="font-medium text-foreground">{r.v}</p>}
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* CARD 2: Property & Service */}
                    <div className="bg-card rounded-xl border border-border p-5 shadow-[0_1px_3px_rgba(0,0,0,0.08)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.12)] hover:-translate-y-0.5 transition-all" style={{ animation: 'fadeSlideUp 0.4s ease 280ms both' }}>
                        <div className="flex items-center justify-between mb-3 pb-3 border-b border-border">
                            <div className="flex items-center gap-2"><div className="w-7 h-7 rounded-lg bg-warning-soft flex items-center justify-center"><Home size={14} className="text-warning-ink" /></div><h3 className="text-sm font-semibold text-foreground">Property & Service</h3></div>
                        </div>
                        {propertyRows.length > 0 ? (
                            <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
                                {propertyRows.map((r, i) => (
                                    <div key={i} className="py-1"><p className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium">{r.l}</p><p className="font-medium text-foreground">{r.v}</p></div>
                                ))}
                            </div>
                        ) : !lead.issueDescription && !lead.knownDamageType?.length ? (
                            <div className="text-center py-8">
                                <Home size={24} className="text-faint mx-auto mb-2" />
                                <p className="text-xs text-muted-foreground">No property or service details yet</p>
                                <button type="button" onClick={() => navigate("/leads", { state: { editLeadId: lead.id } })} className="mt-2 text-xs font-medium text-primary hover:text-teal">+ Add property details</button>
                            </div>
                        ) : null}
                        {lead.issueDescription && <div className="mt-3 pt-3 border-t border-border"><p className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium mb-1">Issue Description</p><p className="text-sm text-foreground bg-soft p-3 rounded-lg">{lead.issueDescription}</p></div>}
                        {lead.knownDamageType && lead.knownDamageType.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{lead.knownDamageType.map(d => <span key={d} className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-destructive-soft text-[#FF2E2D] flex items-center gap-0.5"><AlertTriangle size={10} />{d}</span>)}</div>}
                    </div>

                    {/* CARD 3: Qualification & Budget */}
                    <div className="bg-card rounded-xl border border-border p-5 shadow-[0_1px_3px_rgba(0,0,0,0.08)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.12)] hover:-translate-y-0.5 transition-all" style={{ animation: 'fadeSlideUp 0.4s ease 360ms both' }}>
                        <div className="flex items-center justify-between mb-3 pb-3 border-b border-border">
                            <div className="flex items-center gap-2"><div className="w-7 h-7 rounded-lg bg-info-soft flex items-center justify-center"><ClipboardList size={14} className="text-info-ink" /></div><h3 className="text-sm font-semibold text-foreground">Qualification & Budget</h3></div>
                        </div>
                        {/* Verification badges */}
                        <div className="flex flex-wrap gap-2 mb-3">
                            {[{ k: lead.confirmedName, l: "Name" }, { k: lead.confirmedPhone, l: "Phone" }, { k: lead.confirmedEmail, l: "Email" }, { k: lead.confirmedAddress, l: "Address" }].map(item => (
                                <span key={item.l} className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium ${item.k ? "bg-success-soft text-success-ink" : "bg-soft text-muted-foreground"}`}>
                                    {item.k ? <CheckCircle2 size={10} /> : <X size={10} />}{item.l}
                                </span>
                            ))}
                        </div>
                        <div className="space-y-0">
                            {[
                                { l: "Budget Range", v: lead.budgetRange }, { l: "Timeline", v: lead.workTimeline },
                                { l: "Decision Maker?", v: lead.isDecisionMaker }, { l: "Financing Needed?", v: lead.financingNeeded },
                                { l: "Getting Other Quotes?", v: lead.gettingOtherQuotes }, { l: "# Other Quotes", v: lead.numberOfOtherQuotes != null ? String(lead.numberOfOtherQuotes) : undefined },
                                { l: "Top Priority", v: lead.topPriority }, { l: "HOA?", v: lead.isHOA },
                                { l: "HOA Restrictions", v: lead.hoaRestrictions },
                            ].filter(r => r.v).map((r, i, arr) => (
                                <div key={i} className={`flex items-center justify-between py-2.5 ${i < arr.length - 1 ? 'border-b border-dashed border-border' : ''}`}>
                                    <span className="text-xs text-muted-foreground">{r.l}</span><span className="text-sm font-medium text-ink-2">{r.v}</span>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* CARD 4: Insurance & Assessment */}
                    <div className="bg-card rounded-xl border border-border p-5 shadow-[0_1px_3px_rgba(0,0,0,0.08)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.12)] hover:-translate-y-0.5 transition-all" style={{ animation: 'fadeSlideUp 0.4s ease 440ms both' }}>
                        <div className="flex items-center justify-between mb-3 pb-3 border-b border-border">
                            <div className="flex items-center gap-2"><div className="w-7 h-7 rounded-lg bg-pink-soft flex items-center justify-center"><Shield size={14} className="text-[#DB2777]" /></div><h3 className="text-sm font-semibold text-foreground">Insurance & Assessment</h3></div>
                            <button onClick={() => { setEditingClaim(null); setShowClaimDialog(true); }} className="text-xs font-medium text-primary hover:text-teal">+ New Claim</button>
                        </div>
                        <div className="space-y-0">
                            {[
                                { l: "Insurance Company", v: lead.insuranceCompanyName }, { l: "Claim Filed?", v: lead.hasClaimBeenFiled },
                                { l: "Claim Number", v: lead.claimNumber }, { l: "Adjuster Assigned?", v: lead.adjusterAssigned },
                                { l: "Adjuster Name", v: lead.adjusterName }, { l: "Adjuster Phone", v: lead.adjusterPhone },
                                { l: "Adjuster Meeting", v: lead.adjusterMeetingDate ? formatDate(lead.adjusterMeetingDate) : undefined },
                                { l: "Lead Score", v: lead.leadScore != null ? `${lead.leadScore}/10` : undefined },
                                { l: "Next Step", v: lead.nextStep }, { l: "Follow-Up", v: lead.followUpDateTime ? formatDate(lead.followUpDateTime) : undefined },
                                { l: "Inspection Date", v: lead.inspectionAppointmentDate ? formatDate(lead.inspectionAppointmentDate) : undefined },
                            ].filter(r => r.v).map((r, i, arr) => (
                                <div key={i} className={`flex items-center justify-between py-2.5 ${i < arr.length - 1 ? 'border-b border-dashed border-border' : ''}`}>
                                    <span className="text-xs text-muted-foreground">{r.l}</span><span className="text-sm font-medium text-ink-2">{r.v}</span>
                                </div>
                            ))}
                        </div>
                        {lead.disqualifiedReason && <div className="mt-3 p-2 rounded-lg bg-destructive-soft text-xs text-[#FF2E2D] font-medium">⚠️ Disqualified: {lead.disqualifiedReason}</div>}
                        {lead.qualificationCallNotes && <div className="mt-3 pt-3 border-t border-border"><p className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium mb-1">Qualification Notes</p><p className="text-sm text-foreground bg-soft p-3 rounded-lg whitespace-pre-wrap">{lead.qualificationCallNotes}</p></div>}
                    </div>

                    {/* CARD 5: Related Deals */}
                    <div className="bg-card rounded-xl border border-border p-5 shadow-[0_1px_3px_rgba(0,0,0,0.08)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.12)] hover:-translate-y-0.5 transition-all" style={{ animation: 'fadeSlideUp 0.4s ease 520ms both' }}>
                        <div className="flex items-center justify-between mb-3 pb-3 border-b border-border">
                            <div className="flex items-center gap-2"><div className="w-7 h-7 rounded-lg bg-teal-soft flex items-center justify-center"><DollarSign size={14} className="text-teal" /></div><h3 className="text-sm font-semibold text-foreground">Related Deals</h3><span className="text-xs bg-soft text-muted-foreground px-2 py-0.5 rounded-full font-medium">{relatedProjects.length}</span></div>
                            <button onClick={() => navigate('/projects')} className="text-xs font-medium text-primary hover:text-teal">View All →</button>
                        </div>
                        {loadingProjects ? <div className="flex justify-center py-8"><Loader2 className="animate-spin text-primary" size={20} /></div> :
                            relatedProjects.length === 0 ? <div className="text-center py-8"><DollarSign size={24} className="text-faint mx-auto mb-2" /><p className="text-xs text-muted-foreground">No deals linked to this lead yet</p></div> :
                                <div className="space-y-2">{relatedProjects.slice(0, 4).map((project: any) => {
                                    const status = String(project.status || 'PENDING').toUpperCase();
                                    const statusColor = status === 'COMPLETED' ? 'bg-success-soft text-success-ink' : status === 'ON_HOLD' ? 'bg-warning-soft text-warning-ink' : status === 'CANCELLED' ? 'bg-destructive-soft text-destructive-ink' : 'bg-info-soft text-info-ink';
                                    const value = Number(project.contractValue || project.budget || 0);
                                    return (
                                        <div key={project.id} className="flex items-center justify-between py-2 px-2 rounded-lg hover:bg-soft transition-colors cursor-pointer" onClick={() => navigate(`/projects/${project.id}`)}>
                                            <div className="min-w-0 flex-1">
                                                <p className="text-sm font-medium text-foreground truncate">{project.name}</p>
                                                <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
                                                    {project.projectNumber && <span>{project.projectNumber}</span>}
                                                    {value > 0 && <span>{formatCurrency(value)}</span>}
                                                    {project._count?.projectTasks ? <span>{project._count.projectTasks} tasks</span> : null}
                                                </div>
                                            </div>
                                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${statusColor}`}>{status.replace(/_/g, ' ')}</span>
                                        </div>
                                    );
                                })}</div>}
                    </div>

                    {/* CARD 6: Related Tasks */}
                    <div className="bg-card rounded-xl border border-border p-5 shadow-[0_1px_3px_rgba(0,0,0,0.08)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.12)] hover:-translate-y-0.5 transition-all" style={{ animation: 'fadeSlideUp 0.4s ease 600ms both' }}>
                        <div className="flex items-center justify-between mb-3 pb-3 border-b border-border">
                            <div className="flex items-center gap-2"><div className="w-7 h-7 rounded-lg bg-warning-soft flex items-center justify-center"><CheckSquare size={14} className="text-[#EA580C]" /></div><h3 className="text-sm font-semibold text-foreground">Project Tasks</h3><span className="text-xs bg-soft text-muted-foreground px-2 py-0.5 rounded-full font-medium">{relatedTasks.length}</span></div>
                            <button onClick={() => navigate('/tasks')} className="text-xs font-medium text-primary hover:text-teal">{openRelatedTasks} open</button>
                        </div>
                        {loadingTasks ? <div className="flex justify-center py-8"><Loader2 className="animate-spin text-primary" size={20} /></div> :
                            relatedTasks.length === 0 ? <div className="text-center py-8"><CheckSquare size={24} className="text-faint mx-auto mb-2" /><p className="text-xs text-muted-foreground">No project tasks linked to this lead yet</p></div> :
                                <div className="space-y-2">{relatedTasks.slice(0, 4).map((task: any) => (
                                    <div key={task.id} className="py-2 px-2 rounded-lg hover:bg-soft transition-colors">
                                        <div className="flex items-center justify-between gap-2">
                                            <p className="text-sm font-medium text-foreground truncate">{task.title}</p>
                                            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${String(task.status || '').toUpperCase() === 'DONE' ? 'bg-success-soft text-success-ink' : 'bg-info-soft text-info-ink'}`}>{String(task.status || 'TODO').replace(/_/g, ' ')}</span>
                                        </div>
                                        <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
                                            {task.project?.name && <span>{task.project.name}</span>}
                                            {task.dueDate && <span>Due {formatDate(task.dueDate)}</span>}
                                        </div>
                                    </div>
                                ))}</div>}
                    </div>

                    {/* CARD 7: Quotes */}
                    <div className="bg-card rounded-xl border border-border p-5 shadow-[0_1px_3px_rgba(0,0,0,0.08)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.12)] hover:-translate-y-0.5 transition-all" style={{ animation: 'fadeSlideUp 0.4s ease 680ms both' }}>
                        <div className="flex items-center justify-between mb-3 pb-3 border-b border-border">
                            <div className="flex items-center gap-2"><div className="w-7 h-7 rounded-lg bg-[#FEF9C3] flex items-center justify-center"><FileText size={14} className="text-[#CA8A04]" /></div><h3 className="text-sm font-semibold text-foreground">Quotes</h3><span className="text-xs bg-soft text-muted-foreground px-2 py-0.5 rounded-full font-medium">{quotes.length}</span></div>
                            <button onClick={() => navigate('/quotes')} className="text-xs font-medium text-primary hover:text-teal">View All →</button>
                        </div>
                        {loadingQuotes ? <div className="flex justify-center py-8"><Loader2 className="animate-spin text-primary" size={20} /></div> :
                            quotes.length === 0 ? <div className="text-center py-8"><FileText size={24} className="text-faint mx-auto mb-2" /><p className="text-xs text-muted-foreground">No quotes linked to this lead yet</p></div> :
                                <div className="space-y-2">{quotes.slice(0, 4).map((quote: any) => (
                                    <div key={quote.id} className="flex items-center justify-between py-2 px-2 rounded-lg hover:bg-soft transition-colors cursor-pointer" onClick={() => navigate('/quotes')}>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-sm font-medium text-foreground truncate">{quote.quoteNumber}</p>
                                            <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
                                                <span>{formatCurrency(quote.total)}</span>
                                                {quote.validUntil && <span>Valid until {formatDate(quote.validUntil)}</span>}
                                            </div>
                                        </div>
                                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-primary-soft text-primary">{String(quote.status || 'DRAFT').replace(/_/g, ' ')}</span>
                                    </div>
                                ))}</div>}
                    </div>

                    {/* CARD 8: Emails */}
                    <div className="bg-card rounded-xl border border-border p-5 shadow-[0_1px_3px_rgba(0,0,0,0.08)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.12)] hover:-translate-y-0.5 transition-all" style={{ animation: 'fadeSlideUp 0.4s ease 760ms both' }}>
                        <div className="flex items-center justify-between mb-3 pb-3 border-b border-border">
                            <div className="flex items-center gap-2"><div className="w-7 h-7 rounded-lg bg-info-soft flex items-center justify-center"><Mail size={14} className="text-info-ink" /></div><h3 className="text-sm font-semibold text-foreground">Emails</h3><span className="text-xs bg-soft text-muted-foreground px-2 py-0.5 rounded-full font-medium">{emails.length}</span></div>
                            <button onClick={() => navigate('/letterbox')} className="text-xs font-medium text-primary hover:text-teal">Open Zodo Mail →</button>
                        </div>
                        {loadingEmails ? <div className="flex justify-center py-8"><Loader2 className="animate-spin text-primary" size={20} /></div> :
                            emails.length === 0 ? <div className="text-center py-8"><Mail size={24} className="text-faint mx-auto mb-2" /><p className="text-xs text-muted-foreground">No mailbox emails linked to this lead yet</p></div> :
                                <div className="space-y-2">{emails.slice(0, 4).map((email: any) => (
                                    <div key={email.id} className="py-2 px-2 rounded-lg hover:bg-soft transition-colors">
                                        <div className="flex items-center justify-between gap-2">
                                            <p className="text-sm font-medium text-foreground truncate">{email.subject || "(No subject)"}</p>
                                            {!email.isRead && <span className="w-2 h-2 rounded-full bg-primary flex-shrink-0" />}
                                        </div>
                                        <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
                                            <span className="truncate">{email.fromAddress || email.fromName || "Unknown sender"}</span>
                                            <span>{timeAgo(email.sentAt || email.receivedAt || email.createdAt)}</span>
                                        </div>
                                    </div>
                                ))}</div>}
                    </div>

                    {/* CARD 9: Inspections */}
                    <div className="bg-card rounded-xl border border-border p-5 shadow-[0_1px_3px_rgba(0,0,0,0.08)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.12)] hover:-translate-y-0.5 transition-all" style={{ animation: 'fadeSlideUp 0.4s ease 840ms both' }}>
                        <div className="flex items-center justify-between mb-3 pb-3 border-b border-border">
                            <div className="flex items-center gap-2"><div className="w-7 h-7 rounded-lg bg-warning-soft flex items-center justify-center"><ClipboardList size={14} className="text-[#FF7B36]" /></div><h3 className="text-sm font-semibold text-foreground">Inspections</h3><span className="text-xs bg-soft text-muted-foreground px-2 py-0.5 rounded-full font-medium">{inspections.length}</span></div>
                            <button onClick={() => { setEditingInspection(null); setShowInspectionDialog(true); }} className="text-xs font-medium text-primary hover:text-teal">+ New</button>
                        </div>
                        {inspectionsLoading ? <div className="flex justify-center py-8"><Loader2 className="animate-spin text-primary" size={20} /></div> :
                            inspections.length === 0 ? <div className="text-center py-8"><ClipboardList size={24} className="text-faint mx-auto mb-2" /><p className="text-xs text-muted-foreground">No inspections yet</p></div> :
                                <div className="space-y-2">{inspections.slice(0, 4).map((insp: any) => (
                                    <div key={insp.id} className="flex items-center justify-between py-2 px-2 rounded-lg hover:bg-soft transition-colors">
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-center gap-2"><Badge variant="outline" className="text-[10px]">{insp.inspectionType || "General"}</Badge>{insp.overallCondition && <Badge variant="outline" className="text-[10px]">{insp.overallCondition}</Badge>}</div>
                                            <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground"><span>{insp.inspectionDate ? formatDate(insp.inspectionDate) : '—'}</span>{insp.inspectorName && <span>by {insp.inspectorName}</span>}{insp.totalEstimate && <span className="font-medium text-foreground">${Number(insp.totalEstimate).toLocaleString()}</span>}</div>
                                        </div>
                                        <div className="flex gap-1"><button onClick={() => { setEditingInspection(insp); setShowInspectionDialog(true); }} className="p-1 rounded hover:bg-soft-2"><Pencil size={12} className="text-muted-foreground" /></button><button onClick={() => handleDeleteInspection(insp.id)} className="p-1 rounded hover:bg-destructive-soft"><Trash2 size={12} className="text-destructive-ink" /></button></div>
                                    </div>
                                ))}</div>}
                    </div>

                    {/* CARD 10: Insurance Claims */}
                    <div className="bg-card rounded-xl border border-border p-5 shadow-[0_1px_3px_rgba(0,0,0,0.08)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.12)] hover:-translate-y-0.5 transition-all" style={{ animation: 'fadeSlideUp 0.4s ease 920ms both' }}>
                        <div className="flex items-center justify-between mb-3 pb-3 border-b border-border">
                            <div className="flex items-center gap-2"><div className="w-7 h-7 rounded-lg bg-primary-soft flex items-center justify-center"><Shield size={14} className="text-primary" /></div><h3 className="text-sm font-semibold text-foreground">Insurance Claims</h3><span className="text-xs bg-soft text-muted-foreground px-2 py-0.5 rounded-full font-medium">{insuranceClaims.length}</span></div>
                            <button onClick={() => { setEditingClaim(null); setShowClaimDialog(true); }} className="text-xs font-medium text-primary hover:text-teal">+ New</button>
                        </div>
                        {claimsLoading ? <div className="flex justify-center py-8"><Loader2 className="animate-spin text-primary" size={20} /></div> :
                            insuranceClaims.length === 0 ? <div className="text-center py-8"><Shield size={24} className="text-faint mx-auto mb-2" /><p className="text-xs text-muted-foreground">No insurance claims yet</p></div> :
                                <div className="space-y-2">{insuranceClaims.map((claim: any) => (
                                    <div key={claim.id} className="flex items-center justify-between py-2 px-2 rounded-lg hover:bg-soft transition-colors">
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-center gap-2">{claim.claimStatus && <Badge className={`text-[10px] ${claim.claimStatus === 'Approved' ? 'bg-green-100 text-green-700' : claim.claimStatus === 'Denied' ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-blue-700'}`}>{claim.claimStatus}</Badge>}{claim.supplementNeeded && <Badge variant="outline" className="text-[10px] text-orange-600">Supplement</Badge>}</div>
                                            <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground"><span>#{claim.claimNumber || '—'}</span>{claim.insuranceEstimateACV && <span>ACV: ${Number(claim.insuranceEstimateACV).toLocaleString()}</span>}{claim.deductibleAmount && <span>Ded: ${Number(claim.deductibleAmount).toLocaleString()}</span>}</div>
                                        </div>
                                        <div className="flex gap-1"><button onClick={() => { setEditingClaim(claim); setShowClaimDialog(true); }} className="p-1 rounded hover:bg-soft-2"><Pencil size={12} className="text-muted-foreground" /></button><button onClick={() => handleDeleteClaim(claim.id)} className="p-1 rounded hover:bg-destructive-soft"><Trash2 size={12} className="text-destructive-ink" /></button></div>
                                    </div>
                                ))}</div>}
                    </div>

                    {/* CARD 11: Documents */}
                    <div className="bg-card rounded-xl border border-border p-5 shadow-[0_1px_3px_rgba(0,0,0,0.08)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.12)] hover:-translate-y-0.5 transition-all" style={{ animation: 'fadeSlideUp 0.4s ease 1000ms both' }}>
                        <div className="flex items-center justify-between mb-3 pb-3 border-b border-border">
                            <div className="flex items-center gap-2"><div className="w-7 h-7 rounded-lg bg-primary-soft flex items-center justify-center"><FolderOpen size={14} className="text-primary" /></div><h3 className="text-sm font-semibold text-foreground">Documents</h3><span className="text-xs bg-soft text-muted-foreground px-2 py-0.5 rounded-full font-medium">{documents.length}</span></div>
                        </div>
                        {loadingDocs ? <div className="flex justify-center py-8"><Loader2 className="animate-spin text-primary" size={20} /></div> :
                            documents.length === 0 ? <div className="text-center py-8"><FolderOpen size={24} className="text-faint mx-auto mb-2" /><p className="text-xs text-muted-foreground">No documents linked to this lead yet</p></div> :
                                <div className="space-y-2">{documents.slice(0, 4).map((doc) => {
                                    const ext = doc.extension || doc.name?.split('.').pop() || '';
                                    const sizeKb = doc.size ? (Number(doc.size) / 1024).toFixed(1) : '—';
                                    return (
                                        <div key={doc.id} className="flex items-center gap-3 py-2 px-2 rounded-lg hover:bg-soft transition-colors">
                                            <div className="w-8 h-8 rounded-lg bg-primary-soft flex items-center justify-center flex-shrink-0">
                                                <FileText size={14} className="text-primary" />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <p className="text-sm font-medium text-foreground truncate">{doc.originalName || doc.name}</p>
                                                <p className="text-[10px] text-muted-foreground">{sizeKb} KB · {String(ext).toUpperCase()} · {doc.createdAt ? new Date(doc.createdAt).toLocaleDateString() : ''}</p>
                                            </div>
                                            <LeadDocumentDownloadButton file={doc} />
                                        </div>
                                    );
                                })}</div>}
                    </div>

                    {/* CARD 12: Notes */}
                    <div ref={notesSectionRef} className="scroll-mt-16 bg-card rounded-xl border border-border p-5 shadow-[0_1px_3px_rgba(0,0,0,0.08)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.12)] hover:-translate-y-0.5 transition-all" style={{ animation: 'fadeSlideUp 0.4s ease 1080ms both' }}>
                        <div className="flex items-center justify-between mb-3 pb-3 border-b border-border">
                            <div className="flex items-center gap-2"><div className="w-7 h-7 rounded-lg bg-[#FEF9C3] flex items-center justify-center"><FileText size={14} className="text-[#CA8A04]" /></div><h3 className="text-sm font-semibold text-foreground">Notes</h3></div>
                        </div>
                        <div className="bg-soft p-3 rounded-lg mb-3 border border-border">
                            <Textarea placeholder="Type your note here..." className="resize-none min-h-[60px] bg-card text-sm" value={newNote} onChange={(e) => setNewNote(e.target.value)} />
                            <div className="flex justify-end mt-2"><Button size="sm" className="bg-primary text-primary-foreground hover:bg-teal text-xs" onClick={handleAddNote} disabled={!newNote.trim() || isSavingNote || !canPerformAction("leads", "update")} title={canPerformAction("leads", "update") ? undefined : "You don't have permission to edit this lead."}>{isSavingNote && <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />}Save Note</Button></div>
                        </div>
                        {notes.length === 0 ? <p className="text-center text-xs text-muted-foreground py-4">No notes yet</p> :
                            <div className="space-y-2 max-h-[200px] overflow-y-auto">{notes.map(note => (
                                <div key={note.id} className="bg-warning-soft p-3 rounded-lg border border-[#FDE68A]/50"><p className="text-sm text-foreground whitespace-pre-wrap">{note.content}</p><p className="text-[10px] text-muted-foreground mt-1">{note.author} · {note.date}</p></div>
                            ))}</div>}
                    </div>

                    {/* CARD 13: Activity Timeline */}
                    <div ref={activitySectionRef} className="scroll-mt-16 bg-card rounded-xl border border-border p-5 shadow-[0_1px_3px_rgba(0,0,0,0.08)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.12)] hover:-translate-y-0.5 transition-all" style={{ animation: 'fadeSlideUp 0.4s ease 1160ms both' }}>
                        <div className="flex items-center justify-between mb-3 pb-3 border-b border-border">
                            <div className="flex items-center gap-2"><div className="w-7 h-7 rounded-lg bg-info-soft flex items-center justify-center"><Clock size={14} className="text-info-ink" /></div><h3 className="text-sm font-semibold text-foreground">Recent Activity</h3></div>
                        </div>
                        <div className="max-h-[280px] overflow-y-auto -mx-1 px-1"><ActivityTimeline entityType="Lead" entityId={id!} /></div>
                    </div>

                    {/* Tags card (full width) */}
                    {lead.tags && lead.tags.length > 0 && (
                        <div className="bg-card rounded-xl border border-border p-5 shadow-[0_1px_3px_rgba(0,0,0,0.08)] lg:col-span-2" style={{ animation: 'fadeSlideUp 0.4s ease 840ms both' }}>
                            <div className="flex items-center gap-2 mb-3"><div className="w-7 h-7 rounded-lg bg-teal-soft flex items-center justify-center"><Tag size={14} className="text-teal" /></div><h3 className="text-sm font-semibold text-foreground">Tags</h3></div>
                            <div className="flex flex-wrap gap-2">{lead.tags.map((tag) => <span key={tag.id} className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-primary/10 text-teal"><Tag size={10} className="mr-1" />{tag.name}</span>)}</div>
                        </div>
                    )}
                </div>
            </div>

            {isMobile && (
                <div className="fixed inset-x-4 bottom-[calc(max(12px,env(safe-area-inset-bottom))+80px)] z-40 grid grid-cols-3 gap-2 rounded-2xl border border-[rgba(15,23,42,0.08)] bg-white/95 p-2 shadow-2xl backdrop-blur">
                    <Button
                        type="button"
                        variant="outline"
                        className="rounded-xl"
                        disabled={!lead.phone}
                        onClick={() => lead.phone && (window.location.href = `tel:${lead.phone}`)}
                    >
                        <Phone size={15} className="mr-1.5" />
                        Call
                    </Button>
                    <Button
                        type="button"
                        variant="outline"
                        className="rounded-xl"
                        disabled={!lead.email}
                        onClick={() => setShowComposeEmail(true)}
                    >
                        <Mail size={15} className="mr-1.5" />
                        Email
                    </Button>
                    <Button
                        type="button"
                        className="rounded-xl bg-primary hover:bg-teal"
                        onClick={() => navigate("/leads", { state: { editLeadId: lead.id } })}
                    >
                        <Pencil size={15} className="mr-1.5" />
                        Edit
                    </Button>
                </div>
            )}

            {/* Convert Dialog */}
            {showConvertDialog && lead && (
                <ConvertLeadDialog open={showConvertDialog} onClose={() => setShowConvertDialog(false)} lead={lead} onSuccess={handleConvertSuccess} />
            )}

            {/* Inspection Form Dialog */}
            {showInspectionDialog && (
                <Dialog
                    open={showInspectionDialog}
                    onOpenChange={(open) => {
                        if (!open) {
                            setShowInspectionDialog(false);
                            setEditingInspection(null);
                        }
                    }}
                >
                    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-5xl">
                        <DialogHeader>
                            <DialogTitle>{editingInspection ? "Edit Inspection" : "New Inspection"}</DialogTitle>
                            <DialogDescription>
                                Use the same inspection workflow as the standalone inspections module.
                            </DialogDescription>
                        </DialogHeader>
                        <InspectionEditor
                            initialInspection={editingInspection}
                            lockedLeadId={editingInspection ? undefined : id}
                            onCancel={() => {
                                setShowInspectionDialog(false);
                                setEditingInspection(null);
                            }}
                            onSuccess={() => {
                                setShowInspectionDialog(false);
                                setEditingInspection(null);
                                fetchInspections();
                            }}
                        />
                    </DialogContent>
                </Dialog>
            )}

            {/* Insurance Claim Form Dialog */}
            {showClaimDialog && (
                <InsuranceClaimFormDialog open={showClaimDialog} onClose={() => { setShowClaimDialog(false); setEditingClaim(null); }} onSave={handleSaveClaim} claim={editingClaim} />
            )}

            <ComposeEmailSheet
                isOpen={showComposeEmail}
                onClose={() => setShowComposeEmail(false)}
                defaultRecipientEmail={lead.email}
                defaultRecipientName={fullName}
                leadId={lead.id}
                onSent={fetchEmails}
            />
        </div>
    );
};





// ── Small Components ────────────────────────────────────────────────────

const InfoRow = ({ label, value }: { label: string; value: string }) => (
    <div className="flex flex-col gap-0.5">
        <span className="text-xs text-ink-2">{label}</span>
        <span className="text-sm font-medium text-foreground">{value}</span>
    </div>
);

export default LeadDetailPage;

// ── Inspection Form Dialog ──────────────────────────────────────────────

interface InspectionFormDialogProps {
    open: boolean;
    onClose: () => void;
    onSave: (data: Record<string, unknown>) => void;
    inspection?: any;
}

const INSP_TABS = [
    { id: 'general', label: 'General' },
    { id: 'roof', label: 'Roof Assessment' },
    { id: 'damage', label: 'Damage' },
    { id: 'materials', label: 'Materials' },
    { id: 'estimate', label: 'Estimate' },
    { id: 'scheduling', label: 'Scheduling' },
];

const InspectionFormDialog = ({ open, onClose, onSave, inspection }: InspectionFormDialogProps) => {
    const [activeTab, setActiveTab] = useState('general');
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState<Record<string, any>>(() => inspection || {});

    const set = (field: string, value: any) => setForm(prev => ({ ...prev, [field]: value }));

    const handleSubmit = async () => {
        setSaving(true);
        // Clean empty strings to undefined
        const payload: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(form)) {
            if (v === '' || v === undefined || v === null) continue;
            if (k === 'id' || k === 'leadId' || k === 'tenantId' || k === 'createdAt' || k === 'updatedAt' || k === 'createdById') continue;
            payload[k] = v;
        }
        await onSave(payload);
        setSaving(false);
    };

    const F = ({ label, field, type = 'text' }: { label: string; field: string; type?: string }) => (
        <div className="space-y-1">
            <Label className="text-xs text-ink-2">{label}</Label>
            {type === 'textarea' ? (
                <Textarea
                    value={form[field] || ''}
                    onChange={e => set(field, e.target.value)}
                    className="resize-none min-h-[60px] text-sm"
                />
            ) : type === 'select' ? null : (
                <Input
                    type={type}
                    value={form[field] ?? ''}
                    onChange={e => set(field, type === 'number' ? (e.target.value ? Number(e.target.value) : undefined) : e.target.value)}
                    className="text-sm"
                />
            )}
        </div>
    );

    const Sel = ({ label, field, options }: { label: string; field: string; options: string[] }) => (
        <div className="space-y-1">
            <Label className="text-xs text-ink-2">{label}</Label>
            <select
                value={form[field] || ''}
                onChange={e => set(field, e.target.value || undefined)}
                className="flex h-9 w-full rounded-md border bg-background px-3 py-1 text-sm shadow-sm"
            >
                <option value="">Select...</option>
                {options.map(o => <option key={o} value={o}>{o}</option>)}
            </select>
        </div>
    );

    const Bool = ({ label, field }: { label: string; field: string }) => (
        <div className="flex items-center justify-between py-1">
            <Label className="text-xs text-ink-2">{label}</Label>
            <Switch checked={!!form[field]} onCheckedChange={v => set(field, v)} />
        </div>
    );

    return (
        <Dialog open={open} onOpenChange={v => !v && onClose()}>
            <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>{inspection ? 'Edit Inspection' : 'New Inspection'}</DialogTitle>
                    <DialogDescription>Fill in the inspection details across the tabs below.</DialogDescription>
                </DialogHeader>

                <div className="flex gap-2 flex-wrap border-b pb-2 mb-4">
                    {INSP_TABS.map(tab => (
                        <Button
                            key={tab.id}
                            variant={activeTab === tab.id ? 'default' : 'outline'}
                            size="sm"
                            onClick={() => setActiveTab(tab.id)}
                            className={activeTab === tab.id ? 'bg-primary text-primary-foreground' : ''}
                        >
                            {tab.label}
                        </Button>
                    ))}
                </div>

                {activeTab === 'general' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <F label="Inspection Date" field="inspectionDate" type="date" />
                        <F label="Inspector Name" field="inspectorName" />
                        <Sel label="Inspection Type" field="inspectionType" options={['Initial', 'Re-inspect', 'Insurance', 'Final']} />
                        <F label="Weather Conditions" field="weatherConditions" />
                        <Sel label="Access Method" field="accessMethod" options={['Ladder', 'Drone', 'Walk-on', 'Binoculars']} />
                        <Sel label="Overall Condition" field="overallCondition" options={['Poor', 'Fair', 'Good', 'Excellent']} />
                        <div className="col-span-full">
                            <F label="Inspector Notes" field="inspectorNotes" type="textarea" />
                        </div>
                        <div className="col-span-full">
                            <F label="Customer Feedback" field="customerFeedback" type="textarea" />
                        </div>
                        <div className="col-span-full">
                            <F label="Internal Notes" field="internalNotes" type="textarea" />
                        </div>
                    </div>
                )}

                {activeTab === 'roof' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        <Sel label="Roof Style" field="roofStyle" options={['Gable', 'Hip', 'Flat', 'Mansard', 'Gambrel', 'Shed']} />
                        <Sel label="Roof Pitch" field="roofPitch" options={['Low (2-4)', 'Medium (5-7)', 'Steep (8-12)']} />
                        <F label="Total Squares" field="totalSquares" type="number" />
                        <F label="Ridge Length (ft)" field="ridgeLength" type="number" />
                        <F label="Valley Length (ft)" field="valleyLength" type="number" />
                        <F label="Eave Length (ft)" field="eaveLength" type="number" />
                        <F label="Rake Length (ft)" field="rakeLength" type="number" />
                        <F label="Number of Layers" field="numberOfLayers" type="number" />
                        <Sel label="Decking Type" field="deckingType" options={['Plywood', 'OSB', '1x6', 'Skip']} />
                        <Sel label="Decking Condition" field="deckingCondition" options={['Good', 'Needs Repair', 'Needs Replace']} />
                        <Sel label="Underlayment Type" field="underlaymentType" options={['Felt', 'Synthetic', 'Ice & Water']} />
                        <Sel label="Ventilation Type" field="ventilationType" options={['Ridge', 'Box', 'Turbine', 'Power', 'Soffit']} />
                        <F label="Ventilation Count" field="ventilationCount" type="number" />
                        <Sel label="Flashing Condition" field="flashingCondition" options={['Good', 'Repair', 'Replace']} />
                        <Sel label="Gutter Condition" field="gutterCondition" options={['Good', 'Repair', 'Replace', 'None']} />
                        <F label="Skylight Count" field="skylightCount" type="number" />
                        <F label="Skylight Condition" field="skylightCondition" />
                        <Bool label="Chimney Present" field="chimneyPresent" />
                        <F label="Chimney Condition" field="chimneyCondition" />
                        <Sel label="Soffit/Fascia Condition" field="soffitFasciaCondition" options={['Good', 'Repair', 'Replace']} />
                        <Bool label="Drip Edge Present" field="dripEdgePresent" />
                        <F label="Drip Edge Condition" field="dripEdgeCondition" />
                        <Bool label="Ice/Water Shield Present" field="iceWaterShieldPresent" />
                    </div>
                )}

                {activeTab === 'damage' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Bool label="Storm Damage Found" field="stormDamageFound" />
                        <Sel label="Hail Size Found" field="hailSizeFound" options={['Pea', 'Marble', 'Quarter', 'Golf Ball', 'Baseball']} />
                        <div className="col-span-full"><F label="Wind Damage Details" field="windDamageDetails" type="textarea" /></div>
                        <div className="col-span-full"><F label="Hail Damage Details" field="hailDamageDetails" type="textarea" /></div>
                        <div className="col-span-full"><F label="Test Square Results" field="testSquareResults" type="textarea" /></div>
                        <Bool label="Interior Damage Found" field="interiorDamageFound" />
                        <F label="Photos Taken Count" field="photosTakenCount" type="number" />
                        <div className="col-span-full"><F label="Interior Damage Details" field="interiorDamageDetails" type="textarea" /></div>
                        <Sel label="Overall Damage Rating" field="overallDamageRating" options={['None', 'Minor', 'Moderate', 'Severe', 'Total Loss']} />
                    </div>
                )}

                {activeTab === 'materials' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Sel label="Proposed Material" field="proposedMaterial" options={['Asphalt', 'Metal', 'Tile', 'Flat', 'Wood', 'Slate']} />
                        <F label="Shingle Brand" field="shingleBrand" />
                        <F label="Shingle Line" field="shingleLine" />
                        <F label="Shingle Color" field="shingleColor" />
                        <F label="Underlayment Choice" field="underlaymentChoice" />
                        <F label="Ridge Cap Type" field="ridgeCapType" />
                        <F label="Ventilation Plan" field="ventilationPlan" />
                        <F label="Drip Edge Color" field="dripEdgeColor" />
                        <Sel label="Warranty Type" field="warrantyType" options={['Manufacturer', 'Workmanship', 'Extended']} />
                        <F label="Warranty Years" field="warrantyYears" type="number" />
                    </div>
                )}

                {activeTab === 'estimate' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        <F label="Material Cost ($)" field="materialCost" type="number" />
                        <F label="Labor Cost ($)" field="laborCost" type="number" />
                        <F label="Tear-Off Cost ($)" field="tearOffCost" type="number" />
                        <F label="Permit Cost ($)" field="permitCost" type="number" />
                        <F label="Dumpster Cost ($)" field="dumpsterCost" type="number" />
                        <F label="Misc Cost ($)" field="miscCost" type="number" />
                        <F label="Subtotal ($)" field="subtotal" type="number" />
                        <F label="Overhead %" field="overheadPercent" type="number" />
                        <F label="Profit %" field="profitPercent" type="number" />
                        <F label="Total Estimate ($)" field="totalEstimate" type="number" />
                        <F label="Customer Price ($)" field="customerPrice" type="number" />
                        <F label="Deposit Required ($)" field="depositRequired" type="number" />
                        <Bool label="Deposit Collected" field="depositCollected" />
                        <Sel label="Payment Method" field="paymentMethod" options={['Cash', 'Check', 'Card', 'Financing', 'Insurance']} />
                        <Sel label="Estimate Status" field="estimateStatus" options={['Draft', 'Sent', 'Accepted', 'Rejected', 'Revised']} />
                    </div>
                )}

                {activeTab === 'scheduling' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <F label="Tentative Start Date" field="tentativeStartDate" type="date" />
                        <Sel label="Estimated Duration" field="estimatedDuration" options={['1 Day', '2-3 Days', '1 Week', '2 Weeks', '3+ Weeks']} />
                        <F label="Crew Size" field="crewSize" type="number" />
                        <F label="Crew Lead Name" field="crewLeadName" />
                        <Bool label="Materials Ordered" field="materialsOrdered" />
                        <F label="Materials Delivery Date" field="materialsDeliveryDate" type="date" />
                        <Bool label="Permit Pulled" field="permitPulled" />
                        <F label="Permit Number" field="permitNumber" />
                        <Bool label="Dumpster Ordered" field="dumpsterOrdered" />
                        <F label="Dumpster Delivery Date" field="dumpsterDeliveryDate" type="date" />
                    </div>
                )}

                <DialogFooter className="mt-4 gap-2">
                    <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
                    <Button
                        onClick={handleSubmit}
                        disabled={saving}
                        className="bg-primary hover:bg-primary/80 text-primary-foreground gap-2"
                    >
                        {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                        {inspection ? 'Update' : 'Create'} Inspection
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};

// ── Insurance Claim Form Dialog ──────────────────────────────────────────

interface InsuranceClaimFormDialogProps {
    open: boolean;
    onClose: () => void;
    onSave: (data: Record<string, unknown>) => void;
    claim?: any;
}

const InsuranceClaimFormDialog = ({ open, onClose, onSave, claim }: InsuranceClaimFormDialogProps) => {
    const formId = useId();
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState<Record<string, any>>(() => claim || {});

    const set = (field: string, value: any) => setForm(prev => ({ ...prev, [field]: value }));

    const handleSubmit = async () => {
        setSaving(true);
        const payload: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(form)) {
            if (v === '' || v === undefined || v === null) continue;
            if (k === 'id' || k === 'leadId' || k === 'tenantId' || k === 'createdAt' || k === 'updatedAt' || k === 'createdById') continue;
            payload[k] = v;
        }
        await onSave(payload);
        setSaving(false);
    };

    return (
        <Dialog open={open} onOpenChange={v => !v && onClose()}>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>{claim ? 'Edit Insurance Claim' : 'New Insurance Claim'}</DialogTitle>
                    <DialogDescription>Enter the insurance claim details.</DialogDescription>
                </DialogHeader>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1">
                        <Label htmlFor={`${formId}-claimNumber`} className="text-xs text-ink-2">Claim Number</Label>
                        <Input id={`${formId}-claimNumber`} value={form.claimNumber || ''} onChange={e => set('claimNumber', e.target.value)} className="text-sm" />
                    </div>
                    <div className="space-y-1">
                        <Label htmlFor={`${formId}-claimStatus`} className="text-xs text-ink-2">Claim Status</Label>
                        <select id={`${formId}-claimStatus`} value={form.claimStatus || ''} onChange={e => set('claimStatus', e.target.value || undefined)}
                            className="flex h-9 w-full rounded-md border bg-background px-3 py-1 text-sm shadow-sm">
                            <option value="">Select...</option>
                            {['Open', 'In Review', 'Approved', 'Denied', 'Supplement'].map(o => <option key={o} value={o}>{o}</option>)}
                        </select>
                    </div>
                    <div className="space-y-1">
                        <Label htmlFor={`${formId}-insuranceEstimateACV`} className="text-xs text-ink-2">Insurance Estimate (ACV) $</Label>
                        <Input id={`${formId}-insuranceEstimateACV`} type="number" value={form.insuranceEstimateACV ?? ''} onChange={e => set('insuranceEstimateACV', e.target.value ? Number(e.target.value) : undefined)} className="text-sm" />
                    </div>
                    <div className="space-y-1">
                        <Label htmlFor={`${formId}-recoverableDepreciation`} className="text-xs text-ink-2">Recoverable Depreciation $</Label>
                        <Input id={`${formId}-recoverableDepreciation`} type="number" value={form.recoverableDepreciation ?? ''} onChange={e => set('recoverableDepreciation', e.target.value ? Number(e.target.value) : undefined)} className="text-sm" />
                    </div>
                    <div className="space-y-1">
                        <Label htmlFor={`${formId}-fullRCVAmount`} className="text-xs text-ink-2">Full RCV Amount $</Label>
                        <Input id={`${formId}-fullRCVAmount`} type="number" value={form.fullRCVAmount ?? ''} onChange={e => set('fullRCVAmount', e.target.value ? Number(e.target.value) : undefined)} className="text-sm" />
                    </div>
                    <div className="space-y-1">
                        <Label htmlFor={`${formId}-deductibleAmount`} className="text-xs text-ink-2">Deductible Amount $</Label>
                        <Input id={`${formId}-deductibleAmount`} type="number" value={form.deductibleAmount ?? ''} onChange={e => set('deductibleAmount', e.target.value ? Number(e.target.value) : undefined)} className="text-sm" />
                    </div>
                    <div className="flex items-center justify-between py-1">
                        <Label htmlFor={`${formId}-supplementNeeded`} className="text-xs text-ink-2">Supplement Needed</Label>
                        <Switch id={`${formId}-supplementNeeded`} checked={!!form.supplementNeeded} onCheckedChange={v => set('supplementNeeded', v)} />
                    </div>
                    <div className="space-y-1">
                        <Label htmlFor={`${formId}-supplementAmount`} className="text-xs text-ink-2">Supplement Amount $</Label>
                        <Input id={`${formId}-supplementAmount`} type="number" value={form.supplementAmount ?? ''} onChange={e => set('supplementAmount', e.target.value ? Number(e.target.value) : undefined)} className="text-sm" />
                    </div>
                    <div className="space-y-1">
                        <Label htmlFor={`${formId}-supplementStatus`} className="text-xs text-ink-2">Supplement Status</Label>
                        <select id={`${formId}-supplementStatus`} value={form.supplementStatus || ''} onChange={e => set('supplementStatus', e.target.value || undefined)}
                            className="flex h-9 w-full rounded-md border bg-background px-3 py-1 text-sm shadow-sm">
                            <option value="">Select...</option>
                            {['Pending', 'Submitted', 'Approved', 'Denied'].map(o => <option key={o} value={o}>{o}</option>)}
                        </select>
                    </div>
                    <div className="space-y-1">
                        <Label htmlFor={`${formId}-mortgageCompanyName`} className="text-xs text-ink-2">Mortgage Company</Label>
                        <Input id={`${formId}-mortgageCompanyName`} value={form.mortgageCompanyName || ''} onChange={e => set('mortgageCompanyName', e.target.value)} className="text-sm" />
                    </div>
                    <div className="space-y-1 col-span-full">
                        <Label htmlFor={`${formId}-mortgageCompanyAddress`} className="text-xs text-ink-2">Mortgage Company Address</Label>
                        <AddressAutocompleteInput
                            id={`${formId}-mortgageCompanyAddress`}
                            value={form.mortgageCompanyAddress || ''}
                            onValueChange={(value) => set('mortgageCompanyAddress', value)}
                            onSelectAddress={(details) => set('mortgageCompanyAddress', details.formattedAddress || details.addressLine1 || '')}
                            className="h-9 text-sm"
                        />
                    </div>
                    <div className="space-y-1">
                        <Label htmlFor={`${formId}-mortgageLoanNumber`} className="text-xs text-ink-2">Mortgage Loan Number</Label>
                        <Input id={`${formId}-mortgageLoanNumber`} value={form.mortgageLoanNumber || ''} onChange={e => set('mortgageLoanNumber', e.target.value)} className="text-sm" />
                    </div>
                    <div className="space-y-1 col-span-full">
                        <Label htmlFor={`${formId}-claimNotes`} className="text-xs text-ink-2">Claim Notes</Label>
                        <Textarea id={`${formId}-claimNotes`} value={form.claimNotes || ''} onChange={e => set('claimNotes', e.target.value)} className="resize-none min-h-[60px] text-sm" />
                    </div>
                </div>

                <DialogFooter className="mt-4 gap-2">
                    <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
                    <Button onClick={handleSubmit} disabled={saving} className="bg-primary hover:bg-primary/80 text-primary-foreground gap-2">
                        {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                        {claim ? 'Update' : 'Create'} Claim
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
