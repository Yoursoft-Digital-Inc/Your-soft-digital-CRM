// QA #26 (over-invoicing: 100% draft + 34% final + another on every re-entry),
// #57 (invoice from a signed quote charges tax and discount twice, in USD) and
// #61 (deposit %, prefix and currency settings ignored).

jest.mock('../../src/config/database', () => ({
  prisma: {
    $transaction: jest.fn(),
    tenantSettings: { findUnique: jest.fn() },
    project: { findFirst: jest.fn() },
    invoice: { findMany: jest.fn(), create: jest.fn(), update: jest.fn(), deleteMany: jest.fn() },
    invoiceItem: { deleteMany: jest.fn() },
  },
}));
jest.mock('../../src/modules/invoices/invoices.service', () => ({ invoicesService: { create: jest.fn() } }));
jest.mock('../../src/common/utils/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } }));

import { prisma } from '../../src/config/database';
import { invoicesService } from '../../src/modules/invoices/invoices.service';
import { AutoInvoiceService } from '../../src/modules/projects/auto-invoice.service';
import { LiveInvoiceSyncService } from '../../src/modules/projects/live-invoice-sync.service';
import { nextDocumentNumber } from '../../src/common/utils/document-number';

const db = prisma as any;
const create = invoicesService.create as jest.Mock;
const settings = {
  currency: 'CAD', invoicePrefix: 'INV-', invoiceTerms: null,
  integrations: { invoiceSettings: { defaultDepositPercent: 25, hstRate: 13, invoicePrefix: 'ZD-', paymentTermsDays: 15 } },
};
const opts = { tenantId: 'tenant-1', projectId: 'project-1', projectName: 'Roof', clientId: 'client-1', contractValue: 10000 };
const autoDraft = { id: 'draft-1', status: 'DRAFT', notes: 'Auto-built from job PRJ-1.', total: 11300, amountPaid: 0, items: [{ description: 'Roofing job: Roof' }] };

beforeEach(() => {
  jest.resetAllMocks();
  db.tenantSettings.findUnique.mockResolvedValue(settings);
  db.invoice.findMany.mockResolvedValue([]);
});

describe('milestone invoices never bill past the contract', () => {
  it('a job covered only by its auto-built 100% draft gets no extra final invoice', async () => {
    db.project.findFirst.mockResolvedValue({ contractValue: 10000, quoteId: null, quote: null, invoices: [autoDraft] });
    await new AutoInvoiceService().createFinalInvoice(opts);
    expect(create).not.toHaveBeenCalled();
  });

  it('deposit uses the tenant deposit %, tax, currency and prefix, and replaces the 100% draft', async () => {
    db.project.findFirst.mockResolvedValue({ contractValue: 10000, quoteId: null, quote: null, invoices: [autoDraft] });
    await new AutoInvoiceService().createDepositInvoice(opts);
    expect(db.invoice.deleteMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ id: 'draft-1', status: 'DRAFT' }) }));
    const payload = create.mock.calls[0][1];
    expect(payload).toMatchObject({ currency: 'CAD', taxRate: 13, projectId: 'project-1', invoiceNumber: 'ZD-0001' });
    expect(payload.items[0]).toMatchObject({ unitPrice: 2500, description: expect.stringMatching(/^Deposit \(25%\)/) });
  });

  it('is idempotent: a second deposit / re-entry to Completed bills nothing more', async () => {
    const deposit = { id: 'inv-1', status: 'SENT', notes: 'Deposit', total: 2825, amountPaid: 0, items: [{ description: 'Deposit (25%) – Roof' }] };
    const final = { id: 'inv-2', status: 'DRAFT', notes: 'Final', total: 8475, amountPaid: 0, items: [{ description: 'Final Payment (75%) – Roof' }] };
    db.project.findFirst.mockResolvedValue({ contractValue: 10000, quoteId: null, quote: null, invoices: [deposit, final] });
    await new AutoInvoiceService().createDepositInvoice(opts);
    await new AutoInvoiceService().createFinalInvoice(opts);
    expect(create).not.toHaveBeenCalled();
  });

  it('final invoice covers only the unbilled balance', async () => {
    const deposit = { id: 'inv-1', status: 'PAID', notes: 'Deposit', total: 2825, amountPaid: 2825, items: [{ description: 'Deposit (25%) – Roof' }] };
    db.project.findFirst.mockResolvedValue({ contractValue: 10000, quoteId: null, quote: null, invoices: [deposit] });
    await new AutoInvoiceService().createFinalInvoice(opts);
    const payload = create.mock.calls[0][1];
    // 11,300 contract incl. HST − 2,825 already billed = 8,475 incl. tax = 7,500 pre-tax.
    expect(payload.items[0].unitPrice).toBe(7500);
  });
});

describe('job invoice draft built from a signed quote (#57)', () => {
  it('applies the quote tax and discount once, in the quote currency', async () => {
    db.project.findFirst.mockResolvedValue({
      id: 'project-1', tenantId: 'tenant-1', name: 'Roof', clientId: 'client-1', status: 'ACTIVE', isCompleted: false,
      currency: 'USD', contractValue: 3894.55, quoteId: 'quote-1', description: null, projectNumber: 'PRJ-1',
      client: { id: 'client-1', currency: null, paymentTerms: null },
      quote: { id: 'quote-1', subtotal: 3546.5, discountAmount: 100, taxRate: 13, taxAmount: 448.05, total: 3894.55, currency: 'CAD', terms: null, notes: null },
      projectMaterials: [], projectLaborEntries: [], projectExpenses: [], invoices: [],
    });
    db.invoice.create.mockImplementation(async ({ data }: any) => data);
    const draft: any = await new LiveInvoiceSyncService().syncProjectInvoiceDraft('tenant-1', 'project-1');
    expect(draft.currency).toBe('CAD');
    expect(Number(draft.subtotal)).toBe(3546.5);
    expect(Number(draft.discountAmount)).toBe(100);
    expect(Number(draft.taxAmount)).toBe(448.05);
    expect(Number(draft.total)).toBe(3894.55);
  });

  it('never rewrites a deposit or hand-made draft invoice on the job', async () => {
    const handMade = { id: 'inv-9', status: 'DRAFT', notes: 'Custom', total: 50, amountPaid: 0, items: [] };
    db.project.findFirst.mockResolvedValue({
      id: 'project-1', tenantId: 'tenant-1', name: 'Roof', clientId: 'client-1', status: 'ACTIVE', isCompleted: false,
      currency: 'USD', contractValue: 1000, quoteId: null, client: { id: 'client-1' }, quote: null,
      projectMaterials: [], projectLaborEntries: [], projectExpenses: [], invoices: [handMade],
    });
    const result = await new LiveInvoiceSyncService().syncProjectInvoiceDraft('tenant-1', 'project-1');
    expect(result).toBe(handMade);
    expect(db.invoice.create).not.toHaveBeenCalled();
    expect(db.$transaction).not.toHaveBeenCalled();
  });
});

describe('document numbers (#59)', () => {
  it('continues after the highest number instead of count + 1', () => {
    // QT-00002 was deleted: count + 1 would produce QT-00003 again.
    expect(nextDocumentNumber('QT-', ['QT-00001', 'QT-00003'], 5)).toBe('QT-00004');
    expect(nextDocumentNumber('QT-', ['QT-2026-0009', 'QT-00001'], 5)).toBe('QT-00002');
    expect(nextDocumentNumber('INV-', [], 4)).toBe('INV-0001');
  });
});
