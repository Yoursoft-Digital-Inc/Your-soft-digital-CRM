// PDF Report Generator for Roof Estimates
// Uses jspdf + jspdf-autotable to create branded PDF reports

import jsPDF from "jspdf";

interface OtherMaterialPdf {
  name: string;
  qty: number;
  cost: number;
}

interface EstimatePhotoPdf {
  label: string;
  url: string;
}

interface EstimateBrandingPdf {
  companyName?: string | null;
  companyLogoUrl?: string | null;
  companyEmail?: string | null;
  companyPhone?: string | null;
  companyAddress?: string | null;
  companyDomain?: string | null;
}

interface ReportData {
  // Client / Lead
  clientName?: string;
  clientEmail?: string;
  clientPhone?: string;
  clientCompany?: string;
  sourceType?: "client" | "lead" | "manual";

  // Property
  address: string;
  roofAreaSqft: number;
  pitch: string;
  roofType: string;
  stories: number;
  layers: number;
  wastePercent: number;
  measurementSource: string;
  tearOffRequired: boolean;
  confidence: number;
  satelliteImageUrl: string;
  photoUrls?: Array<string | EstimatePhotoPdf>;

  // Materials (qty × unit price)
  shingleType: string;
  shingleQty: number;
  shinglePricePerSq: number;
  underlaymentQty: number;
  underlaymentCost: number;
  iceWaterShieldQty: number;
  iceWaterShieldCost: number;
  ridgeCapQty: number;
  ridgeCapCost: number;
  starterStripQty: number;
  starterStripCost: number;
  flashingQty: number;
  flashingCostWizard: number;
  ventQty: number;
  ventCostWizard: number;
  nailsAccessoriesQty: number;
  nailsAccessoriesCost: number;
  totalMaterialCost: number;
  otherMaterials?: OtherMaterialPdf[];

  // Labor
  laborCostPerSquare: number;
  numberOfLaborers: number;
  daysRequired: number;
  laborRatePerWorker: number;
  totalLaborCost: number;

  // Equipment
  dumpsterCost: number;
  permitCost: number;
  deliveryFee: number;
  equipmentRentalCost: number;
  disposalFee: number;
  totalEquipmentCost: number;

  // Profit / Overhead / Tax
  overheadPercent: number;
  profitMarginPercent: number;
  taxPercent: number;
  overheadAmount: number;
  profitAmount: number;
  taxAmount: number;
  finalEstimatePrice: number;

  // Meta
  estimateId: string;
  createdAt: string;
  notes?: string;
  branding?: EstimateBrandingPdf;
}

const fmt = (n: number) =>
  `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const DEFAULT_OBLIQUE_VIEW_LABELS = ["North View", "East View", "South View", "West View"] as const;

// Load image as base64 data URL
async function loadImageAsBase64(url: string): Promise<string | null> {
  try {
    if (url.startsWith("data:image/")) {
      return url;
    }

    const res = await fetch(url, { mode: "cors" });
    const blob = await res.blob();
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function normalizeReportPhotos(photos?: Array<string | EstimatePhotoPdf>): EstimatePhotoPdf[] {
  return (Array.isArray(photos) ? photos : [])
    .map((photo, index) => {
      if (typeof photo === "string") {
        const url = photo.trim();
        if (!url) return null;
        return {
          label: DEFAULT_OBLIQUE_VIEW_LABELS[index] || `View ${index + 1}`,
          url,
        } satisfies EstimatePhotoPdf;
      }

      if (!photo || typeof photo !== "object") return null;
      const label = String(photo.label || "").trim();
      const url = String(photo.url || "").trim();
      if (!url) return null;

      return {
        label: label || DEFAULT_OBLIQUE_VIEW_LABELS[index] || `View ${index + 1}`,
        url,
      } satisfies EstimatePhotoPdf;
    })
    .filter((photo): photo is EstimatePhotoPdf => Boolean(photo));
}

function getImageFormat(dataUrl: string): "JPEG" | "PNG" | "WEBP" {
  const mimeType = dataUrl.match(/^data:image\/([a-zA-Z0-9+.-]+);/i)?.[1]?.toLowerCase();
  if (mimeType === "png") return "PNG";
  if (mimeType === "webp") return "WEBP";
  return "JPEG";
}

export async function generateEstimatePDF(data: ReportData): Promise<Blob> {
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
  const companyName = data.branding?.companyName?.trim() || "ZODO CRM";
  const dateStr = data.createdAt
    ? new Date(data.createdAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })
    : new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  const estimateNumber = (data.estimateId || "NEW").slice(0, 8).toUpperCase();
  const roofSq = data.roofAreaSqft / 100;
  const pricePer = roofSq > 0 ? data.finalEstimatePrice / roofSq : 0;
  const subtotal = data.totalMaterialCost + data.totalLaborCost + data.totalEquipmentCost;
  const obliqueImages = normalizeReportPhotos(data.photoUrls).slice(0, 4);
  const logoData = data.branding?.companyLogoUrl ? await loadImageAsBase64(data.branding.companyLogoUrl) : null;

  const drawContainedImage = (imageData: string, x: number, yPos: number, maxWidth: number, maxHeight: number) => {
    const imageProps = doc.getImageProperties(imageData);
    const scale = Math.min(maxWidth / imageProps.width, maxHeight / imageProps.height);
    const renderWidth = imageProps.width * scale;
    const renderHeight = imageProps.height * scale;
    const offsetX = x + ((maxWidth - renderWidth) / 2);
    const offsetY = yPos + ((maxHeight - renderHeight) / 2);

    doc.addImage(imageData, getImageFormat(imageData), offsetX, offsetY, renderWidth, renderHeight);
  };

  const drawCoverImage = (imageData: string, x: number, yPos: number, width: number, height: number) => {
    const imageProps = doc.getImageProperties(imageData);
    const scale = Math.max(width / imageProps.width, height / imageProps.height);
    const renderWidth = imageProps.width * scale;
    const renderHeight = imageProps.height * scale;
    const offsetX = x + ((width - renderWidth) / 2);
    const offsetY = yPos + ((height - renderHeight) / 2);
    doc.addImage(imageData, getImageFormat(imageData), offsetX, offsetY, renderWidth, renderHeight);
  };

  const card = (x: number, yPos: number, width: number, height: number, fill = panel) => {
    doc.setFillColor(...fill);
    doc.setDrawColor(...border);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, yPos, width, height, 2, 2, "FD");
  };

  const headerText = (label: string, x: number, yPos: number, size = 9) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(size);
    doc.setTextColor(...navy);
    doc.text(label.toUpperCase(), x, yPos);
  };

  const drawLogoMark = (x: number, yPos: number) => {
    if (logoData) {
      drawContainedImage(logoData, x, yPos - 7, 18, 12);
      return;
    }
    doc.setDrawColor(...navy);
    doc.setLineWidth(1.4);
    doc.line(x, yPos, x + 8, yPos - 8);
    doc.line(x + 8, yPos - 8, x + 17, yPos);
    doc.line(x + 3, yPos, x + 3, yPos - 5);
    doc.line(x + 14, yPos, x + 14, yPos - 5);
    doc.setLineWidth(0.9);
    doc.line(x + 7, yPos, x + 7, yPos - 3.5);
    doc.line(x + 10, yPos, x + 10, yPos - 3.5);
  };

  const drawPageFooter = (page: number, total: number) => {
    const footerY = pageH - 11;
    doc.setDrawColor(...navy);
    doc.setLineWidth(0.35);
    doc.line(margin, footerY - 5, pageW - margin, footerY - 5);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...navy);
    doc.text(`${companyName}  -  ${dateStr}`, margin, footerY);
    doc.setFillColor(...navy);
    doc.roundedRect(pageW - margin - 24, footerY - 4.5, 24, 7, 1.2, 1.2, "F");
    doc.setTextColor(...white);
    doc.setFont("helvetica", "bold");
    doc.text(`Page ${page} of ${total}`, pageW - margin - 12, footerY, { align: "center" });
  };

  const drawInfoBox = (yPos: number) => {
    card(margin, yPos, contentW, 16, [245, 249, 255]);
    doc.setDrawColor(...navy2);
    doc.circle(margin + 7, yPos + 7.3, 2.3, "S");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.setTextColor(...navy);
    doc.text("i", margin + 7, yPos + 8.4, { align: "center" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...text);
    doc.text("This estimate is valid for 30 days from the date of issue.", margin + 14, yPos + 6);
    doc.text("Prices may vary based on material availability and site conditions.", margin + 14, yPos + 11);
  };

  const drawImageBox = async (label: string, imageUrl: string, x: number, yPos: number, width: number, height: number) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.setTextColor(...navy2);
    doc.text(label, x + width / 2, yPos - 3, { align: "center" });
    doc.setFillColor(...panel2);
    doc.setDrawColor(...border);
    doc.roundedRect(x, yPos, width, height, 1.6, 1.6, "FD");
    if (!imageUrl) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
      doc.setTextColor(...muted);
      doc.text("Image unavailable", x + width / 2, yPos + height / 2, { align: "center" });
      return;
    }
    const imageData = await loadImageAsBase64(imageUrl);
    if (imageData) {
      drawCoverImage(imageData, x, yPos, width, height);
    } else {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
      doc.setTextColor(...muted);
      doc.text("Image unavailable", x + width / 2, yPos + height / 2, { align: "center" });
    }
  };

  const drawStatCard = (x: number, yPos: number, width: number, height: number, label: string, value: string, subValue?: string) => {
    card(x, yPos, width, height, [250, 252, 255]);
    doc.setDrawColor(...navy2);
    doc.rect(x + 5, yPos + 5.2, 3.2, 3.2, "S");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...navy);
    doc.text(label, x + 14, yPos + 7);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(...text);
    doc.text(value, x + 14, yPos + 14);
    if (subValue) {
      doc.setFontSize(7);
      doc.text(subValue, x + 14, yPos + 18);
    }
  };

  const drawPageOneHeader = () => {
    drawLogoMark(margin, 18);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.setTextColor(...text);
    doc.text(companyName, margin + 21, 17);
    doc.setFontSize(18);
    doc.setTextColor(...navy);
    doc.text("ROOF ESTIMATE REPORT", margin, 31);
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    doc.text(`Estimate ID: ${estimateNumber}    |    Date: ${dateStr}`, margin, 39);

    const contactX = 132;
    doc.setFontSize(9);
    headerText("Contact Information", contactX + 9, 17);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...text);
    doc.setFontSize(7.5);
    doc.text("Name:", contactX, 28);
    doc.text("Email:", contactX, 35);
    doc.text("Property Address:", contactX, 42);
    doc.setFont("helvetica", "normal");
    doc.text(data.clientName || "Client", contactX + 16, 28);
    doc.text(data.clientEmail || "-", contactX + 16, 35);
    const addressLines = doc.splitTextToSize(data.address || "-", 55);
    doc.text(addressLines.slice(0, 3), contactX, 49);
  };

  const drawPageTwoHeader = () => {
    drawLogoMark(margin, 17);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(...text);
    doc.text(companyName, margin + 21, 16);
    doc.setFontSize(12);
    doc.setTextColor(...navy);
    doc.text("ROOF ESTIMATE REPORT", pageW - margin, 16, { align: "right" });
    doc.setFontSize(7.5);
    doc.text(`Estimate ID: ${estimateNumber}   |   Date: ${dateStr}`, pageW - margin, 25, { align: "right" });
  };

  // Page 1
  drawPageOneHeader();
  drawInfoBox(49);

  card(margin, 70, contentW, 116, white);
  headerText("EagleView Imagery", margin + 5, 78, 9);
  const sourceLabel = data.measurementSource === "eagleview" ? "EagleView" :
    data.measurementSource === "ai_satellite" ? "AI Satellite" :
    data.measurementSource === "ai_segmented" ? "AI Segmented" : "Satellite";
  if (data.satelliteImageUrl) {
    await drawImageBox("Ortho View", data.satelliteImageUrl, margin + 5, 94, 88, 88);
  }
  const smallW = 45;
  const smallH = 39;
  const startX = margin + 98;
  const startY = 94;
  for (let i = 0; i < 4; i += 1) {
    const image = obliqueImages[i];
    const x = startX + (i % 2) * (smallW + 5);
    const yPos = startY + Math.floor(i / 2) * (smallH + 15);
    if (image) {
      await drawImageBox(image.label, image.url, x, yPos, smallW, smallH);
    } else {
      await drawImageBox(DEFAULT_OBLIQUE_VIEW_LABELS[i], "", x, yPos, smallW, smallH);
    }
  }
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(...navy);
  doc.text(`Source: ${sourceLabel}   |   Confidence: ${data.confidence ? `${data.confidence.toFixed(0)}%` : "N/A"}`, margin + 5, 181);

  card(margin, 192, contentW, 69, white);
  headerText("Property Details", margin + 12, 201, 8.5);
  const cardGap = 5;
  const statW = (contentW - 20 - cardGap * 2) / 3;
  const statX = margin + 5;
  const statY = 205;
  const roofType = data.roofType ? data.roofType.charAt(0).toUpperCase() + data.roofType.slice(1) : "-";
  const stats = [
    ["Roof Area", data.roofAreaSqft.toLocaleString(undefined, { maximumFractionDigits: 2 }), "sq ft"],
    ["Roof Squares", roofSq.toFixed(1)],
    ["Pitch", data.pitch || "-"],
    ["Roof Type", roofType],
    ["Stories", String(data.stories || "-")],
    ["Layers", String(data.layers || "-")],
    ["Waste Factor", `${data.wastePercent || 0}%`],
    ["Tear-Off", data.tearOffRequired ? "Yes" : "No"],
  ];
  stats.forEach((item, index) => {
    const row = Math.floor(index / 3);
    const col = index % 3;
    const width = index > 5 ? (contentW - 15 - cardGap) / 2 : statW;
    const x = index > 5 ? margin + 5 + (index - 6) * (width + cardGap) : statX + col * (statW + cardGap);
    const yPos = statY + row * 22;
    drawStatCard(x, yPos, width, 18, item[0], item[1], item[2]);
  });

  doc.addPage();
  drawPageTwoHeader();

  type MatRow = [string, string, string, string];
  const matRows: MatRow[] = [];

  const addMatRow = (name: string, qty: number, unitPrice: number) => {
    const line = qty * unitPrice;
    if (unitPrice > 0 || qty > 1) {
      matRows.push([name, String(qty), fmt(unitPrice), fmt(line)]);
    }
  };

  addMatRow(`Shingles (${data.shingleType})`, data.shingleQty || 1, data.shinglePricePerSq);
  addMatRow("Underlayment", data.underlaymentQty || 1, data.underlaymentCost);
  addMatRow("Ice & Water Shield", data.iceWaterShieldQty || 1, data.iceWaterShieldCost);
  addMatRow("Ridge Cap", data.ridgeCapQty || 1, data.ridgeCapCost);
  addMatRow("Starter Strip", data.starterStripQty || 1, data.starterStripCost);
  addMatRow("Flashing", data.flashingQty || 1, data.flashingCostWizard);
  addMatRow("Vents", data.ventQty || 1, data.ventCostWizard);
  addMatRow("Nails & Accessories", data.nailsAccessoriesQty || 1, data.nailsAccessoriesCost);

  if (data.otherMaterials?.length) {
    data.otherMaterials.forEach((m) => {
      if (m.name && (m.cost > 0 || m.qty > 1)) {
        matRows.push([m.name, String(m.qty || 1), fmt(m.cost), fmt((m.qty || 1) * m.cost)]);
      }
    });
  }

  // If all prices are 0, show at least the header
  if (matRows.length === 0) {
    matRows.push(["No materials entered", "-", "-", "$0.00"]);
  }

  const leftX = margin;
  const leftW = 108;
  const gap = 6;
  const rightX = leftX + leftW + gap;
  const rightW = contentW - leftW - gap;

  const drawSimpleTable = (
    x: number,
    yPos: number,
    width: number,
    height: number,
    title: string,
    columns: string[],
    rows: string[][],
    totalLabel: string,
    totalValue: string,
  ) => {
    card(x, yPos, width, height, white);
    headerText(title, x + 13, yPos + 10, 8.5);
    doc.setFillColor(...panel2);
    doc.rect(x, yPos + 18, width, 14, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.setTextColor(...text);
    const colWidths = [width * 0.48, width * 0.16, width * 0.18, width * 0.18];
    let cx = x + 6;
    columns.forEach((col, index) => {
      doc.text(col, cx, yPos + 27);
      cx += colWidths[index];
    });
    doc.setFont("helvetica", "normal");
    rows.slice(0, 4).forEach((row, rowIndex) => {
      const ry = yPos + 45 + rowIndex * 10;
      cx = x + 6;
      doc.setTextColor(...muted);
      row.forEach((cell, index) => {
        const align = index > 1 ? "right" : "left";
        const tx = align === "right" ? cx + colWidths[index] - 4 : cx;
        doc.text(cell, tx, ry, { align });
        cx += colWidths[index];
      });
    });
    doc.setFillColor(...panel2);
    doc.rect(x, yPos + height - 18, width, 18, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(...navy);
    doc.text(totalLabel, x + 6, yPos + height - 8);
    doc.text(totalValue, x + width - 6, yPos + height - 8, { align: "right" });
  };

  drawSimpleTable(leftX, 38, leftW, 64, "Materials", ["Material", "Qty", "Unit Price", "Line Total"], matRows, "Total Materials", fmt(data.totalMaterialCost));

  card(leftX, 110, leftW, 78, white);
  headerText("Labor Detail", leftX + 13, 121, 8.5);
  doc.setFillColor(...panel2);
  doc.rect(leftX, 128, leftW, 14, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.setTextColor(...text);
  doc.text("Description", leftX + 6, 137);
  doc.text("Value", leftX + leftW - 8, 137, { align: "right" });
  const laborRows = [
    ["Number of Workers", String(data.numberOfLaborers || 0)],
    ["Days Required", String(data.daysRequired || 0)],
    ["Rate per Worker / Day", fmt(data.laborRatePerWorker || 0)],
  ];
  doc.setFont("helvetica", "normal");
  laborRows.forEach((row, index) => {
    const ry = 153 + index * 13;
    doc.setDrawColor(...border);
    doc.line(leftX, ry - 7, leftX + leftW, ry - 7);
    doc.setTextColor(...muted);
    doc.text(row[0], leftX + 6, ry);
    doc.setTextColor(...text);
    doc.text(row[1], leftX + leftW - 8, ry, { align: "right" });
  });
  doc.setFillColor(...panel2);
  doc.rect(leftX, 174, leftW, 14, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(...navy);
  doc.text("Total Labor", leftX + 6, 183);
  doc.text(fmt(data.totalLaborCost), leftX + leftW - 8, 183, { align: "right" });

  card(rightX, 38, rightW, 153, white);
  headerText("Estimate Summary", rightX + 13, 50, 8.5);
  card(rightX + 8, 58, rightW - 16, 62, [250, 252, 255]);
  const summaryRows = [
    [`Subtotal`, fmt(subtotal), "(Materials + Labor + Extras)"],
    [`Overhead (${data.overheadPercent}%)`, fmt(data.overheadAmount)],
    [`Profit Margin (${data.profitMarginPercent}%)`, fmt(data.profitAmount)],
    [`Tax (${data.taxPercent}%)`, fmt(data.taxAmount)],
  ];
  summaryRows.forEach((row, index) => {
    const ry = 70 + index * 14;
    doc.setDrawColor(...border);
    if (index > 0) doc.line(rightX + 12, ry - 7, rightX + rightW - 12, ry - 7);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...text);
    doc.text(row[0], rightX + 13, ry);
    if (row[2]) {
      doc.setFontSize(6.5);
      doc.text(row[2], rightX + 13, ry + 5);
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.text(row[1], rightX + rightW - 13, ry, { align: "right" });
  });
  doc.setFillColor(...navy);
  doc.roundedRect(rightX + 8, 124, rightW - 16, 31, 2, 2, "F");
  doc.setTextColor(...white);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("TOTAL ESTIMATE", rightX + rightW / 2, 135, { align: "center" });
  doc.setFontSize(19);
  doc.text(fmt(data.finalEstimatePrice), rightX + rightW / 2, 149, { align: "center" });
  card(rightX + 8, 161, rightW - 16, 22, [250, 252, 255]);
  doc.setFontSize(9);
  doc.setTextColor(...navy);
  doc.text(`Price per square: ${fmt(pricePer)}`, rightX + 36, 171);
  doc.text(`|  ${roofSq.toFixed(1)} roof squares`, rightX + 36, 179);

  card(margin, 199, contentW, 43, white);
  headerText("Notes", margin + 13, 211, 8.5);
  card(margin + 5, 218, contentW - 10, 19, [250, 252, 255]);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...text);
  const noteLines = doc.splitTextToSize(data.notes?.trim() || "No notes entered.", contentW - 20);
  doc.text(noteLines.slice(0, 4), margin + 10, 226);
  drawInfoBox(246);

  doc.setPage(1);
  drawPageFooter(1, 2);
  doc.setPage(2);
  drawPageFooter(2, 2);

  return doc.output("blob");
}

export function downloadPDFBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
