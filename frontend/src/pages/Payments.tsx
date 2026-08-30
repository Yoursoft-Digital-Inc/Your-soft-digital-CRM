import { useCallback, useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import {
  Banknote,
  CreditCard,
  Eye,
  FileText,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  Receipt,
  Search,
  Trash2,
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
import { getInvoices } from "@/services/invoiceService";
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

type InvoiceOption = {
  id: string;
  invoiceNumber?: string;
  total?: number;
  amountPaid?: number;
  amountDue?: number;
  currency?: string;
  status?: string;
  client?: { clientName?: string };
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
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{payment ? "Edit Payment" : "Record Payment"}</DialogTitle>
          <DialogDescription>
            {payment ? "Update the transaction details and invoice balance." : "Apply a received payment to an outstanding invoice."}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-5 py-2 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label>Invoice</Label>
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
            <Label htmlFor="payment-amount">Amount *</Label>
            <Input id="payment-amount" type="number" min="0.01" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Method *</Label>
            <Select value={paymentMethod} onValueChange={(value) => setPaymentMethod(value as PaymentMethod)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {methods.map((method) => <SelectItem key={method.value} value={method.value}>{method.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="payment-date">Payment Date *</Label>
            <Input id="payment-date" type="date" value={paymentDate} onChange={(event) => setPaymentDate(event.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="payment-reference">Reference</Label>
            <Input id="payment-reference" value={reference} onChange={(event) => setReference(event.target.value)} placeholder="Transaction or check number" />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="payment-notes">Notes</Label>
            <Textarea id="payment-notes" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Optional internal notes" rows={3} />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={saving || (!payment && invoices.length === 0)}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {payment ? "Save Changes" : "Record Payment"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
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
      const records = await getInvoices({ limit: 100 });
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
    <div className="min-h-full bg-[#F8FAFC] p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-[1500px] space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-[#0F172A] sm:text-3xl">Payments</h1>
            <p className="mt-1 text-sm text-[#64748B]">Record, review, update, and reconcile customer payments.</p>
          </div>
          {canCreate && (
            <Button
              data-testid="demo-block-payment"
              onClick={() => {
                if (demoMode) {
                  toast({ title: "Payment disabled", description: BLOCKED_MESSAGE, variant: "destructive" });
                  return;
                }
                setEditing(null);
                setFormOpen(true);
              }}
              className="w-full sm:w-auto"
            >
              <Plus className="mr-2 h-4 w-4" /> Record Payment
            </Button>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          {[
            { label: "Filtered Payments", value: String(meta.total), icon: Receipt },
            { label: "Filtered Volume", value: currency(meta.totalAmount), icon: WalletCards },
            { label: "Visible This Month", value: currency(thisMonth), icon: Banknote },
          ].map((item) => (
            <div key={item.label} className="rounded-md border border-black/5 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-[#64748B]">{item.label}</p>
                  <p className="mt-2 text-2xl font-semibold text-[#0F172A]">{item.value}</p>
                </div>
                <div className="rounded-md bg-cyan-50 p-3 text-cyan-700"><item.icon className="h-5 w-5" /></div>
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-md border border-black/5 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-black/5 p-4 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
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
                      <CreditCard className="mx-auto mb-3 h-9 w-9 text-[#CBD5E1]" />
                      <p className="font-medium text-[#334155]">No payments found</p>
                      <p className="mt-1 text-sm text-[#94A3B8]">Record a payment or adjust the current filters.</p>
                    </TableCell>
                  </TableRow>
                ) : payments.map((payment) => (
                  <TableRow key={payment.id} className="cursor-pointer" onClick={() => setViewing(payment)}>
                    <TableCell className="whitespace-nowrap">{format(new Date(payment.paymentDate), "MMM d, yyyy")}</TableCell>
                    <TableCell>
                      <p className="font-medium text-[#0F172A]">{payment.client.clientName}</p>
                      <p className="text-xs text-[#94A3B8]">{payment.client.companyName || payment.client.primaryEmail || ""}</p>
                    </TableCell>
                    <TableCell>
                      {payment.invoice ? (
                        <button className="font-medium text-cyan-700 hover:underline" onClick={(event) => { event.stopPropagation(); navigate(`/invoice/${payment.invoice!.id}`); }}>
                          {payment.invoice.invoiceNumber}
                        </button>
                      ) : <span className="text-[#94A3B8]">Standalone</span>}
                    </TableCell>
                    <TableCell><Badge variant="secondary">{methodLabel(payment.paymentMethod)}</Badge></TableCell>
                    <TableCell className="max-w-44 truncate text-[#64748B]">{payment.reference || "—"}</TableCell>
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
              <span className="text-[#64748B]">Page {page} of {meta.totalPages}</span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage((current) => current - 1)}>Previous</Button>
                <Button variant="outline" size="sm" disabled={page >= meta.totalPages} onClick={() => setPage((current) => current + 1)}>Next</Button>
              </div>
            </div>
          )}
        </div>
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
                <div><p className="text-[#94A3B8]">Client</p><p className="mt-1 font-medium">{viewing.client.clientName}</p></div>
                <div><p className="text-[#94A3B8]">Invoice</p><p className="mt-1 font-medium">{viewing.invoice?.invoiceNumber || "Standalone"}</p></div>
                <div><p className="text-[#94A3B8]">Method</p><p className="mt-1 font-medium">{methodLabel(viewing.paymentMethod)}</p></div>
                <div><p className="text-[#94A3B8]">Date</p><p className="mt-1 font-medium">{format(new Date(viewing.paymentDate), "MMM d, yyyy")}</p></div>
                <div className="col-span-2"><p className="text-[#94A3B8]">Reference</p><p className="mt-1 font-medium">{viewing.reference || "Not provided"}</p></div>
                <div className="col-span-2"><p className="text-[#94A3B8]">Notes</p><p className="mt-1 whitespace-pre-wrap">{viewing.notes || "No notes"}</p></div>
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
