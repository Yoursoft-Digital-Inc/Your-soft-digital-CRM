// Jurisdiction labels only, checked against CRA 2026-09-19. Never infer a rate from location.
export const CANADIAN_TAX_SOURCE = "https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/gst-hst-businesses/charge-collect-which-rate/calculator.html";

export const canadianProvinces = [
  { code: "AB", name: "Alberta", taxType: "GST" },
  { code: "BC", name: "British Columbia", taxType: "GST+PST" },
  { code: "MB", name: "Manitoba", taxType: "GST+PST" },
  { code: "NB", name: "New Brunswick", taxType: "HST" },
  { code: "NL", name: "Newfoundland and Labrador", taxType: "HST" },
  { code: "NS", name: "Nova Scotia", taxType: "HST" },
  { code: "NT", name: "Northwest Territories", taxType: "GST" },
  { code: "NU", name: "Nunavut", taxType: "GST" },
  { code: "ON", name: "Ontario", taxType: "HST" },
  { code: "PE", name: "Prince Edward Island", taxType: "HST" },
  { code: "QC", name: "Quebec", taxType: "GST+QST" },
  { code: "SK", name: "Saskatchewan", taxType: "GST+PST" },
  { code: "YT", name: "Yukon", taxType: "GST" },
];

export interface InvoiceTaxSettings {
  taxCountry?: string;
  taxRegion?: string;
  gstRate?: number;
  pstRate?: number;
  hstRate?: number;
  enablePst?: boolean;
}

export function getInvoiceTaxDefaults(settings: InvoiceTaxSettings) {
  const rate = (value: number | undefined) => Number.isFinite(Number(value)) ? Math.min(100, Math.max(0, Number(value))) : 0;
  const hst = rate(settings.hstRate);
  return {
    gst: hst > 0 ? 0 : rate(settings.gstRate),
    pst: hst > 0 || settings.enablePst === false ? 0 : rate(settings.pstRate),
    hst,
  };
}

export function getRecordedInvoiceTaxRate(invoice: { taxRate?: unknown; taxAmount?: unknown }): number | null {
  if (invoice.taxRate == null) return Number(invoice.taxAmount || 0) === 0 ? 0 : null;
  const rate = Number(invoice.taxRate);
  return Number.isFinite(rate) && rate >= 0 && rate <= 100 ? rate : null;
}
