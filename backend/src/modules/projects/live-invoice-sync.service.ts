import { Prisma } from '@prisma/client';
import { prisma } from '../../config/database';
import { toNumber } from './projects.dto';
import { generateTenantInvoiceNumber, getTenantInvoiceDefaults, normalizeCurrency } from '../invoices/invoice-defaults';

const projectInvoiceSyncInclude = {
  client: {
    select: {
      id: true,
      clientName: true,
      primaryEmail: true,
      primaryPhone: true,
      streetAddress: true,
      city: true,
      province: true,
      postalCode: true,
      country: true,
      gstHstNumber: true,
      paymentTerms: true,
      currency: true,
    },
  },
  quote: {
    select: {
      id: true,
      quoteNumber: true,
      subtotal: true,
      taxRate: true,
      taxAmount: true,
      discountAmount: true,
      total: true,
      notes: true,
      terms: true,
      currency: true,
    },
  },
  projectMaterials: {
    orderBy: { createdAt: 'asc' },
  },
  projectLaborEntries: {
    orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
  },
  projectExpenses: {
    orderBy: [{ expenseDate: 'asc' }, { createdAt: 'asc' }],
  },
  invoices: {
    include: {
      client: { select: { id: true, clientName: true } },
      items: { orderBy: { sortOrder: 'asc' } },
    },
    orderBy: { createdAt: 'desc' },
  },
} satisfies Prisma.ProjectInclude;

type ProjectWithInvoiceSyncData = Prisma.ProjectGetPayload<{
  include: typeof projectInvoiceSyncInclude;
}>;

type DraftLineItem = {
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
  taxRate: number | null;
};

function readText(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') return String(value);
  return '';
}

function clampMoney(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}

function decimalOrNull(value: number | null | undefined): Prisma.Decimal | null {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  return new Prisma.Decimal(clampMoney(value));
}

function decimal(value: number | null | undefined): Prisma.Decimal {
  return new Prisma.Decimal(clampMoney(value ?? 0));
}

function getProjectAddress(project: ProjectWithInvoiceSyncData): string {
  return [
    readText(project.jobSiteAddress),
    readText(project.jobSiteCity),
    readText(project.jobSiteState),
    readText(project.jobSiteZip),
  ]
    .filter(Boolean)
    .join(', ');
}

function getInvoiceLineDescription(prefix: string, title: string, secondary?: string | null) {
  const suffix = readText(secondary);
  return suffix ? `${prefix}: ${title} - ${suffix}` : `${prefix}: ${title}`;
}

function getMaterialQuantity(material: Record<string, unknown>): number {
  const quantityUsed = toNumber(material.quantityUsed);
  const quantityNeeded = toNumber(material.quantityNeeded);
  return quantityUsed > 0 ? quantityUsed : quantityNeeded > 0 ? quantityNeeded : 1;
}

function getMaterialUnitPrice(material: Record<string, unknown>): number {
  const sellPrice = toNumber(material.sellPrice);
  if (sellPrice > 0) return sellPrice;

  const quantity = getMaterialQuantity(material);
  const totalCost = toNumber(material.totalCost);
  if (totalCost > 0 && quantity > 0) return totalCost / quantity;

  const unitCost = toNumber(material.unitCost);
  const markup = toNumber(material.markup);
  return markup > 0 ? unitCost * (1 + markup / 100) : unitCost;
}

function parsePaymentTermDays(term: unknown, fallback = 30): number {
  const text = readText(term).toLowerCase();
  const match = text.match(/(\d{1,3})/);
  if (match) return Number(match[1]);
  return fallback;
}

export const AUTO_BUILT_NOTE_PREFIX = 'Auto-built from job';

export function isAutoBuiltDraft(invoice: { status: unknown; notes?: string | null; amountPaid?: unknown }): boolean {
  return (
    invoice.status === 'DRAFT' &&
    typeof invoice.notes === 'string' &&
    invoice.notes.startsWith(AUTO_BUILT_NOTE_PREFIX) &&
    toNumber(invoice.amountPaid) === 0
  );
}

export class LiveInvoiceSyncService {
  async syncProjectInvoiceDraft(
    tenantId: string,
    projectId: string,
    options?: { allowCompletedSync?: boolean },
  ) {
    const project = await prisma.project.findFirst({
      where: { id: projectId, tenantId, deletedAt: null },
      include: projectInvoiceSyncInclude,
    });

    if (!project || !project.clientId || !project.client) {
      return null;
    }

    const isCompleted = project.status === 'COMPLETED' || Boolean(project.isCompleted);
    if (isCompleted && !options?.allowCompletedSync) {
      return project.invoices.find((invoice) => invoice.status === 'DRAFT') ?? project.invoices[0] ?? null;
    }

    const defaults = await getTenantInvoiceDefaults(tenantId);
    const quoteSubtotal = toNumber(project.quote?.subtotal);
    const quoteDiscount = toNumber(project.quote?.discountAmount);
    const quoteTaxRate = project.quote?.taxRate ? toNumber(project.quote.taxRate) : 0;
    // Quotes charge tax on (subtotal - discount); derive the rate on that base.
    const quoteTaxBase = quoteSubtotal - quoteDiscount;
    const derivedTaxRate = project.quote
      ? quoteTaxRate > 0
        ? quoteTaxRate
        : quoteTaxBase > 0
          ? (toNumber(project.quote?.taxAmount) / quoteTaxBase) * 100
          : 0
      : defaults.taxRate;

    const lineItems = this.buildLineItems(project, derivedTaxRate);
    const subtotal = clampMoney(lineItems.reduce((sum, item) => sum + item.amount, 0));
    // Same order as invoices and quotes: discount first, then tax on the rest.
    const discountAmount = clampMoney(Math.min(quoteDiscount, subtotal));
    const taxAmount = clampMoney(((subtotal - discountAmount) * derivedTaxRate) / 100);
    const total = clampMoney(Math.max(subtotal - discountAmount + taxAmount, 0));
    const dueDate = this.buildDueDate(project, defaults.paymentTermsDays);
    const notes = this.buildNotes(project);
    const terms = readText(project.quote?.terms) || defaults.terms || null;
    // Project.currency defaults to USD in the schema, so it is the last resort.
    const currency = normalizeCurrency(
      readText(project.quote?.currency) || readText(project.client.currency) || defaults.currency || readText(project.currency),
      defaults.currency,
    ) as any;

    // Only the draft this service built is kept in sync. Deposit, progress,
    // final and hand-made invoices on the job are never rewritten, and once
    // any of those exist no new 100% draft is added next to them.
    const existingDraft = project.invoices.find((invoice) => isAutoBuiltDraft(invoice)) ?? null;
    if (!existingDraft && project.invoices.length > 0) {
      return project.invoices.find((invoice) => invoice.status === 'DRAFT') ?? project.invoices[0];
    }

    if (!existingDraft) {
      // The user unticked "Generate invoice draft" when creating the job
      // (QA-1 #10): no automatic 100% draft for it.
      const customFields = project.customFields && typeof project.customFields === 'object' && !Array.isArray(project.customFields)
        ? project.customFields as Record<string, any>
        : {};
      const postCreateActions = customFields.postCreateActions && typeof customFields.postCreateActions === 'object'
        ? customFields.postCreateActions
        : {};
      if (postCreateActions.generateInvoice === false) return null;
      // Nothing to bill yet (e.g. a lead converted without a quote): never
      // create a $0.00 invoice (QA-1 #11).
      if (total <= 0) return null;
    }

    if (existingDraft) {
      return prisma.$transaction(async (tx) => {
        await tx.invoiceItem.deleteMany({ where: { invoiceId: existingDraft.id, tenantId: project.tenantId } });
        return tx.invoice.update({
          where: { id_tenantId: { id: existingDraft.id, tenantId: project.tenantId } },
          data: {
            clientId: project.clientId!,
            quoteId: project.quoteId ?? null,
            projectId: project.id,
            currency,
            taxRate: decimalOrNull(derivedTaxRate > 0 ? derivedTaxRate : null),
            subtotal: decimal(subtotal),
            taxAmount: decimal(taxAmount),
            discountAmount: decimal(discountAmount),
            total: decimal(total),
            amountDue: decimal(Math.max(total - toNumber(existingDraft.amountPaid), 0)),
            notes,
            terms,
            items: {
              create: lineItems.map((item, index) => ({
                tenantId: project.tenantId,
                description: item.description,
                quantity: decimal(item.quantity),
                unitPrice: decimal(item.unitPrice),
                amount: decimal(item.amount),
                taxRate: decimalOrNull(item.taxRate),
                sortOrder: index,
              })),
            },
          },
          include: {
            client: { select: { id: true, clientName: true } },
            items: { orderBy: { sortOrder: 'asc' } },
          },
        });
      });
    }

    return prisma.invoice.create({
      data: {
        tenantId,
        invoiceNumber: await this.generateInvoiceNumber(tenantId),
        clientId: project.clientId!,
        quoteId: project.quoteId ?? null,
        projectId: project.id,
        issueDate: new Date(),
        dueDate,
        currency,
        status: 'DRAFT',
        taxRate: decimalOrNull(derivedTaxRate > 0 ? derivedTaxRate : null),
        subtotal: decimal(subtotal),
        taxAmount: decimal(taxAmount),
        discountAmount: decimal(discountAmount),
        total: decimal(total),
        amountPaid: decimal(0),
        amountDue: decimal(total),
        notes,
        terms,
        items: {
          create: lineItems.map((item, index) => ({
            tenantId,
            description: item.description,
            quantity: decimal(item.quantity),
            unitPrice: decimal(item.unitPrice),
            amount: decimal(item.amount),
            taxRate: decimalOrNull(item.taxRate),
            sortOrder: index,
          })),
        },
      },
      include: {
        client: { select: { id: true, clientName: true } },
        items: { orderBy: { sortOrder: 'asc' } },
      },
    });
  }

  private buildLineItems(project: ProjectWithInvoiceSyncData, taxRate: number): DraftLineItem[] {
    const materialItems: DraftLineItem[] = project.projectMaterials.map((material) => {
      const quantity = getMaterialQuantity(material as unknown as Record<string, unknown>);
      const unitPrice = clampMoney(getMaterialUnitPrice(material as unknown as Record<string, unknown>));
      const amount = quantity * unitPrice;
      return {
        description: getInvoiceLineDescription('Material', material.name, material.description),
        quantity,
        unitPrice: clampMoney(unitPrice),
        amount: clampMoney(amount),
        taxRate: taxRate > 0 ? taxRate : null,
      };
    });

    const laborItems: DraftLineItem[] = project.projectLaborEntries
      .filter((entry) => entry.isBillable !== false)
      .map((entry) => {
        const regularHours = toNumber(entry.hoursWorked);
        const overtimeHours = toNumber(entry.overtimeHours);
        const quantity = regularHours + overtimeHours;
        const totalCost = toNumber(entry.totalCost);
        const safeQuantity = quantity > 0 ? quantity : 1;
        const labelDate = entry.date instanceof Date ? entry.date.toISOString().slice(0, 10) : '';
        return {
          description: getInvoiceLineDescription('Labor', entry.workerName, labelDate || entry.description),
          quantity: clampMoney(safeQuantity),
          unitPrice: clampMoney(totalCost / safeQuantity),
          amount: clampMoney(totalCost),
          taxRate: taxRate > 0 ? taxRate : null,
        };
      });

    const addonItems: DraftLineItem[] = project.projectExpenses
      .filter((expense) => expense.billableToClient === true)
      .map((expense) => {
        const amount = toNumber(expense.amount) > 0 ? toNumber(expense.amount) : toNumber(expense.totalAmount);
        return {
          description: getInvoiceLineDescription('Add-on', expense.description, expense.vendor),
          quantity: 1,
          unitPrice: clampMoney(amount),
          amount: clampMoney(amount),
          taxRate: taxRate > 0 ? taxRate : null,
        };
      });

    const items = [...materialItems, ...laborItems, ...addonItems].filter((item) => item.amount > 0);
    if (items.length > 0) {
      return items;
    }

    // A linked quote's subtotal is pre-tax and pre-discount, so tax and the
    // discount are applied exactly once on top of it. contractValue (often
    // the quote's grand total) would charge them a second time.
    const fallbackAmount =
      toNumber(project.quote?.subtotal) > 0
        ? toNumber(project.quote?.subtotal)
        : toNumber(project.contractValue);

    return [
      {
        description: `Roofing job: ${project.name}`,
        quantity: 1,
        unitPrice: clampMoney(fallbackAmount),
        amount: clampMoney(fallbackAmount),
        taxRate: taxRate > 0 ? taxRate : null,
      },
    ];
  }

  private buildDueDate(project: ProjectWithInvoiceSyncData, defaultDays: number): Date {
    const paymentDays = parsePaymentTermDays(project.client?.paymentTerms, defaultDays);
    const baseDate = new Date();
    baseDate.setDate(baseDate.getDate() + paymentDays);
    return baseDate;
  }

  private buildNotes(project: ProjectWithInvoiceSyncData): string | null {
    const address = getProjectAddress(project);
    const sourceNote = readText(project.description) || readText(project.quote?.notes);
    const parts = [
      `${AUTO_BUILT_NOTE_PREFIX} ${readText(project.projectNumber) || project.name}.`,
      address ? `Site: ${address}.` : '',
      sourceNote,
    ].filter(Boolean);
    return parts.length > 0 ? parts.join(' ') : null;
  }

  private async generateInvoiceNumber(tenantId: string): Promise<string> {
    return generateTenantInvoiceNumber(tenantId);
  }
}

export const liveInvoiceSyncService = new LiveInvoiceSyncService();
