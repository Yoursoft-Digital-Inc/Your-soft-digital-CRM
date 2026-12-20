import { useNavigate } from 'react-router-dom';
import { useEffect, useState, type CSSProperties } from 'react';
import { getInvoices, deleteInvoice, downloadInvoicePdf } from "@/services/invoiceService";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, Card, Chip, PageHead } from "@/components/planora/tpl/ui";
import TplIcon from "@/components/planora/tpl/Icon";
import Illustration from "@/components/planora/tpl/Illustrations";
import "../../pages/finance-tpl/finance-tpl.css";
import "../../pages/invoices-planora.css";

interface Invoice {
  id: string; // This is the GUID from backend
  invoiceNumber: string;
  clientName: string;
  invoiceDate: string;
  status: string;
  total: number;
  items: any[];
}

const STATUS_TONE: Record<string, string> = {
  DRAFT: "accent",
  SENT: "blue",
  VIEWED: "blue",
  PAID: "green",
  PARTIALLY_PAID: "amber",
  PARTIAL: "amber",
  OVERDUE: "red",
  CANCELLED: "muted",
};

export default function InvoiceList() {
  const navigate = useNavigate();
  const [invoices, setInvoices] = useState<Invoice[]>([]);

  useEffect(() => {
    fetchInvoices();
  }, []);

  const fetchInvoices = async () => {
    try {
      const data = await getInvoices() as any;
      setInvoices(data || []);
    } catch (err) {
      console.error("Failed to load invoices", err);
    }
  };

  // Shell top bar "Sync" on /invoice/list.
  useEffect(() => {
    const refresh = () => void fetchInvoices();
    window.addEventListener("zodo:workspace-refresh", refresh);
    return () => window.removeEventListener("zodo:workspace-refresh", refresh);
  }, []);

  // --- ACTIONS ---

  const handleDownload = (invoice: Invoice) => {
    downloadInvoicePdf(invoice.id, invoice.invoiceNumber ? `${invoice.invoiceNumber}.pdf` : undefined).catch((error) => {
      console.error("Download error", error);
    });
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this invoice?")) return;

    try {
      await deleteInvoice(id);
      // Remove from UI immediately
      setInvoices(prev => prev.filter(inv => inv.id !== id));
    } catch (error) {
      console.error("Delete error", error);
    }
  };

  const handleEdit = (id: string) => {
    navigate(`/invoice/${id}/edit`);
  };

  return (
    <div className="pl-tpl inv-planora">
      <div className="main quick settled">
        <div className="contacts fin-page inv-page">
          <PageHead title="Invoices" eyebrow="Finance" sub="Manage your billing and payments">
            <button type="button" className="btn accent" onClick={() => navigate('/invoice/create')}>
              <TplIcon name="plus" size={16} stroke={2.4} /> Create New Invoice
            </button>
          </PageHead>

          <Card className="ct-table-card fin-card" d={300}>
            {invoices.length === 0 ? (
              <div className="empty inv-empty">
                <Illustration name="estimateSheet" />
                <strong>No invoices yet</strong>
                <p>Invoices you create for your roofing jobs will be listed here.</p>
                <button type="button" className="btn accent sm" onClick={() => navigate('/invoice/create')}>
                  <TplIcon name="plus" size={15} stroke={2.4} /> Create New Invoice
                </button>
              </div>
            ) : (
              <div className="table-wrap">
                <table className="table ct-table inv-table">
                  <thead>
                    <tr>
                      <th>Invoice #</th>
                      <th>Client</th>
                      <th>Date</th>
                      <th>Status</th>
                      <th className="num">Amount (CAD)</th>
                      <th className="num">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoices.map((inv) => (
                      <tr key={inv.id}>
                        <td>
                          <div className="person">
                            <span className="ct-kpi-ic fin-row-ic" style={{ "--kc": "var(--accent)" } as CSSProperties}>
                              <TplIcon name="receipt" size={18} />
                            </span>
                            <div className="person-text">
                              <strong>{inv.invoiceNumber}</strong>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div className="person">
                            <Avatar name={inv.clientName || "?"} size={30} />
                            <div className="person-text">
                              <strong>{inv.clientName}</strong>
                            </div>
                          </div>
                        </td>
                        <td className="nowrap muted">{new Date(inv.invoiceDate).toLocaleDateString()}</td>
                        <td>
                          <Chip tone={STATUS_TONE[String(inv.status || "").toUpperCase()] || "blue"} dot>
                            {inv.status || 'Saved'}
                          </Chip>
                        </td>
                        <td className="num">
                          <strong>{new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' }).format(inv.total)}</strong>
                        </td>
                        <td className="td-menu">
                          <div className="fin-row-actions">
                            <button type="button" className="icon-btn" onClick={() => handleDownload(inv)} aria-label={`Download ${inv.invoiceNumber}`} title="Download PDF">
                              <TplIcon name="download" size={16} />
                            </button>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <button type="button" className="icon-btn" aria-label={`Actions for ${inv.invoiceNumber}`}>
                                  <TplIcon name="dotsV" size={16} />
                                </button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-48 rounded-md">
                                <DropdownMenuItem onClick={() => handleEdit(inv.id)} className="rounded-md">
                                  <TplIcon name="pencil" size={15} className="mr-2" /> Update
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => handleDelete(inv.id)} className="rounded-md text-destructive focus:text-destructive">
                                  <TplIcon name="trash" size={15} className="mr-2" /> Delete
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
