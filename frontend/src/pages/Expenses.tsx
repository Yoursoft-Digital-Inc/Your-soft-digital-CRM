// src/pages/Expenses.tsx

import React, { useState, useEffect, useMemo, type CSSProperties } from "react";
// import { Sidebar } from "@/components/Sidebar"; // Removed: global sidebar in App.tsx
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useToast } from "@/components/ui/use-toast";
import { cn } from "@/lib/utils";
import { getExpenses, createExpense, updateExpense, deleteExpense, approveExpense } from "@/features/expenses";
import { Card, PageHead, Progress, Segmented } from "@/components/planora/tpl/ui";
import Illustration from "@/components/planora/tpl/Illustrations";
import { Button as TplButton, FinCard, FinChip, FinEmpty, FinLoading, FinPage, FinSearch, FinToolbar, Icon, type FinTone } from "./finance-tpl/kit";
import "./expenses-planora.css";
import {
  Bell,
  Search,
  Plus,
  Filter,
  Download,
  Upload,
  MoreVertical,
  MoreHorizontal,
  LayoutGrid,
  List,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Eye,
  Pencil,
  Trash2,
  Copy,
  X,
  Check,
  CheckCircle2,
  AlertCircle,
  Clock,
  Calendar,
  CalendarDays,
  DollarSign,
  CreditCard,
  Wallet,
  Receipt,
  FileText,
  Paperclip,
  Image as ImageIcon,
  TrendingUp,
  TrendingDown,
  ArrowUpRight,
  ArrowDownRight,
  RefreshCw,
  Settings,
  PieChart,
  BarChart3,
  Activity,
  Building2,
  Briefcase,
  Car,
  Coffee,
  Utensils,
  Plane,
  Home,
  ShoppingCart,
  Wifi,
  Phone,
  Monitor,
  Zap,
  Sparkles,
  Tag,
  Users,
  UserCheck,
  CircleDollarSign,
  Banknote,
  ArrowLeftRight,
  FileSpreadsheet,
  Printer,
  Send,
  type LucideIcon,
} from "lucide-react";

// ============================================
// CONFIGURATION
// ============================================

// ============================================
// TYPES
// ============================================

interface Expense {
  id: string;
  item: string;
  description?: string;
  category: string;
  amount: number;
  currency: string;
  date: string;
  vendor: string;
  paymentMethod: string;
  status: "pending" | "approved" | "rejected" | "reimbursed";
  receipt?: string;
  receiptUrl?: string;
  tags?: string[];
  notes?: string;
  submittedBy: string;
  approvedBy?: string;
  project?: string;
  client?: string;
  createdAt: string;
  updatedAt?: string;
}

interface ExpenseCategory {
  id: string;
  name: string;
  icon: LucideIcon;
  color: string;
}

interface ExpenseStats {
  totalExpenses: number;
  totalRevenue: number;
  netProfit: number;
  pendingApprovals: number;
  thisMonthExpenses: number;
  lastMonthExpenses: number;
  expenseChange: number;
  revenueChange: number;
  profitChange: number;
}

// ============================================
// CONSTANTS & DATA
// ============================================

const expenseCategories: ExpenseCategory[] = [
  { id: "travel", name: "Travel & Transport", icon: Plane, color: "#3B82F6" },
  { id: "meals", name: "Meals & Entertainment", icon: Utensils, color: "#F97316" },
  { id: "office", name: "Office Supplies", icon: Briefcase, color: "#8B5CF6" },
  { id: "software", name: "Software & Tools", icon: Monitor, color: "#1264ff" },
  { id: "utilities", name: "Utilities", icon: Zap, color: "#EAB308" },
  { id: "marketing", name: "Marketing", icon: TrendingUp, color: "#EC4899" },
  { id: "rent", name: "Rent & Facilities", icon: Building2, color: "#6B7280" },
  { id: "other", name: "Other", icon: Receipt, color: "#64748B" },
];

const paymentMethods = [
  { id: "credit_card", name: "Credit Card", icon: CreditCard },
  { id: "debit_card", name: "Debit Card", icon: CreditCard },
  { id: "cash", name: "Cash", icon: Banknote },
  { id: "bank_transfer", name: "Bank Transfer", icon: ArrowLeftRight },
  { id: "company_card", name: "Company Card", icon: Wallet },
  { id: "reimbursement", name: "Reimbursement", icon: CircleDollarSign },
];

// Initial state removed — data is fetched from API on mount

const defaultExpenseStats: ExpenseStats = {
  totalExpenses: 0,
  totalRevenue: 0,
  netProfit: 0,
  pendingApprovals: 0,
  thisMonthExpenses: 0,
  lastMonthExpenses: 0,
  expenseChange: 0,
  revenueChange: 0,
  profitChange: 0,
};

// ============================================
// UTILITY FUNCTIONS
// ============================================

const formatCurrency = (amount: number, currency: string = "CAD"): string => {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: currency,
  }).format(amount);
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

const getStatusColor = (status: string) => {
  switch (status) {
    case "approved":
      return { bg: "bg-green-50", text: "text-green-600", dot: "bg-green-500" };
    case "pending":
      return { bg: "bg-yellow-50", text: "text-yellow-600", dot: "bg-yellow-500" };
    case "rejected":
      return { bg: "bg-red-50", text: "text-red-600", dot: "bg-red-500" };
    case "reimbursed":
      return { bg: "bg-blue-50", text: "text-primary", dot: "bg-primary" };
    default:
      return { bg: "bg-soft", text: "text-ink-2", dot: "bg-soft0" };
  }
};

const getCategoryInfo = (categoryId: string): ExpenseCategory => {
  return expenseCategories.find((c) => c.id === categoryId) || expenseCategories[7];
};

const getPaymentMethodInfo = (methodId: string) => {
  return paymentMethods.find((m) => m.id === methodId) || paymentMethods[0];
};


// ============================================
// STAT CARD COMPONENT (template KPI tile)
// ============================================

const KPI_TONE: Record<string, string> = {
  teal: "var(--teal)", gold: "var(--amber)", navy: "var(--ink-2)", purple: "var(--accent)", green: "var(--green)", blue: "var(--blue)", red: "var(--red)",
};

const StatCard = ({
  title,
  value,
  change,
  changeLabel,
  icon,
  color,
  prefix = "",
  delay = 0,
  trend,
}: {
  title: string;
  value: string | number;
  change?: number;
  changeLabel?: string;
  icon: string;
  color: "teal" | "gold" | "navy" | "purple" | "green" | "blue" | "red";
  prefix?: string;
  delay?: number;
  trend?: "up" | "down";
}) => {
  const up = trend === "up" || (trend === undefined && (change ?? 0) >= 0);
  return (
    <Card className="ct-kpi" d={160 + delay * 1000} style={{ "--kc": KPI_TONE[color] } as CSSProperties}>
      <span className="ct-kpi-ic rv" style={{ "--i": 0 } as CSSProperties}>
        <Icon name={icon} size={19} stroke={2} />
      </span>
      <div>
        <small className="rv" style={{ "--i": 1 } as CSSProperties}>{title}</small>
        <strong className="rv" style={{ "--i": 2 } as CSSProperties}>
          {prefix}{typeof value === "number" ? value.toLocaleString() : value}
        </strong>
        {change !== undefined ? (
          <em className={cn("rv", up ? "fin-text-green" : "fin-text-red")} style={{ "--i": 3 } as CSSProperties}>
            {up ? "+" : "-"}{Math.abs(change)}% {changeLabel}
          </em>
        ) : changeLabel ? (
          <em className="rv" style={{ "--i": 3 } as CSSProperties}>{changeLabel}</em>
        ) : null}
      </div>
    </Card>
  );
};

const STATUS_TONE: Record<Expense["status"], FinTone> = {
  approved: "green",
  pending: "amber",
  rejected: "red",
  reimbursed: "blue",
};

const StatusChip = ({ status }: { status: Expense["status"] }) => (
  <FinChip tone={STATUS_TONE[status] ?? "neutral"} className="exp-status">{status}</FinChip>
);

const CategoryIcon = ({ category, size = 18 }: { category: ExpenseCategory; size?: number }) => {
  const CatIcon = category.icon;
  return (
    <span className="ct-kpi-ic fin-row-ic" style={{ "--kc": category.color } as CSSProperties}>
      <CatIcon size={size} />
    </span>
  );
};

// ============================================
// EXPENSE ROW COMPONENT
// ============================================

const ExpenseRow = ({
  expense,
  isSelected,
  onSelect,
  onView,
  onEdit,
  onDelete,
  onStatusChange,
}: {
  expense: Expense;
  isSelected: boolean;
  onSelect: () => void;
  onView: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onStatusChange: (status: Expense["status"]) => void;
}) => {
  const categoryInfo = getCategoryInfo(expense.category);

  return (
    <tr className="fin-click" data-state={isSelected ? "selected" : undefined} onClick={onView}>
      <td onClick={(e) => e.stopPropagation()}>
        <Checkbox checked={isSelected} onCheckedChange={onSelect} aria-label={`Select ${expense.item}`} />
      </td>
      <td>
        <div className="person">
          <CategoryIcon category={categoryInfo} />
          <div className="person-text">
            <strong className="fin-clip">{expense.item}</strong>
            <small className="fin-clip">{[expense.vendor, expense.project].filter(Boolean).join(" · ") || "No vendor"}</small>
          </div>
        </div>
      </td>
      <td>
        <span className="chip fin-cat-chip" style={{ "--cc": categoryInfo.color } as CSSProperties}>{categoryInfo.name}</span>
      </td>
      <td className="nowrap muted">{formatDate(expense.date)}</td>
      <td className="num"><strong>{formatCurrency(expense.amount, expense.currency)}</strong></td>
      <td><StatusChip status={expense.status} /></td>
      <td className="muted">{expense.submittedBy}</td>
      <td className="td-menu" onClick={(e) => e.stopPropagation()}>
        <div className="fin-row-actions">
          <TplButton variant="ghost" size="icon" onClick={onView} title="View Details" aria-label={`View ${expense.item}`}>
            <Icon name="eye" size={16} />
          </TplButton>
          <TplButton variant="ghost" size="icon" onClick={onEdit} title="Edit" aria-label={`Edit ${expense.item}`}>
            <Icon name="pencil" size={16} />
          </TplButton>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <TplButton variant="ghost" size="icon" aria-label={`Actions for ${expense.item}`}>
                <Icon name="dotsV" size={16} />
              </TplButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48 rounded-md">
              <DropdownMenuItem onClick={onView} className="rounded-md">
                <Eye size={14} className="mr-2" /> View Details
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onEdit} className="rounded-md">
                <Pencil size={14} className="mr-2" /> Edit
              </DropdownMenuItem>
              <DropdownMenuItem className="rounded-md">
                <Copy size={14} className="mr-2" /> Duplicate
              </DropdownMenuItem>
              <DropdownMenuItem className="rounded-md">
                <Receipt size={14} className="mr-2" /> View Receipt
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {expense.status === "pending" && (
                <>
                  <DropdownMenuItem onClick={() => onStatusChange("approved")} className="rounded-md text-success">
                    <CheckCircle2 size={14} className="mr-2" /> Approve
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onStatusChange("rejected")} className="rounded-md text-destructive">
                    <X size={14} className="mr-2" /> Reject
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              )}
              <DropdownMenuItem onClick={onDelete} className="rounded-md text-destructive focus:text-destructive">
                <Trash2 size={14} className="mr-2" /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </td>
    </tr>
  );
};

// ============================================
// EXPENSE CARD COMPONENT (GRID VIEW + PHONE LIST)
// ============================================

const ExpenseCard = ({
  expense,
  isSelected,
  onSelect,
  onView,
  onEdit,
  onDelete,
  onStatusChange,
  delay = 0,
}: {
  expense: Expense;
  isSelected: boolean;
  onSelect: () => void;
  onView: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onStatusChange: (status: Expense["status"]) => void;
  delay?: number;
}) => {
  const categoryInfo = getCategoryInfo(expense.category);

  return (
    <Card
      as="article"
      className={cn("co-card fin-svc-card exp-card", isSelected && "hl")}
      d={200 + delay * 1000}
      style={{ "--lc": categoryInfo.color } as CSSProperties}
      onClick={onView}
    >
      <span className="co-band" aria-hidden="true" />
      <div className="co-top">
        <span className="ct-kpi-ic fin-svc-ic" style={{ "--kc": categoryInfo.color } as CSSProperties}>
          <categoryInfo.icon size={22} />
        </span>
        <div className="co-name">
          <h4>{expense.item}</h4>
          <small>{expense.vendor || "No vendor"}</small>
        </div>
        <div className="fin-svc-menu" onClick={(e) => e.stopPropagation()}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <TplButton variant="ghost" size="icon" aria-label={`Actions for ${expense.item}`}>
                <Icon name="dotsH" size={16} />
              </TplButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48 rounded-md">
              <DropdownMenuItem onClick={onView} className="rounded-md">
                <Eye size={14} className="mr-2" /> View Details
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onEdit} className="rounded-md">
                <Pencil size={14} className="mr-2" /> Edit
              </DropdownMenuItem>
              {expense.status === "pending" && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => onStatusChange("approved")} className="rounded-md text-success">
                    <CheckCircle2 size={14} className="mr-2" /> Approve
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onStatusChange("rejected")} className="rounded-md text-destructive">
                    <X size={14} className="mr-2" /> Reject
                  </DropdownMenuItem>
                </>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onDelete} className="rounded-md text-destructive focus:text-destructive">
                <Trash2 size={14} className="mr-2" /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <p className="fin-svc-price">
        <strong>{formatCurrency(expense.amount, expense.currency)}</strong>
      </p>

      <dl className="co-stats exp-stats">
        <div>
          <dt>Status</dt>
          <dd><StatusChip status={expense.status} /></dd>
        </div>
        <div>
          <dt>Date</dt>
          <dd>{formatDate(expense.date)}</dd>
        </div>
        <div>
          <dt>Job</dt>
          <dd className="fin-clip">{expense.project || "—"}</dd>
        </div>
      </dl>

      <div className="co-foot" onClick={(e) => e.stopPropagation()}>
        <span className="co-owner">
          <Checkbox checked={isSelected} onCheckedChange={onSelect} aria-label={`Select ${expense.item}`} />
          <span className="chip fin-cat-chip" style={{ "--cc": categoryInfo.color } as CSSProperties}>{categoryInfo.name}</span>
        </span>
        <small className="muted fin-clip">{expense.submittedBy}</small>
      </div>

      {expense.tags && expense.tags.length > 0 && (
        <div className="exp-tags">
          {expense.tags.slice(0, 3).map((tag) => (
            <span key={tag} className="chip">{tag}</span>
          ))}
        </div>
      )}
    </Card>
  );
};

// ============================================
// ADD/EDIT EXPENSE DIALOG
// ============================================

const ExpenseFormDialog = ({
  isOpen,
  onClose,
  expense,
  onSubmit,
}: {
  isOpen: boolean;
  onClose: () => void;
  expense: Expense | null;
  onSubmit: (data: Partial<Expense>) => Promise<void>;
}) => {
  const [formData, setFormData] = useState({
    item: "",
    description: "",
    category: "office",
    amount: "",
    currency: "CAD",
    date: new Date().toISOString().split("T")[0],
    vendor: "",
    paymentMethod: "credit_card",
    project: "",
    client: "",
    tags: "",
    notes: "",
  });
  const [saving, setSaving] = useState(false);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);

  useEffect(() => {
    if (expense) {
      setFormData({
        item: expense.item,
        description: expense.description || "",
        category: expense.category,
        amount: expense.amount.toString(),
        currency: expense.currency,
        date: expense.date,
        vendor: expense.vendor,
        paymentMethod: expense.paymentMethod,
        project: expense.project || "",
        client: expense.client || "",
        tags: expense.tags?.join(", ") || "",
        notes: expense.notes || "",
      });
    } else {
      setFormData({
        item: "",
        description: "",
        category: "office",
        amount: "",
        currency: "CAD",
        date: new Date().toISOString().split("T")[0],
        vendor: "",
        paymentMethod: "credit_card",
        project: "",
        client: "",
        tags: "",
        notes: "",
      });
    }
    setReceiptFile(null);
  }, [expense, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.item.trim() || !formData.amount || !formData.vendor.trim()) {
      return;
    }

    setSaving(true);
    try {
      await onSubmit({
        ...formData,
        amount: parseFloat(formData.amount),
        tags: formData.tags
          .split(",")
          .map((t) => t.trim())
          .filter((t) => t.length > 0),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="zf-dialog zf-scope zf-md p-0 overflow-hidden">
        <div className="zf-split">
          <div className="zf-split-main">
        <div className="zf-header">
          <div className="zf-header-icon"><Receipt size={20} /></div>
          <DialogHeader className="zf-header-text">
            <DialogTitle className="zf-header-title">
              {expense ? "Edit Expense" : "Add New Expense"}
            </DialogTitle>
            <DialogDescription className="zf-header-desc">
              {expense ? "Update expense details" : "Record a new business expense"}
            </DialogDescription>
          </DialogHeader>
        </div>

        <form onSubmit={handleSubmit} className="zf-body space-y-5">
          {/* Item Name */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-ink-2">
              Expense Item <span className="text-red-500">*</span>
            </Label>
            <div className="relative">
              <Receipt size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" />
              <Input
                value={formData.item}
                onChange={(e) => setFormData({ ...formData, item: e.target.value })}
                placeholder="e.g., Office Supplies, Travel, Software"
                required
                className="h-11 pl-10 rounded-md border-[rgba(15,23,42,0.06)] focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>
          </div>

          {/* Description */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-ink-2">Description</Label>
            <Textarea
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Add details about this expense..."
              rows={2}
              className="rounded-md border-[rgba(15,23,42,0.06)] focus:border-primary focus:ring-2 focus:ring-primary/20 resize-none"
            />
          </div>

          {/* Amount & Date */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-sm font-medium text-ink-2">
                Amount <span className="text-red-500">*</span>
              </Label>
              <div className="relative">
                <DollarSign size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" />
                <Input
                  type="number"
                  step="0.01"
                  value={formData.amount}
                  onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                  placeholder="0.00"
                  required
                  className="h-11 pl-10 rounded-md border-[rgba(15,23,42,0.06)] focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-medium text-ink-2">
                Date <span className="text-red-500">*</span>
              </Label>
              <div className="relative">
                <Calendar size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" />
                <Input
                  type="date"
                  value={formData.date}
                  onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                  required
                  className="h-11 pl-10 rounded-md border-[rgba(15,23,42,0.06)] focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>
          </div>

          {/* Vendor & Category */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-sm font-medium text-ink-2">
                Vendor <span className="text-red-500">*</span>
              </Label>
              <div className="relative">
                <Building2 size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" />
                <Input
                  value={formData.vendor}
                  onChange={(e) => setFormData({ ...formData, vendor: e.target.value })}
                  placeholder="Company or vendor name"
                  required
                  className="h-11 pl-10 rounded-md border-[rgba(15,23,42,0.06)] focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-medium text-ink-2">Category</Label>
              <Select
                value={formData.category}
                onValueChange={(val) => setFormData({ ...formData, category: val })}
              >
                <SelectTrigger className="h-11 rounded-md border-[rgba(15,23,42,0.06)]">
                  <SelectValue placeholder="Select category" />
                </SelectTrigger>
                <SelectContent className="rounded-md">
                  {expenseCategories.map((cat) => (
                    <SelectItem key={cat.id} value={cat.id} className="rounded-md">
                      <div className="flex items-center gap-2">
                        <cat.icon size={14} style={{ color: cat.color }} />
                        {cat.name}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Payment Method & Currency */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-sm font-medium text-ink-2">Payment Method</Label>
              <Select
                value={formData.paymentMethod}
                onValueChange={(val) => setFormData({ ...formData, paymentMethod: val })}
              >
                <SelectTrigger className="h-11 rounded-md border-[rgba(15,23,42,0.06)]">
                  <SelectValue placeholder="Select method" />
                </SelectTrigger>
                <SelectContent className="rounded-md">
                  {paymentMethods.map((method) => (
                    <SelectItem key={method.id} value={method.id} className="rounded-md">
                      <div className="flex items-center gap-2">
                        <method.icon size={14} className="text-muted-foreground" />
                        {method.name}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-medium text-ink-2">Currency</Label>
              <Select
                value={formData.currency}
                onValueChange={(val) => setFormData({ ...formData, currency: val })}
              >
                <SelectTrigger className="h-11 rounded-md border-[rgba(15,23,42,0.06)]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-md">
                  <SelectItem value="CAD" className="rounded-md">CAD - Canadian Dollar</SelectItem>
                  <SelectItem value="USD" className="rounded-md">USD - US Dollar</SelectItem>
                  <SelectItem value="EUR" className="rounded-md">EUR - Euro</SelectItem>
                  <SelectItem value="GBP" className="rounded-md">GBP - British Pound</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Project & Client */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-sm font-medium text-ink-2">Project (Optional)</Label>
              <div className="relative">
                <Briefcase size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" />
                <Input
                  value={formData.project}
                  onChange={(e) => setFormData({ ...formData, project: e.target.value })}
                  placeholder="Associated project"
                  className="h-11 pl-10 rounded-md border-[rgba(15,23,42,0.06)] focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-medium text-ink-2">Client (Optional)</Label>
              <div className="relative">
                <Users size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" />
                <Input
                  value={formData.client}
                  onChange={(e) => setFormData({ ...formData, client: e.target.value })}
                  placeholder="Associated client"
                  className="h-11 pl-10 rounded-md border-[rgba(15,23,42,0.06)] focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>
          </div>

          {/* Tags */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-ink-2">Tags</Label>
            <div className="relative">
              <Tag size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" />
              <Input
                value={formData.tags}
                onChange={(e) => setFormData({ ...formData, tags: e.target.value })}
                placeholder="Add tags separated by commas"
                className="h-11 pl-10 rounded-md border-[rgba(15,23,42,0.06)] focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>
          </div>

          {/* Receipt Upload */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-ink-2">Receipt</Label>
            <div className="border-2 border-dashed border-[rgba(15,23,42,0.06)] rounded-md p-6 text-center hover:border-primary transition-colors cursor-pointer">
              <label className="cursor-pointer">
                <div className="w-12 h-12 mx-auto mb-3 rounded-md bg-white/5 flex items-center justify-center">
                  <Paperclip size={24} className="text-ink-2" />
                </div>
                <p className="text-sm text-ink-2 mb-1">
                  {receiptFile ? receiptFile.name : "Click to upload receipt"}
                </p>
                <p className="text-xs text-ink-2">PNG, JPG, PDF up to 10MB</p>
                <input
                  type="file"
                  className="hidden"
                  accept="image/*,.pdf"
                  onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>
          </div>

          {/* Notes */}
          <div className="space-y-2">
            <Label className="text-sm font-medium text-ink-2">Notes</Label>
            <Textarea
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              placeholder="Additional notes..."
              rows={2}
              className="rounded-md border-[rgba(15,23,42,0.06)] focus:border-primary focus:ring-2 focus:ring-primary/20 resize-none"
            />
          </div>

          <div className="zf-footer">
            <Button type="button" data-zf-secondary onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              data-zf-primary
              disabled={saving || !formData.item || !formData.amount || !formData.vendor}
            >
              {saving ? (
                <>
                  <RefreshCw size={16} className="mr-2 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  {expense ? <Check size={16} className="mr-2" /> : <Plus size={16} className="mr-2" />}
                  {expense ? "Update Expense" : "Add Expense"}
                </>
              )}
            </Button>
          </div>
        </form>
          </div>
          <FormAside variant="invoice" title="Stay on top of spend" caption="Track vendors, categories, and receipts in one place." />
        </div>
      </DialogContent>
    </Dialog>
  );
};

// ============================================
// EXPENSE DETAILS DIALOG
// ============================================

const ExpenseDetailsDialog = ({
  isOpen,
  onClose,
  expense,
  onEdit,
  onStatusChange,
}: {
  isOpen: boolean;
  onClose: () => void;
  expense: Expense | null;
  onEdit: () => void;
  onStatusChange: (status: Expense["status"]) => void;
}) => {
  if (!expense) return null;

  const categoryInfo = getCategoryInfo(expense.category);
  const CategoryIcon = categoryInfo.icon;
  const paymentInfo = getPaymentMethodInfo(expense.paymentMethod);
  const PaymentIcon = paymentInfo.icon;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="zf-dialog sm:max-w-[880px] p-0 overflow-hidden">
        <div className="zf-split">
          <div className="zf-split-main">
            <div className="zf-header">
              <div className="zf-header-icon">
                <CategoryIcon size={20} />
              </div>
              <DialogHeader className="zf-header-text">
                <DialogTitle className="zf-header-title">{expense.item}</DialogTitle>
                <DialogDescription className="zf-header-desc">{expense.vendor}</DialogDescription>
              </DialogHeader>
              <div className="zf-header-badges">
                <span
                  className={cn(
                    "zf-badge capitalize",
                    expense.status === "approved"
                      ? "tone-green"
                      : expense.status === "rejected"
                        ? "tone-red"
                        : "tone-amber"
                  )}
                >
                  <span className="zf-dot" style={{ backgroundColor: "currentColor" }} />
                  {expense.status}
                </span>
              </div>
            </div>

            <div className="zf-body">
              {/* Amount */}
              <div className="zf-detail-row">
                <span className="zf-detail-chip tone-green">
                  <CircleDollarSign size={18} />
                </span>
                <div className="zf-detail-main">
                  <p className="zf-detail-title zf-amount">
                    {formatCurrency(expense.amount, expense.currency)}
                  </p>
                  <p className="zf-detail-sub">{formatDate(expense.date)}</p>
                </div>
              </div>

              {/* Description */}
              {expense.description && (
                <div className="zf-detail-note">
                  <p className="zf-detail-title">Description</p>
                  <p className="zf-detail-sub">{expense.description}</p>
                </div>
              )}

              {/* Category */}
              <div className="zf-detail-row">
                <span className="zf-detail-chip">
                  <CategoryIcon size={18} />
                </span>
                <div className="zf-detail-main">
                  <p className="zf-detail-title">Category</p>
                  <p className="zf-detail-sub">{categoryInfo.name}</p>
                </div>
              </div>

              {/* Payment Method */}
              <div className="zf-detail-row">
                <span className="zf-detail-chip tone-blue">
                  <PaymentIcon size={18} />
                </span>
                <div className="zf-detail-main">
                  <p className="zf-detail-title">Payment Method</p>
                  <p className="zf-detail-sub">{paymentInfo.name}</p>
                </div>
              </div>

              {/* Submitted By */}
              <div className="zf-detail-row">
                <span className="zf-detail-chip tone-cyan">
                  <UserCheck size={18} />
                </span>
                <div className="zf-detail-main">
                  <p className="zf-detail-title">Submitted By</p>
                  <p className="zf-detail-sub">{expense.submittedBy}</p>
                </div>
              </div>

              {/* Approved By */}
              <div className="zf-detail-row">
                <span className={cn("zf-detail-chip", expense.approvedBy ? "tone-green" : "tone-amber")}>
                  <CheckCircle2 size={18} />
                </span>
                <div className="zf-detail-main">
                  <p className="zf-detail-title">Approved By</p>
                  <p className="zf-detail-sub">{expense.approvedBy || "Pending"}</p>
                </div>
              </div>

              {/* Project */}
              {expense.project && (
                <div className="zf-detail-row">
                  <span className="zf-detail-chip tone-blue">
                    <Briefcase size={18} />
                  </span>
                  <div className="zf-detail-main">
                    <p className="zf-detail-title">Project</p>
                    <p className="zf-detail-sub">{expense.project}</p>
                  </div>
                </div>
              )}

              {/* Client */}
              {expense.client && (
                <div className="zf-detail-row">
                  <span className="zf-detail-chip tone-amber">
                    <Users size={18} />
                  </span>
                  <div className="zf-detail-main">
                    <p className="zf-detail-title">Client</p>
                    <p className="zf-detail-sub">{expense.client}</p>
                  </div>
                </div>
              )}

              {/* Tags */}
              {expense.tags && expense.tags.length > 0 && (
                <div className="zf-detail-row">
                  <span className="zf-detail-chip">
                    <Tag size={18} />
                  </span>
                  <div className="zf-detail-main">
                    <p className="zf-detail-title">Tags</p>
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {expense.tags.map((tag) => (
                        <span key={tag} className="zf-badge tone-blue">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Notes */}
              {expense.notes && (
                <div className="zf-detail-note">
                  <p className="zf-detail-title">Notes</p>
                  <p className="zf-detail-sub">{expense.notes}</p>
                </div>
              )}

              {/* Receipt */}
              <div className="zf-detail-row">
                <span className="zf-detail-chip tone-blue">
                  <ImageIcon size={18} />
                </span>
                <div className="zf-detail-main">
                  <p className="zf-detail-title">Receipt</p>
                  {expense.receiptUrl ? (
                    <>
                      <p className="zf-detail-sub">receipt.pdf · Uploaded on {formatDate(expense.createdAt)}</p>
                    </>
                  ) : (
                    <p className="zf-detail-sub">No receipt attached</p>
                  )}
                </div>
                {expense.receiptUrl ? (
                  <button type="button" className="zf-btn zf-btn-secondary zf-btn-sm">
                    <Download size={14} />
                    Download
                  </button>
                ) : null}
              </div>

              {/* Activity */}
              <div className="zf-detail-row">
                <span className="zf-detail-chip tone-purple">
                  <Receipt size={18} />
                </span>
                <div className="zf-detail-main">
                  <p className="zf-detail-title">Activity</p>
                  <div className="zf-detail-list">
                    <div className="zf-detail-person">
                      <span className="zf-detail-chip tone-blue" style={{ width: 28, height: 28, borderRadius: 999 }}>
                        <Plus size={13} />
                      </span>
                      <div className="zf-detail-main">
                        <p className="zf-detail-title">Expense created</p>
                        <p className="zf-detail-sub">{getRelativeTime(expense.createdAt)}</p>
                      </div>
                    </div>
                    {expense.status === "approved" && expense.approvedBy && (
                      <div className="zf-detail-person">
                        <span className="zf-detail-chip tone-green" style={{ width: 28, height: 28, borderRadius: 999 }}>
                          <CheckCircle2 size={13} />
                        </span>
                        <div className="zf-detail-main">
                          <p className="zf-detail-title">Approved by {expense.approvedBy}</p>
                          <p className="zf-detail-sub">{getRelativeTime(expense.updatedAt || expense.createdAt)}</p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="zf-footer">
              {expense.status === "pending" && (
                <>
                  <button
                    type="button"
                    className="zf-btn zf-btn-danger"
                    onClick={() => onStatusChange("rejected")}
                  >
                    <X size={15} />
                    Reject
                  </button>
                  <button
                    type="button"
                    className="zf-btn zf-btn-success"
                    onClick={() => onStatusChange("approved")}
                  >
                    <CheckCircle2 size={15} />
                    Approve
                  </button>
                </>
              )}
              <button type="button" className="zf-btn zf-btn-secondary" onClick={onEdit}>
                <Pencil size={15} />
                Edit
              </button>
            </div>
          </div>
          <FormAside
            variant="payment"
            title="Expense at a glance"
            caption="Amounts, approvals and receipts in one place"
          />
        </div>
      </DialogContent>
    </Dialog>
  );
};

// ============================================
// BUDGET OVERVIEW COMPONENT
// ============================================

// No budget is stored for this workspace, so the card shows the current
// month's spending by category from the loaded expenses (rejected ones
// excluded) instead of inventing budget limits.
const currentMonthLabel = (now = new Date()) =>
  now.toLocaleDateString("en-CA", { month: "long", year: "numeric" });

const getMonthlySpending = (expenses: Expense[], now = new Date()) => {
  const inMonth = expenses.filter((e) => {
    if (e.status === "rejected") return false;
    const date = new Date(e.date);
    return !Number.isNaN(date.getTime()) && date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
  });
  const totals = new Map<string, number>();
  for (const e of inMonth) {
    const id = getCategoryInfo(e.category).id;
    totals.set(id, (totals.get(id) ?? 0) + (Number(e.amount) || 0));
  }
  const totalSpent = Array.from(totals.values()).reduce((acc, value) => acc + value, 0);
  const items = Array.from(totals.entries())
    .map(([id, spent]) => ({
      category: getCategoryInfo(id),
      spent,
      share: totalSpent > 0 ? Math.round((spent / totalSpent) * 100) : 0,
    }))
    .sort((a, b) => b.spent - a.spent);
  return { items, totalSpent, count: inMonth.length };
};

const BudgetOverview = ({ expenses, loading }: { expenses: Expense[]; loading: boolean }) => {
  const monthLabel = currentMonthLabel();
  const { items, totalSpent, count } = getMonthlySpending(expenses);

  return (
    <FinCard title="Monthly Spending" sub={monthLabel} className="exp-budget" d={320}>
      {loading ? (
        <FinLoading label="Loading spending..." />
      ) : count === 0 ? (
        <FinEmpty
          icon="pie"
          title={`No expenses logged for ${monthLabel}`}
          body="No budget is set for this workspace. Spending by category appears here once expenses are recorded this month."
        />
      ) : (
        <>
          <div className="exp-budget-head">
            <div className="exp-budget-total">
              <strong>{formatCurrency(totalSpent)}</strong>
              <small>{count} {count === 1 ? "expense" : "expenses"} this month, rejected excluded</small>
              <small>No budget is set, so categories show their share of this month's spending.</small>
            </div>
          </div>

          <div className="exp-budget-list">
            {items.map(({ category, spent, share }) => (
              <div key={category.id} className="exp-budget-row">
                <span className="ct-kpi-ic fin-row-ic" style={{ "--kc": category.color } as CSSProperties}>
                  <category.icon size={16} />
                </span>
                <div className="exp-budget-body">
                  <div className="exp-budget-line">
                    <span className="fin-clip">{category.name}</span>
                    <small>{formatCurrency(spent)}</small>
                  </div>
                  <Progress value={share} color={category.color} />
                </div>
                <FinChip tone="neutral" dot={false}>
                  {share}%
                </FinChip>
              </div>
            ))}
          </div>
        </>
      )}
    </FinCard>
  );
};

// ============================================
// MAIN EXPENSES PAGE COMPONENT
// ============================================

const Expenses = () => {
  const { toast } = useToast();

  // State
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [activeTab, setActiveTab] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [dateRange, setDateRange] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"date" | "amount" | "status">("date");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [selectedExpenses, setSelectedExpenses] = useState<Set<string>>(new Set());

  // Dialog states
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [isDeleteAlertOpen, setIsDeleteAlertOpen] = useState(false);
  const [currentExpense, setCurrentExpense] = useState<Expense | null>(null);
  const [expenseToDelete, setExpenseToDelete] = useState<Expense | null>(null);

  // Fetch expenses from API on mount
  useEffect(() => {
    const fetchExpenses = async () => {
      try {
        const data = await getExpenses();
        if (data.length > 0) {
          const mapped = data.map((e: any) => ({
            id: e.id,
            item: e.title || e.description || "Expense",
            description: e.description || e.notes || "",
            category: e.category?.toLowerCase() || "other",
            amount: e.amount || 0,
            currency: e.currency || "CAD",
            date: e.paymentDate || e.expenseDate || e.date || new Date().toISOString(),
            vendor: e.vendor || e.merchant || "",
            paymentMethod:
              e.paymentMethod?.toLowerCase().replace(" ", "_") || "credit_card",
            status: e.status?.toLowerCase() || "pending",
            submittedBy: e.createdBy?.firstName
              ? `${e.createdBy.firstName} ${e.createdBy.lastName || ""}`
              : e.submittedBy?.user?.firstName
                ? `${e.submittedBy.user.firstName} ${e.submittedBy.user.lastName || ""}`
                : "Unknown",
            approvedBy: e.approvedBy?.firstName
              ? `${e.approvedBy.firstName} ${e.approvedBy.lastName || ""}`
              : e.approvedBy?.user?.firstName
                ? `${e.approvedBy.user.firstName} ${e.approvedBy.user.lastName || ""}`
                : undefined,
            project: e.project?.name,
            createdAt: e.createdAt || new Date().toISOString(),
          }));
          setExpenses(mapped);
        }
      } catch (error) {
        console.error("Failed to fetch expenses:", error);
        toast({
          title: "Note",
          description: "Using sample data. Login to see your expenses.",
          variant: "default",
        });
      } finally {
        setLoading(false);
      }
    };
    fetchExpenses();
  }, [toast]);

  // Filtered and sorted expenses
  const filteredExpenses = useMemo(() => {
    let result = [...expenses];

    // Filter by tab
    if (activeTab === "pending") {
      result = result.filter((e) => e.status === "pending");
    } else if (activeTab === "approved") {
      result = result.filter((e) => e.status === "approved");
    } else if (activeTab === "rejected") {
      result = result.filter((e) => e.status === "rejected");
    } else if (activeTab === "reimbursed") {
      result = result.filter((e) => e.status === "reimbursed");
    }

    // Filter by search
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      result = result.filter(
        (e) =>
          e.item.toLowerCase().includes(query) ||
          e.vendor.toLowerCase().includes(query) ||
          e.description?.toLowerCase().includes(query) ||
          e.submittedBy.toLowerCase().includes(query)
      );
    }

    // Filter by category
    if (selectedCategory !== "all") {
      result = result.filter((e) => e.category === selectedCategory);
    }

    // Filter by status
    if (selectedStatus !== "all") {
      result = result.filter((e) => e.status === selectedStatus);
    }

    // Sort
    result.sort((a, b) => {
      let comparison = 0;
      switch (sortBy) {
        case "date":
          comparison = new Date(a.date).getTime() - new Date(b.date).getTime();
          break;
        case "amount":
          comparison = a.amount - b.amount;
          break;
        case "status":
          comparison = a.status.localeCompare(b.status);
          break;
      }
      return sortOrder === "asc" ? comparison : -comparison;
    });

    return result;
  }, [expenses, activeTab, searchQuery, selectedCategory, selectedStatus, sortBy, sortOrder]);

  // Handlers
  const mapApiExpense = (e: any): Expense => ({
    id: e.id,
    item: e.title || e.description || e.item || "Expense",
    description: e.description || e.notes || "",
    category: e.category?.toLowerCase() || "other",
    amount: e.amount || 0,
    currency: e.currency || "CAD",
    date: e.paymentDate || e.expenseDate || e.date || new Date().toISOString(),
    vendor: e.vendor || e.merchant || "",
    paymentMethod: e.paymentMethod?.toLowerCase().replace(" ", "_") || "credit_card",
    status: e.status?.toLowerCase() || "pending",
    submittedBy: e.createdBy?.firstName
      ? `${e.createdBy.firstName} ${e.createdBy.lastName || ""}`
      : e.submittedBy?.user?.firstName
        ? `${e.submittedBy.user.firstName} ${e.submittedBy.user.lastName || ""}`
        : "Unknown",
    approvedBy: e.approvedBy?.firstName
      ? `${e.approvedBy.firstName} ${e.approvedBy.lastName || ""}`
      : e.approvedBy?.user?.firstName
        ? `${e.approvedBy.user.firstName} ${e.approvedBy.user.lastName || ""}`
        : undefined,
    project: e.project?.name,
    createdAt: e.createdAt || new Date().toISOString(),
  });

  const handleAddExpense = async (data: Partial<Expense>) => {
    try {
      const apiData = {
        description: data.item || data.description || "Expense",
        notes: data.notes || data.description || "",
        category: data.category?.toUpperCase() || "OTHER",
        amount: data.amount || 0,
        currency: data.currency || "CAD",
        expenseDate: data.date || new Date().toISOString(),
        vendor: data.vendor || "",
        paymentMethod: data.paymentMethod?.toUpperCase().replace("_", " ") || "CREDIT_CARD",
      };
      const created = await createExpense(apiData);
      const newExpense = mapApiExpense(created);
      setExpenses((prev) => [newExpense, ...prev]);
      toast({
        title: "Expense Added",
        description: "Your expense has been submitted for approval.",
      });
    } catch (error: any) {
      console.error("Failed to add expense:", error);
      toast({
        title: "Error",
        description: error.response?.data?.message || "Failed to add expense.",
        variant: "destructive",
      });
    }
  };

  const handleEditExpense = async (data: Partial<Expense>) => {
    if (!currentExpense) return;
    try {
      const apiData = {
        description: data.item || data.description || currentExpense.item,
        notes: data.notes || data.description || "",
        category: data.category?.toUpperCase() || currentExpense.category.toUpperCase(),
        amount: data.amount || currentExpense.amount,
        vendor: data.vendor || currentExpense.vendor,
        paymentMethod: data.paymentMethod?.toUpperCase().replace("_", " ") || "CREDIT_CARD",
      };
      const updated = await updateExpense(currentExpense.id, apiData);
      const mappedExpense = mapApiExpense(updated);
      setExpenses((prev) =>
        prev.map((e) =>
          e.id === currentExpense.id ? mappedExpense : e
        )
      );
      toast({
        title: "Expense Updated",
        description: "The expense has been updated successfully.",
      });
    } catch (error: any) {
      console.error("Failed to update expense:", error);
      toast({
        title: "Error",
        description: error.response?.data?.message || "Failed to update expense.",
        variant: "destructive",
      });
    }
  };

  const handleDeleteExpense = async () => {
    if (!expenseToDelete) return;
    try {
      await deleteExpense(expenseToDelete.id);
      setExpenses((prev) => prev.filter((e) => e.id !== expenseToDelete.id));
      setSelectedExpenses((prev) => {
        const newSet = new Set(prev);
        newSet.delete(expenseToDelete.id);
        return newSet;
      });
      setIsDeleteAlertOpen(false);
      setExpenseToDelete(null);
      toast({
        title: "Expense Deleted",
        description: "The expense has been removed.",
        variant: "destructive",
      });
    } catch (error: any) {
      console.error("Failed to delete expense:", error);
      toast({
        title: "Error",
        description: error.response?.data?.message || "Failed to delete expense.",
        variant: "destructive",
      });
    }
  };

  const handleStatusChange = async (expense: Expense, status: Expense["status"]) => {
    try {
      // Call backend for "approved" status (PATCH /expenses/:id/approve)
      if (status === "approved") {
        const updated = await approveExpense(expense.id);
        const mappedExpense = mapApiExpense(updated);
        setExpenses((prev) =>
          prev.map((e) => (e.id === expense.id ? mappedExpense : e))
        );
      } else {
        // For other statuses (rejected, reimbursed) — optimistic local update
        setExpenses((prev) =>
          prev.map((e) =>
            e.id === expense.id
              ? { ...e, status, updatedAt: new Date().toISOString() }
              : e
          )
        );
      }
      toast({
        title: `Expense ${status.charAt(0).toUpperCase() + status.slice(1)}`,
        description: `The expense has been ${status}.`,
      });
      setIsDetailsOpen(false);
    } catch (error: any) {
      console.error("Failed to update expense status:", error);
      toast({
        title: "Error",
        description: error.response?.data?.message || "Failed to update expense status.",
        variant: "destructive",
      });
    }
  };

  const handleBulkAction = async (action: "approve" | "reject" | "delete") => {
    if (selectedExpenses.size === 0) return;
    const ids = Array.from(selectedExpenses);

    try {
      if (action === "delete") {
        await Promise.all(ids.map((id) => deleteExpense(id)));
        setExpenses((prev) => prev.filter((e) => !selectedExpenses.has(e.id)));
        toast({
          title: "Expenses Deleted",
          description: `${ids.length} expense(s) have been removed.`,
          variant: "destructive",
        });
      } else if (action === "approve") {
        await Promise.all(ids.map((id) => approveExpense(id)));
        setExpenses((prev) =>
          prev.map((e) =>
            selectedExpenses.has(e.id) && e.status === "pending"
              ? { ...e, status: "approved", approvedBy: "Current User", updatedAt: new Date().toISOString() }
              : e
          )
        );
        toast({
          title: "Expenses Approved",
          description: `${ids.length} expense(s) have been approved.`,
        });
      } else {
        // Reject is local-only — no backend endpoint for reject
        setExpenses((prev) =>
          prev.map((e) =>
            selectedExpenses.has(e.id) && e.status === "pending"
              ? { ...e, status: "rejected", updatedAt: new Date().toISOString() }
              : e
          )
        );
        toast({
          title: "Expenses Rejected",
          description: `${ids.length} expense(s) have been rejected.`,
        });
      }
    } catch (error: any) {
      console.error(`Failed to ${action} expenses:`, error);
      toast({
        title: "Error",
        description: error.response?.data?.message || `Failed to ${action} expenses.`,
        variant: "destructive",
      });
    }

    setSelectedExpenses(new Set());
  };

  const toggleSelectAll = () => {
    if (selectedExpenses.size === filteredExpenses.length) {
      setSelectedExpenses(new Set());
    } else {
      setSelectedExpenses(new Set(filteredExpenses.map((e) => e.id)));
    }
  };

  const toggleSelectExpense = (id: string) => {
    setSelectedExpenses((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(id)) {
        newSet.delete(id);
      } else {
        newSet.add(id);
      }
      return newSet;
    });
  };

  // Stats calculations
  const pendingCount = expenses.filter((e) => e.status === "pending").length;
  const approvedCount = expenses.filter((e) => e.status === "approved").length;
  const rejectedCount = expenses.filter((e) => e.status === "rejected").length;
  const reimbursedCount = expenses.filter((e) => e.status === "reimbursed").length;
  const loadedTotal = expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const thisMonthTotal = expenses.reduce((sum, e) => {
    const date = new Date(e.date);
    const now = new Date();
    return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear() ? sum + (Number(e.amount) || 0) : sum;
  }, 0);
  const openCreate = () => {
    setCurrentExpense(null);
    setIsFormOpen(true);
  };
  const cardHandlers = (expense: Expense) => ({
    onSelect: () => toggleSelectExpense(expense.id),
    onView: () => {
      setCurrentExpense(expense);
      setIsDetailsOpen(true);
    },
    onEdit: () => {
      setCurrentExpense(expense);
      setIsFormOpen(true);
    },
    onDelete: () => {
      setExpenseToDelete(expense);
      setIsDeleteAlertOpen(true);
    },
    onStatusChange: (status: Expense["status"]) => handleStatusChange(expense, status),
  });

  const emptyState = (
    <div className="empty exp-empty">
      <Illustration name="crewLadder" />
      <strong>No expenses found</strong>
      <p>{expenses.length === 0 ? "Log materials, labour and overhead costs against your roofing jobs." : "Try adjusting your filters"}</p>
      {expenses.length === 0 ? (
        <TplButton size="sm" onClick={openCreate}>
          <Icon name="plus" size={15} />Add Expense
        </TplButton>
      ) : null}
    </div>
  );

  return (
    <div className="exp-root">
      <FinPage className="exp-page" testId="expenses-page">
        <PageHead title="Job Expenses" eyebrow="Finance" sub="Track and manage business expenses — materials, labour and overhead costs by job.">
          <TplButton variant="outline" size="icon" aria-label="Export Expenses" title="Export Expenses">
            <Icon name="download" size={17} />
          </TplButton>
          <TplButton onClick={openCreate}>
            <Icon name="plus" size={16} stroke={2.4} />
            Add Expense
          </TplButton>
        </PageHead>

        {/* Stats Cards */}
        <div className="ct-kpis" style={{ "--n": 4 } as CSSProperties}>
          <StatCard title="Total Expenses" value={formatCurrency(loadedTotal)} changeLabel={`${expenses.length} recorded`} icon="receipt" color="teal" />
          <StatCard title="Pending Approvals" value={pendingCount} changeLabel="awaiting review" icon="clock" color="gold" delay={0.08} />
          <StatCard title="This Month" value={formatCurrency(thisMonthTotal)} changeLabel="logged this month" icon="calendar" color="blue" delay={0.16} />
          <StatCard title="Approved" value={approvedCount} changeLabel="approved expenses" icon="checkCircle" color="purple" delay={0.24} />
        </div>

        {/* Main Content */}
        <div className="fin-split exp-split">
          <FinCard className="ct-table-card exp-list" d={260}>
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <div className="exp-tabs-row">
                <TabsList className="fin-tabs">
                  <TabsTrigger value="all">All ({expenses.length})</TabsTrigger>
                  <TabsTrigger value="pending">Pending ({pendingCount})</TabsTrigger>
                  <TabsTrigger value="approved">Approved ({approvedCount})</TabsTrigger>
                  <TabsTrigger value="rejected">Rejected ({rejectedCount})</TabsTrigger>
                  {reimbursedCount > 0 ? <TabsTrigger value="reimbursed">Reimbursed ({reimbursedCount})</TabsTrigger> : null}
                </TabsList>
              </div>
            </Tabs>

            <FinToolbar className="exp-toolbar">
              <FinSearch value={searchQuery} onChange={setSearchQuery} placeholder="Search expenses..." />
              <span className="grow" />
              <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                <SelectTrigger className="w-[170px]" aria-label="Filter by category">
                  <SelectValue placeholder="Category" />
                </SelectTrigger>
                <SelectContent className="rounded-md">
                  <SelectItem value="all" className="rounded-md">All Categories</SelectItem>
                  {expenseCategories.map((cat) => (
                    <SelectItem key={cat.id} value={cat.id} className="rounded-md">{cat.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <TplButton variant="outline">
                    <Icon name="sort" size={16} />
                    Sort
                    <Icon name={sortOrder === "asc" ? "chevUp" : "chevDown"} size={14} />
                  </TplButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48 rounded-md">
                  {([
                    ["date", "Date", Calendar],
                    ["amount", "Amount", DollarSign],
                    ["status", "Status", Activity],
                  ] as const).map(([key, label, ItemIcon]) => (
                    <DropdownMenuItem
                      key={key}
                      onClick={() => {
                        setSortBy(key);
                        setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
                      }}
                      className="rounded-md"
                    >
                      <ItemIcon size={14} className="mr-2" />
                      {label}
                      {sortBy === key && <Check size={14} className="ml-auto text-primary" />}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>

              <Segmented
                size="sm"
                iconOnly
                label="View"
                className="exp-view"
                value={viewMode}
                onChange={(value: "list" | "grid") => setViewMode(value)}
                items={[
                  { value: "list", label: "List view", icon: "list" },
                  { value: "grid", label: "Grid view", icon: "grid" },
                ]}
              />
            </FinToolbar>

            {/* Bulk Actions */}
            {selectedExpenses.size > 0 && (
              <div className="bulkbar">
                <span className="grow">{selectedExpenses.size} selected</span>
                <TplButton size="sm" variant="outline" onClick={() => handleBulkAction("approve")}>
                  <Icon name="checkCircle" size={14} />Approve
                </TplButton>
                <TplButton size="sm" variant="outline" onClick={() => handleBulkAction("reject")}>
                  <Icon name="close" size={14} />Reject
                </TplButton>
                <TplButton size="sm" variant="destructive" onClick={() => handleBulkAction("delete")}>
                  <Icon name="trash" size={14} />Delete
                </TplButton>
              </div>
            )}

            {/* Content */}
            {loading ? (
              <FinLoading label="Loading expenses..." />
            ) : filteredExpenses.length === 0 ? (
              emptyState
            ) : (
              <>
                {viewMode === "list" ? (
                  <div className="table-wrap exp-table-wrap">
                    <table className="table exp-table">
                      <thead>
                        <tr>
                          <th className="td-menu">
                            <Checkbox
                              checked={selectedExpenses.size === filteredExpenses.length && filteredExpenses.length > 0}
                              onCheckedChange={toggleSelectAll}
                              aria-label="Select all expenses"
                            />
                          </th>
                          <th>Expense</th>
                          <th>Category</th>
                          <th>Date</th>
                          <th className="num">Amount</th>
                          <th>Status</th>
                          <th>Submitted By</th>
                          <th className="num">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredExpenses.map((expense) => (
                          <ExpenseRow
                            key={expense.id}
                            expense={expense}
                            isSelected={selectedExpenses.has(expense.id)}
                            {...cardHandlers(expense)}
                          />
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
                <div className={cn("co-grid exp-grid", viewMode === "list" && "exp-phone-only")}>
                  {filteredExpenses.map((expense, index) => (
                    <ExpenseCard
                      key={expense.id}
                      expense={expense}
                      isSelected={selectedExpenses.has(expense.id)}
                      {...cardHandlers(expense)}
                      delay={Math.min(index, 8) * 0.04}
                    />
                  ))}
                </div>
                <div className="pager">
                  <span>Showing <b>{filteredExpenses.length}</b> of <b>{expenses.length}</b> expenses</span>
                </div>
              </>
            )}
          </FinCard>

          {/* Sidebar - Budget Overview */}
          <BudgetOverview expenses={expenses} loading={loading} />
        </div>
      </FinPage>

      {/* Dialogs */}
      <ExpenseFormDialog
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setCurrentExpense(null);
        }}
        expense={currentExpense}
        onSubmit={currentExpense ? handleEditExpense : handleAddExpense}
      />

      <ExpenseDetailsDialog
        isOpen={isDetailsOpen}
        onClose={() => {
          setIsDetailsOpen(false);
          setCurrentExpense(null);
        }}
        expense={currentExpense}
        onEdit={() => {
          setIsDetailsOpen(false);
          setIsFormOpen(true);
        }}
        onStatusChange={(status) => {
          if (currentExpense) {
            handleStatusChange(currentExpense, status);
          }
        }}
      />

      <AlertDialog open={isDeleteAlertOpen} onOpenChange={setIsDeleteAlertOpen}>
        <AlertDialogContent className="rounded-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Expense</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this expense? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-md">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteExpense}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 rounded-md"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Expenses;
