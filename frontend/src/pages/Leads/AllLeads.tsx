import { demoActionCompleted } from "@/features/guidance/events";
import { formatPhoneDisplay } from "@/lib/phone-format";
import { localDateStamp } from "@/pages/reports/report-dates";
import { CoachMark } from "@/features/guidance/CoachMark";
import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import "./all-leads-planora.css";
import TplIcon from "@/components/planora/tpl/Icon";
import {
  Avatar as TAvatar,
  Card,
  CardHead,
  Checkbox as TCheckbox,
  Chip,
  CountUp,
  Empty,
  Menu,
  PageHead,
  Progress as TProgress,
  SearchInput,
  Segmented,
  Select as TSelect,
} from "@/components/planora/tpl/ui";
import { AreaChart, Donut } from "@/components/planora/tpl/Charts";
import { hueOf } from "@/components/planora/tpl/format";
import { KpiRow, SRC_COLORS, TONE_COLOR, TplError, TplLoading, TplNotice, TplPage, TplPager, toneOfStatus } from "./tpl-kit";
import { matchesLeadSearch } from "./lead-search";
import { useWorkspaceProfile } from "@/components/useWorkspaceProfile";
import { getLeads, createLead, updateLead, deleteLead, updateLeadStatus, checkDuplicates, mergeLeads, type LeadEntity } from "@/features/leads";
import { extractApiArray, extractApiData } from "@/types/api";
import { getLeadSources } from "@/features/leads/services/lead-sources-service";
import { LeadStatus, LeadTemperature } from "@/types/lead-contracts";
import { createCalendarEvent } from "@/features/calendar";
import { autocompleteAddress } from "@/features/roof-estimator/services/roof-estimator-service";
import { getEmployees } from "@/features/users";
import api from "@/lib/axios";
// import { Sidebar } from "@/components/Sidebar"; // Removed: global sidebar in App.tsx
import { AiInsightBadge, getLeadInsights } from "@/components/ai/AiInsightBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { FormIllustration } from "@/components/forms/FormIllustration";
import { FormAside } from "@/components/forms/FormShell";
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
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { useToast } from "@/components/ui/use-toast";
import { askLeadStatusReason } from "@/features/leads/utils/lead-status-reason";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/hooks/useIsMobile";
import { useCanPerformAction } from "@/hooks/usePermissionAccess";
import { saveLeadDetailNavigationState } from "@/features/leads/lead-detail-navigation";
import AddressAutocompleteInput from "@/components/address/AddressAutocompleteInput";
import FieldErrorMessage from "@/components/forms/FieldErrorMessage";
import { ComposeEmailSheet } from "@/features/emails/components/ComposeEmailSheet";
import {
  getCanadianPhoneError,
  getCanadianPostalCodeError,
  getEmailAddressError,
  getPersonNameError,
  normalizeCanadianPostalCode,
  normalizeEmailAddress,
  normalizeWhitespace,
} from "@contracts/contact";
import {
  PullToRefreshIndicator,
  SwipeActionCard,
  usePullToRefresh,
} from "@/features/clients/components/responsive-helpers";
import {
  Search,
  Plus,
  Filter,
  List,
  Pencil,
  Copy,
  Check,
  CheckCircle2,
  AlertCircle,
  Clock,
  Calendar,
  CalendarDays,
  DollarSign,
  Mail,
  Phone,
  MapPin,
  Globe,
  Building2,
  Briefcase,
  User,
  Users,
  Home,
  Wrench,
  Hash,
  FileText,
  ClipboardList,
  ShieldCheck,
  Tag,
  UserPlus,
  UserCheck,
  Star,
  StarOff,
  Heart,
  Target,
  TrendingUp,
  TrendingDown,
  RefreshCw,
  Settings,
  BarChart3,
  Activity,
  Sparkles,
  MessageSquare,
  Send,
  ExternalLink,
  Linkedin,
  Twitter,
  Facebook,
  Instagram,
  ArrowRight,
  Flame,
  Thermometer,
  ThermometerSun,
  Snowflake,
  Video,
  Ban,
  PhoneOff,
  MapPinOff,
  CalendarClock,
  FileX2,
} from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { isDemoPath } from "@/features/demo/DemoContext";

// ============================================
// TYPES
// ============================================

interface Lead {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  companyName: string;
  jobTitle: string;
  website?: string;
  location: string;
  leadSourceName: string;
  status: LeadStatus;
  displayScore: number;
  temperature: LeadTemperature;
  potentialValue: number;
  currency: string;
  assignedTo?: string;
  assignedToName: string;
  assignedToId?: string;
  leadSourceId?: string;
  tags?: string[];
  notes?: string;
  lastContact?: string;
  nextFollowUp?: string;
  createdAt: string;
  updatedAt?: string;
  avatar?: string;
  socialLinks?: {
    linkedin?: string;
    twitter?: string;
    facebook?: string;
  };

  // ── Stage 1: Property Info ───────────────────────────────────────────
  propertyAddress?: string;
  city?: string;
  state?: string;
  zipCode?: string;
  propertyType?: string;

  // ── Stage 1: Service Request ─────────────────────────────────────────
  serviceType?: string;
  isInsuranceClaim?: string;
  urgencyLevel?: string;
  preferredContactMethod?: string;
  bestTimeToContact?: string;
  issueDescription?: string;

  // ── Stage 2: Verification ────────────────────────────────────────────
  confirmedName?: boolean;
  confirmedPhone?: boolean;
  confirmedEmail?: boolean;
  confirmedAddress?: boolean;
  secondaryPhone?: string;
  spouseCoOwnerName?: string;

  // ── Stage 2: Ownership ───────────────────────────────────────────────
  isHomeowner?: string;
  isDecisionMaker?: string;
  ownershipType?: string;

  // ── Stage 2: Roof Details ────────────────────────────────────────────
  roofAge?: string;
  currentRoofMaterial?: string;
  numberOfStories?: string;
  knownDamageType?: string[];
  damageOccurrenceDate?: string;
  previousRoofWork?: string;
  previousRoofWorkDetails?: string;

  // ── Stage 2: Insurance ───────────────────────────────────────────────
  insuranceCompanyName?: string;
  hasClaimBeenFiled?: string;
  claimNumber?: string;
  adjusterAssigned?: string;
  adjusterName?: string;
  adjusterPhone?: string;
  adjusterEmail?: string;
  adjusterMeetingDate?: string;

  // ── Stage 2: Budget & Timeline ───────────────────────────────────────
  budgetRange?: string;
  workTimeline?: string;
  financingNeeded?: string;
  gettingOtherQuotes?: string;
  numberOfOtherQuotes?: number;
  topPriority?: string;

  // ── Stage 2: HOA ─────────────────────────────────────────────────────
  isHOA?: string;
  hoaRestrictions?: string;

  // ── Stage 2: Sales Assessment ────────────────────────────────────────
  leadScore?: number;
  disqualifiedReason?: string;
  nextStep?: string;
  followUpDateTime?: string;
  inspectionAppointmentDate?: string;
  qualificationCallNotes?: string;

  // ── Closure / Inactive State Fields ───────────────────────────────────
  closureReason?: string;
  duplicateOfLeadId?: string;
  closedAt?: string;
  reactivateAt?: string;
}

interface LeadStats {
  totalLeads: number;
  newLeads: number;
  qualifiedLeads: number;
  conversionRate: number;
  totalValue: number;
  avgDealSize: number;
  hotLeads: number;
  coldLeads: number;
}

interface TagOption {
  id: string;
  name: string;
  color?: string | null;
}

function parseTagOption(value: unknown): TagOption {
  if (!value || typeof value !== "object"
    || !("id" in value) || typeof value.id !== "string" || !value.id.trim()
    || !("name" in value) || typeof value.name !== "string" || !value.name.trim()) {
    throw new Error("The server returned an invalid lead tag.");
  }
  return {
    id: value.id,
    name: value.name,
    color: "color" in value && typeof value.color === "string" ? value.color : null,
  };
}

type DateTimeFieldParts = {
  date: string;
  hour: string;
  minute: string;
  period: "AM" | "PM";
};

// ============================================
// CONSTANTS & DATA
// ============================================

// Lead sources: fallback icons/colors for dynamic sources loaded from API
const sourceIconMap: Record<string, { icon: any; color: string }> = {
  website: { icon: Globe, color: "hsl(var(--info-ink))" },
  referral: { icon: Users, color: "hsl(var(--success-ink))" },
  linkedin: { icon: Linkedin, color: "hsl(var(--info-ink))" },
  cold_call: { icon: Phone, color: "hsl(var(--warning-ink))" },
  email_campaign: { icon: Mail, color: "hsl(var(--primary))" },
  trade_show: { icon: Building2, color: "hsl(var(--pink))" },
  social_media: { icon: Twitter, color: "hsl(var(--primary))" },
  other: { icon: Target, color: "hsl(var(--muted-foreground))" },
};

const leadStatuses = [
  { id: LeadStatus.NEW, name: "New", color: "hsl(var(--info-ink))", bgColor: "#EFF6FF", icon: Sparkles },
  { id: LeadStatus.CONTACTED, name: "Contacted", color: "hsl(var(--primary))", bgColor: "#F5F3FF", icon: Phone },
  { id: LeadStatus.QUALIFIED, name: "Qualified", color: "hsl(var(--warning-ink))", bgColor: "#FFFBEB", icon: UserCheck },
  { id: LeadStatus.PROPOSAL, name: "Proposal", color: "hsl(var(--primary))", bgColor: "#F0EEFF", icon: Send },
  { id: LeadStatus.NEGOTIATION, name: "Negotiation", color: "hsl(var(--warning-ink))", bgColor: "#FFF7ED", icon: Clock },
  { id: LeadStatus.WON, name: "Won", color: "hsl(var(--success-ink))", bgColor: "#ECFDF5", icon: CheckCircle2 },
  { id: LeadStatus.LOST, name: "Lost", color: "hsl(var(--destructive-ink))", bgColor: "#FEF2F2", icon: AlertCircle },
  // ── Inactive / Closure statuses ──
  { id: LeadStatus.DUPLICATE, name: "Duplicate", color: "hsl(var(--muted-foreground))", bgColor: "#F1F5F9", icon: Copy },
  { id: LeadStatus.UNQUALIFIED, name: "Unqualified", color: "hsl(var(--ink-2))", bgColor: "#F1F5F9", icon: Ban },
  { id: LeadStatus.NO_RESPONSE, name: "No Response", color: "hsl(var(--warning-ink))", bgColor: "#FFFBEB", icon: PhoneOff },
  { id: LeadStatus.OUT_OF_SERVICE_AREA, name: "Out of Area", color: "hsl(var(--warning-ink))", bgColor: "#FFF7ED", icon: MapPinOff },
  { id: LeadStatus.FUTURE_FOLLOW_UP, name: "Future Follow-Up", color: "hsl(var(--primary))", bgColor: "#ECFEFF", icon: CalendarClock },
  { id: LeadStatus.DORMANT_PROPOSAL, name: "Dormant Proposal", color: "hsl(var(--primary))", bgColor: "#F5F3FF", icon: FileX2 },
];


// ============================================
// UTILITY FUNCTIONS
// ============================================

const formatCurrency = (amount: number, currency: string = "CAD"): string => {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
};

const csvEscape = (value: unknown): string => {
  const stringValue = String(value ?? "");
  if (!/[",\n]/.test(stringValue)) {
    return stringValue;
  }

  return `"${stringValue.replace(/"/g, '""')}"`;
};

const downloadCsv = (rows: Array<Array<unknown>>, fileName: string) => {
  const csvContent = rows.map((row) => row.map(csvEscape).join(",")).join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  window.URL.revokeObjectURL(url);
};

/** Import column key: case, spaces, "_" and "-" ignored, so "First Name", first_name and firstName match. */
const canonicalImportKey = (value: string) => value.toLowerCase().replace(/[\s_-]+/g, "");

const normalizeLookupKey = (value: string) =>
  value.trim().toLowerCase().replace(/\s+/g, " ");

const normalizeLeadStatusValue = (value?: string | null): LeadStatus => {
  if (!value) return LeadStatus.NEW;

  const normalized = value.trim().toUpperCase().replace(/[\s-]+/g, "_");
  const match = leadStatuses.find(
    (status) => status.id === normalized || status.name.toUpperCase().replace(/[\s-]+/g, "_") === normalized
  );

  return (match?.id || LeadStatus.NEW) as LeadStatus;
};

const normalizeLeadTemperatureValue = (value?: string | null): LeadTemperature => {
  if (!value) return LeadTemperature.WARM;

  const normalized = value.trim().toUpperCase().replace(/[\s-]+/g, "_");
  if (normalized === LeadTemperature.HOT) return LeadTemperature.HOT;
  if (normalized === LeadTemperature.COLD) return LeadTemperature.COLD;
  return LeadTemperature.WARM;
};

const padTwoDigits = (value: number): string => String(value).padStart(2, "0");

const getDateTimeFieldParts = (value?: string | null): DateTimeFieldParts => {
  if (!value) {
    return { date: "", hour: "09", minute: "00", period: "AM" };
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return { date: "", hour: "09", minute: "00", period: "AM" };
  }

  const hours = parsed.getHours();
  const normalizedHour = hours % 12 || 12;

  return {
    date: `${parsed.getFullYear()}-${padTwoDigits(parsed.getMonth() + 1)}-${padTwoDigits(parsed.getDate())}`,
    hour: padTwoDigits(normalizedHour),
    minute: padTwoDigits(parsed.getMinutes()),
    period: hours >= 12 ? "PM" : "AM",
  };
};

const buildDateTimeIsoValue = (parts: DateTimeFieldParts): string => {
  if (!parts.date) {
    return "";
  }

  const hourNumber = Number(parts.hour);
  const minuteNumber = Number(parts.minute);
  const normalizedHour = Number.isNaN(hourNumber) ? 9 : hourNumber;
  const normalizedMinute = Number.isNaN(minuteNumber) ? 0 : minuteNumber;

  let hour24 = normalizedHour % 12;
  if (parts.period === "PM") {
    hour24 += 12;
  }

  const next = new Date(`${parts.date}T00:00:00`);
  next.setHours(hour24, normalizedMinute, 0, 0);
  return next.toISOString();
};

const parseCsvText = (content: string): string[][] => {
  const rows: string[][] = [];
  let currentField = "";
  let currentRow: string[] = [];
  let insideQuotes = false;

  for (let index = 0; index < content.length; index += 1) {
    const char = content[index];
    const nextChar = content[index + 1];

    if (char === '"') {
      if (insideQuotes && nextChar === '"') {
        currentField += '"';
        index += 1;
      } else {
        insideQuotes = !insideQuotes;
      }
      continue;
    }

    if (char === "," && !insideQuotes) {
      currentRow.push(currentField);
      currentField = "";
      continue;
    }

    if ((char === "\n" || char === "\r") && !insideQuotes) {
      if (char === "\r" && nextChar === "\n") {
        index += 1;
      }
      currentRow.push(currentField);
      if (currentRow.some((field) => field.trim().length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = "";
      continue;
    }

    currentField += char;
  }

  currentRow.push(currentField);
  if (currentRow.some((field) => field.trim().length > 0)) {
    rows.push(currentRow);
  }

  return rows;
};

const pickTagColor = (tagName: string): string => {
  const palette = ["#0979A0", "#01ACE2", "#F59E0B", "#EF4444", "#0EA5E9", "#8B5CF6"];
  const hash = [...tagName].reduce((total, char) => total + char.charCodeAt(0), 0);
  return palette[hash % palette.length];
};

const formatDate = (dateString: string): string => {
  return new Date(dateString).toLocaleDateString("en-CA", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
};

const getRelativeTime = (dateString: string): string => {
  const date = new Date(dateString);
  const now = new Date();
  const diffInDays = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));

  if (diffInDays === 0) return "Today";
  if (diffInDays === 1) return "Yesterday";
  if (diffInDays < 7) return `${diffInDays} days ago`;
  if (diffInDays < 30) return `${Math.floor(diffInDays / 7)} weeks ago`;
  return formatDate(dateString);
};

/** yyyy-mm-dd in the user's own time zone, for <input type="date" min>. */
const toLocalDateInputValue = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

/** Earliest date a scheduling field accepts: today, or an already saved past date so old leads stay editable. */
const minScheduleDate = (value?: string | null) => {
  const today = toLocalDateInputValue(new Date());
  const current = value ? String(value).slice(0, 10) : "";
  return current && current < today ? current : today;
};

const getStatusInfo = (statusId: string) => {
  return leadStatuses.find((s) => s.id === statusId) || leadStatuses[0];
};

/** "Cold Call" / "cold_call" → "cold_call" (the icon-map key). */
const sourceSlugOf = (source: string) => (source || "other").trim().toLowerCase().replace(/\s+/g, "_");

/**
 * Leads keep the source name exactly as entered ("QA-FA-webhook"). Built-in
 * sources get their icon and a word-cased label; any other source is shown as
 * entered, matching Lead Sources and Analytics.
 */
const getSourceInfo = (source: string) => {
  const slug = sourceSlugOf(source);
  const builtIn = sourceIconMap[slug];
  const mapping = builtIn || sourceIconMap["other"];
  const name = builtIn ? slug.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase()) : source.trim();
  return { id: source, name, icon: mapping.icon, color: mapping.color };
};

const getTemperatureInfo = (temp: string) => {
  switch (temp) {
    case "HOT":
      return { icon: Flame, color: "hsl(var(--destructive-ink))", bg: "#FEF2F2", label: "Hot" };
    case "WARM":
      return { icon: ThermometerSun, color: "hsl(var(--warning-ink))", bg: "#FFFBEB", label: "Warm" };
    case "COLD":
      return { icon: Snowflake, color: "hsl(var(--info-ink))", bg: "#EFF6FF", label: "Cold" };
    default:
      return { icon: Thermometer, color: "hsl(var(--muted-foreground))", bg: "#F1F5F9", label: "Unknown" };
  }
};

const getInitials = (firstName: string, lastName: string): string => {
  return `${firstName[0]}${lastName[0]}`.toUpperCase();
};

const getScoreColor = (score: number): string => {
  if (score >= 80) return "#10B981";
  if (score >= 60) return "#F59E0B";
  if (score >= 40) return "#F97316";
  return "#EF4444";
};

// ============================================
// LEAD ROW / CARD (Planora template: Contacts.jsx table row, company card)
// ============================================

const TEMP_TONE: Record<string, string> = { HOT: "red", WARM: "amber", COLD: "blue" };
const TEMP_LABEL: Record<string, string> = { HOT: "Hot", WARM: "Warm", COLD: "Cold" };
const scoreTone = (score: number | null | undefined) =>
  score == null ? "var(--faint)" : score >= 80 ? "var(--green)" : score >= 40 ? "var(--amber)" : "var(--red)";
const leadName = (lead: Lead) => `${lead.firstName || ""} ${lead.lastName || ""}`.trim() || lead.email || "Lead";
/** Roofing: the job site (property address) when known, otherwise the contact location. */
const leadProperty = (lead: Lead) =>
  lead.propertyAddress ? [lead.propertyAddress, lead.city].filter(Boolean).join(", ") : lead.location || "";

type LeadActionProps = {
  lead: Lead;
  isSelected: boolean;
  onSelect: () => void;
  onView: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onEmail: () => void;
  onCall: () => void;
  onDuplicate?: () => void;
  onScheduleFollowUp?: () => void;
  onStatusChange: (status: Lead["status"]) => void;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
};

const leadMenuItems = (p: LeadActionProps, editLabel = "Edit") =>
  [
    { label: "View Details", icon: "eye", run: p.onView },
    p.canUpdate ? { label: editLabel, icon: "edit", run: p.onEdit } : null,
    p.canCreate && p.onDuplicate ? { label: "Duplicate", icon: "copy", run: p.onDuplicate } : null,
    "divider",
    { label: "Send Email", icon: "mail", run: p.onEmail },
    { label: "Call", icon: "phone", run: p.onCall },
    p.canUpdate && p.onScheduleFollowUp ? { label: "Schedule Follow-up", icon: "calendar", run: p.onScheduleFollowUp } : null,
    ...(p.canDelete ? ["divider", { label: "Delete", icon: "trash", tone: "danger", run: p.onDelete }] : []),
  ].filter(Boolean);

const LeadScore = ({ lead, withTemp = true }: { lead: Lead; withTemp?: boolean }) => (
  <span className="lp-score">
    <TProgress value={lead.displayScore ?? 0} color={scoreTone(lead.displayScore)} thin />
    <b style={{ color: scoreTone(lead.displayScore) }}>{lead.leadScore ?? "—"}</b>
    {withTemp && TEMP_TONE[lead.temperature] ? (
      <Chip tone={TEMP_TONE[lead.temperature]} className="sm">
        {TEMP_LABEL[lead.temperature]}
      </Chip>
    ) : null}
  </span>
);

const LeadRow = (p: LeadActionProps & { index: number }) => {
  const { lead } = p;
  const statusInfo = getStatusInfo(lead.status);
  const name = leadName(lead);
  const property = leadProperty(lead);
  return (
    <tr className={cn("click", p.isSelected && "sel")} style={{ "--i": p.index } as React.CSSProperties} onClick={p.onView}>
      <td className="th-check" onClick={(event) => event.stopPropagation()}>
        <TCheckbox checked={p.isSelected} onChange={p.onSelect} label={`Select ${name}`} />
      </td>
      <td className="td-person">
        <div className="person" data-guidance="lead-open">
          <TAvatar name={name} hue={hueOf(name)} size={38} />
          <div>
            <strong>{name}</strong>
            <small>{lead.email || "—"}</small>
          </div>
        </div>
      </td>
      <td className="hide-sm lp-hide-lg">
        <span className="ct-co">
          <span>
            <strong>{lead.companyName || "—"}</strong>
            <small>{lead.jobTitle || getSourceInfo(lead.leadSourceName).name}</small>
          </span>
        </span>
      </td>
      <td className="hide-md nowrap">
        {lead.phone ? (
          <a href={`tel:${lead.phone}`} className="muted" onClick={(event) => event.stopPropagation()}>
            {formatPhoneDisplay(lead.phone)}
          </a>
        ) : (
          <span className="muted">—</span>
        )}
      </td>
      <td className="hide-md">
        <span className="lp-prop">
          <strong>{property || "—"}</strong>
          {lead.serviceType ? <small>{lead.serviceType}</small> : null}
        </span>
      </td>
      <td>
        <Chip tone={toneOfStatus(lead.status)} dot>
          {statusInfo.name}
        </Chip>
      </td>
      <td className="hide-sm">
        <LeadScore lead={lead} />
      </td>
      <td className="num">{formatCurrency(lead.potentialValue, lead.currency)}</td>
      <td className="hide-md">
        {lead.assignedTo ? (
          <span className="lp-owner" title={lead.assignedTo}>
            <TAvatar name={lead.assignedTo} hue={hueOf(lead.assignedTo)} size={26} />
            <span>{lead.assignedTo}</span>
          </span>
        ) : (
          <span className="muted">Unassigned</span>
        )}
      </td>
      <td className="muted hide-md lp-hide-lg nowrap">{getRelativeTime(lead.createdAt)}</td>
      <td className="td-menu" onClick={(event) => event.stopPropagation()}>
        <span className="lp-acts">
          {p.canUpdate ? (
            <button type="button" className="icon-btn sm" onClick={p.onEdit} aria-label={`Edit ${name}`} data-tip="Edit">
              <TplIcon name="edit" size={16} />
            </button>
          ) : null}
          <button type="button" className="icon-btn sm" onClick={p.onEmail} aria-label={`Email ${name}`} data-tip="Send Email">
            <TplIcon name="mail" size={16} />
          </button>
          <Menu label={`Actions for ${name}`} items={leadMenuItems(p)} />
        </span>
      </td>
    </tr>
  );
};

const LeadCard = (p: LeadActionProps & { index: number }) => {
  const { lead } = p;
  const statusInfo = getStatusInfo(lead.status);
  const name = leadName(lead);
  const insights = getLeadInsights(lead);
  const property = leadProperty(lead);
  return (
    <Card
      as="article"
      className={cn("co-card", p.isSelected && "hl")}
      style={{ "--i": p.index, "--lc": TONE_COLOR[toneOfStatus(lead.status)] } as React.CSSProperties}
      role="button"
      tabIndex={0}
      onClick={p.onView}
      onKeyDown={(event: React.KeyboardEvent) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        p.onView();
      }}
      data-guidance="lead-open"
    >
      <span className="co-band" />
      <div className="co-top">
        <TAvatar name={name} hue={hueOf(name)} size={46} />
        <div className="co-name">
          <h4>{name}</h4>
          <small>{[lead.jobTitle, lead.companyName].filter(Boolean).join(" · ") || lead.email || "—"}</small>
        </div>
        <span onClick={(event) => event.stopPropagation()}>
          <TCheckbox checked={p.isSelected} onChange={p.onSelect} label={`Select ${name}`} />
        </span>
        <span onClick={(event) => event.stopPropagation()}>
          <Menu icon="dotsV" size={18} label={`Actions for ${name}`} items={leadMenuItems(p, "Edit Lead")} />
        </span>
      </div>
      <div className="lp-chips" style={{ margin: "14px 0 0" }}>
        <Chip tone={toneOfStatus(lead.status)} dot>
          {statusInfo.name}
        </Chip>
        {TEMP_TONE[lead.temperature] ? <Chip tone={TEMP_TONE[lead.temperature]}>{TEMP_LABEL[lead.temperature]}</Chip> : null}
        {lead.serviceType ? <Chip tone="teal">{lead.serviceType}</Chip> : null}
        {(lead.tags || []).slice(0, 3).map((tag) => (
          <Chip key={tag} tone="muted">
            {tag}
          </Chip>
        ))}
        {insights.map((type) => (
          <AiInsightBadge key={type} type={type} />
        ))}
      </div>
      <dl className="co-stats">
        <div>
          <dt>Value</dt>
          <dd>{formatCurrency(lead.potentialValue, lead.currency)}</dd>
        </div>
        <div>
          <dt>Score</dt>
          <dd style={{ color: scoreTone(lead.displayScore) }}>{lead.leadScore ?? "—"}</dd>
        </div>
        <div>
          <dt>Source</dt>
          <dd>{getSourceInfo(lead.leadSourceName).name}</dd>
        </div>
        <div>
          <dt>Property</dt>
          <dd>{property || "—"}</dd>
        </div>
      </dl>
      <div className="co-foot">
        <span className="co-owner">
          {lead.assignedTo ? <TAvatar name={lead.assignedTo} hue={hueOf(lead.assignedTo)} size={26} /> : null}
          {lead.assignedTo || "Unassigned"}
        </span>
        <span className="muted">{getRelativeTime(lead.createdAt)}</span>
      </div>
    </Card>
  );
};

const MobileLeadCard = ({
  lead,
  isSelected,
  onSelect,
  onOpen,
  onQualify,
  onArchive,
  canUpdate,
}: {
  lead: Lead;
  isSelected: boolean;
  onSelect: () => void;
  onOpen: () => void;
  onQualify: () => void;
  onArchive: () => void;
  canUpdate: boolean;
}) => {
  const statusInfo = getStatusInfo(lead.status);
  const name = leadName(lead);
  const property = leadProperty(lead);

  const content = (
    <div
      className={cn("lp-mcard", isSelected && "sel")}
      style={{ "--lc": TONE_COLOR[toneOfStatus(lead.status)] } as React.CSSProperties}
      onClick={onOpen}
      data-guidance="lead-open"
    >
      <div className="lp-mcard-head">
        <TAvatar name={name} hue={hueOf(name)} size={42} />
        <div className="lp-mcard-name">
          <strong>{name}</strong>
          <small>{lead.companyName || property || "No company"}</small>
        </div>
        <TCheckbox checked={isSelected} onChange={onSelect} label={`Select ${name}`} />
      </div>

      <div className="lp-chips">
        <Chip tone={toneOfStatus(lead.status)} dot>
          {statusInfo.name}
        </Chip>
        {TEMP_TONE[lead.temperature] ? <Chip tone={TEMP_TONE[lead.temperature]}>{TEMP_LABEL[lead.temperature]}</Chip> : null}
      </div>

      <dl className="lp-kv">
        <div>
          <dt>Value</dt>
          <dd>{formatCurrency(lead.potentialValue, lead.currency)}</dd>
        </div>
        <div>
          <dt>Stage</dt>
          <dd>{statusInfo.name}</dd>
        </div>
      </dl>
    </div>
  );

  return canUpdate ? (
    <SwipeActionCard
      onView={onQualify}
      onDelete={onArchive}
      onLongPress={onSelect}
      primaryLabel="Qualify"
      secondaryLabel="Archive"
      primaryIcon={CheckCircle2}
      secondaryIcon={FileX2}
    >
      {content}
    </SwipeActionCard>
  ) : (
    content
  );
};

// ============================================
// ADD/EDIT LEAD DIALOG
// ============================================

export const LeadFormDialog = ({
  isOpen,
  onClose,
  lead,
  onSubmit,
}: {
  isOpen: boolean;
  onClose: () => void;
  lead: Lead | null;
  onSubmit: (data: Partial<Lead>) => Promise<boolean>;
}) => {
  const { isMobile } = useIsMobile();
  type LeadFormTab = "basic" | "property" | "service" | "qualification" | "insurance" | "assessment" | "details";

  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    companyName: "",
    jobTitle: "",
    website: "",
    location: "",
    source: "website",
    leadSourceId: "",
    status: LeadStatus.NEW as Lead["status"],
    temperature: LeadTemperature.WARM as Lead["temperature"],
    potentialValue: "",
    assignedToId: "",
    tags: "",
    notes: "",
    // Stage 1: Property Info
    propertyAddress: "",
    city: "",
    state: "",
    zipCode: "",
    propertyType: "",
    // Stage 1: Service Request
    serviceType: "",
    isInsuranceClaim: "",
    urgencyLevel: "",
    preferredContactMethod: "",
    bestTimeToContact: "",
    issueDescription: "",
    // Stage 2: Verification
    confirmedName: false,
    confirmedPhone: false,
    confirmedEmail: false,
    confirmedAddress: false,
    secondaryPhone: "",
    spouseCoOwnerName: "",
    // Stage 2: Ownership
    isHomeowner: "",
    isDecisionMaker: "",
    ownershipType: "",
    // Stage 2: Roof Details
    roofAge: "",
    currentRoofMaterial: "",
    numberOfStories: "",
    knownDamageType: [] as string[],
    damageOccurrenceDate: "",
    previousRoofWork: "",
    previousRoofWorkDetails: "",
    // Stage 2: Insurance
    insuranceCompanyName: "",
    hasClaimBeenFiled: "",
    claimNumber: "",
    adjusterAssigned: "",
    adjusterName: "",
    adjusterPhone: "",
    adjusterEmail: "",
    adjusterMeetingDate: "",
    // Stage 2: Budget & Timeline
    budgetRange: "",
    workTimeline: "",
    financingNeeded: "",
    gettingOtherQuotes: "",
    numberOfOtherQuotes: "",
    topPriority: "",
    // Stage 2: HOA
    isHOA: "",
    hoaRestrictions: "",
    // Stage 2: Sales Assessment
    leadScore: "",
    disqualifiedReason: "",
    nextStep: "",
    followUpDateTime: "",
    inspectionAppointmentDate: "",
    qualificationCallNotes: "",
  });
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState("basic");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [employees, setEmployees] = useState<{ id: string; name: string }[]>([]);
  const [leadSourceOptions, setLeadSourceOptions] = useState<{ id: string; name: string }[]>([]);

  const tabOrder = useMemo<LeadFormTab[]>(
    () => (
      formData.isInsuranceClaim === "Yes"
        ? ["basic", "property", "service", "qualification", "insurance", "assessment", "details"]
        : ["basic", "property", "service", "qualification", "assessment", "details"]
    ),
    [formData.isInsuranceClaim]
  );
  const activeTabIndex = tabOrder.indexOf(activeTab as LeadFormTab);
  const isLastTab = activeTabIndex === tabOrder.length - 1;

  const getTabErrorFields = useCallback((tab: LeadFormTab) => {
    switch (tab) {
      case "basic":
        return ["firstName", "lastName", "phone", "email", "secondaryPhone", "spouseCoOwnerName"];
      case "property":
        return ["propertyAddress", "zipCode"];
      case "service":
        return ["serviceType", "issueDescription"];
      case "qualification":
        return ["numberOfOtherQuotes"];
      case "insurance":
        return ["insuranceCompanyName", "adjusterEmail", "adjusterName", "adjusterPhone"];
      case "assessment":
        return ["leadScore", "qualificationCallNotes"];
      case "details":
        return ["potentialValue", "website"];
      default:
        return [];
    }
  }, []);

  const setFieldValue = useCallback((field: string, value: any) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => {
      const fieldsToClear = [field];

      if (field === "isInsuranceClaim" && value !== "Yes") {
        fieldsToClear.push("insuranceCompanyName", "adjusterEmail");
      }

      if (field === "gettingOtherQuotes" && value !== "Yes") {
        fieldsToClear.push("numberOfOtherQuotes");
      }

      if (field === "adjusterAssigned" && value !== "Yes") {
        fieldsToClear.push("adjusterEmail", "adjusterName", "adjusterPhone");
      }

      if (!fieldsToClear.some((item) => prev[item])) {
        return prev;
      }

      const next = { ...prev };
      fieldsToClear.forEach((item) => {
        delete next[item];
      });
      return next;
    });
  }, []);

  const updateDateTimeField = useCallback(
    (field: "followUpDateTime" | "inspectionAppointmentDate", patch: Partial<DateTimeFieldParts>) => {
      setFormData((prev) => {
        const currentParts = getDateTimeFieldParts(prev[field]);
        const nextParts = { ...currentParts, ...patch };

        return {
          ...prev,
          [field]: nextParts.date ? buildDateTimeIsoValue(nextParts) : "",
        };
      });
    },
    []
  );

  const followUpDateTimeParts = useMemo(
    () => getDateTimeFieldParts(formData.followUpDateTime),
    [formData.followUpDateTime]
  );
  const inspectionDateTimeParts = useMemo(
    () => getDateTimeFieldParts(formData.inspectionAppointmentDate),
    [formData.inspectionAppointmentDate]
  );

  const getFieldErrorClass = useCallback(
    (field: string) => (errors[field] ? "border-red-500 focus-visible:ring-red-500 focus:ring-red-500" : ""),
    [errors]
  );

  const clearFieldError = useCallback((field: string) => {
    setErrors((prev) => {
      if (!prev[field]) {
        return prev;
      }

      const next = { ...prev };
      delete next[field];
      return next;
    });
  }, []);

  const renderFieldError = (field: string) =>
    errors[field] ? (
      <FieldErrorMessage message={errors[field]} onDismiss={() => clearFieldError(field)} />
    ) : null;

  const validateTab = useCallback((tab: LeadFormTab) => {
    const nextErrors: Record<string, string> = {};

    switch (tab) {
      case "basic": {
        const firstNameError = getPersonNameError(formData.firstName, "First name", { required: true });
        if (firstNameError) {
          nextErrors.firstName = firstNameError;
        }

        const lastNameError = getPersonNameError(formData.lastName, "Last name", { required: true });
        if (lastNameError) {
          nextErrors.lastName = lastNameError;
        }

        const phoneError = getCanadianPhoneError(formData.phone, "Phone number", { required: true });
        if (phoneError) {
          nextErrors.phone = phoneError;
        }

        const emailError = getEmailAddressError(formData.email, "Email", { required: true });
        if (emailError) {
          nextErrors.email = emailError;
        }

        const secondaryPhoneError = getCanadianPhoneError(formData.secondaryPhone, "Secondary phone");
        if (secondaryPhoneError) {
          nextErrors.secondaryPhone = secondaryPhoneError;
        }

        const spouseNameError = getPersonNameError(formData.spouseCoOwnerName, "Spouse / co-owner name");
        if (spouseNameError) {
          nextErrors.spouseCoOwnerName = spouseNameError;
        }
        break;
      }
      case "property":
        if (formData.zipCode.trim()) {
          const postalCodeError = getCanadianPostalCodeError(formData.zipCode, "Postal code");
          if (postalCodeError) {
            nextErrors.zipCode = postalCodeError;
          }
        }
        break;
      case "service":
        if (formData.issueDescription.trim().length > 500) {
          nextErrors.issueDescription = "Issue description must be 500 characters or less.";
        }
        break;
      case "qualification":
        if (formData.gettingOtherQuotes === "Yes") {
          const quoteCount = Number(formData.numberOfOtherQuotes);
          if (!formData.numberOfOtherQuotes.trim()) {
            nextErrors.numberOfOtherQuotes = "Enter how many other quotes the lead is getting.";
          } else if (!Number.isInteger(quoteCount) || quoteCount < 1 || quoteCount > 10) {
            nextErrors.numberOfOtherQuotes = "Other quotes must be a whole number between 1 and 10.";
          }
        }
        break;
      case "insurance":
        if (formData.isInsuranceClaim === "Yes" && !formData.insuranceCompanyName.trim()) {
          nextErrors.insuranceCompanyName = "Insurance company name is required.";
        }
        if (formData.adjusterEmail.trim()) {
          const adjusterEmailError = getEmailAddressError(formData.adjusterEmail, "Adjuster email");
          if (adjusterEmailError) {
            nextErrors.adjusterEmail = adjusterEmailError;
          }
        }
        if (formData.adjusterName.trim()) {
          const adjusterNameError = getPersonNameError(formData.adjusterName, "Adjuster name");
          if (adjusterNameError) {
            nextErrors.adjusterName = adjusterNameError;
          }
        }
        if (formData.adjusterPhone.trim()) {
          const adjusterPhoneError = getCanadianPhoneError(formData.adjusterPhone, "Adjuster phone");
          if (adjusterPhoneError) {
            nextErrors.adjusterPhone = adjusterPhoneError;
          }
        }
        break;
      case "assessment": {
        if (formData.leadScore.trim()) {
          const leadScore = Number(formData.leadScore);
          if (!Number.isInteger(leadScore) || leadScore < 1 || leadScore > 10) {
            nextErrors.leadScore = "Lead score must be a whole number between 1 and 10.";
          }
        }
        // New or changed appointments can't be in the past; an unchanged saved date is left alone.
        const isPastChange = (value: string, saved?: string | null) =>
          Boolean(value) && value !== (saved || "") && new Date(value).getTime() < Date.now();
        if (isPastChange(formData.followUpDateTime, lead?.followUpDateTime)) {
          nextErrors.followUpDateTime = "Follow-up can't be in the past.";
        }
        if (isPastChange(formData.inspectionAppointmentDate, lead?.inspectionAppointmentDate)) {
          nextErrors.inspectionAppointmentDate = "Inspection can't be in the past.";
        }
        break;
      }
      case "details":
        if (formData.potentialValue.trim()) {
          const potentialValue = Number(formData.potentialValue);
          if (Number.isNaN(potentialValue) || potentialValue < 0) {
            nextErrors.potentialValue = "Potential value must be zero or greater.";
          }
        }
        if (formData.website.trim()) {
          try {
            new URL(formData.website);
          } catch {
            nextErrors.website = "Enter a valid website URL, including http:// or https://";
          }
        }
        break;
    }

    return nextErrors;
  }, [formData, lead]);

  const validateAndSetTabErrors = useCallback((tab: LeadFormTab) => {
    const tabErrors = validateTab(tab);

    setErrors((prev) => {
      const next = { ...prev };
      getTabErrorFields(tab).forEach((field) => {
        delete next[field];
      });
      return { ...next, ...tabErrors };
    });

    return Object.keys(tabErrors).length === 0;
  }, [getTabErrorFields, validateTab]);

  const handleNext = useCallback(() => {
    const currentTab = tabOrder[activeTabIndex];
    const nextTab = tabOrder[activeTabIndex + 1];

    if (!currentTab || !nextTab) {
      return;
    }

    if (validateAndSetTabErrors(currentTab)) {
      setActiveTab(nextTab);
    }
  }, [activeTabIndex, tabOrder, validateAndSetTabErrors]);

  const handlePrevious = useCallback(() => {
    const previousTab = tabOrder[activeTabIndex - 1];
    if (previousTab) {
      setActiveTab(previousTab);
    }
  }, [activeTabIndex, tabOrder]);

  const handleTabChange = useCallback((nextValue: string) => {
    const nextTab = nextValue as LeadFormTab;
    const nextTabIndex = tabOrder.indexOf(nextTab);

    if (nextTabIndex === -1 || nextTab === activeTab) {
      return;
    }

    if (nextTabIndex < activeTabIndex) {
      setActiveTab(nextTab);
      return;
    }

    // Go to the tab that was clicked, as long as every tab before it is valid;
    // otherwise stop on the first tab that still has errors.
    for (let index = activeTabIndex; index < nextTabIndex; index++) {
      const tab = tabOrder[index];
      if (!validateAndSetTabErrors(tab)) {
        setActiveTab(tab);
        return;
      }
    }
    setActiveTab(nextTab);
  }, [activeTab, activeTabIndex, tabOrder, validateAndSetTabErrors]);

  // Fetch employees for the Assigned To dropdown
  useEffect(() => {
    if (isOpen) {
      getEmployees()
        .then((emps) => {
          setEmployees(
            emps.map((emp: any) => ({
              id: emp.id,
              name: `${emp.user?.firstName || ""} ${emp.user?.lastName || ""}`.trim() || "Employee",
            }))
          );
        })
        .catch(() => setEmployees([]));

      // Fetch lead sources
      api.get("/lead-sources/active")
        .then((res) => {
          const sources = res.data?.data || [];
          setLeadSourceOptions(sources.map((s: any) => ({ id: s.id, name: s.name })));
        })
        .catch(() => setLeadSourceOptions([]));
    }
  }, [isOpen]);

  useEffect(() => {
    if (lead) {
      setFormData({
        firstName: lead.firstName,
        lastName: lead.lastName,
        email: lead.email,
        phone: lead.phone,
        companyName: lead.companyName,
        jobTitle: lead.jobTitle,
        website: lead.website || "",
        location: lead.location,
        source: sourceSlugOf(lead.leadSourceName),
        leadSourceId: lead.leadSourceId || "",
        status: lead.status,
        temperature: lead.temperature,
        potentialValue: lead.potentialValue.toString(),
        assignedToId: lead.assignedToId || "",
        tags: lead.tags?.join(", ") || "",
        notes: lead.notes || "",
        // Stage 1
        propertyAddress: lead.propertyAddress || "",
        city: lead.city || "",
        state: lead.state || "",
        zipCode: lead.zipCode || "",
        propertyType: lead.propertyType || "",
        serviceType: lead.serviceType || "",
        isInsuranceClaim: lead.isInsuranceClaim || "",
        urgencyLevel: lead.urgencyLevel || "",
        preferredContactMethod: lead.preferredContactMethod || "",
        bestTimeToContact: lead.bestTimeToContact || "",
        issueDescription: lead.issueDescription || "",
        // Stage 2
        confirmedName: lead.confirmedName || false,
        confirmedPhone: lead.confirmedPhone || false,
        confirmedEmail: lead.confirmedEmail || false,
        confirmedAddress: lead.confirmedAddress || false,
        secondaryPhone: lead.secondaryPhone || "",
        spouseCoOwnerName: lead.spouseCoOwnerName || "",
        isHomeowner: lead.isHomeowner || "",
        isDecisionMaker: lead.isDecisionMaker || "",
        ownershipType: lead.ownershipType || "",
        roofAge: lead.roofAge || "",
        currentRoofMaterial: lead.currentRoofMaterial || "",
        numberOfStories: lead.numberOfStories || "",
        knownDamageType: lead.knownDamageType || [],
        damageOccurrenceDate: lead.damageOccurrenceDate || "",
        previousRoofWork: lead.previousRoofWork || "",
        previousRoofWorkDetails: lead.previousRoofWorkDetails || "",
        insuranceCompanyName: lead.insuranceCompanyName || "",
        hasClaimBeenFiled: lead.hasClaimBeenFiled || "",
        claimNumber: lead.claimNumber || "",
        adjusterAssigned: lead.adjusterAssigned || "",
        adjusterName: lead.adjusterName || "",
        adjusterPhone: lead.adjusterPhone || "",
        adjusterEmail: lead.adjusterEmail || "",
        adjusterMeetingDate: lead.adjusterMeetingDate || "",
        budgetRange: lead.budgetRange || "",
        workTimeline: lead.workTimeline || "",
        financingNeeded: lead.financingNeeded || "",
        gettingOtherQuotes: lead.gettingOtherQuotes || "",
        numberOfOtherQuotes: lead.numberOfOtherQuotes?.toString() || "",
        topPriority: lead.topPriority || "",
        isHOA: lead.isHOA || "",
        hoaRestrictions: lead.hoaRestrictions || "",
        leadScore: lead.leadScore?.toString() || "",
        disqualifiedReason: lead.disqualifiedReason || "",
        nextStep: lead.nextStep || "",
        followUpDateTime: lead.followUpDateTime || "",
        inspectionAppointmentDate: lead.inspectionAppointmentDate || "",
        qualificationCallNotes: lead.qualificationCallNotes || "",
      });
    } else {
      setFormData({
        firstName: "", lastName: "", email: "", phone: "",
        companyName: "", jobTitle: "", website: "", location: "",
        source: "website", leadSourceId: "", status: LeadStatus.NEW, temperature: LeadTemperature.WARM,
        potentialValue: "", assignedToId: "", tags: "", notes: "",
        propertyAddress: "", city: "", state: "", zipCode: "", propertyType: "",
        serviceType: "", isInsuranceClaim: "", urgencyLevel: "",
        preferredContactMethod: "", bestTimeToContact: "", issueDescription: "",
        confirmedName: false, confirmedPhone: false, confirmedEmail: false, confirmedAddress: false,
        secondaryPhone: "", spouseCoOwnerName: "",
        isHomeowner: "", isDecisionMaker: "", ownershipType: "",
        roofAge: "", currentRoofMaterial: "", numberOfStories: "",
        knownDamageType: [], damageOccurrenceDate: "", previousRoofWork: "", previousRoofWorkDetails: "",
        insuranceCompanyName: "", hasClaimBeenFiled: "", claimNumber: "",
        adjusterAssigned: "", adjusterName: "", adjusterPhone: "", adjusterEmail: "", adjusterMeetingDate: "",
        budgetRange: "", workTimeline: "", financingNeeded: "",
        gettingOtherQuotes: "", numberOfOtherQuotes: "", topPriority: "",
        isHOA: "", hoaRestrictions: "",
        leadScore: "", disqualifiedReason: "", nextStep: "",
        followUpDateTime: "", inspectionAppointmentDate: "", qualificationCallNotes: "",
      });
    }
    setActiveTab("basic");
    setErrors({});
  }, [lead, isOpen]);

  useEffect(() => {
    if (formData.isInsuranceClaim !== "Yes" && activeTab === "insurance") {
      setActiveTab("assessment");
    }
  }, [activeTab, formData.isInsuranceClaim]);

  const submitLeadForm = useCallback(async () => {
    const combinedErrors: Record<string, string> = {};
    let firstInvalidTab: LeadFormTab | null = null;

    tabOrder.forEach((tab) => {
      const tabErrors = validateTab(tab);
      if (!firstInvalidTab && Object.keys(tabErrors).length > 0) {
        firstInvalidTab = tab;
      }
      Object.assign(combinedErrors, tabErrors);
    });

    setErrors(combinedErrors);

    if (firstInvalidTab) {
      setActiveTab(firstInvalidTab);
      return;
    }

    setSaving(true);
    try {
      const didSave = await onSubmit({
        ...formData,
        potentialValue: parseFloat(formData.potentialValue) || 0,
        tags: formData.tags
          .split(",")
          .map((t) => t.trim())
          .filter((t) => t.length > 0),
        numberOfOtherQuotes: formData.numberOfOtherQuotes ? parseInt(formData.numberOfOtherQuotes) : undefined,
        leadScore: formData.leadScore ? parseInt(formData.leadScore) : undefined,
      });

      if (didSave) {
        onClose();
      }
    } finally {
      setSaving(false);
    }
  }, [formData, onClose, onSubmit, tabOrder, validateTab]);

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();

    if (!isLastTab) {
      return;
    }

    await submitLeadForm();
  }, [isLastTab, submitLeadForm]);

  // Helper for toggling multi-select values (knownDamageType)
  const toggleDamageType = (val: string) => {
    setFormData((prev) => ({
      ...prev,
      knownDamageType: prev.knownDamageType.includes(val)
        ? prev.knownDamageType.filter((v) => v !== val)
        : [...prev.knownDamageType, val],
    }));
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent
        className={cn(
          "zf-dialog zf-scope overflow-hidden p-0",
          isMobile
            ? // Phone bottom sheet: anchored to the bottom edge and scrollable, with the footer stuck to its bottom.
              "bottom-0 left-0 top-auto max-h-[92dvh] w-full max-w-none translate-x-0 translate-y-0 overflow-y-auto overscroll-contain rounded-t-[24px] rounded-b-none border-none p-0 sm:max-w-none"
            : "sm:max-w-[1140px] max-h-[92dvh]"
        )}
      >
        <div className="zf-split">
          <div className="zf-split-main">
        <div className="zf-header sticky top-0 z-10">
          <div className="zf-header-icon">
            <UserPlus size={20} />
          </div>
          <DialogHeader className="zf-header-text">
            <DialogTitle className="zf-header-title">
              {lead ? "Edit Lead" : "Add New Lead"}
            </DialogTitle>
            <DialogDescription className="zf-header-desc">
              {lead ? "Update lead information" : "Capture a new potential customer"}
            </DialogDescription>
          </DialogHeader>
        </div>

        <form onSubmit={handleSubmit} className="zf-body">
          <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full">
            <TabsList className="mb-6 flex w-full flex-wrap items-center justify-center gap-1 rounded-xl bg-info-soft p-1.5">
              <TabsTrigger value="basic" className="rounded-lg px-4 text-xs font-semibold text-muted-foreground transition-colors sm:text-sm data-[state=active]:bg-card data-[state=active]:text-primary data-[state=active]:shadow-sm">
                Basic Info
              </TabsTrigger>
              <TabsTrigger value="property" className="rounded-lg px-4 text-xs font-semibold text-muted-foreground transition-colors sm:text-sm data-[state=active]:bg-card data-[state=active]:text-primary data-[state=active]:shadow-sm">
                Property
              </TabsTrigger>
              <TabsTrigger value="service" className="rounded-lg px-4 text-xs font-semibold text-muted-foreground transition-colors sm:text-sm data-[state=active]:bg-card data-[state=active]:text-primary data-[state=active]:shadow-sm">
                Service
              </TabsTrigger>
              <TabsTrigger value="qualification" className="rounded-lg px-4 text-xs font-semibold text-muted-foreground transition-colors sm:text-sm data-[state=active]:bg-card data-[state=active]:text-primary data-[state=active]:shadow-sm">
                Qualification
              </TabsTrigger>
              {formData.isInsuranceClaim === "Yes" && (
                <TabsTrigger value="insurance" className="rounded-lg px-4 text-xs font-semibold text-muted-foreground transition-colors sm:text-sm data-[state=active]:bg-card data-[state=active]:text-primary data-[state=active]:shadow-sm">
                  Insurance
                </TabsTrigger>
              )}
              <TabsTrigger value="assessment" className="rounded-lg px-4 text-xs font-semibold text-muted-foreground transition-colors sm:text-sm data-[state=active]:bg-card data-[state=active]:text-primary data-[state=active]:shadow-sm">
                Assessment
              </TabsTrigger>
              <TabsTrigger value="details" className="rounded-lg px-4 text-xs font-semibold text-muted-foreground transition-colors sm:text-sm data-[state=active]:bg-card data-[state=active]:text-primary data-[state=active]:shadow-sm">
                Lead Details
              </TabsTrigger>
            </TabsList>

            {/* ── TAB: Basic Info (existing) ─────────────────────────────── */}
            <TabsContent value="basic" className="space-y-4 mt-0">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="zf-label-row">
                    <User size={14} /> First Name <span className="zf-req">*</span>
                  </Label>
                  <Input
                    value={formData.firstName}
                    onChange={(e) => setFieldValue("firstName", e.target.value)}
                    placeholder="e.g. John"
                    required
                    className={cn("h-11 rounded-md", getFieldErrorClass("firstName"))}
                  />
                  {renderFieldError("firstName")}
                </div>
                <div className="space-y-2">
                  <Label className="zf-label-row">
                    <User size={14} /> Last Name <span className="zf-req">*</span>
                  </Label>
                  <Input
                    value={formData.lastName}
                    onChange={(e) => setFieldValue("lastName", e.target.value)}
                    placeholder="e.g. Doe"
                    required
                    className={cn("h-11 rounded-md", getFieldErrorClass("lastName"))}
                  />
                  {renderFieldError("lastName")}
                </div>
              </div>

              <div className="space-y-2">
                <Label className="zf-label-row">
                  <Mail size={14} /> Email Address <span className="zf-req">*</span>
                </Label>
                <Input
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFieldValue("email", e.target.value)}
                  placeholder="e.g. john@company.com"
                  required
                  className={cn("h-11 rounded-md", getFieldErrorClass("email"))}
                />
                {renderFieldError("email")}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="zf-label-row">
                    <Phone size={14} /> Phone Number <span className="zf-req">*</span>
                  </Label>
                  <Input
                    value={formData.phone}
                    onChange={(e) => setFieldValue("phone", e.target.value)}
                    placeholder="e.g. +1 (416) 555-0123"
                    required
                    className={cn("h-11 rounded-md", getFieldErrorClass("phone"))}
                  />
                  {renderFieldError("phone")}
                </div>
                <div className="space-y-2">
                  <Label className="zf-label-row">
                    <Phone size={14} /> Secondary Phone
                  </Label>
                  <Input
                    value={formData.secondaryPhone}
                    onChange={(e) => setFieldValue("secondaryPhone", e.target.value)}
                    placeholder="Alt phone number"
                    className={cn("h-11 rounded-md", getFieldErrorClass("secondaryPhone"))}
                  />
                  {renderFieldError("secondaryPhone")}
                </div>
              </div>

              <div className="space-y-2">
                <Label className="zf-label-row">
                  <Users size={14} /> Spouse / Co-Owner Name
                </Label>
                <Input
                  value={formData.spouseCoOwnerName}
                  onChange={(e) => setFieldValue("spouseCoOwnerName", e.target.value)}
                  placeholder="e.g. Jane Doe"
                  className={cn("h-11 rounded-md", getFieldErrorClass("spouseCoOwnerName"))}
                />
                {renderFieldError("spouseCoOwnerName")}
              </div>

              <div className="space-y-2">
                <Label className="zf-label-row">
                  <Building2 size={14} /> Company
                </Label>
                <Input
                  value={formData.companyName}
                  onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                  placeholder="e.g. Acme Inc."
                  className="h-11 rounded-md"
                />
              </div>
            </TabsContent>

            {/* ── TAB: Property Info ──────────────────────────────────────── */}
            <TabsContent value="property" className="space-y-4 mt-0">
              <div className="space-y-2">
                <Label className="zf-label-row">
                  <MapPin size={14} /> Property Address
                </Label>
                <AddressAutocompleteInput
                  value={formData.propertyAddress}
                  onValueChange={(value) => setFieldValue("propertyAddress", value)}
                  onSelectAddress={(details) => {
                    setFormData((current) => ({
                      ...current,
                      propertyAddress: details.addressLine1 || details.formattedAddress || current.propertyAddress,
                      city: details.city || current.city,
                      state: details.state || current.state,
                      zipCode: details.postalCode || current.zipCode,
                    }));
                    setErrors((prev) => {
                      const next = { ...prev };
                      delete next.propertyAddress;
                      delete next.zipCode;
                      return next;
                    });
                  }}
                  placeholder="e.g. 123 Main Street"
                  className={cn("h-11 rounded-md", getFieldErrorClass("propertyAddress"))}
                />
                {renderFieldError("propertyAddress")}
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label className="zf-label-row"><MapPin size={14} /> City</Label>
                  <Input
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                    placeholder="e.g. Toronto"
                    className="h-11 rounded-md"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="zf-label-row"><Globe size={14} /> State / Province</Label>
                  <Input
                    value={formData.state}
                    onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                    placeholder="e.g. ON"
                    className="h-11 rounded-md"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="zf-label-row"><Hash size={14} /> Zip Code</Label>
                  <Input
                    value={formData.zipCode}
                    onChange={(e) => setFieldValue("zipCode", e.target.value)}
                    placeholder="e.g. M5V 2H1"
                    className={cn("h-11 rounded-md", getFieldErrorClass("zipCode"))}
                  />
                  {renderFieldError("zipCode")}
                </div>
              </div>

              <div className="space-y-2">
                <Label className="zf-label-row"><Home size={14} /> Property Type</Label>
                <Select
                  value={formData.propertyType}
                  onValueChange={(val) => setFormData({ ...formData, propertyType: val })}
                >
                  <SelectTrigger className="h-11 rounded-md">
                    <SelectValue placeholder="Select property type" />
                  </SelectTrigger>
                  <SelectContent className="rounded-md">
                    <SelectItem value="Residential" className="rounded-md">Residential</SelectItem>
                    <SelectItem value="Commercial" className="rounded-md">Commercial</SelectItem>
                    <SelectItem value="Multi-Family" className="rounded-md">Multi-Family</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="zf-label-row"><MapPin size={14} /> Location (General)</Label>
                <Input
                  value={formData.location}
                  onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                  placeholder="e.g. Toronto, ON"
                  className="h-11 rounded-md"
                />
              </div>
            </TabsContent>

            {/* ── TAB: Service Details ────────────────────────────────────── */}
            <TabsContent value="service" className="space-y-4 mt-0">
              <div className="space-y-2">
                <Label className="zf-label-row">
                  <Wrench size={14} /> What Service Do You Need?
                </Label>
                <Select
                  value={formData.serviceType}
                  onValueChange={(val) => setFieldValue("serviceType", val)}
                >
                  <SelectTrigger className={cn("h-11 rounded-md", getFieldErrorClass("serviceType"))}>
                    <SelectValue placeholder="Select service type" />
                  </SelectTrigger>
                  <SelectContent className="rounded-md">
                    {["Roof Replacement", "Roof Repair", "Storm/Hail Damage", "Roof Inspection",
                      "Leak Repair (Emergency)", "Gutters", "Siding", "Other"].map((s) => (
                        <SelectItem key={s} value={s} className="rounded-md">{s}</SelectItem>
                      ))}
                  </SelectContent>
                </Select>
                {renderFieldError("serviceType")}
              </div>

              <div className="space-y-2">
                <Label className="zf-label-row"><ShieldCheck size={14} /> Is This an Insurance Claim?</Label>
                <Select
                  value={formData.isInsuranceClaim}
                  onValueChange={(val) => setFieldValue("isInsuranceClaim", val)}
                >
                  <SelectTrigger className="h-11 rounded-md">
                    <SelectValue placeholder="Select" />
                  </SelectTrigger>
                  <SelectContent className="rounded-md">
                    <SelectItem value="Yes" className="rounded-md">Yes</SelectItem>
                    <SelectItem value="No" className="rounded-md">No</SelectItem>
                    <SelectItem value="Not Sure" className="rounded-md">Not Sure</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="zf-label-row"><Clock size={14} /> How Urgent Is This?</Label>
                <Select
                  value={formData.urgencyLevel}
                  onValueChange={(val) => setFormData({ ...formData, urgencyLevel: val })}
                >
                  <SelectTrigger className="h-11 rounded-md">
                    <SelectValue placeholder="Select urgency" />
                  </SelectTrigger>
                  <SelectContent className="rounded-md">
                    {["Emergency (Leaking Now!)", "ASAP (Within a few days)", "Within a couple weeks",
                      "Just getting quotes / planning ahead"].map((u) => (
                        <SelectItem key={u} value={u} className="rounded-md">{u}</SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="zf-label-row"><MessageSquare size={14} /> Preferred Contact Method</Label>
                  <Select
                    value={formData.preferredContactMethod}
                    onValueChange={(val) => setFormData({ ...formData, preferredContactMethod: val })}
                  >
                    <SelectTrigger className="h-11 rounded-md">
                      <SelectValue placeholder="Select" />
                    </SelectTrigger>
                    <SelectContent className="rounded-md">
                      <SelectItem value="Phone Call" className="rounded-md">Phone Call</SelectItem>
                      <SelectItem value="Text" className="rounded-md">Text</SelectItem>
                      <SelectItem value="Email" className="rounded-md">Email</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label className="zf-label-row"><Calendar size={14} /> Best Time to Reach</Label>
                  <Select
                    value={formData.bestTimeToContact}
                    onValueChange={(val) => setFormData({ ...formData, bestTimeToContact: val })}
                  >
                    <SelectTrigger className="h-11 rounded-md">
                      <SelectValue placeholder="Select" />
                    </SelectTrigger>
                    <SelectContent className="rounded-md">
                      {["Morning (8am-12pm)", "Afternoon (12pm-5pm)", "Evening (5pm-8pm)", "Anytime"].map((t) => (
                        <SelectItem key={t} value={t} className="rounded-md">{t}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label className="zf-label-row"><FileText size={14} /> Describe the Issue</Label>
                <Textarea
                  value={formData.issueDescription}
                  onChange={(e) => setFieldValue("issueDescription", e.target.value)}
                  placeholder="Describe what you're seeing — leaks, missing shingles, storm damage, etc."
                  rows={3}
                  className={cn("rounded-md resize-none", getFieldErrorClass("issueDescription"))}
                />
                {renderFieldError("issueDescription")}
                <p className="text-xs text-muted-foreground">Max 500 characters</p>
              </div>

              <div className="space-y-2">
                <Label className="zf-label-row"><Star size={14} /> How Did You Hear About Us?</Label>
                <Select
                  value={formData.source}
                  onValueChange={(val) => setFormData({ ...formData, source: val })}
                >
                  <SelectTrigger className="h-11 rounded-md">
                    <SelectValue placeholder="Select" />
                  </SelectTrigger>
                  <SelectContent className="rounded-md">
                    {Object.entries(sourceIconMap).map(([key, { icon: Icon, color }]) => (
                      <SelectItem key={key} value={key} className="rounded-md">
                        <div className="flex items-center gap-2">
                          <Icon size={14} style={{ color }} />
                          {key.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase())}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </TabsContent>

            {/* ── TAB: Qualification ──────────────────────────────────────── */}
            <TabsContent value="qualification" className="space-y-6 mt-0">
              {/* Verification Checkboxes */}
              <div>
                <h4 className="text-sm font-semibold text-foreground mb-3">Verify Contact Information</h4>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { key: "confirmedName" as const, label: "Name Confirmed" },
                    { key: "confirmedPhone" as const, label: "Phone Confirmed" },
                    { key: "confirmedEmail" as const, label: "Email Confirmed" },
                    { key: "confirmedAddress" as const, label: "Address Confirmed" },
                  ].map((item) => (
                    <label key={item.key} className="flex items-center gap-2 p-2 rounded-md hover:bg-soft cursor-pointer">
                      <Checkbox
                        checked={formData[item.key]}
                        onCheckedChange={(checked) => setFormData({ ...formData, [item.key]: !!checked })}
                        className="data-[state=checked]:bg-primary data-[state=checked]:border-primary"
                      />
                      <span className="text-sm text-ink-2">{item.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Ownership */}
              <div>
                <h4 className="text-sm font-semibold text-foreground mb-3">Ownership Verification</h4>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="zf-label-row"><User size={14} /> Are You the Homeowner?</Label>
                    <Select value={formData.isHomeowner} onValueChange={(val) => setFormData({ ...formData, isHomeowner: val })}>
                      <SelectTrigger className="h-11 rounded-md"><SelectValue placeholder="Select" /></SelectTrigger>
                      <SelectContent className="rounded-md">
                        <SelectItem value="Yes" className="rounded-md">Yes</SelectItem>
                        <SelectItem value="No" className="rounded-md">No</SelectItem>
                        <SelectItem value="Tenant" className="rounded-md">Tenant</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className="zf-label-row"><Users size={14} /> Are You the Decision Maker?</Label>
                    <Select value={formData.isDecisionMaker} onValueChange={(val) => setFormData({ ...formData, isDecisionMaker: val })}>
                      <SelectTrigger className="h-11 rounded-md"><SelectValue placeholder="Select" /></SelectTrigger>
                      <SelectContent className="rounded-md">
                        <SelectItem value="Yes" className="rounded-md">Yes</SelectItem>
                        <SelectItem value="No" className="rounded-md">No</SelectItem>
                        <SelectItem value="Need Spouse Approval" className="rounded-md">Need Spouse Approval</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              {/* Roof Details */}
              <div>
                <h4 className="text-sm font-semibold text-foreground mb-3">Roof Details</h4>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="zf-label-row"><Clock size={14} /> Approximate Roof Age</Label>
                    <Select value={formData.roofAge} onValueChange={(val) => setFormData({ ...formData, roofAge: val })}>
                      <SelectTrigger className="h-11 rounded-md"><SelectValue placeholder="Select" /></SelectTrigger>
                      <SelectContent className="rounded-md">
                        {["0-5 years", "5-10 years", "10-15 years", "15-20 years", "20+ years", "Unknown"].map((a) => (
                          <SelectItem key={a} value={a} className="rounded-md">{a}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className="zf-label-row"><Home size={14} /> Current Roof Material</Label>
                    <Select value={formData.currentRoofMaterial} onValueChange={(val) => setFormData({ ...formData, currentRoofMaterial: val })}>
                      <SelectTrigger className="h-11 rounded-md"><SelectValue placeholder="Select" /></SelectTrigger>
                      <SelectContent className="rounded-md">
                        {["Asphalt Shingle", "Metal", "Tile/Clay", "Flat/TPO/EPDM", "Wood Shake", "Slate", "Unknown"].map((m) => (
                          <SelectItem key={m} value={m} className="rounded-md">{m}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 mt-4">
                  <div className="space-y-2">
                    <Label className="zf-label-row"><Building2 size={14} /> Number of Stories</Label>
                    <Select value={formData.numberOfStories} onValueChange={(val) => setFormData({ ...formData, numberOfStories: val })}>
                      <SelectTrigger className="h-11 rounded-md"><SelectValue placeholder="Select" /></SelectTrigger>
                      <SelectContent className="rounded-md">
                        <SelectItem value="1" className="rounded-md">1 Story</SelectItem>
                        <SelectItem value="2" className="rounded-md">2 Stories</SelectItem>
                        <SelectItem value="3+" className="rounded-md">3+ Stories</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className="zf-label-row"><ClipboardList size={14} /> Previous Roof Work?</Label>
                    <Select value={formData.previousRoofWork} onValueChange={(val) => setFormData({ ...formData, previousRoofWork: val })}>
                      <SelectTrigger className="h-11 rounded-md"><SelectValue placeholder="Select" /></SelectTrigger>
                      <SelectContent className="rounded-md">
                        <SelectItem value="Yes" className="rounded-md">Yes</SelectItem>
                        <SelectItem value="No" className="rounded-md">No</SelectItem>
                        <SelectItem value="Unknown" className="rounded-md">Unknown</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {formData.previousRoofWork === "Yes" && (
                  <div className="space-y-2 mt-4">
                    <Label className="zf-label-row"><FileText size={14} /> Previous Work Details</Label>
                    <Input
                      value={formData.previousRoofWorkDetails}
                      onChange={(e) => setFormData({ ...formData, previousRoofWorkDetails: e.target.value })}
                      placeholder="Describe previous work done..."
                      className="h-11 rounded-md"
                    />
                  </div>
                )}

                <div className="space-y-2 mt-4">
                  <Label className="zf-label-row"><Wrench size={14} /> Known Damage Types</Label>
                  <div className="flex flex-wrap gap-2">
                    {["Leak", "Missing Shingles", "Storm Damage", "Hail Damage", "Wind Damage", "Age/Wear", "Sagging/Structural", "Unknown"].map((dtype) => (
                      <label key={dtype} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs cursor-pointer border transition-colors ${formData.knownDamageType.includes(dtype)
                        ? "bg-primary/10 border-primary text-primary"
                        : "bg-soft border-border text-ink-2 hover:border-[#94A3B8]"
                        }`}>
                        <Checkbox
                          checked={formData.knownDamageType.includes(dtype)}
                          onCheckedChange={() => toggleDamageType(dtype)}
                          className="h-3.5 w-3.5 data-[state=checked]:bg-primary data-[state=checked]:border-primary"
                        />
                        {dtype}
                      </label>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 mt-4">
                  <Label className="zf-label-row"><Calendar size={14} /> When Did Damage Occur?</Label>
                  <Input
                    value={formData.damageOccurrenceDate}
                    onChange={(e) => setFormData({ ...formData, damageOccurrenceDate: e.target.value })}
                    placeholder="e.g., Last week, June 2024 storm"
                    className="h-11 rounded-md"
                  />
                </div>
              </div>

              {/* Budget & Timeline */}
              <div>
                <h4 className="text-sm font-semibold text-foreground mb-3">Budget & Timeline</h4>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="zf-label-row"><DollarSign size={14} /> Budget Range</Label>
                    <Select value={formData.budgetRange} onValueChange={(val) => setFormData({ ...formData, budgetRange: val })}>
                      <SelectTrigger className="h-11 rounded-md"><SelectValue placeholder="Select" /></SelectTrigger>
                      <SelectContent className="rounded-md">
                        {["Under $5,000", "$5,000 - $10,000", "$10,000 - $20,000", "$20,000+", "Insurance Covering", "Not Sure"].map((b) => (
                          <SelectItem key={b} value={b} className="rounded-md">{b}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className="zf-label-row"><Calendar size={14} /> Timeline for Work</Label>
                    <Select value={formData.workTimeline} onValueChange={(val) => setFormData({ ...formData, workTimeline: val })}>
                      <SelectTrigger className="h-11 rounded-md"><SelectValue placeholder="Select" /></SelectTrigger>
                      <SelectContent className="rounded-md">
                        {["ASAP", "1-2 Weeks", "Within 1 Month", "2-3 Months", "Flexible / Just Exploring"].map((t) => (
                          <SelectItem key={t} value={t} className="rounded-md">{t}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-4 mt-4">
                  <div className="space-y-2">
                    <Label className="zf-label-row"><DollarSign size={14} /> Financing Needed?</Label>
                    <Select value={formData.financingNeeded} onValueChange={(val) => setFormData({ ...formData, financingNeeded: val })}>
                      <SelectTrigger className="h-11 rounded-md"><SelectValue placeholder="Select" /></SelectTrigger>
                      <SelectContent className="rounded-md">
                        <SelectItem value="Yes" className="rounded-md">Yes</SelectItem>
                        <SelectItem value="No" className="rounded-md">No</SelectItem>
                        <SelectItem value="Maybe" className="rounded-md">Maybe</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className="zf-label-row"><Star size={14} /> Getting Other Quotes?</Label>
                    <Select value={formData.gettingOtherQuotes} onValueChange={(val) => setFieldValue("gettingOtherQuotes", val)}>
                      <SelectTrigger className="h-11 rounded-md"><SelectValue placeholder="Select" /></SelectTrigger>
                      <SelectContent className="rounded-md">
                        <SelectItem value="Yes" className="rounded-md">Yes</SelectItem>
                        <SelectItem value="No" className="rounded-md">No</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className="zf-label-row"><ClipboardList size={14} /> Top Priority</Label>
                    <Select value={formData.topPriority} onValueChange={(val) => setFormData({ ...formData, topPriority: val })}>
                      <SelectTrigger className="h-11 rounded-md"><SelectValue placeholder="Select" /></SelectTrigger>
                      <SelectContent className="rounded-md">
                        {["Price", "Quality of Materials", "Speed/Timeline", "Warranty", "Company Reputation"].map((p) => (
                          <SelectItem key={p} value={p} className="rounded-md">{p}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {formData.gettingOtherQuotes === "Yes" && (
                  <div className="space-y-2 mt-4">
                    <Label className="zf-label-row"><Star size={14} /> How Many Other Quotes?</Label>
                    <Input
                      type="number"
                      min={1}
                      max={10}
                      value={formData.numberOfOtherQuotes}
                      onChange={(e) => setFieldValue("numberOfOtherQuotes", e.target.value)}
                      placeholder="1-10"
                      className={cn("h-11 rounded-md w-32", getFieldErrorClass("numberOfOtherQuotes"))}
                    />
                    {renderFieldError("numberOfOtherQuotes")}
                  </div>
                )}
              </div>

              {/* HOA */}
              <div>
                <h4 className="text-sm font-semibold text-foreground mb-3">HOA Information</h4>
                <div className="space-y-2">
                  <Label className="zf-label-row"><Building2 size={14} /> HOA Community?</Label>
                  <Select value={formData.isHOA} onValueChange={(val) => setFormData({ ...formData, isHOA: val })}>
                    <SelectTrigger className="h-11 rounded-md"><SelectValue placeholder="Select" /></SelectTrigger>
                    <SelectContent className="rounded-md">
                      <SelectItem value="Yes" className="rounded-md">Yes</SelectItem>
                      <SelectItem value="No" className="rounded-md">No</SelectItem>
                      <SelectItem value="Not Sure" className="rounded-md">Not Sure</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {formData.isHOA === "Yes" && (
                  <div className="space-y-2 mt-4">
                    <Label className="zf-label-row"><FileText size={14} /> HOA Restrictions Details</Label>
                    <Textarea
                      value={formData.hoaRestrictions}
                      onChange={(e) => setFormData({ ...formData, hoaRestrictions: e.target.value })}
                      placeholder="Color restrictions, material requirements, approval process..."
                      rows={2}
                      className="rounded-md resize-none"
                    />
                  </div>
                )}
              </div>
            </TabsContent>

            {/* ── TAB: Insurance (conditional) ────────────────────────────── */}
            {formData.isInsuranceClaim === "Yes" && (
              <TabsContent value="insurance" className="space-y-4 mt-0">
                <div className="space-y-2">
                  <Label className="zf-label-row">
                    <ShieldCheck size={14} /> Insurance Company Name <span className="zf-req">*</span>
                  </Label>
                  <Input
                    value={formData.insuranceCompanyName}
                    onChange={(e) => setFieldValue("insuranceCompanyName", e.target.value)}
                    placeholder="e.g., State Farm, Allstate, USAA..."
                    className={cn("h-11 rounded-md", getFieldErrorClass("insuranceCompanyName"))}
                  />
                  {renderFieldError("insuranceCompanyName")}
                </div>

                <div className="space-y-2">
                  <Label className="zf-label-row"><FileText size={14} /> Has Claim Been Filed?</Label>
                  <Select value={formData.hasClaimBeenFiled} onValueChange={(val) => setFormData({ ...formData, hasClaimBeenFiled: val })}>
                    <SelectTrigger className="h-11 rounded-md"><SelectValue placeholder="Select" /></SelectTrigger>
                    <SelectContent className="rounded-md">
                      <SelectItem value="Yes" className="rounded-md">Yes</SelectItem>
                      <SelectItem value="No" className="rounded-md">No</SelectItem>
                      <SelectItem value="Planning To" className="rounded-md">Planning To</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label className="zf-label-row"><Hash size={14} /> Claim Number</Label>
                  <Input
                    value={formData.claimNumber}
                    onChange={(e) => setFormData({ ...formData, claimNumber: e.target.value })}
                    placeholder="Claim #"
                    className="h-11 rounded-md"
                  />
                </div>

                <div className="space-y-2">
                  <Label className="zf-label-row"><Users size={14} /> Adjuster Assigned?</Label>
                  <Select value={formData.adjusterAssigned} onValueChange={(val) => setFieldValue("adjusterAssigned", val)}>
                    <SelectTrigger className="h-11 rounded-md"><SelectValue placeholder="Select" /></SelectTrigger>
                    <SelectContent className="rounded-md">
                      <SelectItem value="Yes" className="rounded-md">Yes</SelectItem>
                      <SelectItem value="No" className="rounded-md">No</SelectItem>
                      <SelectItem value="Not Yet" className="rounded-md">Not Yet</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {formData.adjusterAssigned === "Yes" && (
                  <>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label className="zf-label-row"><User size={14} /> Adjuster Name</Label>
                        <Input
                          value={formData.adjusterName}
                          onChange={(e) => setFieldValue("adjusterName", e.target.value)}
                          placeholder="Adjuster name"
                          className={cn("h-11 rounded-md", getFieldErrorClass("adjusterName"))}
                        />
                        {renderFieldError("adjusterName")}
                      </div>
                      <div className="space-y-2">
                        <Label className="zf-label-row"><Phone size={14} /> Adjuster Phone</Label>
                        <Input
                          value={formData.adjusterPhone}
                          onChange={(e) => setFieldValue("adjusterPhone", e.target.value)}
                          placeholder="Phone number"
                          className={cn("h-11 rounded-md", getFieldErrorClass("adjusterPhone"))}
                        />
                        {renderFieldError("adjusterPhone")}
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label className="zf-label-row"><Mail size={14} /> Adjuster Email</Label>
                      <Input
                        type="email"
                        value={formData.adjusterEmail}
                        onChange={(e) => setFieldValue("adjusterEmail", e.target.value)}
                        placeholder="adjuster@insurance.com"
                        className={cn("h-11 rounded-md", getFieldErrorClass("adjusterEmail"))}
                      />
                      {renderFieldError("adjusterEmail")}
                    </div>
                  </>
                )}

                <div className="space-y-2">
                  <Label className="zf-label-row"><Calendar size={14} /> Adjuster Meeting Date</Label>
                  <Input
                    type="date"
                    min={minScheduleDate(formData.adjusterMeetingDate)}
                    value={formData.adjusterMeetingDate ? formData.adjusterMeetingDate.split("T")[0] : ""}
                    onChange={(e) => setFormData({ ...formData, adjusterMeetingDate: e.target.value ? new Date(e.target.value).toISOString() : "" })}
                    className="h-11 rounded-md"
                  />
                </div>
              </TabsContent>
            )}

            {/* ── TAB: Sales Assessment ───────────────────────────────────── */}
            <TabsContent value="assessment" className="space-y-4 mt-0">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="zf-label-row"><Star size={14} /> Lead Score (1-10)</Label>
                  <Input
                    type="number"
                    min={1}
                    max={10}
                    value={formData.leadScore}
                    onChange={(e) => setFieldValue("leadScore", e.target.value)}
                    placeholder="1-10"
                    className={cn("h-11 rounded-md", getFieldErrorClass("leadScore"))}
                  />
                  {renderFieldError("leadScore")}
                </div>
                <div className="space-y-2">
                  <Label className="zf-label-row"><ClipboardList size={14} /> Next Step</Label>
                  <Select value={formData.nextStep} onValueChange={(val) => setFormData({ ...formData, nextStep: val })}>
                    <SelectTrigger className="h-11 rounded-md"><SelectValue placeholder="Select next step" /></SelectTrigger>
                    <SelectContent className="rounded-md">
                      {["Schedule Inspection", "Send More Info", "Follow Up Later", "Needs Insurance Filed First", "Dead Lead"].map((s) => (
                        <SelectItem key={s} value={s} className="rounded-md">{s}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label className="zf-label-row"><Calendar size={14} /> Follow-Up Date</Label>
                  <div className="flex flex-wrap gap-3">
                    <Input
                      type="date"
                      min={minScheduleDate(followUpDateTimeParts.date)}
                      value={followUpDateTimeParts.date}
                      onChange={(e) => updateDateTimeField("followUpDateTime", { date: e.target.value })}
                      className="h-11 min-w-[220px] flex-[1.35_1_220px] rounded-md"
                    />
                    <Select
                      value={followUpDateTimeParts.hour}
                      onValueChange={(value) => updateDateTimeField("followUpDateTime", { hour: value })}
                      disabled={!followUpDateTimeParts.date}
                    >
                      <SelectTrigger className="h-11 w-[92px] rounded-md">
                        <SelectValue placeholder="Hour" />
                      </SelectTrigger>
                      <SelectContent className="rounded-md">
                        {Array.from({ length: 12 }, (_, index) => padTwoDigits(index + 1)).map((hour) => (
                          <SelectItem key={hour} value={hour} className="rounded-md">
                            {hour}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select
                      value={followUpDateTimeParts.minute}
                      onValueChange={(value) => updateDateTimeField("followUpDateTime", { minute: value })}
                      disabled={!followUpDateTimeParts.date}
                    >
                      <SelectTrigger className="h-11 w-[92px] rounded-md">
                        <SelectValue placeholder="Min" />
                      </SelectTrigger>
                      <SelectContent className="rounded-md">
                        {["00", "05", "10", "15", "20", "25", "30", "35", "40", "45", "50", "55"].map((minute) => (
                          <SelectItem key={minute} value={minute} className="rounded-md">
                            {minute}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select
                      value={followUpDateTimeParts.period}
                      onValueChange={(value) => updateDateTimeField("followUpDateTime", { period: value as "AM" | "PM" })}
                      disabled={!followUpDateTimeParts.date}
                    >
                      <SelectTrigger className="h-11 w-[96px] rounded-md">
                        <SelectValue placeholder="AM/PM" />
                      </SelectTrigger>
                      <SelectContent className="rounded-md">
                        <SelectItem value="AM" className="rounded-md">AM</SelectItem>
                        <SelectItem value="PM" className="rounded-md">PM</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {renderFieldError("followUpDateTime")}
                </div>
                <div className="space-y-2">
                  <Label className="zf-label-row"><Calendar size={14} /> Inspection Date</Label>
                  <div className="flex flex-wrap gap-3">
                    <Input
                      type="date"
                      min={minScheduleDate(inspectionDateTimeParts.date)}
                      value={inspectionDateTimeParts.date}
                      onChange={(e) => updateDateTimeField("inspectionAppointmentDate", { date: e.target.value })}
                      className="h-11 min-w-[220px] flex-[1.35_1_220px] rounded-md"
                    />
                    <Select
                      value={inspectionDateTimeParts.hour}
                      onValueChange={(value) => updateDateTimeField("inspectionAppointmentDate", { hour: value })}
                      disabled={!inspectionDateTimeParts.date}
                    >
                      <SelectTrigger className="h-11 w-[92px] rounded-md">
                        <SelectValue placeholder="Hour" />
                      </SelectTrigger>
                      <SelectContent className="rounded-md">
                        {Array.from({ length: 12 }, (_, index) => padTwoDigits(index + 1)).map((hour) => (
                          <SelectItem key={hour} value={hour} className="rounded-md">
                            {hour}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select
                      value={inspectionDateTimeParts.minute}
                      onValueChange={(value) => updateDateTimeField("inspectionAppointmentDate", { minute: value })}
                      disabled={!inspectionDateTimeParts.date}
                    >
                      <SelectTrigger className="h-11 w-[92px] rounded-md">
                        <SelectValue placeholder="Min" />
                      </SelectTrigger>
                      <SelectContent className="rounded-md">
                        {["00", "05", "10", "15", "20", "25", "30", "35", "40", "45", "50", "55"].map((minute) => (
                          <SelectItem key={minute} value={minute} className="rounded-md">
                            {minute}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select
                      value={inspectionDateTimeParts.period}
                      onValueChange={(value) => updateDateTimeField("inspectionAppointmentDate", { period: value as "AM" | "PM" })}
                      disabled={!inspectionDateTimeParts.date}
                    >
                      <SelectTrigger className="h-11 w-[96px] rounded-md">
                        <SelectValue placeholder="AM/PM" />
                      </SelectTrigger>
                      <SelectContent className="rounded-md">
                        <SelectItem value="AM" className="rounded-md">AM</SelectItem>
                        <SelectItem value="PM" className="rounded-md">PM</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {renderFieldError("inspectionAppointmentDate")}
                </div>
              </div>

              <div className="space-y-2">
                <Label className="zf-label-row"><FileText size={14} /> Disqualified Reason</Label>
                <Select value={formData.disqualifiedReason} onValueChange={(val) => setFormData({ ...formData, disqualifiedReason: val })}>
                  <SelectTrigger className="h-11 rounded-md"><SelectValue placeholder="Only if disqualified" /></SelectTrigger>
                  <SelectContent className="rounded-md">
                    {["Not Homeowner", "No Budget", "Tire Kicker", "Outside Service Area", "No Authority", "Unreachable", "Other"].map((r) => (
                      <SelectItem key={r} value={r} className="rounded-md">{r}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="zf-label-row">
                  <FileText size={14} /> Qualification Notes
                </Label>
                <Textarea
                  value={formData.qualificationCallNotes}
                  onChange={(e) => setFieldValue("qualificationCallNotes", e.target.value)}
                  placeholder="Notes from the call or visit..."
                  rows={4}
                  className={cn("rounded-md resize-none", getFieldErrorClass("qualificationCallNotes"))}
                />
                {renderFieldError("qualificationCallNotes")}
              </div>
            </TabsContent>

            {/* ── TAB: Lead Details (existing — status/temp/value/assignee) ── */}
            <TabsContent value="details" className="space-y-4 mt-0">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="zf-label-row"><Star size={14} /> Status</Label>
                  <Select
                    value={formData.status}
                    onValueChange={(val) => setFormData({ ...formData, status: val as Lead["status"] })}
                  >
                    <SelectTrigger className="h-11 rounded-md">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-md">
                      {leadStatuses.map((status) => (
                        <SelectItem key={status.id} value={status.id} className="rounded-md">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: status.color }}
                            />
                            {status.name}
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label className="zf-label-row"><Flame size={14} /> Temperature</Label>
                  <Select
                    value={formData.temperature}
                    onValueChange={(val) => setFormData({ ...formData, temperature: val as Lead["temperature"] })}
                  >
                    <SelectTrigger className="h-11 rounded-md">
                      <SelectValue placeholder="Select temperature">{TEMP_LABEL[String(formData.temperature || "").toUpperCase()] || "Warm"}</SelectValue>
                    </SelectTrigger>
                    <SelectContent className="rounded-md">
                      <SelectItem value={LeadTemperature.HOT} className="rounded-md">
                        <div className="flex items-center gap-2">
                          <Flame size={14} className="text-red-500" /> Hot
                        </div>
                      </SelectItem>
                      <SelectItem value={LeadTemperature.WARM} className="rounded-md">
                        <div className="flex items-center gap-2">
                          <ThermometerSun size={14} className="text-yellow-500" /> Warm
                        </div>
                      </SelectItem>
                      <SelectItem value={LeadTemperature.COLD} className="rounded-md">
                        <div className="flex items-center gap-2">
                          <Snowflake size={14} className="text-blue-500" /> Cold
                        </div>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label className="zf-label-row"><DollarSign size={14} /> Potential Value</Label>
                <Input
                  type="number"
                  min={0}
                  inputMode="decimal"
                  value={formData.potentialValue}
                  onChange={(e) => setFieldValue("potentialValue", e.target.value)}
                  placeholder="50000"
                  className={cn("h-11 rounded-md", getFieldErrorClass("potentialValue"))}
                />
                {renderFieldError("potentialValue")}
              </div>

              <div className="space-y-2">
                <Label className="zf-label-row"><Users size={14} /> Assigned To</Label>
                <Select
                  value={formData.assignedToId}
                  onValueChange={(val) => setFormData({ ...formData, assignedToId: val })}
                >
                  <SelectTrigger className="h-11 rounded-md">
                    <div className="flex items-center gap-2">
                      <Users size={16} className="text-ink-2" />
                      <SelectValue placeholder="Select employee" />
                    </div>
                  </SelectTrigger>
                  <SelectContent className="rounded-md">
                    <SelectItem value="unassigned" className="rounded-md">
                      <span className="text-muted-foreground">Unassigned</span>
                    </SelectItem>
                    {employees.map((emp) => (
                      <SelectItem key={emp.id} value={emp.id} className="rounded-md">
                        {emp.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="zf-label-row"><Globe size={14} /> Lead Source</Label>
                <Select
                  value={formData.leadSourceId}
                  onValueChange={(val) => setFormData({ ...formData, leadSourceId: val })}
                >
                  <SelectTrigger className="h-11 rounded-md">
                    <div className="flex items-center gap-2">
                      <Target size={16} className="text-ink-2" />
                      <SelectValue placeholder="Select source" />
                    </div>
                  </SelectTrigger>
                  <SelectContent className="rounded-md">
                    <SelectItem value="none" className="rounded-md">
                      <span className="text-muted-foreground">No Source</span>
                    </SelectItem>
                    {leadSourceOptions.map((src) => (
                      <SelectItem key={src.id} value={src.id} className="rounded-md">
                        {src.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="zf-label-row"><Tag size={14} /> Tags</Label>
                <div className="relative">
                  <Tag size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" />
                  <Input
                    value={formData.tags}
                    onChange={(e) => setFormData({ ...formData, tags: e.target.value })}
                    placeholder="enterprise, priority, tech"
                    className="h-11 pl-10 rounded-md"
                  />
                </div>
                <p className="text-xs text-ink-2">Separate tags with commas</p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="zf-label-row"><User size={14} /> Job Title</Label>
                  <div className="relative">
                    <Briefcase size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" />
                    <Input
                      value={formData.jobTitle}
                      onChange={(e) => setFormData({ ...formData, jobTitle: e.target.value })}
                      placeholder="VP of Sales"
                      className="h-11 pl-10 rounded-md"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label className="zf-label-row"><Globe size={14} /> Website</Label>
                  <div className="relative">
                    <Globe size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" />
                    <Input
                      value={formData.website}
                      onChange={(e) => setFieldValue("website", e.target.value)}
                      placeholder="https://company.com"
                      className={cn("h-11 pl-10 rounded-md", getFieldErrorClass("website"))}
                    />
                  </div>
                  {renderFieldError("website")}
                </div>
              </div>

              <div className="space-y-2">
                <Label className="zf-label-row"><FileText size={14} /> Notes</Label>
                <Textarea
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  placeholder="Add any relevant notes about this lead..."
                  rows={3}
                  className="rounded-md resize-none"
                />
              </div>
            </TabsContent>
          </Tabs>

          <DialogFooter className={cn("zf-footer", isMobile && "sticky bottom-0 z-10 flex-row border-t pb-[max(12px,env(safe-area-inset-bottom))]")}>
            <Button type="button" variant="outline" onClick={onClose} className="zf-btn zf-btn-secondary">
              Cancel
            </Button>
            {activeTabIndex > 0 && (
              <Button type="button" variant="outline" onClick={handlePrevious} className="zf-btn zf-btn-ghost">
                Previous
              </Button>
            )}
            <Button
              type="button"
              onClick={isLastTab ? () => void submitLeadForm() : handleNext}
              disabled={saving}
              className="zf-btn zf-btn-primary"
            >
              {saving ? (
                <>
                  <RefreshCw size={16} className="mr-2 animate-spin" />
                  Saving...
                </>
              ) : !isLastTab ? (
                <>
                  Next
                  <ArrowRight size={16} className="ml-2" />
                </>
              ) : (
                <>
                  {lead ? <Check size={16} className="mr-2" /> : <Plus size={16} className="mr-2" />}
                  {lead ? "Update Lead" : "Add Lead"}
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
          </div>
          <aside className="zf-illus-panel">
            <FormIllustration variant="lead" size={230} />
            <div className="zf-illus-caption">
              <strong>Grow your pipeline</strong>
              <span>Every great roofing project starts with one new lead.</span>
            </div>
          </aside>
        </div>
      </DialogContent>
    </Dialog>
  );
};

// ============================================
// LEAD DETAILS DIALOG
// ============================================

const LeadDetailsDialog = ({
  isOpen,
  onClose,
  lead,
  onEdit,
  onStatusChange,
  canEdit,
}: {
  isOpen: boolean;
  onClose: () => void;
  lead: Lead | null;
  onEdit: () => void;
  onStatusChange: (status: Lead["status"]) => void;
  canEdit: boolean;
}) => {
  if (!lead) return null;

  const statusInfo = getStatusInfo(lead.status);
  const sourceInfo = getSourceInfo(lead.leadSourceName);
  const tempInfo = getTemperatureInfo(lead.temperature);
  const TempIcon = tempInfo.icon;
  const SourceIcon = sourceInfo.icon;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="zf-dialog sm:max-w-[880px] p-0 overflow-hidden">
        <DialogHeader className="sr-only">
          <DialogTitle>Lead details</DialogTitle>
          <DialogDescription>
            Details for {lead.firstName} {lead.lastName}
          </DialogDescription>
        </DialogHeader>
        <div className="zf-split">
          <div className="zf-split-main">
            <div className="zf-header">
              {lead.avatar ? (
                <img
                  src={lead.avatar}
                  alt={`${lead.firstName} ${lead.lastName}`}
                  className="zf-header-avatar"
                />
              ) : (
                <div className="zf-header-icon">
                  <User size={20} />
                </div>
              )}
              <div className="zf-header-text">
                <div className="zf-header-title">
                  {lead.firstName} {lead.lastName}
                </div>
                <div className="zf-header-desc">
                  {lead.jobTitle}
                  {lead.companyName ? ` · ${lead.companyName}` : ""}
                </div>
              </div>
              <div className="zf-header-badges">
                <span
                  className="zf-badge"
                  style={{ backgroundColor: tempInfo.bg, color: tempInfo.color }}
                >
                  <TempIcon size={11} />
                  {tempInfo.label}
                </span>
                <span
                  className="zf-badge"
                  style={{ backgroundColor: statusInfo.bgColor, color: statusInfo.color }}
                >
                  <span className="zf-dot" style={{ backgroundColor: "currentColor" }} />
                  {statusInfo.name}
                </span>
              </div>
            </div>

            <div className="zf-body">
              {/* Score & Value */}
              <div className="zf-stat-grid" style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
                <div className="zf-stat-tile">
                  <strong style={{ color: getScoreColor(lead.leadScore) }}>{lead.leadScore}</strong>
                  <span>Lead Score</span>
                  <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden mt-1">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${lead.leadScore}%`,
                        backgroundColor: getScoreColor(lead.leadScore),
                      }}
                    />
                  </div>
                </div>
                <div className="zf-stat-tile tone-green">
                  <strong>{formatCurrency(lead.potentialValue, lead.currency)}</strong>
                  <span>Potential Value</span>
                </div>
              </div>

              {/* Contact Information */}
              <div className="zf-detail-row">
                <span className="zf-detail-chip tone-blue">
                  <Mail size={18} />
                </span>
                <div className="zf-detail-main">
                  <p className="zf-detail-title">Email</p>
                  <p className="zf-detail-sub">
                    <a href={`mailto:${lead.email}`}>{lead.email}</a>
                  </p>
                </div>
              </div>
              <div className="zf-detail-row">
                <span className="zf-detail-chip tone-green">
                  <Phone size={18} />
                </span>
                <div className="zf-detail-main">
                  <p className="zf-detail-title">Phone</p>
                  <p className="zf-detail-sub">
                    <a href={`tel:${lead.phone}`}>{formatPhoneDisplay(lead.phone)}</a>
                  </p>
                </div>
              </div>
              <div className="zf-detail-row">
                <span className="zf-detail-chip tone-amber">
                  <MapPin size={18} />
                </span>
                <div className="zf-detail-main">
                  <p className="zf-detail-title">Location</p>
                  <p className="zf-detail-sub">{lead.location}</p>
                </div>
              </div>
              {lead.website && (
                <div className="zf-detail-row">
                  <span className="zf-detail-chip">
                    <Globe size={18} />
                  </span>
                  <div className="zf-detail-main">
                    <p className="zf-detail-title">Website</p>
                    <p className="zf-detail-sub">
                      <a href={lead.website} target="_blank" rel="noopener noreferrer">
                        {lead.website} <ExternalLink size={11} />
                      </a>
                    </p>
                  </div>
                </div>
              )}

              {/* Social Profiles */}
              {lead.socialLinks && Object.keys(lead.socialLinks).length > 0 && (
                <div className="zf-detail-row">
                  <span className="zf-detail-chip tone-cyan">
                    <Globe size={18} />
                  </span>
                  <div className="zf-detail-main">
                    <p className="zf-detail-title">Social Profiles</p>
                    <div className="flex items-center gap-2 mt-1.5">
                      {lead.socialLinks.linkedin && (
                        <a
                          href={lead.socialLinks.linkedin}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-2 bg-[#0A66C2]/10 rounded-md hover:bg-[#0A66C2]/20 transition-colors"
                        >
                          <Linkedin size={18} className="text-[#0A66C2]" />
                        </a>
                      )}
                      {lead.socialLinks.twitter && (
                        <a
                          href={lead.socialLinks.twitter}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-2 bg-[#1DA1F2]/10 rounded-md hover:bg-[#1DA1F2]/20 transition-colors"
                        >
                          <Twitter size={18} className="text-[#1DA1F2]" />
                        </a>
                      )}
                      {lead.socialLinks.facebook && (
                        <a
                          href={lead.socialLinks.facebook}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-2 bg-[#1877F2]/10 rounded-md hover:bg-[#1877F2]/20 transition-colors"
                        >
                          <Facebook size={18} className="text-[#1877F2]" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Lead Source */}
              <div className="zf-detail-row">
                <span
                  className="zf-detail-chip"
                  style={{ background: `${sourceInfo.color}1a`, color: sourceInfo.color }}
                >
                  <SourceIcon size={18} />
                </span>
                <div className="zf-detail-main">
                  <p className="zf-detail-title">Lead Source</p>
                  <p className="zf-detail-sub">{sourceInfo.name}</p>
                </div>
              </div>

              {/* Assigned To */}
              <div className="zf-detail-row">
                <span className="zf-detail-chip tone-cyan">
                  <UserCheck size={18} />
                </span>
                <div className="zf-detail-main">
                  <p className="zf-detail-title">Assigned To</p>
                  {lead.assignedTo ? (
                    <div className="zf-detail-person mt-1">
                      <Avatar className="h-6 w-6">
                        <AvatarFallback className="text-xs bg-slate-200">
                          {lead.assignedTo.split(" ").map((n: string) => n[0]).join("")}
                        </AvatarFallback>
                      </Avatar>
                      <span className="zf-detail-title">{lead.assignedTo}</span>
                    </div>
                  ) : (
                    <p className="zf-detail-sub italic">Unassigned</p>
                  )}
                </div>
              </div>

              {/* Follow-up Dates */}
              {lead.lastContact && (
                <div className="zf-detail-row">
                  <span className="zf-detail-chip tone-blue">
                    <Calendar size={18} />
                  </span>
                  <div className="zf-detail-main">
                    <p className="zf-detail-title">Last Contact</p>
                    <p className="zf-detail-sub">{formatDate(lead.lastContact)}</p>
                  </div>
                </div>
              )}
              {lead.nextFollowUp && (
                <div className="zf-detail-row">
                  <span className="zf-detail-chip">
                    <CalendarDays size={18} />
                  </span>
                  <div className="zf-detail-main">
                    <p className="zf-detail-title">Next Follow-up</p>
                    <p className="zf-detail-sub">{formatDate(lead.nextFollowUp)}</p>
                  </div>
                </div>
              )}

              {/* Tags */}
              {lead.tags && lead.tags.length > 0 && (
                <div className="zf-detail-row">
                  <span className="zf-detail-chip">
                    <Tag size={18} />
                  </span>
                  <div className="zf-detail-main">
                    <p className="zf-detail-title">Tags</p>
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {lead.tags.map((tag) => (
                        <span key={tag} className="zf-badge">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Notes */}
              {lead.notes && (
                <div className="zf-detail-note">
                  <p className="zf-detail-title">Notes</p>
                  <p className="zf-detail-sub">{lead.notes}</p>
                </div>
              )}

              {/* AI Insights Section */}
              {(() => {
                const insights = getLeadInsights(lead);
                return insights.length > 0 ? (
                  <div className="ai-insight-enter">
                    <div className="flex items-center gap-2 mb-2">
                      <Sparkles size={14} className="text-primary" />
                      <h3 className="text-sm font-semibold text-foreground">AI Insights</h3>
                      <span className="ai-tag">AI</span>
                    </div>
                    <div className="p-4 bg-primary-soft rounded-md border border-primary/15 space-y-2">
                      <div className="flex flex-wrap gap-1.5">
                        {insights.map((type) => (
                          <AiInsightBadge key={type} type={type} size="md" />
                        ))}
                      </div>
                      <p className="text-[11px] text-ink-2 leading-relaxed">
                        {lead.leadScore >= 80
                          ? `High-value lead with ${lead.leadScore}% score. Recommend prioritizing engagement.`
                          : lead.leadScore >= 50
                            ? `Moderate lead score (${lead.leadScore}%). Consider nurturing through targeted outreach.`
                            : `Lead needs attention — score at ${lead.leadScore}%. Review qualification criteria.`}
                      </p>
                    </div>
                  </div>
                ) : null;
              })()}

              {/* Activity */}
              <div className="zf-detail-row">
                <span className="zf-detail-chip tone-purple">
                  <Activity size={18} />
                </span>
                <div className="zf-detail-main">
                  <p className="zf-detail-title">Activity</p>
                  <div className="zf-detail-list">
                    <div className="zf-detail-person">
                      <span className="zf-detail-chip tone-blue" style={{ width: 28, height: 28, borderRadius: 999 }}>
                        <Plus size={13} />
                      </span>
                      <div className="zf-detail-main">
                        <p className="zf-detail-title">Lead created</p>
                        <p className="zf-detail-sub">{getRelativeTime(lead.createdAt)}</p>
                      </div>
                    </div>
                    {lead.lastContact && (
                      <div className="zf-detail-person">
                        <span className="zf-detail-chip tone-green" style={{ width: 28, height: 28, borderRadius: 999 }}>
                          <MessageSquare size={13} />
                        </span>
                        <div className="zf-detail-main">
                          <p className="zf-detail-title">Last contacted</p>
                          <p className="zf-detail-sub">{formatDate(lead.lastContact)}</p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="zf-footer">
              <div className="zf-footer-info">Created {getRelativeTime(lead.createdAt)}</div>
              <button type="button" className="zf-btn zf-btn-secondary">
                <Mail size={15} />
                Send Email
              </button>
              <button type="button" className="zf-btn zf-btn-secondary">
                <Phone size={15} />
                Call
              </button>
              {canEdit ? (
                <button type="button" className="zf-btn zf-btn-primary" onClick={onEdit}>
                  <Pencil size={15} />
                  Edit Lead
                </button>
              ) : null}
            </div>
          </div>
          <FormAside
            variant="lead"
            title="Lead at a glance"
            caption="Score, contacts and follow-ups in one place"
          />
        </div>
      </DialogContent>
    </Dialog>
  );
};

// ============================================
// SCHEDULE MEETING DIALOG (Qualified Prompt)
// ============================================

const ScheduleMeetingDialog = ({
  isOpen,
  onClose,
  lead,
  onSchedule,
  onSkip,
  mode = "qualification",
}: {
  isOpen: boolean;
  onClose: () => void;
  lead: Lead | null;
  onSchedule: (meetingData: Record<string, unknown>) => Promise<void>;
  onSkip: () => void;
  mode?: "qualification" | "followUp";
}) => {
  const [meetingType, setMeetingType] = useState<"online" | "offline">("online");
  const [meetingTitle, setMeetingTitle] = useState("");
  const [meetingDate, setMeetingDate] = useState("");
  const [meetingTime, setMeetingTime] = useState("10:00");
  const [meetingDuration, setMeetingDuration] = useState("30");
  const [meetingLocation, setMeetingLocation] = useState("");
  const [meetingLink, setMeetingLink] = useState("");
  const [meetingNotes, setMeetingNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [locSuggestions, setLocSuggestions] = useState<Array<{ description: string; placeId: string }>>([]);
  const [showLocSuggestions, setShowLocSuggestions] = useState(false);
  const locAutocompleteRef = useRef<HTMLDivElement>(null);
  const locDebounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isFollowUpMode = mode === "followUp";
  const [timeError, setTimeError] = useState("");
  const todayLocal = toLocalDateInputValue(new Date());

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

  // Reset form when dialog opens
  useEffect(() => {
    if (isOpen && lead) {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      // Skip weekends
      while (tomorrow.getDay() === 0 || tomorrow.getDay() === 6) {
        tomorrow.setDate(tomorrow.getDate() + 1);
      }
      setMeetingDate(tomorrow.toISOString().split("T")[0]);
      setMeetingTitle(`${isFollowUpMode ? "Follow-up" : "Meeting"} with ${lead.firstName} ${lead.lastName}`);
      setMeetingType("online");
      setMeetingTime("10:00");
      setMeetingDuration("30");
      setMeetingLocation("");
      setMeetingLink("");
      setMeetingNotes("");
    }
  }, [isFollowUpMode, isOpen, lead]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!meetingDate || !meetingTime || !lead) return;
    const startTime = new Date(`${meetingDate}T${meetingTime}:00`);
    if (startTime.getTime() <= Date.now()) {
      setTimeError(`Pick a time in the future for this ${isFollowUpMode ? "follow-up" : "meeting"}.`);
      return;
    }
    setTimeError("");
    setIsSubmitting(true);
    try {
      const endTime = new Date(startTime.getTime() + parseInt(meetingDuration) * 60000);

      await onSchedule({
        title: meetingTitle || `${isFollowUpMode ? "Follow-up" : "Meeting"} with ${lead.firstName} ${lead.lastName}`,
        description: `${isFollowUpMode ? "Follow-up" : "Qualification meeting"} with lead ${lead.firstName} ${lead.lastName}${lead.companyName ? ` from ${lead.companyName}` : ""}. ${meetingNotes ? `\n\nNotes: ${meetingNotes}` : ""}`,
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString(),
        eventType: "MEETING",
        category: "client",
        location: meetingType === "offline" ? meetingLocation : undefined,
        meetingLink: meetingType === "online" ? (meetingLink || "https://meet.google.com/new") : undefined,
        leadId: lead.id,
        priority: "HIGH",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!lead) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="zf-dialog zf-scope zf-md p-0 overflow-hidden">
        <div className="zf-split">
          <div className="zf-split-main">
        <div className="zf-header">
          <div className="zf-header-icon"><CalendarDays size={20} /></div>
          <DialogHeader className="zf-header-text">
            <DialogTitle className="zf-header-title">
              {isFollowUpMode ? "Schedule Follow-up" : "Schedule Meeting"}
            </DialogTitle>
            <DialogDescription className="zf-header-desc">
              {isFollowUpMode ? (
                <>
                  Schedule the next touchpoint for{" "}
                  <span className="font-semibold">{lead.firstName} {lead.lastName}</span>.
                </>
              ) : (
                <>
                  <span className="font-semibold">{lead.firstName} {lead.lastName}</span> has been qualified!
                  Schedule a meeting to move forward.
                </>
              )}
            </DialogDescription>
          </DialogHeader>
        </div>

        <form onSubmit={handleSubmit} className="zf-body space-y-5">
          {/* Meeting Type Selection */}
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
                    <Check size={16} className="text-primary" />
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
                    <Check size={16} className="text-warning" />
                  </div>
                )}
              </button>
            </div>
          </div>

          {/* Meeting Title */}
          <div>
            <Label htmlFor="meetingTitle" className="zf-label-row"><ClipboardList size={14} /> Meeting Title</Label>
            <Input
              id="meetingTitle"
              value={meetingTitle}
              onChange={(e) => setMeetingTitle(e.target.value)}
              placeholder="e.g. Discovery Call"
              className="mt-1.5 rounded-lg"
            />
          </div>

          {/* Date & Time Row */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label htmlFor="meetingDate" className="zf-label-row"><Calendar size={14} /> Date</Label>
              <Input
                id="meetingDate"
                type="date"
                value={meetingDate}
                min={todayLocal}
                onChange={(e) => { setMeetingDate(e.target.value); setTimeError(""); }}
                className="mt-1.5 rounded-lg"
                required
              />
              {timeError ? <p className="mt-1 text-xs text-destructive" role="alert">{timeError}</p> : null}
            </div>
            <div>
              <Label htmlFor="meetingTime" className="zf-label-row"><Clock size={14} /> Time</Label>
              <Input
                id="meetingTime"
                type="time"
                value={meetingTime}
                onChange={(e) => setMeetingTime(e.target.value)}
                className="mt-1.5 rounded-lg"
                required
              />
            </div>
            <div>
              <Label htmlFor="meetingDuration" className="zf-label-row"><Clock size={14} /> Duration</Label>
              <Select value={meetingDuration} onValueChange={setMeetingDuration}>
                <SelectTrigger className="mt-1.5 rounded-lg">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-lg">
                  <SelectItem value="15">15 min</SelectItem>
                  <SelectItem value="30">30 min</SelectItem>
                  <SelectItem value="45">45 min</SelectItem>
                  <SelectItem value="60">1 hour</SelectItem>
                  <SelectItem value="90">1.5 hours</SelectItem>
                  <SelectItem value="120">2 hours</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Conditional: Online → Meeting Link, Offline → Location */}
          {meetingType === "online" ? (
            <div>
              <Label htmlFor="meetingLink" className="zf-label-row"><Globe size={14} /> Meeting Link</Label>
              <div className="relative mt-1.5">
                <Video size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-primary" />
                <Input
                  id="meetingLink"
                  value={meetingLink}
                  onChange={(e) => setMeetingLink(e.target.value)}
                  placeholder="https://meet.google.com/... (auto-generated if empty)"
                  className="pl-9 rounded-lg"
                />
              </div>
            </div>
          ) : (
            <div>
              <Label htmlFor="meetingLocation" className="zf-label-row"><MapPin size={14} /> Location</Label>
              <div className="relative mt-1.5" ref={locAutocompleteRef}>
                <MapPin size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-warning z-10" />
                <Input
                  id="meetingLocation"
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
            <Label htmlFor="meetingNotes" className="zf-label-row"><FileText size={14} /> Notes (optional)</Label>
            <Textarea
              id="meetingNotes"
              value={meetingNotes}
              onChange={(e) => setMeetingNotes(e.target.value)}
              placeholder="Agenda, topics to discuss..."
              rows={2}
              className="mt-1.5 rounded-lg resize-none"
            />
          </div>

          <div className="zf-footer">
            <Button
              type="button"
              data-zf-secondary
              onClick={onSkip}
            >
              {isFollowUpMode ? "Cancel" : "Skip for now"}
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              data-zf-primary
              className="gap-2"
            >
              {isSubmitting ? (
                <RefreshCw size={16} className="animate-spin" />
              ) : meetingType === "online" ? (
                <Video size={16} />
              ) : (
                <MapPin size={16} />
              )}
              {isSubmitting ? "Scheduling..." : isFollowUpMode ? "Schedule Follow-up" : "Schedule Meeting"}
            </Button>
          </div>
        </form>
          </div>
          <aside className="zf-illus-panel">
            <FormIllustration variant="calendar" size={230} />
            <div className="zf-illus-caption">
              <strong>Book the next step</strong>
              <span>Schedule meetings and follow-ups without leaving the lead.</span>
            </div>
          </aside>
        </div>
      </DialogContent>
    </Dialog>
  );
};

// ============================================
// MAIN ALL LEADS PAGE COMPONENT
// ============================================

// Helper: map API lead response to frontend Lead type
const mapApiLead = (apiLead: LeadEntity): Lead => ({
  id: apiLead.id,
  firstName: apiLead.firstName || "",
  lastName: apiLead.lastName || "",
  email: apiLead.email || "",
  phone: apiLead.phone || "",
  companyName: (() => {
    const cn = apiLead.companyName || "";
    if (cn && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cn)) return "";
    return cn;
  })(),
  jobTitle: apiLead.jobTitle || "",
  website: apiLead.website,
  location: apiLead.location || "",
  leadSourceName: apiLead.leadSource?.name?.trim() || "other",
  status: apiLead.status,
  displayScore: (() => {
    if (apiLead.leadScore != null) return Math.min(apiLead.leadScore * 10, 100);
    let s = 20;
    if (apiLead.email) s += 10;
    if (apiLead.phone) s += 10;
    if (apiLead.companyName) s += 5;
    if (apiLead.propertyAddress) s += 10;
    if (apiLead.serviceType) s += 10;
    if (apiLead.potentialValue && Number(apiLead.potentialValue) > 0) s += 10;
    if (apiLead.temperature === "HOT") s += 15;
    else if (apiLead.temperature === "WARM") s += 5;
    if (apiLead.assignedTo) s += 5;
    return Math.min(s, 100);
  })(),
  temperature: apiLead.temperature,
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
  notes: apiLead.notes,
  lastContact: apiLead.contactedDetails?.updatedAt,
  nextFollowUp: apiLead.followUpDateTime,
  createdAt: apiLead.createdAt,
  updatedAt: apiLead.updatedAt,

  // ── Stage 1: Property Info ─────────────────────────────────────────
  propertyAddress: apiLead.propertyAddress || "",
  city: apiLead.city || "",
  state: apiLead.state || "",
  zipCode: apiLead.zipCode || "",
  propertyType: apiLead.propertyType || "",

  // ── Stage 1: Service Request ───────────────────────────────────────
  serviceType: apiLead.serviceType || "",
  isInsuranceClaim: apiLead.isInsuranceClaim || "",
  urgencyLevel: apiLead.urgencyLevel || "",
  preferredContactMethod: apiLead.preferredContactMethod || "",
  bestTimeToContact: apiLead.bestTimeToContact || "",
  issueDescription: apiLead.issueDescription || "",

  // ── Stage 2: Verification ─────────────────────────────────────────
  confirmedName: apiLead.confirmedName || false,
  confirmedPhone: apiLead.confirmedPhone || false,
  confirmedEmail: apiLead.confirmedEmail || false,
  confirmedAddress: apiLead.confirmedAddress || false,
  secondaryPhone: apiLead.secondaryPhone || "",
  spouseCoOwnerName: apiLead.spouseCoOwnerName || "",

  // ── Stage 2: Ownership ────────────────────────────────────────────
  isHomeowner: apiLead.isHomeowner || "",
  isDecisionMaker: apiLead.isDecisionMaker || "",
  ownershipType: apiLead.ownershipType || "",

  // ── Stage 2: Roof Details ─────────────────────────────────────────
  roofAge: apiLead.roofAge || "",
  currentRoofMaterial: apiLead.currentRoofMaterial || "",
  numberOfStories: apiLead.numberOfStories || "",
  knownDamageType: apiLead.knownDamageType || [],
  damageOccurrenceDate: apiLead.damageOccurrenceDate || "",
  previousRoofWork: apiLead.previousRoofWork || "",
  previousRoofWorkDetails: apiLead.previousRoofWorkDetails || "",

  // ── Stage 2: Insurance ────────────────────────────────────────────
  insuranceCompanyName: apiLead.insuranceCompanyName || "",
  hasClaimBeenFiled: apiLead.hasClaimBeenFiled || "",
  claimNumber: apiLead.claimNumber || "",
  adjusterAssigned: apiLead.adjusterAssigned || "",
  adjusterName: apiLead.adjusterName || "",
  adjusterPhone: apiLead.adjusterPhone || "",
  adjusterEmail: apiLead.adjusterEmail || "",
  adjusterMeetingDate: apiLead.adjusterMeetingDate || "",

  // ── Stage 2: Budget & Timeline ────────────────────────────────────
  budgetRange: apiLead.budgetRange || "",
  workTimeline: apiLead.workTimeline || "",
  financingNeeded: apiLead.financingNeeded || "",
  gettingOtherQuotes: apiLead.gettingOtherQuotes || "",
  numberOfOtherQuotes: apiLead.numberOfOtherQuotes || undefined,
  topPriority: apiLead.topPriority || "",

  // ── Stage 2: HOA ──────────────────────────────────────────────────
  isHOA: apiLead.isHOA || "",
  hoaRestrictions: apiLead.hoaRestrictions || "",

  // ── Stage 2: Sales Assessment ─────────────────────────────────────
  leadScore: apiLead.leadScore || undefined,
  disqualifiedReason: apiLead.disqualifiedReason || "",
  nextStep: apiLead.nextStep || "",
  followUpDateTime: apiLead.followUpDateTime || "",
  inspectionAppointmentDate: apiLead.inspectionAppointmentDate || "",
  qualificationCallNotes: apiLead.qualificationCallNotes || "",
});

const AllLeads = () => {
  const profile = useWorkspaceProfile();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const demoMode = isDemoPath(location.pathname);
  const importFileInputRef = useRef<HTMLInputElement | null>(null);
  const { isMobile, isTablet } = useIsMobile();
  const productionCanCreateLeads = useCanPerformAction("leads", "create");
  const productionCanUpdateLeads = useCanPerformAction("leads", "update");
  const productionCanDeleteLeads = useCanPerformAction("leads", "delete");
  const canCreateLeads = demoMode || productionCanCreateLeads;
  const canUpdateLeads = demoMode || productionCanUpdateLeads;
  const canDeleteLeads = demoMode || productionCanDeleteLeads;
  const productionCanImportLeads = useCanPerformAction("leads", "import");
  const productionCanExportLeads = useCanPerformAction("leads", "export");
  const canImportLeads = demoMode || productionCanImportLeads;
  const canExportLeads = demoMode || productionCanExportLeads;

  const showPermissionDenied = useCallback((description: string) => {
    toast({
      title: "Permission denied",
      description,
      variant: "destructive",
    });
  }, [toast]);

  // State
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [activeTab, setActiveTab] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSource, setSelectedSource] = useState<string>("all");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [selectedTemperature, setSelectedTemperature] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"date" | "score" | "value" | "name">("date");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [selectedLeads, setSelectedLeads] = useState<Set<string>>(new Set());
  const [employees, setEmployees] = useState<{ id: string; name: string }[]>([]);
  const [leadSources, setLeadSources] = useState<{ id: string; name: string }[]>([]);
  const [availableTags, setAvailableTags] = useState<TagOption[]>([]);
  const [emailComposerTarget, setEmailComposerTarget] = useState<{ to: string; name: string; leadId?: string } | null>(null);
  const [bulkActionLoading, setBulkActionLoading] = useState<null | "assign" | "tags" | "status" | "temperature" | "export" | "delete" | "import" | "duplicate">(null);
  const [isBulkAssignOpen, setIsBulkAssignOpen] = useState(false);
  const [bulkAssignedToId, setBulkAssignedToId] = useState("");
  const [isBulkTagsOpen, setIsBulkTagsOpen] = useState(false);
  const [bulkTagsInput, setBulkTagsInput] = useState("");

  // Dialog states
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [isDeleteAlertOpen, setIsDeleteAlertOpen] = useState(false);
  const [isMeetingDialogOpen, setIsMeetingDialogOpen] = useState(false);
  const [meetingDialogMode, setMeetingDialogMode] = useState<"qualification" | "followUp">("qualification");
  const [currentLead, setCurrentLead] = useState<Lead | null>(null);
  const [leadToDelete, setLeadToDelete] = useState<Lead | null>(null);
  const [pendingQualifiedLead, setPendingQualifiedLead] = useState<Lead | null>(null);

  // Duplicate detection states
  const [isDuplicateWarningOpen, setIsDuplicateWarningOpen] = useState(false);
  const [duplicateMatches, setDuplicateMatches] = useState<any[]>([]);
  const [pendingLeadData, setPendingLeadData] = useState<Record<string, any> | null>(null);

  // Side panel state
  const [isSidePanelOpen, setIsSidePanelOpen] = useState(false);
  const [sidePanelLead, setSidePanelLead] = useState<Lead | null>(null);
  const [isFilterDrawerOpen, setIsFilterDrawerOpen] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(
    typeof window !== "undefined" ? !window.navigator.onLine : false
  );

  const loadLeads = useCallback(async () => {
    try {
      setLoading(true);
      const response = await getLeads();
      const apiLeads = Array.isArray(response) ? response : [];
      setLeads(apiLeads.map(mapApiLead));
      setLoadError(null);
    } catch (error) {
      console.error("Failed to fetch leads:", error);
      setLoadError("Failed to load leads.");
      toast({ title: "Error", description: "Failed to load leads.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  const loadLookupData = useCallback(async () => {
    try {
      const [employeeData, leadSourceData, tagsResponse] = await Promise.all([
        getEmployees().catch(() => []),
        getLeadSources({ limit: 200 }).catch(() => []),
        api.get("/tags/all").catch(() => ({ data: { data: [] } })),
      ]);

      setEmployees(
        (Array.isArray(employeeData) ? employeeData : []).map((employee: any) => ({
          id: employee.id,
          name: `${employee.user?.firstName || ""} ${employee.user?.lastName || ""}`.trim() || employee.email || "Employee",
        }))
      );
      setLeadSources(
        (Array.isArray(leadSourceData) ? leadSourceData : []).map((source: any) => ({
          id: String(source.id),
          name: String(source.name || ""),
        }))
      );

      const tagData = tagsResponse?.data?.data || tagsResponse?.data || [];
      setAvailableTags(
        (Array.isArray(tagData) ? tagData : []).map((tag: any) => ({
          id: String(tag.id),
          name: String(tag.name || ""),
          color: typeof tag.color === "string" ? tag.color : null,
        }))
      );
    } catch (error) {
      console.error("Failed to load lead lookup data:", error);
    }
  }, []);

  useEffect(() => {
    void loadLeads();
    void loadLookupData();
  }, [loadLeads, loadLookupData]);

  useEffect(() => {
    const createLead = () => {
      if (!canCreateLeads) return;
      setCurrentLead(null);
      setIsFormOpen(true);
    };
    const filterPriority = (event: Event) => setSelectedTemperature((event as CustomEvent<string>).detail || "all");
    window.addEventListener("zodo:leads-create", createLead);
    window.addEventListener("zodo:leads-priority", filterPriority);
    return () => {
      window.removeEventListener("zodo:leads-create", createLead);
      window.removeEventListener("zodo:leads-priority", filterPriority);
    };
  }, [canCreateLeads]);

  useEffect(() => {
    const editLeadId = (location.state as { editLeadId?: string } | null)?.editLeadId;
    if (!editLeadId || leads.length === 0) {
      return;
    }

    const leadToEdit = leads.find((lead) => lead.id === editLeadId);
    if (leadToEdit) {
      setCurrentLead(leadToEdit);
      setIsFormOpen(true);
      window.history.replaceState({}, document.title);
    }
  }, [leads, location.state]);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const { handlers, pullDistance, isRefreshing } = usePullToRefresh({
    enabled: isMobile,
    onRefresh: loadLeads,
  });

  const leadDetailNavigationState = useMemo(
    () => ({
      from: `${location.pathname}${location.search}${location.hash}`,
      fromLabel: "Leads",
    }),
    [location.hash, location.pathname, location.search],
  );

  // Filtered and sorted leads
  const filteredLeads = useMemo(() => {
    let result = [...leads];

    // Filter by tab
    if (activeTab === "new") {
      result = result.filter((l) => l.status === "NEW");
    } else if (activeTab === "qualified") {
      result = result.filter((l) => l.status === "QUALIFIED");
    } else if (activeTab === "hot") {
      result = result.filter((l) => l.temperature === "HOT");
    } else if (activeTab === "won") {
      result = result.filter((l) => l.status === "WON");
    } else if (activeTab === "lost") {
      result = result.filter((l) => l.status === "LOST");
    }

    // Filter by search
    if (searchQuery) {
      result = result.filter((lead) => matchesLeadSearch(lead, searchQuery));
    }

    // Filter by source
    if (selectedSource !== "all") {
      result = result.filter((l) => l.leadSourceName === selectedSource);
    }

    // Filter by status
    if (selectedStatus !== "all") {
      result = result.filter((l) => l.status === selectedStatus);
    }

    // Filter by temperature
    if (selectedTemperature !== "all") {
      result = result.filter((l) => l.temperature === normalizeLeadTemperatureValue(selectedTemperature));
    }

    // Sort
    result.sort((a, b) => {
      let comparison = 0;
      switch (sortBy) {
        case "date":
          comparison = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
          break;
        case "score":
          comparison = (a.leadScore ?? a.displayScore ?? 0) - (b.leadScore ?? b.displayScore ?? 0);
          break;
        case "value":
          comparison = a.potentialValue - b.potentialValue;
          break;
        case "name":
          comparison = `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`);
          break;
      }
      return sortOrder === "asc" ? comparison : -comparison;
    });

    return result;
  }, [leads, activeTab, searchQuery, selectedSource, selectedStatus, selectedTemperature, sortBy, sortOrder]);

  const closeMeetingDialog = useCallback(() => {
    setIsMeetingDialogOpen(false);
    setPendingQualifiedLead(null);
    setMeetingDialogMode("qualification");
  }, []);

  const ensureTagOptionsLoaded = useCallback(async (): Promise<TagOption[]> => {
    if (availableTags.length > 0) {
      return availableTags;
    }

    const response = await api.get<unknown>("/tags/all");
    const mappedTags = extractApiArray<unknown>(response.data).map(parseTagOption);
    setAvailableTags(mappedTags);
    return mappedTags;
  }, [availableTags]);

  const parseTagNames = useCallback((input: string[] | string | undefined): string[] => {
    if (Array.isArray(input)) {
      return [...new Set(input.map((tag) => tag.trim()).filter(Boolean))];
    }

    if (typeof input !== "string") {
      return [];
    }

    return [...new Set(input.split(",").map((tag) => tag.trim()).filter(Boolean))];
  }, []);

  const resolveTagIdsByNames = useCallback(async (tagNames: string[]) => {
    const uniqueTagNames = [...new Set(tagNames.map((name) => name.trim()).filter(Boolean))];
    if (uniqueTagNames.length === 0) {
      return [];
    }

    let tagOptions = await ensureTagOptionsLoaded();
    const tagMap = new Map<string, TagOption>(tagOptions.map((tag) => [normalizeLookupKey(tag.name), tag]));
    const missingNames = uniqueTagNames.filter((name) => !tagMap.has(normalizeLookupKey(name)));

    if (missingNames.length > 0) {
      const createdTags = await Promise.all(
        missingNames.map(async (name) => {
          const response = await api.post<unknown>("/tags", { name, color: pickTagColor(name) });
          const created = parseTagOption(extractApiData(response.data));
          return { ...created, color: created.color ?? pickTagColor(name) };
        })
      );

      tagOptions = [...tagOptions, ...createdTags];
      setAvailableTags(tagOptions);
      createdTags.forEach((tag) => {
        tagMap.set(normalizeLookupKey(tag.name), tag);
      });
    }

    return uniqueTagNames
      .map((name) => tagMap.get(normalizeLookupKey(name))?.id)
      .filter((id): id is string => Boolean(id));
  }, [ensureTagOptionsLoaded]);

  const buildLeadMutationPayload = useCallback(async (data: Partial<Lead>) => {
    const apiData: Record<string, any> = {
      firstName: normalizeWhitespace(data.firstName),
      lastName: normalizeWhitespace(data.lastName),
      email: data.email ? normalizeEmailAddress(data.email) : undefined,
      phone: data.phone?.trim() || undefined,
      companyName: data.companyName?.trim() || "",
      jobTitle: data.jobTitle?.trim() || undefined,
      website: data.website && data.website.trim() ? data.website.trim() : undefined,
      location: data.location?.trim() || undefined,
      status: normalizeLeadStatusValue(String(data.status || LeadStatus.NEW)),
      temperature: normalizeLeadTemperatureValue(String(data.temperature || LeadTemperature.WARM)),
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

    const tagIds = await resolveTagIdsByNames(parseTagNames(data.tags));
    if (tagIds.length > 0 || "tags" in data) {
      apiData.tagIds = tagIds;
    }

    return apiData;
  }, [parseTagNames, resolveTagIdsByNames]);

  const syncLeadRecord = useCallback((updatedLead: Lead) => {
    setLeads((prev) => prev.map((lead) => (lead.id === updatedLead.id ? updatedLead : lead)));
    setCurrentLead((prev) => (prev?.id === updatedLead.id ? updatedLead : prev));
    setSidePanelLead((prev) => (prev?.id === updatedLead.id ? updatedLead : prev));
  }, []);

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

  const exportLeadRecords = useCallback((records: Lead[], baseFileName: string) => {
    if (records.length === 0) {
      toast({
        title: "Nothing to Export",
        description: "There are no leads matching your current selection.",
      });
      return;
    }

    const rows: Array<Array<unknown>> = [
      [
        "First Name",
        "Last Name",
        "Email",
        "Phone",
        "Company Name",
        "Job Title",
        "Location",
        "Status",
        "Temperature",
        "Potential Value",
        "Assigned To",
        "Lead Source",
        "Property Address",
        "City",
        "State",
        "Zip Code",
        "Service Type",
        "Insurance Claim",
        "Notes",
        "Tags",
      ],
      ...records.map((lead) => [
        lead.firstName,
        lead.lastName,
        lead.email,
        lead.phone,
        lead.companyName,
        lead.jobTitle,
        lead.location,
        lead.status,
        lead.temperature,
        lead.potentialValue,
        lead.assignedToName,
        getSourceInfo(lead.leadSourceName).name,
        lead.propertyAddress,
        lead.city,
        lead.state,
        lead.zipCode,
        lead.serviceType,
        lead.isInsuranceClaim,
        lead.notes,
        (lead.tags || []).join(", "),
      ]),
    ];

    downloadCsv(rows, `${baseFileName}-${localDateStamp()}.csv`);
  }, [toast]);

  // Handlers
  // Helper to build the new-fields portion of the API payload
  const buildNewFieldsPayload = (data: Partial<Lead>) => {
    const opt = (v: any) => {
      if (typeof v === "string") {
        const trimmed = v.trim();
        return trimmed ? trimmed : undefined;
      }

      return v && v !== "" ? v : undefined;
    };
    return {
      // Stage 1: Property
      propertyAddress: opt(data.propertyAddress),
      city: opt(data.city),
      state: opt(data.state),
      zipCode: data.zipCode ? normalizeCanadianPostalCode(data.zipCode) : undefined,
      propertyType: opt(data.propertyType),
      // Stage 1: Service
      serviceType: opt(data.serviceType),
      isInsuranceClaim: opt(data.isInsuranceClaim),
      urgencyLevel: opt(data.urgencyLevel),
      preferredContactMethod: opt(data.preferredContactMethod),
      bestTimeToContact: opt(data.bestTimeToContact),
      issueDescription: opt(data.issueDescription),
      // Stage 2: Verification
      confirmedName: data.confirmedName || false,
      confirmedPhone: data.confirmedPhone || false,
      confirmedEmail: data.confirmedEmail || false,
      confirmedAddress: data.confirmedAddress || false,
      secondaryPhone: opt(data.secondaryPhone),
      spouseCoOwnerName: data.spouseCoOwnerName ? normalizeWhitespace(data.spouseCoOwnerName) : undefined,
      // Stage 2: Ownership
      isHomeowner: opt(data.isHomeowner),
      isDecisionMaker: opt(data.isDecisionMaker),
      ownershipType: opt(data.ownershipType),
      // Stage 2: Roof
      roofAge: opt(data.roofAge),
      currentRoofMaterial: opt(data.currentRoofMaterial),
      numberOfStories: opt(data.numberOfStories),
      knownDamageType: data.knownDamageType?.length ? data.knownDamageType : undefined,
      damageOccurrenceDate: opt(data.damageOccurrenceDate),
      previousRoofWork: opt(data.previousRoofWork),
      previousRoofWorkDetails: opt(data.previousRoofWorkDetails),
      // Stage 2: Insurance
      insuranceCompanyName: opt(data.insuranceCompanyName),
      hasClaimBeenFiled: opt(data.hasClaimBeenFiled),
      claimNumber: opt(data.claimNumber),
      adjusterAssigned: opt(data.adjusterAssigned),
      adjusterName: data.adjusterName ? normalizeWhitespace(data.adjusterName) : undefined,
      adjusterPhone: opt(data.adjusterPhone),
      adjusterEmail: data.adjusterEmail ? normalizeEmailAddress(data.adjusterEmail) : undefined,
      adjusterMeetingDate: opt(data.adjusterMeetingDate),
      // Stage 2: Budget
      budgetRange: opt(data.budgetRange),
      workTimeline: opt(data.workTimeline),
      financingNeeded: opt(data.financingNeeded),
      gettingOtherQuotes: opt(data.gettingOtherQuotes),
      numberOfOtherQuotes: data.numberOfOtherQuotes || undefined,
      topPriority: opt(data.topPriority),
      // Stage 2: HOA
      isHOA: opt(data.isHOA),
      hoaRestrictions: opt(data.hoaRestrictions),
      // Stage 2: Assessment
      leadScore: data.leadScore || undefined,
      disqualifiedReason: opt(data.disqualifiedReason),
      nextStep: opt(data.nextStep),
      followUpDateTime: opt(data.followUpDateTime),
      inspectionAppointmentDate: opt(data.inspectionAppointmentDate),
      qualificationCallNotes: opt(data.qualificationCallNotes),
    };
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

  const handleAddLead = async (data: Partial<Lead>) => {
    if (!canCreateLeads) {
      showPermissionDenied("You no longer have permission to create leads.");
      return false;
    }

    if (demoMode) {
      const now = new Date().toISOString();
      const newLead: Lead = {
        id: `demo-lead-${Date.now()}`,
        firstName: normalizeWhitespace(data.firstName) || "New",
        lastName: normalizeWhitespace(data.lastName) || "Roofing Lead",
        email: data.email ? normalizeEmailAddress(data.email) : "",
        phone: data.phone?.trim() || "",
        companyName: data.companyName?.trim() || "",
        jobTitle: data.jobTitle?.trim() || "",
        location: data.location?.trim() || data.city?.trim() || "",
        leadSourceName: data.leadSourceName?.trim() || "other",
        status: data.status || LeadStatus.NEW,
        displayScore: data.leadScore == null ? 0 : Math.min(data.leadScore * 10, 100),
        temperature: data.temperature || LeadTemperature.WARM,
        potentialValue: data.potentialValue ?? 0,
        currency: data.currency || "CAD",
        assignedTo: data.assignedTo || "",
        assignedToName: data.assignedToName || "",
        assignedToId: data.assignedToId,
        tags: data.tags || [],
        notes: data.notes,
        createdAt: now,
        updatedAt: now,
        propertyAddress: data.propertyAddress,
        city: data.city,
        state: data.state,
        zipCode: data.zipCode,
        serviceType: data.serviceType || "",
      };
      setLeads((previous) => [newLead, ...previous]);
      demoActionCompleted("lead.created");
      toast({
        title: "Demo lead created",
        description: `${newLead.firstName} ${newLead.lastName} was added to local demo data only.`,
      });
      return true;
    }

    let apiData: Awaited<ReturnType<typeof buildLeadMutationPayload>> | null = null;

    try {
      apiData = await buildLeadMutationPayload(data);
      const responseData = await createLead(apiData);
      const newLead = mapApiLead(responseData);
      setLeads((prev) => [newLead, ...prev]);
      toast({
        title: "Lead Added",
        description: `${newLead.firstName} ${newLead.lastName} has been added to your leads.`,
      });
      return true;
    } catch (error: any) {
      if (error.response?.status === 409 && error.response?.data?.error === 'DUPLICATE_LEAD_DETECTED') {
        setDuplicateMatches(error.response.data.duplicates || []);
        setPendingLeadData(apiData);
        setIsDuplicateWarningOpen(true);
        return false;
      }
      console.error("Failed to add lead:", error);
      toast({
        title: "Error",
        description: getLeadErrorMessage(error, "Failed to add lead."),
        variant: "destructive",
      });
      return false;
    }
  };

  // Create lead anyway (skip duplicate check)
  const handleCreateAnyway = async () => {
    if (!canCreateLeads) {
      showPermissionDenied("You no longer have permission to create leads.");
      return;
    }

    if (!pendingLeadData) return;
    try {
      const responseData = await createLead({ ...pendingLeadData, skipDuplicateCheck: true });
      const newLead = mapApiLead(responseData);
      setLeads((prev) => [newLead, ...prev]);
      setIsDuplicateWarningOpen(false);
      setIsFormOpen(false);
      setCurrentLead(null);
      setPendingLeadData(null);
      setDuplicateMatches([]);
      toast({
        title: "Lead Added",
        description: `${newLead.firstName} ${newLead.lastName} has been added (duplicate check skipped).`,
      });
    } catch (error: any) {
      console.error("Failed to create lead:", error);
      toast({
        title: "Error",
        description: getLeadErrorMessage(error, "Failed to add lead."),
        variant: "destructive",
      });
    }
  };

  // Merge with an existing duplicate lead
  const handleMergeWithDuplicate = async (targetLeadId: string) => {
    if (!canCreateLeads) {
      showPermissionDenied("You no longer have permission to create leads.");
      return;
    }

    if (!pendingLeadData) return;
    try {
      // First create the lead (skip check), then merge it into the target
      const responseData = await createLead({ ...pendingLeadData, skipDuplicateCheck: true });
      const newLeadId = (responseData as any).id;
      const mergeResult = await mergeLeads(targetLeadId, newLeadId);

      // Refresh leads list
      const response = await getLeads();
      const apiLeads = Array.isArray(response) ? response : [];
      setLeads(apiLeads.map(mapApiLead));

      setIsDuplicateWarningOpen(false);
      setIsFormOpen(false);
      setCurrentLead(null);
      setPendingLeadData(null);
      setDuplicateMatches([]);
      toast({
        title: "Leads Merged",
        description: `Lead data merged into existing record. ${mergeResult.fieldsMerged?.length || 0} fields updated.`,
      });
    } catch (error: any) {
      console.error("Failed to merge leads:", error);
      toast({
        title: "Error",
        description: getLeadErrorMessage(error, "Failed to merge leads."),
        variant: "destructive",
      });
    }
  };

  const handleEditLead = async (data: Partial<Lead>) => {
    if (!canUpdateLeads) {
      showPermissionDenied("You no longer have permission to edit leads.");
      return false;
    }

    if (!currentLead) return false;
    try {
      const apiData = await buildLeadMutationPayload(data);
      const responseData = await updateLead(currentLead.id, apiData);
      const updatedLead = mapApiLead(responseData);
      syncLeadRecord(updatedLead);
      toast({
        title: "Lead Updated",
        description: "The lead has been updated successfully.",
      });
      return true;
    } catch (error: any) {
      console.error("Failed to update lead:", error);
      toast({
        title: "Error",
        description: getLeadErrorMessage(error, "Failed to update lead."),
        variant: "destructive",
      });
      return false;
    }
  };

  const handleDeleteLead = async () => {
    if (!canDeleteLeads) {
      showPermissionDenied("You no longer have permission to delete leads.");
      return;
    }

    if (!leadToDelete) return;
    try {
      await deleteLead(leadToDelete.id);
      setLeads((prev) => prev.filter((l) => l.id !== leadToDelete.id));
      setSelectedLeads((prev) => {
        const newSet = new Set(prev);
        newSet.delete(leadToDelete.id);
        return newSet;
      });
      setIsDeleteAlertOpen(false);
      setLeadToDelete(null);
      toast({
        title: "Lead Deleted",
        description: "The lead has been removed.",
        variant: "destructive",
      });
    } catch (error: any) {
      console.error("Failed to delete lead:", error);
      toast({
        title: "Error",
        description: error.response?.data?.message || "Failed to delete lead.",
        variant: "destructive",
      });
    }
  };

  const handleDuplicateLead = async (lead: Lead) => {
    if (!canCreateLeads) {
      showPermissionDenied("You no longer have permission to duplicate leads.");
      return;
    }

    try {
      setBulkActionLoading("duplicate");
      const apiData = await buildLeadMutationPayload({
        ...lead,
        firstName: lead.firstName,
        lastName: lead.lastName,
        email: lead.email,
        phone: lead.phone,
      });
      const responseData = await createLead({ ...apiData, skipDuplicateCheck: true });
      const duplicatedLead = mapApiLead(responseData);
      setLeads((prev) => [duplicatedLead, ...prev]);
      toast({
        title: "Lead Duplicated",
        description: `${lead.firstName} ${lead.lastName} was duplicated successfully.`,
      });
    } catch (error: any) {
      console.error("Failed to duplicate lead:", error);
      toast({
        title: "Error",
        description: getLeadErrorMessage(error, "Failed to duplicate lead."),
        variant: "destructive",
      });
    } finally {
      setBulkActionLoading(null);
    }
  };

  const handleStatusChange = async (lead: Lead, status: Lead["status"]) => {
    if (!canUpdateLeads) {
      showPermissionDenied("You no longer have permission to update leads.");
      return;
    }

    // Intercept QUALIFIED status → show meeting scheduling dialog
    if (status === LeadStatus.QUALIFIED && lead.status !== LeadStatus.QUALIFIED) {
      setPendingQualifiedLead(lead);
      setMeetingDialogMode("qualification");
      setIsMeetingDialogOpen(true);
      return;
    }

    const reasonResult = await askLeadStatusReason(status);
    if (!reasonResult.ok) {
      if (reasonResult.message) toast({ title: "Status not changed", description: reasonResult.message, variant: "destructive" });
      return;
    }

    try {
      await updateLeadStatus(lead.id, status, reasonResult.reason);
      setLeads((prev) =>
        prev.map((l) =>
          l.id === lead.id
            ? { ...l, status, updatedAt: new Date().toISOString() }
            : l
        )
      );
      toast({
        title: "Status Updated",
        description: `Lead status changed to ${status}.`,
      });
    } catch (error: any) {
      console.error("Failed to update status:", error);
      toast({
        title: "Error",
        description: error.response?.data?.message || "Failed to update status.",
        variant: "destructive",
      });
    }
  };

  const handleArchiveLead = useCallback((lead: Lead) => {
    void handleStatusChange(lead, LeadStatus.LOST);
  }, [handleStatusChange]);

  // Handle meeting scheduled after QUALIFIED prompt
  const handleMeetingSchedule = async (meetingData: Record<string, unknown>) => {
    if (!canUpdateLeads) {
      showPermissionDenied("You no longer have permission to update leads.");
      return;
    }

    if (!pendingQualifiedLead) return;
    try {
      if (meetingDialogMode === "followUp") {
        await createCalendarEvent(meetingData);
        const responseData = await updateLead(pendingQualifiedLead.id, {
          followUpDateTime: String(meetingData.startTime || ""),
          nextStep: pendingQualifiedLead.nextStep || "Follow-up scheduled",
        } as any);
        const updatedLead = mapApiLead(responseData);
        syncLeadRecord(updatedLead);
        toast({
          title: "Follow-up Scheduled",
          description: `Follow-up scheduled for ${pendingQualifiedLead.firstName} ${pendingQualifiedLead.lastName}.`,
        });
        closeMeetingDialog();
        return;
      }

      const responseData = await updateLeadStatus(pendingQualifiedLead.id, "QUALIFIED");
      syncLeadRecord(mapApiLead(responseData));

      await createCalendarEvent(meetingData);

      toast({
        title: "🎉 Lead Qualified & Meeting Scheduled!",
        description: `Meeting scheduled with ${pendingQualifiedLead.firstName} ${pendingQualifiedLead.lastName}.`,
      });
      closeMeetingDialog();
    } catch (error: any) {
      console.error("Failed to schedule meeting:", error);
      toast({
        title: "Error",
        description: error.response?.data?.message || "Failed to schedule meeting.",
        variant: "destructive",
      });
    }
  };

  // Handle skip meeting (still qualify the lead)
  const handleSkipMeeting = async () => {
    if (!canUpdateLeads) {
      showPermissionDenied("You no longer have permission to update leads.");
      return;
    }

    if (!pendingQualifiedLead) return;
    if (meetingDialogMode === "followUp") {
      closeMeetingDialog();
      return;
    }

    try {
      const responseData = await updateLeadStatus(pendingQualifiedLead.id, "QUALIFIED");
      syncLeadRecord(mapApiLead(responseData));
      toast({
        title: "Status Updated",
        description: `Lead marked as qualified (no meeting scheduled).`,
      });
    } catch (error: any) {
      console.error("Failed to update status:", error);
      toast({
        title: "Error",
        description: error.response?.data?.message || "Failed to update status.",
        variant: "destructive",
      });
    }
    closeMeetingDialog();
  };

  const toggleSelectAll = () => {
    if (selectedLeads.size === filteredLeads.length) {
      setSelectedLeads(new Set());
    } else {
      setSelectedLeads(new Set(filteredLeads.map((l) => l.id)));
    }
  };

  const toggleSelectLead = (id: string) => {
    setSelectedLeads((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(id)) {
        newSet.delete(id);
      } else {
        newSet.add(id);
      }
      return newSet;
    });
  };

  const handleScheduleFollowUp = useCallback((lead: Lead) => {
    setPendingQualifiedLead(lead);
    setMeetingDialogMode("followUp");
    setIsMeetingDialogOpen(true);
  }, []);

  const handleBulkEmail = useCallback(() => {
    const recipients = leads.filter((lead) => selectedLeads.has(lead.id) && lead.email);
    if (recipients.length === 0) {
      toast({
        title: "No Recipients",
        description: "Select at least one lead with an email address.",
        variant: "destructive",
      });
      return;
    }

    setEmailComposerTarget({
      to: recipients.map((lead) => lead.email).join(", "),
      name: recipients.length === 1
        ? `${recipients[0].firstName} ${recipients[0].lastName}`.trim() || recipients[0].email
        : `${recipients.length} leads`,
    });
  }, [leads, selectedLeads, toast]);

  const handleBulkAssign = useCallback(async () => {
    if (!canUpdateLeads) {
      showPermissionDenied("You no longer have permission to update leads.");
      return;
    }

    if (!bulkAssignedToId) {
      toast({
        title: "Assignee Required",
        description: "Choose who these leads should be assigned to.",
        variant: "destructive",
      });
      return;
    }

    const leadIds = Array.from(selectedLeads);
    if (leadIds.length === 0) {
      return;
    }

    try {
      setBulkActionLoading("assign");
      await api.post("/leads/bulk/assign", { leadIds, assignedToId: bulkAssignedToId });
      const assigneeName = employees.find((employee) => employee.id === bulkAssignedToId)?.name || "Assigned";
      setLeads((prev) =>
        prev.map((lead) =>
          selectedLeads.has(lead.id)
            ? { ...lead, assignedToId: bulkAssignedToId, assignedTo: assigneeName, assignedToName: assigneeName }
            : lead
        )
      );
      setSelectedLeads(new Set());
      setBulkAssignedToId("");
      setIsBulkAssignOpen(false);
      toast({
        title: "Leads Assigned",
        description: `${leadIds.length} lead(s) assigned to ${assigneeName}.`,
      });
    } catch (error: any) {
      console.error("Failed to bulk assign leads:", error);
      toast({
        title: "Error",
        description: getLeadErrorMessage(error, "Failed to assign selected leads."),
        variant: "destructive",
      });
    } finally {
      setBulkActionLoading(null);
    }
  }, [bulkAssignedToId, canUpdateLeads, employees, selectedLeads, showPermissionDenied, toast]);

  const handleBulkStatusUpdate = useCallback(async (status: Lead["status"]) => {
    if (!canUpdateLeads) {
      showPermissionDenied("You no longer have permission to update leads.");
      return;
    }

    const leadIds = Array.from(selectedLeads);
    if (leadIds.length === 0) {
      return;
    }

    const reasonResult = await askLeadStatusReason(status);
    if (!reasonResult.ok || reasonResult.reason?.reactivateAt) {
      const message = reasonResult.ok
        ? "Set a follow-up date on each lead from its status menu."
        : reasonResult.message;
      if (message) toast({ title: "Status not changed", description: message, variant: "destructive" });
      return;
    }

    try {
      setBulkActionLoading("status");
      await api.post("/leads/bulk/status", { leadIds, status, closureReason: reasonResult.reason?.closureReason });
      setLeads((prev) =>
        prev.map((lead) =>
          selectedLeads.has(lead.id)
            ? { ...lead, status, updatedAt: new Date().toISOString() }
            : lead
        )
      );
      setSelectedLeads(new Set());
      toast({
        title: "Status Updated",
        description: `${leadIds.length} lead(s) updated successfully.`,
      });
    } catch (error: any) {
      console.error("Failed to bulk update lead status:", error);
      toast({
        title: "Error",
        description: getLeadErrorMessage(error, "Failed to update selected lead statuses."),
        variant: "destructive",
      });
    } finally {
      setBulkActionLoading(null);
    }
  }, [canUpdateLeads, selectedLeads, showPermissionDenied, toast]);

  const handleBulkTemperatureUpdate = useCallback(async (temperature: Lead["temperature"]) => {
    if (!canUpdateLeads) {
      showPermissionDenied("You no longer have permission to update leads.");
      return;
    }

    const leadIds = Array.from(selectedLeads);
    if (leadIds.length === 0) {
      return;
    }

    try {
      setBulkActionLoading("temperature");
      const results = await Promise.allSettled(
        leadIds.map((leadId) => updateLead(leadId, { temperature } as any))
      );
      const successfulLeadIds = leadIds.filter((_, index) => results[index]?.status === "fulfilled");

      if (successfulLeadIds.length > 0) {
        setLeads((prev) =>
          prev.map((lead) =>
            successfulLeadIds.includes(lead.id)
              ? { ...lead, temperature, updatedAt: new Date().toISOString() }
              : lead
          )
        );
        setSelectedLeads(new Set());
      }

      toast({
        title: successfulLeadIds.length === leadIds.length ? "Temperature Updated" : "Temperature Partially Updated",
        description:
          successfulLeadIds.length === leadIds.length
            ? `${successfulLeadIds.length} lead(s) updated successfully.`
            : `${successfulLeadIds.length} of ${leadIds.length} lead(s) were updated.`,
        variant: successfulLeadIds.length === leadIds.length ? "default" : "destructive",
      });
    } catch (error: any) {
      console.error("Failed to bulk update lead temperature:", error);
      toast({
        title: "Error",
        description: getLeadErrorMessage(error, "Failed to update selected lead temperatures."),
        variant: "destructive",
      });
    } finally {
      setBulkActionLoading(null);
    }
  }, [canUpdateLeads, selectedLeads, showPermissionDenied, toast]);

  const handleBulkAddTags = useCallback(async () => {
    if (!canUpdateLeads) {
      showPermissionDenied("You no longer have permission to update leads.");
      return;
    }

    const leadIds = Array.from(selectedLeads);
    const inputTagNames = parseTagNames(bulkTagsInput);

    if (leadIds.length === 0) {
      return;
    }

    if (inputTagNames.length === 0) {
      toast({
        title: "Tags Required",
        description: "Enter at least one tag to add to the selected leads.",
        variant: "destructive",
      });
      return;
    }

    try {
      setBulkActionLoading("tags");
      await resolveTagIdsByNames(inputTagNames);
      const tagResponse = await api.get("/tags/all");
      const tagOptions = (tagResponse.data?.data || tagResponse.data || []).map((tag: any) => ({
        id: String(tag.id),
        name: String(tag.name || ""),
      }));
      const tagMap = new Map(tagOptions.map((tag) => [normalizeLookupKey(tag.name), tag.id]));
      const selectedLeadRecords = leads.filter((lead) => selectedLeads.has(lead.id));

      const results = await Promise.allSettled(
        selectedLeadRecords.map(async (lead) => {
          const mergedTagNames = [...new Set([...(lead.tags || []), ...inputTagNames])];
          const tagIds = mergedTagNames
            .map((name) => tagMap.get(normalizeLookupKey(name)))
            .filter((id): id is string => Boolean(id));
          await updateLead(lead.id, { tagIds } as any);
          return { leadId: lead.id, tags: mergedTagNames };
        })
      );

      const successfulUpdates = results
        .filter((result): result is PromiseFulfilledResult<{ leadId: string; tags: string[] }> => result.status === "fulfilled")
        .map((result) => result.value);

      if (successfulUpdates.length > 0) {
        const updateMap = new Map(successfulUpdates.map((result) => [result.leadId, result.tags]));
        setLeads((prev) =>
          prev.map((lead) =>
            updateMap.has(lead.id)
              ? { ...lead, tags: updateMap.get(lead.id) }
              : lead
          )
        );
      }

      setSelectedLeads(new Set());
      setBulkTagsInput("");
      setIsBulkTagsOpen(false);
      toast({
        title: successfulUpdates.length === selectedLeadRecords.length ? "Tags Added" : "Tags Partially Added",
        description:
          successfulUpdates.length === selectedLeadRecords.length
            ? `${successfulUpdates.length} lead(s) updated with the new tags.`
            : `${successfulUpdates.length} of ${selectedLeadRecords.length} lead(s) were updated.`,
        variant: successfulUpdates.length === selectedLeadRecords.length ? "default" : "destructive",
      });
    } catch (error: any) {
      console.error("Failed to bulk add tags:", error);
      toast({
        title: "Error",
        description: getLeadErrorMessage(error, "Failed to add tags to selected leads."),
        variant: "destructive",
      });
    } finally {
      setBulkActionLoading(null);
    }
  }, [bulkTagsInput, canUpdateLeads, ensureTagOptionsLoaded, leads, parseTagNames, resolveTagIdsByNames, selectedLeads, showPermissionDenied, toast]);

  const handleBulkExport = useCallback(() => {
    const selectedLeadRecords = leads.filter((lead) => selectedLeads.has(lead.id));
    exportLeadRecords(selectedLeadRecords, "selected-leads");
  }, [exportLeadRecords, leads, selectedLeads]);

  const handleBulkDelete = useCallback(async () => {
    if (!canDeleteLeads) {
      showPermissionDenied("You no longer have permission to delete leads.");
      return;
    }

    const leadIds = Array.from(selectedLeads);
    if (leadIds.length === 0) {
      return;
    }

    if (!window.confirm(`Delete ${leadIds.length} selected lead(s)? This cannot be undone.`)) {
      return;
    }

    try {
      setBulkActionLoading("delete");
      const results = await Promise.allSettled(leadIds.map((leadId) => deleteLead(leadId)));
      const successfulLeadIds = leadIds.filter((_, index) => results[index]?.status === "fulfilled");

      if (successfulLeadIds.length > 0) {
        setLeads((prev) => prev.filter((lead) => !successfulLeadIds.includes(lead.id)));
        setSelectedLeads(new Set());
      }

      toast({
        title: successfulLeadIds.length === leadIds.length ? "Leads Deleted" : "Leads Partially Deleted",
        description:
          successfulLeadIds.length === leadIds.length
            ? `${successfulLeadIds.length} lead(s) removed.`
            : `${successfulLeadIds.length} of ${leadIds.length} lead(s) were removed.`,
        variant: successfulLeadIds.length === leadIds.length ? "destructive" : "destructive",
      });
    } catch (error: any) {
      console.error("Failed to bulk delete leads:", error);
      toast({
        title: "Error",
        description: getLeadErrorMessage(error, "Failed to delete selected leads."),
        variant: "destructive",
      });
    } finally {
      setBulkActionLoading(null);
    }
  }, [canDeleteLeads, selectedLeads, showPermissionDenied, toast]);

  const handleImportLeads = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!canImportLeads) {
      showPermissionDenied("You no longer have permission to import leads.");
      return;
    }

    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) {
      return;
    }

    try {
      setBulkActionLoading("import");
      const content = await file.text();
      let importedRows: Record<string, string>[] = [];

      if (file.name.toLowerCase().endsWith(".json")) {
        const parsed = JSON.parse(content);
        importedRows = (Array.isArray(parsed) ? parsed as Record<string, unknown>[] : []).map((item) =>
          Object.fromEntries(Object.entries(item || {}).map(([key, value]) => [canonicalImportKey(key), value == null ? "" : String(value)]))
        );
      } else {
        const csvRows = parseCsvText(content);
        if (csvRows.length < 2) {
          throw new Error("The selected CSV file is empty.");
        }

        const [rawHeaders, ...dataRows] = csvRows;
        const headers = rawHeaders.map((header) => canonicalImportKey(header));
        importedRows = dataRows.map((row) =>
          headers.reduce<Record<string, string>>((accumulator, header, index) => {
            accumulator[header] = row[index] || "";
            return accumulator;
          }, {})
        );
      }

      const employeeMap = new Map(
        employees.flatMap((employee) => [
          [normalizeLookupKey(employee.name), employee.id],
          [normalizeLookupKey(employee.id), employee.id],
        ])
      );
      const leadSourceMap = new Map(
        leadSources.flatMap((source) => [
          [normalizeLookupKey(source.name), source.id],
          [normalizeLookupKey(source.id), source.id],
        ])
      );

      const parsedLeads = importedRows.map((row, index) => {
        const firstName = row["firstname"] || "";
        const lastName = row["lastname"] || "";
        if (!firstName.trim() || !lastName.trim()) {
          throw new Error(`Row ${index + 2}: first name and last name are required.`);
        }

        const rawTags = row["tags"] || "";
        const parsedTagNames = rawTags
          .split(",")
          .map((tag) => tag.trim())
          .filter(Boolean);

        return {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email: (row["email"] || "").trim() || undefined,
          phone: (row["phone"] || "").trim() || undefined,
          companyName: (row["companyname"] || row["company"] || "").trim(),
          jobTitle: (row["jobtitle"] || "").trim() || undefined,
          location: (row["location"] || "").trim() || undefined,
          status: normalizeLeadStatusValue(row["status"]),
          temperature: normalizeLeadTemperatureValue(row["temperature"]),
          potentialValue: Number((row["potentialvalue"] || row["value"] || "0").replace(/[^0-9.-]/g, "")) || 0,
          assignedToId: employeeMap.get(normalizeLookupKey(row["assignedto"] || row["assignedtoid"] || "")) || undefined,
          leadSourceId: leadSourceMap.get(normalizeLookupKey(row["leadsource"] || row["source"] || row["leadsourceid"] || "")) || undefined,
          propertyAddress: (row["propertyaddress"] || "").trim() || undefined,
          city: (row["city"] || "").trim() || undefined,
          state: (row["state"] || "").trim() || undefined,
          zipCode: (row["zipcode"] || row["postalcode"] || "").trim() || undefined,
          serviceType: (row["servicetype"] || "").trim() || undefined,
          isInsuranceClaim: (row["insuranceclaim"] || row["isinsuranceclaim"] || "").trim() || undefined,
          notes: (row["notes"] || "").trim() || undefined,
          tagNames: parsedTagNames,
        };
      });

      const uniqueImportTagNames = [...new Set(parsedLeads.flatMap((lead) => lead.tagNames))];
      await resolveTagIdsByNames(uniqueImportTagNames);
      const tagResponse = await api.get("/tags/all");
      const tagOptions = (tagResponse.data?.data || tagResponse.data || []).map((tag: any) => ({
        id: String(tag.id),
        name: String(tag.name || ""),
      }));
      const tagMap = new Map(tagOptions.map((tag) => [normalizeLookupKey(tag.name), tag.id]));

      const payload = parsedLeads.map((lead) => ({
        firstName: lead.firstName,
        lastName: lead.lastName,
        email: lead.email,
        phone: lead.phone,
        companyName: lead.companyName,
        jobTitle: lead.jobTitle,
        location: lead.location,
        status: lead.status,
        temperature: lead.temperature,
        potentialValue: lead.potentialValue,
        assignedToId: lead.assignedToId,
        leadSourceId: lead.leadSourceId,
        propertyAddress: lead.propertyAddress,
        city: lead.city,
        state: lead.state,
        zipCode: lead.zipCode,
        serviceType: lead.serviceType,
        isInsuranceClaim: lead.isInsuranceClaim,
        notes: lead.notes,
        tagIds: lead.tagNames
          .map((tagName) => tagMap.get(normalizeLookupKey(tagName)))
          .filter((id): id is string => Boolean(id)),
      }));

      const response = await api.post("/leads/import", { leads: payload });
      const result = response.data?.data || response.data || {};
      await loadLeads();

      toast({
        title: "Import Completed",
        description: `${result.imported ?? payload.length} imported, ${result.failed || 0} failed, ${result.duplicates || 0} duplicates handled.${
          result.failed && Array.isArray(result.errors) && result.errors.length ? ` ${result.errors.slice(0, 3).join(" ")}` : ""
        }`,
        variant: result.failed ? "destructive" : undefined,
      });
    } catch (error: any) {
      console.error("Failed to import leads:", error);
      toast({
        title: "Import Failed",
        description: getLeadErrorMessage(error, "Failed to import leads from the selected file."),
        variant: "destructive",
      });
    } finally {
      setBulkActionLoading(null);
    }
  }, [canImportLeads, employees, ensureTagOptionsLoaded, leadSources, loadLeads, resolveTagIdsByNames, showPermissionDenied, toast]);

  // Stats calculations
  const newCount = leads.filter((l) => l.status === "NEW").length;
  const qualifiedCount = leads.filter((l) => l.status === "QUALIFIED").length;
  const hotCount = leads.filter((l) => l.temperature === "HOT").length;
  const wonCount = leads.filter((l) => l.status === "WON").length;
  const lostCount = leads.filter((l) => l.status === "LOST").length;
  const totalValue = leads.reduce((acc, l) => acc + l.potentialValue, 0);
  const leadSourceCounts = Object.entries(
    leads.reduce<Record<string, number>>((summary, lead) => {
      const source = lead.leadSourceName || "other";
      summary[source] = (summary[source] || 0) + 1;
      return summary;
    }, {})
  ).sort(([, left], [, right]) => right - left);
  const leadSourceSummary = leadSourceCounts.slice(0, 4);
  const sourceChart = leadSourceSummary.map(([source, count]) => ({ label: getSourceInfo(source).name, count }));
  const otherSourceCount = leadSourceCounts.slice(4).reduce((sum, [, count]) => sum + count, 0);
  if (otherSourceCount) sourceChart.push({ label: "Other", count: otherSourceCount });
  const wonRate = leads.length ? Math.round((wonCount / leads.length) * 100) : 0;
  const openCount = Math.max(0, leads.length - wonCount - lostCount);
  const activityDays = Array.from({ length: 7 }, (_, index) => {
    const day = new Date();
    day.setHours(0, 0, 0, 0);
    day.setDate(day.getDate() - 6 + index);
    const nextDay = new Date(day);
    nextDay.setDate(day.getDate() + 1);
    return { label: day.toLocaleDateString(undefined, { weekday: "short" }), count: leads.filter((lead) => {
      const created = new Date(lead.createdAt);
      return created >= day && created < nextDay;
    }).length };
  });
  const recentLeads = [...leads].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 3);
  const monthlyBuckets = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(1);
    date.setMonth(date.getMonth() - 6 + index);
    return { year: date.getFullYear(), month: date.getMonth() };
  });
  const monthlySeries = (matches: (lead: Lead) => boolean, amount = false) => monthlyBuckets.map(({ year, month }) =>
    leads.filter((lead) => {
      const created = new Date(lead.createdAt);
      return created.getFullYear() === year && created.getMonth() === month && matches(lead);
    }).reduce((sum, lead) => sum + (amount ? lead.potentialValue : 1), 0)
  );
  const hasActiveFilters =
    Boolean(searchQuery) ||
    selectedSource !== "all" ||
    selectedStatus !== "all" ||
    selectedTemperature !== "all";

  const clearLeadFilters = () => {
    setSearchQuery("");
    setSelectedSource("all");
    setSelectedStatus("all");
    setSelectedTemperature("all");
  };
  const openNewLead = () => {
    setCurrentLead(null);
    setIsFormOpen(true);
  };
  const openLeadPanel = (lead: Lead) => {
    setSidePanelLead(lead);
    setIsSidePanelOpen(true);
  };
  const leadActionProps = (lead: Lead): LeadActionProps => ({
    lead,
    isSelected: selectedLeads.has(lead.id),
    onSelect: () => toggleSelectLead(lead.id),
    onView: () => openLeadPanel(lead),
    onEdit: () => {
      setCurrentLead(lead);
      setIsFormOpen(true);
    },
    onDelete: () => {
      setLeadToDelete(lead);
      setIsDeleteAlertOpen(true);
    },
    onEmail: () => openLeadEmailComposer(lead),
    onCall: () => handleCallLead(lead),
    onStatusChange: (status: Lead["status"]) => handleStatusChange(lead, status),
    canCreate: canCreateLeads,
    canUpdate: canUpdateLeads,
    canDelete: canDeleteLeads,
  });
  const quickTabs = [
    { value: "all", label: "All Leads", short: "All", count: leads.length, icon: "target" },
    { value: "new", label: "New", short: "New", count: newCount, icon: "sparkle" },
    { value: "qualified", label: "Qualified", short: "Qualified", count: qualifiedCount, icon: "star" },
    { value: "hot", label: "Hot", short: "Hot", count: hotCount, icon: "bolt" },
    { value: "won", label: "Won", short: "Won", count: wonCount, icon: "trophy" },
    { value: "lost", label: "Lost", short: "Lost", count: lostCount, icon: "close" },
  ];
  const allSelected = selectedLeads.size === filteredLeads.length && filteredLeads.length > 0;
  const someSelected = selectedLeads.size > 0 && !allSelected;
  const sourceDonut = sourceChart.map(({ label, count }) => ({ name: label, v: count }));
  const conversionColors = ["var(--green)", "var(--blue)", "var(--red)"];
  const conversionDonut = [
    { name: "Won", v: wonCount },
    { name: "Open", v: openCount },
    { name: "Lost", v: lostCount },
  ];
  const sortOptions = [
    { value: "date", label: "Date Added", icon: "calendar" },
    { value: "score", label: "Lead Score", icon: "target" },
    { value: "value", label: "Value", icon: "dollar" },
    { value: "name", label: "Name", icon: "user" },
  ];
  // Every source the company actually has (Google Ads, Partner, custom ...) plus any
  // source already on a lead, not just the built-in icon list.
  const sourceFilterKeys = Array.from(new Set([
    ...leadSources.map((source) => source.name?.trim()).filter(Boolean),
    ...leads.map((lead) => lead.leadSourceName).filter(Boolean),
  ])).sort();
  const sourceOptions = [
    { value: "all", label: "All Sources", icon: "globe" },
    ...sourceFilterKeys.map((key) => ({ value: key, label: getSourceInfo(key).name })),
  ];
  const statusOptions = [{ value: "all", label: "All Statuses", icon: "tag" }, ...leadStatuses.map((status) => ({ value: status.id, label: status.name }))];
  const temperatureOptions = [
    { value: "all", label: "All Temperatures", icon: "bolt" },
    { value: "hot", label: "Hot" },
    { value: "warm", label: "Warm" },
    { value: "cold", label: "Cold" },
  ];
  const activeChips: Array<{ key: string; label: string; clear: () => void }> = [
    searchQuery ? { key: "q", label: `“${searchQuery}”`, clear: () => setSearchQuery("") } : null,
    selectedSource !== "all" ? { key: "source", label: `Source: ${getSourceInfo(selectedSource).name}`, clear: () => setSelectedSource("all") } : null,
    selectedStatus !== "all" ? { key: "status", label: `Status: ${leadStatuses.find((s) => s.id === selectedStatus)?.name}`, clear: () => setSelectedStatus("all") } : null,
    selectedTemperature !== "all"
      ? { key: "temp", label: `Temp: ${selectedTemperature.charAt(0).toUpperCase() + selectedTemperature.slice(1)}`, clear: () => setSelectedTemperature("all") }
      : null,
  ].filter(Boolean) as Array<{ key: string; label: string; clear: () => void }>;
  const aiMessage =
    hotCount > 0
      ? `${hotCount} hot lead${hotCount > 1 ? "s" : ""} waiting on follow-up — work these first today.`
      : qualifiedCount > 0
        ? `${qualifiedCount} qualified lead${qualifiedCount > 1 ? "s" : ""} ready to be converted into deals.`
        : leads.length === 0
          ? "Add your first lead to unlock AI pipeline insights."
          : "Your pipeline looks balanced today.";

  let leadBody: React.ReactNode;
  if (loading) {
    leadBody = <TplLoading rows={isMobile ? 4 : 5} />;
  } else if (loadError) {
    leadBody = <TplError title="Couldn’t load leads" body={loadError} onRetry={() => void loadLeads()} />;
  } else if (isMobile) {
    leadBody = filteredLeads.length ? (
      <div className="lp-stack" style={{ gap: 12 }}>
        <p className="lp-muted" style={{ marginTop: 0 }}>
          Swipe right to qualify, swipe left to archive, long press to multi-select.
        </p>
        {filteredLeads.map((lead) => (
          <MobileLeadCard
            key={lead.id}
            lead={lead}
            isSelected={selectedLeads.has(lead.id)}
            onSelect={() => toggleSelectLead(lead.id)}
            onOpen={() => openLeadPanel(lead)}
            onQualify={() => handleStatusChange(lead, LeadStatus.QUALIFIED)}
            onArchive={() => handleArchiveLead(lead)}
            canUpdate={canUpdateLeads}
          />
        ))}
      </div>
    ) : (
      <Empty
        icon="target"
        title={hasActiveFilters ? "No matching leads" : "No leads yet"}
        body={hasActiveFilters ? "Try clearing a filter or changing your search." : "Add your first lead to start building the pipeline."}
        action={
          hasActiveFilters ? (
            <button type="button" className="btn sm soft" onClick={clearLeadFilters}>
              Clear Filters
            </button>
          ) : null
        }
      />
    );
  } else if (viewMode === "list") {
    leadBody = (
      <div className="table-wrap rv" style={{ "--i": 2 } as React.CSSProperties}>
        <table className="table ct-table" data-testid="demo-leads-table">
          <thead>
            <tr>
              <th className="th-check">
                <TCheckbox checked={allSelected} mixed={someSelected} onChange={toggleSelectAll} label="Select all leads" />
              </th>
              <th>Lead</th>
              <th className="hide-sm lp-hide-lg">Company</th>
              <th className="hide-md">Phone</th>
              <th className="hide-md">Property</th>
              <th>Status</th>
              <th className="hide-sm">Score</th>
              <th className="num">Value</th>
              <th className="hide-md">Assigned To</th>
              <th className="hide-md lp-hide-lg">Created</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody key={`${activeTab}-${sortBy}-${sortOrder}`}>
            {filteredLeads.map((lead, index) => (
              <LeadRow
                key={lead.id}
                index={index}
                {...leadActionProps(lead)}
                onDuplicate={() => void handleDuplicateLead(lead)}
                onScheduleFollowUp={() => handleScheduleFollowUp(lead)}
              />
            ))}
          </tbody>
        </table>
        {filteredLeads.length === 0 ? (
          <Empty
            icon="target"
            title="No leads found"
            body="Try adjusting your filters"
            action={
              hasActiveFilters ? (
                <button type="button" className="btn sm soft" onClick={clearLeadFilters}>
                  Clear Filters
                </button>
              ) : null
            }
          />
        ) : null}
      </div>
    );
  } else {
    leadBody = filteredLeads.length ? (
      <div className="co-grid">
        {filteredLeads.map((lead, index) => (
          <LeadCard key={lead.id} index={index} {...leadActionProps(lead)} />
        ))}
      </div>
    ) : (
      <Empty
        icon="target"
        title="No leads found"
        body="Try adjusting your filters"
        action={
          hasActiveFilters ? (
            <button type="button" className="btn sm soft" onClick={clearLeadFilters}>
              Clear Filters
            </button>
          ) : null
        }
      />
    );
  }

  return (
    <TplPage root="lp-page all-leads-page" testId="all-leads-page" {...(isMobile ? handlers : {})}>
      <PullToRefreshIndicator pullDistance={pullDistance} isRefreshing={isRefreshing} />

      <PageHead title="All Leads" eyebrow="Leads" sub="Manage your leads and grow your business">
        <CoachMark label="About capturing leads">Save contact details and the request before assigning follow-up work. Converting a qualified lead is a separate confirmed action.</CoachMark>
        {canImportLeads ? (
          <button
            type="button"
            className="btn outline lp-hide-sm"
            onClick={() => importFileInputRef.current?.click()}
            disabled={bulkActionLoading === "import"}
            aria-label="Import Leads"
          >
            <TplIcon name="upload" size={17} /> Import
          </button>
        ) : null}
        {canExportLeads ? (
          <button
            type="button"
            className="btn outline lp-hide-sm"
            onClick={() => exportLeadRecords(filteredLeads, "leads")}
            disabled={bulkActionLoading === "export"}
            aria-label="Export Leads"
          >
            <TplIcon name="download" size={17} /> Export CSV
          </button>
        ) : null}
        {/* The workspace header owns the desktop "Add Lead" action; this one shows on mobile only. */}
        {canCreateLeads ? (
          <button type="button" className="btn accent lp-add-mobile" data-testid="demo-create-lead-toolbar" onClick={openNewLead}>
            <TplIcon name="userPlus" size={17} />
            <span className="lp-hide-sm">Add lead</span>
            <span className="lp-show-sm">Add</span>
          </button>
        ) : null}
      </PageHead>

      {isOffline ? <TplNotice>You’re offline. Showing the latest cached leads until the connection comes back.</TplNotice> : null}

      {/* Stats Cards */}
      <KpiRow
        className="all-leads-stats"
        cards={[
          { id: "total", label: "Total Leads", icon: "target", value: leads.length, note: "Created by month", color: "var(--accent)", spark: monthlySeries(() => true), onClick: () => setActiveTab("all") },
          { id: "hot", label: "Hot Leads", icon: "bolt", value: hotCount, note: "Created by month", color: "var(--red)", bars: monthlySeries((lead) => lead.temperature === "HOT"), onClick: () => setActiveTab("hot") },
          { id: "qualified", label: "Qualified", icon: "star", value: qualifiedCount, note: "Created by month", color: "var(--amber)", spark: monthlySeries((lead) => lead.status === "QUALIFIED"), onClick: () => setActiveTab("qualified") },
          { id: "won", label: "Won Deals", icon: "trophy", value: wonCount, note: "Created by month", color: "var(--green)", bars: monthlySeries((lead) => lead.status === "WON"), ring: leads.length ? wonCount / leads.length : 0, onClick: () => setActiveTab("won") },
          { id: "value", label: "Total Value", icon: "dollar", value: totalValue, fmt: (n) => formatCurrency(n), note: "Potential value by month", color: "var(--teal)", spark: monthlySeries(() => true, true) },
        ]}
      />

      <div className="lp-split">
        <aside className="lp-rail" aria-label="Lead filters and source summary">
          <Card className="lp-ai" d={120}>
            <CardHead title="AI Lead Intelligence" sub="Where to focus today">
              <Chip tone="accent">AI</Chip>
            </CardHead>
            <p className="lp-ai-text">
              <TplIcon name="sparkle" size={16} />
              <span>{aiMessage}</span>
            </p>
          </Card>

          <Card d={180}>
            <CardHead title="Quick Filters" sub="Jump to a slice of your leads" />
            <div className="lp-quick">
              {quickTabs.map((tab) => (
                <button key={tab.value} type="button" className={cn(activeTab === tab.value && "on")} onClick={() => setActiveTab(tab.value)}>
                  <TplIcon name={tab.icon} size={16} />
                  <span>{tab.label}</span>
                  <b>{tab.count}</b>
                </button>
              ))}
            </div>
          </Card>

          <Card d={240}>
            <CardHead title="Leads by Source" sub="Where your leads come from" />
            {sourceDonut.length ? (
              <>
                <div className="lp-donut" role="img" aria-label={`Leads by source: ${sourceChart.map(({ label, count }) => `${label} ${count}`).join(", ")}`}>
                  <Donut data={sourceDonut} colors={SRC_COLORS} size={168} stroke={22}>
                    <span className="donut-txt">
                      <small>Total</small>
                      <strong>
                        <CountUp value={leads.length} delay={300} />
                      </strong>
                      <em>leads</em>
                    </span>
                  </Donut>
                </div>
                <ul className="lp-rows">
                  {leadSourceSummary.map(([source, count], index) => {
                    const percentage = leads.length ? Math.round((count / leads.length) * 100) : 0;
                    return (
                      <li key={source}>
                        <button type="button" className="lp-row" onClick={() => setSelectedSource(source)}>
                          <i className="lp-dot" style={{ background: SRC_COLORS[index % SRC_COLORS.length] }} />
                          <span>{getSourceInfo(source).name}</span>
                          <b>{count}</b>
                          <em>{percentage}%</em>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : (
              <p className="lp-muted">Sources appear as leads are added.</p>
            )}
          </Card>
        </aside>

        <Card className="ct-table-card all-leads-main-card" d={300}>
          <div className="toolbar rv" style={{ "--i": 0 } as React.CSSProperties} data-testid="all-leads-command-bar">
            <SearchInput value={searchQuery} onChange={setSearchQuery} placeholder="Search leads..." />
            <span className="grow" />
            {isMobile ? (
              <button type="button" className="icon-btn" onClick={() => setIsFilterDrawerOpen(true)} aria-label="Filter leads" data-tip="Filters">
                <TplIcon name="filter" size={17} />
              </button>
            ) : (
              <>
                <TSelect value={selectedSource} onChange={setSelectedSource} label="Source" options={sourceOptions} />
                <TSelect value={selectedStatus} onChange={setSelectedStatus} label="Status" options={statusOptions} />
                <TSelect value={selectedTemperature} onChange={setSelectedTemperature} label="Temperature" options={temperatureOptions} />
                <TSelect value={sortBy} onChange={(value: string) => setSortBy(value as typeof sortBy)} icon="sort" label="Sort by" align="end" options={sortOptions} />
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"))}
                  aria-label={sortOrder === "asc" ? "Sort descending" : "Sort ascending"}
                  data-tip={sortOrder === "asc" ? "Ascending" : "Descending"}
                >
                  <TplIcon name={sortOrder === "asc" ? "arrowUp" : "arrowDown"} size={17} />
                </button>
                <Segmented
                  size="sm"
                  iconOnly
                  label="Lead view"
                  value={viewMode}
                  onChange={setViewMode}
                  items={[
                    { value: "list", label: "List", icon: "list" },
                    { value: "grid", label: "Cards", icon: "grid" },
                  ]}
                />
              </>
            )}
          </div>

          <div className="ct-status rv" style={{ "--i": 1 } as React.CSSProperties}>
            <Segmented size="sm" label="Lead status" value={activeTab} onChange={setActiveTab} items={quickTabs.map(({ value, short, count }) => ({ value, label: short, count }))} />
          </div>

          {activeChips.length ? (
            <div className="lp-chips">
              {activeChips.map((chip) => (
                <button key={chip.key} type="button" className="filter-chip" onClick={chip.clear}>
                  {chip.label}
                  <TplIcon name="close" size={13} stroke={2.4} />
                </button>
              ))}
              <button type="button" className="btn sm ghost" onClick={clearLeadFilters}>
                Clear all
              </button>
            </div>
          ) : null}

          {selectedLeads.size > 0 && !isMobile ? (
            <div className="bulkbar">
              <TCheckbox checked mixed={!allSelected} onChange={() => setSelectedLeads(new Set())} label="Clear selection" />
              <span className="grow">{selectedLeads.size} selected</span>
              <button type="button" className="btn sm outline" onClick={handleBulkEmail}>
                <TplIcon name="mail" size={15} /> Email
              </button>
              {canUpdateLeads ? (
                <button type="button" className="btn sm outline" onClick={() => setIsBulkTagsOpen(true)}>
                  <TplIcon name="tag" size={15} /> Add Tags
                </button>
              ) : null}
              {canUpdateLeads ? (
                <button type="button" className="btn sm outline" onClick={() => setIsBulkAssignOpen(true)}>
                  <TplIcon name="userPlus" size={15} /> Assign
                </button>
              ) : null}
              {canUpdateLeads ? (
                <TSelect
                  value=""
                  align="end"
                  label="Change status"
                  onChange={(value: string) => value && bulkActionLoading !== "status" && void handleBulkStatusUpdate(value as Lead["status"])}
                  options={[{ value: "", label: "Status", icon: "refresh" }, ...leadStatuses.map((status) => ({ value: status.id, label: status.name }))]}
                />
              ) : null}
              {canUpdateLeads ? (
                <TSelect
                  value=""
                  align="end"
                  label="Change temperature"
                  onChange={(value: string) => value && bulkActionLoading !== "temperature" && void handleBulkTemperatureUpdate(value as LeadTemperature)}
                  options={[
                    { value: "", label: "Temp", icon: "bolt" },
                    { value: LeadTemperature.HOT, label: "Hot" },
                    { value: LeadTemperature.WARM, label: "Warm" },
                    { value: LeadTemperature.COLD, label: "Cold" },
                  ]}
                />
              ) : null}
              {canExportLeads ? (
                <button type="button" className="btn sm outline" onClick={handleBulkExport}>
                  <TplIcon name="download" size={15} /> Export
                </button>
              ) : null}
              {canDeleteLeads ? (
                <button type="button" className="btn sm danger" onClick={() => void handleBulkDelete()}>
                  <TplIcon name="trash" size={15} /> Delete
                </button>
              ) : null}
            </div>
          ) : null}

          {leadBody}

          <TplPager
            page={1}
            pages={1}
            onPage={() => undefined}
            disabled={loading}
            summary={
              <>
                Showing <b>{filteredLeads.length}</b> of <b>{leads.length}</b> lead{leads.length === 1 ? "" : "s"}
              </>
            }
          />
        </Card>
      </div>

      <section className="lp-insights" aria-label="Lead analytics">
        <Card d={420}>
          <CardHead title="Lead Activity" sub="Last 7 days" />
          {activityDays.some((day) => day.count > 0) ? (
            <div role="img" aria-label={`Leads created in the last seven days: ${activityDays.map((day) => `${day.label} ${day.count}`).join(", ")}`}>
              <AreaChart labels={activityDays.map((day) => day.label)} series={[{ name: "Leads", values: activityDays.map((day) => day.count), color: "var(--accent)", fill: true }]} height={150} zero />
            </div>
          ) : (
            <Empty icon="chart" title="No new leads this week" body="New leads appear here day by day." />
          )}
        </Card>

        <Card d={480}>
          <CardHead title="Conversion Rate" sub="Won, open and lost leads" />
          <div className="src-body" role="img" aria-label={`${wonRate}% won, ${wonCount} won, ${openCount} open, ${lostCount} lost`}>
            <Donut data={conversionDonut} colors={conversionColors} size={132} stroke={18}>
              <span className="donut-txt">
                <small>Won</small>
                <strong>{wonRate}%</strong>
              </span>
            </Donut>
            <ul className="src-legend">
              {conversionDonut.map((item, index) => (
                <li key={item.name} style={{ "--i": index } as React.CSSProperties}>
                  <i className="sw" style={{ background: conversionColors[index] }} />
                  <span>{item.name}</span>
                  <b>{item.v}</b>
                </li>
              ))}
            </ul>
          </div>
        </Card>

        <Card d={540}>
          <CardHead title="Top Sources" sub="Where most leads come from" />
          {leadSourceSummary.length ? (
            <ul className="lp-rows">
              {leadSourceSummary.slice(0, 3).map(([source, count], index) => {
                const percentage = leads.length ? Math.round((count / leads.length) * 100) : 0;
                return (
                  <li key={source}>
                    <button type="button" className="lp-row" onClick={() => setSelectedSource(source)} style={{ "--kc": SRC_COLORS[index % SRC_COLORS.length] } as React.CSSProperties}>
                      <span className="lp-ic">
                        <TplIcon name="globe" size={16} />
                      </span>
                      <span>
                        <strong>{getSourceInfo(source).name}</strong>
                        <TProgress value={percentage} color={SRC_COLORS[index % SRC_COLORS.length]} thin />
                      </span>
                      <b>{count}</b>
                      <em>{percentage}%</em>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="lp-muted">Sources appear as leads are added.</p>
          )}
        </Card>

        <Card d={600}>
          <CardHead title="Recent Leads" sub="The newest enquiries">
            <button type="button" className="btn sm ghost" onClick={() => { setActiveTab("all"); setSearchQuery(""); }}>
              View All
            </button>
            {canCreateLeads ? (
              <button type="button" className="icon-btn sm" onClick={openNewLead} aria-label="Add New Lead" data-tip="Add New Lead">
                <TplIcon name="plus" size={16} />
              </button>
            ) : null}
          </CardHead>
          {recentLeads.length ? (
            <ul className="lp-rows">
              {recentLeads.map((lead) => {
                const name = leadName(lead);
                return (
                  <li key={lead.id}>
                    <button type="button" className="lp-row" onClick={() => openLeadPanel(lead)}>
                      <TAvatar name={name} hue={hueOf(name)} size={32} />
                      <span>
                        <strong>{name}</strong>
                        <small>{getStatusInfo(lead.status).name}</small>
                      </span>
                      <em>{new Date(lead.createdAt).toLocaleDateString()}</em>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="lp-muted">Recent leads appear here.</p>
          )}
        </Card>
      </section>

      {isMobile && selectedLeads.size > 0 && (
        <div className="bulkbar lp-mobile-bulk">
          <span className="grow">{selectedLeads.size} selected</span>
          <button type="button" className="btn sm outline" onClick={handleBulkEmail}>
            <TplIcon name="mail" size={15} /> Email
          </button>
          {canUpdateLeads ? (
            <button type="button" className="btn sm outline" onClick={() => setIsBulkAssignOpen(true)}>
              <TplIcon name="userPlus" size={15} /> Assign
            </button>
          ) : null}
          {canDeleteLeads ? (
            <button type="button" className="btn sm danger" onClick={() => void handleBulkDelete()}>
              <TplIcon name="trash" size={15} /> Delete
            </button>
          ) : null}
          <button type="button" className="icon-btn sm" onClick={() => setSelectedLeads(new Set())} aria-label="Clear selection">
            <TplIcon name="close" size={15} />
          </button>
        </div>
      )}
      {/* Dialogs */}
      <input
        ref={importFileInputRef}
        type="file"
        accept=".csv,application/json,.json"
        className="hidden"
        onChange={(event) => void handleImportLeads(event)}
      />

      <LeadFormDialog
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setCurrentLead(null);
        }}
        lead={currentLead}
        onSubmit={currentLead ? handleEditLead : handleAddLead}
      />

      <LeadDetailsDialog
        isOpen={isDetailsOpen}
        onClose={() => {
          setIsDetailsOpen(false);
          setCurrentLead(null);
        }}
        lead={currentLead}
        onEdit={() => {
          setIsDetailsOpen(false);
          setIsFormOpen(true);
        }}
        onStatusChange={(status) => {
          if (currentLead) {
            handleStatusChange(currentLead, status);
          }
        }}
        canEdit={canUpdateLeads}
      />

      <AlertDialog open={isDeleteAlertOpen} onOpenChange={setIsDeleteAlertOpen}>
        <AlertDialogContent className="rounded-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Lead</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this lead? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-md">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteLead}
              className="bg-red-500 hover:bg-red-600 rounded-md"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Duplicate Warning Dialog ── */}
      <AlertDialog open={isDuplicateWarningOpen} onOpenChange={setIsDuplicateWarningOpen}>
        <AlertDialogContent className="rounded-md max-w-lg">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-amber-600">
              <AlertCircle size={20} />
              Potential Duplicate Detected
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3">
                <p className="text-sm text-ink-2">
                  We found {duplicateMatches.length} existing lead{duplicateMatches.length > 1 ? 's' : ''} that may be a duplicate. Review before creating.
                </p>
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {duplicateMatches.map((match: any) => (
                    <div key={match.leadId} className="flex items-center justify-between p-3 bg-warning-soft border border-amber-200 rounded-md">
                      <div className="flex-1">
                        <p className="font-medium text-foreground text-sm">{match.leadName}</p>
                        {match.leadNumber && <p className="text-xs text-muted-foreground">{match.leadNumber}</p>}
                        <div className="flex flex-wrap gap-1 mt-1">
                          {match.matchedFields?.map((f: string) => (
                            <span key={f} className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-100 text-amber-700">
                              {f}
                            </span>
                          ))}
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">Confidence: {match.confidenceScore}%</p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        className="ml-2 rounded-md text-xs"
                        onClick={() => handleMergeWithDuplicate(match.leadId)}
                      >
                        Merge
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-md" onClick={() => {
              setIsDuplicateWarningOpen(false);
              setPendingLeadData(null);
              setDuplicateMatches([]);
            }}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleCreateAnyway}
              className="bg-amber-500 hover:bg-amber-600 rounded-md"
            >
              Create Anyway
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ScheduleMeetingDialog
        isOpen={isMeetingDialogOpen}
        onClose={closeMeetingDialog}
        lead={pendingQualifiedLead}
        onSchedule={handleMeetingSchedule}
        onSkip={handleSkipMeeting}
        mode={meetingDialogMode}
      />

      <Dialog open={isBulkAssignOpen} onOpenChange={setIsBulkAssignOpen}>
        <DialogContent className="rounded-md sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Assign Selected Leads</DialogTitle>
            <DialogDescription>
              Choose the team member who should own these {selectedLeads.size} lead(s).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Label htmlFor="bulkAssignedToId">Assign to</Label>
            <Select value={bulkAssignedToId} onValueChange={setBulkAssignedToId}>
              <SelectTrigger id="bulkAssignedToId" className="rounded-md">
                <SelectValue placeholder="Select employee" />
              </SelectTrigger>
              <SelectContent className="rounded-md">
                {employees.map((employee) => (
                  <SelectItem key={employee.id} value={employee.id} className="rounded-md">
                    {employee.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" className="rounded-md" onClick={() => setIsBulkAssignOpen(false)}>
              Cancel
            </Button>
            <Button type="button" className="rounded-md" onClick={() => void handleBulkAssign()} disabled={bulkActionLoading === "assign"}>
              {bulkActionLoading === "assign" ? "Assigning..." : "Assign Leads"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isBulkTagsOpen} onOpenChange={setIsBulkTagsOpen}>
        <DialogContent className="rounded-md sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Tags</DialogTitle>
            <DialogDescription>
              Add one or more comma-separated tags to the {selectedLeads.size} selected lead(s).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Label htmlFor="bulkTagsInput">Tags</Label>
            <Input
              id="bulkTagsInput"
              value={bulkTagsInput}
              onChange={(event) => setBulkTagsInput(event.target.value)}
              placeholder="Insurance Claim, High Value, Repeat Customer"
              className="rounded-md"
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" className="rounded-md" onClick={() => setIsBulkTagsOpen(false)}>
              Cancel
            </Button>
            <Button type="button" className="rounded-md" onClick={() => void handleBulkAddTags()} disabled={bulkActionLoading === "tags"}>
              {bulkActionLoading === "tags" ? "Saving..." : "Add Tags"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Drawer open={isMobile && isFilterDrawerOpen} onOpenChange={setIsFilterDrawerOpen}>
        <DrawerContent className="max-h-[90dvh]">
          <DrawerHeader>
            <DrawerTitle>Filter Leads</DrawerTitle>
            <DrawerDescription>Refine the mobile lead list and sort order.</DrawerDescription>
          </DrawerHeader>
          <div className="space-y-4 px-4 pb-4">
            <div className="space-y-2">
              <Label className="zf-label-row"><Globe size={14} /> Lead Source</Label>
              <Select value={selectedSource} onValueChange={setSelectedSource}>
                <SelectTrigger className="rounded-md">
                  <SelectValue placeholder="All Sources" />
                </SelectTrigger>
                <SelectContent className="rounded-md">
                  <SelectItem value="all" className="rounded-md">All Sources</SelectItem>
                  {sourceFilterKeys.map((key) => {
                    const { icon: Icon, color, name } = getSourceInfo(key);
                    return (
                      <SelectItem key={key} value={key} className="rounded-md">
                        <div className="flex items-center gap-2">
                          <Icon size={14} style={{ color }} />
                          {name}
                        </div>
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label className="zf-label-row"><Star size={14} /> Status</Label>
              <Select value={selectedStatus} onValueChange={setSelectedStatus}>
                <SelectTrigger className="rounded-md">
                  <SelectValue placeholder="All Statuses" />
                </SelectTrigger>
                <SelectContent className="rounded-md">
                  <SelectItem value="all" className="rounded-md">All Statuses</SelectItem>
                  {leadStatuses.map((status) => (
                    <SelectItem key={status.id} value={status.id} className="rounded-md">
                      {status.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label className="zf-label-row"><Flame size={14} /> Temperature</Label>
              <Select value={selectedTemperature} onValueChange={setSelectedTemperature}>
                <SelectTrigger className="rounded-md">
                  <SelectValue placeholder="All Temperatures" />
                </SelectTrigger>
                <SelectContent className="rounded-md">
                  <SelectItem value="all" className="rounded-md">All</SelectItem>
                  <SelectItem value="hot" className="rounded-md">Hot</SelectItem>
                  <SelectItem value="warm" className="rounded-md">Warm</SelectItem>
                  <SelectItem value="cold" className="rounded-md">Cold</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-medium text-ink-2">Sort By</Label>
              <Select value={sortBy} onValueChange={(value) => setSortBy(value as typeof sortBy)}>
                <SelectTrigger className="rounded-md">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-md">
                  <SelectItem value="date" className="rounded-md">Date Added</SelectItem>
                  <SelectItem value="score" className="rounded-md">Lead Score</SelectItem>
                  <SelectItem value="value" className="rounded-md">Value</SelectItem>
                  <SelectItem value="name" className="rounded-md">Name</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-medium text-ink-2">Sort Order</Label>
              <Select value={sortOrder} onValueChange={(value) => setSortOrder(value as typeof sortOrder)}>
                <SelectTrigger className="rounded-md">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-md">
                  <SelectItem value="desc" className="rounded-md">Descending</SelectItem>
                  <SelectItem value="asc" className="rounded-md">Ascending</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DrawerFooter className="border-t bg-card">
            <Button
              variant="outline"
              className="rounded-md"
              onClick={() => {
                setSearchQuery("");
                setSelectedSource("all");
                setSelectedStatus("all");
                setSelectedTemperature("all");
                setSortBy("date");
                setSortOrder("desc");
              }}
            >
              Clear Filters
            </Button>
            <Button className="rounded-md bg-primary hover:bg-primary/90" onClick={() => setIsFilterDrawerOpen(false)}>
              Apply Filters
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      {/* Lead Side Panel */}
      <Sheet open={isSidePanelOpen} onOpenChange={setIsSidePanelOpen}>
        <SheetContent data-guidance="lead-details" className="w-full sm:max-w-lg overflow-y-auto">
          {sidePanelLead && (() => {
            const lead = sidePanelLead;
            const statusInfo = getStatusInfo(lead.status);
            const tempInfo = getTemperatureInfo(lead.temperature);
            const TempIcon = tempInfo.icon;
            return (
              <>
                <SheetHeader className="pb-4 border-b border-[rgba(15,23,42,0.06)]">
                  <div className="flex items-center gap-3">
                    <Avatar className="h-12 w-12">
                      <AvatarFallback className="bg-soft text-foreground font-medium">
                        {getInitials(lead.firstName, lead.lastName)}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <SheetTitle className="text-lg">{lead.firstName} {lead.lastName}</SheetTitle>
                      <p className="text-sm text-muted-foreground">{lead.companyName || lead.email}</p>
                    </div>
                  </div>
                </SheetHeader>

                <div className="space-y-5 pt-5">
                  {/* Status & Temperature */}
                  <div className="flex items-center gap-2">
                    <span
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium"
                      style={{ backgroundColor: statusInfo.bgColor, color: statusInfo.color }}
                    >
                      {statusInfo.icon && <statusInfo.icon size={12} />}
                      {statusInfo.name}
                    </span>
                    <span className={cn(
                      "inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium",
                    )} style={{ color: tempInfo.color, backgroundColor: tempInfo.bg }}>
                      <TempIcon size={12} />
                      {tempInfo.label}
                    </span>
                    <span className="ml-auto text-sm font-semibold" style={{ color: getScoreColor(lead.leadScore) }}>
                      Score: {lead.leadScore}
                    </span>
                  </div>

                  {/* Contact Info */}
                  <div className="space-y-3">
                    <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Contact</h4>
                    <div className="space-y-2">
                      {lead.email && (
                        <div className="flex items-center gap-2 text-sm">
                          <Mail size={14} className="text-muted-foreground" />
                          <a href={`mailto:${lead.email}`} className="text-ink-2 hover:text-primary">{lead.email}</a>
                        </div>
                      )}
                      {lead.phone && (
                        <div className="flex items-center gap-2 text-sm">
                          <Phone size={14} className="text-muted-foreground" />
                          <a href={`tel:${lead.phone}`} className="text-ink-2 hover:text-primary">{formatPhoneDisplay(lead.phone)}</a>
                        </div>
                      )}
                      {lead.location && (
                        <div className="flex items-center gap-2 text-sm">
                          <MapPin size={14} className="text-muted-foreground" />
                          <span className="text-ink-2">{lead.location}</span>
                        </div>
                      )}
                      {lead.companyName && (
                        <div className="flex items-center gap-2 text-sm">
                          <Building2 size={14} className="text-muted-foreground" />
                          <span className="text-ink-2">{lead.companyName}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Value */}
                  {lead.potentialValue > 0 && (
                    <div className="p-3 bg-soft rounded-md">
                      <p className="text-xs text-muted-foreground mb-1">Potential Value</p>
                      <p className="text-lg font-bold text-foreground">{formatCurrency(lead.potentialValue)}</p>
                    </div>
                  )}

                  {/* Assigned To */}
                  <div className="p-3 bg-soft rounded-md">
                    <p className="text-xs text-muted-foreground mb-1">Assigned To</p>
                    {lead.assignedTo ? (
                      <div className="flex items-center gap-2">
                        <Avatar className="h-6 w-6">
                          <AvatarFallback className="text-xs bg-soft">
                            {lead.assignedTo.split(" ").map((n: string) => n[0]).join("")}
                          </AvatarFallback>
                        </Avatar>
                        <span className="font-medium text-foreground">{lead.assignedTo}</span>
                      </div>
                    ) : (
                      <span className="font-medium text-muted-foreground italic">Unassigned</span>
                    )}
                  </div>

                  {/* Property Info (if available) */}
                  {(lead.propertyAddress || lead.serviceType) && (
                    <div className="space-y-3">
                      <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Property & Service</h4>
                      {lead.propertyAddress && (
                        <p className="text-sm text-ink-2">
                          <MapPin size={14} className="inline mr-1 text-muted-foreground" />
                          {lead.propertyAddress}{lead.city ? `, ${lead.city}` : ""}{lead.state ? ` ${lead.state}` : ""} {lead.zipCode || ""}
                        </p>
                      )}
                      {lead.serviceType && (
                        <p className="text-sm text-ink-2">
                          <Briefcase size={14} className="inline mr-1 text-muted-foreground" />
                          {lead.serviceType}
                        </p>
                      )}
                      {lead.isInsuranceClaim && (
                        <p className="text-sm text-ink-2">
                          Insurance Claim: <span className="font-medium">{lead.isInsuranceClaim}</span>
                        </p>
                      )}
                    </div>
                  )}

                  {/* Notes */}
                  {lead.notes && (
                    <div className="space-y-2">
                      <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Notes</h4>
                      <p className="text-sm text-ink-2 whitespace-pre-line">{lead.notes}</p>
                    </div>
                  )}

                  {/* Quick Actions */}
                  <div className="flex gap-2 pt-3 border-t border-[rgba(15,23,42,0.06)]">
                    <Button
                      className="flex-1 rounded-md"
                      variant="outline"
                      onClick={() => {
                        if (demoMode) {
                          toast({ title: "Sample record", description: "These are the available sample details. Conversion is a preview in the demo tour; no real client is created." });
                          return;
                        }
                        setIsSidePanelOpen(false);
                        saveLeadDetailNavigationState(lead.id, leadDetailNavigationState);
                        navigate(`/leads/${lead.id}`, { state: leadDetailNavigationState });
                      }}
                    >
                      <ExternalLink size={14} className="mr-1" />
                      Full Details
                    </Button>
                    <Button
                      className="flex-1 rounded-md bg-primary hover:bg-primary/90 text-primary-foreground"
                      onClick={() => {
                        setIsSidePanelOpen(false);
                        setCurrentLead(lead);
                        setIsFormOpen(true);
                      }}
                    >
                      <Pencil size={14} className="mr-1" />
                      Edit
                    </Button>
                  </div>
                </div>
              </>
            );
          })()}
        </SheetContent>
      </Sheet>

      <ComposeEmailSheet
        isOpen={Boolean(emailComposerTarget)}
        onClose={() => setEmailComposerTarget(null)}
        defaultRecipientEmail={emailComposerTarget?.to || null}
        defaultRecipientName={emailComposerTarget?.name || null}
        leadId={emailComposerTarget?.leadId}
      />
    </TplPage>
  );
};

export default AllLeads;
