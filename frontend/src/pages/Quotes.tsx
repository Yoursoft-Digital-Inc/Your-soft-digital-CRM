// src/pages/Quotes.tsx
import { useCanPerformAction } from "@/hooks/usePermissionAccess";
import { useState, useMemo, useEffect, useCallback, useRef, type CSSProperties } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
// import { Sidebar } from "@/components/Sidebar"; // Removed: global sidebar in App.tsx
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { FormIllustration } from "@/components/forms/FormIllustration";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/components/ui/use-toast";
import { useIsMobile } from "@/hooks/useIsMobile";
import {
  PullToRefreshIndicator,
  SwipeActionCard,
  usePullToRefresh,
} from "@/features/clients/components/responsive-helpers";
import { cn } from "@/lib/utils";
import { Avatar, Card, PageHead, Ring, Segmented } from "@/components/planora/tpl/ui";
import Illustration from "@/components/planora/tpl/Illustrations";
import {
  Button as TplButton, FinCard, FinChip, FinLoading, FinPage, FinSearch, FinToolbar, Icon, statusTone,
} from "./finance-tpl/kit";
import {
  Plus, Eye, Pencil, Trash2, X, Copy, Send, Printer, CheckCircle2,
  FileDown, FileText, Users, Target, ArrowRight, Download, Ruler,
} from "lucide-react";
import {
  Quote as QuoteData, QuoteItem, quoteStatusOptions, dateFilterOptions,
  getInitials, formatCurrency, formatDate, getDaysUntilExpiry,
  isExpired, getAiInsights, isSignedQuote, isRejectedQuote, canSendForSignature,
} from "./quotes-data";
import { downloadQuotePdf, printQuotePdf } from "@/features/quotes/utils/generate-quote-pdf";
import {
  getAllQuotes, createQuote, updateQuote, deleteQuote as deleteQuoteApi,
  sendQuoteEmail, type QuoteEntity,
} from "@/features/quotes";
import { createProjectFromQuote } from "@/features/projects";
import { getClients, type ClientEntity } from "@/features/clients/services/clients-service";
import { getLeads, type LeadEntity } from "@/features/leads/services/leads-service";
import { getEstimates, type RoofEstimate } from "@/features/roof-estimator";
import "./quotes-planora.css";

type Quote = QuoteData & { taxRate?: number | null };

/** A stored date as the user's local YYYY-MM-DD (UTC split moved dates back a day). */
const localDateInput = (value?: string | null) => {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** A date input's day as local noon, so it reads as the same day in any Canadian timezone. */
const dateInputToIso = (value?: string | null) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
  if (!m) return value || "";
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12).toISOString();
};

const getClientEmail = (client: ClientEntity | undefined) =>
  client?.primaryEmail?.trim() || client?.contactEmail?.trim() || client?.ContactEmail?.trim() || client?.email?.trim() || client?.contacts?.[0]?.email?.trim() || "";

const mobileQuoteTabs = [
  { value: "all", label: "All" },
  { value: "draft", label: "Draft" },
  { value: "sent", label: "Sent" },
  { value: "accepted", label: "Signed" },
  { value: "expired", label: "Expired" },
] as const;

// ============================================
// ROOFING DISPLAY HELPERS (presentation only)
// ============================================
const ROOF_TYPES: Array<[RegExp, string]> = [
  [/\b(asphalt|shingle|architectural)/i, "Asphalt shingle"],
  [/\b(standing seam|metal|steel)/i, "Metal"],
  [/\b(tpo|epdm|flat|modified bitumen|built-up)/i, "Flat / low slope"],
  [/\b(cedar|shake)/i, "Cedar shake"],
  [/\b(slate)/i, "Slate"],
  [/\b(tile|clay|concrete tile)/i, "Tile"],
];

/** Roof type read from the estimate's own title and scope lines; nothing is invented. */
const roofTypeOf = (quote: Pick<Quote, "title" | "projectName" | "items">) => {
  const text = [quote.title, quote.projectName, ...(quote.items || []).map((item) => item.description)].filter(Boolean).join(" ");
  return ROOF_TYPES.find(([pattern]) => pattern.test(text))?.[1] ?? null;
};

const statusLabel = (quote: Quote) => {
  const expiredOpen = isExpired(quote.validUntil, quote.status) && !isSignedQuote(quote.status) && !isRejectedQuote(quote.status);
  return {
    expiredOpen,
    tone: expiredOpen ? ("amber" as const) : statusTone(quote.status),
    label: expiredOpen ? "Expired" : quote.status.charAt(0).toUpperCase() + quote.status.slice(1),
  };
};

const HOUSES = ["/assets/zodo-reference/purple-roof-house.svg", "/assets/zodo-reference/orange-roof-house.svg"];

// ============================================
// STAT CARD (template KPI tile)
// ============================================
const KPI_TONE: Record<string, string> = {
  teal: "var(--teal)", gold: "var(--amber)", purple: "var(--accent)", green: "var(--green)", red: "var(--red)", blue: "var(--blue)",
};

const StatCard = ({ title, value, subtitle, icon, color, trend, ring, delay = 0 }: {
  title: string; value: string | number; subtitle: string; icon: string;
  color: "teal" | "gold" | "purple" | "green" | "red" | "blue"; trend?: { value: number; positive: boolean }; ring?: number; delay?: number;
}) => {
  const tone = KPI_TONE[color] ?? "var(--accent)";
  return (
    <Card className={cn("ct-kpi", ring != null && "score")} d={160 + delay * 1000} style={{ "--kc": tone } as CSSProperties}>
      {ring != null ? (
        <Ring value={ring} size={62} stroke={7} color={tone}>
          <b className="ct-ring-val">{value}</b>
        </Ring>
      ) : (
        <span className="ct-kpi-ic rv" style={{ "--i": 0 } as CSSProperties}>
          <Icon name={icon} size={19} stroke={2} />
        </span>
      )}
      <div>
        <small className="rv" style={{ "--i": 1 } as CSSProperties}>{title}</small>
        <strong className="rv" style={{ "--i": 2 } as CSSProperties}>
          {value}
          {trend ? <span className={cn("qt-trend", trend.positive ? "up" : "down")}>{trend.positive ? "+" : "-"}{trend.value}%</span> : null}
        </strong>
        <em className="rv" style={{ "--i": 3 } as CSSProperties}>{subtitle}</em>
      </div>
    </Card>
  );
};

// ============================================
// QUOTE ROW (Table View)
// ============================================
const QuoteRow = ({ quote, isSelected, onSelect, onView, onEdit, onDelete, onSend, onDuplicate, onConvert, estimate }: {
  quote: Quote; isSelected: boolean; onSelect: (c: boolean) => void;
  onView: () => void; onEdit?: () => void; onDelete?: () => void;
  onSend: () => void; onDuplicate?: () => void; onConvert: () => void;
  estimate?: RoofEstimate;
}) => {
  const expired = isExpired(quote.validUntil, quote.status);
  const daysLeft = getDaysUntilExpiry(quote.validUntil);
  const status = statusLabel(quote);
  const recipient = quote.leadId ? (quote.leadName || quote.clientName) : quote.clientName;
  const roofType = roofTypeOf(quote);

  return (
    <motion.tr initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      data-state={isSelected ? "selected" : undefined}
      className="fin-click"
      onClick={onView}>
      <td onClick={e => e.stopPropagation()}>
        <Checkbox className="touch-exempt" checked={isSelected} onCheckedChange={onSelect} aria-label={`Select ${quote.quoteNumber}`} />
      </td>
      <td>
        <div className="person">
          <span className="ct-kpi-ic fin-row-ic" style={{ "--kc": expired ? "var(--red)" : "var(--accent)" } as CSSProperties}>
            <Icon name="file" size={18} />
          </span>
          <div className="person-text">
            <strong>{quote.quoteNumber}</strong>
            <small className="fin-clip">{quote.title || "Untitled estimate"}</small>
          </div>
        </div>
      </td>
      <td className="qt-client-cell">
        <div className="person">
          <Avatar name={recipient || "?"} size={32} />
          <div className="person-text">
            <strong className="fin-clip">{recipient}</strong>
            <FinChip tone={quote.leadId ? "amber" : "accent"} dot={false}>{quote.leadId ? "Lead" : "Client"}</FinChip>
          </div>
        </div>
      </td>
      <td className="qt-job-col">
        <div className="person-text qt-job">
          <strong className="fin-clip">{quote.projectName || "No job linked"}</strong>
          <small className="fin-clip">
            {estimate?.address || (roofType ?? "Roof type not set")}
          </small>
          {roofType && estimate ? <span className="qt-roof-tag"><Icon name="home" size={12} />{roofType}</span> : null}
        </div>
      </td>
      <td className="nowrap">
        <div className="person-text">
          <strong className={cn(expired && "fin-text-red")}>{formatDate(quote.validUntil)}</strong>
          {daysLeft !== null && !isSignedQuote(quote.status) && !isRejectedQuote(quote.status) && (
            <small className={cn(expired && "fin-text-red")}>
              {expired ? `Expired ${Math.abs(daysLeft)} days ago` : daysLeft === 0 ? "Expires today" : `${daysLeft} days left`}
            </small>
          )}
        </div>
      </td>
      <td>
        <FinChip tone={status.tone}>{status.label}</FinChip>
      </td>
      <td className="num">
        <div className="person-text">
          <strong>{formatCurrency(quote.total)}</strong>
          <small>{quote.items.length} {quote.items.length === 1 ? "item" : "items"}</small>
        </div>
      </td>
      <td className="td-menu" onClick={e => e.stopPropagation()}>
        <div className="fin-row-actions">
          {canSendForSignature(quote.status) && (
            <TplButton variant="ghost" size="icon" onClick={onSend} title="Send for Signature" aria-label={`Send ${quote.quoteNumber} for signature`}>
              <Icon name="send" size={16} />
            </TplButton>
          )}
          {isSignedQuote(quote.status) && !quote.linkedProjectId && (
            <TplButton variant="ghost" size="icon" onClick={onConvert} title="Convert to Job" aria-label={`Convert ${quote.quoteNumber} to a job`}>
              <Icon name="arrowRight" size={16} />
            </TplButton>
          )}
          {onEdit && !isSignedQuote(quote.status) && (
            <TplButton variant="ghost" size="icon" onClick={onEdit} title="Edit Quote" aria-label={`Edit ${quote.quoteNumber}`}>
              <Icon name="pencil" size={16} />
            </TplButton>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <TplButton variant="ghost" size="icon" aria-label={`Actions for ${quote.quoteNumber}`}><Icon name="dotsV" size={16} /></TplButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48 rounded-md">
              <DropdownMenuItem onClick={onView} className="rounded-md"><Eye size={14} className="mr-2" />View Quote</DropdownMenuItem>
              {onEdit && !isSignedQuote(quote.status) && <DropdownMenuItem onClick={onEdit} className="rounded-md"><Pencil size={14} className="mr-2" />Edit Quote</DropdownMenuItem>}
              {onDuplicate ? <DropdownMenuItem onClick={onDuplicate} className="rounded-md"><Copy size={14} className="mr-2" />Duplicate</DropdownMenuItem> : null}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onSend} className="rounded-md"><Send size={14} className="mr-2" />Send for Signature</DropdownMenuItem>
              <DropdownMenuItem onClick={() => downloadQuotePdf(quote)} className="rounded-md"><FileDown size={14} className="mr-2" />Download PDF</DropdownMenuItem>
              <DropdownMenuItem onClick={() => printQuotePdf(quote)} className="rounded-md"><Printer size={14} className="mr-2" />Print</DropdownMenuItem>
              {isSignedQuote(quote.status) && !quote.linkedProjectId && (
                <><DropdownMenuSeparator /><DropdownMenuItem onClick={onConvert} className="rounded-md text-success"><ArrowRight size={14} className="mr-2" />Convert to Job</DropdownMenuItem></>
              )}
              <DropdownMenuSeparator />
              {onDelete ? <DropdownMenuItem className="rounded-md text-destructive focus:text-destructive" onClick={onDelete}>
                <Trash2 size={14} className="mr-2" />Delete
              </DropdownMenuItem> : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </td>
    </motion.tr>
  );
};

// ============================================
// QUOTE CARD (Grid View) — template card with the roofing house art
// ============================================
const QuoteCard = ({ quote, index = 0, isSelected, onSelect, onView, onEdit, onDelete, onSend, onConvert, estimate }: {
  quote: Quote; index?: number; isSelected: boolean; onSelect: (c: boolean) => void;
  onView: () => void; onEdit?: () => void; onDelete?: () => void; onSend: () => void; onConvert: () => void;
  estimate?: RoofEstimate;
}) => {
  const expired = isExpired(quote.validUntil, quote.status);
  const status = statusLabel(quote);
  const toneVar = status.tone === "neutral" ? "var(--muted)" : `var(--${status.tone})`;
  const roofType = roofTypeOf(quote);
  return (
    <Card
      as="article"
      className={cn("co-card fin-svc-card qt-card", isSelected && "hl")}
      d={240 + index * 40}
      style={{ "--lc": toneVar } as CSSProperties}
      onClick={onView}
    >
      <div className="qt-card-art" aria-hidden="true">
        <img src={HOUSES[index % HOUSES.length]} alt="" loading="lazy" />
        <FinChip tone={status.tone} className="qt-card-chip">{status.label}</FinChip>
      </div>
      <div className="co-top rv" style={{ "--i": 0 } as CSSProperties}>
        <div className="co-name">
          <h4>{quote.quoteNumber}</h4>
          <small>{quote.title || "Untitled estimate"}</small>
        </div>
        <div className="fin-svc-menu" onClick={e => e.stopPropagation()}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <TplButton variant="ghost" size="icon" aria-label={`Actions for ${quote.quoteNumber}`}>
                <Icon name="dotsH" size={16} />
              </TplButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48 rounded-md">
              <DropdownMenuItem onClick={onView} className="rounded-md"><Eye size={14} className="mr-2" />View</DropdownMenuItem>
              {onEdit && !isSignedQuote(quote.status) && <DropdownMenuItem onClick={onEdit} className="rounded-md"><Pencil size={14} className="mr-2" />Edit</DropdownMenuItem>}
              <DropdownMenuItem onClick={onSend} className="rounded-md"><Send size={14} className="mr-2" />Send for Signature</DropdownMenuItem>
              {isSignedQuote(quote.status) && !quote.linkedProjectId && (
                <DropdownMenuItem onClick={onConvert} className="rounded-md text-success"><ArrowRight size={14} className="mr-2" />Convert to Job</DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              {onDelete ? <DropdownMenuItem className="rounded-md text-destructive" onClick={onDelete}><Trash2 size={14} className="mr-2" />Delete</DropdownMenuItem> : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <p className="fin-svc-price rv" style={{ "--i": 1 } as CSSProperties}>
        <strong>{formatCurrency(quote.total)}</strong>
      </p>
      <dl className="co-stats rv" style={{ "--i": 2 } as CSSProperties}>
        <div>
          <dt>{quote.leadId ? "Lead" : "Client"}</dt>
          <dd className="fin-clip">{quote.leadId ? (quote.leadName || quote.clientName) : quote.clientName}</dd>
        </div>
        <div>
          <dt>Job</dt>
          <dd className="fin-clip">{quote.projectName || "—"}</dd>
        </div>
        <div>
          <dt>Roof</dt>
          <dd className="fin-clip">{roofType || (estimate ? `${Math.round(estimate.roofAreaSqft).toLocaleString("en-US")} sq ft` : "—")}</dd>
        </div>
        <div>
          <dt>Valid Until</dt>
          <dd className={cn(expired && "fin-text-red")}>{formatDate(quote.validUntil)}</dd>
        </div>
      </dl>
      <div className="co-foot fin-card-actions rv" style={{ "--i": 3 } as CSSProperties} onClick={e => e.stopPropagation()}>
        <span className="co-owner">
          <Checkbox checked={isSelected} onCheckedChange={onSelect} aria-label={`Select ${quote.quoteNumber}`} />
        </span>
        {canSendForSignature(quote.status) ? (
          <TplButton size="sm" onClick={onSend}>
            <Icon name="send" size={14} />Send for Signature
          </TplButton>
        ) : isSignedQuote(quote.status) && !quote.linkedProjectId ? (
          <TplButton size="sm" onClick={onConvert}>
            <Icon name="arrowRight" size={14} />Convert to Job
          </TplButton>
        ) : (
          <TplButton size="sm" onClick={onView}>
            <Icon name="eye" size={14} />View
          </TplButton>
        )}
        {onEdit && !isSignedQuote(quote.status) ? (
          <TplButton size="sm" variant="outline" onClick={onEdit}>
            <Icon name="pencil" size={14} />Edit
          </TplButton>
        ) : (
          <TplButton size="sm" variant="outline" onClick={onView}>
            <Icon name="eye" size={14} />View
          </TplButton>
        )}
      </div>
    </Card>
  );
};

const MobileQuoteCard = ({
  quote,
  isSelected,
  onTap,
  onQuickAction,
}: {
  quote: Quote;
  isSelected: boolean;
  onTap: () => void;
  onQuickAction: () => void;
}) => {
  const expired = isExpired(quote.validUntil, quote.status);
  const recipientLabel = quote.leadId ? "Lead" : "Client";
  const quickLabel =
    canSendForSignature(quote.status) ? "Send" : isSignedQuote(quote.status) && !quote.linkedProjectId ? "Convert" : "View";
  const roofType = roofTypeOf(quote);

  return (
    <motion.div
      role="group"
      aria-label={`Quote ${quote.quoteNumber}`}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn("card qt-m-card", isSelected && "hl")}
    >
      <button
        type="button"
        onClick={onTap}
        aria-label={`View quote ${quote.quoteNumber} for ${quote.leadId ? quote.leadName || quote.clientName : quote.clientName}`}
        className="qt-m-tap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        <span className="qt-m-top">
          <span className="ct-kpi-ic fin-svc-ic" style={{ "--kc": expired ? "var(--amber)" : "var(--accent)" } as CSSProperties}>
            <Icon name="file" size={20} />
          </span>
          <span className="qt-m-name">
            <strong>{quote.quoteNumber}</strong>
            <small>{quote.leadId ? quote.leadName || quote.clientName : quote.clientName}</small>
          </span>
          <FinChip tone={statusTone(quote.status)} className="qt-m-status">{quote.status}</FinChip>
        </span>
        <span className="qt-m-meta">
          <FinChip tone={quote.leadId ? "amber" : "accent"} dot={false}>{recipientLabel}</FinChip>
          {quote.projectName ? <span className="fin-clip">{quote.projectName}</span> : null}
          {roofType ? <span className="qt-roof-tag"><Icon name="home" size={12} />{roofType}</span> : null}
        </span>
        <span className="qt-m-stats">
          <span>
            <small>Amount</small>
            <b>{formatCurrency(quote.total)}</b>
          </span>
          <span>
            <small>Valid Until</small>
            <b className={cn(expired && "fin-text-amber")}>{formatDate(quote.validUntil)}</b>
          </span>
        </span>
      </button>

      <div className="qt-m-foot">
        <span className="qt-m-created">
          <small>Created</small>
          <b>{formatDate(quote.createdAt)}</b>
        </span>
        <TplButton
          type="button"
          size="sm"
          onClick={(event) => {
            event.stopPropagation();
            onQuickAction();
          }}
        >
          {quickLabel}
        </TplButton>
      </div>
    </motion.div>
  );
};

// ============================================
// QUOTE FORM DIALOG
// ============================================
const QuoteFormDialog = ({ isOpen, onClose, quote, onSubmit }: {
  isOpen: boolean; onClose: () => void; quote: Quote | null;
  onSubmit: (data: Partial<Quote>) => Promise<boolean>;
}) => {
  const { isMobile } = useIsMobile();
  const [formData, setFormData] = useState({
    title: "", clientId: "", clientName: "", clientEmail: "", clientCompany: "",
    leadId: "", leadName: "", projectName: "",
    description: "", notes: "", terms: "A material deposit is due before scheduling. Remaining balance is due upon substantial completion. Quote valid for 14 days unless otherwise noted.",
    validUntil: "", priority: "medium" as Quote["priority"], status: "draft" as Quote["status"],
    items: [{ id: "new-1", description: "", quantity: 1, rate: 0, amount: 0 }] as QuoteItem[],
    discount: 0, tax: 13,
  });
  const [recipientType, setRecipientType] = useState<"client" | "lead">("client");
  const [clients, setClients] = useState<ClientEntity[]>([]);
  const [leads, setLeads] = useState<LeadEntity[]>([]);
  const [recipientSearch, setRecipientSearch] = useState("");
  const [roofEstimates, setRoofEstimates] = useState<RoofEstimate[]>([]);
  const [selectedEstimateId, setSelectedEstimateId] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const emailEdited = useRef(false);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    getClients().then((data) => { if (!cancelled) setClients(data); }).catch(() => { });
    getLeads().then((data) => { if (!cancelled) setLeads(data); }).catch(() => { });
    getEstimates().then((data) => { if (!cancelled) setRoofEstimates(data); }).catch(() => { });
    return () => { cancelled = true; };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    emailEdited.current = false;
    setRecipientSearch("");
    setRecipientType(quote?.leadId ? "lead" : "client");
    setSelectedEstimateId(quote?.roofEstimateId || "");
    if (quote) {
      setFormData({
        title: quote.title, clientId: quote.clientId || "", clientName: quote.clientName,
        clientEmail: quote.clientEmail || "", clientCompany: quote.clientCompany || "",
        leadId: quote.leadId || "", leadName: quote.leadName || "",
        projectName: quote.projectName || "",
        description: quote.description || "", notes: quote.notes || "", terms: quote.terms || "",
        validUntil: localDateInput(quote.validUntil),
        priority: quote.priority, status: quote.status,
        items: quote.items.length > 0 ? quote.items : [{ id: "new-1", description: "", quantity: 1, rate: 0, amount: 0 }],
        discount: quote.discount,
        tax: quote.taxRate ?? (quote.subtotal > 0 ? quote.tax / quote.subtotal * 100 : 0),
      });
    } else {
      setFormData({
        title: "", clientId: "", clientName: "", clientEmail: "", clientCompany: "",
        leadId: "", leadName: "", projectName: "", description: "", notes: "",
        terms: "A material deposit is due before scheduling. Remaining balance is due upon substantial completion. Quote valid for 14 days unless otherwise noted.",
        validUntil: "", priority: "medium", status: "draft",
        items: [{ id: "new-1", description: "", quantity: 1, rate: 0, amount: 0 }],
        discount: 0, tax: 13,
      });
    }
  }, [isOpen, quote]);

  useEffect(() => {
    if (!isOpen || recipientType !== "client") return;
    setFormData((current) => {
      if (emailEdited.current || current.clientEmail || !current.clientId) return current;
      const email = getClientEmail(clients.find((client) => String(client.id) === current.clientId));
      return email ? { ...current, clientEmail: email } : current;
    });
  }, [clients, isOpen, quote, recipientType, formData.clientId]);

  const updateItem = (index: number, field: keyof QuoteItem, value: string | number) => {
    setFormData(prev => {
      const newItems = [...prev.items];
      newItems[index] = { ...newItems[index], [field]: value };
      if (field === "quantity" || field === "rate") {
        newItems[index].amount = Number(newItems[index].quantity) * Number(newItems[index].rate);
      }
      return { ...prev, items: newItems };
    });
  };

  const addItem = () => {
    setFormData(prev => ({
      ...prev,
      items: [...prev.items, { id: `new-${Date.now()}`, description: "", quantity: 1, rate: 0, amount: 0 }],
    }));
  };

  const removeItem = (index: number) => {
    if (formData.items.length <= 1) return;
    setFormData(prev => ({ ...prev, items: prev.items.filter((_, i) => i !== index) }));
  };

  const roundMoney = (value: number) => Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
  const subtotal = roundMoney(formData.items.reduce((sum, item) => sum + roundMoney(item.quantity * item.rate), 0));
  // Same order as the server and invoices: discount first, then tax on the rest.
  const taxableAmount = Math.max(subtotal - formData.discount, 0);
  const taxAmount = roundMoney(taxableAmount * (formData.tax / 100));
  const total = roundMoney(taxableAmount + taxAmount);
  const discountTooLarge = formData.discount > subtotal;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || discountTooLarge) return;
    const validUntilDate = dateInputToIso(formData.validUntil) || new Date(Date.now() + 30 * 86400000).toISOString();
    setSaving(true);
    try {
      const saved = await onSubmit({
        title: formData.title,
        clientId: recipientType === "client" ? (formData.clientId || undefined) : undefined,
        clientName: recipientType === "client" ? formData.clientName : (formData.leadName || ""),
        clientEmail: formData.clientEmail,
        clientCompany: formData.clientCompany,
        leadId: recipientType === "lead" ? (formData.leadId || undefined) : undefined,
        leadName: recipientType === "lead" ? formData.leadName : undefined,
        projectName: formData.projectName,
        description: formData.description, notes: formData.notes, terms: formData.terms,
        validUntil: validUntilDate, priority: formData.priority, status: formData.status,
        items: formData.items, subtotal, tax: taxAmount, taxRate: formData.tax, discount: formData.discount, total,
        currency: quote?.currency || "CAD",
        roofEstimateId: selectedEstimateId === "none" ? undefined : selectedEstimateId || undefined,
      });
      if (saved) onClose();
    } finally {
      setSaving(false);
    }
  };

  // A picked client or lead (its id), not just text typed into the search box.
  const hasRecipient = recipientType === "client" ? !!formData.clientId : !!formData.leadId;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="zf-dialog zf-scope zf-lg p-0 overflow-hidden max-h-[92dvh]">
        <div className="zf-split">
          <div className="zf-split-main">
        <div className="zf-header">
          <div className="zf-header-icon">
            <FileText size={20} />
          </div>
          <DialogHeader className="zf-header-text">
            <DialogTitle className="zf-header-title">
              {quote ? "Edit Quote" : "Create New Quote"}
            </DialogTitle>
            <DialogDescription className="zf-header-desc">
              {quote ? `Editing ${quote.quoteNumber}` : "Fill in the details to create a professional roofing quote"}
            </DialogDescription>
          </DialogHeader>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="zf-body space-y-5">
            {/* Client & Project Info */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div><Label className="zf-label-row">Quote Title *</Label>
                <Input value={formData.title} onChange={e => setFormData(p => ({ ...p, title: e.target.value }))}
                  placeholder="e.g. Asphalt Shingle Roof Replacement" className="mt-1 rounded-md" required />
              </div>
              <div><Label className="zf-label-row">Project Name</Label>
                <Input value={formData.projectName} onChange={e => setFormData(p => ({ ...p, projectName: e.target.value }))}
                  placeholder="e.g. Johnson Residence Roof Replacement" className="mt-1 rounded-md" />
              </div>
            </div>

            {/* Recipient Type Toggle */}
            <div>
              <Label className="zf-label-row mb-2 block">Send To *</Label>
              <div className="mb-3 flex flex-wrap gap-2">
                <button type="button"
                  className={cn("px-4 py-1.5 rounded-full text-sm font-medium transition-all",
                    recipientType === "client"
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "bg-soft text-ink-2 hover:text-foreground")}
                  onClick={() => setRecipientType("client")}>
                  <Users className="inline w-3.5 h-3.5 mr-1.5" />Client
                </button>
                <button type="button"
                  className={cn("px-4 py-1.5 rounded-full text-sm font-medium transition-all",
                    recipientType === "lead"
                      ? "bg-warning text-white shadow-sm"
                      : "bg-soft text-ink-2 hover:text-foreground")}
                  onClick={() => setRecipientType("lead")}>
                  <Target className="inline w-3.5 h-3.5 mr-1.5" />Lead
                </button>
              </div>
            </div>

            {/* Client / Lead Selector */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <Label className="zf-label-row">
                  {recipientType === "client" ? "Client Name *" : "Lead Name *"}
                </Label>
                <div className="relative mt-1">
                  <Input
                    value={recipientSearch || (recipientType === "client" ? formData.clientName : formData.leadName)}
                    onChange={e => {
                      setRecipientSearch(e.target.value);
                      if (recipientType === "client") {
                        setFormData(p => ({ ...p, clientName: e.target.value, clientId: "" }));
                      } else {
                        setFormData(p => ({ ...p, leadName: e.target.value, leadId: "" }));
                      }
                    }}
                    placeholder={recipientType === "client" ? "Search clients..." : "Search leads..."}
                    className="rounded-md"
                    required
                  />
                  {recipientSearch && (
                    <div className="absolute z-50 mt-1 max-h-48 w-full overflow-y-auto rounded-md border border-border bg-card shadow-lg">
                      {recipientType === "client" ? (
                        <>
                          {clients
                            .filter(c => {
                              const name = String(c.clientName || "");
                              return name.toLowerCase().includes(recipientSearch.toLowerCase());
                            })
                            .slice(0, 10)
                            .map(c => {
                              const cId = String(c.id || "");
                              const cName = String(c.clientName || "");
                              const cEmail = getClientEmail(c);
                              const cCompany = String((c as any).companyName || "");
                              return (
                                <button key={cId} type="button"
                                  className="w-full text-left px-3 py-2 hover:bg-soft text-sm border-b last:border-b-0"
                                  onClick={() => {
                                    setFormData(p => ({ ...p, clientId: cId, clientName: cName, clientEmail: cEmail, clientCompany: cCompany }));
                                    setRecipientSearch("");
                                  }}>
                                  <p className="font-medium text-foreground">{cName}</p>
                                  {cEmail && <p className="text-xs text-muted-foreground">{cEmail}</p>}
                                </button>
                              );
                            })}
                          {clients.filter(c => String(c.clientName || "").toLowerCase().includes(recipientSearch.toLowerCase())).length === 0 && (
                            <p className="px-3 py-2 text-sm text-muted-foreground">No clients found</p>
                          )}
                        </>
                      ) : (
                        <>
                          {leads
                            .filter(l => {
                              const name = [l.firstName, l.lastName].filter(Boolean).join(" ") || String(l.companyName || "");
                              return name.toLowerCase().includes(recipientSearch.toLowerCase());
                            })
                            .slice(0, 10)
                            .map(l => {
                              const lId = String(l.id);
                              const lName = [l.firstName, l.lastName].filter(Boolean).join(" ") || String(l.companyName || "");
                              const lEmail = String(l.email || "");
                              const lCompany = String(l.companyName || "");
                              return (
                                <button key={lId} type="button"
                                  className="w-full text-left px-3 py-2 hover:bg-soft text-sm border-b last:border-b-0"
                                  onClick={() => {
                                    setFormData(p => ({ ...p, leadId: lId, leadName: lName, clientEmail: lEmail, clientCompany: lCompany }));
                                    setRecipientSearch("");
                                  }}>
                                  <p className="font-medium text-foreground">{lName}</p>
                                  {lEmail && <p className="text-xs text-muted-foreground">{lEmail}</p>}
                                  {lCompany && <p className="text-xs text-faint">{lCompany}</p>}
                                </button>
                              );
                            })}
                          {leads.filter(l => {
                            const name = [l.firstName, l.lastName].filter(Boolean).join(" ") || String(l.companyName || "");
                            return name.toLowerCase().includes(recipientSearch.toLowerCase());
                          }).length === 0 && (
                              <p className="px-3 py-2 text-sm text-muted-foreground">No leads found</p>
                            )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
              <div><Label className="zf-label-row">Email</Label>
                <Input value={formData.clientEmail} onChange={e => { emailEdited.current = true; setFormData(p => ({ ...p, clientEmail: e.target.value })); }}
                  placeholder="homeowner@example.com" type="email" className="mt-1 rounded-md" />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 sm:gap-4">
              <div><Label className="zf-label-row">Company</Label>
                <Input value={formData.clientCompany} onChange={e => setFormData(p => ({ ...p, clientCompany: e.target.value }))}
                  placeholder="HOA, builder, or property company" className="mt-1 rounded-md" />
              </div>
              <div><Label className="zf-label-row">Valid Until</Label>
                <Input type="date" value={formData.validUntil} onChange={e => setFormData(p => ({ ...p, validUntil: e.target.value }))}
                  className="mt-1 rounded-md" />
              </div>
              <div><Label className="zf-label-row">Priority</Label>
                <Select value={formData.priority} onValueChange={v => setFormData(p => ({ ...p, priority: v as Quote["priority"] }))}>
                  <SelectTrigger className="mt-1 rounded-md"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="low">Low</SelectItem><SelectItem value="medium">Medium</SelectItem><SelectItem value="high">High</SelectItem></SelectContent>
                </Select>
              </div>
            </div>

            {/* Line Items */}
            <div>
              <div className="mb-3 flex items-center justify-between gap-3">
                <Label className="text-sm font-semibold text-foreground">Line Items</Label>
                <Button type="button" variant="outline" size="sm" onClick={addItem} className="h-8 rounded-md text-xs shrink-0">
                  <Plus size={14} className="mr-1" />Add Item
                </Button>
              </div>
              {isMobile ? (
                <div className="space-y-3">
                  {formData.items.map((item, idx) => (
                    <div key={item.id} className="rounded-md border border-[rgba(15,23,42,0.06)] bg-info-soft p-3">
                      <div className="mb-3 flex items-start justify-between gap-3">
                        <Label className="text-xs font-medium text-ink-2">Line Item {idx + 1}</Label>
                        {formData.items.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeItem(idx)}
                            className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                          >
                            <X size={14} />
                          </button>
                        )}
                      </div>
                      <div className="space-y-3">
                        <div>
                          <Label className="zf-label-row">Description</Label>
                          <Input
                            value={item.description}
                            onChange={e => updateItem(idx, "description", e.target.value)}
                            placeholder="Tear-off, underlayment, shingles, flashing, cleanup"
                            className="mt-1 rounded-md text-sm"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <Label className="zf-label-row">Qty</Label>
                            <Input
                              type="number"
                              value={item.quantity}
                              onChange={e => updateItem(idx, "quantity", Number(e.target.value))}
                              className="mt-1 rounded-md text-center text-sm"
                              min={0.01}
                              step="any"
                            />
                          </div>
                          <div>
                            <Label className="zf-label-row">Rate</Label>
                            <Input
                              type="number"
                              value={item.rate}
                              onChange={e => updateItem(idx, "rate", Number(e.target.value))}
                              className="mt-1 rounded-md text-right text-sm tabular-nums"
                              min={0}
                              step="any"
                            />
                          </div>
                        </div>
                        <div className="flex items-center justify-between rounded-md bg-soft px-3 py-2">
                          <span className="text-xs font-medium text-ink-2">Amount</span>
                          <span className="whitespace-nowrap text-sm font-semibold tabular-nums text-foreground">{formatCurrency(item.amount)}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="border border-[rgba(15,23,42,0.06)] rounded-md overflow-x-auto">
                  <table className="w-full min-w-[520px] text-sm">
                    <thead><tr className="bg-soft text-ink-2">
                      <th className="text-left px-3 py-2 text-xs font-medium">Description</th>
                      <th className="text-center px-2 py-2 text-xs font-medium w-20">Qty</th>
                      <th className="text-right px-2 py-2 text-xs font-medium w-28">Rate</th>
                      <th className="text-right px-2 py-2 text-xs font-medium w-28 whitespace-nowrap">Amount</th>
                      <th className="w-10"></th>
                    </tr></thead>
                    <tbody>
                      {formData.items.map((item, idx) => (
                        <tr key={item.id} className="border-t border-[rgba(15,23,42,0.06)]">
                          <td className="px-3 py-2"><Input value={item.description} onChange={e => updateItem(idx, "description", e.target.value)}
                            placeholder="Tear-off, underlayment, shingles, flashing, cleanup" className="h-8 rounded-md text-sm" /></td>
                          <td className="px-2 py-2"><Input type="number" value={item.quantity} onChange={e => updateItem(idx, "quantity", Number(e.target.value))}
                            className="h-8 rounded-md text-sm text-center" min={0.01} step="any" /></td>
                          <td className="px-2 py-2"><Input type="number" value={item.rate} onChange={e => updateItem(idx, "rate", Number(e.target.value))}
                            className="h-8 rounded-md text-sm text-right tabular-nums" min={0} step="any" /></td>
                          <td className="px-2 py-2 text-right font-medium text-foreground whitespace-nowrap tabular-nums">{formatCurrency(item.amount)}</td>
                          <td className="px-2 py-2">
                            {formData.items.length > 1 && (
                              <button type="button" onClick={() => removeItem(idx)} className="p-1 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive"><X size={14} /></button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {/* Totals */}
              <div className="mt-3 flex justify-end">
                <div className="w-full space-y-2 sm:w-64">
                  <div className="flex justify-between text-sm"><span className="text-ink-2">Subtotal</span><span className="font-medium">{formatCurrency(subtotal)}</span></div>
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="text-ink-2 whitespace-nowrap">Tax (%)</span>
                    <Input type="number" value={formData.tax} onChange={e => setFormData(p => ({ ...p, tax: Number(e.target.value) }))}
                      className="w-16 h-7 text-xs text-center rounded-md" min={0} max={100} step="any" />
                    <span className="font-medium w-20 text-right">{formatCurrency(taxAmount)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="text-ink-2">Discount</span>
                    <Input type="number" value={formData.discount} onChange={e => setFormData(p => ({ ...p, discount: Number(e.target.value) }))}
                      className="w-20 h-7 text-xs text-center rounded-md" min={0} max={subtotal} step="any" />
                  </div>
                  {discountTooLarge && (
                    <p className="text-xs text-destructive text-right">Discount cannot be more than the subtotal.</p>
                  )}
                  <div className="flex justify-between text-base font-bold pt-2 border-t border-[rgba(15,23,42,0.06)]">
                    <span>Total</span><span className="text-primary">{formatCurrency(total)}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Roof Estimate Attachment */}
            {(() => {
              const selectedRecipientId = recipientType === "client" ? formData.clientId : formData.leadId;
              const filteredEstimates = selectedRecipientId
                ? roofEstimates.filter(e => e.clientId === selectedRecipientId)
                : roofEstimates;
              return filteredEstimates.length > 0 ? (
                <div>
                  <Label className="zf-label-row mb-1.5 block">📎 Attach Roof Estimate PDF</Label>
                  <Select value={selectedEstimateId} onValueChange={setSelectedEstimateId}>
                    <SelectTrigger className="rounded-md">
                      <SelectValue placeholder="Select a roof estimate (optional)" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No attachment</SelectItem>
                      {filteredEstimates.map(est => (
                        <SelectItem key={est.id} value={est.id}>
                          {est.address} — {est.roofAreaSqft.toFixed(0)} sq ft — ${est.totalEstimate.toFixed(0)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-[10px] text-muted-foreground mt-1">This PDF will be attached when the quote is sent via email.</p>
                </div>
              ) : (
                <p className="flex items-center gap-2 rounded-md bg-soft px-3 py-2 text-xs text-muted-foreground">
                  <Ruler size={14} className="shrink-0 text-primary" />
                  No AI roof estimate for this recipient yet. Measure the roof in the AI Roof Estimator to attach its report.
                </p>
              );
            })()}

            {/* Notes & Terms */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div><Label className="zf-label-row">Notes</Label>
                <Textarea value={formData.notes} onChange={e => setFormData(p => ({ ...p, notes: e.target.value }))}
                  placeholder="Internal notes about access, steep pitch, insurance scope, or supplements..." className="mt-1 rounded-md h-20" />
              </div>
              <div><Label className="zf-label-row">Terms & Conditions</Label>
                <Textarea value={formData.terms} onChange={e => setFormData(p => ({ ...p, terms: e.target.value }))}
                  placeholder="Material deposit, scheduling, workmanship warranty, and final payment terms..." className="mt-1 rounded-md h-20" />
              </div>
            </div>
          </div>
          <DialogFooter className={cn("zf-footer", isMobile && "flex-col")}>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving} className={cn("zf-btn zf-btn-secondary rounded-md", isMobile && "w-full")}>Cancel</Button>
            <Button type="submit" disabled={saving || !formData.title || !hasRecipient}
              className={cn("zf-btn zf-btn-primary rounded-md", isMobile && "w-full")}>
              {quote ? <><CheckCircle2 size={16} className="mr-2" />Update Quote</> : <><Plus size={16} className="mr-2" />Create Quote</>}
            </Button>
          </DialogFooter>
        </form>
          </div>
          <aside className="zf-illus-panel">
            <FormIllustration variant="estimate" size={220} />
            <div className="zf-illus-caption">
              <strong>Win more jobs</strong>
              <span>Polished quotes that speak for your craftsmanship.</span>
            </div>
          </aside>
        </div>
      </DialogContent>
    </Dialog>
  );
};

// ============================================
// QUOTE DETAIL DIALOG
// ============================================
const QuoteDetailDialog = ({ isOpen, onClose, quote, estimate, onEdit, onDelete, onSend, onConvert, onOpenEstimator }: {
  isOpen: boolean; onClose: () => void; quote: Quote | null; estimate?: RoofEstimate;
  onEdit?: () => void; onDelete?: () => void; onSend: () => void; onConvert: () => void; onOpenEstimator: () => void;
}) => {
  if (!quote) return null;
  const status = statusLabel(quote);
  const expired = isExpired(quote.validUntil, quote.status);
  const roofType = roofTypeOf(quote);
  const facts: Array<[string, string]> = [
    ["Created", formatDate(quote.createdAt)],
    ["Valid Until", formatDate(quote.validUntil)],
    ...(quote.sentAt ? [["Sent", formatDate(quote.sentAt)] as [string, string]] : []),
    ...(quote.viewCount !== undefined && quote.viewCount > 0 ? [["Viewed", `${quote.viewCount} time${quote.viewCount === 1 ? "" : "s"}`] as [string, string]] : []),
    ...(quote.lastViewedAt ? [["Last Viewed", formatDate(quote.lastViewedAt)] as [string, string]] : []),
    ...(quote.acceptedAt && !quote.signedAt ? [["Accepted On", formatDate(quote.acceptedAt)] as [string, string]] : []),
    ...(quote.signedAt ? [["Signed On", formatDate(quote.signedAt)] as [string, string]] : []),
  ];
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent data-guidance="estimate-preview" className="qt-detail sm:max-w-[640px] p-0 rounded-md overflow-hidden max-h-[90vh] overflow-y-auto">
        <div className="qt-detail-head">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <h2 className="text-xl font-bold text-foreground">{quote.quoteNumber}</h2>
              <FinChip tone={status.tone}>{quote.status.charAt(0).toUpperCase() + quote.status.slice(1)}</FinChip>
              {quote.priority === "high" && <FinChip tone="red" dot={false}>High Priority</FinChip>}
            </div>
            <p className="text-sm text-muted-foreground">{quote.title || "Untitled estimate"}</p>
          </div>
          <p className="qt-detail-total">{formatCurrency(quote.total)}</p>
        </div>
        <div className="p-6 space-y-5">
          {/* Client Info */}
          <div className="flex items-start gap-4">
            <div className="w-10 h-10 shrink-0 rounded-md bg-soft flex items-center justify-center text-sm font-semibold text-foreground">
              {getInitials(quote.clientName)}
            </div>
            <div className="min-w-0"><p className="font-medium text-foreground">{quote.clientName}</p>
              {quote.clientCompany && <p className="text-xs text-muted-foreground">{quote.clientCompany}</p>}
              {quote.clientEmail && <p className="text-xs text-muted-foreground break-all">{quote.clientEmail}</p>}
            </div>
          </div>
          {/* Job & roof */}
          <div className="qt-detail-roof">
            <img src={HOUSES[0]} alt="" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-xs text-muted-foreground">Job &amp; property</p>
              <p className="text-sm font-semibold text-foreground">{quote.projectName || "No job linked yet"}</p>
              <p className="text-xs text-muted-foreground break-words">
                {[estimate?.address, roofType, estimate ? `${Math.round(estimate.roofAreaSqft).toLocaleString("en-US")} sq ft roof` : null].filter(Boolean).join(" · ") || "Roof details come from the attached AI roof estimate."}
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={onOpenEstimator} className="shrink-0 rounded-md">
              <Ruler size={14} className="mr-1.5" />{estimate ? "Open roof estimate" : "AI Roof Estimator"}
            </Button>
          </div>
          {/* Dates */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {facts.map(([label, value]) => (
              <div key={label} className="p-3 bg-soft rounded-md"><p className="text-xs text-muted-foreground">{label}</p>
                <p className={cn("text-sm font-medium", label === "Valid Until" && expired ? "text-warning-ink" : "text-foreground")}>{value}</p>
              </div>
            ))}
          </div>
          {(quote.publicToken || quote.signedBy) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              {quote.publicToken && <div className="p-3 bg-soft rounded-md"><p className="text-xs text-muted-foreground">Share Link</p><p className="text-sm font-medium text-foreground break-all">{`${window.location.origin}/estimate/sign/${quote.publicToken}`}</p></div>}
              {quote.signedBy && <div className="p-3 bg-soft rounded-md"><p className="text-xs text-muted-foreground">Signed By</p><p className="text-sm font-medium text-foreground">{quote.signedBy}</p></div>}
            </div>
          )}
          {/* Line Items */}
          <div>
            <p className="text-sm font-semibold text-foreground mb-2">Line Items ({quote.items.length})</p>
            <div className="border border-border rounded-md overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="bg-soft text-muted-foreground">
                  <th className="text-left px-3 py-2 text-xs font-medium">Description</th>
                  <th className="text-center px-3 py-2 text-xs font-medium">Qty</th>
                  <th className="text-right px-3 py-2 text-xs font-medium">Rate</th>
                  <th className="text-right px-3 py-2 text-xs font-medium">Amount</th>
                </tr></thead>
                <tbody>
                  {quote.items.map(item => (
                    <tr key={item.id} className="border-t border-border">
                      <td className="px-3 py-2 text-foreground">{item.description}</td>
                      <td className="px-3 py-2 text-center text-muted-foreground">{item.quantity}</td>
                      <td className="px-3 py-2 text-right text-muted-foreground">{formatCurrency(item.rate)}</td>
                      <td className="px-3 py-2 text-right font-medium text-foreground">{formatCurrency(item.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="px-3 py-2 bg-soft space-y-1">
                <div className="flex justify-between text-sm"><span className="text-muted-foreground">Subtotal</span><span>{formatCurrency(quote.subtotal)}</span></div>
                <div className="flex justify-between text-sm"><span className="text-muted-foreground">Tax</span><span>{formatCurrency(quote.tax)}</span></div>
                {quote.discount > 0 && <div className="flex justify-between text-sm"><span className="text-muted-foreground">Discount</span><span className="text-success">-{formatCurrency(quote.discount)}</span></div>}
                <div className="flex justify-between text-base font-bold pt-1 border-t border-border"><span>Total</span><span className="text-primary">{formatCurrency(quote.total)}</span></div>
              </div>
            </div>
          </div>
          {/* Notes & Terms */}
          {quote.notes && <div className="p-3 bg-soft rounded-md"><p className="text-xs text-muted-foreground mb-1">Notes</p><p className="text-sm text-ink-2">{quote.notes}</p></div>}
          {quote.terms && <div className="p-3 bg-soft rounded-md"><p className="text-xs text-muted-foreground mb-1">Terms & Conditions</p><p className="text-sm text-ink-2">{quote.terms}</p></div>}
          {quote.tags && quote.tags.length > 0 && (
            <div className="flex items-center gap-2 flex-wrap">
              {quote.tags.map(tag => <Badge key={tag} variant="secondary" className="rounded-md text-xs">{tag}</Badge>)}
            </div>
          )}
        </div>
        <DialogFooter className="p-6 pt-4 gap-2 border-t border-border flex-wrap">
          {onDelete ? <Button variant="outline" onClick={onDelete} className="rounded-md text-destructive hover:bg-destructive/10">
            <Trash2 size={16} className="mr-2" />Delete
          </Button> : null}
          <div className="flex-1" />
          {canSendForSignature(quote.status) && <Button onClick={onSend} className="rounded-md"><Send size={16} className="mr-2" />Send for Signature</Button>}
          {isSignedQuote(quote.status) && !quote.linkedProjectId && <Button onClick={onConvert} className="rounded-md"><ArrowRight size={16} className="mr-2" />Convert to Job</Button>}
          {onEdit && !isSignedQuote(quote.status) && <Button onClick={onEdit} className="rounded-md"><Pencil size={16} className="mr-2" />Edit</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

// ============================================
// MAIN QUOTES PAGE
// ============================================
// Helper: map backend QuoteEntity to frontend Quote type
function mapApiQuote(q: QuoteEntity): Quote {
  const clientName = q.client?.clientName || "";
  const lead = q.lead;
  const leadName = [lead?.firstName, lead?.lastName].filter(Boolean).join(" ").trim() || lead?.companyName || "";
  const normalizedStatus = q.status.toLowerCase() === "rejected"
      ? "rejected"
      : q.status.toLowerCase();
  return {
    id: q.id,
    quoteNumber: q.quoteNumber,
    clientId: q.client?.id,
    clientName: clientName || leadName || "Unknown",
    clientEmail: q.client?.primaryEmail?.trim() || q.client?.contacts?.[0]?.email?.trim() || lead?.email?.trim() || undefined,
    clientCompany: q.client?.companyName || lead?.companyName || undefined,
    leadId: q.leadId || undefined,
    leadName: leadName || undefined,
    title: q.title || "",
    projectName: q.projectName || undefined,
    items: (q.items || []).map((item, idx) => ({
      id: `item-${idx}`,
      description: item.description,
      quantity: item.quantity,
      rate: item.unitPrice,
      amount: item.total,
    })),
    subtotal: q.subtotal,
    tax: q.taxAmount,
    taxRate: q.taxRate,
    discount: q.discountAmount,
    total: q.total,
    status: normalizedStatus as Quote["status"],
    priority: "medium",
    validUntil: q.validUntil,
    createdAt: q.createdAt,
    updatedAt: q.updatedAt,
    sentAt: q.sentAt || undefined,
    acceptedAt: q.acceptedAt || undefined,
    publicToken: q.publicToken || undefined,
    viewCount: q.viewCount ?? 0,
    firstViewedAt: q.firstViewedAt || undefined,
    lastViewedAt: q.lastViewedAt || undefined,
    signedAt: q.signedAt || undefined,
    signedBy: q.signedBy || undefined,
    signatureType: q.signatureType || undefined,
    isContract: q.isContract ?? false,
    linkedProjectId: q.linkedProjectId || undefined,
    signedPdfFileId: q.signedPdfFileId || undefined,
    notes: q.notes || undefined,
    terms: q.terms || undefined,
    currency: q.currency || "CAD",
    createdBy: "System",
    roofEstimateId: q.roofEstimateId || undefined,
  };
}

const QuotesPage = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();
  // Only offer what the role allows (#101); the API still checks every write.
  const canCreateQuotes = useCanPerformAction("quotes", "create");
  const canUpdateQuotes = useCanPerformAction("quotes", "update");
  const canDeleteQuotes = useCanPerformAction("quotes", "delete");
  const { isMobile } = useIsMobile();
  const location = useLocation();
  const routePrefix = location.pathname.startsWith("/demo") ? "/demo" : "";
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [roofEstimates, setRoofEstimates] = useState<RoofEstimate[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("all");
  const [mobileStatusTab, setMobileStatusTab] = useState<(typeof mobileQuoteTabs)[number]["value"]>("all");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [selectedQuotes, setSelectedQuotes] = useState<Set<string>>(new Set());
  const [currentQuote, setCurrentQuote] = useState<Quote | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [deleteQuoteId, setDeleteQuoteId] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [dismissedInsights, setDismissedInsights] = useState<string[]>([]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [isOffline, setIsOffline] = useState(
    typeof window !== "undefined" ? !window.navigator.onLine : false
  );
  const itemsPerPage = 10;

  // Fetch quotes from API
  const fetchQuotes = useCallback(async () => {
    try {
      setLoading(true);
      const result = await getAllQuotes();
      setQuotes(result.map(mapApiQuote));
    } catch (err) {
      console.error("Failed to load quotes:", err);
      toast({ title: "Error", description: "Failed to load quotes", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  const { handlers, pullDistance, isRefreshing } = usePullToRefresh({
    enabled: isMobile,
    onRefresh: fetchQuotes,
  });

  useEffect(() => { fetchQuotes(); }, [fetchQuotes]);

  // AI roof estimates attached to estimates: shown as the property / roof line.
  useEffect(() => {
    let cancelled = false;
    Promise.resolve()
      .then(() => getEstimates())
      .then((data) => { if (!cancelled) setRoofEstimates(Array.isArray(data) ? data : []); })
      .catch(() => { });
    return () => { cancelled = true; };
  }, []);
  const estimateById = useMemo(() => new Map(roofEstimates.map((estimate) => [estimate.id, estimate])), [roofEstimates]);
  const estimateFor = (quote: Quote | null) => (quote?.roofEstimateId ? estimateById.get(quote.roofEstimateId) : undefined);
  const openEstimator = (quote: Quote | null) => {
    const estimate = estimateFor(quote);
    navigate(estimate ? `${routePrefix}/roof-estimator/${estimate.id}/edit` : `${routePrefix}/roof-estimator`);
  };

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

  useEffect(() => {
    if (searchParams.get("action") === "create") {
      setCurrentQuote(null);
      setIsFormOpen(true);
    }
  }, [searchParams]);

  useEffect(() => {
    const requestedQuoteId = searchParams.get("quoteId");
    if (!requestedQuoteId || quotes.length === 0) {
      return;
    }

    const requestedQuote = quotes.find((quote) => quote.id === requestedQuoteId);
    if (requestedQuote) {
      setCurrentQuote(requestedQuote);
      setIsDetailOpen(true);
    }
  }, [quotes, searchParams]);

  const closeQuoteForm = () => {
    setIsFormOpen(false);
    setCurrentQuote(null);
    if (searchParams.get("action") === "create") {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete("action");
      setSearchParams(nextParams, { replace: true });
    }
  };

  const closeQuoteDetail = () => {
    setIsDetailOpen(false);
    if (searchParams.get("quoteId")) {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete("quoteId");
      setSearchParams(nextParams, { replace: true });
    }
  };

  // Stats
  const stats = useMemo(() => {
    const totalValue = quotes.reduce((s, q) => s + q.total, 0);
    const acceptedValue = quotes.filter(q => isSignedQuote(q.status)).reduce((s, q) => s + q.total, 0);
    const pendingValue = quotes.filter(q => ["draft", "sent", "viewed"].includes(q.status)).reduce((s, q) => s + q.total, 0);
    const conversionRate = quotes.length > 0 ? Math.round(((quotes.filter(q => isSignedQuote(q.status)).length) / quotes.length) * 100) : 0;
    const avgValue = quotes.length > 0 ? totalValue / quotes.length : 0;
    const expiringSoonCount = quotes.filter(q => {
      const d = getDaysUntilExpiry(q.validUntil);
      return d !== null && d >= 0 && d <= 7 && !isSignedQuote(q.status) && !isRejectedQuote(q.status) && q.status !== "expired";
    }).length;
    return { totalValue, acceptedValue, pendingValue, conversionRate, avgValue, expiringSoonCount, totalCount: quotes.length };
  }, [quotes]);

  // AI Insights
  const aiInsights = useMemo(() => getAiInsights(quotes).filter(i => !dismissedInsights.includes(i.id)), [quotes, dismissedInsights]);

  // Filtered quotes
  const filteredQuotes = useMemo(() => {
    let result = [...quotes];
    const activeStatusFilter = isMobile ? mobileStatusTab : statusFilter;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter(qt => qt.quoteNumber.toLowerCase().includes(q) || qt.title.toLowerCase().includes(q) || qt.clientName.toLowerCase().includes(q));
    }
    if (activeStatusFilter !== "all") {
      result = result.filter((qt) => {
        if (activeStatusFilter === "accepted") {
          return isSignedQuote(qt.status);
        }
        return qt.status === activeStatusFilter;
      });
    }
    if (dateFilter !== "all") {
      const now = new Date();
      result = result.filter(qt => {
        const created = new Date(qt.createdAt);
        const diff = (now.getTime() - created.getTime()) / 86400000;
        if (dateFilter === "today") return diff < 1;
        if (dateFilter === "week") return diff < 7;
        if (dateFilter === "month") return diff < 30;
        if (dateFilter === "quarter") return diff < 90;
        if (dateFilter === "year") return diff < 365;
        return true;
      });
    }
    return result;
  }, [dateFilter, isMobile, mobileStatusTab, quotes, searchQuery, statusFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [dateFilter, mobileStatusTab, searchQuery, statusFilter]);

  const totalPages = Math.ceil(filteredQuotes.length / itemsPerPage);
  useEffect(() => {
    setCurrentPage((page) => Math.min(page, Math.max(1, totalPages)));
  }, [totalPages]);
  const paginatedQuotes = filteredQuotes.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  // Handlers
  const handleCreateQuote = async (data: Partial<Quote>) => {
    try {
      const apiPayload: Record<string, unknown> = {
        title: data.title?.trim() || null,
        projectName: data.projectName?.trim() || null,
        clientId: data.clientId || null,
        leadId: data.leadId || null,
        validUntil: data.validUntil || new Date(Date.now() + 30 * 86400000).toISOString(),
        currency: data.currency || "CAD",
        taxRate: data.taxRate,
        discountAmount: data.discount || 0,
        notes: data.notes,
        terms: data.terms,
        items: (data.items || []).map((item, idx) => ({
          description: item.description,
          quantity: item.quantity,
          unitPrice: item.rate,
          total: item.amount,
          sortOrder: idx,
        })),
        roofEstimateId: data.roofEstimateId || null,
      };
      await createQuote(apiPayload);
      toast({ title: "Quote Created", description: "New quote has been created successfully." });
      fetchQuotes();
      return true;
    } catch (err) {
      console.error("Failed to create quote:", err);
      toast({ title: "Error", description: "Failed to create quote", variant: "destructive" });
      return false;
    }
  };

  const handleEditQuote = async (data: Partial<Quote>) => {
    if (!currentQuote) return false;
    try {
      const apiPayload: Record<string, unknown> = {
        title: data.title?.trim() || null,
        projectName: data.projectName?.trim() || null,
        clientId: data.clientId || null,
        leadId: data.leadId || null,
        validUntil: data.validUntil,
        currency: data.currency || "CAD",
        taxRate: data.taxRate,
        discountAmount: data.discount || 0,
        notes: data.notes,
        terms: data.terms,
        items: (data.items || []).map((item, idx) => ({
          description: item.description,
          quantity: item.quantity,
          unitPrice: item.rate,
          total: item.amount,
          sortOrder: idx,
        })),
        roofEstimateId: data.roofEstimateId || null,
      };
      await updateQuote(currentQuote.id, apiPayload);
      toast({ title: "Quote Updated", description: `${currentQuote.quoteNumber} has been updated.` });
      fetchQuotes();
      return true;
    } catch (err) {
      console.error("Failed to update quote:", err);
      toast({ title: "Error", description: "Failed to update quote", variant: "destructive" });
      return false;
    }
  };

  const handleDeleteQuote = async () => {
    if (!deleteQuoteId) return;
    const qt = quotes.find(q => q.id === deleteQuoteId);
    try {
      await deleteQuoteApi(deleteQuoteId);
      setQuotes(prev => prev.filter(q => q.id !== deleteQuoteId));
      setDeleteQuoteId(null);
      setIsDetailOpen(false);
      toast({ title: "Quote Deleted", description: `${qt?.quoteNumber || "Quote"} has been deleted.` });
    } catch (err) {
      console.error("Failed to delete quote:", err);
      toast({ title: "Error", description: "Failed to delete quote", variant: "destructive" });
    }
  };

  const handleSendQuote = async (quoteId: string) => {
    try {
      await sendQuoteEmail(quoteId);
      await fetchQuotes();
      toast({ title: "Signature Request Sent", description: "Estimate link has been emailed to the recipient." });
    } catch (err: any) {
      console.error("Failed to send quote:", err);
      const msg = err?.response?.data?.message || "Failed to send signature request";
      toast({ title: "Error", description: msg, variant: "destructive" });
    }
  };

  const handleConvertToJob = async (quoteId: string) => {
    try {
      const project = await createProjectFromQuote(quoteId);
      setQuotes(prev => prev.map(q => q.id === quoteId ? { ...q, linkedProjectId: project.id } : q));
      toast({ title: "Converted to Job", description: "Signed estimate has been converted into a job." });
      navigate(`/projects/${project.id}`);
    } catch (err) {
      console.error("Failed to convert estimate into job:", err);
      toast({ title: "Error", description: "Failed to convert estimate into a job", variant: "destructive" });
    }
  };

  const handleDuplicate = async (quoteId: string) => {
    const original = quotes.find(q => q.id === quoteId);
    if (!original) return;
    try {
      const apiPayload: Record<string, unknown> = {
        title: original.title || null,
        projectName: original.projectName || null,
        clientId: original.clientId || null,
        leadId: original.leadId || null,
        validUntil: new Date(Date.now() + 30 * 86400000).toISOString(),
        currency: original.currency || "CAD",
        taxRate: original.taxRate,
        discountAmount: original.discount || 0,
        notes: original.notes,
        terms: original.terms,
        items: (original.items || []).map((item, idx) => ({
          description: item.description,
          quantity: item.quantity,
          unitPrice: item.rate,
          total: item.amount,
          sortOrder: idx,
        })),
      };
      await createQuote(apiPayload);
      toast({ title: "Quote Duplicated", description: `New quote created from ${original.quoteNumber}.` });
      fetchQuotes();
    } catch (err) {
      console.error("Failed to duplicate quote:", err);
      toast({ title: "Error", description: "Failed to duplicate quote", variant: "destructive" });
    }
  };

  const handleBulkDelete = async () => {
    try {
      await Promise.allSettled(Array.from(selectedQuotes).map(id => deleteQuoteApi(id)));
      setQuotes(prev => prev.filter(q => !selectedQuotes.has(q.id)));
      toast({ title: "Quotes Deleted", description: `${selectedQuotes.size} quotes deleted.` });
      setSelectedQuotes(new Set());
    } catch (err) {
      console.error("Failed to bulk delete:", err);
      toast({ title: "Error", description: "Failed to delete some quotes", variant: "destructive" });
    }
  };

  const handleBulkSend = async () => {
    const sendableIds = Array.from(selectedQuotes).filter(id => canSendForSignature(quotes.find(q => q.id === id)?.status));
    try {
      await Promise.allSettled(sendableIds.map(id => sendQuoteEmail(id)));
      await fetchQuotes();
      toast({ title: "Signature Requests Sent", description: "Selected estimates have been sent for signature." });
      setSelectedQuotes(new Set());
    } catch (err) {
      console.error("Failed to bulk send:", err);
      toast({ title: "Error", description: "Failed to send some signature requests", variant: "destructive" });
    }
  };

  const handleExport = () => {
    const data = filteredQuotes.map((quote) => ({
      "Quote #": quote.quoteNumber,
      Recipient: quote.leadId ? quote.leadName || quote.clientName : quote.clientName,
      Status: quote.status,
      "Valid Until": localDateInput(quote.validUntil),
      Total: Number(quote.total || 0).toFixed(2),
    }));

    // Quote every cell so commas (names, dates) and quotes don't break columns.
    const cell = (value: unknown) => `"${String(value ?? "").replace(/"/g, '""')}"`;
    const csv = [
      Object.keys(data[0] || {}).map(cell).join(","),
      ...data.map((row) => Object.values(row).map(cell).join(",")),
    ].join("\n");

    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "quotes.csv";
    anchor.click();

    toast({ title: "Exported", description: "Quotes exported to CSV successfully." });
  };

  const handleMobileQuickAction = (quote: Quote) => {
    if (canSendForSignature(quote.status)) {
      handleSendQuote(quote.id);
      return;
    }
    if (isSignedQuote(quote.status) && !quote.linkedProjectId) {
      handleConvertToJob(quote.id);
      return;
    }
    setCurrentQuote(quote);
    setIsDetailOpen(true);
  };

  const toggleSelectAll = (checked: boolean) => {
    if (checked) setSelectedQuotes(new Set(paginatedQuotes.map(q => q.id)));
    else setSelectedQuotes(new Set());
  };


  const openCreate = () => { setCurrentQuote(null); setIsFormOpen(true); };
  const insightTone: Record<string, string> = { warning: "warn", success: "ok", info: "info", danger: "danger" };
  const insightIcon: Record<string, string> = { warning: "info", success: "checkCircle", info: "zap", danger: "close" };
  const showingFrom = filteredQuotes.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1;
  const showingTo = Math.min(currentPage * itemsPerPage, filteredQuotes.length);

  const pager = (
    <div className="pager">
      <span>Showing <b>{showingFrom}-{showingTo}</b> of <b>{filteredQuotes.length}</b></span>
      {totalPages > 1 && (
        <div className="pager-btns">
          <TplButton variant="outline" size="sm" disabled={currentPage === 1} onClick={() => setCurrentPage((page) => Math.max(1, page - 1))} aria-label="Previous page">
            <Icon name="chevLeft" size={15} />
          </TplButton>
          {!isMobile && Array.from({ length: totalPages }, (_, i) => (
            <TplButton key={i} variant={currentPage === i + 1 ? "default" : "outline"} size="sm" onClick={() => setCurrentPage(i + 1)} aria-current={currentPage === i + 1 ? "page" : undefined}>
              {i + 1}
            </TplButton>
          ))}
          <TplButton variant="outline" size="sm" disabled={currentPage === totalPages} onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))} aria-label="Next page">
            <Icon name="chevRight" size={15} />
          </TplButton>
        </div>
      )}
    </div>
  );

  const emptyState = (
    <div className="empty qt-empty">
      <Illustration name="estimateSheet" />
      <strong>No quotes found</strong>
      <p>{quotes.length === 0 ? "Create your first roofing estimate to get started, or measure a roof with the AI Roof Estimator." : "No estimates match the current search and filters."}</p>
      <div className="qt-empty-actions">
        <TplButton onClick={openCreate}>
          <Icon name="plus" size={16} stroke={2.4} />Create Quote
        </TplButton>
        <TplButton variant="outline" onClick={() => openEstimator(null)}>
          <Icon name="target" size={16} />AI Roof Estimator
        </TplButton>
      </div>
    </div>
  );

  return (
    <div
      className="qt-ptr"
      onTouchStart={isMobile ? handlers.onTouchStart : undefined}
      onTouchMove={isMobile ? handlers.onTouchMove : undefined}
      onTouchEnd={isMobile ? handlers.onTouchEnd : undefined}
    >
      <FinPage className="qt-page" testId="quotes-page">
          <PullToRefreshIndicator pullDistance={pullDistance} isRefreshing={isRefreshing} />

          {isOffline && (
            <div role="status" className="fin-alert warn">
              <Icon name="info" size={16} />
              <span>You&apos;re offline. Showing the latest loaded quotes until the connection comes back.</span>
            </div>
          )}

          {/* Template page head (title keeps "Quotes" for existing heading lookups). */}
          <PageHead
            title="Estimates & Quotes"
            eyebrow="Finance"
            sub={`${stats.totalCount} quotes · Pipeline value ${formatCurrency(stats.totalValue)}`}
          >
            <TplButton variant="outline" onClick={() => fetchQuotes()} disabled={loading}>
              <Icon name="refresh" size={16} className={loading ? "fin-spin" : undefined} />Refresh
            </TplButton>
            {isMobile ? (
              <TplButton variant="outline" size="icon" onClick={() => setFiltersOpen(true)} aria-label="Filter quotes">
                <Icon name="filter" size={16} />
              </TplButton>
            ) : (
              <>
                <TplButton variant="outline" onClick={() => openEstimator(null)}>
                  <Icon name="target" size={16} />AI Roof Estimator
                </TplButton>
                <TplButton variant="outline" onClick={handleExport}>
                  <Icon name="download" size={16} />Export
                </TplButton>
                {canCreateQuotes ? (
                  <TplButton onClick={openCreate}>
                    <Icon name="plus" size={16} stroke={2.4} />New Quote
                  </TplButton>
                ) : null}
              </>
            )}
          </PageHead>

          {/* AI Insights — derived from the loaded estimates */}
          {aiInsights.length > 0 && (
              <FinCard title={<span className="qt-insight-title"><Icon name="sparkle" size={16} /> AI Insights</span>} className="fin-insights">
                <div className="fin-insight-grid">
                  {aiInsights.map(insight => (
                    <div key={insight.id} className={cn("fin-alert", insightTone[insight.type])}>
                      <Icon name={insightIcon[insight.type] ?? "info"} size={16} />
                      <div className="fin-insight-text">
                        <strong>{insight.title}</strong>
                        <span>{insight.message}</span>
                      </div>
                      <TplButton variant="ghost" size="icon" onClick={() => setDismissedInsights(p => [...p, insight.id])} aria-label={`Dismiss ${insight.title}`}>
                        <Icon name="close" size={13} stroke={2.4} />
                      </TplButton>
                    </div>
                  ))}
                </div>
              </FinCard>
          )}

          {/* KPI strip (template Contacts `.ct-kpis`) */}
          <div className="ct-kpis qt-kpis" style={{ "--n": 6 } as CSSProperties}>
            <StatCard title="Total Pipeline" value={formatCurrency(stats.totalValue)} subtitle={`${stats.totalCount} quotes`} icon="dollar" color="purple" delay={0} />
            <StatCard title="Signed Value" value={formatCurrency(stats.acceptedValue)} subtitle="Contracts ready to convert" icon="checkCircle" color="green" delay={0.05} />
            <StatCard title="Pending" value={formatCurrency(stats.pendingValue)} subtitle="Awaiting response" icon="clock" color="gold" delay={0.1} />
            <StatCard title="Win Rate" value={`${stats.conversionRate}%`} subtitle="Conversion rate" icon="target" color="teal" ring={Math.max(0, Math.min(1, stats.conversionRate / 100))} delay={0.15} />
            <StatCard title="Avg. Value" value={formatCurrency(stats.avgValue)} subtitle="Per quote" icon="trend" color="blue" delay={0.2} />
            <StatCard title="Expiring Soon" value={stats.expiringSoonCount} subtitle="Within 7 days" icon="calendar" color="red" delay={0.25} />
          </div>

          {isMobile ? (
            <>
              <FinCard className="ct-table-card">
                <FinToolbar>
                  <FinSearch value={searchQuery} onChange={setSearchQuery} placeholder="Search quotes..." className="grow" />
                  <TplButton type="button" variant="outline" onClick={() => setFiltersOpen(true)}>
                    <Icon name="filter" size={16} />Filter
                  </TplButton>
                </FinToolbar>
                <div className="fin-filters">
                  <Tabs value={mobileStatusTab} onValueChange={(value) => setMobileStatusTab(value as (typeof mobileQuoteTabs)[number]["value"])}>
                    <TabsList className="fin-tabs">
                      {mobileQuoteTabs.map((tab) => (
                        <TabsTrigger key={tab.value} value={tab.value}>
                          {tab.label}
                        </TabsTrigger>
                      ))}
                    </TabsList>
                  </Tabs>
                  <p className="muted fin-hint">
                    Swipe right to view, swipe left to delete, and long press a quote to start multi-select.
                  </p>
                </div>

                {selectedQuotes.size > 0 && (
                  <div className="bulkbar">
                    <span className="grow">{selectedQuotes.size} selected</span>
                    <TplButton size="sm" onClick={handleBulkSend}>
                      <Icon name="send" size={14} />Send
                    </TplButton>
                    {canDeleteQuotes ? (
                      <TplButton size="sm" variant="destructive" onClick={handleBulkDelete}>
                        <Icon name="trash" size={14} />Delete
                      </TplButton>
                    ) : null}
                  </div>
                )}

                {loading ? (
                  <FinLoading label="Loading quotes..." />
                ) : filteredQuotes.length === 0 ? (
                  emptyState
                ) : (
                  <div className="fin-m-list">
                    {paginatedQuotes.map((quote) => {
                      const isSelected = selectedQuotes.has(quote.id);
                      return (
                        <SwipeActionCard
                          key={quote.id}
                          onView={() => { setCurrentQuote(quote); setIsDetailOpen(true); }}
                          onDelete={() => {
                            if (canDeleteQuotes) setDeleteQuoteId(quote.id);
                            else toast({ title: "Not allowed", description: "Your role can't delete quotes.", variant: "destructive" });
                          }}
                          onLongPress={() => {
                            const nextSelection = new Set(selectedQuotes);
                            if (isSelected) nextSelection.delete(quote.id);
                            else nextSelection.add(quote.id);
                            setSelectedQuotes(nextSelection);
                          }}
                          primaryLabel="View"
                          secondaryLabel="Delete"
                        >
                          <MobileQuoteCard
                            quote={quote}
                            isSelected={isSelected}
                            onTap={() => { setCurrentQuote(quote); setIsDetailOpen(true); }}
                            onQuickAction={() => handleMobileQuickAction(quote)}
                          />
                        </SwipeActionCard>
                      );
                    })}
                  </div>
                )}

                {pager}
              </FinCard>

              <TplButton
                type="button"
                size="icon"
                onClick={openCreate}
                aria-label="Create quote"
                className="mobile-create-fab fin-fab"
              >
                <Icon name="plus" size={22} stroke={2.4} />
              </TplButton>
            </>
          ) : (
          <FinCard className="ct-table-card">
            <FinToolbar>
              <FinSearch value={searchQuery} onChange={(value) => { setSearchQuery(value); setCurrentPage(1); }} placeholder="Search quotes..." />
              <span className="grow" />
              <Select value={statusFilter} onValueChange={v => { setStatusFilter(v); setCurrentPage(1); }}>
                <SelectTrigger className="w-[160px]" aria-label="Filter by status"><SelectValue /></SelectTrigger>
                <SelectContent>{quoteStatusOptions.map(opt => (
                  <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                ))}</SelectContent>
              </Select>
              <Select value={dateFilter} onValueChange={v => { setDateFilter(v); setCurrentPage(1); }}>
                <SelectTrigger className="w-[140px]" aria-label="Filter by date"><SelectValue /></SelectTrigger>
                <SelectContent>{dateFilterOptions.map(opt => (
                  <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                ))}</SelectContent>
              </Select>
              <Segmented
                size="sm"
                iconOnly
                label="View"
                value={viewMode}
                onChange={(value: "list" | "grid") => setViewMode(value)}
                items={[
                  { value: "list", label: "List view", icon: "list" },
                  { value: "grid", label: "Grid view", icon: "grid" },
                ]}
              />
            </FinToolbar>

            {selectedQuotes.size > 0 && (
              <div className="bulkbar">
                <span className="grow">{selectedQuotes.size} selected</span>
                <TplButton size="sm" variant="outline" onClick={handleBulkSend}>
                  <Icon name="send" size={14} />Send for Signature
                </TplButton>
                {canDeleteQuotes ? (
                  <TplButton size="sm" variant="destructive" onClick={handleBulkDelete}>
                    <Icon name="trash" size={14} />Delete Selected
                  </TplButton>
                ) : null}
                <TplButton size="sm" variant="ghost" onClick={() => setSelectedQuotes(new Set())}>
                  Clear Selection
                </TplButton>
              </div>
            )}

            {loading ? (
              <FinLoading label="Loading quotes..." />
            ) : filteredQuotes.length === 0 ? (
              emptyState
            ) : viewMode === "list" ? (
              <>
                <div className="table-wrap">
                  <table className="table qt-table">
                    <thead>
                      <tr>
                        <th className="td-menu">
                          <Checkbox checked={selectedQuotes.size === paginatedQuotes.length && paginatedQuotes.length > 0}
                            onCheckedChange={toggleSelectAll}
                            className="touch-exempt"
                            aria-label="Select all quotes on this page" />
                        </th>
                        <th>Quote</th>
                        <th>Client / Lead</th>
                        <th className="qt-job-col">Job &amp; Roof</th>
                        <th>Valid Until</th>
                        <th>Status</th>
                        <th className="num">Amount</th>
                        <th className="num">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      <AnimatePresence>
                        {paginatedQuotes.map(q => (
                          <QuoteRow key={q.id} quote={q}
                            estimate={estimateFor(q)}
                            isSelected={selectedQuotes.has(q.id)}
                            onSelect={(checked) => {
                              const nextIds = new Set(selectedQuotes);
                              if (checked) nextIds.add(q.id);
                              else nextIds.delete(q.id);
                              setSelectedQuotes(nextIds);
                            }}
                            onView={() => { setCurrentQuote(q); setIsDetailOpen(true); }}
                            onEdit={canUpdateQuotes ? () => { setCurrentQuote(q); setIsFormOpen(true); } : undefined}
                            onDelete={canDeleteQuotes ? () => setDeleteQuoteId(q.id) : undefined}
                            onSend={() => handleSendQuote(q.id)}
                            onDuplicate={canCreateQuotes ? () => handleDuplicate(q.id) : undefined}
                            onConvert={() => handleConvertToJob(q.id)} />
                        ))}
                      </AnimatePresence>
                    </tbody>
                  </table>
                </div>
                {pager}
              </>
            ) : (
              <>
                <div className="co-grid qt-grid">
                  {paginatedQuotes.map((q, index) => (
                    <QuoteCard key={q.id} quote={q} index={index}
                      estimate={estimateFor(q)}
                      isSelected={selectedQuotes.has(q.id)}
                      onSelect={(checked) => {
                        const nextIds = new Set(selectedQuotes);
                        if (checked) nextIds.add(q.id);
                        else nextIds.delete(q.id);
                        setSelectedQuotes(nextIds);
                      }}
                      onView={() => { setCurrentQuote(q); setIsDetailOpen(true); }}
                      onEdit={canUpdateQuotes ? () => { setCurrentQuote(q); setIsFormOpen(true); } : undefined}
                      onDelete={canDeleteQuotes ? () => setDeleteQuoteId(q.id) : undefined}
                      onSend={() => handleSendQuote(q.id)}
                      onConvert={() => handleConvertToJob(q.id)} />
                  ))}
                </div>
                {pager}
              </>
            )}
          </FinCard>
          )}

          <Drawer open={isMobile && filtersOpen} onOpenChange={setFiltersOpen}>
            <DrawerContent className="max-h-[85dvh] rounded-t-[24px] border-none bg-card px-0">
              <DrawerHeader className="px-5 pb-2 text-left">
                <DrawerTitle className="text-foreground">Filter Quotes</DrawerTitle>
                <DrawerDescription>
                  Refine the mobile quotes list by date range or export the current results.
                </DrawerDescription>
              </DrawerHeader>
              <div className="space-y-5 px-5 pb-6 pt-2">
                <div className="space-y-2">
                  <label className="text-sm font-medium text-ink-2">Date range</label>
                  <Select value={dateFilter} onValueChange={setDateFilter}>
                    <SelectTrigger className="h-11 rounded-xl border-border">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                      {dateFilterOptions.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-ink-2">Export</label>
                  <Button type="button" variant="outline" onClick={handleExport} className="h-11 w-full rounded-xl border-border">
                    <Download size={16} className="mr-2" />
                    Export current results
                  </Button>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-ink-2">Roof measurements</label>
                  <Button type="button" variant="outline" onClick={() => openEstimator(null)} className="h-11 w-full rounded-xl border-border">
                    <Ruler size={16} className="mr-2" />
                    Open AI Roof Estimator
                  </Button>
                </div>
              </div>
              <DrawerFooter className="border-t border-border bg-card px-5 pb-6 pt-4">
                <Button type="button" variant="outline" className="h-11 rounded-xl" onClick={() => { setDateFilter("all"); setFiltersOpen(false); }}>
                  Clear filters
                </Button>
                <Button type="button" className="h-11 rounded-xl" onClick={() => setFiltersOpen(false)}>
                  Apply
                </Button>
              </DrawerFooter>
            </DrawerContent>
          </Drawer>
      </FinPage>

      {/* Dialogs */}
      <QuoteFormDialog isOpen={isFormOpen} onClose={closeQuoteForm}
        quote={currentQuote} onSubmit={currentQuote ? handleEditQuote : handleCreateQuote} />

      <QuoteDetailDialog isOpen={isDetailOpen} onClose={closeQuoteDetail} quote={currentQuote}
        estimate={estimateFor(currentQuote)}
        onEdit={canUpdateQuotes ? () => { setIsDetailOpen(false); setIsFormOpen(true); } : undefined}
        onDelete={canDeleteQuotes ? () => { setIsDetailOpen(false); if (currentQuote) setDeleteQuoteId(currentQuote.id); } : undefined}
        onSend={() => { if (currentQuote) handleSendQuote(currentQuote.id); setIsDetailOpen(false); }}
        onConvert={() => { if (currentQuote) handleConvertToJob(currentQuote.id); }}
        onOpenEstimator={() => { const target = currentQuote; closeQuoteDetail(); openEstimator(target); }} />

      <AlertDialog open={!!deleteQuoteId} onOpenChange={() => setDeleteQuoteId(null)}>
        <AlertDialogContent className="rounded-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Quote</AlertDialogTitle>
            <AlertDialogDescription>Are you sure you want to delete this quote? This action cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-md">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteQuote} className="bg-destructive text-destructive-foreground hover:bg-destructive/90 rounded-md">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default QuotesPage;
