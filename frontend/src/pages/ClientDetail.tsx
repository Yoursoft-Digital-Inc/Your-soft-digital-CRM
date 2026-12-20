// src/pages/ClientDetail.tsx
// Client profile in the Planora template look: a header card with the
// property picture (roofing house art), then template cards for jobs,
// invoices, inspections, files, emails, tasks, notes and activity.
import { useEffect, useState, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import TplIcon from "@/components/planora/tpl/Icon";
import { Avatar as TAvatar, Card, CardHead, Checkbox as TCheckbox, Chip, Empty, Field, Menu, Modal, PageHead, Select as TSelect } from "@/components/planora/tpl/ui";
import { hueOf } from "@/components/planora/tpl/format";
import { TplLoading, TplNotice, TplPage } from "./Leads/tpl-kit";
import { houseFor } from "./dashboard/Roofing";
import { Button } from "@/components/ui/button";
import { getClientById, updateClient } from "@/services/clientService";
import { getTasks, createTask, updateTask } from "@/features/tasks/services/tasks-service";
import { getAllProjects } from "@/features/projects/services/projects-service";
import { getFiles, getDownloadUrl } from "@/features/files/services/files-service";
import { getEmails } from "@/features/emails/services/emails-service";
import { getAllInvoices } from "@/features/invoices/services/invoice-service";
import { getLeads } from "@/features/leads";
import { getAllInspections, deleteInspection, type InspectionEntity } from "@/features/leads/services/inspections-service";
import InspectionEditor from "@/components/inspections/InspectionEditor";
import { ComposeEmailSheet } from "@/features/emails/components/ComposeEmailSheet";
import { ActivityTimeline } from "@/components/ActivityTimeline";
import { useToast } from "@/hooks/use-toast";
import { useIsMobile } from "@/hooks/useIsMobile";
import { X } from "lucide-react";
import "./client-detail-planora.css";
import { useCanPerformAction } from "@/hooks/usePermissionAccess";

// ── Interfaces ──────────────────────────────────────────────────────
interface ClientData {
  id: string; clientName: string; companyName?: string; clientType: string;
  clientLogo?: string; primaryEmail: string; primaryPhone: string;
  secondaryPhone?: string; spouseCoOwnerName?: string; status: string;
  lifecycleStage?: string; assignedOwner?: any;
  streetAddress?: string; suite?: string; city?: string; province?: string;
  postalCode?: string; country?: string;
  propertyType?: string; numberOfStories?: string; currentRoofMaterial?: string;
  roofAge?: string; roofSize?: string; roofPitch?: string; serviceType?: string;
  isHomeowner?: string; isHOA?: string; hoaRestrictions?: string;
  insuranceCompanyName?: string; isInsuranceClaim?: string;
  leadSource?: string; clientCategory?: string; budgetRange?: string;
  urgencyLevel?: string;
  creditLimit?: number; paymentTerms?: string; currency?: string; totalRevenue?: number;
  preferredContactMethod?: string; bestTimeToContact?: string; language?: string;
  doNotContact?: boolean; nextFollowUp?: string;
  internalNotes?: string; tags?: any;
  contactName?: string; position?: string; directPhone?: string;
  warrantyExpiration?: string;
  _count?: { contacts?: number; projects?: number; invoices?: number; quotes?: number; files?: number };
  createdAt?: string; updatedAt?: string;
}

interface ClientTask {
  id: string; title: string; dueDate: string; completed: boolean;
  priority: 'High' | 'Medium' | 'Low';
}

interface RelatedLeadSummary {
  id: string;
  convertedAt: string | null;
  leadSource: string | null;
  name: string;
}

// ── Helpers ─────────────────────────────────────────────────────────
const toClientTypeLabel = (t?: string) => {
  if (!t) return "Business";
  const u = t.toUpperCase();
  return u === "BUSINESS" ? "Business" : u === "INDIVIDUAL" ? "Individual" : t;
};

const mapPriority = (p: string): 'High' | 'Medium' | 'Low' => {
  const u = (p || '').toUpperCase();
  if (u === 'HIGH' || u === 'URGENT') return 'High';
  if (u === 'LOW') return 'Low';
  return 'Medium';
};

const toStatusLabel = (s?: string) => {
  if (!s) return "Active";
  const u = s.toUpperCase();
  return u === "ACTIVE" ? "Active" : u === "INACTIVE" ? "Inactive" : s;
};

const normalizeTags = (tags: unknown): string[] => {
  if (Array.isArray(tags)) return tags.map(String);
  if (typeof tags === "string") return tags.split(",").map(t => t.trim()).filter(Boolean);
  return [];
};

const formatAssignedOwner = (o: unknown): string => {
  if (!o) return "";
  if (typeof o === "string") return o;
  const x = o as any;
  return `${x.firstName || x.user?.firstName || ""} ${x.lastName || x.user?.lastName || ""}`.trim();
};

const buildAddress = (d: ClientData) =>
  [d.streetAddress, d.suite, d.city, d.province, d.postalCode, d.country].filter(Boolean).join(", ");

const getInitials = (name: string) =>
  name ? name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) : "CL";

const fmtCurrency = (n?: number, currency = 'CAD') =>
  new Intl.NumberFormat('en-CA', { style: 'currency', currency, minimumFractionDigits: 2 }).format(n || 0);

const fmtDate = (d?: string) => d ? new Date(d).toLocaleDateString() : "—";

const fmtPhone = (p?: string) => {
  if (!p) return "";
  const digits = p.replace(/\D/g, '');
  if (digits.length === 10) return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  if (digits.length === 11 && digits[0] === '1') return `(${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7)}`;
  return p;
};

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


// ── Template card helpers ───────────────────────────────────────────
function CardHeader({ title, count, action, actionLabel = "View All" }: {
  title: string; count?: number; action?: () => void; actionLabel?: string;
}) {
  return (
    <CardHead title={count !== undefined ? `${title} · ${count}` : title}>
      {action ? (
        <button type="button" className="link-btn" onClick={action}>
          {actionLabel}
        </button>
      ) : null}
    </CardHead>
  );
}

function EmptyState({ title, subtitle, cta, onCta, icon = "inbox" }: {
  icon?: string; title: string; subtitle: string; cta?: string; onCta?: () => void;
}) {
  return (
    <Empty
      icon={icon}
      title={title}
      body={subtitle}
      action={cta && onCta ? (
        <button type="button" className="btn accent sm" onClick={onCta}>
          <TplIcon name="plus" size={15} /> {cta}
        </button>
      ) : null}
    />
  );
}

function InfoField({ label, value, href, onClick }: { label: string; value?: string | null; href?: string; onClick?: () => void }) {
  if (!value) return null;
  const content = onClick ? (
    <button type="button" onClick={onClick} className="lp-link cdd-break">
      {value}
    </button>
  ) : href ? (
    <a href={href} className="lp-link">{value}</a>
  ) : (
    value
  );
  return (
    <div>
      <dt>{label}</dt>
      <dd>{content}</dd>
    </div>
  );
}

function KvRows({ rows }: { rows: Array<{ label: string; value: React.ReactNode; danger?: boolean }> }) {
  return (
    <ul className="cdd-kv">
      {rows.map((row) => (
        <li key={row.label}>
          <span>{row.label}</span>
          <b className={row.danger ? "danger" : undefined}>{row.value}</b>
        </li>
      ))}
    </ul>
  );
}

const JOB_TONE: Record<string, string> = { COMPLETED: "green", ON_HOLD: "amber", CANCELLED: "red" };
const PRIORITY_TONE: Record<string, string> = { High: "red", Medium: "amber", Low: "green" };
const INVOICE_TONE: Record<string, string> = { PAID: "green", OVERDUE: "red", PARTIALLY_PAID: "amber", SENT: "blue", DRAFT: "muted", CANCELLED: "muted" };
const titleCase = (value: string) => value.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
/** Stable house artwork per client so the same property always shows the same picture. */
const houseIndex = (key: string) => Array.from(key || "").reduce((sum, ch) => sum + ch.charCodeAt(0), 0);

// ── Main Component ──────────────────────────────────────────────────
const ClientDetailContent = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { isMobile } = useIsMobile();
  const canEditClient = useCanPerformAction("clients", "update");
  const canCreateJob = useCanPerformAction("projects", "create");
  const editClient = canEditClient ? () => navigate(`/client-list/${id}/edit`) : undefined;
  const [client, setClient] = useState<ClientData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [relatedLeadId, setRelatedLeadId] = useState<string | null>(null);
  const [relatedLeadConvertedAt, setRelatedLeadConvertedAt] = useState<string | null>(null);
  const [relatedLeadSummary, setRelatedLeadSummary] = useState<RelatedLeadSummary | null>(null);

  // Notes
  const [internalNotes, setInternalNotes] = useState("");
  const [newNote, setNewNote] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [showNoteForm, setShowNoteForm] = useState(false);

  // Tasks
  const [tasks, setTasks] = useState<ClientTask[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(false);

  // Deals, Documents, Emails, Invoices
  const [deals, setDeals] = useState<any[]>([]);
  const [loadingDeals, setLoadingDeals] = useState(false);
  const [documents, setDocuments] = useState<any[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [emails, setEmails] = useState<any[]>([]);
  const [loadingEmails, setLoadingEmails] = useState(false);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [loadingInvoices, setLoadingInvoices] = useState(false);
  const [inspections, setInspections] = useState<InspectionEntity[]>([]);
  const [loadingInspections, setLoadingInspections] = useState(false);
  const [showInspectionDialog, setShowInspectionDialog] = useState(false);
  const [editingInspection, setEditingInspection] = useState<InspectionEntity | null>(null);

  // Task Modal
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskDate, setNewTaskDate] = useState("");
  const [newTaskPriority, setNewTaskPriority] = useState<"High" | "Medium" | "Low">("Medium");
  const [savingTask, setSavingTask] = useState(false);

  const [showComposeEmail, setShowComposeEmail] = useState(false);

  // ── Data Fetching ───────────────────────────────────────────────
  const fetchClient = useCallback(async () => {
    try {
      setIsLoading(true);
      const data = await getClientById(id!) as any;
      if (data) { setClient(data); setInternalNotes(data.internalNotes || ""); }
    } catch (error) { console.error("Error fetching client:", error); }
    finally { setIsLoading(false); }
  }, [id]);

  const fetchRelatedLead = useCallback(async () => {
    try {
      const leads = await getLeads({ convertedToClientId: id!, limit: 1, sortBy: "createdAt", sortOrder: "desc" }) as any[];
      const relatedLead = Array.isArray(leads) ? leads[0] : null;
      setRelatedLeadId(relatedLead?.id || null);
      setRelatedLeadConvertedAt(relatedLead?.convertedAt || null);
      setRelatedLeadSummary(relatedLead ? {
        id: relatedLead.id,
        convertedAt: relatedLead.convertedAt || null,
        leadSource: relatedLead.leadSource || null,
        name: `${relatedLead.firstName || ""} ${relatedLead.lastName || ""}`.trim() || relatedLead.companyName || "Converted lead",
      } : null);
    } catch {
      setRelatedLeadId(null);
      setRelatedLeadConvertedAt(null);
      setRelatedLeadSummary(null);
    }
  }, [id]);

  const fetchInspections = useCallback(async () => {
    try {
      setLoadingInspections(true);
      const [clientInspections, leadInspections] = await Promise.all([
        getAllInspections({ clientId: id! }),
        relatedLeadId ? getAllInspections({ leadId: relatedLeadId }) : Promise.resolve([]),
      ]);
      const merged = sortByNewest(
        dedupeById([
          ...(Array.isArray(clientInspections) ? clientInspections : []),
          ...(Array.isArray(leadInspections) ? leadInspections : []),
        ]),
        "inspectionDate",
        "updatedAt",
        "createdAt",
      );
      setInspections(merged);
    } catch {
      setInspections([]);
    } finally {
      setLoadingInspections(false);
    }
  }, [id, relatedLeadId]);

  const fetchTasks = useCallback(async () => {
    try {
      setLoadingTasks(true);
      const [directTasks, projectTasks] = await Promise.all([
        getTasks({ clientId: id!, limit: 100 }) as Promise<any[]>,
        Promise.all(
          deals
            .map((deal) => deal?.id)
            .filter(Boolean)
            .map((projectId) => getTasks({ projectId, limit: 100 }) as Promise<any[]>),
        ),
      ]);

      const data = dedupeById([...(Array.isArray(directTasks) ? directTasks : []), ...projectTasks.flat()]);
      const sortedTasks = [...data].sort((a: any, b: any) => {
        const aTime = a?.dueDate || a?.updatedAt || a?.createdAt;
        const bTime = b?.dueDate || b?.updatedAt || b?.createdAt;
        return new Date(aTime || 0).getTime() - new Date(bTime || 0).getTime();
      });

      setTasks(sortedTasks.map((t: any) => ({
        id: t.id, title: t.title,
        dueDate: t.dueDate ? new Date(t.dueDate).toLocaleDateString() : "No Date",
        completed: t.status === "DONE" || t.status === "COMPLETED",
        priority: mapPriority(t.priority),
      })));
    } catch { } finally { setLoadingTasks(false); }
  }, [deals, id]);

  const fetchDeals = useCallback(async () => {
    try {
      setLoadingDeals(true);
      const [clientProjects, leadProjects] = await Promise.all([
        getAllProjects({ clientId: id! }),
        relatedLeadId ? getAllProjects({ leadId: relatedLeadId }) : Promise.resolve([]),
      ]);
      setDeals(sortByNewest(dedupeById([...(clientProjects || []), ...(leadProjects || [])]), "updatedAt", "createdAt"));
    }
    catch { } finally { setLoadingDeals(false); }
  }, [id, relatedLeadId]);

  const fetchDocuments = useCallback(async () => {
    try {
      setLoadingDocs(true);
      const [clientDocs, leadDocs] = await Promise.all([
        getFiles({ clientId: id!, limit: 100 }),
        relatedLeadId ? getFiles({ leadId: relatedLeadId, limit: 100 }) : Promise.resolve([]),
      ]);
      setDocuments(sortByNewest(dedupeById([...(Array.isArray(clientDocs) ? clientDocs : []), ...(Array.isArray(leadDocs) ? leadDocs : [])]), "createdAt", "updatedAt"));
    }
    catch { } finally { setLoadingDocs(false); }
  }, [id, relatedLeadId]);

  const fetchEmails = useCallback(async () => {
    try {
      setLoadingEmails(true);
      const [clientEmails, leadEmails] = await Promise.all([
        getEmails({ clientId: id!, limit: 50 }),
        relatedLeadId ? getEmails({ leadId: relatedLeadId, limit: 50 }) : Promise.resolve([]),
      ]);
      setEmails(sortByNewest(dedupeById([...(Array.isArray(clientEmails) ? clientEmails : []), ...(Array.isArray(leadEmails) ? leadEmails : [])]), "sentAt", "receivedAt", "createdAt"));
    }
    catch { } finally { setLoadingEmails(false); }
  }, [id, relatedLeadId]);

  const fetchInvoices = useCallback(async () => {
    try { setLoadingInvoices(true); const data = await getAllInvoices({ clientId: id! }); setInvoices(Array.isArray(data) ? data : []); }
    catch { } finally { setLoadingInvoices(false); }
  }, [id]);

  useEffect(() => {
    fetchClient();
    fetchRelatedLead();
  }, [fetchClient, fetchRelatedLead]);

  useEffect(() => {
    fetchDeals();
    fetchDocuments();
    fetchEmails();
    fetchInvoices();
  }, [fetchDeals, fetchDocuments, fetchEmails, fetchInvoices]);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  useEffect(() => {
    fetchInspections();
  }, [fetchInspections]);

  // ── Actions ─────────────────────────────────────────────────────
  const handleAddNote = async () => {
    if (!newNote.trim()) return;
    setSavingNote(true);
    try {
      const updated = internalNotes ? `${newNote.trim()}\n\n---\n\n${internalNotes}` : newNote.trim();
      await updateClient(id!, { internalNotes: updated });
      setInternalNotes(updated); setNewNote(""); setShowNoteForm(false);
      toast({ title: "Note Saved", description: "Your note has been saved." });
    } catch {
      toast({ title: "Error", description: "Failed to save note.", variant: "destructive" });
    } finally { setSavingNote(false); }
  };

  const toggleTask = async (taskId: string) => {
    const task = tasks.find(t => t.id === taskId);
    if (!task) return;
    const newStatus = task.completed ? "TODO" : "DONE";
    setTasks(tasks.map(t => t.id === taskId ? { ...t, completed: !t.completed } : t));
    try { await updateTask(taskId, { status: newStatus }); } catch {
      setTasks(tasks.map(t => t.id === taskId ? { ...t, completed: task.completed } : t));
      toast({ title: "Error", description: "Failed to update task.", variant: "destructive" });
    }
  };

  const handleAddTask = async () => {
    if (!newTaskTitle.trim()) return;
    setSavingTask(true);
    try {
      await createTask({ title: newTaskTitle, dueDate: newTaskDate || undefined, priority: newTaskPriority.toUpperCase(), clientId: id, status: "TODO" });
      setNewTaskTitle(""); setNewTaskDate(""); setNewTaskPriority("Medium"); setIsTaskModalOpen(false);
      toast({ title: "Task Created" }); fetchTasks();
    } catch {
      toast({ title: "Error", description: "Failed to create task.", variant: "destructive" });
    } finally { setSavingTask(false); }
  };

  const handleDeleteInspection = async (inspectionId: string) => {
    if (!confirm("Delete this inspection?")) return;
    try {
      await deleteInspection(inspectionId);
      toast({ title: "Inspection deleted" });
      fetchInspections();
    } catch {
      toast({ title: "Error", description: "Failed to delete inspection.", variant: "destructive" });
    }
  };

  // ── Render ──────────────────────────────────────────────────────
  if (isLoading) return (
    <TplPage root="lp-page client-detail-page" testId="client-detail-page">
      <Card>
        <TplLoading rows={5} />
      </Card>
    </TplPage>
  );
  if (!client) return (
    <TplPage root="lp-page client-detail-page" testId="client-detail-page">
      <Card>
        <div className="empty">
          <span className="empty-ic">
            <TplIcon name="info" size={22} />
          </span>
          <strong>Client unavailable</strong>
          <p role="alert">Unable to load this client.</p>
          <div className="cdd-acts">
            <button type="button" className="btn outline sm" onClick={() => navigate("/clients")}>
              <TplIcon name="arrowLeft" size={15} />Clients
            </button>
            <button type="button" className="btn accent sm" onClick={fetchClient}>Retry</button>
          </div>
        </div>
      </Card>
    </TplPage>
  );

  const address = buildAddress(client);
  const tags = normalizeTags(client.tags);
  const ownerName = formatAssignedOwner(client.assignedOwner);
  const statusLabel = toStatusLabel(client.status);
  const typeLabel = toClientTypeLabel(client.clientType);
  const openTasks = tasks.filter(t => !t.completed).length;
  const totalRevenue = Number(client.totalRevenue) || 0;
  const paidInvoices = invoices.filter((i: any) => (i.status || '').toUpperCase() === 'PAID');
  const overdueInvoices = invoices.filter((i: any) => (i.status || '').toUpperCase() === 'OVERDUE');
  const openInvoices = invoices.filter((i: any) => !['PAID', 'CANCELLED'].includes((i.status || '').toUpperCase()));
  const outstandingAmount = openInvoices.reduce((s: number, i: any) => s + Math.max(
    Number(i.amountDue ?? (Number(i.total || 0) - Number(i.amountPaid || 0))), 0,
  ), 0);
  const lastEmail = emails.length > 0 ? emails[0] : null;
  const lastContactedDate = lastEmail?.sentAt ? new Date(lastEmail.sentAt).toLocaleDateString() : null;
  const activityHighlights = [
    relatedLeadSummary ? {
      id: "lead-conversion",
      title: "Lead converted into client",
      description: `${relatedLeadSummary.name} was converted into this client record.`,
      date: fmtDate(relatedLeadSummary.convertedAt || client.createdAt),
      actionLabel: "Open Lead",
      action: () => navigate(`/leads/${relatedLeadSummary.id}`),
    } : null,
    (client.leadSource || relatedLeadSummary?.leadSource) ? {
      id: "lead-source",
      title: "Client source recorded",
      description: `This client came from ${client.leadSource || relatedLeadSummary?.leadSource}.`,
      date: fmtDate(client.createdAt),
    } : null,
  ].filter(Boolean) as Array<{
    id: string;
    title: string;
    description: string;
    date: string;
    actionLabel?: string;
    action?: () => void;
  }>;
  const lifetimeValue = totalRevenue + paidInvoices.reduce((s: number, i: any) => s + (Number(i.total) || 0), 0);
  const mapUrl = `https://maps.google.com/?q=${encodeURIComponent(address)}`;
  const propertyLine = [client.streetAddress, client.suite].filter(Boolean).join(", ");
  const propertyArea = [client.city, client.province, client.postalCode].filter(Boolean).join(", ");
  const openNewInspection = () => {
    setEditingInspection(null);
    setShowInspectionDialog(true);
  };
  const closeInspectionDialog = () => {
    setShowInspectionDialog(false);
    setEditingInspection(null);
  };

  return (
    <TplPage root="lp-page client-detail-page cdd-page" testId="client-detail-page">
      <div>
        <button type="button" className="link-btn" onClick={() => navigate('/client-list')}>
          <TplIcon name="arrowLeft" size={14} /> Clients
        </button>
      </div>

      <PageHead
        eyebrow={`Client since ${fmtDate(client.createdAt)}${ownerName ? ` · Assigned to ${ownerName}` : ""}`}
        title={client.clientName}
      >
        {client.primaryPhone ? (
          <a href={`tel:${client.primaryPhone}`} className="btn outline cdd-hide-sm">
            <TplIcon name="phone" size={16} /> Call
          </a>
        ) : null}
        <button type="button" className="btn outline cdd-hide-sm" onClick={() => setShowComposeEmail(true)}>
          <TplIcon name="mail" size={16} /> Email
        </button>
        <button type="button" className="btn outline cdd-hide-sm" onClick={() => setShowNoteForm(true)}>
          <TplIcon name="note" size={16} /> Add Note
        </button>
        {canCreateJob ? (
          <button type="button" className="btn accent" onClick={() => navigate('/projects/add')}>
            <TplIcon name="plus" size={16} stroke={2.4} /> Create Job
          </button>
        ) : null}
        <Menu
          label="More actions"
          items={[
            ...(canEditClient ? [{ label: "Edit Client", icon: "edit", run: () => navigate(`/client-list/${id}/edit`) }] : []),
            { label: "View on Map", icon: "pin", run: () => window.open(mapUrl, '_blank') },
          ]}
        />
      </PageHead>

      {/* ═══════════ HEADER CARD: property picture + client profile ═══════════ */}
      <Card className="cdd-hero" d={80}>
        <div className="cdd-hero-art">
          <img src={houseFor(houseIndex(client.id))} alt={`Property of ${client.clientName}`} />
          <Chip tone={statusLabel === 'Active' ? "green" : "red"} dot className="cdd-hero-status">
            {statusLabel}
          </Chip>
        </div>
        <div className="cdd-hero-main">
          <div className="cdd-hero-who">
            <TAvatar name={client.clientName} hue={hueOf(client.clientName)} size={52} />
            <div>
              <h2>{client.clientName}</h2>
              <p>{client.contactName || client.companyName || typeLabel}</p>
            </div>
          </div>
          <div className="lp-chips">
            <Chip tone="muted">{typeLabel}</Chip>
            {client.propertyType ? <Chip tone="teal">{client.propertyType}</Chip> : null}
            {client.clientCategory ? <Chip tone="accent">{client.clientCategory}</Chip> : null}
            {client.isInsuranceClaim && /^(yes|true)$/i.test(client.isInsuranceClaim) ? <Chip tone="blue">Insurance claim</Chip> : null}
            {client.doNotContact ? <Chip tone="red">DNC</Chip> : null}
          </div>
          <div className="cdd-hero-addr">
            <span className="lp-ic">
              <TplIcon name="pin" size={16} />
            </span>
            <span>
              <strong>{propertyLine || propertyArea || "No property address on file"}</strong>
              {propertyLine && propertyArea ? <small>{propertyArea}</small> : null}
            </span>
            {address ? (
              <a href={mapUrl} target="_blank" rel="noreferrer" className="link-btn">
                View on Map <TplIcon name="external" size={13} />
              </a>
            ) : null}
          </div>
          <dl className="cdd-stats">
            <div>
              <dt>Roofing Jobs</dt>
              <dd>{deals.length}</dd>
            </div>
            <div>
              <dt>Open Tasks</dt>
              <dd>{openTasks}</dd>
            </div>
            <div>
              <dt>Total Revenue</dt>
              <dd>{fmtCurrency(totalRevenue, client.currency)}</dd>
            </div>
            <div>
              <dt>Last Contacted</dt>
              <dd className={lastContactedDate ? undefined : "danger"}>{lastContactedDate || "Never"}</dd>
            </div>
          </dl>
        </div>
      </Card>

      <div className="lp-detail">
        {/* ═══════════ LEFT COLUMN ═══════════ */}
        <div className="lp-stack">
          <Card d={140}>
            <CardHeader title="Contact Information" actionLabel="Edit" action={editClient} />
            <dl className="lp-kv one">
              <InfoField label="Primary Email" value={client.primaryEmail} onClick={() => setShowComposeEmail(true)} />
              <InfoField label="Contact Person" value={client.contactName} />
              <InfoField label="Primary Phone" value={fmtPhone(client.primaryPhone)} href={`tel:${client.primaryPhone}`} />
              <InfoField label="Direct Line" value={fmtPhone(client.directPhone)} href={client.directPhone ? `tel:${client.directPhone}` : undefined} />
              <InfoField label="Alternate Phone" value={fmtPhone(client.secondaryPhone)} href={client.secondaryPhone ? `tel:${client.secondaryPhone}` : undefined} />
              <InfoField label="Preferred Contact" value={client.preferredContactMethod} />
              <InfoField label="Best Time to Contact" value={client.bestTimeToContact} />
            </dl>
            {address ? (
              <div className="lp-quote">
                <small>Address</small>
                <p>{address}</p>
              </div>
            ) : null}
          </Card>

          <Card d={200}>
            <CardHeader title="Property Details" actionLabel="Edit" action={editClient} />
            {!client.propertyType && !client.currentRoofMaterial && !client.roofSize ? (
              <EmptyState icon="home" title="No property details" subtitle="Add property details to this client" cta="Add Property Details" onCta={editClient} />
            ) : (
              <dl className="lp-kv">
                <InfoField label="Property Type" value={client.propertyType} />
                <InfoField label="Stories" value={client.numberOfStories} />
                <InfoField label="Roof Material" value={client.currentRoofMaterial} />
                <InfoField label="Roof Age" value={client.roofAge} />
                <InfoField label="Roof Size (sqft)" value={client.roofSize} />
                <InfoField label="Roof Pitch" value={client.roofPitch} />
                <InfoField label="Service Type" value={client.serviceType} />
                <InfoField label="Homeowner" value={client.isHomeowner} />
                <InfoField label="HOA" value={client.isHOA} />
                <InfoField label="HOA Restrictions" value={client.hoaRestrictions} />
                <InfoField label="Insurance Company" value={client.insuranceCompanyName} />
                <InfoField label="Warranty Expires" value={client.warrantyExpiration ? fmtDate(client.warrantyExpiration) : undefined} />
              </dl>
            )}
          </Card>

          <Card d={260}>
            <CardHeader title="Lead & Source" actionLabel="Edit" action={editClient} />
            <KvRows
              rows={[
                { label: "Lead Source", value: client.leadSource || "—" },
                { label: "Category", value: client.clientCategory || "—" },
                { label: "Budget Range", value: client.budgetRange || "—" },
                { label: "Urgency Level", value: client.urgencyLevel || "—" },
                { label: "Lifecycle Stage", value: client.lifecycleStage || "—" },
                { label: "Conversion Date", value: fmtDate(relatedLeadConvertedAt || client.createdAt) },
              ]}
            />
            {tags.length > 0 && (
              <div className="lp-chips cdd-tags">
                {tags.map((tag, i) => (
                  <Chip key={i} tone="accent">
                    <TplIcon name="tag" size={11} /> {tag}
                  </Chip>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* ═══════════ RIGHT COLUMN ═══════════ */}
        <div className="lp-cards">
          {/* Roofing jobs */}
          <Card d={180}>
            <CardHeader title="Roofing Jobs" count={deals.length} action={() => navigate('/projects')} />
            {loadingDeals ? (
              <TplLoading rows={3} />
            ) : deals.length === 0 ? (
              <EmptyState icon="briefcase" title="No jobs yet" subtitle="Create the first roofing job for this client" cta="Create Job" onCta={() => navigate('/projects/add')} />
            ) : (
              <ul className="lp-rows">
                {deals.slice(0, 4).map((deal: any, index: number) => {
                  const status = (deal.status || 'IN_PROGRESS').toUpperCase();
                  const label = status === 'IN_PROGRESS' ? 'In Progress' : status === 'ON_HOLD' ? 'On Hold' : status.charAt(0) + status.slice(1).toLowerCase();
                  return (
                    <li key={deal.id}>
                      <button type="button" className="lp-row" onClick={() => navigate(`/projects/${deal.id}`)}>
                        <span className="cdd-job-art" aria-hidden="true">
                          <img src={houseFor(index)} alt="" loading="lazy" />
                        </span>
                        <span>
                          <strong>{deal.name || deal.Name}</strong>
                          <small>
                            {[(deal.budget || deal.Budget) ? fmtCurrency(Number(deal.budget || deal.Budget)) : null, (deal.dueDate || deal.DueDate) ? fmtDate(deal.dueDate || deal.DueDate) : null].filter(Boolean).join(" · ") || "—"}
                          </small>
                        </span>
                        <Chip tone={JOB_TONE[status] || "blue"} dot>
                          {label}
                        </Chip>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {/* Invoices + financial summary */}
          <Card d={240}>
            <CardHeader title="Invoices" count={invoices.length} actionLabel="View Details" action={() => navigate('/invoice')} />
            <KvRows
              rows={[
                { label: "Total Revenue", value: fmtCurrency(totalRevenue, client.currency) },
                { label: "Open Invoices", value: openInvoices.length.toString() },
                { label: "Overdue Invoices", value: overdueInvoices.length.toString(), danger: overdueInvoices.length > 0 },
                { label: "Outstanding Amount", value: fmtCurrency(outstandingAmount, client.currency), danger: outstandingAmount > 0 },
                { label: "Lifetime Value", value: fmtCurrency(lifetimeValue, client.currency) },
              ]}
            />
            {loadingInvoices ? (
              <TplLoading rows={2} />
            ) : invoices.length ? (
              <ul className="lp-rows cdd-sublist">
                {invoices.slice(0, 3).map((invoice: any) => {
                  const status = String(invoice.status || "DRAFT").toUpperCase();
                  return (
                    <li key={invoice.id}>
                      <button type="button" className="lp-row" onClick={() => navigate(`/invoice/${invoice.id}`)}>
                        <span className="lp-ic">
                          <TplIcon name="receipt" size={16} />
                        </span>
                        <span>
                          <strong>{invoice.invoiceNumber || invoice.title || "Invoice"}</strong>
                          <small>{[invoice.title && invoice.invoiceNumber ? invoice.title : null, invoice.dueDate ? `Due ${fmtDate(invoice.dueDate)}` : null].filter(Boolean).join(" · ") || "—"}</small>
                        </span>
                        <Chip tone={INVOICE_TONE[status] || "muted"}>{titleCase(status)}</Chip>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : null}
            <button type="button" className="lane-add cdd-add" onClick={() => navigate('/invoice/create')}>
              <TplIcon name="plus" size={15} stroke={2.4} /> Create Invoice
            </button>
          </Card>

          {/* Inspections */}
          <Card d={300}>
            <CardHeader title="Inspections" count={inspections.length} actionLabel="+ New" action={openNewInspection} />
            {loadingInspections ? (
              <TplLoading rows={3} />
            ) : inspections.length === 0 ? (
              <EmptyState icon="shield" title="No inspections yet" subtitle="Add an inspection for this client and keep the history in one place." cta="Add Inspection" onCta={openNewInspection} />
            ) : (
              <ul className="lp-rows">
                {inspections.slice(0, 4).map((inspection) => (
                  <li key={inspection.id} className="lp-row">
                    <span className="lp-ic">
                      <TplIcon name="shield" size={16} />
                    </span>
                    <button type="button" className="cdd-row-main" onClick={() => navigate(`/inspections/${inspection.id}`)}>
                      <strong>{inspection.inspectionType || "Inspection"}</strong>
                      <small>
                        {fmtDate(inspection.inspectionDate || inspection.createdAt)} · {inspection.inspectorName || "Unassigned"}
                      </small>
                    </button>
                    <span className="lp-acts">
                      <button type="button" className="icon-btn sm" onClick={() => navigate(`/inspections/${inspection.id}`)} aria-label="Open inspection">
                        <TplIcon name="file" size={15} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn sm"
                        onClick={() => {
                          setEditingInspection(inspection);
                          setShowInspectionDialog(true);
                        }}
                        aria-label="Edit inspection"
                      >
                        <TplIcon name="edit" size={15} />
                      </button>
                      <button type="button" className="icon-btn sm cdd-danger" onClick={() => void handleDeleteInspection(inspection.id)} aria-label="Delete inspection">
                        <TplIcon name="trash" size={15} />
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Tasks */}
          <Card d={360}>
            <CardHeader title="Tasks" count={tasks.length} action={() => navigate('/tasks')} />
            {loadingTasks ? (
              <TplLoading rows={3} />
            ) : tasks.length === 0 ? (
              <EmptyState icon="check" title="No tasks yet" subtitle="Create a task to keep track of to-dos" cta="Add New Task" onCta={() => setIsTaskModalOpen(true)} />
            ) : (
              <>
                <ul className="lp-rows">
                  {tasks.slice(0, 4).map((task) => (
                    <li key={task.id} className="lp-row">
                      <TCheckbox checked={task.completed} onChange={() => toggleTask(task.id)} label={`Complete ${task.title}`} />
                      <span>
                        <strong className={task.completed ? "cdd-done" : undefined}>{task.title}</strong>
                        <small>Due {task.dueDate || "—"}</small>
                      </span>
                      <Chip tone={PRIORITY_TONE[task.priority] || "muted"}>{task.priority}</Chip>
                    </li>
                  ))}
                </ul>
                <button type="button" className="lane-add cdd-add" onClick={() => setIsTaskModalOpen(true)}>
                  <TplIcon name="plus" size={15} stroke={2.4} /> Add New Task
                </button>
              </>
            )}
          </Card>

          {/* Files */}
          <Card d={420}>
            <CardHeader title="Documents" count={documents.length} actionLabel="Open Files" action={() => navigate('/filemanager')} />
            {loadingDocs ? (
              <TplLoading rows={3} />
            ) : documents.length === 0 ? (
              <EmptyState icon="file" title="No documents uploaded" subtitle="Upload certificates, contracts, and files" cta="Upload Document" onCta={() => navigate('/filemanager')} />
            ) : (
              <ul className="lp-rows">
                {documents.slice(0, 4).map((doc: any) => {
                  const ext = doc.extension || doc.name?.split('.').pop() || '';
                  const sizeKb = doc.size ? (Number(doc.size) / 1024).toFixed(1) : '—';
                  return (
                    <li key={doc.id} className="lp-row">
                      <span className="lp-ic">
                        <TplIcon name="file" size={16} />
                      </span>
                      <span>
                        <strong>{doc.originalName || doc.name}</strong>
                        <small>{sizeKb} KB · {ext.toUpperCase()} · {doc.createdAt ? new Date(doc.createdAt).toLocaleDateString() : ''}</small>
                      </span>
                      <a href={getDownloadUrl(doc.id)} target="_blank" rel="noreferrer" className="icon-btn sm" aria-label={`Download ${doc.originalName || doc.name}`}>
                        <TplIcon name="download" size={15} />
                      </a>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {/* Emails */}
          <Card d={480}>
            <CardHeader title="Emails" count={emails.length} actionLabel="Compose" action={() => setShowComposeEmail(true)} />
            {loadingEmails ? (
              <TplLoading rows={3} />
            ) : emails.length === 0 ? (
              <EmptyState icon="mail" title="No emails yet" subtitle="Emails sent to or received from this client appear here" cta="Send Email" onCta={() => setShowComposeEmail(true)} />
            ) : (
              <ul className="lp-rows">
                {emails.slice(0, 4).map((email: any) => (
                  <li key={email.id} className="lp-row">
                    <span className="lp-ic">
                      <TplIcon name={email.status === "SENT" || email.sentAt ? "send" : "inbox"} size={16} />
                    </span>
                    <span>
                      <strong>{email.subject || "(No subject)"}</strong>
                      <small>
                        {[email.fromName || email.fromAddress, fmtDate(email.sentAt || email.receivedAt || email.createdAt)].filter(Boolean).join(" · ")}
                      </small>
                    </span>
                    {email.hasAttachments ? <TplIcon name="paperclip" size={14} /> : null}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Recent Activity / Timeline */}
          <Card d={540}>
            <CardHeader title="Recent Activity" />
            {activityHighlights.length > 0 ? (
              <div className="lp-stack cdd-highlights">
                {activityHighlights.map((item) => (
                  <TplNotice
                    key={item.id}
                    tone="accent"
                    action={item.action ? (
                      <button type="button" className="btn ghost sm" onClick={item.action}>
                        {item.actionLabel || "Open"}
                      </button>
                    ) : null}
                  >
                    <strong>{item.title}</strong> — {item.description} <span className="muted">({item.date})</span>
                  </TplNotice>
                ))}
              </div>
            ) : null}
            <div className="lp-scroll cdd-timeline">
              <ActivityTimeline entityType="Client" entityId={id!} />
            </div>
          </Card>

          {/* Notes */}
          <Card d={600}>
            <CardHeader title="Internal Notes" actionLabel="+ Add Note" action={() => setShowNoteForm(!showNoteForm)} />
            {showNoteForm && (
              <div className="lp-note-box">
                <textarea className="input" rows={4} placeholder="Type your note here..." value={newNote} onChange={(e) => setNewNote(e.target.value)} autoFocus />
                <div className="lp-chips cdd-note-acts">
                  <button type="button" className="btn ghost sm" onClick={() => setShowNoteForm(false)}>Cancel</button>
                  <button type="button" className="btn accent sm" onClick={handleAddNote} disabled={savingNote || !newNote.trim()}>
                    {savingNote ? "Saving..." : "Save Note"}
                  </button>
                </div>
              </div>
            )}
            {!internalNotes && !showNoteForm ? (
              <EmptyState icon="note" title="No notes yet" subtitle="Add a note to keep track of important information" cta="Add Note" onCta={() => setShowNoteForm(true)} />
            ) : internalNotes ? (
              <ul className="lp-notes">
                {internalNotes.split('\n\n---\n\n').map((note, index) => (
                  <li key={index}>
                    <p>{note}</p>
                  </li>
                ))}
              </ul>
            ) : null}
          </Card>
        </div>
      </div>

      {/* ═══════════ TASK MODAL (template Modal) ═══════════ */}
      <Modal
        open={isTaskModalOpen}
        onClose={() => setIsTaskModalOpen(false)}
        title="Add New Task"
        icon="check"
        width="min(480px, calc(100vw - 32px))"
        footer={
          <>
            <button type="button" className="btn ghost" onClick={() => setIsTaskModalOpen(false)}>Cancel</button>
            <button type="button" className="btn accent" onClick={handleAddTask} disabled={savingTask}>
              {savingTask ? "Saving…" : "Add Task"}
            </button>
          </>
        }
      >
        <div className="form">
          <Field label="Task Title">
            <input className="input" placeholder="Enter task description..." value={newTaskTitle} onChange={(e) => setNewTaskTitle(e.target.value)} autoFocus={isTaskModalOpen} />
          </Field>
          <div className="field-row">
            <Field label="Due Date">
              <input className="input" type="date" value={newTaskDate} onChange={(e) => setNewTaskDate(e.target.value)} />
            </Field>
            <Field label="Priority">
              <TSelect
                block
                label="Priority"
                value={newTaskPriority}
                onChange={(value: "High" | "Medium" | "Low") => setNewTaskPriority(value)}
                options={[
                  { value: "High", label: "High" },
                  { value: "Medium", label: "Medium" },
                  { value: "Low", label: "Low" },
                ]}
              />
            </Field>
          </div>
        </div>
      </Modal>

      {/* ═══════════ INSPECTION EDITOR ═══════════ */}
      {showInspectionDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-2xl bg-card text-foreground shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex items-start justify-between gap-4 border-b border-border p-5">
              <div>
                <h3 className="text-lg font-semibold text-foreground">
                  {editingInspection ? "Edit Inspection" : "New Inspection"}
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Use the same inspection workflow as the standalone inspections module.
                </p>
              </div>
              <Button variant="ghost" size="icon" onClick={closeInspectionDialog} aria-label="Close inspection editor">
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="p-5">
              <InspectionEditor
                initialInspection={editingInspection}
                lockedClientId={editingInspection ? undefined : id}
                onCancel={closeInspectionDialog}
                onSuccess={() => {
                  closeInspectionDialog();
                  fetchInspections();
                }}
              />
            </div>
          </div>
        </div>
      )}

      {isMobile && (
        <div className="bulkbar lp-mobile-bulk cdd-mobile-bar">
          {client.primaryPhone ? (
            <a href={`tel:${client.primaryPhone}`} className="btn outline">
              <TplIcon name="phone" size={15} /> Call
            </a>
          ) : (
            <button type="button" className="btn outline" disabled>
              <TplIcon name="phone" size={15} /> Call
            </button>
          )}
          <button type="button" className="btn outline" onClick={() => setShowComposeEmail(true)}>
            <TplIcon name="mail" size={15} /> Email
          </button>
          {editClient ? (
            <button type="button" className="btn accent" onClick={editClient}>
              <TplIcon name="edit" size={15} /> Edit
            </button>
          ) : null}
        </div>
      )}

      <ComposeEmailSheet
        isOpen={showComposeEmail}
        onClose={() => setShowComposeEmail(false)}
        defaultRecipientEmail={client.primaryEmail}
        defaultRecipientName={client.clientName}
        clientId={client.id}
        onSent={fetchEmails}
      />
    </TplPage>
  );
};

const ClientDetailPage = () => {
  const { id } = useParams<{ id: string }>();
  // Related records and pending responses belong to one client route only.
  return <ClientDetailContent key={id} />;
};

export default ClientDetailPage;
