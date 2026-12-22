// src/pages/InvoicePage.tsx
import { useCallback, useEffect, useMemo, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
// import { Sidebar } from "@/components/Sidebar"; // Removed: global sidebar in App.tsx
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuCheckboxItem,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { FormIllustration } from "@/components/forms/FormIllustration";
import { NotificationBell } from "@/components/NotificationBell";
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
import { getAllInvoices, getInvoiceById, deleteInvoice, createInvoice, downloadInvoicePdf, recordInvoicePayment, sendInvoice, invoiceErrorMessage, buildDuplicateInvoicePayload } from "@/services/invoiceService";
import { printInvoiceDocument } from "@/features/invoices/utils/invoice-print";
import { useIsMobile } from "@/hooks/useIsMobile";
import {
  ListCardSkeleton,
  PullToRefreshIndicator,
  SwipeActionCard,
  usePullToRefresh,
} from "@/features/clients/components/responsive-helpers";
import {
  Bell,
  Plus,
  Loader2,
  Eye,
  Pencil,
  Trash2,
  Search,
  User,
  Users,
  Building2,
  MoreHorizontal,
  MoreVertical,
  Filter,
  LayoutGrid,
  List,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
  Upload,
  RefreshCw,
  X,
  Sparkles,
  ArrowUpDown,
  Copy,
  ExternalLink,
  Calendar,
  Star,
  StarOff,
  Clock,
  FileSpreadsheet,
  FileText,
  Columns,
  CalendarDays,
  DollarSign,
  TrendingUp,
  TrendingDown,
  ArrowUp,
  ArrowDown,
  Activity,
  Zap,
  Send,
  Mail,
  Printer,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Clock3,
  Receipt,
  CreditCard,
  Wallet,
  BanknoteIcon,
  PiggyBank,
  CircleDot,
  BadgeCheck,
  FileDown,
  FilePlus,
  History,
  AlertTriangle,
  IndianRupee,
  Hash,
  Settings,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useCanPerformAction, useHasPermission } from "@/hooks/usePermissionAccess";
import { isDemoPath } from "@/features/demo/DemoContext";
import { resolveCrmPage } from "@/config/crm-pages";
import { Avatar, Card, CardHead, Chip, PageHead, Progress, Ring, Segmented } from "@/components/planora/tpl/ui";
import TplIcon from "@/components/planora/tpl/Icon";
import Illustration from "@/components/planora/tpl/Illustrations";
import { Sparkline } from "@/components/planora/tpl/Charts";
import "./finance-tpl/finance-tpl.css";
import "./invoices-planora.css";

// ============================================
// TYPES
// ============================================

interface Invoice {
  id: string;
  invoiceNumber: string;
  clientId?: string;
  clientName: string;
  clientEmail?: string;
  invoiceDate: string;
  dueDate?: string;
  status: string;
  subtotal?: number;
  tax?: number;
  taxRate?: number | null;
  discount?: number;
  total: number;
  amountPaid?: number;
  notes?: string;
  items?: InvoiceItem[];
  createdAt?: string;
  sentAt?: string;
  paidAt?: string;
  payments?: InvoicePayment[];
  lastSent?: string;
  paymentMethod?: string;
  currency?: string;
  /** Roofing job the invoice bills (project name or invoice title). */
  jobLabel?: string;
  /** Job-site / property address. */
  propertyLabel?: string;
}

interface InvoiceItem {
  id: string | number;
  description: string;
  quantity: number;
  rate: number;
  amount: number;
}

interface InvoicePayment {
  id: string;
  amount: number;
  paymentMethod: string;
  paymentDate: string;
  reference?: string | null;
  notes?: string | null;
}

interface AppUser {
  firstName: string;
  lastName: string;
}

// ============================================
// CONSTANTS
// ============================================

const statusOptions = [
  { value: "all", label: "All Status", icon: CircleDot },
  { value: "draft", label: "Draft", icon: FileText, color: "slate" },
  { value: "sent", label: "Sent", icon: Send, color: "blue" },
  { value: "viewed", label: "Viewed", icon: Eye, color: "purple" },
  { value: "paid", label: "Paid", icon: CheckCircle2, color: "green" },
  { value: "partial", label: "Partially Paid", icon: Clock3, color: "amber" },
  { value: "overdue", label: "Overdue", icon: AlertTriangle, color: "red" },
  { value: "cancelled", label: "Cancelled", icon: XCircle, color: "slate" },
];

const dateFilterOptions = [
  { value: "all", label: "All Time" },
  { value: "today", label: "Today" },
  { value: "week", label: "This Week" },
  { value: "month", label: "This Month" },
  { value: "quarter", label: "This Quarter" },
  { value: "year", label: "This Year" },
];

const mobileStatusTabs = [
  { value: "all", label: "All" },
  { value: "draft", label: "Draft" },
  { value: "sent", label: "Sent" },
  { value: "paid", label: "Paid" },
  { value: "overdue", label: "Overdue" },
] as const;

const backendStatusToUi: Record<string, string> = {
  DRAFT: "Draft",
  SENT: "Sent",
  VIEWED: "Viewed",
  PAID: "Paid",
  PARTIALLY_PAID: "Partial",
  OVERDUE: "Overdue",
  CANCELLED: "Cancelled",
  REFUNDED: "Refunded",
};

const paymentMethodMap: Record<string, "CASH" | "CREDIT_CARD" | "CHECK" | "BANK_TRANSFER" | "E_TRANSFER" | "OTHER"> = {
  cash: "CASH",
  card: "CREDIT_CARD",
  cheque: "CHECK",
  bank_transfer: "BANK_TRANSFER",
  upi: "E_TRANSFER",
};

// ============================================
// UTILITY FUNCTIONS
// ============================================

const getInitials = (name: string) => {
  if (!name) return "??";
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
};

const formatCurrency = (amount?: number, currency = "CAD") => {
  if (amount === undefined || amount === null) return "$0.00";
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
};

const formatDate = (dateString: string) => {
  if (!dateString) return "-";
  const date = new Date(dateString);
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const getRelativeTime = (dateString?: string) => {
  if (!dateString) return "-";
  const date = new Date(dateString);
  const now = new Date();
  const diffInDays = Math.floor(
    (now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24)
  );

  if (diffInDays === 0) return "Today";
  if (diffInDays === 1) return "Yesterday";
  if (diffInDays < 7) return `${diffInDays} days ago`;
  if (diffInDays < 30) return `${Math.floor(diffInDays / 7)} weeks ago`;
  return formatDate(dateString);
};

const getDaysUntilDue = (dueDate?: string) => {
  if (!dueDate) return null;
  const due = new Date(dueDate);
  const now = new Date();
  const diffInDays = Math.floor(
    (due.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
  );
  return diffInDays;
};

const getStatusConfig = (status: string) => {
  const configs: Record<string, { bg: string; text: string; dot: string; icon: LucideIcon }> = {
    draft: { bg: "bg-white/5", text: "text-ink-2", dot: "bg-slate-400", icon: FileText },
    sent: { bg: "bg-blue-100", text: "text-primary", dot: "bg-primary", icon: Send },
    viewed: { bg: "bg-purple-100", text: "text-purple-600", dot: "bg-purple-500", icon: Eye },
    paid: { bg: "bg-green-100", text: "text-green-600", dot: "bg-green-500", icon: CheckCircle2 },
    partial: { bg: "bg-amber-100", text: "text-amber-600", dot: "bg-amber-500", icon: Clock3 },
    overdue: { bg: "bg-red-100", text: "text-red-600", dot: "bg-red-500", icon: AlertTriangle },
    cancelled: { bg: "bg-white/5", text: "text-muted-foreground", dot: "bg-slate-400", icon: XCircle },
  };
  return configs[status?.toLowerCase()] || configs.draft;
};

const isOverdue = (dueDate?: string, status?: string) => {
  if (!dueDate || status?.toLowerCase() === "paid" || status?.toLowerCase() === "cancelled") {
    return false;
  }
  return new Date(dueDate) < new Date();
};

const firstText = (...values: unknown[]) => {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
};

const invoiceJobLabel = (inv: any) =>
  firstText(inv?.project?.name, inv?.project?.title, inv?.projectName, inv?.jobName, inv?.title);

const invoicePropertyLabel = (inv: any) => {
  const site = [inv?.project, inv?.clientAddress, inv?.client].find(
    (entry) => entry && typeof entry === "object" && firstText(entry.address, entry.streetAddress, entry.siteAddress),
  );
  if (!site) return "";
  return [firstText(site.siteAddress, site.address, site.streetAddress), firstText(site.city)].filter(Boolean).join(", ");
};

const normalizeInvoice = (inv: any): Invoice => {
  const rawStatus = (inv?.status || "Draft").toString().toUpperCase();
  return {
    id: String(inv?.id || ""),
    invoiceNumber: inv?.invoiceNumber || "",
    clientId: inv?.client?.id ? String(inv.client.id) : inv?.clientId ? String(inv.clientId) : undefined,
    clientName: inv?.client?.clientName || inv?.clientName || "Unknown Client",
    clientEmail: inv?.client?.primaryEmail || inv?.clientEmail || "",
    invoiceDate: inv?.issueDate || inv?.invoiceDate || inv?.createdAt || "",
    dueDate: inv?.dueDate || "",
    status: backendStatusToUi[rawStatus] || rawStatus,
    subtotal: Number(inv?.subtotal) || 0,
    tax: Number(inv?.taxAmount) || 0,
    taxRate: inv?.taxRate == null ? null : Number(inv.taxRate),
    discount: Number(inv?.discountAmount) || 0,
    total: Number(inv?.total) || 0,
    amountPaid: Number(inv?.amountPaid) || 0,
    notes: inv?.notes || "",
    items: (inv?.items || []).map((item: any, index: number) => ({
      id: item?.id || item?.sortOrder || index,
      description: item?.description || "",
      quantity: Number(item?.quantity) || 0,
      rate: Number(item?.unitPrice ?? item?.rate) || 0,
      amount: Number(item?.amount) || 0,
    })),
    createdAt: inv?.createdAt || "",
    sentAt: inv?.sentAt || "",
    paidAt: inv?.paidAt || "",
    payments: Array.isArray(inv?.payments)
      ? inv.payments.map((payment: any) => ({
        id: String(payment?.id || ""),
        amount: Number(payment?.amount) || 0,
        paymentMethod: String(payment?.paymentMethod || "OTHER"),
        paymentDate: payment?.paymentDate || payment?.createdAt || "",
        reference: payment?.reference || null,
        notes: payment?.notes || null,
      }))
      : [],
    lastSent: inv?.sentAt || "",
    currency: inv?.currency || "CAD",
    jobLabel: invoiceJobLabel(inv),
    propertyLabel: invoicePropertyLabel(inv),
  };
};

const readText = (value: unknown) => {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  return "";
};

const mapInvoiceToPrintableDocument = (invoice: any) => {
  const businessAddress =
    invoice?.businessAddress && typeof invoice.businessAddress === "object" ? invoice.businessAddress : {};
  const clientAddress =
    invoice?.clientAddress && typeof invoice.clientAddress === "object" ? invoice.clientAddress : {};
  const client =
    invoice?.client && typeof invoice.client === "object" ? invoice.client : null;

  const currency = readText(invoice?.currency) || "CAD";
  const subtotal = Number(invoice?.subtotal) || 0;
  const taxAmount = Number(invoice?.taxAmount) || 0;
  const taxRate = Number(invoice?.taxRate) || 0;
  const discountAmount = Number(invoice?.discountAmount) || 0;
  const total = Number(invoice?.total) || 0;
  const amountPaid = Number(invoice?.amountPaid) || 0;
  const amountDue = Number(invoice?.amountDue ?? total - amountPaid) || 0;

  return {
    invoiceNumber: readText(invoice?.invoiceNumber),
    invoiceDate: readText(invoice?.issueDate || invoice?.invoiceDate || invoice?.createdAt),
    dueDate: readText(invoice?.dueDate),
    currency,
    amountDue,
    amountDueLabel: "Amount Due",
    brandName: readText(invoice?.businessName) || "Your Business",
    billedBy: {
      businessName: readText(invoice?.businessName),
      email: readText(invoice?.businessEmail),
      phone: readText(invoice?.businessPhone),
      address: readText((businessAddress as Record<string, unknown>).address),
      city: readText((businessAddress as Record<string, unknown>).city),
      province: readText((businessAddress as Record<string, unknown>).province),
      postalCode: readText((businessAddress as Record<string, unknown>).postalCode),
      country: readText((businessAddress as Record<string, unknown>).country),
      gstNumber: readText(invoice?.businessGstHstNumber),
    },
    billedTo: {
      businessName:
        readText(invoice?.clientBusinessName) ||
        readText(invoice?.clientName) ||
        readText(client?.clientName) ||
        "Client",
      email: readText(invoice?.clientEmail) || readText(client?.primaryEmail),
      phone: readText(invoice?.clientPhone) || readText(client?.primaryPhone),
      address: readText((clientAddress as Record<string, unknown>).address) || readText(client?.streetAddress),
      city: readText((clientAddress as Record<string, unknown>).city) || readText(client?.city),
      province: readText((clientAddress as Record<string, unknown>).province) || readText(client?.province),
      postalCode: readText((clientAddress as Record<string, unknown>).postalCode) || readText(client?.postalCode),
      country: readText((clientAddress as Record<string, unknown>).country) || readText(client?.country),
      gstNumber: readText(invoice?.clientGstHstNumber),
    },
    items: Array.isArray(invoice?.items)
      ? invoice.items.map((item: any) => ({
          description: readText(item?.description || item?.itemName),
          quantity: Number(item?.quantity) || 0,
          rate: Number(item?.unitPrice ?? item?.rate) || 0,
          amount: Number(item?.amount ?? item?.lineTotal) || 0,
        }))
      : [],
    summaryLines: [
      { label: "Subtotal", amount: subtotal, tone: "muted" as const },
      ...(discountAmount > 0
        ? [{ label: "Discount", amount: -discountAmount, tone: "positive" as const }]
        : []),
      ...(taxAmount > 0
        ? [{ label: taxRate > 0 ? `Tax (${taxRate}%)` : "Tax", amount: taxAmount }]
        : []),
    ],
    total,
    notes: readText(invoice?.notes),
    terms: readText(invoice?.terms),
  };
};

// ============================================
// TEMPLATE HELPERS (Planora "Contacts" page blocks)
// ============================================

type InvoiceTone = "accent" | "green" | "red" | "amber" | "blue" | "muted";

/** Template chip tone for an invoice status (overdue open invoices read red). */
const invoiceTone = (status: string, overdueOpen = false): InvoiceTone => {
  if (overdueOpen) return "red";
  switch (String(status || "").toLowerCase()) {
    case "paid":
      return "green";
    case "partial":
      return "amber";
    case "sent":
    case "viewed":
      return "blue";
    case "overdue":
    case "cancelled":
    case "refunded":
      return "red";
    case "draft":
      return "accent";
    default:
      return "muted";
  }
};

const toneVar = (tone: InvoiceTone) => (tone === "muted" ? "var(--muted)" : `var(--${tone})`);

const InvoiceStatusChip = ({ invoice }: { invoice: Invoice }) => {
  const overdueOpen = isOverdue(invoice.dueDate, invoice.status) && invoice.status !== "Paid";
  return (
    <Chip tone={invoiceTone(invoice.status, overdueOpen)} dot>
      {overdueOpen ? "Overdue" : invoice.status}
    </Chip>
  );
};

/** Roofing job / property line shown under an invoice ("Johnson re-roof · 12 Oak St, Toronto"). */
const invoiceJobLine = (invoice: Invoice) => [invoice.jobLabel, invoice.propertyLabel].filter(Boolean).join(" · ");

// ============================================
// STAT CARD COMPONENT (template `.ct-kpi` tile)
// ============================================

const StatCard = ({
  title,
  value,
  subtitle,
  icon,
  tone,
  trend,
  series = [],
  delay = 0,
  onClick,
}: {
  title: string;
  value: string | number;
  subtitle: string;
  icon: string;
  tone: string;
  trend?: { value: number; positive: boolean };
  series?: number[];
  delay?: number;
  onClick?: () => void;
}) => {
  // Only real, varying recent amounts draw a sparkline; nothing is padded or invented.
  const realSeries = series.filter((amount) => Number.isFinite(amount));
  const showSpark = realSeries.length > 1 && realSeries.some((amount) => amount !== realSeries[0]);

  return (
    <Card
      className={cn("ct-kpi inv-kpi", onClick && "fin-click")}
      d={160 + delay * 800}
      style={{ "--kc": tone } as CSSProperties}
      {...(onClick
        ? {
            role: "button",
            tabIndex: 0,
            onClick,
            onKeyDown: (event: ReactKeyboardEvent) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onClick();
              }
            },
          }
        : {})}
    >
      <span className="ct-kpi-ic rv" style={{ "--i": 0 } as CSSProperties}>
        <TplIcon name={icon} size={19} stroke={2} />
      </span>
      <div>
        <small className="rv" style={{ "--i": 1 } as CSSProperties}>{title}</small>
        <strong className="rv" style={{ "--i": 2 } as CSSProperties}>
          {value}
          {trend ? (
            <span className={cn("inv-kpi-trend", trend.positive ? "up" : "down")}>
              {trend.positive ? "+" : "-"}
              {trend.value}%
            </span>
          ) : null}
        </strong>
        <em className="rv" style={{ "--i": 3 } as CSSProperties}>{subtitle}</em>
      </div>
      <div className="mt-4 h-8" aria-hidden="true">
        {showSpark ? <Sparkline values={realSeries} color={tone} width={84} height={34} /> : null}
      </div>
    </Card>
  );
};

// ============================================
// INVOICE ROW COMPONENT (template `.table` row)
// ============================================

/** A paid invoice is a record: no edit, payment or delete. */
const isPaidInvoice = (invoice: { status?: string }) => invoice.status === "Paid";
/** The server refuses to delete an invoice that has money on it. */
const hasPayments = (invoice: { status?: string; amountPaid?: number | null }) =>
  isPaidInvoice(invoice) || (invoice.amountPaid ?? 0) > 0;

/** The server's reason (e.g. "Invoices with payments cannot be deleted"), else the fallback. */
const serverReason = (error: unknown, fallback: string) => {
  const message = (error as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
  return typeof message === "string" && message.trim() ? message : fallback;
};

const InvoiceRow = ({
  invoice,
  isSelected,
  onSelect,
  onView,
  onEdit,
  onDelete,
  onSend,
  onDownload,
  onDuplicate,
  onRecordPayment,
  onPrint,
  onHistory,
  canUpdate,
  canDelete,
  canSend,
  canMarkPaid,
  canCreate,
}: {
  invoice: Invoice;
  isSelected: boolean;
  onSelect: (checked: boolean) => void;
  onView: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onSend: () => void;
  onDownload: () => void;
  onDuplicate: () => void;
  onRecordPayment: () => void;
  onPrint: () => void;
  onHistory: () => void;
  canUpdate: boolean;
  canDelete: boolean;
  canSend: boolean;
  canMarkPaid: boolean;
  canCreate: boolean;
}) => {
  const overdue = isOverdue(invoice.dueDate, invoice.status);
  const daysUntilDue = getDaysUntilDue(invoice.dueDate);
  const amountDue = (invoice.total || 0) - (invoice.amountPaid || 0);
  const jobLine = invoiceJobLine(invoice);

  return (
    <motion.tr
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      data-state={isSelected ? "selected" : undefined}
      className="fin-click"
      onClick={onView}
    >
      <td className="td-menu" onClick={(e) => e.stopPropagation()}>
        <Checkbox className="touch-exempt" checked={isSelected} onCheckedChange={onSelect} aria-label={`Select ${invoice.invoiceNumber}`} />
      </td>
      <td className="inv-number-cell">
        <div className="person">
          <span className="ct-kpi-ic fin-row-ic" style={{ "--kc": overdue ? "var(--red)" : "var(--accent)" } as CSSProperties}>
            <TplIcon name="receipt" size={18} />
          </span>
          <div className="person-text">
            <strong>{invoice.invoiceNumber}</strong>
            <small>{formatDate(invoice.invoiceDate)}</small>
          </div>
        </div>
      </td>
      <td className="inv-client-cell">
        <div className="person">
          <Avatar name={invoice.clientName || "?"} size={32} />
          <div className="person-text">
            <strong>{invoice.clientName}</strong>
            {invoice.clientEmail ? <small>{invoice.clientEmail}</small> : null}
          </div>
        </div>
      </td>
      <td className="inv-job-cell">
        {jobLine ? (
          <span className="inv-job" title={jobLine}>
            <TplIcon name="home" size={14} />
            <span>{jobLine}</span>
          </span>
        ) : (
          <span className="muted">-</span>
        )}
      </td>
      <td className="nowrap">
        <div className="person-text">
          <strong className={cn(overdue && "fin-text-red")}>{invoice.dueDate ? formatDate(invoice.dueDate) : "-"}</strong>
          {daysUntilDue !== null && invoice.status !== "Paid" && (
            <small className={cn(overdue && "fin-text-red")}>
              {overdue
                ? `${Math.abs(daysUntilDue)} days overdue`
                : daysUntilDue === 0
                  ? "Due today"
                  : `Due in ${daysUntilDue} days`}
            </small>
          )}
        </div>
      </td>
      <td className="inv-status-cell">
        <InvoiceStatusChip invoice={invoice} />
      </td>
      <td className="num text-right">
        <div className="person-text">
          <strong>{formatCurrency(invoice.total)}</strong>
          {(invoice.amountPaid ?? 0) > 0 && (invoice.amountPaid ?? 0) < invoice.total && (
            <small className="fin-text-amber">Due: {formatCurrency(amountDue)}</small>
          )}
        </div>
      </td>
      <td className="td-menu" onClick={(e) => e.stopPropagation()}>
        <div className="fin-row-actions">
          {canSend && invoice.status === "Draft" && (
            <button type="button" className="icon-btn" onClick={onSend} title="Send Invoice" aria-label={`Send ${invoice.invoiceNumber}`}>
              <TplIcon name="send" size={16} />
            </button>
          )}
          {canMarkPaid && (invoice.status === "Sent" || invoice.status === "Partial" || invoice.status === "Overdue") && (
            <button type="button" className="icon-btn" onClick={onRecordPayment} title="Record Payment" aria-label={`Record payment for ${invoice.invoiceNumber}`}>
              <TplIcon name="dollar" size={16} />
            </button>
          )}
          <button type="button" className="icon-btn" onClick={onDownload} title="Download PDF" aria-label={`Download ${invoice.invoiceNumber} PDF`}>
            <TplIcon name="download" size={16} />
          </button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className="icon-btn" aria-label={`Actions for ${invoice.invoiceNumber}`}>
                <TplIcon name="dotsV" size={16} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48 rounded-md">
              <DropdownMenuItem onClick={onView} className="rounded-md">
                <Eye size={14} className="mr-2" />
                View Invoice
              </DropdownMenuItem>
              {canUpdate && !isPaidInvoice(invoice) ? (
                <DropdownMenuItem onClick={onEdit} className="rounded-md">
                  <Pencil size={14} className="mr-2" />
                  Edit Invoice
                </DropdownMenuItem>
              ) : null}
              {canCreate ? (
                <DropdownMenuItem onClick={onDuplicate} className="rounded-md">
                  <Copy size={14} className="mr-2" />
                  Duplicate
                </DropdownMenuItem>
              ) : null}
              {(canUpdate || canCreate) ? <DropdownMenuSeparator /> : null}
              {canSend ? (
                <DropdownMenuItem onClick={onSend} className="rounded-md">
                  <Send size={14} className="mr-2" />
                  Send Invoice
                </DropdownMenuItem>
              ) : null}
              {canMarkPaid && !isPaidInvoice(invoice) ? (
                <DropdownMenuItem onClick={onRecordPayment} className="rounded-md">
                  <CreditCard size={14} className="mr-2" />
                  Record Payment
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem onClick={onDownload} className="rounded-md">
                <FileDown size={14} className="mr-2" />
                Download PDF
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onPrint} className="rounded-md">
                <Printer size={14} className="mr-2" />
                Print
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onHistory} className="rounded-md">
                <History size={14} className="mr-2" />
                View History
              </DropdownMenuItem>
              {canDelete && !hasPayments(invoice) ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="rounded-md text-destructive focus:text-destructive focus:bg-destructive/10"
                    onClick={onDelete}
                  >
                    <Trash2 size={14} className="mr-2" />
                    Delete
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </td>
    </motion.tr>
  );
};

// ============================================
// INVOICE CARD COMPONENT (Grid View, template `.co-card`)
// ============================================

const InvoiceCard = ({
  invoice,
  isSelected,
  onSelect,
  onView,
  onEdit,
  onDelete,
  onSend,
  onDownload,
  onPrint,
  canUpdate,
  canDelete,
  canSend,
}: {
  invoice: Invoice;
  isSelected: boolean;
  onSelect: (checked: boolean) => void;
  onView: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onSend: () => void;
  onDownload: () => void;
  onPrint: () => void;
  canUpdate: boolean;
  canDelete: boolean;
  canSend: boolean;
}) => {
  const overdue = isOverdue(invoice.dueDate, invoice.status);
  const tone = invoiceTone(invoice.status, overdue && invoice.status !== "Paid");
  const jobLine = invoiceJobLine(invoice);

  return (
    <Card
      as="article"
      className={cn("co-card fin-svc-card", isSelected && "hl")}
      d={240}
      style={{ "--lc": toneVar(tone) } as CSSProperties}
      onClick={onView}
    >
      <span className="co-band" aria-hidden="true" />
      <div className="co-top rv" style={{ "--i": 0 } as CSSProperties}>
        <span className="ct-kpi-ic fin-svc-ic" style={{ "--kc": toneVar(tone) } as CSSProperties}>
          <TplIcon name="receipt" size={22} />
        </span>
        <div className="co-name">
          <h4>{invoice.invoiceNumber}</h4>
          <small>{invoice.clientName}</small>
        </div>
        <div className="fin-svc-menu" onClick={(e) => e.stopPropagation()}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className="icon-btn" aria-label={`Actions for ${invoice.invoiceNumber}`}>
                <TplIcon name="dotsH" size={16} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48 rounded-md">
              <DropdownMenuItem onClick={onView} className="rounded-md">
                <Eye size={14} className="mr-2" />
                View
              </DropdownMenuItem>
              {canUpdate && !isPaidInvoice(invoice) ? (
                <DropdownMenuItem onClick={onEdit} className="rounded-md">
                  <Pencil size={14} className="mr-2" />
                  Edit
                </DropdownMenuItem>
              ) : null}
              {canSend ? (
                <DropdownMenuItem onClick={onSend} className="rounded-md">
                  <Send size={14} className="mr-2" />
                  Send
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem onClick={onDownload} className="rounded-md">
                <FileDown size={14} className="mr-2" />
                Download
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onPrint} className="rounded-md">
                <Printer size={14} className="mr-2" />
                Print
              </DropdownMenuItem>
              {canDelete && !hasPayments(invoice) ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="rounded-md text-destructive" onClick={onDelete}>
                    <Trash2 size={14} className="mr-2" />
                    Delete
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {jobLine ? (
        <p className="inv-job inv-job-card rv" style={{ "--i": 1 } as CSSProperties} title={jobLine}>
          <TplIcon name="home" size={14} />
          <span>{jobLine}</span>
        </p>
      ) : null}
      <p className="fin-svc-price rv" style={{ "--i": 1 } as CSSProperties}>
        <strong>{formatCurrency(invoice.total)}</strong>
      </p>
      <dl className="co-stats rv" style={{ "--i": 2 } as CSSProperties}>
        <div>
          <dt>Status</dt>
          <dd><InvoiceStatusChip invoice={invoice} /></dd>
        </div>
        <div>
          <dt>Issued</dt>
          <dd>{formatDate(invoice.invoiceDate)}</dd>
        </div>
        <div>
          <dt>Due Date</dt>
          <dd className={cn(overdue && "fin-text-red")}>{invoice.dueDate ? formatDate(invoice.dueDate) : "-"}</dd>
        </div>
      </dl>
      <div className="co-foot fin-card-actions rv" style={{ "--i": 3 } as CSSProperties} onClick={(e) => e.stopPropagation()}>
        <span className="co-owner">
          <Checkbox checked={isSelected} onCheckedChange={onSelect} aria-label={`Select ${invoice.invoiceNumber}`} />
        </span>
        <button type="button" className="btn accent sm" onClick={onSend}>
          <TplIcon name="send" size={14} />
          Send
        </button>
        <button type="button" className="btn outline sm" onClick={onDownload}>
          <TplIcon name="download" size={14} />
          PDF
        </button>
      </div>
    </Card>
  );
};

const MobileInvoiceCard = ({
  invoice,
  isSelected,
  onTap,
  onQuickAction,
  canSend,
  canMarkPaid,
}: {
  invoice: Invoice;
  isSelected: boolean;
  onTap: () => void;
  onQuickAction: () => void;
  canSend: boolean;
  canMarkPaid: boolean;
}) => {
  const overdue = isOverdue(invoice.dueDate, invoice.status);
  const amountDue = Math.max((invoice.total || 0) - (invoice.amountPaid || 0), 0);
  const jobLine = invoiceJobLine(invoice);
  const quickActionLabel =
    invoice.status === "Draft" && canSend
      ? "Send"
      : ["Sent", "Partial", "Overdue"].includes(invoice.status) && canMarkPaid
        ? "Record Payment"
        : "View";

  return (
    <div
      role="group"
      aria-label={`Invoice ${invoice.invoiceNumber}`}
      className={cn("card co-card fin-svc-card fin-m-card inv-m-card", isSelected && "hl")}
    >
      <button
        type="button"
        onClick={onTap}
        aria-label={`View invoice ${invoice.invoiceNumber} for ${invoice.clientName}`}
        className="inv-m-tap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        <div className="co-top">
          <span className="ct-kpi-ic fin-svc-ic" style={{ "--kc": overdue ? "var(--red)" : "var(--accent)" } as CSSProperties}>
            <TplIcon name="receipt" size={20} />
          </span>
          <div className="co-name">
            <h4>{invoice.invoiceNumber}</h4>
            <small>{invoice.clientName}</small>
            <small className={cn("inv-m-due", overdue && "fin-text-red")}>Due {invoice.dueDate ? formatDate(invoice.dueDate) : "-"}</small>
          </div>
          <span className="fin-svc-menu">
            <InvoiceStatusChip invoice={invoice} />
          </span>
        </div>
        {jobLine ? (
          <p className="inv-job inv-job-card" title={jobLine}>
            <TplIcon name="home" size={14} />
            <span>{jobLine}</span>
          </p>
        ) : null}
        <dl className="co-stats">
          <div>
            <dt>Amount</dt>
            <dd>{formatCurrency(invoice.total, invoice.currency)}</dd>
          </div>
          <div>
            <dt>Outstanding</dt>
            <dd className={cn(amountDue <= 0 && "fin-text-green")}>{formatCurrency(amountDue, invoice.currency)}</dd>
          </div>
          <div>
            <dt>Invoice date</dt>
            <dd>{formatDate(invoice.invoiceDate)}</dd>
          </div>
        </dl>
      </button>
      <div className="co-foot">
        <span className="co-owner">{isSelected ? "Selected" : ""}</span>
        <button
          type="button"
          className={cn("btn sm", quickActionLabel === "View" ? "outline" : "accent")}
          onClick={(event) => {
            event.stopPropagation();
            onQuickAction();
          }}
        >
          {quickActionLabel}
        </button>
      </div>
    </div>
  );
};

// ============================================
// RECORD PAYMENT DIALOG
// ============================================

const RecordPaymentDialog = ({
  isOpen,
  onClose,
  invoice,
  invoices,
  onSubmit,
}: {
  isOpen: boolean;
  onClose: () => void;
  invoice: Invoice | null;
  invoices: Invoice[];
  onSubmit: (invoiceId: string, amount: number, method: string, notes: string) => void;
}) => {
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("bank_transfer");
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState("");

  const availableInvoices = useMemo(
    () => invoices.filter((entry) => entry.status !== "Paid" && entry.status !== "Cancelled"),
    [invoices],
  );

  const selectedInvoice = useMemo(() => {
    if (invoice) {
      return invoice;
    }

    return availableInvoices.find((entry) => entry.id === selectedInvoiceId) || null;
  }, [availableInvoices, invoice, selectedInvoiceId]);

  const amountDue = selectedInvoice ? (selectedInvoice.total - (selectedInvoice.amountPaid || 0)) : 0;

  useEffect(() => {
    if (invoice) {
      setSelectedInvoiceId(invoice.id);
    } else if (availableInvoices.length > 0) {
      setSelectedInvoiceId((current) => current || availableInvoices[0].id);
    } else {
      setSelectedInvoiceId("");
    }
  }, [availableInvoices, invoice]);

  useEffect(() => {
    if (selectedInvoice) {
      setAmount(String(amountDue));
    }
  }, [selectedInvoice, amountDue]);

  const handleSubmit = async () => {
    if (!selectedInvoice) return;
    setIsSubmitting(true);
    await onSubmit(selectedInvoice.id, parseFloat(amount), method, notes);
    setIsSubmitting(false);
    onClose();
    setAmount("");
    setMethod("bank_transfer");
    setNotes("");
    setSelectedInvoiceId("");
  };

  const paymentMethods = [
    { value: "bank_transfer", label: "Bank Transfer", icon: Building2 },
    { value: "cash", label: "Cash", icon: BanknoteIcon },
    { value: "card", label: "Credit/Debit Card", icon: CreditCard },
    { value: "upi", label: "UPI", icon: Wallet },
    { value: "cheque", label: "Cheque", icon: FileText },
  ];

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="zf-dialog zf-scope zf-md p-0 overflow-hidden">
        <div className="zf-split">
          <div className="zf-split-main">
        <div className="zf-header">
          <div className="zf-header-icon">
            <Wallet size={20} />
          </div>
          <DialogHeader className="zf-header-text">
            <DialogTitle className="zf-header-title">
              Record Payment
            </DialogTitle>
            <DialogDescription className="zf-header-desc">
              {selectedInvoice
                ? `Record a payment for invoice ${selectedInvoice.invoiceNumber}`
                : "Select an invoice and record its payment."}
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="zf-body space-y-5">
          {!invoice && (
            <div className="space-y-2">
              <label className="text-sm font-medium text-ink-2">
                Select Invoice <span className="text-red-500">*</span>
              </label>
              <Select value={selectedInvoiceId} onValueChange={setSelectedInvoiceId}>
                <SelectTrigger className="h-12 rounded-md border-[rgba(15,23,42,0.06)]">
                  <SelectValue placeholder="Choose an invoice" />
                </SelectTrigger>
                <SelectContent className="rounded-md">
                  {availableInvoices.map((entry) => {
                    const outstanding = Math.max((entry.total || 0) - (entry.amountPaid || 0), 0);
                    return (
                      <SelectItem key={entry.id} value={entry.id} className="rounded-md">
                        {entry.invoiceNumber} - {entry.clientName} - {formatCurrency(outstanding, entry.currency)}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Invoice Summary */}
          <div className="p-4 bg-soft rounded-md">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-muted-foreground">Invoice Total</span>
              <span className="font-semibold text-foreground">
                {formatCurrency(selectedInvoice?.total, selectedInvoice?.currency)}
              </span>
            </div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-muted-foreground">Already Paid</span>
              <span className="font-semibold text-green-600">
                {formatCurrency(selectedInvoice?.amountPaid || 0, selectedInvoice?.currency)}
              </span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-[rgba(15,23,42,0.06)]">
              <span className="text-sm font-medium text-slate-200">Amount Due</span>
              <span className="font-bold text-primary">
                {formatCurrency(amountDue, selectedInvoice?.currency)}
              </span>
            </div>
          </div>

          {/* Amount */}
          <div className="space-y-2">
            <label className="text-sm font-medium text-ink-2">
              Payment Amount <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <IndianRupee size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" />
              <Input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="h-12 pl-10 rounded-md border-[rgba(15,23,42,0.06)] focus:border-primary focus:ring-2 focus:ring-primary/20 text-lg font-semibold"
              />
            </div>
            <button
              onClick={() => setAmount(String(amountDue))}
              className="text-xs text-primary hover:underline"
            >
              Pay full amount ({formatCurrency(amountDue, selectedInvoice?.currency)})
            </button>
          </div>

          {/* Payment Method */}
          <div className="space-y-2">
            <label className="zf-label-row">Payment Method</label>
            <div className="grid grid-cols-2 gap-2">
              {paymentMethods.map((pm) => (
                <motion.button
                  key={pm.value}
                  type="button"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setMethod(pm.value)}
                  className={cn(
                    "flex items-center gap-2 p-3 rounded-md border transition-all text-left",
                    method === pm.value
                      ? "border-primary bg-primary/5"
                      : "border-[rgba(15,23,42,0.06)] hover:border-slate-300"
                  )}
                >
                  <pm.icon size={16} className={method === pm.value ? "text-primary" : "text-ink-2"} />
                  <span className={cn(
                    "text-sm font-medium",
                    method === pm.value ? "text-primary" : "text-ink-2"
                  )}>
                    {pm.label}
                  </span>
                </motion.button>
              ))}
            </div>
          </div>

          {/* Notes */}
          <div className="space-y-2">
            <label className="zf-label-row">Notes (optional)</label>
            <Input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Transaction ID, reference number, etc."
              className="h-11 rounded-md border-[rgba(15,23,42,0.06)] focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>
        </div>

        <DialogFooter className="zf-footer">
          <Button variant="outline" onClick={onClose} className="zf-btn zf-btn-secondary">
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={isSubmitting || !selectedInvoice || !amount || parseFloat(amount) <= 0}
            className="zf-btn zf-btn-primary"
          >
            {isSubmitting ? (
              <Loader2 size={16} className="animate-spin mr-2" />
            ) : (
              <CheckCircle2 size={16} className="mr-2" />
            )}
            Record Payment
          </Button>
        </DialogFooter>
          </div>
          <aside className="zf-illus-panel">
            <FormIllustration variant="payment" size={210} />
            <div className="zf-illus-caption">
              <strong>Money in, organized</strong>
              <span>Log payments against invoices in seconds.</span>
            </div>
          </aside>
        </div>
      </DialogContent>
    </Dialog>
  );
};

// ============================================
// SEND INVOICE DIALOG
// ============================================

const SendInvoiceDialog = ({
  isOpen,
  onClose,
  invoice,
  onSend,
}: {
  isOpen: boolean;
  onClose: () => void;
  invoice: Invoice | null;
  onSend: (invoiceId: string, email: string, message: string) => void;
}) => {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [isSending, setIsSending] = useState(false);

  useEffect(() => {
    if (invoice?.clientEmail) {
      setEmail(invoice.clientEmail);
    }
  }, [invoice]);

  const handleSend = async () => {
    if (!invoice) return;
    setIsSending(true);
    await onSend(invoice.id, email, message);
    setIsSending(false);
    onClose();
    setEmail("");
    setMessage("");
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="zf-dialog zf-scope zf-md p-0 overflow-hidden">
        <div className="zf-split">
          <div className="zf-split-main">
        <div className="zf-header">
          <div className="zf-header-icon">
            <Send size={20} />
          </div>
          <DialogHeader className="zf-header-text">
            <DialogTitle className="zf-header-title">
              Send Invoice
            </DialogTitle>
            <DialogDescription className="zf-header-desc">
              Send invoice {invoice?.invoiceNumber} to the client
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="zf-body space-y-5">
          {/* Invoice Preview */}
          <div className="p-4 bg-soft rounded-md flex items-center gap-4">
            <div className="w-12 h-12 rounded-md bg-primary/10 flex items-center justify-center">
              <Receipt size={24} className="text-primary" />
            </div>
            <div className="flex-1">
              <p className="font-semibold text-foreground">{invoice?.invoiceNumber}</p>
              <p className="text-sm text-muted-foreground">{invoice?.clientName}</p>
            </div>
            <p className="text-lg font-bold text-primary">{formatCurrency(invoice?.total)}</p>
          </div>

          {/* Email */}
          <div className="space-y-2">
            <label className="text-sm font-medium text-ink-2">
              Recipient Email <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" />
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="client@example.com"
                className="h-11 pl-10 rounded-md border-[rgba(15,23,42,0.06)] focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>
          </div>

          {/* Custom Message */}
          <div className="space-y-2">
            <label className="zf-label-row">Personal Message (optional)</label>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Add a personal note to include in the email..."
              rows={3}
              className="w-full px-3 py-2 rounded-md border border-[rgba(15,23,42,0.06)] focus:border-primary focus:ring-2 focus:ring-primary/20 resize-none text-sm"
            />
          </div>

          {/* Info */}
          <div className="flex items-start gap-3 p-3 bg-blue-50 rounded-md">
            <AlertCircle size={18} className="text-blue-500 mt-0.5" />
            <p className="text-xs text-blue-700">
              A PDF copy of the invoice will be attached to the email automatically.
            </p>
          </div>
        </div>

        <DialogFooter className="zf-footer">
          <Button variant="outline" onClick={onClose} className="zf-btn zf-btn-secondary">
            Cancel
          </Button>
          <Button
            onClick={handleSend}
            disabled={isSending || !email}
            className="zf-btn zf-btn-primary"
          >
            {isSending ? (
              <Loader2 size={16} className="animate-spin mr-2" />
            ) : (
              <Send size={16} className="mr-2" />
            )}
            Send Invoice
          </Button>
        </DialogFooter>
          </div>
          <aside className="zf-illus-panel">
            <FormIllustration variant="invoice" size={210} />
            <div className="zf-illus-caption">
              <strong>Delivered with confidence</strong>
              <span>Professional invoices, straight to the client's inbox.</span>
            </div>
          </aside>
        </div>
      </DialogContent>
    </Dialog>
  );
};

// ============================================
// EMPTY STATE COMPONENT
// ============================================

const EmptyState = ({ onAdd, canCreate }: { onAdd: () => void; canCreate: boolean }) => (
  <div className="empty inv-empty">
    <Illustration name="estimateSheet" />
    <strong>No invoices found</strong>
    <p>Create your first invoice to start tracking payments and revenue.</p>
    {canCreate ? (
      <button type="button" className="btn accent sm" onClick={onAdd}>
        <TplIcon name="plus" size={15} stroke={2.4} />
        Create Your First Invoice
      </button>
    ) : null}
  </div>
);

// ============================================
// MAIN COMPONENT
// ============================================

const InvoicePage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const demoMode = isDemoPath(location.pathname);
  const { toast } = useToast();
  const { isMobile } = useIsMobile();
  const pageMeta = resolveCrmPage("/invoice");
  const canCreateInvoices = useCanPerformAction("invoices", "create");
  const canUpdateInvoices = useCanPerformAction("invoices", "update");
  const canDeleteInvoices = useCanPerformAction("invoices", "delete");
  const canSendInvoices = useHasPermission("invoices.send");
  const canMarkInvoicesPaid = useHasPermission("invoices.mark-paid");

  const showPermissionDenied = useCallback((description: string) => {
    toast({
      title: "Permission denied",
      description,
      variant: "destructive",
    });
  }, [toast]);

  // State
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");
  const [selectedInvoices, setSelectedInvoices] = useState<string[]>([]);
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterDate, setFilterDate] = useState("all");
  const [mobileStatusTab, setMobileStatusTab] = useState<(typeof mobileStatusTabs)[number]["value"]>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [user, setUser] = useState<AppUser | null>(null);
  const [isFilterDrawerOpen, setIsFilterDrawerOpen] = useState(false);
  const [isOffline, setIsOffline] = useState(
    typeof window !== "undefined" ? !window.navigator.onLine : false
  );

  // Dialog State
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [invoiceToDelete, setInvoiceToDelete] = useState<Invoice | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [invoiceForPayment, setInvoiceForPayment] = useState<Invoice | null>(null);
  const [sendDialogOpen, setSendDialogOpen] = useState(false);
  const [invoiceToSend, setInvoiceToSend] = useState<Invoice | null>(null);
  const [invoiceToPreview, setInvoiceToPreview] = useState<Invoice | null>(null);

  const openInvoice = (invoice: Invoice) => {
    if (demoMode) {
      setInvoiceToPreview(invoice);
      return;
    }
    navigate(`/invoice/${invoice.id}`);
  };

  // ============================================
  // EFFECTS
  // ============================================

  useEffect(() => {
    const storedUser = localStorage.getItem("user");
    if (storedUser) {
      try {
        setUser(JSON.parse(storedUser));
      } catch (e) {
        console.error("Failed to parse user data");
      }
    }
  }, []);

  const loadInvoices = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await getAllInvoices();
      setInvoices((data || []).map(normalizeInvoice));
    } catch (err) {
      console.error("Failed to load invoices:", err);
      toast({
        title: "Error",
        description: "Failed to load invoices",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  const { handlers, pullDistance, isRefreshing } = usePullToRefresh({
    enabled: isMobile,
    onRefresh: loadInvoices,
  });

  useEffect(() => {
    loadInvoices();
  }, [loadInvoices]);

  useEffect(() => {
    const refreshWorkspace = () => void loadInvoices();
    window.addEventListener("zodo:workspace-refresh", refreshWorkspace);
    return () => window.removeEventListener("zodo:workspace-refresh", refreshWorkspace);
  }, [loadInvoices]);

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
    setCurrentPage(1);
  }, [filterDate, filterStatus, mobileStatusTab, searchTerm]);

  const handleDeleteInvoice = async () => {
    if (!canDeleteInvoices) {
      showPermissionDenied("You no longer have permission to delete invoices.");
      return;
    }

    if (!invoiceToDelete) return;
    setIsDeleting(true);
    try {
      await deleteInvoice(invoiceToDelete.id);
      setInvoices((prev) => prev.filter((inv) => inv.id !== invoiceToDelete.id));
      toast({
        title: "Deleted",
        description: `Invoice ${invoiceToDelete.invoiceNumber} has been deleted.`,
      });
    } catch (error) {
      toast({
        title: "Error",
        description: serverReason(error, "Failed to delete invoice"),
        variant: "destructive",
      });
    } finally {
      setIsDeleting(false);
      setDeleteDialogOpen(false);
      setInvoiceToDelete(null);
    }
  };

  const handleRecordPayment = async (invoiceId: string, amount: number, method: string, notes: string) => {
    if (!canMarkInvoicesPaid) {
      showPermissionDenied("You no longer have permission to record invoice payments.");
      return;
    }

    try {
      const updated = await recordInvoicePayment(invoiceId, {
        amount,
        paymentMethod: paymentMethodMap[method] || "OTHER",
        notes: notes || undefined,
      });
      const normalized = normalizeInvoice(updated);
      setInvoices((prev) => prev.map((inv) => (inv.id === invoiceId ? normalized : inv)));
      toast({
        title: "Payment Recorded",
        description: `Payment of ${formatCurrency(amount)} has been recorded.`,
      });
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to record payment",
        variant: "destructive",
      });
    }
  };

  const handleSendInvoice = async (invoiceId: string, email: string, _message: string) => {
    if (!canSendInvoices) {
      showPermissionDenied("You no longer have permission to send invoices.");
      return;
    }

    try {
      const updated = await sendInvoice(invoiceId, email || undefined);
      const normalized = normalizeInvoice(updated);
      setInvoices((prev) => prev.map((inv) => (inv.id === invoiceId ? normalized : inv)));
      toast({
        title: "Invoice Sent",
        description: `Invoice has been sent to ${email}`,
      });
    } catch (error) {
      toast({
        title: "Invoice not sent",
        description: invoiceErrorMessage(error, "Failed to send invoice"),
        variant: "destructive",
      });
    }
  };

  const handleDownloadPDF = async (invoice: Invoice) => {
    try {
      await downloadInvoicePdf(invoice.id, `${invoice.invoiceNumber}.pdf`);
      toast({
        title: "Downloaded",
        description: `${invoice.invoiceNumber} PDF downloaded successfully.`,
      });
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to download invoice PDF",
        variant: "destructive",
      });
    }
  };

  const handlePrintInvoice = async (invoice: Invoice) => {
    try {
      const detailedInvoice = await getInvoiceById(invoice.id);
      await printInvoiceDocument(mapInvoiceToPrintableDocument(detailedInvoice));
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to open invoice for printing",
        variant: "destructive",
      });
    }
  };

  const handleDuplicate = async (invoice: Invoice) => {
    if (!canCreateInvoices) {
      showPermissionDenied("You no longer have permission to create invoices.");
      return;
    }

    try {
      if (!invoice.clientId) {
        toast({
          title: "Client required",
          description: "This invoice cannot be duplicated because its client record is missing.",
          variant: "destructive",
        });
        return;
      }

      const duplicateData = buildDuplicateInvoicePayload({
        clientId: invoice.clientId,
        invoiceDate: invoice.invoiceDate,
        dueDate: invoice.dueDate,
        currency: invoice.currency,
        taxRate: invoice.taxRate,
        discountAmount: invoice.discount,
        notes: invoice.notes,
        items: (invoice.items || []).map((item) => ({
          description: item.description,
          quantity: item.quantity,
          unitPrice: item.rate,
          amount: item.amount,
        })),
      });
      const result = await createInvoice(duplicateData as any);
      const newInvoice = normalizeInvoice(result);
      setInvoices((prev) => [newInvoice, ...prev]);
      toast({
        title: "Duplicated",
        description: `Invoice duplicated as ${newInvoice.invoiceNumber}`,
      });
    } catch (error) {
      toast({
        title: "Error",
        description: serverReason(error, "Failed to duplicate invoice"),
        variant: "destructive",
      });
    }
  };

  // ============================================
  // FILTERING & SORTING
  // ============================================

  const filteredInvoices = useMemo(() => {
    let result = [...invoices];
    const activeStatusFilter = isMobile ? mobileStatusTab : filterStatus;

    // Search
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      result = result.filter(
        (inv) =>
          inv.invoiceNumber?.toLowerCase().includes(term) ||
          inv.clientName?.toLowerCase().includes(term) ||
          inv.clientEmail?.toLowerCase().includes(term) ||
          inv.jobLabel?.toLowerCase().includes(term) ||
          inv.propertyLabel?.toLowerCase().includes(term)
      );
    }

    // Status Filter
    if (activeStatusFilter !== "all") {
      if (activeStatusFilter === "overdue") {
        result = result.filter((inv) => isOverdue(inv.dueDate, inv.status));
      } else {
        result = result.filter(
          (inv) => inv.status?.toLowerCase() === activeStatusFilter
        );
      }
    }

    // Date Filter
    if (filterDate !== "all") {
      const now = new Date();
      const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const startOfWeek = new Date(startOfDay);
      startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay());
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      const startOfQuarter = new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1);
      const startOfYear = new Date(now.getFullYear(), 0, 1);

      result = result.filter((inv) => {
        const invDate = new Date(inv.invoiceDate);
        switch (filterDate) {
          case "today":
            return invDate >= startOfDay;
          case "week":
            return invDate >= startOfWeek;
          case "month":
            return invDate >= startOfMonth;
          case "quarter":
            return invDate >= startOfQuarter;
          case "year":
            return invDate >= startOfYear;
          default:
            return true;
        }
      });
    }

    // Sort by date (newest first)
    result.sort((a, b) => new Date(b.invoiceDate).getTime() - new Date(a.invoiceDate).getTime());

    return result;
  }, [filterDate, filterStatus, invoices, isMobile, mobileStatusTab, searchTerm]);

  // Pagination
  const totalPages = Math.ceil(filteredInvoices.length / pageSize);
  useEffect(() => {
    setCurrentPage((page) => Math.min(page, Math.max(1, totalPages)));
  }, [totalPages]);
  const paginatedInvoices = filteredInvoices.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  // Stats
  const stats = useMemo(() => {
    const total = invoices.reduce((acc, inv) => acc + (inv.total || 0), 0);
    const paid = invoices
      .filter((inv) => inv.status !== "Cancelled")
      .reduce((acc, inv) => acc + (inv.amountPaid || 0), 0);
    const pending = invoices
      .filter((inv) => inv.status !== "Paid" && inv.status !== "Cancelled")
      .reduce((acc, inv) => acc + (inv.total || 0) - (inv.amountPaid || 0), 0);
    const overdue = invoices
      .filter((inv) => isOverdue(inv.dueDate, inv.status))
      .reduce((acc, inv) => acc + (inv.total || 0) - (inv.amountPaid || 0), 0);
    const overdueCount = invoices.filter((inv) => isOverdue(inv.dueDate, inv.status)).length;
    const openCount = invoices.filter((inv) => inv.status !== "Paid" && inv.status !== "Cancelled").length;
    const drafts = invoices.filter((inv) => inv.status === "Draft");
    const draft = drafts.reduce((acc, inv) => acc + (inv.total || 0), 0);

    return { total, paid, pending, overdue, overdueCount, openCount, draft, draftCount: drafts.length, count: invoices.length };
  }, [invoices]);

  const invoiceCardSeries = useMemo(() => {
    const recent = [...invoices]
      .sort((a, b) => new Date(a.invoiceDate).getTime() - new Date(b.invoiceDate).getTime())
      .slice(-8);
    // Only recorded invoices feed the KPI sparklines; no empty history is padded in.
    const padded: Invoice[] = recent;
    const outstanding = (invoice: Invoice) => Math.max((invoice.total || 0) - (invoice.amountPaid || 0), 0);
    return {
      total: padded.map((invoice) => invoice?.total || 0),
      paid: padded.map((invoice) => invoice?.amountPaid || 0),
      pending: padded.map((invoice) => invoice && invoice.status !== "Paid" && invoice.status !== "Cancelled" ? outstanding(invoice) : 0),
      overdue: padded.map((invoice) => invoice && isOverdue(invoice.dueDate, invoice.status) ? outstanding(invoice) : 0),
      collection: padded.map((invoice) => invoice?.total ? (invoice.amountPaid || 0) / invoice.total : 0),
      draft: padded.map((invoice) => invoice.status === "Draft" ? invoice.total || 0 : 0),
    };
  }, [invoices]);

  const recordedPayments = useMemo(() => invoices.flatMap((invoice) =>
    (invoice.payments || []).map((payment) => ({ ...payment, invoiceNumber: invoice.invoiceNumber, currency: invoice.currency })),
  ), [invoices]);
  const recentActivity = useMemo(() => invoices.flatMap((invoice) => [
    ...(invoice.createdAt ? [{ id: `${invoice.id}-created`, action: "Invoice created", invoice: invoice.invoiceNumber, amount: invoice.total, currency: invoice.currency, time: invoice.createdAt, type: "created" }] : []),
    ...(invoice.sentAt ? [{ id: `${invoice.id}-sent`, action: "Invoice sent", invoice: invoice.invoiceNumber, amount: invoice.total, currency: invoice.currency, time: invoice.sentAt, type: "sent" }] : []),
    ...(invoice.payments || []).map((payment) => ({ id: payment.id, action: "Payment received", invoice: invoice.invoiceNumber, amount: payment.amount, currency: invoice.currency, time: payment.paymentDate, type: "payment" })),
  ]).filter((activity) => Number.isFinite(new Date(activity.time).getTime()))
    .sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime()).slice(0, 4), [invoices]);
  const paymentMethodSummary = useMemo(() => {
    const counts = new Map<string, number>();
    recordedPayments.forEach((payment) => counts.set(payment.paymentMethod, (counts.get(payment.paymentMethod) || 0) + 1));
    return Array.from(counts, ([method, count]) => ({ method: method.replace(/_/g, " "), percentage: Math.round(count / recordedPayments.length * 100) }));
  }, [recordedPayments]);

  // ============================================
  // HANDLERS
  // ============================================

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedInvoices(paginatedInvoices.map((inv) => inv.id));
    } else {
      setSelectedInvoices([]);
    }
  };

  const handleSelectInvoice = (id: string, checked: boolean) => {
    if (checked) {
      setSelectedInvoices((prev) => [...prev, id]);
    } else {
      setSelectedInvoices((prev) => prev.filter((i) => i !== id));
    }
  };

  const handleBulkDelete = async () => {
    if (!canDeleteInvoices) {
      showPermissionDenied("You no longer have permission to delete invoices.");
      return;
    }

    if (selectedInvoices.length === 0) return;
    try {
      await Promise.all(selectedInvoices.map((id) => deleteInvoice(id)));
      setInvoices((prev) => prev.filter((inv) => !selectedInvoices.includes(inv.id)));
      toast({
        title: "Deleted",
        description: `${selectedInvoices.length} invoices have been deleted.`,
      });
      setSelectedInvoices([]);
    } catch (error) {
      toast({
        title: "Error",
        description: serverReason(error, "Failed to delete invoices"),
        variant: "destructive",
      });
    }
  };

  const handleBulkSend = async () => {
    if (!canSendInvoices) {
      showPermissionDenied("You no longer have permission to send invoices.");
      return;
    }

    if (selectedInvoices.length === 0) return;
    try {
      const results = await Promise.allSettled(
        selectedInvoices.map((id) => {
          const invoice = invoices.find((entry) => entry.id === id);
          return sendInvoice(id, invoice?.clientEmail || undefined);
        }),
      );
      await loadInvoices();
      const failures = results.filter((result): result is PromiseRejectedResult => result.status === "rejected");
      const sentCount = results.length - failures.length;
      if (failures.length === 0) {
        toast({ title: "Invoices Sent", description: `${sentCount} invoice${sentCount === 1 ? "" : "s"} sent.` });
      } else {
        // Say how many went and why the rest did not, instead of claiming all were sent.
        toast({
          title: sentCount ? `${sentCount} sent, ${failures.length} not sent` : "Invoices not sent",
          description: invoiceErrorMessage(failures[0].reason, "Some invoices could not be sent."),
          variant: "destructive",
        });
      }
      setSelectedInvoices([]);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to send selected invoices",
        variant: "destructive",
      });
    }
  };

  const handleExport = () => {
    const rows = [
      ["Invoice #", "Client", "Date", "Due Date", "Status", "Total", "Paid", "Due"],
      ...filteredInvoices.map((inv) => [
        inv.invoiceNumber,
        inv.clientName,
        formatDate(inv.invoiceDate),
        inv.dueDate ? formatDate(inv.dueDate) : "-",
        inv.status,
        inv.total,
        inv.amountPaid || 0,
        (inv.total || 0) - (inv.amountPaid || 0),
      ]),
    ];
    const csv = rows.map((row) => row.map((value) => {
      const text = String(value ?? "");
      const safe = typeof value === "string" && /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
      return `"${safe.replace(/"/g, '""')}"`;
    }).join(",")).join("\r\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "invoices.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);

    toast({
      title: "Exported",
      description: "Invoices exported to CSV successfully.",
    });
  };

  const openDeleteDialog = (invoice: Invoice) => {
    if (!canDeleteInvoices) {
      showPermissionDenied("You no longer have permission to delete invoices.");
      return;
    }

    setInvoiceToDelete(invoice);
    setDeleteDialogOpen(true);
  };

  const openSendDialog = (invoice: Invoice) => {
    if (!canSendInvoices) {
      showPermissionDenied("You no longer have permission to send invoices.");
      return;
    }

    setInvoiceToSend(invoice);
    setSendDialogOpen(true);
  };

  const openPaymentDialog = (invoice: Invoice) => {
    if (!canMarkInvoicesPaid) {
      showPermissionDenied("You no longer have permission to record invoice payments.");
      return;
    }

    setInvoiceForPayment(invoice);
    setPaymentDialogOpen(true);
  };

  const handleMobileQuickAction = (invoice: Invoice) => {
    if (invoice.status === "Draft" && canSendInvoices) {
      openSendDialog(invoice);
      return;
    }
    if (["Sent", "Partial", "Overdue"].includes(invoice.status) && canMarkInvoicesPaid) {
      openPaymentDialog(invoice);
      return;
    }
    openInvoice(invoice);
  };

  // ============================================
  // RENDER
  // ============================================

  const pageNumbers = Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
    if (totalPages <= 5 || currentPage <= 3) return i + 1;
    if (currentPage >= totalPages - 2) return totalPages - 4 + i;
    return currentPage - 2 + i;
  });
  const showingFrom = filteredInvoices.length === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const showingTo = Math.min(currentPage * pageSize, filteredInvoices.length);
  const hasInvoiceFilters = filterStatus !== "all" || filterDate !== "all" || Boolean(searchTerm);

  const pager = (
    <div className="pager">
      <span>
        Showing <b>{showingFrom}-{showingTo}</b> of <b>{filteredInvoices.length}</b>
      </span>
      {!isMobile && (
        <span className="fin-per-page">
          <Select
            value={String(pageSize)}
            onValueChange={(v) => {
              setPageSize(Number(v));
              setCurrentPage(1);
            }}
          >
            <SelectTrigger className="w-[76px]" aria-label="Invoices per page">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="rounded-md">
              {[10, 20, 50, 100].map((size) => (
                <SelectItem key={size} value={String(size)} className="rounded-md">
                  {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          per page
        </span>
      )}
      {totalPages > 1 && (
        <div className="pager-btns">
          {!isMobile && (
            <button type="button" className="icon-btn" onClick={() => setCurrentPage(1)} disabled={currentPage === 1} aria-label="First page">
              <TplIcon name="chevLeft" size={15} />
              <TplIcon name="chevLeft" size={15} className="fin-dbl" />
            </button>
          )}
          <button type="button" className="icon-btn" onClick={() => setCurrentPage((p) => Math.max(1, p - 1))} disabled={currentPage === 1} aria-label="Previous page">
            <TplIcon name="chevLeft" size={15} />
          </button>
          {!isMobile && pageNumbers.map((pageNum) => (
            <button
              key={pageNum}
              type="button"
              className={cn("pg", currentPage === pageNum && "on")}
              onClick={() => setCurrentPage(pageNum)}
              aria-current={currentPage === pageNum ? "page" : undefined}
            >
              {pageNum}
            </button>
          ))}
          <button type="button" className="icon-btn" onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} aria-label="Next page">
            <TplIcon name="chevRight" size={15} />
          </button>
          {!isMobile && (
            <button type="button" className="icon-btn" onClick={() => setCurrentPage(totalPages)} disabled={currentPage === totalPages} aria-label="Last page">
              <TplIcon name="chevRight" size={15} />
              <TplIcon name="chevRight" size={15} className="fin-dbl" />
            </button>
          )}
        </div>
      )}
    </div>
  );

  const collectionRate = stats.total > 0 ? Math.min(1, stats.paid / stats.total) : 0;

  return (
    <>
      <div
        className="pl-tpl inv-planora"
        onTouchStart={isMobile ? handlers.onTouchStart : undefined}
        onTouchMove={isMobile ? handlers.onTouchMove : undefined}
        onTouchEnd={isMobile ? handlers.onTouchEnd : undefined}
      >
        <div className="main quick settled">
          <div className="contacts fin-page inv-page">
            <PullToRefreshIndicator pullDistance={pullDistance} isRefreshing={isRefreshing} />

            {isOffline && (
              <div role="status" className="fin-alert warn">
                <TplIcon name="info" size={16} />
                <span>You&apos;re offline. Showing the latest loaded invoice data until the connection comes back.</span>
              </div>
            )}

            <PageHead title="Invoices" eyebrow={pageMeta?.section ?? "Finance"} sub={pageMeta?.description ?? "Bill clients, track payment status and follow up on what is due."}>
              <button type="button" className="icon-btn fin-icon-outline" onClick={loadInvoices} aria-label="Refresh invoices" title="Refresh">
                <TplIcon name="refresh" size={17} className={isLoading ? "fin-spin" : undefined} />
              </button>
              {isMobile ? (
                <button type="button" className="icon-btn fin-icon-outline" onClick={() => setIsFilterDrawerOpen(true)} aria-label="Filter invoices">
                  <TplIcon name="filter" size={17} />
                </button>
              ) : (
                <>
                  <button type="button" className="btn outline" onClick={handleExport}>
                    <TplIcon name="download" size={16} />
                    Export
                  </button>
                  {canCreateInvoices ? (
                    <button type="button" className="btn accent" onClick={() => navigate("/invoice/create")}>
                      <TplIcon name="plus" size={16} stroke={2.4} />
                      New Invoice
                    </button>
                  ) : null}
                </>
              )}
            </PageHead>

            {/* KPI strip (template Contacts `.ct-kpis`) */}
            <div className="ct-kpis inv-kpis" style={{ "--n": 4 } as CSSProperties}>
              <StatCard
                title="Outstanding"
                value={formatCurrency(stats.pending)}
                subtitle={`${stats.openCount} open of ${stats.count} invoices`}
                icon="receipt"
                tone="var(--accent)"
                series={invoiceCardSeries.pending}
                delay={0}
              />
              <StatCard
                title="Paid"
                value={formatCurrency(stats.paid)}
                subtitle="Received payments"
                icon="checkCircle"
                tone="var(--green)"
                series={invoiceCardSeries.paid}
                delay={0.1}
              />
              <StatCard
                title="Overdue"
                value={formatCurrency(stats.overdue)}
                subtitle={`${stats.overdueCount} invoices overdue`}
                icon="clock"
                tone="var(--red)"
                series={invoiceCardSeries.overdue}
                delay={0.2}
                onClick={stats.overdueCount > 0 ? () => setFilterStatus("overdue") : undefined}
              />
              <StatCard
                title="Draft"
                value={formatCurrency(stats.draft)}
                subtitle={`${stats.draftCount} not sent yet`}
                icon="pencil"
                tone="var(--amber)"
                series={invoiceCardSeries.draft}
                delay={0.3}
                onClick={stats.draftCount > 0 ? () => setFilterStatus("draft") : undefined}
              />
            </div>

            {isMobile ? (
              <>
                <Card className="ct-table-card fin-card" d={460}>
                  <div className="toolbar rv" style={{ "--i": 0 } as CSSProperties}>
                    <label className="search-input grow">
                      <TplIcon name="search" size={17} />
                      <input
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Search invoices..."
                        aria-label="Search invoices"
                      />
                      {searchTerm ? (
                        <button type="button" className="search-clear" onClick={() => setSearchTerm("")} aria-label="Clear search">
                          <TplIcon name="close" size={14} stroke={2.4} />
                        </button>
                      ) : null}
                    </label>
                    <button type="button" className="btn outline" onClick={() => setIsFilterDrawerOpen(true)}>
                      <TplIcon name="filter" size={16} />
                      Filter
                    </button>
                  </div>
                  <div className="fin-filters">
                    <Tabs value={mobileStatusTab} onValueChange={(value) => setMobileStatusTab(value as (typeof mobileStatusTabs)[number]["value"])}>
                      <TabsList className="fin-tabs">
                        {mobileStatusTabs.map((tab) => (
                          <TabsTrigger key={tab.value} value={tab.value}>
                            {tab.label}
                          </TabsTrigger>
                        ))}
                      </TabsList>
                    </Tabs>
                    <p className="muted fin-hint">
                      Swipe right to view, swipe left to delete, and long press any invoice to start multi-select.
                    </p>
                  </div>

                  {selectedInvoices.length > 0 && (
                    <div className="bulkbar">
                      <span className="grow">{selectedInvoices.length} selected</span>
                      {canSendInvoices ? (
                        <button type="button" className="btn accent sm" onClick={handleBulkSend}>
                          <TplIcon name="send" size={14} />
                          Send
                        </button>
                      ) : null}
                      {canDeleteInvoices ? (
                        <button type="button" className="btn outline sm inv-danger" onClick={handleBulkDelete}>
                          <TplIcon name="trash" size={14} />
                          Delete
                        </button>
                      ) : null}
                    </div>
                  )}

                  {isLoading ? (
                    <ListCardSkeleton rows={4} />
                  ) : filteredInvoices.length === 0 ? (
                    <EmptyState onAdd={() => navigate("/invoice/create")} canCreate={canCreateInvoices} />
                  ) : (
                    <div className="fin-m-list">
                      {paginatedInvoices.map((invoice) => {
                        const isSelected = selectedInvoices.includes(invoice.id);
                        const card = (
                          <MobileInvoiceCard
                            invoice={invoice}
                            isSelected={isSelected}
                            onTap={() => openInvoice(invoice)}
                            onQuickAction={() => handleMobileQuickAction(invoice)}
                            canSend={canSendInvoices}
                            canMarkPaid={canMarkInvoicesPaid}
                          />
                        );

                        return canDeleteInvoices && !hasPayments(invoice) ? (
                          <SwipeActionCard
                            key={invoice.id}
                            onView={() => openInvoice(invoice)}
                            onDelete={() => openDeleteDialog(invoice)}
                            onLongPress={() => handleSelectInvoice(invoice.id, !isSelected)}
                            primaryLabel="View"
                            secondaryLabel="Delete"
                          >
                            {card}
                          </SwipeActionCard>
                        ) : (
                          <div key={invoice.id}>{card}</div>
                        );
                      })}
                    </div>
                  )}

                  {pager}
                </Card>

                {canCreateInvoices ? (
                  <button
                    type="button"
                    onClick={() => navigate("/invoice/create")}
                    aria-label="Create invoice"
                    className="icon-btn mobile-create-fab fin-fab"
                  >
                    <TplIcon name="plus" size={22} stroke={2.4} />
                  </button>
                ) : null}
              </>
            ) : (
            <div className="fin-split">
              {/* Main column */}
              <Card className="ct-table-card fin-card" d={460}>
                <div className="toolbar rv" style={{ "--i": 0 } as CSSProperties}>
                  <label className="search-input">
                    <TplIcon name="search" size={17} />
                    <input
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Search invoices..."
                      aria-label="Search invoices"
                    />
                    {searchTerm ? (
                      <button type="button" className="search-clear" onClick={() => setSearchTerm("")} aria-label="Clear search">
                        <TplIcon name="close" size={14} stroke={2.4} />
                      </button>
                    ) : null}
                  </label>
                  <Select value={filterStatus} onValueChange={setFilterStatus}>
                    <SelectTrigger className="w-[150px]" aria-label="Filter by status">
                      <SelectValue placeholder="Status" />
                    </SelectTrigger>
                    <SelectContent className="rounded-md">
                      {statusOptions.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value} className="rounded-md">
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={filterDate} onValueChange={setFilterDate}>
                    <SelectTrigger className="w-[140px]" aria-label="Filter by period">
                      <SelectValue placeholder="Period" />
                    </SelectTrigger>
                    <SelectContent className="rounded-md">
                      {dateFilterOptions.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value} className="rounded-md">
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {hasInvoiceFilters && (
                    <button
                      type="button"
                      className="btn ghost sm"
                      onClick={() => {
                        setSearchTerm("");
                        setFilterStatus("all");
                        setFilterDate("all");
                      }}
                    >
                      <TplIcon name="close" size={14} stroke={2.4} />
                      Clear
                    </button>
                  )}
                  <span className="grow" />
                  <Segmented
                    size="sm"
                    iconOnly
                    label="View"
                    value={viewMode}
                    onChange={(value: "table" | "grid") => setViewMode(value)}
                    items={[
                      { value: "table", label: "Table view", icon: "list" },
                      { value: "grid", label: "Grid view", icon: "grid" },
                    ]}
                  />
                </div>

                <AnimatePresence>
                  {selectedInvoices.length > 0 && (
                    <div className="bulkbar">
                      <span className="grow">{selectedInvoices.length} selected</span>
                      {canSendInvoices ? (
                        <button type="button" className="btn outline sm" onClick={handleBulkSend}>
                          <TplIcon name="send" size={14} />
                          Send
                        </button>
                      ) : null}
                      {canDeleteInvoices ? (
                        <button type="button" className="btn outline sm inv-danger" onClick={handleBulkDelete}>
                          <TplIcon name="trash" size={14} />
                          Delete
                        </button>
                      ) : null}
                    </div>
                  )}
                </AnimatePresence>

                {isLoading ? (
                  <div className="empty fin-loading" role="status" aria-live="polite">
                    <span className="empty-ic">
                      <TplIcon name="refresh" size={22} className="fin-spin" />
                    </span>
                    <strong>Loading invoices...</strong>
                  </div>
                ) : filteredInvoices.length === 0 ? (
                  <EmptyState onAdd={() => navigate("/invoice/create")} canCreate={canCreateInvoices} />
                ) : viewMode === "table" ? (
                  <>
                    <div className="table-wrap">
                      <table className="table ct-table inv-table">
                        <thead>
                          <tr>
                            <th className="td-menu">
                              <Checkbox
                                checked={
                                  selectedInvoices.length === paginatedInvoices.length &&
                                  paginatedInvoices.length > 0
                                }
                                onCheckedChange={handleSelectAll}
                                className="touch-exempt"
                                aria-label="Select all invoices on this page"
                              />
                            </th>
                            <th>Invoice</th>
                            <th>Client</th>
                            <th className="inv-job-col">Job / Property</th>
                            <th>Due Date</th>
                            <th>Status</th>
                            <th className="num">Amount</th>
                            <th className="num">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          <AnimatePresence>
                            {paginatedInvoices.map((invoice) => (
                              <InvoiceRow
                                key={invoice.id}
                                invoice={invoice}
                                isSelected={selectedInvoices.includes(invoice.id)}
                                onSelect={(checked) => handleSelectInvoice(invoice.id, checked)}
                                onView={() => openInvoice(invoice)}
                                onEdit={() => navigate(`/invoice/${invoice.id}/edit`)}
                                onDelete={() => openDeleteDialog(invoice)}
                                onSend={() => openSendDialog(invoice)}
                                onDownload={() => handleDownloadPDF(invoice)}
                                onDuplicate={() => handleDuplicate(invoice)}
                                onRecordPayment={() => openPaymentDialog(invoice)}
                                onPrint={() => handlePrintInvoice(invoice)}
                                onHistory={() => openInvoice(invoice)}
                                canUpdate={canUpdateInvoices}
                                canDelete={canDeleteInvoices}
                                canSend={canSendInvoices}
                                canMarkPaid={canMarkInvoicesPaid}
                                canCreate={canCreateInvoices}
                              />
                            ))}
                          </AnimatePresence>
                        </tbody>
                      </table>
                    </div>
                    {pager}
                  </>
                ) : (
                  <>
                    <div className="co-grid">
                      {paginatedInvoices.map((invoice) => (
                        <InvoiceCard
                          key={invoice.id}
                          invoice={invoice}
                          isSelected={selectedInvoices.includes(invoice.id)}
                          onSelect={(checked) => handleSelectInvoice(invoice.id, checked)}
                          onView={() => openInvoice(invoice)}
                          onEdit={() => navigate(`/invoice/${invoice.id}/edit`)}
                          onDelete={() => openDeleteDialog(invoice)}
                          onSend={() => openSendDialog(invoice)}
                          onDownload={() => handleDownloadPDF(invoice)}
                          onPrint={() => handlePrintInvoice(invoice)}
                          canUpdate={canUpdateInvoices}
                          canDelete={canDeleteInvoices}
                          canSend={canSendInvoices}
                        />
                      ))}
                    </div>
                    {pager}
                  </>
                )}
              </Card>

              {/* Right rail */}
              <div className="fin-rail">
                {/* Revenue */}
                <Card className="fin-card" d={520}>
                  <CardHead title="Revenue">
                    <span className="muted fin-card-note">All time</span>
                  </CardHead>
                  <div className="inv-rev">
                    <Ring value={collectionRate} size={86} stroke={9} color="var(--green)">
                      <b className="ct-ring-val">{Math.round(collectionRate * 100)}%</b>
                    </Ring>
                    <div className="fin-rev">
                      <strong>{formatCurrency(stats.paid)}</strong>
                      <small>Collected</small>
                      <span className="muted inv-rev-of">of {formatCurrency(stats.total)} invoiced</span>
                    </div>
                  </div>
                </Card>

                {/* Overdue Invoices Alert */}
                {stats.overdueCount > 0 && (
                  <div className="fin-alert danger">
                    <TplIcon name="info" size={18} />
                    <div className="fin-insight-text">
                      <strong>Overdue Invoices</strong>
                      <span>
                        {stats.overdueCount} invoice{stats.overdueCount > 1 ? "s" : ""} overdue totaling{" "}
                        <b>{formatCurrency(stats.overdue)}</b>
                      </span>
                      <button type="button" className="btn danger sm fin-alert-btn" onClick={() => setFilterStatus("overdue")}>
                        View Overdue
                      </button>
                    </div>
                  </div>
                )}

                {/* Quick Actions */}
                <Card className="fin-card" d={580}>
                  <CardHead title="Quick Actions" />
                  <div className="fin-quick">
                    {[
                      canCreateInvoices ? { icon: "plus", label: "Create Invoice", tone: "var(--accent)", action: () => navigate("/invoice/create") } : null,
                      { icon: "file", label: "Create Quote", tone: "var(--amber)", action: () => navigate("/quotes?action=create") },
                      canMarkInvoicesPaid
                        ? {
                            icon: "dollar",
                            label: "Record Payment",
                            tone: "var(--green)",
                            action: () => {
                              const candidates = invoices.filter((inv) => inv.status !== "Paid" && inv.status !== "Cancelled");
                              if (candidates.length === 0) {
                                toast({
                                  title: "No unpaid invoices",
                                  description: "There are no invoices ready for payment.",
                                });
                                return;
                              }
                              setInvoiceForPayment(null);
                              setPaymentDialogOpen(true);
                            },
                          }
                        : null,
                      { icon: "chart", label: "Generate Report", tone: "var(--teal)", action: () => navigate("/reports/revenue") },
                      { icon: "gear", label: "Invoice Settings", tone: "var(--muted)", action: () => navigate("/settings/billing") },
                    ].filter((action): action is { icon: string; label: string; tone: string; action: () => void } => Boolean(action)).map((action) => (
                      <button key={action.label} type="button" className="fin-quick-item" onClick={action.action}>
                        <span className="ct-kpi-ic fin-row-ic" style={{ "--kc": action.tone } as CSSProperties}>
                          <TplIcon name={action.icon} size={17} />
                        </span>
                        <span className="grow">{action.label}</span>
                        <TplIcon name="chevRight" size={15} />
                      </button>
                    ))}
                  </div>
                </Card>

                {/* Recent Activity */}
                <Card className="fin-card" d={640}>
                  <CardHead title="Recent Activity">
                    <button type="button" className="link-btn" onClick={() => navigate("/notifications")}>View All</button>
                  </CardHead>
                  <div className="fin-activity">
                    {recentActivity.length === 0 && <p className="muted fin-hint">No invoice activity recorded.</p>}
                    {recentActivity.map((activity) => {
                      const typeIcons: Record<string, { icon: string; tone: string }> = {
                        payment: { icon: "checkCircle", tone: "var(--green)" },
                        sent: { icon: "send", tone: "var(--blue)" },
                        viewed: { icon: "eye", tone: "var(--accent)" },
                        created: { icon: "plus", tone: "var(--accent)" },
                      };
                      const { icon, tone } = typeIcons[activity.type];

                      return (
                        <div key={activity.id} className="fin-activity-item">
                          <span className="ct-kpi-ic fin-row-ic" style={{ "--kc": tone } as CSSProperties}>
                            <TplIcon name={icon} size={15} />
                          </span>
                          <div className="person-text grow">
                            <strong>{activity.action}</strong>
                            <small>
                              <span className="fin-text-accent">{activity.invoice}</span> · {formatCurrency(activity.amount, activity.currency)}
                            </small>
                          </div>
                          <small className="muted nowrap">{formatDate(activity.time)}</small>
                        </div>
                      );
                    })}
                  </div>
                </Card>

                {/* Payment Methods Summary */}
                <Card className="fin-card" d={700}>
                  <CardHead title="Payment Methods" />
                  <div className="fin-methods">
                    {paymentMethodSummary.length === 0 && <p className="muted fin-hint">No payment methods recorded.</p>}
                    {paymentMethodSummary.map((item, index) => (
                      <div key={index} className="fin-method">
                        <div className="fin-method-head">
                          <span className="muted">{item.method}</span>
                          <strong>{item.percentage}%</strong>
                        </div>
                        <Progress value={item.percentage} color={["var(--accent)", "var(--green)", "var(--amber)", "var(--teal)", "var(--blue)"][index % 5]} />
                      </div>
                    ))}
                  </div>
                </Card>

                {/* Pro Tip */}
                <div className="fin-alert">
                  <TplIcon name="sparkle" size={16} />
                  <div className="fin-insight-text">
                    <strong>Pro Tip</strong>
                    <span>Payment reminder settings</span>
                    <button type="button" className="link-btn fin-alert-btn" onClick={() => navigate("/settings/notifications")}>
                      Configure Reminders →
                    </button>
                  </div>
                </div>
              </div>
            </div>
            )}
          </div>
        </div>
      </div>
        <Drawer open={isMobile && isFilterDrawerOpen} onOpenChange={setIsFilterDrawerOpen}>
          <DrawerContent className="max-h-[85dvh] rounded-t-[24px] border-none bg-card px-0">
            <DrawerHeader className="px-5 pb-2 text-left">
              <DrawerTitle className="text-foreground">Filter Invoices</DrawerTitle>
              <DrawerDescription>
                Refine the invoice list by time period and switch the mobile card style.
              </DrawerDescription>
            </DrawerHeader>
            <div className="space-y-5 px-5 pb-6 pt-2">
              <div className="space-y-2">
                <label className="text-sm font-medium text-ink-2">Date range</label>
                <Select value={filterDate} onValueChange={setFilterDate}>
                  <SelectTrigger className="h-11 rounded-xl border-[rgba(15,23,42,0.06)]">
                    <SelectValue placeholder="Period" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    {dateFilterOptions.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-ink-2">Export</label>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleExport}
                  className="h-11 w-full rounded-xl border-[rgba(15,23,42,0.06)]"
                >
                  <Download size={16} className="mr-2" />
                  Export current results
                </Button>
              </div>
            </div>
            <DrawerFooter className="border-t border-[rgba(15,23,42,0.06)] bg-card px-5 pb-6 pt-4">
              <Button
                type="button"
                variant="outline"
                className="h-11 rounded-xl"
                onClick={() => {
                  setFilterDate("all");
                  setIsFilterDrawerOpen(false);
                }}
              >
                Clear filters
              </Button>
              <Button
                type="button"
                className="h-11 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90"
                onClick={() => setIsFilterDrawerOpen(false)}
              >
                Apply
              </Button>
            </DrawerFooter>
          </DrawerContent>
        </Drawer>

        {/* ============================================ */}
        {/* DIALOGS */}
        {/* ============================================ */}

        {/* Delete Confirmation Dialog */}
        <Dialog open={Boolean(invoiceToPreview)} onOpenChange={(open) => !open && setInvoiceToPreview(null)}>
          <DialogContent className="sm:max-w-xl rounded-md" data-testid="demo-invoice-preview">
            <DialogHeader>
              <DialogTitle>{invoiceToPreview?.invoiceNumber} · {invoiceToPreview?.clientName}</DialogTitle>
              <DialogDescription>Sample invoice preview. No production record will be changed.</DialogDescription>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-4 rounded-md border border-[rgba(15,23,42,0.06)] bg-soft p-4 text-sm">
              <div><p className="text-muted-foreground">Status</p><p className="font-semibold text-foreground">{invoiceToPreview?.status}</p></div>
              <div><p className="text-muted-foreground">Total</p><p className="font-semibold text-foreground">{formatCurrency(invoiceToPreview?.total, invoiceToPreview?.currency)}</p></div>
              <div><p className="text-muted-foreground">Invoice date</p><p className="font-semibold text-foreground">{invoiceToPreview?.invoiceDate}</p></div>
              <div><p className="text-muted-foreground">Due date</p><p className="font-semibold text-foreground">{invoiceToPreview?.dueDate || "On receipt"}</p></div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setInvoiceToPreview(null)}>Close preview</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Delete Confirmation Dialog */}
        <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
          <AlertDialogContent className="rounded-md">
            <AlertDialogHeader>
              <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-4">
                <Trash2 size={24} className="text-red-600" />
              </div>
              <AlertDialogTitle className="text-center text-foreground">
                Delete Invoice
              </AlertDialogTitle>
              <AlertDialogDescription className="text-center">
                Are you sure you want to delete invoice{" "}
                <span className="font-semibold text-foreground">
                  {invoiceToDelete?.invoiceNumber}
                </span>
                ? This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter className="gap-3 sm:justify-center">
              <AlertDialogCancel className="rounded-md">Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={handleDeleteInvoice}
                disabled={isDeleting}
                className="bg-red-600 hover:bg-red-700 rounded-md"
              >
                {isDeleting ? (
                  <>
                    <Loader2 size={16} className="animate-spin mr-2" />
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 size={16} className="mr-2" />
                    Delete Invoice
                  </>
                )}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Record Payment Dialog */}
        <RecordPaymentDialog
          isOpen={paymentDialogOpen}
          onClose={() => {
            setPaymentDialogOpen(false);
            setInvoiceForPayment(null);
          }}
          invoice={invoiceForPayment}
          invoices={invoices}
          onSubmit={handleRecordPayment}
        />

        {/* Send Invoice Dialog */}
        <SendInvoiceDialog
          isOpen={sendDialogOpen}
          onClose={() => {
            setSendDialogOpen(false);
            setInvoiceToSend(null);
          }}
          invoice={invoiceToSend}
          onSend={handleSendInvoice}
        />
    </>
  );
};

export default InvoicePage;
