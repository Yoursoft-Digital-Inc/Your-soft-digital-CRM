// src/pages/InvoiceDetail.tsx
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
import {
  createInvoice,
  getInvoiceById,
  recordInvoicePayment,
  sendInvoice,
  downloadInvoicePdf,
} from "@/services/invoiceService";
import { useIsMobile } from "@/hooks/useIsMobile";
import {
  ArrowLeft,
  Send,
  Download,
  Loader2,
  CheckCircle2,
  Receipt,
  CalendarDays,
  Building2,
  Users,
  FileText,
  DollarSign,
  Clock3,
  AlertTriangle,
  XCircle,
  Eye,
  Hash,
  Mail,
  Phone,
  MapPin,
  CreditCard,
  Copy,
  BanknoteIcon,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { buildDuplicateInvoicePayload, invoiceErrorMessage, type InvoiceEntity } from "@/features/invoices/services/invoice-service";
import { InvoicePaymentLink } from "@/features/billing/components/InvoicePaymentLink";
import { Card, Chip, PageHead } from "@/components/planora/tpl/ui";
import TplIcon from "@/components/planora/tpl/Icon";
import Illustration from "@/components/planora/tpl/Illustrations";
import "./finance-tpl/finance-tpl.css";
import "./invoices-planora.css";

// ============================================
// TYPES
// ============================================

type InvoiceData = InvoiceEntity;

// ============================================
// UTILITIES
// ============================================

const formatCurrency = (amount?: number, currency = "CAD") => {
  if (amount === undefined || amount === null) return "$0.00";
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
};

const formatDate = (dateString?: string) => {
  if (!dateString) return "-";
  return new Date(dateString).toLocaleDateString("en-CA", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const getStatusConfig = (status: string) => {
  const s = status?.toUpperCase() || "DRAFT";
  const configs: Record<string, { bg: string; text: string; icon: LucideIcon; label: string }> = {
    DRAFT: { bg: "bg-slate-100", text: "text-slate-600", icon: FileText, label: "Draft" },
    SENT: { bg: "bg-blue-100", text: "text-blue-600", icon: Send, label: "Sent" },
    VIEWED: { bg: "bg-purple-100", text: "text-purple-600", icon: Eye, label: "Viewed" },
    PAID: { bg: "bg-green-100", text: "text-green-600", icon: CheckCircle2, label: "Paid" },
    PARTIALLY_PAID: { bg: "bg-amber-100", text: "text-amber-600", icon: Clock3, label: "Partially Paid" },
    OVERDUE: { bg: "bg-red-100", text: "text-red-600", icon: AlertTriangle, label: "Overdue" },
    CANCELLED: { bg: "bg-slate-100", text: "text-slate-400", icon: XCircle, label: "Cancelled" },
  };
  return configs[s] || configs.DRAFT;
};

const isOverdue = (dueDate?: string, status?: string) => {
  const s = status?.toUpperCase();
  if (!dueDate || s === "PAID" || s === "CANCELLED") return false;
  return new Date(dueDate) < new Date();
};

// ============================================
// SUB-COMPONENTS
// ============================================

const InfoRow = ({ icon: RowIcon, label, value }: { icon: LucideIcon; label: string; value?: string | null }) => {
  if (!value) return null;
  return (
    <div className="fin-info-row">
      <RowIcon size={15} />
      <div>
        <small>{label}</small>
        <strong>{value}</strong>
      </div>
    </div>
  );
};

/** Template `.card` with a `.card-head` (icon tile + title). */
const SectionCard = ({ title, icon: SectionIcon, className, children }: { title: string; icon: LucideIcon; className?: string; children: React.ReactNode }) => (
  <Card className={cn("fin-card", className)} d={460}>
    <header className="card-head rv" style={{ "--i": 0 } as CSSProperties}>
      <div>
        <h3>
          <span className="fin-sec-title">
            <span className="ct-kpi-ic fin-sec-ic" style={{ "--kc": "var(--accent)" } as CSSProperties}>
              <SectionIcon size={16} />
            </span>
            {title}
          </span>
        </h3>
      </div>
    </header>
    <div className="fin-sec-body">{children}</div>
  </Card>
);

const STATUS_TONE: Record<string, string> = {
  DRAFT: "accent",
  SENT: "blue",
  VIEWED: "blue",
  PAID: "green",
  PARTIALLY_PAID: "amber",
  OVERDUE: "red",
  CANCELLED: "muted",
};

/** `.pl-tpl` page frame (template `<main>` reveal timings + Contacts page grid). */
const DetailFrame = ({ className, children }: { className?: string; children: React.ReactNode }) => (
  <div className="pl-tpl inv-planora">
    <div className="main quick settled">
      <div className={cn("contacts fin-page inv-page inv-detail", className)}>{children}</div>
    </div>
  </div>
);

// ============================================
// MAIN COMPONENT
// ============================================

const InvoiceDetailPage = () => {
  const { id } = useParams<{ id: string }>();
  const currentInvoiceId = useRef(id);
  currentInvoiceId.current = id;
  const navigate = useNavigate();
  const { toast } = useToast();
  const { isMobile } = useIsMobile();
  const [invoice, setInvoice] = useState<InvoiceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [paymentSheetOpen, setPaymentSheetOpen] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("BANK_TRANSFER");
  const [paymentNotes, setPaymentNotes] = useState("");

  useEffect(() => {
    let active = true;
    setInvoice(null);
    setPaymentSheetOpen(false);
    if (!id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    getInvoiceById(id)
      .then((data) => { if (active) setInvoice(data); })
      .catch(() => {
        if (active) toast({ title: "Error", description: "Failed to load invoice.", variant: "destructive" });
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id, toast]);

  const handleSend = async () => {
    if (!invoice) return;
    setActionLoading("send");
    try {
      await sendInvoice(invoice.id, invoice.clientEmail || invoice.client?.primaryEmail);
      toast({ title: "Invoice Sent!", description: `Invoice ${invoice.invoiceNumber} has been sent.` });
      const updated = await getInvoiceById(invoice.id);
      setInvoice(updated);
    } catch (error) {
      toast({ title: "Invoice not sent", description: invoiceErrorMessage(error, "Failed to send invoice."), variant: "destructive" });
    } finally {
      setActionLoading(null);
    }
  };

  const handleRecordPayment = async () => {
    if (!invoice) return;
    const amount = Number(paymentAmount);
    const outstanding = Math.max(Number(invoice.amountDue ?? invoice.total - (invoice.amountPaid || 0)), 0);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast({ title: "Invalid payment amount", description: "Enter a finite amount greater than zero.", variant: "destructive" });
      return;
    }
    if (!Number.isFinite(outstanding)) {
      toast({ title: "Invoice balance unavailable", description: "Refresh the invoice before recording a payment.", variant: "destructive" });
      return;
    }
    if (amount > outstanding) {
      toast({ title: "Payment exceeds outstanding balance", description: `Enter an amount no greater than ${formatCurrency(outstanding, invoice.currency)}.`, variant: "destructive" });
      return;
    }
    setActionLoading("paid");
    try {
      await recordInvoicePayment(invoice.id, {
        amount,
        paymentMethod: paymentMethod as
          | "CASH"
          | "CREDIT_CARD"
          | "CHECK"
          | "BANK_TRANSFER"
          | "E_TRANSFER"
          | "OTHER",
        notes: paymentNotes || undefined,
      });
      toast({
        title: "Payment Recorded",
        description: `Payment recorded against ${invoice.invoiceNumber}.`,
      });
      const updated = await getInvoiceById(invoice.id);
      setInvoice(updated);
      setPaymentSheetOpen(false);
      setPaymentNotes("");
    } catch (error) {
      const message = (error as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
      toast({ title: "Payment not recorded", description: typeof message === "string" ? message : "Failed to record payment. Refresh the invoice balance and try again.", variant: "destructive" });
    } finally {
      setActionLoading(null);
    }
  };

  const handleDuplicate = async () => {
    if (!invoice || !invoice.client?.id) {
      toast({
        title: "Client required",
        description: "This invoice cannot be duplicated because its client record is missing.",
        variant: "destructive",
      });
      return;
    }
    setActionLoading("duplicate");
    try {
      const duplicate = await createInvoice(buildDuplicateInvoicePayload({
        clientId: invoice.client.id,
        invoiceDate: invoice.issueDate || invoice.createdAt,
        dueDate: invoice.dueDate,
        currency: invoice.currency,
        taxRate: invoice.taxRate,
        discountAmount: invoice.discountAmount,
        notes: invoice.notes,
        items: invoice.items.map((item) => ({
          description: item.description || "",
          quantity: item.quantity ?? 0,
          unitPrice: item.unitPrice ?? 0,
          amount: item.amount ?? 0,
        })),
      }));
      toast({
        title: "Invoice Duplicated",
        description: `Created ${duplicate.invoiceNumber}.`,
      });
      navigate(`/invoice/${duplicate.id}/edit`);
    } catch (error) {
      const reason = (error as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
      toast({ title: "Error", description: typeof reason === "string" && reason.trim() ? reason : "Failed to duplicate invoice.", variant: "destructive" });
    } finally {
      setActionLoading(null);
    }
  };

  const handleDownload = async () => {
    if (!invoice) return;
    setActionLoading("download");
    try {
      await downloadInvoicePdf(invoice.id, invoice.invoiceNumber ? `${invoice.invoiceNumber}.pdf` : undefined);
      toast({ title: "Downloaded", description: "PDF downloaded successfully." });
    } catch {
      toast({ title: "Error", description: "Failed to download PDF.", variant: "destructive" });
    } finally {
      setActionLoading(null);
    }
  };

  useEffect(() => {
    if (!invoice) return;
    const outstanding = Math.max(Number(invoice.amountDue ?? invoice.total - invoice.amountPaid), 0);
    setPaymentAmount(outstanding > 0 ? String(outstanding) : "");
  }, [invoice]);

  const paymentMethodOptions = [
    { value: "BANK_TRANSFER", label: "Bank Transfer", icon: Building2 },
    { value: "CASH", label: "Cash", icon: BanknoteIcon },
    { value: "CREDIT_CARD", label: "Credit / Debit Card", icon: CreditCard },
    { value: "E_TRANSFER", label: "E-Transfer", icon: Wallet },
    { value: "CHECK", label: "Cheque", icon: FileText },
    { value: "OTHER", label: "Other", icon: Receipt },
  ];

  // Loading state
  if (loading) {
    return (
      <DetailFrame>
        <Card className="fin-card" d={0}>
          <div className="empty fin-loading" role="status" aria-live="polite">
            <span className="empty-ic">
              <TplIcon name="refresh" size={22} className="fin-spin" />
            </span>
            <strong>Loading invoice...</strong>
          </div>
        </Card>
      </DetailFrame>
    );
  }

  if (!invoice) {
    return (
      <DetailFrame>
        <Card className="fin-card" d={0}>
          <div className="empty inv-empty">
            <Illustration name="estimateSheet" />
            <strong>Invoice Not Found</strong>
            <p>The invoice you're looking for doesn't exist or has been deleted.</p>
            <button type="button" className="btn accent sm" onClick={() => navigate("/invoice")}>
              Back to Invoices
            </button>
          </div>
        </Card>
      </DetailFrame>
    );
  }

  const overdue = isOverdue(invoice.dueDate, invoice.status);
  const effectiveStatus = overdue && invoice.status?.toUpperCase() !== "PAID" ? "OVERDUE" : invoice.status?.toUpperCase();
  const statusConfig = getStatusConfig(effectiveStatus || "DRAFT");
  const statusTone = STATUS_TONE[effectiveStatus || "DRAFT"] || "muted";

  const clientName = invoice.client?.clientName || invoice.clientBusinessName || "Client";
  const clientEmail = invoice.clientEmail || invoice.client?.primaryEmail;
  const clientPhone = invoice.clientPhone || invoice.client?.primaryPhone;
  const clientAddr = invoice.clientAddress
    ? [invoice.clientAddress.address, invoice.clientAddress.city, invoice.clientAddress.province, invoice.clientAddress.postalCode].filter(Boolean).join(", ")
    : invoice.client
      ? [invoice.client.streetAddress, invoice.client.city, invoice.client.province, invoice.client.postalCode, invoice.client.country].filter(Boolean).join(", ")
      : "";

  const bizAddr = invoice.businessAddress
    ? [invoice.businessAddress.address, invoice.businessAddress.city, invoice.businessAddress.province, invoice.businessAddress.postalCode].filter(Boolean).join(", ")
    : "";

  // Roofing job the invoice bills (project / title, when the API returns one) and its job site.
  const linked = invoice as InvoiceData & { project?: { name?: string | null; address?: string | null } | null; title?: string | null };
  const jobName = linked.project?.name || linked.title || "";
  const jobSite = linked.project?.address || clientAddr;

  const canCollect = invoice.status?.toUpperCase() !== "PAID" && invoice.status?.toUpperCase() !== "CANCELLED";
  const busyIcon = (key: string, name: string) =>
    actionLoading === key ? <Loader2 size={15} className="fin-spin" /> : <TplIcon name={name} size={15} />;

  const tiles = [
    { label: "Total Amount", value: formatCurrency(invoice.total, invoice.currency), icon: "dollar", tone: "var(--accent)" },
    { label: "Amount Paid", value: formatCurrency(invoice.amountPaid, invoice.currency), icon: "checkCircle", tone: "var(--green)" },
    { label: "Amount Due", value: formatCurrency(invoice.amountDue, invoice.currency), icon: overdue ? "info" : "clock", tone: overdue ? "var(--red)" : "var(--amber)" },
    { label: "Due Date", value: formatDate(invoice.dueDate), icon: "calendar", tone: overdue ? "var(--red)" : "var(--muted)" },
  ];

  return (
    <>
      <div data-guidance="invoice-details" className="pl-tpl inv-planora">
        <div className="main quick settled">
          <div className={cn("contacts fin-page inv-page inv-detail", isMobile && "fin-has-mbar")}>
            <PageHead
              eyebrow="Invoices"
              title={invoice.invoiceNumber || "Invoice"}
              sub={
                <span className="fin-head-sub">
                  <Chip tone={statusTone} dot>{statusConfig.label}</Chip>
                  <span>Billed to {clientName}</span>
                </span>
              }
            >
              <button type="button" className="icon-btn fin-icon-outline" onClick={() => navigate("/invoice")} aria-label="Back to invoices" title="Back to invoices">
                <TplIcon name="arrowLeft" size={17} />
              </button>
              {!isMobile && (
                <>
                  {canCollect && (
                    <>
                      <button type="button" className="btn outline" onClick={handleSend} disabled={!!actionLoading}>
                        {busyIcon("send", "send")}
                        Send
                      </button>
                      <button type="button" className="btn outline" onClick={() => setPaymentSheetOpen(true)} disabled={!!actionLoading}>
                        {busyIcon("paid", "dollar")}
                        Record Payment
                      </button>
                    </>
                  )}
                  <button type="button" className="btn outline" onClick={handleDownload} disabled={!!actionLoading}>
                    {busyIcon("download", "download")}
                    PDF
                  </button>
                  <button type="button" className="btn accent" onClick={handleDuplicate} disabled={!!actionLoading}>
                    {busyIcon("duplicate", "copy")}
                    Duplicate
                  </button>
                </>
              )}
            </PageHead>

            {/* Summary (template Contacts `.ct-kpis`) */}
            <div className="ct-kpis" style={{ "--n": 4 } as CSSProperties}>
              {tiles.map((tile, index) => (
                <Card key={tile.label} className="ct-kpi" d={160 + index * 80} style={{ "--kc": tile.tone } as CSSProperties}>
                  <span className="ct-kpi-ic rv" style={{ "--i": 0 } as CSSProperties}>
                    <TplIcon name={tile.icon} size={19} stroke={2} />
                  </span>
                  <div>
                    <small className="rv" style={{ "--i": 1 } as CSSProperties}>{tile.label}</small>
                    <strong className="rv" style={{ "--i": 2 } as CSSProperties}>{tile.value}</strong>
                  </div>
                </Card>
              ))}
            </div>

            <div className="fin-split inv-detail-split">
              {/* Invoice preview (the document the client receives) */}
              <Card className="fin-card inv-doc" d={460}>
                <header className="inv-doc-head rv" style={{ "--i": 0 } as CSSProperties}>
                  <div className="inv-doc-brand">
                    <span className="ct-kpi-ic fin-sec-ic" style={{ "--kc": "var(--accent)" } as CSSProperties}>
                      <Receipt size={18} />
                    </span>
                    <div className="person-text">
                      <strong>{invoice.businessName || "Your Business"}</strong>
                      {bizAddr ? <small>{bizAddr}</small> : null}
                    </div>
                  </div>
                  <div className="inv-doc-title">
                    <span>Invoice</span>
                    <strong>{invoice.invoiceNumber}</strong>
                    <small>
                      Issued {formatDate(invoice.issueDate || invoice.createdAt)} · Due {formatDate(invoice.dueDate)}
                    </small>
                  </div>
                </header>

                <div className="fin-grid-2 inv-doc-parties">
                  <section>
                    <h4 className="inv-doc-label">Billed By</h4>
                    <p className="fin-party">{invoice.businessName || "Your Business"}</p>
                    <InfoRow icon={Mail} label="Email" value={invoice.businessEmail} />
                    <InfoRow icon={Phone} label="Phone" value={invoice.businessPhone} />
                    <InfoRow icon={MapPin} label="Address" value={bizAddr} />
                    <InfoRow icon={Hash} label="GST/HST #" value={invoice.businessGstHstNumber} />
                  </section>
                  <section>
                    <h4 className="inv-doc-label">Billed To</h4>
                    <p className="fin-party">{clientName}</p>
                    <InfoRow icon={Mail} label="Email" value={clientEmail} />
                    <InfoRow icon={Phone} label="Phone" value={clientPhone} />
                    <InfoRow icon={MapPin} label="Address" value={clientAddr} />
                  </section>
                </div>

                {jobName || jobSite ? (
                  <div className="inv-doc-job">
                    <TplIcon name="home" size={16} />
                    <div className="person-text">
                      <small>Roofing job</small>
                      <strong>{[jobName, jobSite].filter(Boolean).join(" · ")}</strong>
                    </div>
                  </div>
                ) : null}

                {/* Line Items */}
                <h4 className="inv-doc-label">Invoice Items</h4>
                {isMobile ? (
                  <div className="fin-m-list">
                    {(invoice.items || []).map((item, index) => (
                      <div key={item.id || index} className="fin-inset">
                        <div className="fin-item-head">
                          <div className="person-text">
                            <small>Item {index + 1}</small>
                            <strong>{item.description || "-"}</strong>
                          </div>
                          <strong className="fin-text-accent">{formatCurrency(item.amount, invoice.currency)}</strong>
                        </div>
                        <div className="fin-dl">
                          <div>
                            <small>Qty</small>
                            <strong>{Number(item.quantity || 0).toFixed(2)}</strong>
                          </div>
                          <div>
                            <small>Rate</small>
                            <strong>{formatCurrency(item.unitPrice, invoice.currency)}</strong>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Description</th>
                          <th className="num">Qty</th>
                          <th className="num">Rate</th>
                          <th className="num">Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(invoice.items || []).map((item, index) => (
                          <tr key={item.id || index}>
                            <td className="muted">{index + 1}</td>
                            <td><strong>{item.description || "-"}</strong></td>
                            <td className="num muted">{Number(item.quantity || 0).toFixed(2)}</td>
                            <td className="num muted">{formatCurrency(item.unitPrice, invoice.currency)}</td>
                            <td className="num"><strong>{formatCurrency(item.amount, invoice.currency)}</strong></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Totals */}
                <div className={cn("fin-totals", isMobile && "full")}>
                  <div>
                    <span>Subtotal</span>
                    <strong>{formatCurrency(invoice.subtotal, invoice.currency)}</strong>
                  </div>
                  {(invoice.taxAmount || 0) > 0 && (
                    <div>
                      <span>Tax{invoice.taxRate ? ` (${invoice.taxRate}%)` : ""}</span>
                      <strong>{formatCurrency(invoice.taxAmount, invoice.currency)}</strong>
                    </div>
                  )}
                  {(invoice.discountAmount || 0) > 0 && (
                    <div>
                      <span>Discount</span>
                      <strong className="fin-text-green">-{formatCurrency(invoice.discountAmount, invoice.currency)}</strong>
                    </div>
                  )}
                  <div className="grand">
                    <span>Total</span>
                    <strong>{formatCurrency(invoice.total, invoice.currency)}</strong>
                  </div>
                  {(invoice.amountPaid || 0) > 0 && (
                    <>
                      <div>
                        <span>Paid</span>
                        <strong className="fin-text-green">{formatCurrency(invoice.amountPaid, invoice.currency)}</strong>
                      </div>
                      <div className="grand">
                        <span>Balance Due</span>
                        <strong className={cn(overdue && "fin-text-red")}>{formatCurrency(invoice.amountDue, invoice.currency)}</strong>
                      </div>
                    </>
                  )}
                </div>

                {/* Notes & Terms */}
                {(invoice.notes || invoice.terms) && (
                  <div className="fin-grid-2 inv-doc-notes">
                    {invoice.notes && (
                      <section>
                        <h4 className="inv-doc-label">Notes</h4>
                        <p className="fin-prose">{invoice.notes}</p>
                      </section>
                    )}
                    {invoice.terms && (
                      <section>
                        <h4 className="inv-doc-label">Terms & Conditions</h4>
                        <p className="fin-prose">{invoice.terms}</p>
                      </section>
                    )}
                  </div>
                )}
              </Card>

              {/* Right rail */}
              <div className="fin-rail">
                <Card className="fin-card inv-paylink" d={520}>
                  <InvoicePaymentLink key={invoice.id} invoice={invoice} onRefresh={async () => {
                    const updated = await getInvoiceById(invoice.id);
                    if (currentInvoiceId.current === invoice.id) setInvoice(updated);
                  }} />
                </Card>

                {(invoice.payments?.length || invoice.sentAt || invoice.paidAt) && (
                  <SectionCard title="Activity" icon={CreditCard}>
                    <div className="fin-m-list">
                      {invoice.sentAt ? (
                        <div className="fin-inset fin-item-head">
                          <span className="muted">Invoice sent</span>
                          <strong>{formatDate(invoice.sentAt)}</strong>
                        </div>
                      ) : null}
                      {invoice.payments?.map((payment) => (
                        <div key={payment.id} className="fin-inset">
                          <div className="fin-item-head">
                            <div className="person-text">
                              <strong>{payment.paymentMethod.replace(/_/g, " ")}</strong>
                              <small>{formatDate(payment.paymentDate)}</small>
                            </div>
                            <strong className="fin-text-green">{formatCurrency(payment.amount, invoice.currency)}</strong>
                          </div>
                          {payment.reference || payment.notes ? (
                            <p className="fin-hint muted">
                              {[payment.reference, payment.notes].filter(Boolean).join(" · ")}
                            </p>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </SectionCard>
                )}

                {/* Invoice Meta */}
                <p className="muted fin-meta">
                  Invoice #{invoice.invoiceNumber} · Created {formatDate(invoice.createdAt)} · {invoice.currency}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
      <Drawer open={paymentSheetOpen} onOpenChange={setPaymentSheetOpen}>
        <DrawerContent className="max-h-[88dvh]">
          <DrawerHeader>
            <DrawerTitle>Record Payment</DrawerTitle>
            <DrawerDescription>
              Apply a payment to {invoice.invoiceNumber} without leaving the invoice.
            </DrawerDescription>
          </DrawerHeader>
          <div className="space-y-5 px-5 pb-6">
            <div className="rounded-2xl bg-soft p-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Outstanding</span>
                <span className="font-semibold text-foreground">{formatCurrency(invoice.amountDue, invoice.currency)}</span>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-ink-2">Amount</label>
              <Input
                inputMode="decimal"
                value={paymentAmount}
                onChange={(event) => setPaymentAmount(event.target.value)}
                className="h-11 rounded-xl border-[rgba(15,23,42,0.06)]"
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-ink-2">Method</label>
              <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                <SelectTrigger className="h-11 rounded-xl border-[rgba(15,23,42,0.06)]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  {paymentMethodOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-ink-2">Notes</label>
              <Textarea
                value={paymentNotes}
                onChange={(event) => setPaymentNotes(event.target.value)}
                placeholder="Reference number, confirmation note, or collection details..."
                className="min-h-[96px] rounded-2xl border-[rgba(15,23,42,0.06)]"
              />
            </div>
          </div>
          <DrawerFooter className="border-t bg-card">
            <Button
              type="button"
              variant="outline"
              className="h-11 rounded-xl"
              onClick={() => setPaymentSheetOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="h-11 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90"
              onClick={handleRecordPayment}
              disabled={!!actionLoading || !paymentAmount}
            >
              {actionLoading === "paid" ? <Loader2 size={16} className="mr-2 animate-spin" /> : <CreditCard size={16} className="mr-2" />}
              Record Payment
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      {isMobile && (
        <div className="pl-tpl fin-mbar">
          <div className="fin-mbar-grid">
            <button
              type="button"
              className="btn outline sm"
              onClick={handleSend}
              disabled={!!actionLoading || invoice.status?.toUpperCase() === "PAID" || invoice.status?.toUpperCase() === "CANCELLED"}
            >
              <TplIcon name="send" size={15} />
              Send
            </button>
            <button
              type="button"
              className="btn outline sm"
              onClick={() => setPaymentSheetOpen(true)}
              disabled={invoice.status?.toUpperCase() === "PAID" || invoice.status?.toUpperCase() === "CANCELLED"}
            >
              <TplIcon name="dollar" size={15} />
              Payment
            </button>
            <button type="button" className="btn outline sm" onClick={handleDownload} disabled={!!actionLoading}>
              <TplIcon name="download" size={15} />
              PDF
            </button>
            <button type="button" className="btn accent sm" onClick={handleDuplicate} disabled={!!actionLoading}>
              <TplIcon name="copy" size={15} />
              Duplicate
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export default InvoiceDetailPage;
