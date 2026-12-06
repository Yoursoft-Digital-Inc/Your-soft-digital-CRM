import Decimal from "decimal.js-light";

type InvoiceLine = { quantity?: number; rate?: number; unitPrice?: number; amount?: number; lineTotal?: number };
type TaxRates = { gst: number; pst: number; hst: number };
const cents = (value: Decimal) => value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

export function invoiceLineAmount(item: InvoiceLine): number {
  return cents(new Decimal(item.amount ?? item.lineTotal ?? new Decimal(item.quantity ?? 0).times(item.unitPrice ?? item.rate ?? 0))).toNumber();
}

export function invoiceFormTotals(items: InvoiceLine[], discount: number, discountType: string | undefined, rates: TaxRates) {
  const subtotal = items.reduce((sum, item) => sum.plus(invoiceLineAmount(item)), new Decimal(0));
  const discountAmount = cents(discountType === "percentage" ? subtotal.times(discount).dividedBy(100) : new Decimal(discount));
  const invalidDiscount = discountAmount.isNegative() || discountAmount.greaterThan(subtotal);
  const taxable = invalidDiscount ? new Decimal(0) : subtotal.minus(discountAmount);
  const combinedRate = rates.hst > 0 ? new Decimal(rates.hst) : new Decimal(rates.gst).plus(rates.pst);
  const tax = cents(taxable.times(combinedRate).dividedBy(100));
  const gst = rates.hst > 0 ? new Decimal(0) : cents(taxable.times(rates.gst).dividedBy(100));
  // The backend rounds aggregate tax once; assign any split-tax rounding penny to PST.
  const pst = rates.hst > 0 ? new Decimal(0) : tax.minus(gst);
  return {
    subtotal: subtotal.toNumber(), discount: discountAmount.toNumber(), invalidDiscount,
    gst: gst.toNumber(), pst: pst.toNumber(), hst: rates.hst > 0 ? tax.toNumber() : 0,
    total: taxable.plus(tax).toNumber(),
  };
}
