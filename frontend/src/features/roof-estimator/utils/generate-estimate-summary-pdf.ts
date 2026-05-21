import jsPDF from "jspdf";

interface EstimateSummaryBranding {
  companyName: string;
  companyLogoUrl?: string | null;
  companyPhone?: string | null;
  companyEmail?: string | null;
  companyAddress?: string | null;
}

interface EstimateSummaryPhoto {
  label: string;
  url: string;
}

export interface EstimateSummaryPdfInput {
  estimateNumber: string;
  createdAt: string;
  branding: EstimateSummaryBranding;
  client: {
    name: string;
    company?: string;
    email?: string;
    phone?: string;
  };
  property: {
    address: string;
    roofAreaSqft: number;
    roofSquares: number;
    pitch: string;
    roofType: string;
    stories: number;
    layers: number;
    shingleType: string;
  };
  pricing: {
    materials: number;
    labor: number;
    equipment: number;
    overheadLabel: string;
    overheadAmount: number;
    profitLabel: string;
    profitAmount: number;
    taxLabel: string;
    taxAmount: number;
    total: number;
    pricePerSquare: number;
  };
  imagery?: {
    orthoUrl?: string;
    obliqueImages?: EstimateSummaryPhoto[];
  };
  notes?: string;
}

export interface EstimateSummaryPdfResult {
  fileName: string;
  blob: Blob;
}

const money = (value: number) =>
  `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

async function loadImageAsBase64(url?: string | null): Promise<string | null> {
  if (!url) return null;
  if (url.startsWith("data:image/")) return url;

  try {
    const response = await fetch(url, { mode: "cors" });
    const blob = await response.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function getImageFormat(dataUrl: string): "JPEG" | "PNG" | "WEBP" {
  const mimeType = dataUrl.match(/^data:image\/([a-zA-Z0-9+.-]+);/i)?.[1]?.toLowerCase();
  if (mimeType === "png") return "PNG";
  if (mimeType === "webp") return "WEBP";
  return "JPEG";
}

function safeFileName(value: string): string {
  const normalized = value.trim() || "quote";
  return normalized.replace(/[^a-zA-Z0-9._-]+/g, "_");
}

export async function buildEstimateSummaryPdf(input: EstimateSummaryPdfInput): Promise<EstimateSummaryPdfResult> {
  const doc = new jsPDF("p", "mm", "letter");
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 9;
  const contentW = pageW - margin * 2;

  const navy = [0, 45, 105] as [number, number, number];
  const navy2 = [0, 62, 138] as [number, number, number];
  const text = [7, 20, 48] as [number, number, number];
  const muted = [38, 63, 108] as [number, number, number];
  const border = [209, 224, 247] as [number, number, number];
  const panel = [248, 251, 255] as [number, number, number];
  const panel2 = [242, 247, 255] as [number, number, number];
  const white = [255, 255, 255] as [number, number, number];

  const companyName = input.branding.companyName?.trim() || "ZODO CRM";
  const quoteNumber = input.estimateNumber || "Quote";
  const issuedDate = input.createdAt
    ? new Date(input.createdAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })
    : new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  const logoData = await loadImageAsBase64(input.branding.companyLogoUrl || null);
  const obliqueImages = Array.isArray(input.imagery?.obliqueImages) ? input.imagery.obliqueImages.slice(0, 4) : [];
  const displayLabor = input.pricing.labor + input.pricing.profitAmount;
  const displaySubtotal = input.pricing.materials + displayLabor + input.pricing.equipment;
  const acceptanceTotal = input.pricing.total;

  const drawContainedImage = (imageData: string, x: number, y: number, maxWidth: number, maxHeight: number) => {
    const props = doc.getImageProperties(imageData);
    const scale = Math.min(maxWidth / props.width, maxHeight / props.height);
    const renderWidth = props.width * scale;
    const renderHeight = props.height * scale;
    const offsetX = x + ((maxWidth - renderWidth) / 2);
    const offsetY = y + ((maxHeight - renderHeight) / 2);
    doc.addImage(imageData, getImageFormat(imageData), offsetX, offsetY, renderWidth, renderHeight);
  };

  const card = (x: number, y: number, width: number, height: number, fill = panel) => {
    doc.setFillColor(...fill);
    doc.setDrawColor(...border);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, y, width, height, 2, 2, "FD");
  };

  const heading = (label: string, x: number, y: number, size = 9) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(size);
    doc.setTextColor(...navy);
    doc.text(label.toUpperCase(), x, y);
  };

  const drawLogo = (x: number, y: number) => {
    if (logoData) {
      drawContainedImage(logoData, x, y - 8, 18, 14);
    }
  };

  const footer = (page: number, total: number) => {
    const y = pageH - 11;
    doc.setDrawColor(...navy);
    doc.setLineWidth(0.35);
    doc.line(margin, y - 5, pageW - margin, y - 5);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...navy);
    doc.text(`${companyName}  -  ${issuedDate}  -  Quote ID: ${quoteNumber}`, margin, y);
    doc.setFont("helvetica", "bold");
    doc.text("Powered by Zodo", pageW / 2, y, { align: "center" });
    doc.setFillColor(...navy);
    doc.roundedRect(pageW - margin - 24, y - 4.5, 24, 7, 1.2, 1.2, "F");
    doc.setTextColor(...white);
    doc.text(`Page ${page} of ${total}`, pageW - margin - 12, y, { align: "center" });
  };

  const header = () => {
    drawLogo(margin, 18);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.setTextColor(...text);
    doc.text(companyName, margin + (logoData ? 21 : 0), 17);
    doc.setFontSize(18);
    doc.setTextColor(...navy);
    doc.text("ROOFING QUOTE", margin, 31);
    doc.setFontSize(8);
    doc.text(`Quote ID: ${quoteNumber}    |    Date: ${issuedDate}`, margin, 39);

    const contactX = 132;
    heading("Prepared For", contactX, 17, 9);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(...text);
    doc.text("Name:", contactX, 28);
    doc.text("Email:", contactX, 35);
    doc.text("Property Address:", contactX, 42);
    doc.setFont("helvetica", "normal");
    doc.text(input.client.name || "Client", contactX + 16, 28);
    doc.text(input.client.email || "-", contactX + 16, 35);
    const addressLines = doc.splitTextToSize(input.property.address || "-", 55);
    doc.text(addressLines.slice(0, 3), contactX, 49);
  };

  const headerPageTwo = () => {
    drawLogo(margin, 17);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(...text);
    doc.text(companyName, margin + (logoData ? 21 : 0), 16);
    doc.setTextColor(...navy);
    doc.text("ROOFING QUOTE", pageW - margin, 16, { align: "right" });
    doc.setFontSize(7.5);
    doc.text(`Quote ID: ${quoteNumber}   |   Date: ${issuedDate}`, pageW - margin, 25, { align: "right" });
  };

  const imageBox = async (label: string, url: string | undefined, x: number, y: number, width: number, height: number) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.setTextColor(...navy2);
    doc.text(label, x + width / 2, y - 3, { align: "center" });
    card(x, y, width, height, panel2);
    const imageData = await loadImageAsBase64(url || null);
    if (imageData) {
      doc.setFillColor(...white);
      doc.rect(x + 1, y + 1, width - 2, height - 2, "F");
      drawContainedImage(imageData, x + 1.5, y + 1.5, width - 3, height - 3);
    } else {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
      doc.setTextColor(...muted);
      doc.text("Image unavailable", x + width / 2, y + height / 2, { align: "center" });
    }
  };

  const statCard = (x: number, y: number, width: number, height: number, label: string, value: string, subValue?: string) => {
    card(x, y, width, height, [250, 252, 255]);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...navy);
    doc.text(label, x + 6, y + 7);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...text);
    doc.text(value, x + 6, y + 14);
    if (subValue) {
      doc.setFontSize(7);
      doc.text(subValue, x + 6, y + 18);
    }
  };

  header();

  card(margin, 55, contentW, 24, [245, 249, 255]);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...text);
  doc.text("This quote is valid for 30 days from the date of issue.", margin + 7, 64);
  doc.text("Final scope may change after site conditions, permits, and material availability are confirmed.", margin + 7, 71);

  card(margin, 86, contentW, 74, white);
  heading("Project Snapshot", margin + 5, 95, 9);
  const statGap = 5;
  const statW = (contentW - 10 - statGap * 2) / 3;
  const statY = 101;
  [
    ["Roof Area", input.property.roofAreaSqft.toLocaleString(undefined, { maximumFractionDigits: 2 }), "sq ft"],
    ["Roof Squares", input.property.roofSquares.toFixed(1)],
    ["Pitch", input.property.pitch || "-"],
    ["Roof Type", input.property.roofType || "-"],
    ["Stories", String(input.property.stories || "-")],
    ["Layers", String(input.property.layers || "-")],
    ["Material", input.property.shingleType || "-"],
  ].forEach((item, index) => {
    const row = Math.floor(index / 3);
    const col = index % 3;
    const width = index > 5 ? contentW - 10 : statW;
    const x = index > 5 ? margin + 5 : margin + 5 + col * (statW + statGap);
    statCard(x, statY + row * 22, width, 18, item[0], item[1], item[2]);
  });

  card(margin, 168, contentW, 84, white);
  heading("Quote Summary", margin + 5, 178, 9);
  const leftX = margin + 7;
  const rightX = pageW - margin - 7;
  const rows = [
    ["Materials", money(input.pricing.materials)],
    ["Labor & Installation", money(displayLabor)],
    ["Equipment / Permits / Extras", money(input.pricing.equipment)],
    ["Overhead", money(input.pricing.overheadAmount)],
    [input.pricing.taxLabel || "Tax", money(input.pricing.taxAmount)],
  ];
  rows.forEach((row, index) => {
    const y = 190 + index * 9;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...muted);
    doc.text(row[0], leftX, y);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...text);
    doc.text(row[1], rightX, y, { align: "right" });
  });
  doc.setDrawColor(...border);
  doc.line(leftX, 235, rightX, 235);
  doc.setFillColor(...navy);
  doc.roundedRect(margin + 7, 239, contentW - 14, 24, 2, 2, "F");
  doc.setTextColor(...white);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("TOTAL QUOTE", pageW / 2, 249, { align: "center" });
  doc.setFontSize(18);
  doc.text(money(acceptanceTotal), pageW / 2, 260, { align: "center" });

  doc.addPage();
  headerPageTwo();

  card(margin, 38, contentW, 90, white);
  heading("Property Imagery", margin + 5, 48, 9);
  await imageBox("Ortho View", input.imagery?.orthoUrl, margin + 5, 64, 84, 52);
  const smallW = 42;
  const smallH = 22;
  const startX = margin + 96;
  const startY = 64;
  for (let index = 0; index < 4; index += 1) {
    const image = obliqueImages[index];
    const x = startX + (index % 2) * (smallW + 6);
    const y = startY + Math.floor(index / 2) * (smallH + 14);
    await imageBox(image?.label || `View ${index + 1}`, image?.url, x, y, smallW, smallH);
  }

  card(margin, 136, contentW, 42, white);
  heading("Notes", margin + 5, 147, 9);
  card(margin + 5, 153, contentW - 10, 19, [250, 252, 255]);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...text);
  doc.text(doc.splitTextToSize(input.notes?.trim() || "No additional notes.", contentW - 20).slice(0, 4), margin + 10, 161);

  card(margin, 185, contentW, 55, white);
  heading("Acceptance & Signature", margin + 5, 196, 9);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...text);
  doc.text(
    doc.splitTextToSize(`I approve this roofing quote for ${money(acceptanceTotal)} and authorize ${companyName} to proceed according to the agreed scope and schedule.`, contentW - 12),
    margin + 6,
    205,
  );
  doc.setDrawColor(...navy);
  doc.setLineWidth(0.4);
  doc.line(margin + 8, 229, margin + 88, 229);
  doc.line(margin + 110, 229, pageW - margin - 8, 229);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(...muted);
  doc.text("Customer Signature", margin + 8, 235);
  doc.text("Date", margin + 110, 235);

  footer(1, 2);
  doc.setPage(2);
  footer(2, 2);

  const fileName = `${safeFileName(quoteNumber)}.pdf`;
  return {
    fileName,
    blob: doc.output("blob") as Blob,
  };
}
