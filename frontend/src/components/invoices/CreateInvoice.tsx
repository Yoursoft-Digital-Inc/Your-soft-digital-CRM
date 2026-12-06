// src/pages/CreateInvoice.tsx
import React, { useState, useEffect, useMemo } from "react";
import "./create-invoice-reference.css";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useForm, FormProvider, useFieldArray, Controller, useWatch } from "react-hook-form";
import { z } from "zod";
import { CurrencySchema } from "@contracts/enums";
import type { CreateInvoiceDto } from "@contracts/invoice";
import { zodResolver } from "@hookform/resolvers/zod";
import { canadianProvinces, getInvoiceTaxDefaults, getRecordedInvoiceTaxRate } from "@/lib/invoice-tax";
import { motion, AnimatePresence } from "framer-motion";
// // import { Sidebar } from "@/components/Sidebar"; // Removed // Removed: global sidebar in App.tsx
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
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
import { FormIllustration } from "@/components/forms/FormIllustration";
import { useToast } from "@/components/ui/use-toast";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Upload,
  RefreshCw,
  X,
  Sparkles,
  Copy,
  ExternalLink,
  Calendar,
  Clock,
  FileText,
  CalendarDays,
  DollarSign,
  Save,
  Send,
  Shield,
  Mail,
  Printer,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Receipt,
  CreditCard,
  Wallet,
  Hash,
  Settings,
  ImageIcon,
  ArrowLeft,
  FileDown,
  FilePlus,
  Percent,
  Calculator,
  Globe,
  Home,
  MapPin,
  Phone,
  AtSign,
  Briefcase,
  Package,
  Tag,
  Info,
  HelpCircle,
  Repeat,
  PanelLeftClose,
  PanelLeft,
  GripVertical,
  PlusCircle,
  MinusCircle,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { createInvoice, downloadInvoicePdf, getInvoiceById, sendInvoice, updateInvoice } from "@/services/invoiceService";
import { printInvoiceDocument } from "@/features/invoices/utils/invoice-print";
import { createClient, getClients } from "@/features/clients/services/clients-service";
import { getProjectById, type ProjectEntity } from "@/features/projects/services/projects-service";
import { getCompanyProfile, type CompanyProfile } from "@/features/settings/services/settings-service";
import { useWorkspaceBranding } from "@/features/settings/context/workspace-branding";
import AddressAutocompleteInput from "@/components/address/AddressAutocompleteInput";
import { getEmployees } from "@/features/users";
import { invoiceFormTotals, invoiceLineAmount } from "./invoice-form-calculations";

// ============================================
// TYPES
// ============================================

interface Client {
  id: string | number;
  businessName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  province: string;
  postalCode: string;
  country: string;
  gstNumber?: string;
}

interface NewClientForm {
  profileImage: string;
  clientName: string;
  clientType: "Business" | "Individual";
  primaryEmail: string;
  phone: string;
  status: "Active" | "Inactive" | "Pending";
  assignedOwner: string;
  billingAddressLine1: string;
  billingAddressLine2: string;
  city: string;
  state: string;
  country: string;
  pincode: string;
  gstNumber: string;
  pstNumber: string;
  companyRegistrationNo: string;
  businessType: string;
  taxCategory: string;
  primaryContactName: string;
  primaryContactDesignation: string;
  primaryContactPhone: string;
  creditLimit: number;
  paymentTermsDays: number;
  currency: string;
  priceTier: string;
  leadSource: string;
  clientCategory: string;
  tags: string;
  notes: string;
  propertyType: string;
  numberOfStories: string;
  serviceType: string;
  preferredContactMethod: string;
  bestTimeToContact: string;
  currentRoofMaterial: string;
  roofAge: string;
  insuranceCompanyName: string;
  isInsuranceClaim: string;
  isHomeowner: string;
  isHOA: string;
  hoaRestrictions: string;
  secondaryPhone: string;
  spouseCoOwnerName: string;
}

type NewClientErrors = Partial<Record<keyof NewClientForm, string>>;

interface Product {
  id: number;
  name: string;
  description?: string;
  rate: number;
  unit?: string;
  taxable: boolean;
}

interface AppUser {
  firstName: string;
  lastName: string;
  businessName?: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  province?: string;
  postalCode?: string;
  gstNumber?: string;
}

interface ParsedCompanyAddress {
  address: string;
  city: string;
  province: string;
  postalCode: string;
  country: string;
}

interface LineItem {
  id: string;
  name: string;
  description?: string;
  quantity: number;
  rate: number;
  taxType: string;
  amount: number;
  gst: number;
  pst: number;
  hst: number;
  total: number;
}

const paymentTermsOptions = [
  { value: "due_on_receipt", label: "Due on Receipt", days: 0 },
  { value: "net_7", label: "Net 7", days: 7 },
  { value: "net_15", label: "Net 15", days: 15 },
  { value: "net_30", label: "Net 30", days: 30 },
  { value: "net_45", label: "Net 45", days: 45 },
  { value: "net_60", label: "Net 60", days: 60 },
  { value: "custom", label: "Custom", days: null },
];

const currencyOptions = [
  { value: "CAD", label: "CAD - Canadian Dollar", symbol: "$" },
  { value: "USD", label: "USD - US Dollar", symbol: "$" },
];

const provinceOptions = canadianProvinces.map((province) => ({
  value: province.code,
  label: province.name,
}));

const leadSourceOptions = ["Website", "Referral", "Cold Call", "Advertisement", "Partner", "Social Media", "Trade Show", "Other"];
const businessTypeOptions = ["Corporation", "Sole Proprietorship", "Partnership", "Co-operative", "Non-Profit"];

const initialNewClientForm: NewClientForm = {
  profileImage: "",
  clientName: "",
  clientType: "Business",
  primaryEmail: "",
  phone: "",
  status: "Active",
  assignedOwner: "",
  billingAddressLine1: "",
  billingAddressLine2: "",
  city: "",
  state: "ON",
  country: "Canada",
  pincode: "",
  gstNumber: "",
  pstNumber: "",
  companyRegistrationNo: "",
  businessType: "",
  taxCategory: "Standard",
  primaryContactName: "",
  primaryContactDesignation: "",
  primaryContactPhone: "",
  creditLimit: 0,
  paymentTermsDays: 30,
  currency: "CAD",
  priceTier: "Standard",
  leadSource: "",
  clientCategory: "Regular",
  tags: "",
  notes: "",
  propertyType: "",
  numberOfStories: "",
  serviceType: "",
  preferredContactMethod: "",
  bestTimeToContact: "",
  currentRoofMaterial: "",
  roofAge: "",
  insuranceCompanyName: "",
  isInsuranceClaim: "",
  isHomeowner: "",
  isHOA: "",
  hoaRestrictions: "",
  secondaryPhone: "",
  spouseCoOwnerName: "",
};

// Clients are fetched from the API in the component below

// Mock Products
const mockProducts: Product[] = [
  { id: 1, name: "Roof Installation", description: "Complete new roof installation including materials and labour", rate: 85, unit: "sq ft", taxable: true },
  { id: 2, name: "Roof Repair", description: "Repair of damaged or leaking roof sections", rate: 350, unit: "job", taxable: true },
  { id: 3, name: "Roof Inspection", description: "Full roof condition assessment and written report", rate: 250, unit: "visit", taxable: true },
  { id: 4, name: "Gutter Installation", description: "Seamless aluminium gutter supply and install", rate: 12, unit: "lin ft", taxable: true },
  { id: 5, name: "Emergency Tarp", description: "Emergency tarp-up service for storm damage", rate: 500, unit: "job", taxable: true },
];

// ============================================
// ZOD SCHEMA
// ============================================

const lineItemSchema = z.object({
  id: z.string(),
  name: z.string().min(1, "Item name is required"),
  description: z.string().optional(),
  quantity: z.coerce.number().min(0, "Quantity cannot be negative"),
  rate: z.coerce.number().min(0, "Rate must be positive"),
  taxType: z.string(),
  amount: z.number(),
  gst: z.number(),
  pst: z.number(),
  hst: z.number(),
  total: z.number(),
});

const invoiceSchema = z.object({
  invoiceNumber: z.string().min(1, "Invoice number is required"),
  invoiceDate: z.string().min(1, "Invoice date is required"),
  dueDate: z.string().min(1, "Due date is required"),
  paymentTerms: z.string(),
  currency: CurrencySchema,
  clientProvince: z.string(),
  gstEnabled: z.boolean().optional(),
  gstRate: z.coerce.number().min(0).optional(),
  pstEnabled: z.boolean().optional(),
  pstRate: z.coerce.number().min(0).optional(),
  hstEnabled: z.boolean().optional(),
  hstRate: z.coerce.number().min(0).optional(),
  billedBy: z.object({
    businessName: z.string(),
    email: z.string(),
    phone: z.string(),
    address: z.string(),
    city: z.string(),
    province: z.string(),
    postalCode: z.string(),
    country: z.string(),
    gstNumber: z.string(),
  }),
  billedTo: z.object({
    businessName: z.string().min(1, "Client name is required"),
    email: z.string().email("Valid email required"),
    phone: z.string(),
    address: z.string(),
    city: z.string(),
    province: z.string(),
    postalCode: z.string(),
    country: z.string(),
    gstNumber: z.string(),
  }),
  items: z.array(lineItemSchema).min(1, "At least one item is required"),
  notes: z.string().optional(),
  terms: z.string().optional(),
  discount: z.coerce.number().min(0).optional(),
  discountType: z.enum(["percentage", "fixed"]).optional(),
  sendReminder: z.boolean().optional(),
  isRecurring: z.boolean().optional(),
  recurringFrequency: z.string().optional(),
});

type InvoiceFormData = z.infer<typeof invoiceSchema>;

// ============================================
// UTILITY FUNCTIONS
// ============================================

const getInitials = (name: string) => {
  if (!name) return "??";
  return name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);
};

const formatCurrency = (amount: number, currency = "CAD") => {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: currency,
    minimumFractionDigits: 2,
  }).format(amount);
};

const generateInvoiceNumber = () => {
  const date = new Date();
  const year = date.getFullYear();
  const random = Math.floor(Math.random() * 10000).toString().padStart(4, "0");
  return `INV-${year}-${random}`;
};

const calculateDueDate = (invoiceDate: string, days: number) => {
  const date = new Date(invoiceDate);
  date.setDate(date.getDate() + days);
  return date.toISOString().split("T")[0];
};

const getTaxTypeLabel = (taxRates: { gst: number; pst: number; hst: number }, provinceCode?: string) => {
  if (taxRates.hst > 0) return "HST";
  if (taxRates.gst > 0 && taxRates.pst > 0) {
    return provinceCode === "QC" ? "GST+QST" : "GST+PST";
  }
  if (taxRates.gst > 0) return "GST";
  if (taxRates.pst > 0) return provinceCode === "QC" ? "QST" : "PST";
  return "Tax";
};

const readText = (value: unknown) => {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(value);
  return "";
};

const toNumber = (value: unknown) => {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
};

const toDateInputValue = (value: unknown) => {
  const text = readText(value);
  if (!text) return new Date().toISOString().split("T")[0];
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? new Date().toISOString().split("T")[0] : date.toISOString().split("T")[0];
};

const getProvinceCode = (value: unknown) => {
  const text = readText(value).toUpperCase();
  if (canadianProvinces.some((province) => province.code === text)) return text;
  const province = canadianProvinces.find((entry) => entry.name.toUpperCase() === text);
  return province?.code || "ON";
};

const parseCompanyAddress = (value: unknown): ParsedCompanyAddress => {
  const text = readText(value);

  if (!text) {
    return {
      address: "",
      city: "",
      province: "ON",
      postalCode: "",
      country: "Canada",
    };
  }

  const segments = text
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);

  const firstSegment = segments[0] || text;
  const lastSegment = segments[segments.length - 1] || "";
  const postalMatch = text.match(/\b([A-Z]\d[A-Z]\s?\d[A-Z]\d)\b/i);
  const provinceMatch = text.match(/\b(AB|BC|MB|NB|NL|NS|NT|NU|ON|PE|QC|SK|YT|Alberta|British Columbia|Manitoba|New Brunswick|Newfoundland and Labrador|Nova Scotia|Northwest Territories|Nunavut|Ontario|Prince Edward Island|Quebec|Saskatchewan|Yukon)\b/i);

  let city = "";
  if (segments.length >= 3) {
    city = segments[1];
  } else if (segments.length === 2 && !provinceMatch) {
    city = segments[1];
  }

  return {
    address: firstSegment,
    city,
    province: getProvinceCode(provinceMatch?.[1] || ""),
    postalCode: postalMatch?.[1]?.toUpperCase() || "",
    country: /canada/i.test(lastSegment) ? "Canada" : "Canada",
  };
};

const getProjectInvoice = (project: ProjectEntity, invoiceId?: string | null) => {
  if (!Array.isArray(project.invoices) || project.invoices.length === 0) return null;
  const invoices = project.invoices as Array<Record<string, unknown>>;
  if (invoiceId) {
    const exact = invoices.find((invoice) => readText(invoice.id) === invoiceId);
    if (exact) return exact;
  }
  return invoices.find((invoice) => readText(invoice.status).toUpperCase() === "DRAFT") ?? invoices[0] ?? null;
};

const findMatchingClient = (clients: Client[], billedTo: InvoiceFormData["billedTo"]) => {
  const email = billedTo.email.trim().toLowerCase();
  const businessName = billedTo.businessName.trim().toLowerCase();

  return clients.find((client) => {
    if (email && client.email.trim().toLowerCase() === email) return true;
    return businessName ? client.businessName.trim().toLowerCase() === businessName : false;
  }) || null;
};

const splitTags = (tags: string): string[] =>
  tags
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);

const mapApiClientToInvoiceClient = (client: any): Client => ({
  id: client.id || client.Id || client.clientId || 0,
  businessName: client.clientName || client.ClientName || client.companyName || client.name || "",
  email: client.primaryEmail?.trim() || client.contactEmail?.trim() || client.ContactEmail?.trim() || client.email?.trim() || client.contacts?.[0]?.email?.trim() || "",
  phone: client.primaryPhone?.trim() || client.primaryContactPhone?.trim() || client.directPhone?.trim() || client.contactNo?.trim() || client.ContactNo?.trim() || client.phone?.trim() || client.mobile?.trim() || client.contacts?.[0]?.mobilePhone?.trim() || "",
  address: client.streetAddress || client.address || client.billingAddressLine1 || "",
  city: client.city || "",
  province: getProvinceCode(client.province || client.state || "ON"),
  postalCode: client.postalCode || client.pincode || "",
  country: client.country || "Canada",
  gstNumber: client.gstHstNumber || client.gstNumber || "",
});

const getInvoiceContactFields = (invoice: Record<string, unknown> | null | undefined, client: unknown) => {
  const contact = mapApiClientToInvoiceClient(client || {});
  return {
    email: readText(invoice?.clientEmail) || contact.email,
    phone: readText(invoice?.clientPhone) || contact.phone,
  };
};

const validateNewClientForm = (data: NewClientForm): NewClientErrors => {
  const errors: NewClientErrors = {};
  if (!data.clientName.trim()) errors.clientName = "Client / company name is required.";
  if (!data.primaryEmail.trim()) {
    errors.primaryEmail = "Primary email is required.";
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.primaryEmail.trim())) {
    errors.primaryEmail = "Enter a valid email address.";
  }
  if (!data.phone.trim()) errors.phone = "Primary phone is required.";
  return errors;
};

const mapNewClientFormToApiPayload = (data: NewClientForm) => ({
  clientName: data.clientName.trim(),
  clientType: data.clientType === "Individual" ? "INDIVIDUAL" : "BUSINESS",
  primaryEmail: data.primaryEmail.trim().toLowerCase(),
  primaryPhone: data.phone.trim(),
  status: data.status === "Inactive" ? "INACTIVE" : "ACTIVE",
  assignedOwner: data.assignedOwner || null,
  gstHstNumber: data.gstNumber.trim() || null,
  pstQstNumber: data.pstNumber.trim() || null,
  businessStructure: data.businessType || null,
  corpRegistrationNumber: data.companyRegistrationNo.trim() || null,
  streetAddress: data.billingAddressLine1.trim() || null,
  suite: data.billingAddressLine2.trim() || null,
  city: data.city.trim() || null,
  province: getProvinceCode(data.state),
  postalCode: data.pincode.trim() || null,
  country: data.country || "Canada",
  internalNotes: data.notes.trim() || null,
  contactName: data.primaryContactName.trim() || null,
  position: data.primaryContactDesignation.trim() || null,
  directPhone: data.primaryContactPhone.trim() || null,
  creditLimit: Number.isFinite(data.creditLimit) ? data.creditLimit : 0,
  paymentTerms: data.paymentTermsDays > 0 ? `${data.paymentTermsDays} days` : null,
  currency: data.currency || "CAD",
  leadSource: data.leadSource || null,
  clientCategory: data.clientCategory || null,
  tags: splitTags(data.tags),
  propertyType: data.propertyType || null,
  numberOfStories: data.numberOfStories || null,
  serviceType: data.serviceType || null,
  preferredContactMethod: data.preferredContactMethod || null,
  bestTimeToContact: data.bestTimeToContact || null,
  currentRoofMaterial: data.currentRoofMaterial || null,
  roofAge: data.roofAge || null,
  insuranceCompanyName: data.insuranceCompanyName || null,
  isInsuranceClaim: data.isInsuranceClaim || null,
  isHomeowner: data.isHomeowner || null,
  isHOA: data.isHOA || null,
  hoaRestrictions: data.hoaRestrictions.trim() || null,
  secondaryPhone: data.secondaryPhone.trim() || null,
  spouseCoOwnerName: data.spouseCoOwnerName.trim() || null,
});

const mapInvoiceItemsToFormItems = (
  items: Array<Record<string, unknown>>,
  taxRates: { gst: number; pst: number; hst: number },
): LineItem[] =>
  items.map((item, index) => {
    const quantity = toNumber(item.quantity ?? 1);
    const rate = toNumber(item.unitPrice ?? item.rate);
    const amount = invoiceLineAmount({ quantity, rate, amount: item.amount == null ? undefined : toNumber(item.amount), lineTotal: item.lineTotal == null ? undefined : toNumber(item.lineTotal) });
    return {
      id: readText(item.id) || crypto.randomUUID(),
      name: readText(item.description) || `Line Item ${index + 1}`,
      description: readText(item.description),
      quantity,
      rate,
      taxType: taxRates.hst > 0 ? "HST" : taxRates.pst > 0 ? "GST+PST" : "GST",
      amount,
      gst: taxRates.hst > 0 ? 0 : (amount * taxRates.gst) / 100,
      pst: (amount * taxRates.pst) / 100,
      hst: (amount * taxRates.hst) / 100,
      total: amount + (taxRates.hst > 0 ? (amount * taxRates.hst) / 100 : ((amount * taxRates.gst) / 100) + ((amount * taxRates.pst) / 100)),
    };
  });

const inferPaymentTerms = (invoiceDate: string, dueDate: string) => {
  const invoiceTime = new Date(invoiceDate).getTime();
  const dueTime = new Date(dueDate).getTime();
  if (Number.isNaN(invoiceTime) || Number.isNaN(dueTime)) return "net_30";
  const diffInDays = Math.round((dueTime - invoiceTime) / (1000 * 60 * 60 * 24));
  const exact = paymentTermsOptions.find((option) => option.days === diffInDays);
  return exact?.value || "custom";
};

const numberToWords = (num: number): string => {
  if (num === 0) return "Zero Dollars";

  const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const scales = ["", "Thousand", "Million", "Billion"];

  const convertGroup = (n: number): string => {
    if (n === 0) return "";
    if (n < 20) return ones[n];
    if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? " " + ones[n % 10] : "");
    return ones[Math.floor(n / 100)] + " Hundred" + (n % 100 ? " " + convertGroup(n % 100) : "");
  };

  const dollars = Math.floor(num);
  const cents = Math.round((num - dollars) * 100);

  let result = "";
  let scaleIndex = 0;
  let remaining = dollars;

  while (remaining > 0) {
    const group = remaining % 1000;
    if (group > 0) {
      result = convertGroup(group) + (scales[scaleIndex] ? " " + scales[scaleIndex] : "") + (result ? " " + result : "");
    }
    remaining = Math.floor(remaining / 1000);
    scaleIndex++;
  }

  result += " Dollar" + (dollars !== 1 ? "s" : "");
  if (cents > 0) {
    result += " and " + convertGroup(cents) + " Cent" + (cents !== 1 ? "s" : "");
  }

  return result || "Zero Dollars";
};

// ============================================
// SECTION CARD COMPONENT
// ============================================

const SectionCard = ({
  title,
  description,
  icon: Icon,
  children,
  className,
  headerAction,
}: {
  title: string;
  description?: string;
  icon: LucideIcon;
  children: React.ReactNode;
  className?: string;
  headerAction?: React.ReactNode;
}) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        "bg-card rounded-md border border-[rgba(15,23,42,0.06)] overflow-hidden",
        "hover:border-primary/30 hover:shadow-lg  transition-all",
        className
      )}
    >
      <div className="create-invoice-section-head flex items-center justify-between p-5 border-b border-[rgba(15,23,42,0.06)]">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-md bg-soft flex items-center justify-center">
            <Icon size={20} className="text-primary" />
          </div>
          <div>
            <h3 className="font-semibold text-foreground">{title}</h3>
            {description ? <p className="mt-0.5 text-xs text-muted-foreground">{description}</p> : null}
          </div>
        </div>
        {headerAction}
      </div>
      <div className="p-5">{children}</div>
    </motion.div>
  );
};

// ============================================
// ADDRESS BLOCK COMPONENT
// ============================================

const AddressBlock = ({
  title,
  prefix,
  control,
  setValue,
  register,
  errors,
  onSelectClient,
  onCreateClient,
  showClientSelector = false,
  clients = [],
  disabled = false,
}: {
  title: string;
  prefix: "billedBy" | "billedTo";
  control: any;
  setValue: any;
  register: any;
  errors: any;
  onSelectClient?: (client: Client) => void;
  onCreateClient?: () => void;
  showClientSelector?: boolean;
  clients?: Client[];
  disabled?: boolean;
}) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  const filteredClients = clients.filter((client) =>
    client.businessName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    client.email.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const isBilledTo = prefix === "billedTo";

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="font-medium text-foreground flex items-center gap-2">
          {isBilledTo ? <Users size={16} className="text-warning-ink" /> : <Building2 size={16} className="text-primary" />}
          {title}
        </h4>
        {showClientSelector && (
          <DropdownMenu open={isDropdownOpen} onOpenChange={setIsDropdownOpen}>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="rounded-md text-xs" disabled={disabled}>
                <Search size={12} className="mr-1" />
                Select Client
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-80 rounded-md p-2">
              <div className="relative mb-2">
                <Search size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-ink-2" />
                <Input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search clients..."
                  className="h-8 pl-7 text-xs rounded-md"
                />
              </div>
              <div className="max-h-48 overflow-y-auto">
                {filteredClients.map((client) => (
                  <DropdownMenuItem
                    key={client.id}
                    onClick={() => {
                      onSelectClient?.(client);
                      setIsDropdownOpen(false);
                    }}
                    className="rounded-md cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-md bg-soft flex items-center justify-center text-foreground text-xs font-semibold">
                        {getInitials(client.businessName)}
                      </div>
                      <div>
                        <p className="text-sm font-medium">{client.businessName}</p>
                        <p className="text-xs text-ink-2">{client.email}</p>
                      </div>
                    </div>
                  </DropdownMenuItem>
                ))}
                {filteredClients.length === 0 && (
                  <p className="text-xs text-ink-2 text-center py-4">No clients found</p>
                )}
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="rounded-md text-primary"
                onClick={() => {
                  setIsDropdownOpen(false);
                  onCreateClient?.();
                }}
              >
                <PlusCircle size={14} className="mr-2" />
                Add New Client
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2 space-y-1">
          <Label className="zf-label-row">Business Name *</Label>
          <div className="relative">
            <Building2 size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" />
            <Input
              {...register(`${prefix}.businessName`)}
              placeholder="Business Name"
              disabled={disabled}
              className={cn(
                "h-10 pl-9 rounded-md border-[rgba(15,23,42,0.06)] text-sm",
                errors?.[prefix]?.businessName && "border-red-500"
              )}
            />
          </div>
          {errors?.[prefix]?.businessName && (
            <p className="text-xs text-red-500">{errors[prefix].businessName.message}</p>
          )}
        </div>

        <div className="space-y-1">
          <Label className="zf-label-row">Email</Label>
          <div className="relative">
            <AtSign size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" />
            <Input
              {...register(`${prefix}.email`)}
              type="email"
              placeholder="email@example.com"
              disabled={disabled}
              className="h-10 pl-9 rounded-md border-[rgba(15,23,42,0.06)] text-sm"
            />
          </div>
        </div>

        <div className="space-y-1">
          <Label className="zf-label-row">Phone</Label>
          <div className="relative">
            <Phone size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" />
            <Input
              {...register(`${prefix}.phone`)}
              placeholder="+1 (000) 000-0000"
              disabled={disabled}
              className="h-10 pl-9 rounded-md border-[rgba(15,23,42,0.06)] text-sm"
            />
          </div>
        </div>

        <div className="col-span-2 space-y-1">
          <Label className="zf-label-row">Address</Label>
          <Controller
            name={`${prefix}.address`}
            control={control}
            render={({ field }) => (
              <AddressAutocompleteInput
                name={field.name}
                value={field.value || ""}
                onValueChange={field.onChange}
                onBlur={field.onBlur}
                placeholder="Street Address"
                disabled={disabled}
                className="h-10 rounded-md border-[rgba(15,23,42,0.06)] text-sm"
                onSelectAddress={(details) => {
                  field.onChange(details.addressLine1 || details.formattedAddress || field.value || "");
                  setValue(`${prefix}.city`, details.city || "", { shouldDirty: true });
                  setValue(`${prefix}.province`, getProvinceCode(details.state), { shouldDirty: true });
                  setValue(`${prefix}.postalCode`, details.postalCode || "", { shouldDirty: true });
                  setValue(`${prefix}.country`, details.country || "Canada", { shouldDirty: true });
                }}
              />
            )}
          />
        </div>

        <div className="space-y-1">
          <Label className="zf-label-row">City</Label>
          <Input
            {...register(`${prefix}.city`)}
            placeholder="City"
            disabled={disabled}
            className="h-10 rounded-md border-[rgba(15,23,42,0.06)] text-sm"
          />
        </div>

        <div className="space-y-1">
          <Label className="zf-label-row">Province</Label>
          <Controller
            name={`${prefix}.province`}
            control={control}
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange} disabled={disabled}>
                <SelectTrigger className="h-10 rounded-md border-[rgba(15,23,42,0.06)] text-sm">
                  <SelectValue placeholder="Select Province" />
                </SelectTrigger>
                <SelectContent className="rounded-md">
                  {canadianProvinces.map((prov) => (
                    <SelectItem key={prov.code} value={prov.code} className="rounded-md">
                      {prov.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </div>

        <div className="space-y-1">
          <Label className="zf-label-row">Postal Code</Label>
          <Input
            {...register(`${prefix}.postalCode`)}
            placeholder="A1A 1A1"
            disabled={disabled}
            className="h-10 rounded-md border-[rgba(15,23,42,0.06)] text-sm"
          />
        </div>

        <div className="space-y-1">
          <Label className="zf-label-row">GST/HST Number</Label>
          <Input
            {...register(`${prefix}.gstNumber`)}
            placeholder="123456789RT0001"
            disabled={disabled}
            className="h-10 rounded-md border-[rgba(15,23,42,0.06)] text-sm"
          />
        </div>
      </div>
    </div>
  );
};

// ============================================
// LINE ITEM ROW COMPONENT
// ============================================

const LineItemRow = ({
  index,
  item,
  register,
  control,
  watch,
  setValue,
  remove,
  errors,
  taxRates,
  products,
  onSelectProduct,
}: {
  index: number;
  item: any;
  register: any;
  control: any;
  watch: any;
  setValue: any;
  remove: () => void;
  errors: any;
  taxRates: { gst: number; pst: number; hst: number; taxType: string };
  products: Product[];
  onSelectProduct: (product: Product) => void;
}) => {
  const quantity = watch(`items.${index}.quantity`) || 0;
  const rate = watch(`items.${index}.rate`) || 0;
  const amount = watch(`items.${index}.amount`) ?? invoiceLineAmount({ quantity, rate });
  const previousInputs = React.useRef({ quantity, rate });

  useEffect(() => {
    if (Number(previousInputs.current.quantity) !== Number(quantity) || Number(previousInputs.current.rate) !== Number(rate)) {
      setValue(`items.${index}.amount`, invoiceLineAmount({ quantity: Number(quantity), rate: Number(rate) }));
    }
    previousInputs.current = { quantity, rate };
  }, [quantity, rate, setValue, index]);

  // Calculate taxes based on province
  const gst = taxRates.hst > 0 ? 0 : (amount * taxRates.gst) / 100;
  const pst = (amount * taxRates.pst) / 100;
  const hst = (amount * taxRates.hst) / 100;
  const total = amount + gst + pst + hst;

  useEffect(() => {
    setValue(`items.${index}.gst`, gst);
    setValue(`items.${index}.pst`, pst);
    setValue(`items.${index}.hst`, hst);
    setValue(`items.${index}.total`, total);
  }, [quantity, rate, taxRates, setValue, index, amount, gst, pst, hst, total]);

  return (
    <motion.tr
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="group border-b border-[rgba(15,23,42,0.06)] last:border-0 hover:bg-white/5/50"
    >
      {/* Drag Handle */}
      <td className="py-3 px-2 w-8">
        <GripVertical size={16} className="text-ink-2 cursor-grab opacity-0 group-hover:opacity-100 transition-opacity" />
      </td>

      {/* Item Name */}
      <td className="py-3 px-2">
        <div className="space-y-1">
          <div className="relative">
            <Input
              {...register(`items.${index}.name`)}
              placeholder="Item name"
              className={cn(
                "h-9 rounded-md border-[rgba(15,23,42,0.06)] text-sm",
                errors?.items?.[index]?.name && "border-red-500"
              )}
            />
          </div>
          <Input
            {...register(`items.${index}.description`)}
            placeholder="Description (optional)"
            className="h-8 rounded-md border-[rgba(15,23,42,0.06)] text-xs text-muted-foreground"
          />
        </div>
      </td>

      {/* Quantity */}
      <td className="py-3 px-2 w-24">
        <Input
          type="number"
          {...register(`items.${index}.quantity`)}
          min={0}
          step="any"
          className="h-9 rounded-md border-[rgba(15,23,42,0.06)] text-sm text-center"
        />
      </td>

      {/* Rate */}
      <td className="py-3 px-2 w-32">
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-2 text-sm">$</span>
          <Input
            type="number"
            step="0.01"
            {...register(`items.${index}.rate`)}
            min={0}
            className="h-9 pl-7 rounded-md border-[rgba(15,23,42,0.06)] text-sm"
          />
        </div>
      </td>

      {/* Amount */}
      <td className="py-3 px-2 w-28 text-right">
        <span className="text-sm font-medium text-slate-200">{formatCurrency(amount)}</span>
      </td>

      {/* Tax */}
      <td className="py-3 px-2 w-28 text-right">
        <span className="text-sm text-muted-foreground">
          {taxRates.hst > 0
            ? formatCurrency(hst)
            : formatCurrency(gst + pst)
          }
        </span>
      </td>

      {/* Total */}
      <td className="py-3 px-2 w-32 text-right">
        <span className="text-sm font-bold text-foreground">{formatCurrency(total)}</span>
      </td>

      {/* Actions */}
      <td className="py-3 px-2 w-12">
        <motion.button
          type="button"
          whileHover={{ scale: 1.1 }}
          whileTap={{ scale: 0.9 }}
          onClick={remove}
          className="p-1.5 rounded-md text-ink-2 hover:text-red-500 hover:bg-red-50 opacity-0 group-hover:opacity-100 transition-all"
        >
          <Trash2 size={14} />
        </motion.button>
      </td>
    </motion.tr>
  );
};

// ============================================
// LINE ITEMS TABLE COMPONENT
// ============================================

const LineItemsTable = ({
  control,
  register,
  watch,
  setValue,
  errors,
  taxRates,
  products,
}: {
  control: any;
  register: any;
  watch: any;
  setValue: any;
  errors: any;
  taxRates: { gst: number; pst: number; hst: number; taxType: string };
  products: Product[];
}) => {
  const { fields, append, remove } = useFieldArray({
    control,
    name: "items",
  });

  const handleAddItem = () => {
    append({
      id: crypto.randomUUID(),
      name: "",
      description: "",
      quantity: 1,
      rate: 0,
      taxType: taxRates.taxType,
      amount: 0,
      gst: 0,
      pst: 0,
      hst: 0,
      total: 0,
    });
  };

  const handleSelectProduct = (product: Product, index: number) => {
    setValue(`items.${index}.name`, product.name);
    setValue(`items.${index}.description`, product.description || "");
    setValue(`items.${index}.rate`, product.rate);
  };

  return (
    <div className="space-y-4">
      {/* Quick Add Products */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-xs text-muted-foreground">Quick Add:</span>
        {products.slice(0, 5).map((product) => (
          <motion.button
            key={product.id}
            type="button"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => {
              append({
                id: crypto.randomUUID(),
                name: product.name,
                description: product.description || "",
                quantity: 1,
                rate: product.rate,
                taxType: taxRates.taxType,
                amount: invoiceLineAmount({ quantity: 1, rate: product.rate }),
                gst: 0,
                pst: 0,
                hst: 0,
                total: 0,
              });
            }}
            className="px-3 py-1.5 rounded-md bg-white/5 text-xs text-ink-2 hover:bg-primary/10 hover:text-primary transition-colors"
          >
            + {product.name}
          </motion.button>
        ))}
      </div>

      {/* Table */}
      <div className="border border-[rgba(15,23,42,0.06)] rounded-md overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="bg-white/5/80 border-b border-[rgba(15,23,42,0.06)]">
              <th className="py-3 px-2 w-8"></th>
              <th className="py-3 px-2 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Item Description
              </th>
              <th className="py-3 px-2 text-center text-xs font-semibold text-muted-foreground uppercase tracking-wider w-24">
                Qty
              </th>
              <th className="py-3 px-2 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider w-32">
                Rate
              </th>
              <th className="py-3 px-2 text-right text-xs font-semibold text-muted-foreground uppercase tracking-wider w-28">
                Amount
              </th>
              <th className="py-3 px-2 text-right text-xs font-semibold text-muted-foreground uppercase tracking-wider w-28">
                {taxRates.taxType === "Tax" ? "Tax" : taxRates.hst > 0 ? "HST" : taxRates.pst > 0 ? "Tax" : "GST"}
              </th>
              <th className="py-3 px-2 text-right text-xs font-semibold text-muted-foreground uppercase tracking-wider w-32">
                Total
              </th>
              <th className="py-3 px-2 w-12"></th>
            </tr>
          </thead>
          <tbody>
            <AnimatePresence>
              {fields.map((field, index) => (
                <LineItemRow
                  key={field.id}
                  index={index}
                  item={field}
                  register={register}
                  control={control}
                  watch={watch}
                  setValue={setValue}
                  remove={() => remove(index)}
                  errors={errors}
                  taxRates={taxRates}
                  products={products}
                  onSelectProduct={(product) => handleSelectProduct(product, index)}
                />
              ))}
            </AnimatePresence>
          </tbody>
        </table>

        {/* Add Item Button */}
        <div className="p-3 border-t border-[rgba(15,23,42,0.06)]">
          <motion.button
            type="button"
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.99 }}
            onClick={handleAddItem}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-md border-2 border-dashed border-[rgba(15,23,42,0.06)] text-muted-foreground hover:border-primary hover:text-primary hover:bg-primary/5 transition-all"
          >
            <PlusCircle size={18} />
            <span className="font-medium">Add Line Item</span>
          </motion.button>
        </div>
      </div>
    </div>
  );
};

// ============================================
// INVOICE PREVIEW COMPONENT
// ============================================

const InvoicePreview = ({
  data,
  totals,
  taxRates,
  brandLogoUrl,
  brandName,
}: {
  data: InvoiceFormData;
  totals: { subtotal: number; gst: number; pst: number; hst: number; discount: number; total: number };
  taxRates: { gst: number; pst: number; hst: number; taxType: string };
  brandLogoUrl?: string | null;
  brandName?: string;
}) => {
  const previewBrandName = brandName?.trim() || data.billedBy.businessName || "Your Business";

  return (
    <div className="bg-card rounded-md card-shadow p-8 max-w-2xl mx-auto">
      {/* Header */}
      <div className="flex justify-between items-start mb-8">
        <div>
          <h1 className="text-3xl font-bold text-foreground">INVOICE</h1>
          <p className="text-muted-foreground mt-1">{data.invoiceNumber}</p>
        </div>
        <div className="text-right">
          <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-md border border-[rgba(15,23,42,0.06)] bg-soft text-foreground font-bold text-xl">
            {brandLogoUrl ? (
              <img
                src={brandLogoUrl}
                alt={`${previewBrandName} logo`}
                className="h-full w-full object-contain p-2"
              />
            ) : (
              getInitials(previewBrandName || "YB")
            )}
          </div>
        </div>
      </div>

      {/* Dates */}
      <div className="grid grid-cols-3 gap-4 mb-8 p-4 bg-white/5 rounded-md">
        <div>
          <p className="text-xs text-muted-foreground uppercase">Invoice Date</p>
          <p className="font-semibold text-foreground">{data.invoiceDate}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground uppercase">Due Date</p>
          <p className="font-semibold text-foreground">{data.dueDate}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground uppercase">Amount Due</p>
          <p className="font-bold text-primary text-lg">{formatCurrency(totals.total, data.currency)}</p>
        </div>
      </div>

      {/* Addresses */}
      <div className="grid grid-cols-2 gap-8 mb-8">
        <div>
          <p className="text-xs text-muted-foreground uppercase mb-2">From</p>
          <p className="font-semibold text-foreground">{data.billedBy.businessName}</p>
          <p className="text-sm text-ink-2">{data.billedBy.address}</p>
          <p className="text-sm text-ink-2">{data.billedBy.city}, {data.billedBy.province} {data.billedBy.postalCode}</p>
          <p className="text-sm text-ink-2">{data.billedBy.email}</p>
          {data.billedBy.gstNumber && (
            <p className="text-xs text-muted-foreground mt-1">GST/HST: {data.billedBy.gstNumber}</p>
          )}
        </div>
        <div>
          <p className="text-xs text-muted-foreground uppercase mb-2">Bill To</p>
          <p className="font-semibold text-foreground">{data.billedTo.businessName}</p>
          <p className="text-sm text-ink-2">{data.billedTo.address}</p>
          <p className="text-sm text-ink-2">{data.billedTo.city}, {data.billedTo.province} {data.billedTo.postalCode}</p>
          <p className="text-sm text-ink-2">{data.billedTo.email}</p>
          {data.billedTo.gstNumber && (
            <p className="text-xs text-muted-foreground mt-1">GST/HST: {data.billedTo.gstNumber}</p>
          )}
        </div>
      </div>

      {/* Items Table */}
      <table className="w-full mb-8">
        <thead>
          <tr className="border-b-2 border-primary">
            <th className="py-3 text-left text-xs font-semibold text-muted-foreground uppercase">Description</th>
            <th className="py-3 text-center text-xs font-semibold text-muted-foreground uppercase w-16">Qty</th>
            <th className="py-3 text-right text-xs font-semibold text-muted-foreground uppercase w-24">Rate</th>
            <th className="py-3 text-right text-xs font-semibold text-muted-foreground uppercase w-28">Amount</th>
          </tr>
        </thead>
        <tbody>
          {data.items.map((item, index) => (
            <tr key={index} className="border-b border-[rgba(15,23,42,0.06)]">
              <td className="py-3">
                <p className="font-medium text-foreground">{item.name}</p>
                {item.description && <p className="text-xs text-muted-foreground">{item.description}</p>}
              </td>
              <td className="py-3 text-center text-ink-2">{item.quantity}</td>
              <td className="py-3 text-right text-ink-2">{formatCurrency(item.rate)}</td>
              <td className="py-3 text-right font-medium text-foreground">{formatCurrency(item.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Totals */}
      <div className="flex justify-end">
        <div className="w-72 space-y-2">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Subtotal</span>
            <span className="text-slate-200">{formatCurrency(totals.subtotal)}</span>
          </div>
          {totals.discount > 0 && (
            <div className="flex justify-between text-sm text-red-600">
              <span>Discount</span>
              <span>-{formatCurrency(totals.discount)}</span>
            </div>
          )}
          {taxRates.hst > 0 ? (
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">HST ({taxRates.hst}%)</span>
              <span className="text-slate-200">{formatCurrency(totals.hst)}</span>
            </div>
          ) : (
            <>
              {taxRates.gst > 0 && (
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">{taxRates.taxType === "Tax" ? "Tax" : "GST"} ({taxRates.gst}%)</span>
                  <span className="text-slate-200">{formatCurrency(totals.gst)}</span>
                </div>
              )}
              {taxRates.pst > 0 && (
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">
                    {data.clientProvince === "QC" ? "QST" : "PST"} ({taxRates.pst}%)
                  </span>
                  <span className="text-slate-200">{formatCurrency(totals.pst)}</span>
                </div>
              )}
            </>
          )}
          <div className="flex justify-between pt-2 border-t border-[rgba(15,23,42,0.06)]">
            <span className="font-bold text-foreground">Total ({data.currency})</span>
            <span className="font-bold text-xl text-primary">{formatCurrency(totals.total, data.currency)}</span>
          </div>
        </div>
      </div>

      {/* Total in Words */}
      <div className="mt-6 p-4 bg-white/5 rounded-md">
        <p className="text-xs text-muted-foreground uppercase mb-1">Amount in Words</p>
        <p className="text-sm text-slate-200 italic">{numberToWords(totals.total)}</p>
      </div>

      {/* Notes & Terms */}
      {(data.notes || data.terms) && (
        <div className="mt-6 grid grid-cols-2 gap-6">
          {data.notes && (
            <div>
              <p className="text-xs text-muted-foreground uppercase mb-1">Notes</p>
              <p className="text-sm text-ink-2">{data.notes}</p>
            </div>
          )}
          {data.terms && (
            <div>
              <p className="text-xs text-muted-foreground uppercase mb-1">Terms & Conditions</p>
              <p className="text-sm text-ink-2">{data.terms}</p>
            </div>
          )}
        </div>
      )}

      {/* Footer */}
      <div className="mt-8 pt-6 border-t border-[rgba(15,23,42,0.06)] text-center">
        <p className="text-sm text-muted-foreground">Thank you for your business!</p>
      </div>
    </div>
  );
};

// ============================================
// MAIN COMPONENT
// ============================================

const CreateInvoiceHeroGraphic = () => (
  <svg viewBox="0 0 560 190" className="create-invoice-reference-graphic hidden md:block" aria-hidden="true">
    <ellipse cx="280" cy="172" rx="230" ry="16" fill="#ece8fc" opacity=".7" />
    <g fill="#eeeaff">
      <ellipse cx="96" cy="34" rx="30" ry="10" />
      <ellipse cx="120" cy="28" rx="20" ry="8" />
      <ellipse cx="452" cy="26" rx="30" ry="10" />
      <ellipse cx="478" cy="20" rx="18" ry="7" />
    </g>
    <circle cx="112" cy="96" r="26" fill="none" stroke="#d9d3fa" strokeWidth="2.4" strokeDasharray=".5 8" strokeLinecap="round" />
    <path d="M150 78c40-30 90-34 118-20" fill="none" stroke="#d9d3fa" strokeWidth="2.4" strokeDasharray=".5 8" strokeLinecap="round" />
    <path d="M352 44c34-20 62-18 84-4" fill="none" stroke="#cfc6f9" strokeWidth="2.4" strokeDasharray=".5 8" strokeLinecap="round" />
    <g transform="rotate(3 305 92)">
      <rect x="250" y="14" width="112" height="142" rx="10" fill="#fff" stroke="#e6e3fb" />
      <text x="306" y="40" textAnchor="middle" fontSize="14" fontWeight="700" fill="#8a5cf6" letterSpacing="2">INVOICE</text>
      <rect x="266" y="56" width="7" height="7" rx="2" fill="#8f7bf7" /><rect x="280" y="57" width="62" height="5.5" rx="2.75" fill="#e3e0fa" />
      <rect x="266" y="72" width="7" height="7" rx="2" fill="#b7a6fb" /><rect x="280" y="73" width="52" height="5.5" rx="2.75" fill="#eceafb" />
      <rect x="266" y="88" width="7" height="7" rx="2" fill="#8f7bf7" /><rect x="280" y="89" width="62" height="5.5" rx="2.75" fill="#eceafb" />
      <rect x="266" y="104" width="7" height="7" rx="2" fill="#d9d2fb" /><rect x="280" y="105" width="44" height="5.5" rx="2.75" fill="#eceafb" />
      <rect x="266" y="126" width="36" height="11" rx="3.5" fill="#d9d2fb" /><rect x="308" y="126" width="34" height="11" rx="3.5" fill="#8f7bf7" />
    </g>
    <g transform="rotate(-8 212 128)">
      <rect x="180" y="82" width="64" height="92" rx="10" fill="#7458f0" />
      <rect x="188" y="92" width="48" height="18" rx="4" fill="#cfe6fb" />
      <g fill="#b7a6fb">
        <rect x="188" y="118" width="11" height="11" rx="3" /><rect x="205" y="118" width="11" height="11" rx="3" /><rect x="222" y="118" width="11" height="11" rx="3" />
        <rect x="188" y="135" width="11" height="11" rx="3" /><rect x="205" y="135" width="11" height="11" rx="3" /><rect x="222" y="135" width="11" height="11" rx="3" />
        <rect x="188" y="152" width="11" height="11" rx="3" /><rect x="205" y="152" width="11" height="11" rx="3" /><rect x="222" y="152" width="11" height="11" rx="3" fill="#f6a044" />
      </g>
    </g>
    <circle cx="372" cy="150" r="17" fill="#f6b93b" /><circle cx="372" cy="150" r="12" fill="none" stroke="#e09a1f" strokeWidth="1.8" />
    <text x="372" y="156" textAnchor="middle" fontSize="15" fontWeight="700" fill="#fff">$</text>
    <g transform="translate(398 116)"><path d="M14 34Q0 30 0 10q10 2 14 10 0-12 9-14 4 9-4 16 8-4 12 2-5 10-17 10Z" fill="#8f7bf7" /><path d="M30 40q10-2 12-16-9 0-12 6 0-8-6-9-3 6 2 10-6-2-8 3 4 7 12 6Z" fill="#6c5ce7" /></g>
    <g transform="translate(238 148)"><path d="M10 22Q0 19 0 5q7 1 10 7 0-9 7-10 3 7-3 12 6-3 9 1-4 8-13 7Z" fill="#7458f0" /></g>
    <g transform="translate(438 34) rotate(12)"><path d="m0 14 38-14-14 30-8-10Z" fill="#7a5cf6" /><path d="m16 20 2 8 6 2Z" fill="#5b4df0" /></g>
    <path d="m176 26 3 7 7 3-7 3-3 7-3-7-7-3 7-3Z" fill="#7db6f7" /><path d="m486 92 3 6 6 3-6 3-3 6-3-6-6-3 6-3Z" fill="#8f7bf7" />
    <circle cx="216" cy="52" r="4" fill="#b7a6fb" /><circle cx="416" cy="70" r="3" fill="#f39ed0" />
  </svg>
);

const CreateInvoicePage = () => {
  const navigate = useNavigate();
  const { id: routeInvoiceId } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const { toast } = useToast();
  const { branding: workspaceBranding } = useWorkspaceBranding();
  const linkedProjectId = searchParams.get("projectId");
  const requestedInvoiceId = searchParams.get("invoiceId") || routeInvoiceId;
  const isProjectReviewMode = Boolean(linkedProjectId);
  const isEditMode = Boolean(requestedInvoiceId) && !isProjectReviewMode;

  // State
  const [user, setUser] = useState<AppUser | null>(null);
  const [companyProfile, setCompanyProfile] = useState<CompanyProfile | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoadingLinkedInvoice, setIsLoadingLinkedInvoice] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [activeTab, setActiveTab] = useState("details");
  const [clients, setClients] = useState<Client[]>([]);
  const [employeeOptions, setEmployeeOptions] = useState<Array<{ value: string; label: string }>>([]);
  const [linkedProjectName, setLinkedProjectName] = useState("");
  const [linkedInvoiceId, setLinkedInvoiceId] = useState<string | null>(requestedInvoiceId);
  const [isNewClientOpen, setIsNewClientOpen] = useState(false);
  const [isCreatingClient, setIsCreatingClient] = useState(false);
  const [newClientForm, setNewClientForm] = useState<NewClientForm>(initialNewClientForm);
  const [newClientErrors, setNewClientErrors] = useState<NewClientErrors>({});
  const selectedClientIdRef = React.useRef<string | null>(null);
  const [usesRecordedTax, setUsesRecordedTax] = useState(false);
  const [invoiceTaxNeedsReview, setInvoiceTaxNeedsReview] = useState(false);

  // Form
  const methods = useForm<InvoiceFormData>({
    resolver: zodResolver(invoiceSchema),
    defaultValues: {
      invoiceNumber: generateInvoiceNumber(),
      invoiceDate: new Date().toISOString().split("T")[0],
      dueDate: calculateDueDate(new Date().toISOString().split("T")[0], 30),
      paymentTerms: "net_30",
      currency: "CAD",
      clientProvince: "ON",
      gstEnabled: false,
      gstRate: 0,
      pstEnabled: false,
      pstRate: 0,
      hstEnabled: false,
      hstRate: 0,
      billedBy: {
        businessName: "",
        email: "",
        phone: "",
        address: "",
        city: "",
        province: "ON",
        postalCode: "",
        country: "Canada",
        gstNumber: "",
      },
      billedTo: {
        businessName: "",
        email: "",
        phone: "",
        address: "",
        city: "",
        province: "ON",
        postalCode: "",
        country: "Canada",
        gstNumber: "",
      },
      items: [
        {
          id: crypto.randomUUID(),
          name: "",
          description: "",
          quantity: 1,
          rate: 0,
          taxType: "HST",
          amount: 0,
          gst: 0,
          pst: 0,
          hst: 0,
          total: 0,
        },
      ],
      notes: "",
      terms: "Payment is due within the specified terms. A deposit of 50% is required before work begins. All materials and workmanship are guaranteed as specified in the roofing warranty. Late payments may be subject to interest charges of 1.5% per month. Any additional work beyond the original scope will be quoted separately.",
      discount: 0,
      discountType: "fixed",
      sendReminder: true,
      isRecurring: false,
      recurringFrequency: "monthly",
    },
  });

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    getValues,
    getFieldState,
    reset,
    formState: { errors },
  } = methods;

  const clientProvince = watch("clientProvince");
  const paymentTerms = watch("paymentTerms");
  const invoiceDate = watch("invoiceDate");
  const dueDate = watch("dueDate");
  const dueInDays = useMemo(() => {
    const start = new Date(invoiceDate).getTime();
    const end = new Date(dueDate).getTime();
    if (!Number.isFinite(start) || !Number.isFinite(end)) return 0;
    return Math.max(0, Math.round((end - start) / 86_400_000));
  }, [dueDate, invoiceDate]);
  const items = useWatch({ control, name: "items" });
  const discount = useWatch({ control, name: "discount" }) || 0;
  const discountType = useWatch({ control, name: "discountType" });
  const gstEnabled = useWatch({ control, name: "gstEnabled" });
  const gstRate = useWatch({ control, name: "gstRate" });
  const pstEnabled = useWatch({ control, name: "pstEnabled" });
  const pstRate = useWatch({ control, name: "pstRate" });
  const hstEnabled = useWatch({ control, name: "hstEnabled" });
  const hstRate = useWatch({ control, name: "hstRate" });

  // Rates come from saved settings, the invoice record, or explicit edits, never the province.
  const taxRates = useMemo(() => {
    const resolvedGst = gstEnabled ? toNumber(gstRate) : 0;
    const resolvedPst = pstEnabled ? toNumber(pstRate) : 0;
    const resolvedHst = hstEnabled ? toNumber(hstRate) : 0;
    return {
      gst: resolvedHst > 0 ? 0 : resolvedGst,
      pst: resolvedHst > 0 ? 0 : resolvedPst,
      hst: resolvedHst,
      taxType: usesRecordedTax && !resolvedPst && !resolvedHst ? "Tax" : getTaxTypeLabel(
        {
          gst: resolvedHst > 0 ? 0 : resolvedGst,
          pst: resolvedHst > 0 ? 0 : resolvedPst,
          hst: resolvedHst,
        },
        clientProvince,
      ),
    };
  }, [clientProvince, gstEnabled, gstRate, hstEnabled, hstRate, pstEnabled, pstRate, usesRecordedTax]);

  // Calculate totals
  const totals = useMemo(() => invoiceFormTotals(items || [], toNumber(discount), discountType, taxRates), [items, discount, discountType, taxRates]);

  // Effects
  useEffect(() => {
    let cancelled = false;

    getCompanyProfile()
      .then((profile) => {
        if (!cancelled) {
          setCompanyProfile(profile);
        }
      })
      .catch((error) => {
        console.error("Failed to load company profile:", error);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!companyProfile || isEditMode || isProjectReviewMode) {
      return;
    }

    const parsedAddress = parseCompanyAddress(companyProfile.address);
    const currentValues = getValues("billedBy");
    const invoiceSettings = companyProfile.invoiceSettings;
    const paymentTermDays = Number(invoiceSettings?.paymentTermsDays);
    const taxDefaults = getInvoiceTaxDefaults(invoiceSettings || {});

    setValue("billedBy.businessName", companyProfile.companyName || currentValues.businessName || "");
    setValue("billedBy.email", companyProfile.email || currentValues.email || "");
    setValue("billedBy.phone", companyProfile.phone || currentValues.phone || "");
    setValue("billedBy.address", parsedAddress.address || currentValues.address || "");
    setValue("billedBy.city", parsedAddress.city || currentValues.city || "");
    setValue("billedBy.province", parsedAddress.province || currentValues.province || "ON");
    setValue("billedBy.postalCode", parsedAddress.postalCode || currentValues.postalCode || "");
    setValue("billedBy.country", parsedAddress.country || currentValues.country || "Canada");
    setValue("billedBy.gstNumber", companyProfile.taxId || currentValues.gstNumber || "");
    if (Number.isFinite(paymentTermDays) && paymentTermDays >= 0) {
      setValue("paymentTerms", inferPaymentTerms(new Date().toISOString().split("T")[0], calculateDueDate(new Date().toISOString().split("T")[0], paymentTermDays)));
      setValue("dueDate", calculateDueDate(getValues("invoiceDate"), paymentTermDays));
    }
    const hasManualTaxEdits = (["gstRate", "pstRate", "hstRate", "gstEnabled", "pstEnabled", "hstEnabled"] as const)
      .some((field) => getFieldState(field).isDirty);
    if (invoiceSettings && !hasManualTaxEdits) {
      setValue("hstEnabled", taxDefaults.hst > 0);
      setValue("hstRate", taxDefaults.hst);
      setValue("gstEnabled", taxDefaults.gst > 0);
      setValue("gstRate", taxDefaults.gst);
      setValue("pstEnabled", taxDefaults.pst > 0);
      setValue("pstRate", taxDefaults.pst);
    }
  }, [companyProfile, getFieldState, getValues, isEditMode, isProjectReviewMode, setValue]);

  useEffect(() => {
    const storedUser = localStorage.getItem("user");
    if (storedUser) {
      try {
        const parsed = JSON.parse(storedUser);
        setUser(parsed);
        // Legacy fallback for older workspaces without company profile data yet.
        if (parsed.businessName && !companyProfile && !isEditMode) {
          setValue("billedBy.businessName", parsed.businessName);
          setValue("billedBy.email", parsed.email || "");
          setValue("billedBy.phone", parsed.phone || "");
          setValue("billedBy.address", parsed.address || "");
          setValue("billedBy.city", parsed.city || "");
          setValue("billedBy.province", parsed.province || "ON");
          setValue("billedBy.postalCode", parsed.postalCode || "");
          setValue("billedBy.gstNumber", parsed.gstNumber || "");
        }
      } catch (e) {
        console.error("Failed to parse user data");
      }
    }
  }, [companyProfile, isEditMode, setValue]);

  useEffect(() => {
    if (!linkedProjectId) return;

    let cancelled = false;
    setIsLoadingLinkedInvoice(true);

    getProjectById(linkedProjectId)
      .then((project) => {
        if (cancelled) return;

        const invoice = getProjectInvoice(project, requestedInvoiceId);
        const provinceCode = getProvinceCode(project.client?.province || project.jobSiteState);
        const recordedTaxRate = invoice ? getRecordedInvoiceTaxRate(invoice) : 0;
        setUsesRecordedTax(Boolean(invoice));
        setInvoiceTaxNeedsReview(recordedTaxRate === null);
        const invoiceDateValue = invoice ? toDateInputValue(invoice.issueDate) : new Date().toISOString().split("T")[0];
        const dueDateValue = invoice ? toDateInputValue(invoice.dueDate) : calculateDueDate(invoiceDateValue, 30);
        const reviewItems = mapInvoiceItemsToFormItems(
          Array.isArray(invoice?.items) ? (invoice.items as Array<Record<string, unknown>>) : [],
          { gst: recordedTaxRate ?? 0, pst: 0, hst: 0 },
        );

        selectedClientIdRef.current = readText(project.client?.id) || null;
        setLinkedProjectName(readText(project.name) || "Roofing Job");
        setLinkedInvoiceId(readText(invoice?.id) || requestedInvoiceId || null);

        const currentValues = getValues();
        const contact = getInvoiceContactFields(invoice, project.client);
        reset({
          ...currentValues,
          invoiceNumber: readText(invoice?.invoiceNumber) || currentValues.invoiceNumber,
          invoiceDate: invoiceDateValue,
          dueDate: dueDateValue,
          paymentTerms: inferPaymentTerms(invoiceDateValue, dueDateValue),
          currency: CurrencySchema.parse(
            readText(invoice?.currency) ||
            readText(project.currency) ||
            readText(project.quote?.currency) ||
            currentValues.currency),
          clientProvince: provinceCode,
          gstEnabled: Number(recordedTaxRate) > 0,
          gstRate: recordedTaxRate ?? 0,
          pstEnabled: false,
          pstRate: 0,
          hstEnabled: false,
          hstRate: 0,
          billedBy: {
            ...currentValues.billedBy,
            province: getProvinceCode(currentValues.billedBy.province),
          },
          billedTo: {
            businessName: readText(project.client?.clientName) || currentValues.billedTo.businessName,
            email: contact.email || currentValues.billedTo.email,
            phone: contact.phone || currentValues.billedTo.phone,
            address: readText(project.client?.streetAddress) || readText(project.jobSiteAddress) || currentValues.billedTo.address,
            city: readText(project.client?.city) || readText(project.jobSiteCity) || currentValues.billedTo.city,
            province: provinceCode,
            postalCode: readText(project.client?.postalCode) || readText(project.jobSiteZip) || currentValues.billedTo.postalCode,
            country: readText(project.client?.country) || currentValues.billedTo.country,
            gstNumber: readText(project.client?.gstHstNumber) || currentValues.billedTo.gstNumber,
          },
          items: reviewItems.length > 0 ? reviewItems : currentValues.items,
          notes: readText(invoice?.notes) || readText(project.description) || currentValues.notes || "",
          terms: readText(invoice?.terms) || readText(project.quote?.terms) || currentValues.terms || "",
          discount: toNumber(invoice?.discountAmount),
          discountType: "fixed",
          sendReminder: currentValues.sendReminder ?? true,
          isRecurring: false,
          recurringFrequency: currentValues.recurringFrequency || "monthly",
        });
      })
      .catch((error) => {
        console.error("Failed to load linked project invoice:", error);
        if (!cancelled) {
          toast({
            title: "Invoice review unavailable",
            description: "The linked job invoice could not be loaded right now.",
            variant: "destructive",
          });
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingLinkedInvoice(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [getValues, linkedProjectId, requestedInvoiceId, reset, toast]);

  useEffect(() => {
    if (!requestedInvoiceId || linkedProjectId) return;

    let cancelled = false;
    setIsLoadingLinkedInvoice(true);

    getInvoiceById(requestedInvoiceId)
      .then((invoice: any) => {
        if (cancelled) return;

        const currentValues = getValues();
        const client = invoice?.client && typeof invoice.client === "object" ? invoice.client : null;
        const contact = getInvoiceContactFields(invoice, client);
        const businessAddress = invoice?.businessAddress && typeof invoice.businessAddress === "object" ? invoice.businessAddress : null;
        const invoiceDateValue = toDateInputValue(invoice?.issueDate || invoice?.invoiceDate);
        const dueDateValue = toDateInputValue(invoice?.dueDate);
        const provinceCode = getProvinceCode(client?.province || currentValues.billedTo.province);
        const recordedTaxRate = getRecordedInvoiceTaxRate(invoice);
        setUsesRecordedTax(true);
        setInvoiceTaxNeedsReview(recordedTaxRate === null);
        const reviewItems = mapInvoiceItemsToFormItems(
          Array.isArray(invoice?.items) ? invoice.items : [],
          { gst: recordedTaxRate ?? 0, pst: 0, hst: 0 },
        );

        selectedClientIdRef.current = readText(client?.id) || null;
        setLinkedInvoiceId(readText(invoice?.id) || requestedInvoiceId);

        reset({
          ...currentValues,
          invoiceNumber: readText(invoice?.invoiceNumber) || currentValues.invoiceNumber,
          invoiceDate: invoiceDateValue,
          dueDate: dueDateValue,
          paymentTerms: inferPaymentTerms(invoiceDateValue, dueDateValue),
          currency: CurrencySchema.parse(readText(invoice?.currency) || currentValues.currency),
          clientProvince: provinceCode,
          gstEnabled: Number(recordedTaxRate) > 0,
          gstRate: recordedTaxRate ?? 0,
          pstEnabled: false,
          pstRate: 0,
          hstEnabled: false,
          hstRate: 0,
          billedBy: {
            businessName: readText(invoice?.businessName) || currentValues.billedBy.businessName,
            email: readText(invoice?.businessEmail) || currentValues.billedBy.email,
            phone: readText(invoice?.businessPhone) || currentValues.billedBy.phone,
            address: readText(businessAddress?.address) || currentValues.billedBy.address,
            city: readText(businessAddress?.city) || currentValues.billedBy.city,
            province: getProvinceCode(businessAddress?.province || currentValues.billedBy.province),
            postalCode: readText(businessAddress?.postalCode) || currentValues.billedBy.postalCode,
            country: currentValues.billedBy.country,
            gstNumber: readText(invoice?.businessGstHstNumber) || currentValues.billedBy.gstNumber,
          },
          billedTo: {
            businessName: readText(client?.clientName || client?.companyName) || currentValues.billedTo.businessName,
            email: contact.email || currentValues.billedTo.email,
            phone: contact.phone || currentValues.billedTo.phone,
            address: readText(client?.streetAddress) || currentValues.billedTo.address,
            city: readText(client?.city) || currentValues.billedTo.city,
            province: provinceCode,
            postalCode: readText(client?.postalCode) || currentValues.billedTo.postalCode,
            country: readText(client?.country) || currentValues.billedTo.country,
            gstNumber: currentValues.billedTo.gstNumber,
          },
          items: reviewItems.length > 0 ? reviewItems : currentValues.items,
          notes: readText(invoice?.notes) || currentValues.notes || "",
          terms: readText(invoice?.terms) || currentValues.terms || "",
          discount: toNumber(invoice?.discountAmount),
          discountType: "fixed",
          sendReminder: currentValues.sendReminder ?? true,
          isRecurring: false,
          recurringFrequency: currentValues.recurringFrequency || "monthly",
        });
      })
      .catch((error) => {
        console.error("Failed to load invoice:", error);
        if (!cancelled) {
          toast({
            title: "Invoice unavailable",
            description: "The invoice could not be loaded right now.",
            variant: "destructive",
          });
          navigate("/invoice");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingLinkedInvoice(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [getValues, linkedProjectId, navigate, requestedInvoiceId, reset, toast]);

  // Fetch real clients from API
  useEffect(() => {
    const fetchClients = async () => {
      try {
        const data = await getClients();
        const mapped: Client[] = (data || []).map(mapApiClientToInvoiceClient);
        setClients(mapped);
      } catch (err) {
        console.error("Failed to load clients:", err);
      }
    };
    fetchClients();
  }, []);

  useEffect(() => {
    const fetchEmployeeOptions = async () => {
      try {
        const data = ((await getEmployees()) as any[]) || [];
        setEmployeeOptions(
          data
            .map((employee: any) => ({
              value: String(employee.id || ""),
              label:
                `${employee.user?.firstName || ""} ${employee.user?.lastName || ""}`.trim() ||
                employee.name ||
                employee.email ||
                employee.id,
            }))
            .filter((employee) => employee.value && employee.label),
        );
      } catch (error) {
        console.error("Failed to load employees for client owner dropdown:", error);
      }
    };

    fetchEmployeeOptions();
  }, []);

  // Update due date when payment terms change
  useEffect(() => {
    const term = paymentTermsOptions.find((t) => t.value === paymentTerms);
    if (term && term.days !== null && invoiceDate) {
      setValue("dueDate", calculateDueDate(invoiceDate, term.days));
    }
  }, [paymentTerms, invoiceDate, setValue]);

  // Handlers
  const handleSelectClient = (client: Client) => {
    const provinceCode = getProvinceCode(client.province);
    selectedClientIdRef.current = String(client.id);
    setValue("billedTo.businessName", client.businessName);
    setValue("billedTo.email", client.email);
    setValue("billedTo.phone", client.phone);
    setValue("billedTo.address", client.address);
    setValue("billedTo.city", client.city);
    setValue("billedTo.province", provinceCode);
    setValue("billedTo.postalCode", client.postalCode);
    setValue("billedTo.country", client.country || "Canada");
    setValue("billedTo.gstNumber", client.gstNumber || "");
    setValue("clientProvince", provinceCode);
  };

  const updateNewClientField = <K extends keyof NewClientForm>(field: K, value: NewClientForm[K]) => {
    setNewClientForm((prev) => ({ ...prev, [field]: value }));
    setNewClientErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleOpenNewClientDialog = () => {
    const billedTo = getValues("billedTo");
    setNewClientForm((prev) => ({
      ...initialNewClientForm,
      ...prev,
      clientName: billedTo.businessName || prev.clientName,
      primaryEmail: billedTo.email || prev.primaryEmail,
      phone: billedTo.phone || prev.phone,
      billingAddressLine1: billedTo.address || prev.billingAddressLine1,
      city: billedTo.city || prev.city,
      state: getProvinceCode(billedTo.province || prev.state),
      pincode: billedTo.postalCode || prev.pincode,
      country: billedTo.country || prev.country || "Canada",
      gstNumber: billedTo.gstNumber || prev.gstNumber,
    }));
    setNewClientErrors({});
    setIsNewClientOpen(true);
  };

  const handleCreateClientFromInvoice = async () => {
    const validationErrors = validateNewClientForm(newClientForm);
    setNewClientErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      toast({
        title: "Client details required",
        description: "Please fix the highlighted fields before saving the client.",
        variant: "destructive",
      });
      return;
    }

    setIsCreatingClient(true);
    try {
      const createdClient = await createClient(mapNewClientFormToApiPayload(newClientForm));
      const invoiceClient = mapApiClientToInvoiceClient({ ...newClientForm, ...createdClient });
      setClients((prev) => [invoiceClient, ...prev.filter((client) => String(client.id) !== String(invoiceClient.id))]);
      handleSelectClient(invoiceClient);
      setNewClientForm(initialNewClientForm);
      setNewClientErrors({});
      setIsNewClientOpen(false);
      toast({
        title: "Client created",
        description: `${invoiceClient.businessName || "New client"} was added and selected for this invoice.`,
      });
    } catch (error: any) {
      console.error("Failed to create client from invoice:", error);
      toast({
        title: "Client not saved",
        description: error?.response?.data?.message || "Could not create the client right now.",
        variant: "destructive",
      });
    } finally {
      setIsCreatingClient(false);
    }
  };

  const renderClientInput = (
    field: keyof NewClientForm,
    label: string,
    options?: { required?: boolean; type?: string; placeholder?: string; className?: string },
  ) => (
    <div className={cn("space-y-1.5", options?.className)}>
      <Label className="zf-label-row">
        {label}
        {options?.required ? <span className="ml-1 text-red-500">*</span> : null}
      </Label>
      <Input
        type={options?.type || "text"}
        value={String(newClientForm[field] ?? "")}
        onChange={(event) => {
          const value = options?.type === "number" ? Number(event.target.value) : event.target.value;
          updateNewClientField(field, value as never);
        }}
        placeholder={options?.placeholder}
        className={cn(
          "h-10 rounded-md border-[rgba(15,23,42,0.06)] text-sm",
          newClientErrors[field] && "border-red-500",
        )}
      />
      {newClientErrors[field] ? <p className="text-xs text-red-500">{newClientErrors[field]}</p> : null}
    </div>
  );

  const renderClientSelect = (
    field: keyof NewClientForm,
    label: string,
    options: Array<{ value: string; label: string }>,
    placeholder = "Select",
  ) => (
    <div className="space-y-1.5">
      <Label className="zf-label-row">{label}</Label>
      <Select value={String(newClientForm[field] ?? "")} onValueChange={(value) => updateNewClientField(field, value as never)}>
        <SelectTrigger className="h-10 rounded-md border-[rgba(15,23,42,0.06)] text-sm">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent className="rounded-md">
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );

  const buildInvoicePayload = (data: InvoiceFormData, clientId: string): CreateInvoiceDto => {
    const effectiveTaxRate = taxRates.hst > 0 ? taxRates.hst : taxRates.gst + taxRates.pst;
    return {
      invoiceNumber: data.invoiceNumber,
      invoiceDate: new Date(data.invoiceDate).toISOString(),
      dueDate: new Date(data.dueDate).toISOString(),
      currency: data.currency,
      taxRate: effectiveTaxRate,
      discountAmount: totals.discount,
      paymentTerms: data.paymentTerms,
      businessName: data.billedBy.businessName,
      businessEmail: data.billedBy.email || null,
      businessPhone: data.billedBy.phone || null,
      businessAddress: {
        address: data.billedBy.address || null,
        city: data.billedBy.city || null,
        province: data.billedBy.province || null,
        postalCode: data.billedBy.postalCode || null,
      },
      businessGstHstNumber: data.billedBy.gstNumber || null,
      clientId,
      clientBusinessName: data.billedTo.businessName || null,
      clientEmail: data.billedTo.email || null,
      clientPhone: data.billedTo.phone || null,
      clientAddress: {
        address: data.billedTo.address || null,
        city: data.billedTo.city || null,
        province: data.billedTo.province || null,
        postalCode: data.billedTo.postalCode || null,
      },
      clientGstHstNumber: data.billedTo.gstNumber || null,
      items: data.items.map((item) => ({
        itemName: item.name,
        description: item.description || null,
        quantity: item.quantity,
        rate: item.rate,
        taxApplied: (item.gst || 0) > 0 || (item.pst || 0) > 0 || (item.hst || 0) > 0,
        lineTotal: invoiceLineAmount(item),
      })),
      notes: data.notes || null,
      terms: data.terms || null,
    };
  };

  const persistInvoice = async (data: InvoiceFormData, options?: { send?: boolean }) => {
    if (totals.invalidDiscount) {
      toast({ title: "Invalid discount", description: "Discount cannot exceed the invoice subtotal.", variant: "destructive" });
      return;
    }
    if (invoiceTaxNeedsReview) {
      toast({ title: "Invoice tax needs review", description: "This invoice has a recorded tax amount but no usable tax rate. No invoice changes were saved.", variant: "destructive" });
      return;
    }
    setIsSaving(true);
    try {
      const matchedClient = selectedClientIdRef.current ? null : findMatchingClient(clients, data.billedTo);
      const resolvedClientId = selectedClientIdRef.current || (matchedClient ? String(matchedClient.id) : null);

      if (!resolvedClientId) {
        toast({
          title: "Client required",
          description: "Select an existing client or create one before saving this invoice.",
          variant: "destructive",
        });
        return;
      }

      selectedClientIdRef.current = resolvedClientId;

      const apiPayload = buildInvoicePayload(data, resolvedClientId);
      const savedInvoice = linkedInvoiceId
        ? await updateInvoice(linkedInvoiceId, apiPayload)
        : await createInvoice(apiPayload);
      const savedInvoiceId = readText(savedInvoice?.id) || linkedInvoiceId;

      if (options?.send && savedInvoiceId) {
        await sendInvoice(savedInvoiceId, data.billedTo.email || undefined);
      }

      toast({
        title: options?.send ? "Invoice Sent!" : linkedInvoiceId ? "Invoice Updated!" : "Invoice Created!",
        description: options?.send
          ? `Invoice ${data.invoiceNumber} was reviewed and sent successfully.`
          : linkedInvoiceId
            ? `Invoice ${data.invoiceNumber} has been updated successfully.`
            : `Invoice ${data.invoiceNumber} has been saved successfully.`,
      });

      navigate(linkedProjectId ? `/projects/${linkedProjectId}` : "/invoice");
    } catch (error) {
      console.error("Save Error:", error);
      toast({
        title: "Error",
        description: options?.send ? "Failed to send invoice. Please try again." : "Failed to save invoice. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const onSave = async (data: InvoiceFormData) => {
    await persistInvoice(data);
  };

  const handleSaveAndSend = async () => {
    await handleSubmit(async (data) => {
      if (!data.billedTo.email) {
        toast({
          title: "Email Required",
          description: "Please enter a client email address to send the invoice.",
          variant: "destructive",
        });
        return;
      }
      await persistInvoice(data, { send: true });
    })();
  };

  const handleDownloadPDF = async () => {
    if (!linkedInvoiceId) {
      toast({
        title: "Save required",
        description: "Save the invoice first to download its PDF.",
      });
      return;
    }

    try {
      await downloadInvoicePdf(linkedInvoiceId);
      toast({
        title: "Downloaded",
        description: "Your invoice PDF is ready.",
      });
    } catch (error) {
      console.error("Failed to download invoice PDF:", error);
      toast({
        title: "Error",
        description: "Failed to download invoice PDF.",
        variant: "destructive",
      });
    }
  };

  const handlePrintPreview = async () => {
    try {
      const formValues = getValues();
      const summaryLines = [
        { label: "Subtotal", amount: totals.subtotal, tone: "muted" as const },
        ...(totals.discount > 0
          ? [{ label: "Discount", amount: -totals.discount, tone: "positive" as const }]
          : []),
        ...(taxRates.hst > 0
          ? [{ label: `HST (${taxRates.hst}%)`, amount: totals.hst }]
          : [
              ...(taxRates.gst > 0 ? [{ label: `${taxRates.taxType === "Tax" ? "Tax" : "GST"} (${taxRates.gst}%)`, amount: totals.gst }] : []),
              ...(taxRates.pst > 0 ? [{ label: `PST (${taxRates.pst}%)`, amount: totals.pst }] : []),
            ]),
      ];

      await printInvoiceDocument({
        invoiceNumber: formValues.invoiceNumber,
        invoiceDate: formValues.invoiceDate,
        dueDate: formValues.dueDate,
        currency: formValues.currency,
        amountDue: totals.total,
        amountDueLabel: "Amount Due",
        brandLogoUrl: companyProfile?.logoUrl || workspaceBranding?.logoUrl || null,
        brandName: companyProfile?.companyName || workspaceBranding?.companyName || formValues.billedBy.businessName,
        billedBy: formValues.billedBy,
        billedTo: formValues.billedTo,
        items: formValues.items.map((item) => ({
          description: item.name,
          details: item.description,
          quantity: item.quantity,
          rate: item.rate,
          amount: item.amount,
        })),
        summaryLines,
        total: totals.total,
        notes: formValues.notes,
        terms: formValues.terms,
      });
    } catch (error) {
      console.error("Failed to print invoice:", error);
      toast({
        title: "Error",
        description: "Failed to open the invoice for printing.",
        variant: "destructive",
      });
    }
  };

  // ============================================
  // RENDER
  // ============================================

  return (
    <div className="create-invoice-reference-page min-h-screen r from-slate-50 via-white to-slate-50">
<main
        className={cn(
          "flex-1 transition-all duration-300"
        )}
      >
        {/* ============================================ */}
        {/* HEADER */}
        {/* ============================================ */}
        <header className="crm-module-header sticky top-0 z-30 backdrop-blur-xl bg-white/80 border-b border-[rgba(15,23,42,0.06)]/50">
          <div className="flex h-16 items-center justify-between px-6">
            <div className="flex items-center gap-4">
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => navigate(linkedProjectId ? `/projects/${linkedProjectId}` : "/invoice")}
                className="p-2 rounded-md hover:bg-white/10 text-ink-2 transition-colors"
              >
                <ArrowLeft size={20} />
              </motion.button>

              <div className="flex items-center gap-2 text-sm">
                <span className="text-ink-2">Invoices</span>
                <ChevronRight size={16} className="text-ink-2" />
                <span className="font-medium text-foreground">
                  {isProjectReviewMode ? "Review Job Invoice" : isEditMode ? "Edit Invoice" : "Create Invoice"}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {/* Preview Toggle */}
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => setShowPreview(!showPreview)}
                disabled={isLoadingLinkedInvoice}
                className={cn(
                  "flex items-center gap-2 px-4 py-2 rounded-md border transition-colors",
                  showPreview
                    ? "bg-primary/10 border-primary text-primary"
                    : "border-[rgba(15,23,42,0.06)] text-ink-2 hover:bg-white/5"
                )}
              >
                <Eye size={18} />
                <span className="font-medium">Preview</span>
              </motion.button>

              {/* Download PDF */}
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={handleDownloadPDF}
                disabled={isLoadingLinkedInvoice}
                className="flex items-center gap-2 px-4 py-2 rounded-md border border-[rgba(15,23,42,0.06)] text-ink-2 hover:bg-white/5 transition-colors"
              >
                <Download size={18} />
                <span className="font-medium">PDF</span>
              </motion.button>

              {/* Save as Draft */}
              <Button
                type="button"
                variant="outline"
                onClick={handleSubmit(onSave)}
                disabled={isSaving || isLoadingLinkedInvoice}
                className="rounded-md border-[rgba(15,23,42,0.06)]"
              >
                {isSaving ? (
                  <Loader2 size={16} className="animate-spin mr-2" />
                ) : (
                  <Save size={16} className="mr-2" />
                )}
                  {isProjectReviewMode ? "Save Changes" : isEditMode ? "Save Changes" : "Save Draft"}
              </Button>

              {/* Save & Send */}
              <Button
                type="button"
                onClick={handleSaveAndSend}
                disabled={isSaving || isLoadingLinkedInvoice}
                className="bg-soft/90 hover:from-primary/90 hover:to-primary text-foreground rounded-md "
              >
                <Send size={16} className="mr-2" />
                {isProjectReviewMode ? "Review & Send" : isEditMode ? "Update & Send" : "Save & Send"}
              </Button>
            </div>
          </div>
        </header>

        {/* ============================================ */}
        {/* CONTENT */}
        {/* ============================================ */}
        <div className="p-6">
          <FormProvider {...methods}>
            <form onSubmit={handleSubmit(onSave)} className="zf-scope">
              <div className={cn("grid gap-6", showPreview ? "grid-cols-2" : "grid-cols-1")}>
                {/* Form Section */}
                <div className="space-y-6">
                  {isProjectReviewMode ? (
                    <div className="rounded-md border border-[rgba(15,23,42,0.06)] bg-soft p-4 shadow-sm">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">Live Job Invoice</p>
                      <p className="mt-2 text-sm font-semibold text-foreground">{linkedProjectName || "Linked roofing job"}</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Core job values are locked here. You can review line items, adjust tax, add a discount, and update notes before sending.
                      </p>
                    </div>
                  ) : null}

                  {/* Page Title */}
                  <motion.div
                    initial={{ opacity: 0, y: -20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="create-invoice-reference-top flex items-center gap-4"
                  >
                    <div className="w-12 h-12 rounded-md bg-soft flex items-center justify-center ">
                      <FilePlus size={24} className="text-foreground" />
                    </div>
                    <div>
                      <h1 className="text-lg sm:text-2xl font-bold text-foreground">
                        {isProjectReviewMode ? "Review Job Invoice" : isEditMode ? "Edit Invoice" : <>Create <span className="create-invoice-title-accent">Invoice</span></>}
                      </h1>
                      <p className="text-muted-foreground">
                        {isProjectReviewMode
                          ? "The job already built this invoice draft. Review it here and send when ready."
                          : isEditMode
                            ? "Update the existing invoice details and keep the same billing pattern."
                            : "Fill in the details below to generate a professional invoice"}
                      </p>
                    </div>
                    <CreateInvoiceHeroGraphic />
                    <div className="create-invoice-reference-actions hidden md:flex">
                      <Button type="button" variant="outline" onClick={() => setShowPreview(!showPreview)} disabled={isLoadingLinkedInvoice}>
                        <Eye size={15} />Preview
                      </Button>
                      <Button type="button" variant="outline" onClick={handleDownloadPDF} disabled={isLoadingLinkedInvoice}>
                        <Download size={15} />Download PDF
                      </Button>
                      <Button type="button" variant="outline" onClick={handleSubmit(onSave)} disabled={isSaving || isLoadingLinkedInvoice}>
                        {isSaving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}Save Draft
                      </Button>
                      <Button type="button" onClick={handleSaveAndSend} disabled={isSaving || isLoadingLinkedInvoice}>
                        <Send size={15} />Save &amp; Send
                      </Button>
                    </div>
                  </motion.div>

                  {/* Invoice Details Card */}
                  <SectionCard
                    title="Invoice Details"
                    description="Set the invoice information and payment preferences"
                    icon={FileText}
                    headerAction={(
                      <div className="create-invoice-due-card hidden md:flex" aria-label={`Payment due in ${dueInDays} days`}>
                        <div>
                          <span>Due in</span>
                          <strong>{dueInDays} Days</strong>
                        </div>
                        <svg viewBox="0 0 90 80" aria-hidden="true">
                          <rect x="14" y="10" width="54" height="48" rx="8" fill="#fff" stroke="#d9d0fa" />
                          <path d="M14 18a8 8 0 0 1 8-8h38a8 8 0 0 1 8 8v6H14Z" fill="#8f7bf7" />
                          <rect x="24" y="4" width="5" height="10" rx="2.5" fill="#6c5ce7" /><rect x="52" y="4" width="5" height="10" rx="2.5" fill="#6c5ce7" />
                          <g fill="#e3defa"><rect x="22" y="32" width="7" height="6" rx="1.5" /><rect x="33" y="32" width="7" height="6" rx="1.5" /><rect x="44" y="32" width="7" height="6" rx="1.5" /><rect x="22" y="43" width="7" height="6" rx="1.5" /><rect x="33" y="43" width="7" height="6" rx="1.5" fill="#8f7bf7" /><rect x="44" y="43" width="7" height="6" rx="1.5" /></g>
                          <circle cx="64" cy="56" r="15" fill="#6c5ce7" /><circle cx="64" cy="56" r="11.5" fill="#fff" /><path d="M64 49v7l5.5 4" stroke="#6c5ce7" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </div>
                    )}
                  >
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      {/* Invoice Number */}
                      <div className="space-y-1">
                        <Label className="zf-label-row">Invoice Number *</Label>
                        <div className="relative">
                          <Hash size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" />
                          <Input
                            {...register("invoiceNumber")}
                            disabled={isProjectReviewMode}
                            className="h-10 pl-9 rounded-md border-[rgba(15,23,42,0.06)] text-sm font-medium"
                          />
                        </div>
                      </div>

                      {/* Invoice Date */}
                      <div className="space-y-1">
                        <Label className="zf-label-row">Invoice Date *</Label>
                        <div className="relative">
                          <CalendarDays size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" />
                          <Input
                            type="date"
                            {...register("invoiceDate")}
                            disabled={isProjectReviewMode}
                            className="h-10 pl-9 rounded-md border-[rgba(15,23,42,0.06)] text-sm"
                          />
                        </div>
                      </div>

                      {/* Payment Terms */}
                      <div className="space-y-1">
                        <Label className="zf-label-row">Payment Terms</Label>
                        <Controller
                          name="paymentTerms"
                          control={control}
                          render={({ field }) => (
                            <Select value={field.value} onValueChange={field.onChange} disabled={isProjectReviewMode}>
                              <SelectTrigger className="h-10 rounded-md border-[rgba(15,23,42,0.06)] text-sm">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent className="rounded-md">
                                {paymentTermsOptions.map((term) => (
                                  <SelectItem key={term.value} value={term.value} className="rounded-md">
                                    {term.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          )}
                        />
                      </div>

                      {/* Due Date */}
                      <div className="space-y-1">
                        <Label className="zf-label-row">Due Date *</Label>
                        <div className="relative">
                          <CalendarDays size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-2" />
                          <Input
                            type="date"
                            {...register("dueDate")}
                            disabled={isProjectReviewMode}
                            className="h-10 pl-9 rounded-md border-[rgba(15,23,42,0.06)] text-sm"
                          />
                        </div>
                      </div>

                      {/* Currency */}
                      <div className="space-y-1">
                        <Label className="zf-label-row">Currency</Label>
                        <Controller
                          name="currency"
                          control={control}
                          render={({ field }) => (
                            <Select value={field.value} onValueChange={field.onChange} disabled={isProjectReviewMode}>
                              <SelectTrigger className="h-10 rounded-md border-[rgba(15,23,42,0.06)] text-sm">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent className="rounded-md">
                                {currencyOptions.map((currency) => (
                                  <SelectItem key={currency.value} value={currency.value} className="rounded-md">
                                    {currency.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          )}
                        />
                      </div>

                      {/* Client Province (for tax calculation) */}
                      <div className="space-y-1">
                        <Label className="zf-label-row">
                          Tax Province
                          <span className="relative group">
                            <HelpCircle size={12} className="text-ink-2 cursor-help" />
                            <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-slate-800 text-foreground text-xs rounded-md opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                              Tax jurisdiction; rates remain unchanged
                            </span>
                          </span>
                        </Label>
                        <Controller
                          name="clientProvince"
                          control={control}
                          render={({ field }) => (
                            <Select value={field.value} onValueChange={field.onChange}>
                              <SelectTrigger aria-label="Tax Province" className="h-10 rounded-md border-[rgba(15,23,42,0.06)] text-sm">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent className="rounded-md max-h-60">
                                {canadianProvinces.map((prov) => (
                                  <SelectItem key={prov.code} value={prov.code} className="rounded-md">
                                    <div className="flex items-center justify-between w-full">
                                      <span>{prov.name}</span>
                                      <span className="text-xs text-ink-2 ml-2">
                                        {prov.taxType}
                                      </span>
                                    </div>
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          )}
                        />
                      </div>

                      {/* Tax Controls */}
                      <div className="create-invoice-tax-controls col-span-2 md:col-span-4 rounded-md border border-primary/20 bg-primary/5 p-3">
                        <div className="mb-3 flex items-center gap-2">
                          <Percent size={14} className="text-primary" />
                          <span className="text-xs font-medium text-primary">Tax Controls</span>
                        </div>
                        <div className="grid gap-3 md:grid-cols-3">
                          <div className="rounded-md border border-[rgba(15,23,42,0.06)] bg-card p-3">
                            <div className="mb-2 flex items-center justify-between">
                              <Label className="text-xs font-medium text-foreground">{usesRecordedTax ? "Recorded Tax" : "GST"}</Label>
                              <Controller
                                name="gstEnabled"
                                control={control}
                                render={({ field }) => (
                                  <Checkbox aria-label={usesRecordedTax ? "Enable recorded tax" : "Enable GST"}
                                    checked={Boolean(field.value)}
                                    onCheckedChange={(checked) => {
                                      const nextChecked = Boolean(checked);
                                      field.onChange(nextChecked);
                                      if (nextChecked) {
                                        setValue("hstEnabled", false);
                                      }
                                    }}
                                  />
                                )}
                              />
                            </div>
                            <div className="relative">
                              <Input
                                type="number"
                                step="0.001"
                                {...register("gstRate")}
                                disabled={!gstEnabled || hstEnabled}
                                className="h-10 rounded-md border-[rgba(15,23,42,0.06)] pr-8 text-sm"
                              />
                              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">%</span>
                            </div>
                          </div>
                          <div className="rounded-md border border-[rgba(15,23,42,0.06)] bg-card p-3">
                            <div className="mb-2 flex items-center justify-between">
                              <Label className="text-xs font-medium text-foreground">{clientProvince === "QC" ? "QST" : "PST"}</Label>
                              <Controller
                                name="pstEnabled"
                                control={control}
                                render={({ field }) => (
                                  <Checkbox aria-label="Enable provincial tax"
                                    checked={Boolean(field.value)}
                                    onCheckedChange={(checked) => {
                                      const nextChecked = Boolean(checked);
                                      field.onChange(nextChecked);
                                      if (nextChecked) {
                                        setValue("hstEnabled", false);
                                      }
                                    }}
                                  />
                                )}
                              />
                            </div>
                            <div className="relative">
                              <Input
                                type="number"
                                step="0.001"
                                {...register("pstRate")}
                                disabled={!pstEnabled || hstEnabled}
                                className="h-10 rounded-md border-[rgba(15,23,42,0.06)] pr-8 text-sm"
                              />
                              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">%</span>
                            </div>
                          </div>
                          <div className="rounded-md border border-[rgba(15,23,42,0.06)] bg-card p-3">
                            <div className="mb-2 flex items-center justify-between">
                              <Label className="text-xs font-medium text-foreground">HST</Label>
                              <Controller
                                name="hstEnabled"
                                control={control}
                                render={({ field }) => (
                                  <Checkbox aria-label="Enable HST"
                                    checked={Boolean(field.value)}
                                    onCheckedChange={(checked) => {
                                      const nextChecked = Boolean(checked);
                                      field.onChange(nextChecked);
                                      if (nextChecked) {
                                        setValue("gstEnabled", false);
                                        setValue("pstEnabled", false);
                                      }
                                    }}
                                  />
                                )}
                              />
                            </div>
                            <div className="relative">
                              <Input
                                type="number"
                                step="0.001"
                                {...register("hstRate")}
                                disabled={!hstEnabled}
                                className="h-10 rounded-md border-[rgba(15,23,42,0.06)] pr-8 text-sm"
                              />
                              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">%</span>
                            </div>
                          </div>
                        </div>
                        <p className="mt-3 text-xs text-muted-foreground">
                          Tax rates are entered manually; changing the client or province does not change them.
                          {invoiceTaxNeedsReview ? <span role="alert" className="mt-2 block text-red-700">The recorded tax rate is unavailable. Saving is blocked to protect this invoice's existing tax amount.</span> : null}
                        </p>
                      </div>
                    </div>
                  </SectionCard>

                  {/* Addresses Section */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Billed By */}
                    <SectionCard title="Your Business Details" icon={Building2}>
                      <AddressBlock
                        title="Billed By"
                        prefix="billedBy"
                        control={control}
                        setValue={setValue}
                        register={register}
                        errors={errors}
                        disabled={isProjectReviewMode}
                      />
                    </SectionCard>

                    {/* Billed To */}
                    <SectionCard
                      title="Client Details"
                      icon={Users}
                      headerAction={!isProjectReviewMode ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={handleOpenNewClientDialog}
                          className="text-primary hover:text-primary/80 hover:bg-primary/5"
                        >
                          <PlusCircle size={14} className="mr-1" />
                          New Client
                        </Button>
                      ) : undefined}
                    >
                      <AddressBlock
                        title="Billed To"
                        prefix="billedTo"
                        control={control}
                        setValue={setValue}
                        register={register}
                        errors={errors}
                        showClientSelector={!isProjectReviewMode}
                        clients={clients}
                        onSelectClient={handleSelectClient}
                        onCreateClient={handleOpenNewClientDialog}
                        disabled={isProjectReviewMode}
                      />
                    </SectionCard>
                  </div>

                  {/* Line Items */}
                  <SectionCard title="Invoice Items" icon={Package}>
                    <LineItemsTable
                      control={control}
                      register={register}
                      watch={watch}
                      setValue={setValue}
                      errors={errors}
                      taxRates={taxRates}
                      products={mockProducts}
                    />
                  </SectionCard>

                  {/* Summary & Additional Options */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Notes & Terms */}
                    <SectionCard title="Notes & Terms" icon={FileText}>
                      <div className="space-y-4">
                        <div className="space-y-1">
                          <Label className="zf-label-row">Notes to Client</Label>
                          <Textarea
                            {...register("notes")}
                            placeholder="Add any notes for your client (e.g., project address, material specifications, warranty details, cleanup included)..."
                            rows={3}
                            className="rounded-md border-[rgba(15,23,42,0.06)] text-sm resize-none"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="zf-label-row">Terms & Conditions</Label>
                          <Textarea
                            {...register("terms")}
                            placeholder="Payment terms, late fees, etc..."
                            rows={3}
                            className="rounded-md border-[rgba(15,23,42,0.06)] text-sm resize-none"
                          />
                        </div>
                      </div>
                    </SectionCard>

                    {/* Invoice Summary */}
                    <SectionCard title="Invoice Summary" icon={Calculator}>
                      <div className="space-y-4">
                        {/* Discount */}
                        <div className="flex items-center gap-3">
                          <div className="flex-1 space-y-1">
                            <Label className="zf-label-row">Discount</Label>
                            <div className="flex gap-2">
                              <Input
                                type="number"
                                step="0.01"
                                {...register("discount")}
                                placeholder="0.00"
                                className="h-10 rounded-md border-[rgba(15,23,42,0.06)] text-sm"
                              />
                              <Controller
                                name="discountType"
                                control={control}
                                render={({ field }) => (
                                  <Select value={field.value} onValueChange={field.onChange}>
                                    <SelectTrigger className="h-10 w-24 rounded-md border-[rgba(15,23,42,0.06)] text-sm">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent className="rounded-md">
                                      <SelectItem value="fixed" className="rounded-md">$</SelectItem>
                                      <SelectItem value="percentage" className="rounded-md">%</SelectItem>
                                    </SelectContent>
                                  </Select>
                                )}
                              />
                            </div>
                          </div>
                        </div>

                        {/* Totals */}
                        <div className="p-4 bg-white/5 rounded-md space-y-3">
                          <div className="flex justify-between text-sm">
                            <span className="text-muted-foreground">Subtotal</span>
                            <span className="font-medium text-slate-200">{formatCurrency(totals.subtotal)}</span>
                          </div>

                          {totals.discount > 0 && (
                            <div className="flex justify-between text-sm text-red-600">
                              <span>Discount</span>
                              <span>-{formatCurrency(totals.discount)}</span>
                            </div>
                          )}

                          {taxRates.hst > 0 ? (
                            <div className="flex justify-between text-sm">
                              <span className="text-muted-foreground">HST ({taxRates.hst}%)</span>
                              <span className="font-medium text-slate-200">{formatCurrency(totals.hst)}</span>
                            </div>
                          ) : (
                            <>
                              {taxRates.gst > 0 && (
                                <div className="flex justify-between text-sm">
                                  <span className="text-muted-foreground">{taxRates.taxType === "Tax" ? "Tax" : "GST"} ({taxRates.gst}%)</span>
                                  <span className="font-medium text-slate-200">{formatCurrency(totals.gst)}</span>
                                </div>
                              )}
                              {taxRates.pst > 0 && (
                                <div className="flex justify-between text-sm">
                                  <span className="text-muted-foreground">
                                    {clientProvince === "QC" ? "QST" : "PST"} ({taxRates.pst}%)
                                  </span>
                                  <span className="font-medium text-slate-200">{formatCurrency(totals.pst)}</span>
                                </div>
                              )}
                            </>
                          )}

                          <div className="pt-3 border-t border-[rgba(15,23,42,0.06)]">
                            <div className="flex justify-between items-center">
                              <span className="font-bold text-foreground">Total ({watch("currency")})</span>
                              <span className="text-2xl font-bold text-primary">
                                {formatCurrency(totals.total, watch("currency"))}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Amount in Words */}
                        <div className="p-3 bg-primary/5 rounded-md border border-primary/20">
                          <p className="text-xs text-muted-foreground uppercase mb-1">Amount in Words</p>
                          <p className="text-sm text-foreground font-medium italic">
                            {numberToWords(totals.total)}
                          </p>
                        </div>
                      </div>
                    </SectionCard>
                  </div>

                  {!isProjectReviewMode ? (
                    <>
                      {/* Additional Options */}
                      <SectionCard title="Additional Options" icon={Settings}>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          {/* Send Reminder */}
                          <div className="flex items-center justify-between p-4 bg-white/5 rounded-md">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-md bg-warning/10 flex items-center justify-center">
                                <Bell size={18} className="text-warning-ink" />
                              </div>
                              <div>
                                <p className="font-medium text-foreground text-sm">Payment Reminders</p>
                                <p className="text-xs text-muted-foreground">Send automatic reminders before due date</p>
                              </div>
                            </div>
                            <Controller
                              name="sendReminder"
                              control={control}
                              render={({ field }) => (
                                <Checkbox
                                  checked={field.value}
                                  onCheckedChange={field.onChange}
                                  className="border-slate-300 data-[state=checked]:bg-primary data-[state=checked]:border-primary"
                                />
                              )}
                            />
                          </div>

                          {/* Recurring Invoice */}
                          <div className="space-y-3">
                            <div className="flex items-center justify-between p-4 bg-white/5 rounded-md">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-md bg-purple-500/10 flex items-center justify-center">
                                  <Repeat size={18} className="text-purple-500" />
                                </div>
                                <div>
                                  <p className="font-medium text-foreground text-sm">Recurring Invoice</p>
                                  <p className="text-xs text-muted-foreground">Automatically generate this invoice</p>
                                </div>
                              </div>
                              <Controller
                                name="isRecurring"
                                control={control}
                                render={({ field }) => (
                                  <Checkbox
                                    checked={field.value}
                                    onCheckedChange={field.onChange}
                                    className="border-slate-300 data-[state=checked]:bg-primary data-[state=checked]:border-primary"
                                  />
                                )}
                              />
                            </div>

                            {watch("isRecurring") && (
                              <motion.div
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: "auto" }}
                                exit={{ opacity: 0, height: 0 }}
                                className="space-y-1 pl-4"
                              >
                                <Label className="zf-label-row">Frequency</Label>
                                <Controller
                                  name="recurringFrequency"
                                  control={control}
                                  render={({ field }) => (
                                    <Select value={field.value} onValueChange={field.onChange}>
                                      <SelectTrigger className="h-10 rounded-md border-[rgba(15,23,42,0.06)] text-sm">
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent className="rounded-md">
                                        <SelectItem value="weekly" className="rounded-md">Weekly</SelectItem>
                                        <SelectItem value="biweekly" className="rounded-md">Bi-weekly</SelectItem>
                                        <SelectItem value="monthly" className="rounded-md">Monthly</SelectItem>
                                        <SelectItem value="quarterly" className="rounded-md">Quarterly</SelectItem>
                                        <SelectItem value="yearly" className="rounded-md">Yearly</SelectItem>
                                      </SelectContent>
                                    </Select>
                                  )}
                                />
                              </motion.div>
                            )}
                          </div>
                        </div>
                      </SectionCard>

                      {/* Signature Section */}
                      <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="bg-card rounded-md border border-[rgba(15,23,42,0.06)] p-6"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex-1">
                            <h3 className="font-semibold text-foreground mb-1">Digital Signature</h3>
                            <p className="text-xs text-muted-foreground">
                              Add your signature to make this invoice official
                            </p>
                          </div>
                          <div className="w-64">
                            <div className="h-20 border-b-2 border-dashed border-slate-300 mb-2 flex items-end justify-center pb-2">
                              <span className="text-ink-2 text-sm italic">Sign here</span>
                            </div>
                            <p className="text-xs text-muted-foreground text-right">Authorized Signature</p>
                          </div>
                        </div>
                      </motion.div>
                    </>
                  ) : null}

                  {/* Action Buttons (Mobile) */}
                  <div className="flex gap-3 md:hidden">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => navigate(linkedProjectId ? `/projects/${linkedProjectId}` : "/invoice")}
                      className="flex-1 rounded-md"
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      disabled={isSaving || isLoadingLinkedInvoice}
                      className="flex-1 bg-primary hover:bg-primary/90 text-white rounded-md"
                    >
                      {isSaving ? (
                        <Loader2 size={16} className="animate-spin mr-2" />
                      ) : (
                        <Save size={16} className="mr-2" />
                      )}
                      {isProjectReviewMode ? "Save Review" : "Save Invoice"}
                    </Button>
                  </div>
                </div>

                {/* Preview Section */}
                {showPreview && (
                  <motion.div
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 20 }}
                    className="sticky top-24"
                  >
                    <div className="bg-white/5 rounded-md p-4">
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="font-semibold text-foreground">Live Preview</h3>
                        <div className="flex items-center gap-2">
                          <button onClick={handlePrintPreview} className="p-2 rounded-md bg-card text-muted-foreground hover:text-primary">
                            <Printer size={16} />
                          </button>
                          <button onClick={() => void handleDownloadPDF()} className="p-2 rounded-md bg-card text-muted-foreground hover:text-primary">
                            <Download size={16} />
                          </button>
                        </div>
                      </div>
                      <div className="max-h-[calc(100vh-200px)] overflow-y-auto rounded-md">
                          <InvoicePreview
                            data={getValues()}
                            totals={totals}
                            taxRates={taxRates}
                            brandLogoUrl={companyProfile?.logoUrl || workspaceBranding?.logoUrl || null}
                            brandName={companyProfile?.companyName || workspaceBranding?.companyName || getValues().billedBy.businessName}
                          />
                      </div>
                    </div>
                  </motion.div>
                )}
              </div>
            </form>
          </FormProvider>
        </div>
      </main>
      <Dialog open={isNewClientOpen} onOpenChange={(open) => !isCreatingClient && setIsNewClientOpen(open)}>
        <DialogContent className="zf-dialog zf-scope zf-xl p-0 overflow-hidden">
          <div className="zf-split">
            <div className="zf-split-main">
          <div className="zf-header">
            <div className="zf-header-icon">
              <Users size={20} />
            </div>
            <DialogHeader className="zf-header-text">
              <DialogTitle className="zf-header-title">New Client</DialogTitle>
              <DialogDescription className="zf-header-desc">
                Add the client without leaving this invoice. The saved client will be selected automatically.
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="zf-body">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <div className="space-y-5 lg:col-span-2">
                <SectionCard title="Basic Information" icon={Users}>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {renderClientInput("clientName", "Client / Company Name", { required: true, placeholder: "e.g. Maple Leaf Roofing" })}
                    {renderClientSelect("clientType", "Client Type", [
                      { value: "Business", label: "Business" },
                      { value: "Individual", label: "Individual" },
                    ])}
                    {renderClientInput("primaryEmail", "Primary Email", { required: true, type: "email", placeholder: "contact@domain.ca" })}
                    {renderClientInput("phone", "Primary Phone", { required: true, placeholder: "+1 (416) 555-0199" })}
                    {renderClientSelect("status", "Status", [
                      { value: "Active", label: "Active" },
                      { value: "Inactive", label: "Inactive" },
                      { value: "Pending", label: "Pending" },
                    ])}
                    {employeeOptions.length > 0
                      ? renderClientSelect("assignedOwner", "Assigned Owner", employeeOptions, "Select an employee")
                      : renderClientInput("assignedOwner", "Assigned Owner", { placeholder: "Employee ID" })}
                    {renderClientInput("profileImage", "Client Logo / Photo URL", { placeholder: "https://..." })}
                  </div>
                </SectionCard>

                <SectionCard title="Billing Address" icon={MapPin}>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="space-y-1.5 md:col-span-2">
                      <Label className="zf-label-row">Street Address</Label>
                      <AddressAutocompleteInput
                        value={newClientForm.billingAddressLine1}
                        onValueChange={(value) => updateNewClientField("billingAddressLine1", value)}
                        onSelectAddress={(details) => {
                          setNewClientForm((prev) => ({
                            ...prev,
                            billingAddressLine1: details.addressLine1 || details.formattedAddress || prev.billingAddressLine1,
                            city: details.city || prev.city,
                            state: getProvinceCode(details.state || prev.state),
                            pincode: details.postalCode || prev.pincode,
                            country: details.country || prev.country || "Canada",
                          }));
                        }}
                        placeholder="123 King St W"
                        className="h-10 rounded-md border-[rgba(15,23,42,0.06)] text-sm"
                      />
                    </div>
                    {renderClientInput("billingAddressLine2", "Suite / Unit", { placeholder: "Suite 100" })}
                    {renderClientInput("city", "City", { placeholder: "Toronto" })}
                    {renderClientSelect("state", "Province / Territory", provinceOptions)}
                    {renderClientInput("pincode", "Postal Code", { placeholder: "M5V 2T6" })}
                    {renderClientInput("country", "Country", { placeholder: "Canada" })}
                  </div>
                </SectionCard>

                <SectionCard title="Business & Tax Details" icon={FileText}>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {renderClientInput("gstNumber", "GST/HST Number", { placeholder: "12345 6789 RT0001" })}
                    {renderClientInput("pstNumber", "PST/QST Number", { placeholder: "If applicable" })}
                    {renderClientSelect("businessType", "Business Structure", businessTypeOptions.map((value) => ({ value, label: value })), "Select Type")}
                    {renderClientInput("companyRegistrationNo", "Corp Registration No.", { placeholder: "123456-7" })}
                    {renderClientInput("taxCategory", "Tax Category", { placeholder: "Standard" })}
                  </div>
                </SectionCard>

                <SectionCard title="Internal Notes" icon={FileText}>
                  <Textarea
                    value={newClientForm.notes}
                    onChange={(event) => updateNewClientField("notes", event.target.value)}
                    placeholder="Internal notes about this client..."
                    className="min-h-[110px] rounded-md border-[rgba(15,23,42,0.06)] text-sm"
                  />
                </SectionCard>
              </div>

              <div className="space-y-5">
                <SectionCard title="Primary Contact" icon={User}>
                  <div className="space-y-4">
                    {renderClientInput("primaryContactName", "Contact Name", { placeholder: "Jane Doe" })}
                    {renderClientInput("primaryContactDesignation", "Position", { placeholder: "Owner" })}
                    {renderClientInput("primaryContactPhone", "Direct Phone", { placeholder: "+1 (555) 123-4567" })}
                    {renderClientInput("secondaryPhone", "Secondary Phone", { placeholder: "+1 (555) 123-4567" })}
                    {renderClientInput("spouseCoOwnerName", "Spouse / Co-owner Name", { placeholder: "John Smith" })}
                  </div>
                </SectionCard>

                <SectionCard title="Financial Settings" icon={CreditCard}>
                  <div className="space-y-4">
                    {renderClientInput("creditLimit", "Credit Limit ($)", { type: "number", placeholder: "0.00" })}
                    {renderClientSelect("paymentTermsDays", "Payment Terms", [
                      { value: "0", label: "Due on Receipt" },
                      { value: "15", label: "Net 15" },
                      { value: "30", label: "Net 30" },
                      { value: "45", label: "Net 45" },
                      { value: "60", label: "Net 60" },
                    ])}
                    {renderClientSelect("currency", "Currency", currencyOptions.map((option) => ({ value: option.value, label: option.label })))}
                    {renderClientInput("priceTier", "Price Tier", { placeholder: "Standard" })}
                  </div>
                </SectionCard>

                <SectionCard title="Property & Service" icon={Home}>
                  <div className="space-y-4">
                    {renderClientSelect("propertyType", "Property Type", [
                      { value: "Residential", label: "Residential" },
                      { value: "Commercial", label: "Commercial" },
                      { value: "Multi-Family", label: "Multi-Family" },
                    ], "Select Type")}
                    {renderClientSelect("numberOfStories", "Number of Stories", [
                      { value: "1", label: "1 Story" },
                      { value: "2", label: "2 Stories" },
                      { value: "3+", label: "3+ Stories" },
                    ], "Select")}
                    {renderClientSelect("serviceType", "Service Type", [
                      { value: "Roof Replacement", label: "Roof Replacement" },
                      { value: "Roof Repair", label: "Roof Repair" },
                      { value: "Storm/Hail Damage", label: "Storm/Hail Damage" },
                      { value: "Inspection", label: "Inspection" },
                      { value: "Maintenance", label: "Maintenance" },
                      { value: "Gutter Work", label: "Gutter Work" },
                      { value: "Siding", label: "Siding" },
                      { value: "Other", label: "Other" },
                    ], "Select Service")}
                    {renderClientSelect("preferredContactMethod", "Preferred Contact Method", [
                      { value: "Phone Call", label: "Phone Call" },
                      { value: "Text", label: "Text" },
                      { value: "Email", label: "Email" },
                    ], "Select")}
                    {renderClientSelect("bestTimeToContact", "Best Time to Contact", [
                      { value: "Morning", label: "Morning" },
                      { value: "Afternoon", label: "Afternoon" },
                      { value: "Evening", label: "Evening" },
                      { value: "Anytime", label: "Anytime" },
                    ], "Select")}
                  </div>
                </SectionCard>

                <SectionCard title="Roof & Insurance" icon={Shield}>
                  <div className="space-y-4">
                    {renderClientSelect("currentRoofMaterial", "Current Roof Material", [
                      { value: "Asphalt Shingles", label: "Asphalt Shingles" },
                      { value: "Metal", label: "Metal" },
                      { value: "Tile", label: "Tile" },
                      { value: "Flat/TPO", label: "Flat/TPO" },
                      { value: "Wood Shake", label: "Wood Shake" },
                      { value: "Slate", label: "Slate" },
                      { value: "Unknown", label: "Unknown" },
                    ], "Select Material")}
                    {renderClientSelect("roofAge", "Roof Age", [
                      { value: "0-5 years", label: "0-5 years" },
                      { value: "5-10 years", label: "5-10 years" },
                      { value: "10-15 years", label: "10-15 years" },
                      { value: "15-20 years", label: "15-20 years" },
                      { value: "20+ years", label: "20+ years" },
                      { value: "Unknown", label: "Unknown" },
                    ], "Select Age")}
                    {renderClientInput("insuranceCompanyName", "Insurance Company Name", { placeholder: "Insurance provider" })}
                    {renderClientSelect("isInsuranceClaim", "Insurance Claim?", [
                      { value: "Yes", label: "Yes" },
                      { value: "No", label: "No" },
                      { value: "Not Sure", label: "Not Sure" },
                    ], "Select")}
                    {renderClientSelect("isHomeowner", "Homeowner?", [
                      { value: "Yes", label: "Yes" },
                      { value: "No", label: "No" },
                      { value: "Tenant", label: "Tenant" },
                    ], "Select")}
                    {renderClientSelect("isHOA", "HOA?", [
                      { value: "Yes", label: "Yes" },
                      { value: "No", label: "No" },
                      { value: "Not Sure", label: "Not Sure" },
                    ], "Select")}
                    <Textarea
                      value={newClientForm.hoaRestrictions}
                      onChange={(event) => updateNewClientField("hoaRestrictions", event.target.value)}
                      placeholder="Any HOA restrictions or requirements..."
                      className="min-h-[72px] rounded-md border-[rgba(15,23,42,0.06)] text-sm"
                    />
                  </div>
                </SectionCard>

                <SectionCard title="Categorization" icon={Tag}>
                  <div className="space-y-4">
                    {renderClientSelect("leadSource", "Lead Source", leadSourceOptions.map((value) => ({ value, label: value })), "Select Source")}
                    {renderClientSelect("clientCategory", "Client Category", [
                      { value: "VIP", label: "VIP" },
                      { value: "Regular", label: "Regular" },
                      { value: "New", label: "New" },
                    ])}
                    {renderClientInput("tags", "Tags", { placeholder: "e.g. Roofing, VIP" })}
                  </div>
                </SectionCard>
              </div>
            </div>
          </div>

          <DialogFooter className="zf-footer">
            <Button type="button" variant="outline" className="zf-btn zf-btn-secondary rounded-md" onClick={() => setIsNewClientOpen(false)} disabled={isCreatingClient}>
              Cancel
            </Button>
            <Button type="button" className="zf-btn zf-btn-primary rounded-md" onClick={handleCreateClientFromInvoice} disabled={isCreatingClient}>
              {isCreatingClient ? <Loader2 size={16} className="mr-2 animate-spin" /> : <Save size={16} className="mr-2" />}
              Save Client
            </Button>
          </DialogFooter>
            </div>
            <aside className="zf-illus-panel">
              <FormIllustration variant="client" size={220} />
              <div className="zf-illus-caption">
                <strong>Bill the right people</strong>
                <span>Create clients on the fly and keep invoicing flowing.</span>
              </div>
            </aside>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CreateInvoicePage;
