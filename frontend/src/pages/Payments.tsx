import { useCallback, useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import {
  ArrowRight,
  BarChart3,
  Banknote,
  Building2,
  CalendarCheck2,
  CalendarDays,
  Check,
  CheckCircle2,
  CloudUpload,
  Copy,
  CreditCard,
  Eye,
  FileText,
  Hash,
  Landmark,
  Loader2,
  Mail,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Receipt,
  Save,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Wallet,
  WalletCards,
} from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormIllustration } from "@/components/forms/FormIllustration";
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useCanPerformAction } from "@/hooks/usePermissionAccess";
import { cn } from "@/lib/utils";
import { getAllInvoices } from "@/services/invoiceService";
import {
  createPayment,
  deletePayment,
  getPayment,
  getPayments,
  type PaymentMethod,
  type PaymentPayload,
  type PaymentRecord,
  updatePayment,
} from "@/features/payments/services/payment-service";
import { BLOCKED_MESSAGE, isDemoPath } from "@/features/demo/DemoContext";

type PaymentActivity = PaymentRecord & { status?: string | null };

type InvoiceOption = {
  id: string;
  invoiceNumber?: string;
  total?: number;
  amountPaid?: number;
  amountDue?: number;
  currency?: string;
  status?: string;
  client?: { clientName?: string; companyName?: string | null; primaryEmail?: string | null };
  clientName?: string;
};

const methods: Array<{ value: PaymentMethod; label: string }> = [
  { value: "BANK_TRANSFER", label: "Bank Transfer" },
  { value: "E_TRANSFER", label: "E-Transfer" },
  { value: "CASH", label: "Cash" },
  { value: "CREDIT_CARD", label: "Credit Card" },
  { value: "DEBIT_CARD", label: "Debit Card" },
  { value: "CHECK", label: "Check" },
  { value: "STRIPE", label: "Stripe" },
  { value: "PAYPAL", label: "PayPal" },
  { value: "OTHER", label: "Other" },
];

const methodLabel = (value: string) =>
  methods.find((method) => method.value === value)?.label || value.replaceAll("_", " ");

const currency = (amount: number, code = "CAD") =>
  new Intl.NumberFormat("en-CA", { style: "currency", currency: code }).format(amount || 0);

const apiError = (error: any) =>
  error?.response?.data?.message || error?.message || "Something went wrong.";

const toDateInput = (value?: string) =>
  value ? format(new Date(value), "yyyy-MM-dd") : format(new Date(), "yyyy-MM-dd");

function PaymentForm({
  open,
  payment,
  invoices,
  onClose,
  onSaved,
}: {
  open: boolean;
  payment: PaymentRecord | null;
  invoices: InvoiceOption[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { toast } = useToast();
  const [invoiceId, setInvoiceId] = useState("");
  const [amount, setAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("BANK_TRANSFER");
  const [paymentDate, setPaymentDate] = useState(toDateInput());
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const selectedInvoice = invoices.find((invoice) => invoice.id === invoiceId);
  const outstanding = Number(
    selectedInvoice?.amountDue
    ?? Math.max(Number(selectedInvoice?.total || 0) - Number(selectedInvoice?.amountPaid || 0), 0),
  );

  useEffect(() => {
    if (!open) return;
    setInvoiceId(payment?.invoice?.id || invoices[0]?.id || "");
    setAmount(payment ? String(payment.amount) : "");
    setPaymentMethod(payment?.paymentMethod || "BANK_TRANSFER");
    setPaymentDate(toDateInput(payment?.paymentDate));
    setReference(payment?.reference || "");
    setNotes(payment?.notes || "");
  }, [open, payment, invoices]);

  const save = async () => {
    const numericAmount = Number(amount);
    if (!payment && !invoiceId) {
      toast({ title: "Select an invoice", description: "A payment must be applied to an invoice.", variant: "destructive" });
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      toast({ title: "Enter a valid amount", variant: "destructive" });
      return;
    }

    setSaving(true);
    try {
      const payload: PaymentPayload = {
        invoiceId,
        amount: numericAmount,
        paymentMethod,
        paymentDate: new Date(`${paymentDate}T12:00:00`).toISOString(),
        reference: reference.trim() || null,
        notes: notes.trim() || null,
      };
      if (payment) await updatePayment(payment.id, payload);
      else await createPayment(payload);
      toast({ title: payment ? "Payment updated" : "Payment recorded" });
      onSaved();
      onClose();
    } catch (error) {
      toast({ title: "Unable to save payment", description: apiError(error), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="zf-dialog zf-scope zf-lg p-0 overflow-hidden">
        <div className="zf-split">
          <div className="zf-split-main">
        <div className="zf-header">
          <div className="zf-header-icon">
            <Wallet size={20} />
          </div>
          <DialogHeader className="zf-header-text">
            <DialogTitle className="zf-header-title">{payment ? "Edit Payment" : "Record Payment"}</DialogTitle>
            <DialogDescription className="zf-header-desc">
              {payment ? "Update the transaction details and invoice balance." : "Apply a received payment to an outstanding invoice."}
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="zf-body grid gap-5 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label className="zf-label-row"><FileText size={14} /> Invoice</Label>
            {payment ? (
              <div className="flex min-h-11 items-center justify-between rounded-md border bg-slate-50 px-3 text-sm">
                <span>{payment.invoice?.invoiceNumber || "Standalone payment"}</span>
                <span className="text-slate-500">{payment.client.clientName}</span>
              </div>
            ) : (
              <Select value={invoiceId} onValueChange={(value) => { setInvoiceId(value); setAmount(""); }}>
                <SelectTrigger><SelectValue placeholder="Select an outstanding invoice" /></SelectTrigger>
                <SelectContent>
                  {invoices.map((invoice) => (
                    <SelectItem key={invoice.id} value={invoice.id}>
                      {invoice.invoiceNumber} · {invoice.client?.clientName || invoice.clientName || "Client"} · {currency(Number(invoice.amountDue || 0), invoice.currency)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          {!payment && selectedInvoice && (
            <div className="sm:col-span-2 flex items-center justify-between rounded-md border border-cyan-100 bg-cyan-50 px-4 py-3 text-sm">
              <span className="text-slate-600">Outstanding balance</span>
              <button type="button" className="font-semibold text-cyan-800" onClick={() => setAmount(String(outstanding))}>
                {currency(outstanding, selectedInvoice.currency)} · Use full amount
              </button>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="payment-amount" className="zf-label-row"><Banknote size={14} /> Amount *</Label>
            <Input id="payment-amount" type="number" min="0.01" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} />
          </div>
          <div className="space-y-2">
            <Label className="zf-label-row"><CreditCard size={14} /> Method *</Label>
            <Select value={paymentMethod} onValueChange={(value) => setPaymentMethod(value as PaymentMethod)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {methods.map((method) => <SelectItem key={method.value} value={method.value}>{method.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="payment-date" className="zf-label-row"><CalendarDays size={14} /> Payment Date *</Label>
            <Input id="payment-date" type="date" value={paymentDate} onChange={(event) => setPaymentDate(event.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="payment-reference" className="zf-label-row"><Hash size={14} /> Reference</Label>
            <Input id="payment-reference" value={reference} onChange={(event) => setReference(event.target.value)} placeholder="Transaction or check number" />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="payment-notes" className="zf-label-row"><FileText size={14} /> Notes</Label>
            <Textarea id="payment-notes" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Optional internal notes" rows={3} />
          </div>
        </div>

        <DialogFooter className="zf-footer">
          <Button variant="outline" className="zf-btn zf-btn-secondary" onClick={onClose}>Cancel</Button>
          <Button className="zf-btn zf-btn-primary" onClick={save} disabled={saving || (!payment && invoices.length === 0)}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {payment ? "Save Changes" : "Record Payment"}
          </Button>
        </DialogFooter>
          </div>
          <aside className="zf-illus-panel">
            <FormIllustration variant="payment" size={210} />
            <div className="zf-illus-caption">
              <strong>Get paid faster</strong>
              <span>Every payment logged keeps cash flow crystal clear.</span>
            </div>
          </aside>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PaymentHeroArt() {
  return (
    <svg viewBox="0 0 140 90" className="cp-hero-svg" aria-hidden="true">
      <defs><linearGradient id="payment-card-gradient" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#6c5ce7" /><stop offset="100%" stopColor="#a78bfa" /></linearGradient></defs>
      <rect x="55" y="8" width="56" height="70" rx="6" fill="#fff" stroke="#c4b5fd" strokeWidth="2" /><text x="83" y="28" fontSize="14" fill="#6c5ce7" fontWeight="700" textAnchor="middle">$</text>
      <path d="M65 38h36M65 48h36M65 58h25" stroke="#e0d7fe" strokeWidth="2" />
      <rect x="14" y="18" width="78" height="52" rx="8" fill="url(#payment-card-gradient)" /><rect x="24" y="34" width="14" height="10" rx="2" fill="#c4b5fd" opacity=".7" /><text x="31" y="42" fontSize="7" fill="#fff" fontWeight="600" textAnchor="middle">1234</text><text x="31" y="58" fontSize="6" fill="#fff">5678 9012 3456</text>
      <circle cx="107" cy="62" r="14" fill="#28c76f" /><path d="m101 62 4 4 8-10" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" /><ellipse cx="112" cy="74" rx="10" ry="5" fill="#ffb86c" /><ellipse cx="122" cy="72" rx="10" ry="5" fill="#ff9f43" /><ellipse cx="117" cy="78" rx="10" ry="5" fill="#ffd699" />
    </svg>
  );
}

function PaymentDocumentArt() {
  return (
    <svg viewBox="0 0 80 70" aria-hidden="true"><rect x="10" y="8" width="46" height="54" rx="5" fill="#fff" stroke="#c4b5fd" strokeWidth="2" /><text x="33" y="28" fontSize="14" fill="#6c5ce7" fontWeight="700" textAnchor="middle">$</text><path d="M18 36h30M18 44h30M18 52h20" stroke="#e0d7fe" strokeWidth="2" /><rect x="44" y="32" width="28" height="34" rx="5" fill="#6c5ce7" /><rect x="50" y="40" width="16" height="4" rx="1" fill="#a78bfa" /><rect x="50" y="48" width="10" height="4" rx="1" fill="#fff" opacity=".9" /><rect x="50" y="56" width="12" height="4" rx="1" fill="#28c76f" /></svg>
  );
}

function PaymentCreateWorkspace({
  invoices,
  payments,
  demoMode,
  canCreate,
  onRecorded,
  onShowHistory,
}: {
  invoices: InvoiceOption[];
  payments: PaymentActivity[];
  demoMode: boolean;
  canCreate: boolean;
  onRecorded: () => void;
  onShowHistory: () => void;
}) {
  const { toast } = useToast();
  const [invoiceId, setInvoiceId] = useState("");
  const [paymentDate, setPaymentDate] = useState(toDateInput());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CREDIT_CARD");
  const [reference, setReference] = useState("");
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const selectedInvoice = invoices.find(invoice => invoice.id === invoiceId) || invoices[0];
  const selectedInvoiceId = selectedInvoice?.id;
  const outstanding = Number(selectedInvoice?.amountDue ?? Math.max(Number(selectedInvoice?.total || 0) - Number(selectedInvoice?.amountPaid || 0), 0));
  const numericAmount = Number(String(amount).replaceAll(",", "")) || 0;
  const remaining = Math.max(outstanding - numericAmount, 0);
  const selectedClient = selectedInvoice?.client?.clientName || selectedInvoice?.clientName || "Select a client";
  const selectedEmail = selectedInvoice?.client?.primaryEmail || "No email on file";

  useEffect(() => {
    if (!invoiceId && invoices[0]) setInvoiceId(invoices[0].id);
  }, [invoiceId, invoices]);

  useEffect(() => {
    setAmount(selectedInvoiceId ? String(outstanding) : "");
  }, [outstanding, selectedInvoiceId]);

  const saveDraft = () => {
    sessionStorage.setItem("zodo-payment-draft", JSON.stringify({ invoiceId: selectedInvoice?.id, paymentDate, paymentMethod, reference, amount, notes }));
    toast({ title: "Draft saved", description: "Payment details are saved in this browser session." });
  };

  const recordPayment = async () => {
    if (demoMode) {
      toast({ title: "Payment disabled", description: BLOCKED_MESSAGE, variant: "destructive" });
      return;
    }
    if (!canCreate) {
      toast({ title: "Permission denied", description: "You do not have permission to record payments.", variant: "destructive" });
      return;
    }
    if (!selectedInvoice?.id) {
      toast({ title: "Select an invoice", description: "A payment must be applied to an invoice.", variant: "destructive" });
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      toast({ title: "Enter a valid amount", variant: "destructive" });
      return;
    }

    setSaving(true);
    try {
      await createPayment({
        invoiceId: selectedInvoice.id,
        amount: numericAmount,
        paymentMethod,
        paymentDate: new Date(`${paymentDate}T12:00:00`).toISOString(),
        reference: reference.trim() || null,
        notes: notes.trim() || null,
      });
      toast({
        title: "Payment recorded",
        description: "The invoice balance was updated.",
      });
      onRecorded();
    } catch (error) {
      toast({ title: "Unable to save payment", description: apiError(error), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const paymentMethods: Array<{ value: PaymentMethod; label: string; icon: typeof CreditCard }> = [
    { value: "CREDIT_CARD", label: "Credit Card", icon: CreditCard },
    { value: "BANK_TRANSFER", label: "Bank Transfer", icon: Building2 },
    { value: "E_TRANSFER", label: "E-Transfer", icon: Landmark },
    { value: "OTHER", label: "Other", icon: MoreHorizontal },
  ];

  return (
    <div className="cp-page" data-testid="payment-create-workspace">
      <section className="cp-hero">
        <div className="cp-hero-copy"><div className="cp-hero-art"><PaymentHeroArt /></div><div><h1 className="cp-title">Create <span>Payment</span></h1><p className="cp-subtitle">Record a new payment and update invoice balance</p></div></div>
        <div className="cp-hero-actions">
          <button type="button" className="cp-btn-ghost" onClick={saveDraft}><Save size={15} /> Save Draft</button>
          <button type="button" className="cp-btn-primary" data-testid="demo-block-payment" disabled={saving} onClick={() => void recordPayment()}><Wallet size={15} /> Record Payment</button>
          <button type="button" className="cp-btn-gradient" data-testid="demo-block-payment-receipt" disabled title="Email receipt delivery is unavailable"><Send size={15} /> Email Receipt Unavailable</button>
        </div>
      </section>

      <div className="cp-workspace">
        <div className="cp-form-col">
          <article className="cp-form-card">
            <header className="cp-section-head"><span className="cp-step">1</span><div><h2>Payment Information</h2><p>Enter payment details</p></div></header>
            <div className="cp-field-grid">
              <label className="cp-field"><span>Invoice <em>*</em></span><span className="cp-control"><FileText size={14} /><select value={selectedInvoice?.id || ""} onChange={event => { setInvoiceId(event.target.value); setAmount(""); }}>{invoices.length === 0 && <option value="">No outstanding invoices</option>}{invoices.map(invoice => <option key={invoice.id} value={invoice.id}>{invoice.invoiceNumber} - {invoice.client?.clientName || invoice.clientName || "Client"}</option>)}</select></span></label>
              <label className="cp-field"><span>Payment Date <em>*</em></span><span className="cp-control"><CalendarDays size={14} /><input type="date" value={paymentDate} onChange={event => setPaymentDate(event.target.value)} /></span></label>
              <div className="cp-field cp-field-wide"><span>Payment Method <em>*</em></span><div className="cp-method-options" role="group" aria-label="Payment method">{paymentMethods.map(method => <button type="button" key={method.value} className={cn("cp-method-card", paymentMethod === method.value && "selected")} onClick={() => setPaymentMethod(method.value)}><method.icon size={15} />{method.label}</button>)}</div></div>
              <label className="cp-field"><span>Reference / Transaction ID</span><span className="cp-control"><Hash size={14} /><input value={reference} onChange={event => setReference(event.target.value)} /><button type="button" className="cp-copy" aria-label="Copy reference" disabled={!reference} onClick={async () => { try { if (!navigator.clipboard) throw new Error("Clipboard unavailable"); await navigator.clipboard.writeText(reference); toast({ title: "Reference copied" }); } catch { toast({ title: "Unable to copy reference", variant: "destructive" }); } }}><Copy size={14} /></button></span></label>
              <label className="cp-field"><span>Payment Amount <em>*</em></span><span className="cp-control cp-amount-control"><span className="cp-currency-symbol">$</span><input inputMode="decimal" value={amount} onChange={event => setAmount(event.target.value)} /><span className="cp-currency">{selectedInvoice?.currency || "CAD"}</span></span></label>
            </div>
            <div className="cp-two-col">
              <label className="cp-field cp-notes"><span>Notes (Optional)</span><span className="cp-textarea-wrap"><textarea value={notes} onChange={event => setNotes(event.target.value)} placeholder="Add a note about this payment..." /><div className="cp-notes-art"><FileText /></div></span></label>
              <div className="cp-field cp-attachments"><span>Attachments</span><div className="cp-upload" aria-disabled="true"><CloudUpload size={34} /><p>Payment attachments unavailable</p><button type="button" className="cp-browse" disabled>Upload Unavailable</button></div></div>
            </div>
          </article>

          <article className="cp-form-card">
            <header className="cp-section-head"><span className="cp-step">2</span><div><h2>Apply Payment</h2><p>Choose how this payment should be applied</p></div></header>
            <div className="cp-apply-options">
              <div className="cp-apply-card selected"><span className="cp-apply-check"><Check size={11} /></span><span className="cp-apply-body"><strong>Apply to Invoice Balance</strong><p>Apply this payment to the outstanding balance.</p><span className="cp-apply-balance"><span>Remaining Balance</span><strong>{currency(outstanding, selectedInvoice?.currency)}</strong></span></span></div>
              <button type="button" className="cp-apply-card" disabled><span className="cp-apply-body"><strong>Custom Allocation Unavailable</strong></span></button>
            </div>
            <div className="cp-info-banner"><CheckCircle2 size={17} /><p>This payment will be applied to invoice <strong>{selectedInvoice?.invoiceNumber || "Select an invoice"}</strong>. The remaining balance will be updated automatically.</p><div className="cp-banner-art"><PaymentDocumentArt /></div></div>
          </article>

          <article className="cp-form-card">
            <header className="cp-section-head"><span className="cp-step">3</span><div><h2>Receipt &amp; Communication</h2><p>Choose how to prepare the receipt</p></div></header>
            <div className="cp-receipt-options">
              <button type="button" className="cp-receipt-card" disabled><span className="cp-receipt-body"><strong>Email Receipts Unavailable</strong><span className="cp-receipt-email"><span>Email:</span><span className="cp-email-chip">{selectedEmail}</span></span></span></button>
              <button type="button" className="cp-receipt-card" disabled><span className="cp-receipt-body"><strong>PDF Receipts Unavailable</strong></span></button>
            </div>
          </article>
        </div>

        <aside className="cp-aside">
          <article className="cp-summary-card">
            <div className="cp-summary-head"><h3><Receipt size={16} /> Payment Summary</h3><div className="cp-summary-art"><PaymentDocumentArt /></div></div>
            <dl className="cp-summary-list"><div><dt>Invoice Number</dt><dd>{selectedInvoice?.invoiceNumber || "-"}</dd></div><div><dt>Client</dt><dd>{selectedClient}</dd></div><div><dt>Invoice Balance</dt><dd className="cp-balance-due">{currency(outstanding, selectedInvoice?.currency)}</dd></div><div><dt>Payment Amount</dt><dd className="cp-balance-pay">{currency(numericAmount, selectedInvoice?.currency)}</dd></div></dl>
            <div className="cp-summary-divider" /><div className="cp-summary-total"><span>Remaining Balance</span><strong>{currency(remaining, selectedInvoice?.currency)}</strong></div>
            {numericAmount > 0 && remaining === 0 && <div className="cp-success-notice"><CheckCircle2 size={20} /><div><strong>This payment will fully pay the invoice.</strong><p>No outstanding balance remaining.</p></div></div>}
          </article>
          <article className="cp-summary-card">
            <div className="cp-recent-head"><h3><CreditCard size={16} /> Recent Payments</h3><button type="button" className="cp-view-all" onClick={onShowHistory}>View All</button></div>
            <div className="cp-recent-list">{payments.slice(0, 3).map(payment => {
              // Recorded backend payments omit status; explicit pending states must not imply receipt.
              const status = payment.status?.trim().toLowerCase() || "completed";
              const received = status === "completed" || status === "paid";
              const statusText = status.replace(/_/g, " ");
              const statusLabel = received ? "Paid" : statusText.replace(/\b\w/g, letter => letter.toUpperCase());
              const StatusIcon = received ? CalendarCheck2 : Receipt;
              return (
                <button type="button" className="cp-recent-item" key={payment.id} onClick={onShowHistory}>
                  <span className="cp-recent-icon" style={received ? undefined : { backgroundColor: "hsl(var(--soft-2))", color: "hsl(var(--ink-2))" }}><StatusIcon size={16} /></span>
                  <span className="cp-recent-info"><span className="cp-recent-title"><strong>{payment.invoice?.invoiceNumber || "Payment"}</strong><span>{received ? "Payment received" : `Payment ${statusText}`}</span></span><small>{format(new Date(payment.paymentDate), "MMM dd, yyyy")}</small></span>
                  <span className="cp-recent-meta"><strong>{currency(payment.amount, payment.invoice?.currency)}</strong><span className={cn("cp-status", received ? "paid" : "bg-slate-100 text-slate-600")}>{statusLabel}</span></span>
                </button>
              );
            })}</div>
          </article>
          <article className="cp-help-card"><div className="cp-help-copy"><h3>Need Help?</h3><p>We're here to help you record payments.</p><button type="button" className="cp-help-btn" onClick={() => window.location.assign(`${demoMode ? "/demo" : ""}/support/faq`)}>Contact Support <ArrowRight size={13} /></button></div><div className="cp-help-art"><WalletCards /></div></article>
        </aside>
      </div>

      <section className="cp-features">
        {[{ icon: ShieldCheck, title: "Secure & Trusted", copy: "Permission-protected payment records" }, { icon: RefreshCw, title: "Automated Updates", copy: "Balances and status update automatically" }, { icon: FileText, title: "Accurate Records", copy: "Every payment remains traceable" }, { icon: BarChart3, title: "Smart Analytics", copy: "Track payments in reports" }].map(feature => <article className="cp-feature-card" key={feature.title}><span className="cp-feature-icon"><feature.icon size={18} /></span><span><strong>{feature.title}</strong><small>{feature.copy}</small></span></article>)}
      </section>
    </div>
  );
}

export default function PaymentsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  const productionCanCreate = useCanPerformAction("invoices", "mark-paid");
  const canUpdate = useCanPerformAction("invoices", "update");
  const canDelete = useCanPerformAction("invoices", "delete");
  const demoMode = isDemoPath(location.pathname);
  const canCreate = demoMode || productionCanCreate;
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [invoices, setInvoices] = useState<InvoiceOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [method, setMethod] = useState("all");
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({ total: 0, totalPages: 0, totalAmount: 0 });
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<PaymentRecord | null>(null);
  const [viewing, setViewing] = useState<PaymentRecord | null>(null);
  const [deleting, setDeleting] = useState<PaymentRecord | null>(null);
  const [deletingNow, setDeletingNow] = useState(false);
  const [viewMode, setViewMode] = useState<"create" | "history">("create");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await getPayments({
        page,
        limit: 20,
        search: search.trim() || undefined,
        paymentMethod: method === "all" ? undefined : method,
      });
      setPayments(result.data);
      setMeta({
        total: result.meta.total || 0,
        totalPages: result.meta.totalPages || 0,
        totalAmount: result.meta.totalAmount || 0,
      });
    } catch (error) {
      toast({ title: "Unable to load payments", description: apiError(error), variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [method, page, search, toast]);

  const loadInvoices = useCallback(async () => {
    try {
      const records = await getAllInvoices();
      setInvoices(
        (records as InvoiceOption[]).filter((invoice) => {
          const due = Number(invoice.amountDue ?? (Number(invoice.total || 0) - Number(invoice.amountPaid || 0)));
          return due > 0 && invoice.status !== "CANCELLED";
        }),
      );
    } catch {
      setInvoices([]);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(load, 250);
    return () => window.clearTimeout(timer);
  }, [load]);

  useEffect(() => { void loadInvoices(); }, [loadInvoices]);

  const thisMonth = useMemo(() => payments.reduce((sum, payment) => {
    const date = new Date(payment.paymentDate);
    const now = new Date();
    return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear()
      ? sum + payment.amount
      : sum;
  }, 0), [payments]);

  const openEdit = async (payment: PaymentRecord) => {
    try {
      setEditing(await getPayment(payment.id));
      setFormOpen(true);
    } catch (error) {
      toast({ title: "Unable to open payment", description: apiError(error), variant: "destructive" });
    }
  };

  const remove = async () => {
    if (!deleting) return;
    setDeletingNow(true);
    try {
      await deletePayment(deleting.id);
      toast({ title: "Payment deleted", description: "The linked invoice balance was recalculated." });
      setDeleting(null);
      await Promise.all([load(), loadInvoices()]);
    } catch (error) {
      toast({ title: "Unable to delete payment", description: apiError(error), variant: "destructive" });
    } finally {
      setDeletingNow(false);
    }
  };

  return (
    <div className="payment-reference-page min-h-full bg-soft p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-[1500px] space-y-6">
        {viewMode === "create" ? (
          <PaymentCreateWorkspace
            invoices={invoices}
            payments={payments}
            demoMode={demoMode}
            canCreate={canCreate}
            onRecorded={() => { void Promise.all([load(), loadInvoices()]); }}
            onShowHistory={() => setViewMode("history")}
          />
        ) : (
        <>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-foreground sm:text-3xl">Payment History</h1>
            <p className="mt-1 text-sm text-muted-foreground">Record, review, update, and reconcile customer payments.</p>
          </div>
          {canCreate && (
            <Button
              onClick={() => setViewMode("create")}
              className="w-full sm:w-auto"
            >
              <Plus className="mr-2 h-4 w-4" /> Create Payment
            </Button>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          {[
            { label: "Filtered Payments", value: String(meta.total), icon: Receipt },
            { label: "Filtered Volume", value: currency(meta.totalAmount), icon: WalletCards },
            { label: "Visible This Month", value: currency(thisMonth), icon: Banknote },
          ].map((item) => (
            <div key={item.label} className="rounded-md border border-black/5 bg-card p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">{item.label}</p>
                  <p className="mt-2 text-2xl font-semibold text-foreground">{item.value}</p>
                </div>
                <div className="rounded-md bg-cyan-50 p-3 text-cyan-700"><item.icon className="h-5 w-5" /></div>
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-md border border-black/5 bg-card shadow-sm">
          <div className="flex flex-col gap-3 border-b border-black/5 p-4 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => { setSearch(event.target.value); setPage(1); }}
                className="pl-9"
                placeholder="Search client, invoice, reference, or notes"
              />
            </div>
            <Select value={method} onValueChange={(value) => { setMethod(value); setPage(1); }}>
              <SelectTrigger className="w-full sm:w-52"><SelectValue placeholder="All methods" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All methods</SelectItem>
                {methods.map((entry) => <SelectItem key={entry.value} value={entry.value}>{entry.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Client</TableHead>
                  <TableHead>Invoice</TableHead>
                  <TableHead>Method</TableHead>
                  <TableHead>Reference</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="w-12" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={7} className="h-44 text-center"><Loader2 className="mx-auto h-6 w-6 animate-spin text-cyan-700" /></TableCell></TableRow>
                ) : payments.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-52 text-center">
                      <CreditCard className="mx-auto mb-3 h-9 w-9 text-faint" />
                      <p className="font-medium text-ink-2">No payments found</p>
                      <p className="mt-1 text-sm text-muted-foreground">Record a payment or adjust the current filters.</p>
                    </TableCell>
                  </TableRow>
                ) : payments.map((payment) => (
                  <TableRow key={payment.id} className="cursor-pointer" onClick={() => setViewing(payment)}>
                    <TableCell className="whitespace-nowrap">{format(new Date(payment.paymentDate), "MMM d, yyyy")}</TableCell>
                    <TableCell>
                      <p className="font-medium text-foreground">{payment.client.clientName}</p>
                      <p className="text-xs text-muted-foreground">{payment.client.companyName || payment.client.primaryEmail || ""}</p>
                    </TableCell>
                    <TableCell>
                      {payment.invoice ? (
                        <button className="font-medium text-cyan-700 hover:underline" onClick={(event) => { event.stopPropagation(); navigate(`/invoice/${payment.invoice!.id}`); }}>
                          {payment.invoice.invoiceNumber}
                        </button>
                      ) : <span className="text-muted-foreground">Standalone</span>}
                    </TableCell>
                    <TableCell><Badge variant="secondary">{methodLabel(payment.paymentMethod)}</Badge></TableCell>
                    <TableCell className="max-w-44 truncate text-muted-foreground">{payment.reference || "—"}</TableCell>
                    <TableCell className="text-right font-semibold text-emerald-700">{currency(payment.amount, payment.invoice?.currency)}</TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild onClick={(event) => event.stopPropagation()}>
                          <Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => setViewing(payment)}><Eye className="mr-2 h-4 w-4" /> View</DropdownMenuItem>
                          {canUpdate && <DropdownMenuItem onClick={() => void openEdit(payment)}><Pencil className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>}
                          {canDelete && <DropdownMenuItem className="text-red-600" onClick={() => setDeleting(payment)}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {meta.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-black/5 p-4 text-sm">
              <span className="text-muted-foreground">Page {page} of {meta.totalPages}</span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage((current) => current - 1)}>Previous</Button>
                <Button variant="outline" size="sm" disabled={page >= meta.totalPages} onClick={() => setPage((current) => current + 1)}>Next</Button>
              </div>
            </div>
          )}
        </div>
        </>
        )}
      </div>

      <PaymentForm
        open={formOpen}
        payment={editing}
        invoices={invoices}
        onClose={() => { setFormOpen(false); setEditing(null); }}
        onSaved={() => void Promise.all([load(), loadInvoices()])}
      />

      <Dialog open={Boolean(viewing)} onOpenChange={(open) => !open && setViewing(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Payment Details</DialogTitle>
            <DialogDescription>Transaction and linked customer information.</DialogDescription>
          </DialogHeader>
          {viewing && (
            <div className="space-y-4">
              <div className="rounded-md bg-emerald-50 p-5">
                <p className="text-sm text-emerald-700">Amount received</p>
                <p className="mt-1 text-3xl font-semibold text-emerald-800">{currency(viewing.amount, viewing.invoice?.currency)}</p>
              </div>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div><p className="text-muted-foreground">Client</p><p className="mt-1 font-medium">{viewing.client.clientName}</p></div>
                <div><p className="text-muted-foreground">Invoice</p><p className="mt-1 font-medium">{viewing.invoice?.invoiceNumber || "Standalone"}</p></div>
                <div><p className="text-muted-foreground">Method</p><p className="mt-1 font-medium">{methodLabel(viewing.paymentMethod)}</p></div>
                <div><p className="text-muted-foreground">Date</p><p className="mt-1 font-medium">{format(new Date(viewing.paymentDate), "MMM d, yyyy")}</p></div>
                <div className="col-span-2"><p className="text-muted-foreground">Reference</p><p className="mt-1 font-medium">{viewing.reference || "Not provided"}</p></div>
                <div className="col-span-2"><p className="text-muted-foreground">Notes</p><p className="mt-1 whitespace-pre-wrap">{viewing.notes || "No notes"}</p></div>
              </div>
              <DialogFooter>
                {viewing.invoice && <Button variant="outline" onClick={() => navigate(`/invoice/${viewing.invoice!.id}`)}><FileText className="mr-2 h-4 w-4" /> View Invoice</Button>}
                {canUpdate && <Button onClick={() => { const selected = viewing; setViewing(null); void openEdit(selected); }}><Pencil className="mr-2 h-4 w-4" /> Edit</Button>}
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this payment?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the transaction and recalculates the linked invoice balance. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(event) => { event.preventDefault(); void remove(); }} disabled={deletingNow} className="bg-red-600 hover:bg-red-700">
              {deletingNow && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Delete Payment
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
