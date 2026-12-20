import { prisma } from '../../config/database';
import { nextDocumentNumber } from '../../common/utils/document-number';

// Tenant invoice settings (Settings › Invoices / onboarding) used by every
// automatic invoice: currency, number prefix, deposit percentage, sales tax
// and payment terms. Automatic invoices previously hard-coded 33%, USD and
// no tax regardless of what the tenant configured.

export type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'CAD' | 'AUD' | 'INR' | 'JPY' | 'CNY';

const CURRENCIES: CurrencyCode[] = ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'INR', 'JPY', 'CNY'];

export interface TenantInvoiceDefaults {
    currency: CurrencyCode;
    invoicePrefix: string;
    /** 0-100 */
    depositPercent: number;
    /** Combined sales-tax rate, 0-100 (HST, or GST + PST when PST is enabled). */
    taxRate: number;
    paymentTermsDays: number;
    terms: string | null;
}

export const FALLBACK_INVOICE_DEFAULTS: TenantInvoiceDefaults = {
    currency: 'CAD',
    invoicePrefix: 'INV-',
    depositPercent: 30,
    taxRate: 0,
    paymentTermsDays: 14,
    terms: null,
};

function clampPercent(value: unknown, fallback: number): number {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(100, Math.max(0, n));
}

export function normalizeCurrency(value: unknown, fallback: CurrencyCode = 'CAD'): CurrencyCode {
    const code = String(value || '').trim().toUpperCase() as CurrencyCode;
    return CURRENCIES.includes(code) ? code : fallback;
}

export async function getTenantInvoiceDefaults(tenantId: string): Promise<TenantInvoiceDefaults> {
    let settings: { currency: unknown; invoicePrefix: string | null; invoiceTerms: string | null; integrations: unknown } | null = null;
    try {
        settings = await prisma.tenantSettings.findUnique({
            where: { tenantId },
            select: { currency: true, invoicePrefix: true, invoiceTerms: true, integrations: true },
        });
    } catch {
        settings = null;
    }
    if (!settings) return { ...FALLBACK_INVOICE_DEFAULTS };

    const integrations = (settings.integrations && typeof settings.integrations === 'object'
        ? settings.integrations
        : {}) as Record<string, any>;
    const invoice = (integrations.invoiceSettings && typeof integrations.invoiceSettings === 'object'
        ? integrations.invoiceSettings
        : {}) as Record<string, any>;

    const hst = clampPercent(invoice.hstRate, 0);
    const gst = clampPercent(invoice.gstRate, 0);
    const pst = invoice.enablePst === false ? 0 : clampPercent(invoice.pstRate, 0);
    const taxRate = hst > 0 ? hst : Math.min(100, gst + pst);

    return {
        currency: normalizeCurrency(settings.currency, FALLBACK_INVOICE_DEFAULTS.currency),
        invoicePrefix: String(invoice.invoicePrefix || settings.invoicePrefix || 'INV-').trim().slice(0, 20) || 'INV-',
        depositPercent: clampPercent(invoice.defaultDepositPercent, FALLBACK_INVOICE_DEFAULTS.depositPercent),
        taxRate,
        paymentTermsDays: Math.min(120, Math.max(0, Math.round(Number(invoice.paymentTermsDays ?? 14)) || 0)),
        terms: settings.invoiceTerms || null,
    };
}

/** Next free invoice number for the tenant's configured prefix. */
export async function generateTenantInvoiceNumber(tenantId: string, prefix?: string): Promise<string> {
    const resolvedPrefix = prefix ?? (await getTenantInvoiceDefaults(tenantId)).invoicePrefix;
    const existing = await prisma.invoice.findMany({
        where: { tenantId, invoiceNumber: { startsWith: resolvedPrefix } },
        select: { invoiceNumber: true },
    });
    return nextDocumentNumber(resolvedPrefix, existing.map((row) => row.invoiceNumber));
}
