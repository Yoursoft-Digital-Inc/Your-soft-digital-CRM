import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

/** The fields of a quote the PDF shows (matches the Quotes page model). */
export interface QuotePdfInput {
  quoteNumber: string;
  title?: string;
  clientName?: string;
  clientEmail?: string;
  clientCompany?: string;
  leadName?: string;
  createdAt?: string;
  validUntil?: string;
  currency?: string;
  items: Array<{ description: string; quantity: number; rate: number; amount: number }>;
  subtotal: number;
  tax: number;
  discount: number;
  total: number;
  notes?: string;
  terms?: string;
}

const money = (value: number, currency: string) =>
  `${currency} ${Number(value || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const day = (value?: string) => {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString();
};

export function buildQuotePdf(quote: QuotePdfInput): jsPDF {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const currency = quote.currency || "CAD";

  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.text("ESTIMATE", margin, 20);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.setTextColor(100, 116, 139);
  doc.text(quote.quoteNumber, margin, 27);
  if (quote.title) doc.text(quote.title, margin, 33);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  const recipient = [quote.leadName || quote.clientName, quote.clientCompany, quote.clientEmail].filter(Boolean) as string[];
  doc.setFont("helvetica", "bold");
  doc.text("Prepared for", margin, 44);
  doc.setFont("helvetica", "normal");
  recipient.forEach((line, i) => doc.text(line, margin, 50 + i * 5));

  doc.setFont("helvetica", "bold");
  doc.text("Date", pageWidth - 70, 44);
  doc.text("Valid until", pageWidth - 70, 56);
  doc.setFont("helvetica", "normal");
  doc.text(day(quote.createdAt), pageWidth - 70, 50);
  doc.text(day(quote.validUntil), pageWidth - 70, 62);

  autoTable(doc, {
    startY: Math.max(70, 52 + recipient.length * 5),
    head: [["Description", "Qty", "Rate", "Amount"]],
    body: quote.items.map((item) => [
      item.description || "Item",
      String(item.quantity ?? 0),
      money(item.rate, currency),
      money(item.amount, currency),
    ]),
    theme: "striped",
    headStyles: { fillColor: [8, 145, 178], textColor: [255, 255, 255], fontStyle: "bold" },
    styles: { fontSize: 9, cellPadding: 3 },
    margin: { left: margin, right: margin },
  });

  let y = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 120) + 10;
  const labelX = pageWidth - 80;
  const valueX = pageWidth - margin;
  const rows: Array<[string, string]> = [["Subtotal", money(quote.subtotal, currency)]];
  if (quote.discount > 0) rows.push(["Discount", `- ${money(quote.discount, currency)}`]);
  rows.push(["Tax", money(quote.tax, currency)]);
  for (const [label, value] of rows) {
    doc.text(label, labelX, y);
    doc.text(value, valueX, y, { align: "right" });
    y += 6;
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("Total", labelX, y + 2);
  doc.text(money(quote.total, currency), valueX, y + 2, { align: "right" });
  y += 14;

  doc.setFontSize(9);
  for (const [heading, text] of [["Notes", quote.notes], ["Terms", quote.terms]] as const) {
    if (!text) continue;
    doc.setFont("helvetica", "bold");
    doc.text(heading, margin, y);
    doc.setFont("helvetica", "normal");
    const lines = doc.splitTextToSize(String(text), pageWidth - margin * 2);
    doc.text(lines, margin, y + 5);
    y += 10 + lines.length * 4;
  }
  return doc;
}

export function downloadQuotePdf(quote: QuotePdfInput): void {
  buildQuotePdf(quote).save(`${quote.quoteNumber || "estimate"}.pdf`);
}

export function printQuotePdf(quote: QuotePdfInput): void {
  const doc = buildQuotePdf(quote);
  doc.autoPrint();
  const url = doc.output("bloburl") as unknown as string;
  const printWindow = window.open(url, "_blank");
  if (!printWindow) doc.save(`${quote.quoteNumber || "estimate"}.pdf`);
}
