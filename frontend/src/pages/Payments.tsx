import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { format } from "date-fns";
import {
  Banknote,
  BarChart3,
  Building2,
  CalendarDays,
  CreditCard,
  FileText,
  Hash,
  Landmark,
  Loader2,
  MoreHorizontal,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Wallet,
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
import { PageHead } from "@/components/planora/tpl/ui";
import Illustration from "@/components/planora/tpl/Illustrations";
import { Button as TplButton, FinCard, FinChip, FinKpis, FinLoading, FinPage, FinSearch, FinToolbar, Icon } from "./finance-tpl/kit";
import "./payments-planora.css";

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
              <div className="flex min-h-11 items-center justify-between rounded-md border border-border bg-soft px-3 text-sm">
                <span>{payment.invoice?.invoiceNumber || "Standalone payment"}</span>
                <span className="text-muted-foreground">{payment.client.clientName}</span>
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
            <div className="sm:col-span-2 flex items-center justify-between rounded-md border border-primary/20 bg-primary/5 px-4 py-3 text-sm">
              <span className="text-muted-foreground">Outstanding balance</span>
              <button type="button" className="font-semibold text-primary" onClick={() => setAmount(String(outstanding))}>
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
const StepTitle = ({ n, children }: { n: number; children: string }) => (
  <span className="pay-step-title"><span className="pay-step">{n}</span>{children}</span>
);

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
    <div className="pay-create" data-testid="payment-create-workspace">
      <PageHead title="Create Payment" eyebrow="Finance" sub="Record a new payment and update invoice balance">
        <TplButton variant="outline" onClick={onShowHistory}><Icon name="list" size={16} />Payment History</TplButton>
        <TplButton variant="outline" onClick={saveDraft}><Icon name="archive" size={16} />Save Draft</TplButton>
        <TplButton data-testid="demo-block-payment" disabled={saving} onClick={() => void recordPayment()}><Icon name="dollar" size={16} /> Record Payment</TplButton>
        <TplButton variant="secondary" data-testid="demo-block-payment-receipt" disabled title="Email receipt delivery is unavailable"><Icon name="send" size={16} /> Email Receipt Unavailable</TplButton>
      </PageHead>

      <div className="pay-grid">
        <div className="pay-col">
          <FinCard title={<StepTitle n={1}>Payment Information</StepTitle>} sub="Enter payment details" d={200}>
            <div className="pay-fields">
              <label className="pay-field"><span>Invoice <em>*</em></span><span className="pay-control"><Icon name="file" size={15} /><select value={selectedInvoice?.id || ""} onChange={event => { setInvoiceId(event.target.value); setAmount(""); }}>{invoices.length === 0 && <option value="">No outstanding invoices</option>}{invoices.map(invoice => <option key={invoice.id} value={invoice.id}>{invoice.invoiceNumber} - {invoice.client?.clientName || invoice.clientName || "Client"}</option>)}</select></span></label>
              <label className="pay-field"><span>Payment Date <em>*</em></span><span className="pay-control"><Icon name="calendar" size={15} /><input type="date" value={paymentDate} onChange={event => setPaymentDate(event.target.value)} /></span></label>
              <div className="pay-field pay-wide"><span>Payment Method <em>*</em></span><div className="pay-methods" role="group" aria-label="Payment method">{paymentMethods.map(method => <button type="button" key={method.value} className={cn("pay-method", paymentMethod === method.value && "on")} onClick={() => setPaymentMethod(method.value)}><method.icon size={15} />{method.label}</button>)}</div></div>
              <label className="pay-field"><span>Reference / Transaction ID</span><span className="pay-control"><Hash size={15} /><input value={reference} onChange={event => setReference(event.target.value)} /><button type="button" className="pay-copy" aria-label="Copy reference" disabled={!reference} onClick={async () => { try { if (!navigator.clipboard) throw new Error("Clipboard unavailable"); await navigator.clipboard.writeText(reference); toast({ title: "Reference copied" }); } catch { toast({ title: "Unable to copy reference", variant: "destructive" }); } }}><Icon name="copy" size={14} /></button></span></label>
              <label className="pay-field"><span>Payment Amount <em>*</em></span><span className="pay-control pay-amount"><b>$</b><input inputMode="decimal" value={amount} onChange={event => setAmount(event.target.value)} /><small>{selectedInvoice?.currency || "CAD"}</small></span></label>
              <label className="pay-field pay-wide"><span>Notes (Optional)</span><textarea className="pay-notes" value={notes} onChange={event => setNotes(event.target.value)} placeholder="Add a note about this payment..." /></label>
              <div className="pay-field pay-wide"><span>Attachments</span><div className="pay-upload" aria-disabled="true"><Icon name="upload" size={22} /><p>Payment attachments unavailable</p><button type="button" className="btn soft sm" disabled>Upload Unavailable</button></div></div>
            </div>
          </FinCard>

          <FinCard title={<StepTitle n={2}>Apply Payment</StepTitle>} sub="Choose how this payment should be applied" d={280}>
            <div className="pay-options">
              <div className="pay-option on"><span className="pay-option-check"><Icon name="check" size={12} stroke={2.6} /></span><span className="pay-option-body"><strong>Apply to Invoice Balance</strong><p>Apply this payment to the outstanding balance.</p><span className="pay-option-balance"><span>Remaining Balance</span><strong>{currency(outstanding, selectedInvoice?.currency)}</strong></span></span></div>
              <button type="button" className="pay-option" disabled><span className="pay-option-body"><strong>Custom Allocation Unavailable</strong></span></button>
            </div>
            <div className="fin-alert info pay-note"><Icon name="checkCircle" size={16} /><p>This payment will be applied to invoice <strong>{selectedInvoice?.invoiceNumber || "Select an invoice"}</strong>. The remaining balance will be updated automatically.</p></div>
          </FinCard>

          <FinCard title={<StepTitle n={3}>Receipt &amp; Communication</StepTitle>} sub="Choose how to prepare the receipt" d={360}>
            <div className="pay-options">
              <button type="button" className="pay-option" disabled><span className="pay-option-body"><strong>Email Receipts Unavailable</strong><span className="pay-option-email"><span>Email:</span><span className="chip">{selectedEmail}</span></span></span></button>
              <button type="button" className="pay-option" disabled><span className="pay-option-body"><strong>PDF Receipts Unavailable</strong></span></button>
            </div>
          </FinCard>
        </div>

        <aside className="pay-col">
          <FinCard title="Payment Summary" className="pay-summary" d={240}>
            <div className="pay-summary-art" aria-hidden="true"><Illustration name="estimateSheet" /></div>
            <dl className="pay-dl"><div><dt>Invoice Number</dt><dd>{selectedInvoice?.invoiceNumber || "-"}</dd></div><div><dt>Client</dt><dd>{selectedClient}</dd></div><div><dt>Invoice Balance</dt><dd className="fin-text-red">{currency(outstanding, selectedInvoice?.currency)}</dd></div><div><dt>Payment Amount</dt><dd className="fin-text-green">{currency(numericAmount, selectedInvoice?.currency)}</dd></div></dl>
            <div className="pay-total"><span>Remaining Balance</span><strong>{currency(remaining, selectedInvoice?.currency)}</strong></div>
            {numericAmount > 0 && remaining === 0 && <div className="fin-alert ok"><Icon name="checkCircle" size={18} /><div><strong>This payment will fully pay the invoice.</strong><p>No outstanding balance remaining.</p></div></div>}
          </FinCard>
          <FinCard title="Recent Payments" actions={<button type="button" className="link-btn" onClick={onShowHistory}>View All</button>} d={320}>
            <div className="pay-recent">{payments.slice(0, 3).map(payment => {
              // Recorded backend payments omit status; explicit pending states must not imply receipt.
              const status = payment.status?.trim().toLowerCase() || "completed";
              const received = status === "completed" || status === "paid";
              const statusText = status.replace(/_/g, " ");
              const statusLabel = received ? "Paid" : statusText.replace(/\b\w/g, letter => letter.toUpperCase());
              return (
                <button type="button" className="cp-recent-item" key={payment.id} onClick={onShowHistory}>
                  <span className={cn("cp-recent-icon", !received && "muted")}><Icon name={received ? "checkCircle" : "receipt"} size={16} /></span>
                  <span className="cp-recent-info"><span className="cp-recent-title"><strong>{payment.invoice?.invoiceNumber || "Payment"}</strong><span>{received ? "Payment received" : `Payment ${statusText}`}</span></span><small>{format(new Date(payment.paymentDate), "MMM dd, yyyy")}</small></span>
                  <span className="cp-recent-meta"><strong>{currency(payment.amount, payment.invoice?.currency)}</strong><span className={cn("cp-status", received ? "paid" : "pending")}>{statusLabel}</span></span>
                </button>
              );
            })}</div>
          </FinCard>
          <FinCard className="pay-help" d={400}>
            <div className="pay-help-copy"><strong>Need Help?</strong><p>We're here to help you record payments.</p><button type="button" className="link-btn" onClick={() => window.location.assign(`${demoMode ? "/demo" : ""}/support/faq`)}>Contact Support <Icon name="arrowRight" size={13} /></button></div>
            <Illustration name="cards" />
          </FinCard>
        </aside>
      </div>

      <section className="pay-features">
        {[{ icon: ShieldCheck, title: "Secure & Trusted", copy: "Permission-protected payment records" }, { icon: RefreshCw, title: "Automated Updates", copy: "Balances and status update automatically" }, { icon: FileText, title: "Accurate Records", copy: "Every payment remains traceable" }, { icon: BarChart3, title: "Smart Analytics", copy: "Track payments in reports" }].map(feature => <article className="card pay-feature" key={feature.title}><span className="ct-kpi-ic"><feature.icon size={17} /></span><span><strong>{feature.title}</strong><small>{feature.copy}</small></span></article>)}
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

  const rowMenu = (payment: PaymentRecord) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild onClick={(event) => event.stopPropagation()}>
        <TplButton variant="ghost" size="icon" aria-label={`Actions for payment ${payment.reference || payment.invoice?.invoiceNumber || payment.id}`}><Icon name="dotsV" size={16} /></TplButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => setViewing(payment)}>View</DropdownMenuItem>
        {canUpdate && <DropdownMenuItem onClick={() => void openEdit(payment)}>Edit</DropdownMenuItem>}
        {canDelete && <DropdownMenuItem className="text-destructive" onClick={() => setDeleting(payment)}>Delete</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const emptyState = (
    <div className="empty pay-empty">
      <Illustration name="estimateSheet" />
      <strong>No payments found</strong>
      <p>Record a payment or adjust the current filters.</p>
      {canCreate ? <TplButton size="sm" onClick={() => setViewMode("create")}><Icon name="plus" size={15} />Create Payment</TplButton> : null}
    </div>
  );

  return (
    <div className="pay-root">
      <FinPage className="pay-page" testId="payments-page">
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
        <PageHead title="Payment History" eyebrow="Finance" sub="Record, review, update, and reconcile customer payments.">
          {canCreate && (
            <TplButton onClick={() => setViewMode("create")}>
              <Icon name="plus" size={16} stroke={2.4} />Create Payment
            </TplButton>
          )}
        </PageHead>

        <FinKpis
          tiles={[
            { id: "count", label: "Filtered Payments", value: meta.total, icon: "receipt", note: "on the current filters" },
            { id: "volume", label: "Filtered Volume", value: meta.totalAmount, format: (n) => currency(n), icon: "dollar", tone: "var(--green)", note: "received on these filters" },
            { id: "month", label: "Visible This Month", value: thisMonth, format: (n) => currency(n), icon: "calendar", tone: "var(--blue)", note: "in the loaded page" },
          ]}
        />

        <FinCard className="ct-table-card">
          <FinToolbar>
            <FinSearch
              value={search}
              onChange={(value) => { setSearch(value); setPage(1); }}
              placeholder="Search client, invoice, reference, or notes"
            />
            <span className="grow" />
            <Select value={method} onValueChange={(value) => { setMethod(value); setPage(1); }}>
              <SelectTrigger className="w-full sm:w-52" aria-label="Filter by method"><SelectValue placeholder="All methods" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All methods</SelectItem>
                {methods.map((entry) => <SelectItem key={entry.value} value={entry.value}>{entry.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </FinToolbar>

          {loading ? (
            <FinLoading label="Loading payments..." />
          ) : payments.length === 0 ? (
            emptyState
          ) : (
            <>
              <div className="table-wrap pay-table-wrap">
                <table className="table pay-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Client</th>
                      <th>Invoice</th>
                      <th>Method</th>
                      <th>Reference</th>
                      <th className="num">Amount</th>
                      <th className="td-menu" />
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((payment) => (
                      <tr key={payment.id} className="fin-click" onClick={() => setViewing(payment)}>
                        <td className="nowrap">{format(new Date(payment.paymentDate), "MMM d, yyyy")}</td>
                        <td>
                          <div className="person-text">
                            <strong>{payment.client.clientName}</strong>
                            <small>{payment.client.companyName || payment.client.primaryEmail || ""}</small>
                          </div>
                        </td>
                        <td>
                          {payment.invoice ? (
                            <button type="button" className="link-btn" onClick={(event) => { event.stopPropagation(); navigate(`/invoice/${payment.invoice!.id}`); }}>
                              {payment.invoice.invoiceNumber}
                            </button>
                          ) : <span className="muted">Standalone</span>}
                        </td>
                        <td><FinChip tone="blue" dot={false}>{methodLabel(payment.paymentMethod)}</FinChip></td>
                        <td className="muted"><span className="fin-clip pay-ref">{payment.reference || "—"}</span></td>
                        <td className="num"><strong className="fin-text-green">{currency(payment.amount, payment.invoice?.currency)}</strong></td>
                        <td className="td-menu" onClick={(event) => event.stopPropagation()}>{rowMenu(payment)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="pay-m-list">
                {payments.map((payment) => (
                  <article key={payment.id} className="card pay-m-card">
                    <button type="button" className="pay-m-tap" onClick={() => setViewing(payment)}>
                      <span className="ct-kpi-ic" style={{ "--kc": "var(--green)" } as CSSProperties}><Icon name="dollar" size={17} /></span>
                      <span className="pay-m-main">
                        <strong>{payment.client.clientName}</strong>
                        <small>{payment.invoice?.invoiceNumber || "Standalone"} · {format(new Date(payment.paymentDate), "MMM d, yyyy")}</small>
                      </span>
                      <span className="pay-m-amt">
                        <strong>{currency(payment.amount, payment.invoice?.currency)}</strong>
                        <FinChip tone="blue" dot={false}>{methodLabel(payment.paymentMethod)}</FinChip>
                      </span>
                    </button>
                    <span className="pay-m-menu">{rowMenu(payment)}</span>
                  </article>
                ))}
              </div>
            </>
          )}

          {meta.totalPages > 1 && (
            <div className="pager">
              <span>Page <b>{page}</b> of <b>{meta.totalPages}</b></span>
              <div className="pager-btns">
                <TplButton variant="outline" size="sm" disabled={page === 1} onClick={() => setPage((current) => current - 1)}>Previous</TplButton>
                <TplButton variant="outline" size="sm" disabled={page >= meta.totalPages} onClick={() => setPage((current) => current + 1)}>Next</TplButton>
              </div>
            </div>
          )}
        </FinCard>
        </>
        )}
      </FinPage>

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
              <div className="rounded-md bg-success-soft p-5">
                <p className="text-sm text-success-ink">Amount received</p>
                <p className="mt-1 text-3xl font-semibold text-success-ink">{currency(viewing.amount, viewing.invoice?.currency)}</p>
              </div>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div><p className="text-muted-foreground">Client</p><p className="mt-1 font-medium">{viewing.client.clientName}</p></div>
                <div><p className="text-muted-foreground">Invoice</p><p className="mt-1 font-medium">{viewing.invoice?.invoiceNumber || "Standalone"}</p></div>
                <div><p className="text-muted-foreground">Method</p><p className="mt-1 font-medium">{methodLabel(viewing.paymentMethod)}</p></div>
                <div><p className="text-muted-foreground">Date</p><p className="mt-1 font-medium">{format(new Date(viewing.paymentDate), "MMM d, yyyy")}</p></div>
                <div className="col-span-2"><p className="text-muted-foreground">Reference</p><p className="mt-1 font-medium break-all">{viewing.reference || "Not provided"}</p></div>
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
            <AlertDialogAction onClick={(event) => { event.preventDefault(); void remove(); }} disabled={deletingNow} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {deletingNow && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Delete Payment
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
