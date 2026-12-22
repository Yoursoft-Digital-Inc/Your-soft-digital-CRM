// src/pages/Leads/Pipeline.tsx
//
// Sales Pipeline, drawn as the Planora template's Deals board (`.lanes` /
// `.lane` / `.dcard`, KPI strip, toolbar card and template drawer). Data,
// drag-and-drop status updates, conversion / meeting prompts and the shell
// top-bar events are the roofing CRM's own.

import React, { useState, useCallback, useEffect, useMemo, useRef } from "react";
import "./pipeline-planora.css";
import { getLeads, getLeadById, createLead, updateLead, deleteLead, updateLeadStatus, convertLead, type LeadEntity } from "@/features/leads";
import type { LeadStatus } from "@contracts/enums";
import { createCalendarEvent } from "@/features/calendar";
import { autocompleteAddress } from "@/features/roof-estimator/services/roof-estimator-service";
import { saveLeadDetailNavigationState } from "@/features/leads/lead-detail-navigation";
import { LeadFormDialog } from "@/pages/Leads/AllLeads";
import TplIcon from "@/components/planora/tpl/Icon";
import {
  Avatar as TAvatar,
  Card,
  Chip,
  Drawer as TDrawer,
  Empty,
  Menu,
  PageHead,
  Progress as TProgress,
  Select as TSelect,
} from "@/components/planora/tpl/ui";
import { hueOf } from "@/components/planora/tpl/format";
import { KpiRow, TplError, TplLoading, TplPage } from "./tpl-kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { FormAside } from "@/components/forms/FormShell";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/use-toast";
import { useCanPerformAction } from "@/hooks/usePermissionAccess";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/hooks/useIsMobile";
import api from "@/lib/axios";
import { askLeadStatusReason, type LeadStatusReason } from "@/features/leads/utils/lead-status-reason";
import { ComposeEmailSheet } from "@/features/emails/components/ComposeEmailSheet";
import { MobileCreateFab, SwipeActionCard } from "@/features/clients/components/responsive-helpers";
import {
  normalizeCanadianPostalCode,
  normalizeEmailAddress,
  normalizeWhitespace,
} from "@contracts/contact";
import {
  Plus,
  MapPin,
  CheckCircle2,
  Loader2,
  ArrowRightLeft,
  Building2,
  User,
  Video,
  CalendarDays,
  RefreshCw,
} from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";

// ============================================
// TYPES
// ============================================

interface Lead {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  company: string;
  jobTitle: string;
  location: string;
  source: string;
  status: string;
  score: number;
  temperature: "hot" | "warm" | "cold";
  value: number;
  currency: string;
  assignedTo: string;
  avatar?: string;
  createdAt: string;
  daysInStage: number;
  /** roofing: requested service (e.g. "Roof replacement quote") */
  serviceType: string;
  /** roofing: property street address + city */
  propertyAddress: string;
}

interface PipelineStage {
  id: string;
  name: string;
  /** template colour token (`.lane` reads it as `--sc`) */
  color: string;
  bgColor: string;
  leads: Lead[];
  /** Leads in this column on the server (the column shows the newest ones). */
  total?: number;
}

type LeadFormLead = React.ComponentProps<typeof LeadFormDialog>["lead"];

// ============================================
// PIPELINE STAGE DEFINITIONS
// ============================================

const pipelineStageConfig: Omit<PipelineStage, "leads">[] = [
  { id: "new", name: "New Leads", color: "var(--accent)", bgColor: "var(--accent-soft)" },
  { id: "contacted", name: "Contacted", color: "var(--blue)", bgColor: "var(--blue-bg)" },
  { id: "qualified", name: "Qualified", color: "var(--teal)", bgColor: "var(--teal-bg)" },
  { id: "proposal", name: "Proposal Sent", color: "var(--amber)", bgColor: "var(--amber-bg)" },
  { id: "negotiation", name: "Negotiation", color: "var(--pink)", bgColor: "var(--pink-bg)" },
  { id: "won", name: "Won", color: "var(--green)", bgColor: "var(--green-bg)" },
  { id: "lost", name: "Lost", color: "var(--red)", bgColor: "var(--red-bg)" },
  // Unqualified, duplicate, no response, out of area, future follow-up and dormant proposals.
  // Theme tokens (not --muted-foreground, an HSL triple, or a hard-coded light grey) so dark mode stays readable.
  { id: "inactive", name: "Inactive", color: "var(--muted)", bgColor: "var(--soft-2)" },
];

const statusToStageId: Record<string, string> = {
  NEW: "new", CONTACTED: "contacted", QUALIFIED: "qualified",
  PROPOSAL: "proposal", NEGOTIATION: "negotiation", WON: "won", LOST: "lost",
  DUPLICATE: "inactive", UNQUALIFIED: "inactive", NO_RESPONSE: "inactive",
  OUT_OF_SERVICE_AREA: "inactive", FUTURE_FOLLOW_UP: "inactive", DORMANT_PROPOSAL: "inactive",
  INACTIVE: "inactive",
};

const stageIdToStatus = new Map<string, LeadStatus>([
  ["new", "NEW"], ["contacted", "CONTACTED"], ["qualified", "QUALIFIED"],
  ["proposal", "PROPOSAL"], ["negotiation", "NEGOTIATION"], ["won", "WON"], ["lost", "LOST"],
]);

/** Map API lead to pipeline Lead */
function mapApiLeadToPipeline(apiLead: LeadEntity): Lead {
  const assignee = apiLead.assignedTo?.user;
  const assignedToName = assignee
    ? `${assignee.firstName || ""} ${assignee.lastName || ""} `.trim()
    : "Unassigned";
  const createdDate = new Date(apiLead.createdAt);
  const daysInStage = Math.max(0, Math.floor((Date.now() - createdDate.getTime()) / 86400000));

  return {
    id: apiLead.id,
    firstName: apiLead.firstName || "",
    lastName: apiLead.lastName || "",
    email: apiLead.email || "",
    phone: apiLead.phone || "",
    company: apiLead.companyName || "",
    jobTitle: apiLead.jobTitle || "",
    location: apiLead.location || "",
    source: apiLead.leadSource?.name || "",
    status: (apiLead.status || "NEW").toLowerCase(),
    score: apiLead.leadScore != null ? Math.min(apiLead.leadScore * 10, 100) : 50,
    temperature: apiLead.temperature === "HOT" ? "hot" : apiLead.temperature === "COLD" ? "cold" : "warm",
    value: apiLead.potentialValue || 0,
    currency: "CAD",
    assignedTo: assignedToName,
    createdAt: apiLead.createdAt,
    daysInStage,
    serviceType: apiLead.serviceType || "",
    propertyAddress: [apiLead.propertyAddress, apiLead.city].filter(Boolean).join(", "),
  };
}

function buildEmptyPipeline(): PipelineStage[] {
  return pipelineStageConfig.map((cfg) => ({ ...cfg, leads: [] }));
}

function mapApiLeadToDialogLead(apiLead: LeadEntity): NonNullable<LeadFormLead> {
  return {
    id: apiLead.id,
    firstName: apiLead.firstName || "",
    lastName: apiLead.lastName || "",
    email: apiLead.email || "",
    phone: apiLead.phone || "",
    companyName: (() => {
      const companyName = apiLead.companyName || "";
      if (companyName && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(companyName)) {
        return "";
      }
      return companyName;
    })(),
    jobTitle: apiLead.jobTitle || "",
    website: apiLead.website || "",
    location: apiLead.location || "",
    leadSourceName: (apiLead.leadSource?.name || "other").toLowerCase().replace(/\s+/g, "_"),
    status: apiLead.status || "NEW",
    displayScore: apiLead.leadScore != null ? Math.min(apiLead.leadScore * 10, 100) : 50,
    temperature: apiLead.temperature || "WARM",
    potentialValue: apiLead.potentialValue || 0,
    currency: "CAD",
    assignedTo: apiLead.assignedTo
      ? `${apiLead.assignedTo.user?.firstName || ""} ${apiLead.assignedTo.user?.lastName || ""}`.trim()
      : "",
    assignedToName: apiLead.assignedTo
      ? `${apiLead.assignedTo.user?.firstName || ""} ${apiLead.assignedTo.user?.lastName || ""}`.trim()
      : "",
    assignedToId: apiLead.assignedTo?.id || "",
    leadSourceId: apiLead.leadSource?.id || "",
    tags: (apiLead.tags || []).map((tag) => tag.name),
    notes: apiLead.notes || "",
    lastContact: apiLead.contactedDetails?.updatedAt || "",
    nextFollowUp: apiLead.followUpDateTime || "",
    createdAt: apiLead.createdAt,
    updatedAt: apiLead.updatedAt || "",
    propertyAddress: apiLead.propertyAddress || "",
    city: apiLead.city || "",
    state: apiLead.state || "",
    zipCode: apiLead.zipCode || "",
    propertyType: apiLead.propertyType || "",
    serviceType: apiLead.serviceType || "",
    isInsuranceClaim: apiLead.isInsuranceClaim || "",
    urgencyLevel: apiLead.urgencyLevel || "",
    preferredContactMethod: apiLead.preferredContactMethod || "",
    bestTimeToContact: apiLead.bestTimeToContact || "",
    issueDescription: apiLead.issueDescription || "",
    confirmedName: apiLead.confirmedName || false,
    confirmedPhone: apiLead.confirmedPhone || false,
    confirmedEmail: apiLead.confirmedEmail || false,
    confirmedAddress: apiLead.confirmedAddress || false,
    secondaryPhone: apiLead.secondaryPhone || "",
    spouseCoOwnerName: apiLead.spouseCoOwnerName || "",
    isHomeowner: apiLead.isHomeowner || "",
    isDecisionMaker: apiLead.isDecisionMaker || "",
    ownershipType: apiLead.ownershipType || "",
    roofAge: apiLead.roofAge || "",
    currentRoofMaterial: apiLead.currentRoofMaterial || "",
    numberOfStories: apiLead.numberOfStories || "",
    knownDamageType: apiLead.knownDamageType || [],
    damageOccurrenceDate: apiLead.damageOccurrenceDate || "",
    previousRoofWork: apiLead.previousRoofWork || "",
    previousRoofWorkDetails: apiLead.previousRoofWorkDetails || "",
    insuranceCompanyName: apiLead.insuranceCompanyName || "",
    hasClaimBeenFiled: apiLead.hasClaimBeenFiled || "",
    claimNumber: apiLead.claimNumber || "",
    adjusterAssigned: apiLead.adjusterAssigned || "",
    adjusterName: apiLead.adjusterName || "",
    adjusterPhone: apiLead.adjusterPhone || "",
    adjusterEmail: apiLead.adjusterEmail || "",
    adjusterMeetingDate: apiLead.adjusterMeetingDate || "",
    budgetRange: apiLead.budgetRange || "",
    workTimeline: apiLead.workTimeline || "",
    financingNeeded: apiLead.financingNeeded || "",
    gettingOtherQuotes: apiLead.gettingOtherQuotes || "",
    numberOfOtherQuotes: apiLead.numberOfOtherQuotes || undefined,
    topPriority: apiLead.topPriority || "",
    isHOA: apiLead.isHOA || "",
    hoaRestrictions: apiLead.hoaRestrictions || "",
    leadScore: apiLead.leadScore || undefined,
    disqualifiedReason: apiLead.disqualifiedReason || "",
    nextStep: apiLead.nextStep || "",
    followUpDateTime: apiLead.followUpDateTime || "",
    inspectionAppointmentDate: apiLead.inspectionAppointmentDate || "",
    qualificationCallNotes: apiLead.qualificationCallNotes || "",
    closureReason: apiLead.closureReason || "",
    duplicateOfLeadId: apiLead.duplicateOfLeadId || "",
    closedAt: apiLead.closedAt || "",
    reactivateAt: apiLead.reactivateAt || "",
  };
}

// ============================================
// UTILITY FUNCTIONS
// ============================================

const formatCurrency = (amount: number, currency: string = "CAD"): string =>
  new Intl.NumberFormat("en-CA", { style: "currency", currency, minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(amount);

/** Template chip tone + label per lead temperature. */
const TEMP_TONE: Record<string, { tone: string; label: string }> = {
  hot: { tone: "red", label: "Hot" },
  warm: { tone: "amber", label: "Warm" },
  cold: { tone: "blue", label: "Cold" },
};

const getScoreColor = (score: number): string => {
  if (score >= 80) return "var(--green)";
  if (score >= 60) return "var(--amber)";
  if (score >= 40) return "#F97316";
  return "var(--red)";
};

const formatDate = (dateStr: string) => {
  try {
    return new Date(dateStr).toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric" });
  } catch { return dateStr; }
};

/** "ROOF_REPLACEMENT" → "Roof replacement"; free text is shown as entered. */
const formatServiceType = (value: string): string => {
  const text = value.trim();
  if (!/^[A-Z0-9_]+$/.test(text)) return text;
  const words = text.toLowerCase().replace(/_+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

const leadDisplayName = (lead: Lead): string =>
  `${lead.firstName || ""} ${lead.lastName || ""}`.trim() || lead.email || "Lead";

const normalizeLookupKey = (value: string) =>
  value.trim().toLowerCase().replace(/\s+/g, " ");

const pickTagColor = (tagName: string): string => {
  const palette = ["#0979A0", "#01ACE2", "#F59E0B", "#EF4444", "#0EA5E9", "#8B5CF6"];
  const hash = [...tagName].reduce((total, char) => total + char.charCodeAt(0), 0);
  return palette[hash % palette.length];
};

const parseTagNames = (input: string[] | string | undefined): string[] => {
  if (Array.isArray(input)) {
    return [...new Set(input.map((tag) => tag.trim()).filter(Boolean))];
  }

  if (typeof input !== "string") {
    return [];
  }

  return [...new Set(input.split(",").map((tag) => tag.trim()).filter(Boolean))];
};

// ============================================
// LEAD CARD COMPONENT (Draggable) — template Deals.jsx `.dcard`
// ============================================

const PipelineLeadCard = ({
  lead, stageColor, index = 0, onOpenRecord, onPreview, onEdit, onDelete, isMobile = false, enableNativeDrag = true,
}: {
  lead: Lead; stageColor: string;
  index?: number;
  onOpenRecord: () => void;
  onPreview: () => void;
  onEdit: () => void;
  onDelete: () => void;
  isMobile?: boolean;
  enableNativeDrag?: boolean;
}) => {
  const temp = TEMP_TONE[lead.temperature];
  const [dragging, setDragging] = useState(false);
  const name = leadDisplayName(lead);
  const menu = [
    { label: "View", icon: "eye", run: onPreview },
    { label: "Edit", icon: "edit", run: onEdit },
    "divider",
    { label: "Delete", icon: "trash", tone: "danger", run: onDelete },
  ];

  const handleDragStart = (e: React.DragEvent) => {
    e.dataTransfer.setData("application/lead-id", lead.id);
    e.dataTransfer.effectAllowed = "move";
    setDragging(true);
  };

  const handleDragEnd = () => {
    setDragging(false);
  };

  const content = (
    <article
      className={cn("dcard pipeline-reference-card", dragging && "is-drag", !enableNativeDrag && "pl-pipe-static")}
      style={{ "--i": index } as React.CSSProperties}
      data-lead-id={lead.id}
      draggable={enableNativeDrag}
      onDragStart={enableNativeDrag ? handleDragStart : undefined}
      onDragEnd={enableNativeDrag ? handleDragEnd : undefined}
      role="button"
      tabIndex={0}
      aria-label={`Open ${name}, ${formatCurrency(lead.value, lead.currency)}`}
      onClick={onOpenRecord}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return;
        event.preventDefault();
        onOpenRecord();
      }}
    >
      <div className="dcard-top">
        <TAvatar name={name} hue={hueOf(name)} size={36} />
        <span className="dcard-title">
          <strong>{name}</strong>
          <small>{[lead.company, lead.email || lead.phone].filter(Boolean).join(" · ") || "—"}</small>
        </span>
        {!isMobile ? (
          <span onClick={(e) => e.stopPropagation()}>
            <Menu icon="dotsV" size={18} label={`Actions for ${name}`} items={menu} />
          </span>
        ) : null}
      </div>
      {lead.serviceType || lead.propertyAddress ? (
        <div className="pl-pipe-job">
          {lead.serviceType ? (
            <span title={lead.serviceType}>
              <TplIcon name="home" size={13} />
              <em>{formatServiceType(lead.serviceType)}</em>
            </span>
          ) : null}
          {lead.propertyAddress ? (
            <span title={lead.propertyAddress}>
              <TplIcon name="pin" size={13} />
              <em>{lead.propertyAddress}</em>
            </span>
          ) : null}
        </div>
      ) : null}
      <div className="dcard-mid">
        <b>{formatCurrency(lead.value, lead.currency)}</b>
        <span className="dcard-prob" style={{ color: getScoreColor(lead.score) }}>{lead.score}%</span>
      </div>
      <TProgress value={lead.score} color={stageColor} thin />
      <div className="dcard-foot">
        <span className="dcard-close">
          <TplIcon name="clock" size={13} />
          {lead.daysInStage}d
          {temp ? <Chip tone={temp.tone} className="sm">{temp.label}</Chip> : null}
        </span>
        {lead.assignedTo && lead.assignedTo !== "Unassigned" ? (
          <span data-tip={lead.assignedTo}>
            <TAvatar name={lead.assignedTo} hue={hueOf(lead.assignedTo)} size={26} />
          </span>
        ) : (
          <span className="muted" style={{ fontSize: 12 }}>Unassigned</span>
        )}
      </div>
    </article>
  );

  if (isMobile && !enableNativeDrag) {
    return <SwipeActionCard onView={onPreview} onDelete={onDelete}>{content}</SwipeActionCard>;
  }

  return content;
};

// ============================================
// PIPELINE COLUMN COMPONENT (Drop Target) — template `.lane`
// ============================================

const PipelineColumn = ({
  stage, index = 0, onLeadOpenRecord, onLeadPreview, onLeadEdit, onLeadDelete, onAddLead, onDropLead, canCreate = true, isMobile = false, enableNativeDrag = true,
}: {
  stage: PipelineStage;
  index?: number;
  onLeadOpenRecord: (lead: Lead) => void;
  onLeadPreview: (lead: Lead) => void;
  onLeadEdit: (lead: Lead) => void;
  onLeadDelete: (lead: Lead) => void;
  onAddLead: (stageId: string) => void;
  onDropLead: (leadId: string, targetStageId: string) => void;
  canCreate?: boolean;
  isMobile?: boolean;
  enableNativeDrag?: boolean;
}) => {
  const totalValue = stage.leads.reduce((acc, lead) => acc + lead.value, 0);
  const [isDragOver, setIsDragOver] = useState(false);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    // Only set false if we're leaving the column entirely, not entering a child
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setIsDragOver(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const leadId = e.dataTransfer.getData("application/lead-id");
    if (leadId) {
      onDropLead(leadId, stage.id);
    }
  };

  return (
    <Card
      className={cn("lane pipeline-reference-column", isDragOver && "over")}
      d={260 + index * 70}
      data-stage-id={stage.id}
      style={{ "--sc": stage.color }}
      aria-label={`${stage.name} stage`}
      onDragOver={enableNativeDrag ? handleDragOver : undefined}
      onDragLeave={enableNativeDrag ? handleDragLeave : undefined}
      onDrop={enableNativeDrag ? handleDrop : undefined}
    >
      <header className="lane-head rv" style={{ "--i": 0 } as React.CSSProperties}>
        <span className="lane-name">
          <i />
          {stage.name}
          <em title={stage.total && stage.total > stage.leads.length ? `Showing the newest ${stage.leads.length} of ${stage.total}` : undefined}>{stage.total ?? stage.leads.length}</em>
        </span>
        <b>{formatCurrency(totalValue)}</b>
      </header>
      <div className="lane-body pipeline-reference-column-body">
        {stage.leads.map((lead, i) => (
          <PipelineLeadCard
            key={lead.id}
            lead={lead}
            index={i}
            stageColor={stage.color}
            onOpenRecord={() => onLeadOpenRecord(lead)}
            onPreview={() => onLeadPreview(lead)}
            onEdit={() => onLeadEdit(lead)}
            onDelete={() => onLeadDelete(lead)}
            isMobile={isMobile}
            enableNativeDrag={enableNativeDrag}
          />
        ))}
        {stage.leads.length === 0 ? (
          <div className="lane-empty">
            <TplIcon name={stage.id === "won" ? "trophy" : "board"} size={18} />
            {isDragOver ? `Drop here to move to ${stage.name}` : "No leads in this stage"}
          </div>
        ) : null}
        {isDragOver && stage.leads.length ? <div className="lane-drop">Drop here to move to {stage.name}</div> : null}
      </div>
      {canCreate ? (
        <button type="button" className="lane-add" onClick={() => onAddLead(stage.id)} title={`Add Lead to ${stage.name}`}>
          <TplIcon name="plus" size={15} stroke={2.4} /> Add Lead
        </button>
      ) : null}
    </Card>
  );
};

// ============================================
// LEAD DETAIL PANEL — template Drawer (ui.tsx)
// ============================================

const LeadDetailPanel = ({
  lead,
  open,
  onClose,
  onEmail,
  onCall,
  stageColor,
}: {
  lead: Lead;
  open: boolean;
  onClose: () => void;
  onEmail: () => void;
  onCall: () => void;
  stageColor: string;
}) => {
  const temp = TEMP_TONE[lead.temperature];
  const name = leadDisplayName(lead);
  const rows: Array<[string, React.ReactNode]> = [
    ["Email", lead.email ? <a className="lp-link" href={`mailto:${lead.email}`}>{lead.email}</a> : "—"],
    ["Phone", lead.phone ? <a className="lp-link" href={`tel:${lead.phone}`}>{lead.phone}</a> : "—"],
    ["Property", lead.propertyAddress || "—"],
    ["Service", lead.serviceType ? formatServiceType(lead.serviceType) : "—"],
    ["Company", lead.company || "—"],
    ["Job Title", lead.jobTitle || "—"],
    ["Lead Source", lead.source || "—"],
    ["Assigned To", lead.assignedTo || "Unassigned"],
    ["Created", formatDate(lead.createdAt)],
    ["Days in Stage", `${lead.daysInStage} days`],
  ];

  return (
    <TDrawer
      open={open}
      onClose={onClose}
      title="Lead Details"
      width={440}
      footer={
        <>
          <button type="button" className="btn accent" onClick={onEmail}>
            <TplIcon name="mail" size={16} /> Send Email
          </button>
          <button type="button" className="btn outline" onClick={onCall}>
            <TplIcon name="phone" size={16} /> Call
          </button>
        </>
      }
    >
      <div className="lp-profile">
        <TAvatar name={name} hue={hueOf(name)} size={64} />
        <h2>{name}</h2>
        <p>{lead.jobTitle || lead.company || "—"}</p>
        <div className="lp-chips">
          <Chip tone="accent" dot>
            <span style={{ color: stageColor, textTransform: "capitalize" }}>{lead.status}</span>
          </Chip>
          {temp ? <Chip tone={temp.tone}>{temp.label}</Chip> : null}
        </div>
      </div>
      <div className="dr-value" style={{ marginTop: 18 }}>
        <strong>{formatCurrency(lead.value, lead.currency)}</strong>
        <Chip tone="muted">
          Lead Score <b style={{ color: getScoreColor(lead.score) }}>{lead.score}%</b>
        </Chip>
      </div>
      <dl className="lp-kv" style={{ marginTop: 18 }}>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd style={label === "Lead Source" ? { textTransform: "capitalize" } : undefined}>{value}</dd>
          </div>
        ))}
      </dl>
    </TDrawer>
  );
};

// ============================================
// MAIN PIPELINE PAGE COMPONENT
// ============================================

const Pipeline = () => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const { isMobile } = useIsMobile();
  const canCreateLeads = useCanPerformAction("leads", "create");
  const [pipeline, setPipeline] = useState<PipelineStage[]>(buildEmptyPipeline());
  const [searchQuery, setSearchQuery] = useState("");
  const [filterTemperature, setFilterTemperature] = useState("all");
  const [filterSource, setFilterSource] = useState("all");
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAddLeadDialogOpen, setIsAddLeadDialogOpen] = useState(false);
  const [pendingAddStageId, setPendingAddStageId] = useState<string | null>(null);
  const [leadDialogMode, setLeadDialogMode] = useState<"create" | "edit">("create");
  const [editingLead, setEditingLead] = useState<LeadFormLead>(null);
  const [emailComposerTarget, setEmailComposerTarget] = useState<{ to: string; name: string; leadId?: string } | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [loadError, setLoadError] = useState(false);
  // Last previewed lead, kept briefly after close so the drawer can animate out.
  const [panelLead, setPanelLead] = useState<Lead | null>(null);
  const demoPrefix = location.pathname === "/demo" || location.pathname.startsWith("/demo/") ? "/demo" : "";

  useEffect(() => {
    if (selectedLead) {
      setPanelLead(selectedLead);
      return undefined;
    }
    const timer = window.setTimeout(() => setPanelLead(null), 320);
    return () => window.clearTimeout(timer);
  }, [selectedLead]);

  useEffect(() => {
    const createJob = () => navigate(`${location.pathname.startsWith("/demo/") ? "/demo" : ""}/projects/add`);
    const filterPriority = (event: Event) => setFilterTemperature((event as CustomEvent<string>).detail || "all");
    window.addEventListener("zodo:pipeline-create-job", createJob);
    window.addEventListener("zodo:pipeline-priority", filterPriority);
    return () => {
      window.removeEventListener("zodo:pipeline-create-job", createJob);
      window.removeEventListener("zodo:pipeline-priority", filterPriority);
    };
  }, [location.pathname, navigate]);

  // ── Conversion dialog state ──
  const [convertingLead, setConvertingLead] = useState<{ lead: Lead; sourceStageId: string } | null>(null);
  const [convertClientType, setConvertClientType] = useState<"INDIVIDUAL" | "COMPANY">("INDIVIDUAL");
  const [convertCreateContact, setConvertCreateContact] = useState(true);
  const [convertLoading, setConvertLoading] = useState(false);
  const [convertError, setConvertError] = useState<string | null>(null);

  // ── Meeting dialog state (Qualified prompt) ──
  const [meetingDialogOpen, setMeetingDialogOpen] = useState(false);
  const [qualifyingLead, setQualifyingLead] = useState<{ lead: Lead; sourceStageId: string } | null>(null);
  const [meetingType, setMeetingType] = useState<"online" | "offline">("online");
  const [meetingTitle, setMeetingTitle] = useState("");
  const [meetingDate, setMeetingDate] = useState("");
  const [meetingTime, setMeetingTime] = useState("10:00");
  const [meetingDuration, setMeetingDuration] = useState("30");
  const [meetingLocation, setMeetingLocation] = useState("");
  const [meetingLink, setMeetingLink] = useState("");
  const [meetingNotes, setMeetingNotes] = useState("");
  const [meetingSubmitting, setMeetingSubmitting] = useState(false);
  const [locSuggestions, setLocSuggestions] = useState<Array<{ description: string; placeId: string }>>([]);
  const [showLocSuggestions, setShowLocSuggestions] = useState(false);
  const locAutocompleteRef = useRef<HTMLDivElement>(null);
  const locDebounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Close location autocomplete on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (locAutocompleteRef.current && !locAutocompleteRef.current.contains(e.target as Node)) {
        setShowLocSuggestions(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Debounced location autocomplete handler
  const handleLocationChange = useCallback((value: string) => {
    setMeetingLocation(value);
    if (locDebounceTimer.current) clearTimeout(locDebounceTimer.current);
    if (value.length < 3) {
      setLocSuggestions([]);
      setShowLocSuggestions(false);
      return;
    }
    locDebounceTimer.current = setTimeout(async () => {
      try {
        const results = await autocompleteAddress(value);
        setLocSuggestions(results);
        setShowLocSuggestions(results.length > 0);
      } catch {
        setLocSuggestions([]);
        setShowLocSuggestions(false);
      }
    }, 300);
  }, []);

  const selectLocSuggestion = (description: string) => {
    setMeetingLocation(description);
    setLocSuggestions([]);
    setShowLocSuggestions(false);
  };

  const loadPipeline = useCallback(async (options?: { showSpinner?: boolean }) => {
    const showSpinner = options?.showSpinner ?? true;

    try {
      if (showSpinner) {
        setLoading(true);
      }
      setLoadError(false);

      // One request: every column with its newest leads and its full count (not every lead).
      const response = await api.get("/leads/pipeline");
      const columns: Array<{ status: string; count: number; leads: LeadEntity[] }> = Array.isArray(response.data?.data) ? response.data.data : [];
      const stages = buildEmptyPipeline();

      columns.forEach((column) => {
        const stage = stages.find((item) => item.id === (statusToStageId[String(column.status).toUpperCase()] || "new"));
        if (!stage) return;
        stage.total = (stage.total || 0) + (Number(column.count) || 0);
        (column.leads || []).map(mapApiLeadToPipeline).forEach((lead) => stage.leads.push(lead));
      });

      setPipeline(stages);
      setSelectedLead((prev) => {
        if (!prev) {
          return prev;
        }

        const refreshedLead = stages.flatMap((stage) => stage.leads).find((lead) => lead.id === prev.id);
        return refreshedLead || null;
      });
    } catch (error) {
      console.error("Failed to fetch pipeline leads:", error);
      setLoadError(true);
      toast({ title: "Error", description: "Failed to load pipeline data.", variant: "destructive" });
    } finally {
      if (showSpinner) {
        setLoading(false);
      }
    }
  }, [toast]);

  useEffect(() => {
    void loadPipeline();
  }, [loadPipeline]);

  const displayedPipeline = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();

    return pipeline.map((stage) => ({
      ...stage,
      leads: stage.leads.filter((lead) => {
        const matchesSearch = !normalizedQuery || [
          lead.firstName,
          lead.lastName,
          lead.email,
          lead.phone,
          lead.company,
          lead.jobTitle,
          lead.assignedTo,
          lead.source,
        ].some((value) => value.toLowerCase().includes(normalizedQuery));

        const matchesTemperature = filterTemperature === "all" || lead.temperature === filterTemperature;
        const matchesSource = filterSource === "all" || lead.source === filterSource;

        return matchesSearch && matchesTemperature && matchesSource;
      }),
    }));
  }, [filterSource, filterTemperature, pipeline, searchQuery]);

  const totalLeads = displayedPipeline.reduce((acc, stage) => acc + stage.leads.length, 0);
  const totalValue = displayedPipeline.reduce((acc, stage) => acc + stage.leads.reduce((sum, lead) => sum + lead.value, 0), 0);
  const wonStage = displayedPipeline.find((stage) => stage.id === "won");
  const wonValue = wonStage?.leads.reduce((acc, lead) => acc + lead.value, 0) || 0;
  const wonCount = wonStage?.leads.length || 0;
  const sourceOptions = useMemo(
    () => [...new Set(pipeline.flatMap((stage) => stage.leads.map((lead) => lead.source).filter(Boolean)))].sort((a, b) => a.localeCompare(b)),
    [pipeline]
  );
  const activeFilterCount = Number(filterTemperature !== "all") + Number(filterSource !== "all");
  const hasDisplayedLeads = displayedPipeline.some((stage) => stage.leads.length > 0);
  // Match the responsive Kanban board behavior by always using the board's
  // native drag-and-drop path instead of switching mobile cards into swipe mode.
  const enableNativePipelineDrag = true;

  // Find the stage color for the selected lead
  const selectedLeadStageColor = selectedLead
    ? pipeline.find((s) => s.leads.some((l) => l.id === selectedLead.id))?.color || "var(--accent)"
    : "var(--accent)";

  const leadDetailNavigationState = useMemo(
    () => ({
      from: `${location.pathname}${location.search}${location.hash}`,
      fromLabel: "Pipeline",
    }),
    [location.hash, location.pathname, location.search],
  );

  const handleLeadOpenRecord = (lead: Lead) => {
    saveLeadDetailNavigationState(lead.id, leadDetailNavigationState);
    navigate(`/leads/${lead.id}`, { state: leadDetailNavigationState });
  };

  const handleLeadPreview = (lead: Lead) => {
    setSelectedLead(lead);
  };

  const resolveTagIdsByNames = useCallback(async (tagInput: string[] | string | undefined) => {
    const tagNames = parseTagNames(tagInput);
    if (tagNames.length === 0) {
      return [];
    }

    const tagResponse = await api.get("/tags/all");
    const tagData = tagResponse.data?.data || tagResponse.data || [];
    const tagMap = new Map(
      (Array.isArray(tagData) ? tagData : []).map((tag: any) => [normalizeLookupKey(String(tag.name || "")), tag])
    );

    const missingNames = tagNames.filter((name) => !tagMap.has(normalizeLookupKey(name)));
    if (missingNames.length > 0) {
      const createdTags = await Promise.all(
        missingNames.map(async (name) => {
          const response = await api.post("/tags", { name, color: pickTagColor(name) });
          return response.data?.data || response.data;
        })
      );

      createdTags.forEach((tag: any) => {
        tagMap.set(normalizeLookupKey(String(tag.name || "")), tag);
      });
    }

    return tagNames
      .map((name) => tagMap.get(normalizeLookupKey(name))?.id)
      .filter((id): id is string => Boolean(id));
  }, []);

  const buildLeadMutationPayload = useCallback(async (data: Record<string, any>, options?: { requestedStageId?: string | null }) => {
    const requestedStatus = options?.requestedStageId ? stageIdToStatus.get(options.requestedStageId) : undefined;
    const selectedStatus = data.status ? String(data.status).toUpperCase() : undefined;
    const resolvedStatus = requestedStatus && (!selectedStatus || selectedStatus === "NEW")
      ? requestedStatus
      : (selectedStatus || "NEW");

    const apiData: Record<string, any> = {
      firstName: normalizeWhitespace(data.firstName),
      lastName: normalizeWhitespace(data.lastName),
      email: data.email ? normalizeEmailAddress(data.email) : undefined,
      phone: data.phone?.trim() || undefined,
      companyName: data.companyName?.trim() || "",
      jobTitle: data.jobTitle?.trim() || undefined,
      website: data.website && data.website.trim() ? data.website.trim() : undefined,
      location: data.location?.trim() || undefined,
      status: resolvedStatus,
      temperature: String(data.temperature || "WARM").toUpperCase(),
      potentialValue: data.potentialValue || 0,
      notes: data.notes?.trim() || undefined,
      ...buildNewFieldsPayload(data),
    };

    if (data.leadSourceId && data.leadSourceId !== "none" && data.leadSourceId !== "") {
      apiData.leadSourceId = data.leadSourceId;
    } else if ("leadSourceId" in data) {
      apiData.leadSourceId = null;
    }

    if (data.assignedToId && data.assignedToId !== "unassigned" && data.assignedToId !== "") {
      apiData.assignedToId = data.assignedToId;
    } else if ("assignedToId" in data) {
      apiData.assignedToId = null;
    }

    const tagIds = await resolveTagIdsByNames(data.tags);
    if (tagIds.length > 0 || "tags" in data) {
      apiData.tagIds = tagIds;
    }

    return apiData;
  }, [resolveTagIdsByNames]);

  const handleLeadEdit = async (lead: Lead) => {
    try {
      const apiLead = await getLeadById(lead.id);
      setLeadDialogMode("edit");
      setEditingLead(mapApiLeadToDialogLead(apiLead));
      setPendingAddStageId(null);
      setIsAddLeadDialogOpen(true);
    } catch (error) {
      console.error("Failed to load lead for editing:", error);
      toast({
        title: "Error",
        description: "Failed to load that lead for editing.",
        variant: "destructive",
      });
    }
  };

  const handleLeadDelete = async (lead: Lead) => {
    try {
      await deleteLead(lead.id);
      setPipeline((prev) => prev.map((stage) => ({ ...stage, leads: stage.leads.filter((l) => l.id !== lead.id) })));
      if (selectedLead?.id === lead.id) setSelectedLead(null);
      toast({ title: "Lead Deleted", description: `${lead.firstName} ${lead.lastName} has been removed.`, variant: "destructive" });
    } catch (error) {
      console.error("Failed to delete lead:", error);
      toast({ title: "Error", description: "Failed to delete lead.", variant: "destructive" });
    }
  };

  const buildNewFieldsPayload = (data: Record<string, any>) => {
    const opt = (value: any) => {
      if (typeof value === "string") {
        const trimmed = value.trim();
        return trimmed ? trimmed : undefined;
      }

      return value && value !== "" ? value : undefined;
    };

    return {
      propertyAddress: opt(data.propertyAddress),
      city: opt(data.city),
      state: opt(data.state),
      zipCode: data.zipCode ? normalizeCanadianPostalCode(data.zipCode) : undefined,
      propertyType: opt(data.propertyType),
      serviceType: opt(data.serviceType),
      isInsuranceClaim: opt(data.isInsuranceClaim),
      urgencyLevel: opt(data.urgencyLevel),
      preferredContactMethod: opt(data.preferredContactMethod),
      bestTimeToContact: opt(data.bestTimeToContact),
      issueDescription: opt(data.issueDescription),
      confirmedName: data.confirmedName || false,
      confirmedPhone: data.confirmedPhone || false,
      confirmedEmail: data.confirmedEmail || false,
      confirmedAddress: data.confirmedAddress || false,
      secondaryPhone: opt(data.secondaryPhone),
      spouseCoOwnerName: data.spouseCoOwnerName ? normalizeWhitespace(data.spouseCoOwnerName) : undefined,
      isHomeowner: opt(data.isHomeowner),
      isDecisionMaker: opt(data.isDecisionMaker),
      ownershipType: opt(data.ownershipType),
      roofAge: opt(data.roofAge),
      currentRoofMaterial: opt(data.currentRoofMaterial),
      numberOfStories: opt(data.numberOfStories),
      knownDamageType: Array.isArray(data.knownDamageType) && data.knownDamageType.length > 0 ? data.knownDamageType : undefined,
      damageOccurrenceDate: opt(data.damageOccurrenceDate),
      previousRoofWork: opt(data.previousRoofWork),
      previousRoofWorkDetails: opt(data.previousRoofWorkDetails),
      insuranceCompanyName: opt(data.insuranceCompanyName),
      hasClaimBeenFiled: opt(data.hasClaimBeenFiled),
      claimNumber: opt(data.claimNumber),
      adjusterAssigned: opt(data.adjusterAssigned),
      adjusterName: data.adjusterName ? normalizeWhitespace(data.adjusterName) : undefined,
      adjusterPhone: opt(data.adjusterPhone),
      adjusterEmail: data.adjusterEmail ? normalizeEmailAddress(data.adjusterEmail) : undefined,
      adjusterMeetingDate: opt(data.adjusterMeetingDate),
      budgetRange: opt(data.budgetRange),
      workTimeline: opt(data.workTimeline),
      financingNeeded: opt(data.financingNeeded),
      gettingOtherQuotes: opt(data.gettingOtherQuotes),
      numberOfOtherQuotes: data.numberOfOtherQuotes || undefined,
      topPriority: opt(data.topPriority),
      isHOA: opt(data.isHOA),
      hoaRestrictions: opt(data.hoaRestrictions),
      leadScore: data.leadScore || undefined,
      disqualifiedReason: opt(data.disqualifiedReason),
      nextStep: opt(data.nextStep),
      followUpDateTime: opt(data.followUpDateTime),
      inspectionAppointmentDate: opt(data.inspectionAppointmentDate),
      qualificationCallNotes: opt(data.qualificationCallNotes),
    };
  };

  const openAddLeadDialog = (stageId?: string | null) => {
    if (!canCreateLeads) {
      toast({
        title: "Access denied",
        description: "You no longer have permission to create leads.",
        variant: "destructive",
      });
      return;
    }

    setLeadDialogMode("create");
    setEditingLead(null);
    setPendingAddStageId(stageId ?? null);
    setIsAddLeadDialogOpen(true);
  };

  const closeAddLeadDialog = () => {
    setIsAddLeadDialogOpen(false);
    setPendingAddStageId(null);
    setEditingLead(null);
  };

  const getLeadErrorMessage = (error: any, fallback: string) => {
    const responseData = error?.response?.data;

    if (
      typeof responseData?.message === "string" &&
      responseData.message.trim() &&
      responseData.message !== "Validation failed"
    ) {
      return responseData.message;
    }

    const validationErrors = responseData?.details?.errors;
    if (validationErrors && typeof validationErrors === "object") {
      for (const value of Object.values(validationErrors)) {
        if (Array.isArray(value) && value.length > 0 && typeof value[0] === "string") {
          return value[0];
        }
      }
    }

    return responseData?.message || error?.message || fallback;
  };

  const handleCreateLeadFromDialog = async (data: any) => {
    if (!canCreateLeads) {
      toast({
        title: "Access denied",
        description: "You no longer have permission to create leads.",
        variant: "destructive",
      });
      return false;
    }

    try {
      const apiData = await buildLeadMutationPayload(data, { requestedStageId: pendingAddStageId });
      let responseData;
      try {
        responseData = await createLead(apiData);
      } catch (error: any) {
        // Same override as All Leads: show the possible duplicates and let the user create anyway.
        if (error?.response?.status !== 409 || error?.response?.data?.error !== "DUPLICATE_LEAD_DETECTED") throw error;
        const matches: any[] = error.response.data.duplicates || [];
        const summary = matches
          .slice(0, 3)
          .map((match) => {
            const name = match?.leadName || [match?.lead?.firstName, match?.lead?.lastName].filter(Boolean).join(" ") || "Lead";
            const fields = Array.isArray(match?.matchedFields) && match.matchedFields.length ? ` (same ${match.matchedFields.join(", ")})` : "";
            return `- ${name}${fields}`;
          })
          .join("\n");
        const confirmed = window.confirm(
          `This lead may already exist:\n${summary || "- a matching lead"}\n\nCreate it anyway?`
        );
        if (!confirmed) return false;
        responseData = await createLead({ ...apiData, skipDuplicateCheck: true });
      }
      const newLead = mapApiLeadToPipeline(responseData);
      await loadPipeline({ showSpinner: false });
      const targetStageId = statusToStageId[(newLead.status || "new").toUpperCase()] || "new";
      const stageName = pipelineStageConfig.find((stage) => stage.id === targetStageId)?.name || "the pipeline";
      toast({
        title: "Lead Added",
        description: `${newLead.firstName} ${newLead.lastName} was added to ${stageName}.`,
      });
      return true;
    } catch (error: any) {
      console.error("Failed to add lead from pipeline:", error);
      toast({
        title: "Error",
        description: getLeadErrorMessage(error, "Failed to add lead."),
        variant: "destructive",
      });
      return false;
    }
  };

  const handleUpdateLeadFromDialog = async (data: any) => {
    if (!editingLead?.id) {
      return false;
    }

    try {
      const apiData = await buildLeadMutationPayload(data);
      const responseData = await updateLead(editingLead.id, apiData as any);
      const updatedLead = mapApiLeadToPipeline(responseData);
      await loadPipeline({ showSpinner: false });
      toast({
        title: "Lead Updated",
        description: `${updatedLead.firstName} ${updatedLead.lastName} was updated successfully.`,
      });
      return true;
    } catch (error: any) {
      console.error("Failed to update lead from pipeline:", error);
      toast({
        title: "Error",
        description: getLeadErrorMessage(error, "Failed to update lead."),
        variant: "destructive",
      });
      return false;
    }
  };

  const handleLeadDialogSubmit = async (data: any) =>
    leadDialogMode === "edit" ? handleUpdateLeadFromDialog(data) : handleCreateLeadFromDialog(data);

  const openLeadEmailComposer = useCallback((lead: Lead) => {
    if (!lead.email) {
      toast({
        title: "Email Missing",
        description: "This lead does not have an email address yet.",
        variant: "destructive",
      });
      return;
    }

    setEmailComposerTarget({
      to: lead.email,
      name: `${lead.firstName} ${lead.lastName}`.trim() || lead.email,
      leadId: lead.id,
    });
  }, [toast]);

  const handleCallLead = useCallback((lead: Lead) => {
    if (!lead.phone) {
      toast({
        title: "Phone Missing",
        description: "This lead does not have a phone number yet.",
        variant: "destructive",
      });
      return;
    }

    window.location.href = `tel:${lead.phone}`;
  }, [toast]);

  const handleAddLead = (stageId: string) => {
    openAddLeadDialog(stageId);
  };

  // Drag & Drop: move lead to a new stage and update backend status
  const handleDropLead = async (leadId: string, targetStageId: string) => {
    // Find the lead and its current stage
    let movedLead: Lead | null = null;
    let sourceStageId: string | null = null;

    for (const stage of pipeline) {
      const found = stage.leads.find((l) => l.id === leadId);
      if (found) {
        movedLead = found;
        sourceStageId = stage.id;
        break;
      }
    }

    if (!movedLead || sourceStageId === targetStageId) return;

    const newStatus = stageIdToStatus.get(targetStageId);
    if (!newStatus) {
      if (targetStageId === "inactive") {
        toast({ title: "Pick a status", description: "Open the lead and choose the inactive status (unqualified, no response...) with its details." });
      }
      return;
    }

    // Lost needs a reason before the move.
    let reason: LeadStatusReason | undefined;
    if (targetStageId === "lost") {
      const result = await askLeadStatusReason("LOST");
      if (!result.ok) {
        if (result.message) toast({ title: "Not moved", description: result.message, variant: "destructive" });
        return;
      }
      reason = result.reason;
    }

    // ── Special handling: dropping into "Won" triggers conversion dialog ──
    if (targetStageId === "won") {
      setConvertClientType(movedLead.company ? "COMPANY" : "INDIVIDUAL");
      setConvertCreateContact(true);
      setConvertError(null);
      setConvertingLead({ lead: movedLead, sourceStageId: sourceStageId! });
      return;
    }

    // ── Special handling: dropping into "Qualified" triggers meeting dialog ──
    if (targetStageId === "qualified" && sourceStageId !== "qualified") {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      while (tomorrow.getDay() === 0 || tomorrow.getDay() === 6) {
        tomorrow.setDate(tomorrow.getDate() + 1);
      }
      setMeetingType("online");
      setMeetingTitle(`Meeting with ${movedLead.firstName} ${movedLead.lastName}`);
      setMeetingDate(tomorrow.toISOString().split("T")[0]);
      setMeetingTime("10:00");
      setMeetingDuration("30");
      setMeetingLocation("");
      setMeetingLink("");
      setMeetingNotes("");
      setQualifyingLead({ lead: movedLead, sourceStageId: sourceStageId! });
      setMeetingDialogOpen(true);
      return;
    }

    // Optimistically update the UI
    setPipeline((prev) =>
      prev.map((stage) => {
        if (stage.id === sourceStageId) {
          return { ...stage, leads: stage.leads.filter((l) => l.id !== leadId) };
        }
        if (stage.id === targetStageId) {
          return { ...stage, leads: [...stage.leads, { ...movedLead!, status: targetStageId, daysInStage: 0 }] };
        }
        return stage;
      })
    );

    // Call backend to update status
    try {
      await updateLeadStatus(leadId, newStatus, reason);
      const targetStageName = pipelineStageConfig.find((s) => s.id === targetStageId)?.name || targetStageId;
      toast({
        title: "Lead Moved",
        description: `${movedLead.firstName} ${movedLead.lastName} moved to ${targetStageName}`,
      });
    } catch (error) {
      console.error("Failed to update lead status:", error);
      // Revert on failure
      setPipeline((prev) =>
        prev.map((stage) => {
          if (stage.id === targetStageId) {
            return { ...stage, leads: stage.leads.filter((l) => l.id !== leadId) };
          }
          if (stage.id === sourceStageId) {
            return { ...stage, leads: [...stage.leads, movedLead!] };
          }
          return stage;
        })
      );
      toast({ title: "Error", description: "Failed to update lead status. Change has been reverted.", variant: "destructive" });
    }
  };

  // ── Conversion handlers ──
  const handleConvertConfirm = async () => {
    if (!convertingLead) return;
    const { lead, sourceStageId } = convertingLead;

    setConvertLoading(true);
    setConvertError(null);
    try {
      await convertLead(lead.id, { clientType: convertClientType, createContact: convertCreateContact });

      // Move lead to Won in UI
      setPipeline((prev) =>
        prev.map((stage) => {
          if (stage.id === sourceStageId) {
            return { ...stage, leads: stage.leads.filter((l) => l.id !== lead.id) };
          }
          if (stage.id === "won") {
            return { ...stage, leads: [...stage.leads, { ...lead, status: "won", daysInStage: 0 }] };
          }
          return stage;
        })
      );

      toast({
        title: "🎉 Lead Converted!",
        description: `${lead.firstName} ${lead.lastName} is now a client.`,
      });
      setConvertingLead(null);
    } catch (err: any) {
      const msg = err?.response?.data?.message || "Conversion failed. Please try again.";
      setConvertError(msg);
      toast({ title: "Conversion Failed", description: msg, variant: "destructive" });
    } finally {
      setConvertLoading(false);
    }
  };

  const handleConvertCancel = () => {
    setConvertingLead(null);
    setConvertError(null);
  };

  // ── Meeting (Qualified) handlers ──
  const handleMeetingSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qualifyingLead || !meetingDate || !meetingTime) return;
    const { lead, sourceStageId } = qualifyingLead;

    setMeetingSubmitting(true);
    try {
      // 1) Update lead status to QUALIFIED
      await updateLeadStatus(lead.id, "QUALIFIED");

      // 2) Move lead in pipeline UI
      setPipeline((prev) =>
        prev.map((stage) => {
          if (stage.id === sourceStageId) {
            return { ...stage, leads: stage.leads.filter((l) => l.id !== lead.id) };
          }
          if (stage.id === "qualified") {
            return { ...stage, leads: [...stage.leads, { ...lead, status: "qualified", daysInStage: 0 }] };
          }
          return stage;
        })
      );

      // 3) Create calendar event
      const startTime = new Date(`${meetingDate}T${meetingTime}:00`);
      const endTime = new Date(startTime.getTime() + parseInt(meetingDuration) * 60000);
      await createCalendarEvent({
        title: meetingTitle || `Meeting with ${lead.firstName} ${lead.lastName}`,
        description: `Qualification meeting with ${lead.firstName} ${lead.lastName}${lead.company ? ` from ${lead.company}` : ""}. ${meetingNotes ? `\n\nNotes: ${meetingNotes}` : ""}`,
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString(),
        eventType: "MEETING",
        category: "client",
        location: meetingType === "offline" ? meetingLocation : undefined,
        meetingLink: meetingType === "online" ? (meetingLink || "https://meet.google.com/new") : undefined,
        leadId: lead.id,
        priority: "HIGH",
      });

      toast({
        title: "\ud83c\udf89 Lead Qualified & Meeting Scheduled!",
        description: `${lead.firstName} ${lead.lastName} moved to Qualified with meeting.`,
      });
      setMeetingDialogOpen(false);
      setQualifyingLead(null);
    } catch (error: any) {
      console.error("Failed to qualify lead with meeting:", error);
      toast({ title: "Error", description: error?.response?.data?.message || "Failed to schedule meeting.", variant: "destructive" });
    } finally {
      setMeetingSubmitting(false);
    }
  };

  const handleMeetingSkip = async () => {
    if (!qualifyingLead) return;
    const { lead, sourceStageId } = qualifyingLead;

    try {
      await updateLeadStatus(lead.id, "QUALIFIED");
      setPipeline((prev) =>
        prev.map((stage) => {
          if (stage.id === sourceStageId) {
            return { ...stage, leads: stage.leads.filter((l) => l.id !== lead.id) };
          }
          if (stage.id === "qualified") {
            return { ...stage, leads: [...stage.leads, { ...lead, status: "qualified", daysInStage: 0 }] };
          }
          return stage;
        })
      );
      toast({
        title: "Lead Qualified",
        description: `${lead.firstName} ${lead.lastName} moved to Qualified (no meeting scheduled).`,
      });
    } catch (error: any) {
      console.error("Failed to update status:", error);
      toast({ title: "Error", description: error?.response?.data?.message || "Failed to update status.", variant: "destructive" });
    }
    setMeetingDialogOpen(false);
    setQualifyingLead(null);
  };

  const handleMeetingCancel = () => {
    setMeetingDialogOpen(false);
    setQualifyingLead(null);
  };

  return (
    <TplPage root="lp-page deals-page pl-pipe-page" testId="sales-pipeline-page">
        <PageHead
          eyebrow="Leads"
          title="Sales Pipeline"
          sub={`${totalLeads.toLocaleString("en-US")} leads across ${displayedPipeline.length} stages · ${formatCurrency(totalValue)} in play`}
        >
          <Link to={`${demoPrefix}/leads`} className="btn outline">
            <TplIcon name="list" size={16} /> All Leads
          </Link>
          <button
            type="button"
            className="btn accent"
            onClick={() => openAddLeadDialog(null)}
            disabled={!canCreateLeads}
          >
            <TplIcon name="plus" size={17} stroke={2.4} /> Add Lead
          </button>
        </PageHead>

        <KpiRow
          cards={[
            {
              id: "total",
              label: "Total Leads",
              icon: "users",
              value: totalLeads,
              note: `${displayedPipeline.length} stages in view`,
              color: "var(--accent)",
              bars: displayedPipeline.map((stage) => stage.leads.length),
            },
            {
              id: "value",
              label: "Pipeline Value",
              icon: "dollar",
              value: totalValue,
              fmt: (n) => formatCurrency(n),
              note: "Across every stage",
              color: "var(--blue)",
              bars: displayedPipeline.map((stage) => stage.leads.reduce((acc, lead) => acc + lead.value, 0)),
            },
            {
              id: "won",
              label: "Won",
              icon: "trophy",
              value: wonValue,
              fmt: (n) => formatCurrency(n),
              note: `${wonCount} won ${wonCount === 1 ? "lead" : "leads"}`,
              color: "var(--green)",
              ring: totalLeads ? wonCount / totalLeads : 0,
            },
          ]}
        />

        <Card className="ct-table-card pl-pipe-toolbar" d={200} data-testid="pipeline-command-bar">
          <div className="toolbar" style={{ marginBottom: 0 }}>
            <label className="search-input">
              <TplIcon name="search" size={17} />
              <input
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search leads..."
                aria-label="Search pipeline"
              />
              {searchQuery ? (
                <button type="button" onClick={() => setSearchQuery("")} aria-label="Clear search">
                  <TplIcon name="close" size={14} stroke={2.2} />
                </button>
              ) : null}
            </label>
            <span className="grow" />
            {isMobile ? (
              <button type="button" className="btn outline" onClick={() => setFiltersOpen(true)}>
                <TplIcon name="filter" size={16} /> Filter
                {activeFilterCount > 0 ? <Chip tone="accent">{activeFilterCount}</Chip> : null}
              </button>
            ) : (
              <>
                <TSelect
                  value={filterTemperature}
                  onChange={setFilterTemperature}
                  icon="bolt"
                  label="Pipeline priority"
                  options={[
                    { value: "all", label: "All Temperatures" },
                    { value: "hot", label: "Hot" },
                    { value: "warm", label: "Warm" },
                    { value: "cold", label: "Cold" },
                  ]}
                />
                <TSelect
                  value={filterSource}
                  onChange={setFilterSource}
                  icon="globe"
                  label="Lead Source"
                  align="end"
                  options={[{ value: "all", label: "All Sources" }, ...sourceOptions.map((source) => ({ value: source, label: source }))]}
                />
                {activeFilterCount > 0 ? (
                  <button
                    type="button"
                    className="btn ghost sm"
                    onClick={() => {
                      setFilterTemperature("all");
                      setFilterSource("all");
                    }}
                  >
                    Clear Filters
                  </button>
                ) : null}
              </>
            )}
          </div>

          {/* Pipeline Flow Indicator */}
          <div className="pl-pipe-flow" data-testid="pipeline-stage-flow" aria-label="Pipeline stages">
            {displayedPipeline.map((stage, index) => (
              <React.Fragment key={stage.id}>
                <span className="pl-pipe-flow-stage" style={{ "--sc": stage.color, "--sb": stage.bgColor } as React.CSSProperties}>
                  <i />
                  {stage.name}
                  <em>{stage.total ?? stage.leads.length}</em>
                </span>
                {index < displayedPipeline.length - 1 ? (
                  <TplIcon name="chevRight" size={15} className="pl-pipe-flow-arrow" />
                ) : null}
              </React.Fragment>
            ))}
          </div>
        </Card>

        {/* Pipeline Columns */}
        {loadError && !loading ? (
          <Card>
            <TplError title="Pipeline data could not be loaded." body="Check your connection and try again." onRetry={() => void loadPipeline()} />
          </Card>
        ) : loading ? (
          <Card>
            <TplLoading rows={4} />
          </Card>
        ) : (
          <div className="lanes pipeline-reference-board" data-testid="pipeline-board">
            {displayedPipeline.map((stage, index) => (
              <PipelineColumn
                key={stage.id}
                stage={stage}
                index={index}
                onLeadOpenRecord={handleLeadOpenRecord}
                onLeadPreview={handleLeadPreview}
                onLeadEdit={handleLeadEdit}
                onLeadDelete={handleLeadDelete}
                onAddLead={handleAddLead}
                onDropLead={handleDropLead}
                canCreate={canCreateLeads}
                isMobile={isMobile}
                enableNativeDrag={enableNativePipelineDrag}
              />
            ))}
          </div>
        )}

        {!hasDisplayedLeads && !loading && !loadError && (
          <Card>
            <Empty
              icon="search"
              title="No leads match your current search or filters."
              body="Try clearing the filters or searching with a different name, company, phone, or email."
            />
          </Card>
        )}

      {isMobile && (
        <MobileCreateFab
          onClick={() => openAddLeadDialog(null)}
          ariaLabel="Add Lead"
          className="bg-primary shadow-[0_16px_36px_rgba(1,172,226,0.35)] hover:bg-primary/90"
          disabled={!canCreateLeads}
        >
          <Plus size={22} />
        </MobileCreateFab>
      )}

      {/* Lead Detail Slide-over Panel (stays mounted briefly so the drawer can play its exit) */}
      {panelLead ? (
        <LeadDetailPanel
          lead={selectedLead ?? panelLead}
          open={Boolean(selectedLead)}
          onClose={() => setSelectedLead(null)}
          onEmail={() => openLeadEmailComposer(selectedLead ?? panelLead)}
          onCall={() => handleCallLead(selectedLead ?? panelLead)}
          stageColor={selectedLeadStageColor}
        />
      ) : null}

      <LeadFormDialog
        isOpen={isAddLeadDialogOpen}
        onClose={closeAddLeadDialog}
        lead={editingLead}
        onSubmit={handleLeadDialogSubmit}
      />

      <ComposeEmailSheet
        isOpen={Boolean(emailComposerTarget)}
        onClose={() => setEmailComposerTarget(null)}
        defaultRecipientEmail={emailComposerTarget?.to || null}
        defaultRecipientName={emailComposerTarget?.name || null}
        leadId={emailComposerTarget?.leadId}
      />

      <Drawer open={isMobile && filtersOpen} onOpenChange={setFiltersOpen}>
        <DrawerContent className="max-h-[85dvh]">
          <DrawerHeader>
            <DrawerTitle>Filter Pipeline</DrawerTitle>
            <DrawerDescription>Narrow the board by temperature or source.</DrawerDescription>
          </DrawerHeader>
          <div className="space-y-4 px-4 pb-4">
            <div className="space-y-2">
              <Label className="text-xs font-medium text-ink-2">Temperature</Label>
              <Select value={filterTemperature} onValueChange={setFilterTemperature}>
                <SelectTrigger className="rounded-md">
                  <SelectValue placeholder="All temperatures" />
                </SelectTrigger>
                <SelectContent className="rounded-md">
                  <SelectItem value="all" className="rounded-md">All Temperatures</SelectItem>
                  <SelectItem value="hot" className="rounded-md">Hot</SelectItem>
                  <SelectItem value="warm" className="rounded-md">Warm</SelectItem>
                  <SelectItem value="cold" className="rounded-md">Cold</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-medium text-ink-2">Lead Source</Label>
              <Select value={filterSource} onValueChange={setFilterSource}>
                <SelectTrigger className="rounded-md">
                  <SelectValue placeholder="All sources" />
                </SelectTrigger>
                <SelectContent className="rounded-md">
                  <SelectItem value="all" className="rounded-md">All Sources</SelectItem>
                  {sourceOptions.map((source) => (
                    <SelectItem key={source} value={source} className="rounded-md">
                      {source}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DrawerFooter className="border-t bg-card">
            <Button
              variant="outline"
              className="rounded-md"
              onClick={() => {
                setFilterTemperature("all");
                setFilterSource("all");
              }}
            >
              Clear Filters
            </Button>
            <Button className="rounded-md bg-primary hover:bg-primary/90" onClick={() => setFiltersOpen(false)}>
              Apply Filters
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      {/* Convert Lead to Client Dialog */}
      <Dialog open={!!convertingLead} onOpenChange={(open) => { if (!open) handleConvertCancel(); }}>
        <DialogContent className="zf-dialog zf-scope zf-md p-0 overflow-hidden">
          <div className="zf-split">
            <div className="zf-split-main">
          <div className="zf-header">
            <div className="zf-header-icon"><ArrowRightLeft size={20} /></div>
            <DialogHeader className="zf-header-text">
              <DialogTitle className="zf-header-title">Convert Lead to Client</DialogTitle>
              <DialogDescription className="zf-header-desc">
                This will create a new client from <strong>{convertingLead?.lead.firstName} {convertingLead?.lead.lastName}</strong>
                {convertingLead?.lead.company && <> at <strong>{convertingLead.lead.company}</strong></>}.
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
                  onClick={() => setConvertClientType("INDIVIDUAL")}
                  className={`p-4 rounded-lg border-2 text-center transition-all ${convertClientType === "INDIVIDUAL"
                    ? "border-primary bg-primary/5 shadow-sm"
                    : "border-gray-200 hover:border-gray-300"
                    }`}
                >
                  <User size={24} className={`mx-auto mb-2 ${convertClientType === "INDIVIDUAL" ? "text-primary" : "text-gray-400"}`} />
                  <p className={`text-sm font-medium ${convertClientType === "INDIVIDUAL" ? "text-primary" : "text-gray-600"}`}>Individual</p>
                  <p className="text-xs text-gray-400 mt-1">Person / Freelancer</p>
                </button>
                <button
                  type="button"
                  onClick={() => setConvertClientType("COMPANY")}
                  className={`p-4 rounded-lg border-2 text-center transition-all ${convertClientType === "COMPANY"
                    ? "border-primary bg-primary/5 shadow-sm"
                    : "border-gray-200 hover:border-gray-300"
                    }`}
                >
                  <Building2 size={24} className={`mx-auto mb-2 ${convertClientType === "COMPANY" ? "text-primary" : "text-gray-400"}`} />
                  <p className={`text-sm font-medium ${convertClientType === "COMPANY" ? "text-primary" : "text-gray-600"}`}>Company</p>
                  <p className="text-xs text-gray-400 mt-1">Business / Organization</p>
                </button>
              </div>
            </div>

            {/* Create Contact Toggle */}
            {convertClientType === "COMPANY" && (
              <div className="flex items-center justify-between p-4 rounded-lg bg-soft border">
                <div>
                  <Label className="text-sm font-medium text-foreground">Create Primary Contact</Label>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Add {convertingLead?.lead.firstName} {convertingLead?.lead.lastName} as the contact person
                  </p>
                </div>
                <Switch checked={convertCreateContact} onCheckedChange={setConvertCreateContact} />
              </div>
            )}

            {/* Preview */}
            <div className="p-4 rounded-lg border bg-gray-50/50 space-y-2">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">What will be created</p>
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm">
                  <CheckCircle2 className="h-4 w-4 text-green-500" />
                  <span>New <strong>{convertClientType === "COMPANY" ? "Company" : "Individual"}</strong> client</span>
                </div>
                {convertClientType === "COMPANY" && convertCreateContact && (
                  <div className="flex items-center gap-2 text-sm">
                    <CheckCircle2 className="h-4 w-4 text-green-500" />
                    <span>Primary contact: <strong>{convertingLead?.lead.firstName} {convertingLead?.lead.lastName}</strong></span>
                  </div>
                )}
                <div className="flex items-center gap-2 text-sm">
                  <CheckCircle2 className="h-4 w-4 text-green-500" />
                  <span>Lead marked as <strong>Won</strong></span>
                </div>
              </div>
            </div>

            {convertError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{convertError}</div>
            )}
          </div>

          <div className="zf-footer">
            <Button data-zf-secondary onClick={handleConvertCancel} disabled={convertLoading}>Cancel</Button>
            <Button
              onClick={handleConvertConfirm}
              disabled={convertLoading}
              data-zf-primary
              className="gap-2"
            >
              {convertLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRightLeft className="h-4 w-4" />}
              {convertLoading ? "Converting..." : "Convert to Client"}
            </Button>
          </div>
            </div>
            <FormAside variant="client" title="Win the deal" caption="Turn a qualified lead into a client record in one click." />
          </div>
        </DialogContent>
      </Dialog>

      {/* Schedule Meeting Dialog (Qualified Prompt) */}
      <Dialog open={meetingDialogOpen} onOpenChange={(open) => { if (!open) handleMeetingCancel(); }}>
        <DialogContent className="zf-dialog zf-scope zf-md p-0 overflow-hidden">
          <div className="zf-split">
            <div className="zf-split-main">
          <div className="zf-header">
            <div className="zf-header-icon"><CalendarDays size={20} /></div>
            <DialogHeader className="zf-header-text">
              <DialogTitle className="zf-header-title">Schedule Meeting</DialogTitle>
              <DialogDescription className="zf-header-desc">
                <span className="font-semibold">{qualifyingLead?.lead.firstName} {qualifyingLead?.lead.lastName}</span> has been qualified!
                Schedule a meeting to move forward.
              </DialogDescription>
            </DialogHeader>
          </div>

          <form onSubmit={handleMeetingSchedule} className="zf-body space-y-5">
            {/* Meeting Type */}
            <div>
              <Label className="text-sm font-semibold text-foreground mb-3 block">Meeting Type</Label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setMeetingType("online")}
                  className={`relative flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition-all duration-200 ${meetingType === "online"
                    ? "border-primary bg-primary/5 shadow-sm"
                    : "border-gray-200 hover:border-gray-300 hover:bg-gray-50"
                    }`}
                >
                  <div className={`w-12 h-12 rounded-full flex items-center justify-center ${meetingType === "online" ? "bg-primary/10" : "bg-gray-100"
                    }`}>
                    <Video size={24} className={meetingType === "online" ? "text-primary" : "text-gray-400"} />
                  </div>
                  <span className={`font-semibold text-sm ${meetingType === "online" ? "text-primary" : "text-gray-600"
                    }`}>Online Meeting</span>
                  <span className="text-xs text-gray-400">Video call / Google Meet</span>
                  {meetingType === "online" && (
                    <div className="absolute top-2 right-2">
                      <CheckCircle2 size={16} className="text-primary" />
                    </div>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setMeetingType("offline")}
                  className={`relative flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition-all duration-200 ${meetingType === "offline"
                    ? "border-warning bg-warning/5 shadow-sm"
                    : "border-gray-200 hover:border-gray-300 hover:bg-gray-50"
                    }`}
                >
                  <div className={`w-12 h-12 rounded-full flex items-center justify-center ${meetingType === "offline" ? "bg-warning/10" : "bg-gray-100"
                    }`}>
                    <MapPin size={24} className={meetingType === "offline" ? "text-warning" : "text-gray-400"} />
                  </div>
                  <span className={`font-semibold text-sm ${meetingType === "offline" ? "text-warning" : "text-gray-600"
                    }`}>Offline Meeting</span>
                  <span className="text-xs text-gray-400">In-person / On-site</span>
                  {meetingType === "offline" && (
                    <div className="absolute top-2 right-2">
                      <CheckCircle2 size={16} className="text-warning" />
                    </div>
                  )}
                </button>
              </div>
            </div>

            {/* Meeting Title */}
            <div>
              <Label htmlFor="pipeMeetingTitle" className="text-sm font-medium text-ink-2">Meeting Title</Label>
              <Input
                id="pipeMeetingTitle"
                value={meetingTitle}
                onChange={(e) => setMeetingTitle(e.target.value)}
                placeholder="e.g. Discovery Call"
                className="mt-1.5 rounded-lg"
              />
            </div>

            {/* Date & Time */}
            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label htmlFor="pipeMeetingDate" className="text-sm font-medium text-ink-2">Date</Label>
                <Input id="pipeMeetingDate" type="date" value={meetingDate} onChange={(e) => setMeetingDate(e.target.value)} className="mt-1.5 rounded-lg" required />
              </div>
              <div>
                <Label htmlFor="pipeMeetingTime" className="text-sm font-medium text-ink-2">Time</Label>
                <Input id="pipeMeetingTime" type="time" value={meetingTime} onChange={(e) => setMeetingTime(e.target.value)} className="mt-1.5 rounded-lg" required />
              </div>
              <div>
                <Label htmlFor="pipeMeetingDuration" className="text-sm font-medium text-ink-2">Duration</Label>
                <select value={meetingDuration} onChange={(e) => setMeetingDuration(e.target.value)} className="mt-1.5 w-full h-10 rounded-lg border border-gray-200 px-3 text-sm bg-card">
                  <option value="15">15 min</option>
                  <option value="30">30 min</option>
                  <option value="45">45 min</option>
                  <option value="60">1 hour</option>
                  <option value="90">1.5 hours</option>
                  <option value="120">2 hours</option>
                </select>
              </div>
            </div>

            {/* Conditional fields */}
            {meetingType === "online" ? (
              <div>
                <Label htmlFor="pipeMeetingLink" className="text-sm font-medium text-ink-2">Meeting Link</Label>
                <div className="relative mt-1.5">
                  <Video size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-primary" />
                  <Input id="pipeMeetingLink" value={meetingLink} onChange={(e) => setMeetingLink(e.target.value)} placeholder="https://meet.google.com/... (auto if empty)" className="pl-9 rounded-lg" />
                </div>
              </div>
            ) : (
              <div>
                <Label htmlFor="pipeMeetingLoc" className="text-sm font-medium text-ink-2">Location</Label>
                <div className="relative mt-1.5" ref={locAutocompleteRef}>
                  <MapPin size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-warning z-10" />
                  <Input
                    id="pipeMeetingLoc"
                    value={meetingLocation}
                    onChange={(e) => handleLocationChange(e.target.value)}
                    placeholder="Start typing an address..."
                    className="pl-9 rounded-lg"
                    autoComplete="off"
                    required
                  />
                  {showLocSuggestions && locSuggestions.length > 0 && (
                    <div className="absolute z-50 w-full mt-1 bg-card border border-gray-200 rounded-lg shadow-lg max-h-48 overflow-y-auto">
                      {locSuggestions.map((s, i) => (
                        <button
                          key={s.placeId || i}
                          type="button"
                          className="w-full text-left px-3 py-2.5 text-sm hover:bg-teal-soft transition-colors flex items-center gap-2 border-b last:border-b-0 border-gray-100"
                          onClick={() => selectLocSuggestion(s.description)}
                        >
                          <MapPin size={14} className="text-warning flex-shrink-0" />
                          <span className="truncate">{s.description}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Notes */}
            <div>
              <Label htmlFor="pipeMeetingNotes" className="text-sm font-medium text-ink-2">Notes (optional)</Label>
              <Textarea id="pipeMeetingNotes" value={meetingNotes} onChange={(e) => setMeetingNotes(e.target.value)} placeholder="Agenda, topics..." rows={2} className="mt-1.5 rounded-lg resize-none" />
            </div>

            <div className="zf-footer">
              <Button type="button" data-zf-secondary onClick={handleMeetingSkip}>
                Skip for now
              </Button>
              <Button
                type="submit"
                disabled={meetingSubmitting}
                data-zf-primary
                className="gap-2"
              >
                {meetingSubmitting ? <RefreshCw size={16} className="animate-spin" /> : meetingType === "online" ? <Video size={16} /> : <MapPin size={16} />}
                {meetingSubmitting ? "Scheduling..." : "Schedule Meeting"}
              </Button>
            </div>
          </form>
            </div>
            <FormAside variant="calendar" title="Book the next step" caption="Schedule meetings and follow-ups without leaving the pipeline." />
          </div>
        </DialogContent>
      </Dialog>
    </TplPage>
  );
};

export default Pipeline;
