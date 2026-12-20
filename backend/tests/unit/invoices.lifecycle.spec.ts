jest.mock('../../src/config/database', () => ({
  prisma: {
    $transaction: jest.fn(), $queryRaw: jest.fn(),
    invoice: { findFirst: jest.fn(), findMany: jest.fn(), count: jest.fn(), create: jest.fn(), update: jest.fn(), delete: jest.fn() },
    invoiceItem: { findMany: jest.fn(), deleteMany: jest.fn() },
    invoicePayment: { create: jest.fn(), count: jest.fn() },
    stripeCheckout: { findFirst: jest.fn() },
    client: { findFirst: jest.fn() },
  },
}));

import { prisma } from '../../src/config/database';
import { InvoicesRepository } from '../../src/modules/invoices/invoices.repository';

const db = prisma as any;
const repository = new InvoicesRepository();
const invoice = { id: 'invoice-1', tenantId: 'tenant-1', clientId: 'client-1', total: 100, amountPaid: 0, amountDue: 100, status: 'SENT', taxRate: 0, discountAmount: 0 };
const item = { description: 'Roof repair', quantity: 1, unitPrice: 100, amount: 100 };

beforeEach(() => {
  jest.resetAllMocks();
  db.$transaction.mockImplementation(async (callback: any) => callback(db));
  db.$queryRaw.mockResolvedValue([{ id: 'invoice-1' }]);
  db.invoice.findFirst.mockResolvedValue({ ...invoice });
  db.client.findFirst.mockResolvedValue({ id: 'client-1' });
  db.invoiceItem.findMany.mockResolvedValue([item]);
  db.invoice.create.mockImplementation(async ({ data }: any) => data);
  db.invoice.update.mockImplementation(async ({ data }: any) => ({ ...invoice, ...data }));
});

describe('Invoice lifecycle integrity', () => {
  it('taxes the subtotal after a document discount, matching the invoice preview', async () => {
    const result = await repository.create('tenant-1', {
      invoiceNumber: 'INV-DISCOUNT', clientId: 'client-1', dueDate: '2026-12-01T00:00:00.000Z',
      taxRate: 13, discountAmount: 100,
      items: [{ description: 'Roof repair', quantity: 1, rate: 1000, lineTotal: 1000 }],
    });
    expect(result).toMatchObject({ subtotal: 1000, taxAmount: 117, total: 1017, amountDue: 1017 });
  });

  it('ignores a browser line amount and charges quantity x unit price, discount applied once', async () => {
    const result = await repository.create('tenant-1', {
      invoiceNumber: 'INV-LINE-DISCOUNT', clientId: 'client-1', dueDate: '2026-12-01T00:00:00.000Z',
      taxRate: 13, discountAmount: 100,
      items: [{ description: 'Negotiated repair', quantity: 1, unitPrice: 1200, amount: 1000 }],
    });
    expect(result).toMatchObject({ subtotal: 1200, taxAmount: 143, total: 1243 });
    expect(db.invoice.create.mock.calls[0][0].data.items.create[0].amount).toBe(1200);
  });

  it('saves quantity 2 x $10 as $20 even when the browser sends a total of 5', async () => {
    const result = await repository.create('tenant-1', {
      invoiceNumber: 'INV-QA-56', clientId: 'client-1', dueDate: '2026-12-01T00:00:00.000Z',
      items: [{ description: 'Shingles', quantity: 2, unitPrice: 10, amount: 5 }],
    });
    expect(result).toMatchObject({ subtotal: 20, total: 20 });
    expect(db.invoice.create.mock.calls[0][0].data.items.create[0].amount).toBe(20);
  });

  it('recalculates a discount-only edit while retaining the tax rate and payments', async () => {
    db.invoice.findFirst.mockResolvedValue({ ...invoice, taxRate: 13, amountPaid: 20 });
    const result = await repository.update('invoice-1', 'tenant-1', { discountAmount: 10 });
    expect(result).toMatchObject({ subtotal: 100, taxAmount: 11.7, total: 101.7, amountDue: 81.7 });
  });

  it('retains the document discount on tax-only and item-only edits', async () => {
    db.invoice.findFirst.mockResolvedValue({ ...invoice, taxRate: 13, discountAmount: 10 });
    const taxed = await repository.update('invoice-1', 'tenant-1', { taxRate: 5 });
    expect(taxed).toMatchObject({ subtotal: 100, taxAmount: 4.5, total: 94.5 });
    const replaced = await repository.update('invoice-1', 'tenant-1', { items: [{ ...item, quantity: 2 }] });
    expect(replaced).toMatchObject({ subtotal: 200, taxAmount: 24.7, total: 214.7 });
  });

  it('rounds tax to cents before adding it to the discounted subtotal', async () => {
    const result = await repository.create('tenant-1', {
      invoiceNumber: 'INV-ROUNDING', clientId: 'client-1', dueDate: '2026-12-01T00:00:00.000Z',
      taxRate: 13, discountAmount: 0.01, items: [{ ...item, unitPrice: 0.06 }],
    });
    expect(result).toMatchObject({ subtotal: 0.06, taxAmount: 0.01, total: 0.06 });
  });

  it('allows a full discount without charging tax', async () => {
    const result = await repository.create('tenant-1', {
      invoiceNumber: 'INV-FREE', clientId: 'client-1', dueDate: '2026-12-01T00:00:00.000Z',
      taxRate: 13, discountAmount: 100, items: [item],
    });
    expect(result).toMatchObject({ subtotal: 100, taxAmount: 0, total: 0, amountDue: 0 });
  });

  it('rejects a discount larger than the invoice subtotal before creating an invoice', async () => {
    await expect(repository.create('tenant-1', {
      invoiceNumber: 'INV-INVALID', clientId: 'client-1', dueDate: '2026-12-01T00:00:00.000Z',
      taxRate: 13, discountAmount: 101, items: [item],
    })).rejects.toThrow(/discount.*subtotal/i);
    expect(db.invoice.create).not.toHaveBeenCalled();
  });

  it('rejects an excessive retained discount when replacement items reduce the subtotal', async () => {
    db.invoice.findFirst.mockResolvedValue({ ...invoice, taxRate: 13, discountAmount: 50 });
    await expect(repository.update('invoice-1', 'tenant-1', { items: [{ ...item, unitPrice: 40 }] })).rejects.toThrow(/discount.*subtotal/i);
    expect(db.invoice.update).not.toHaveBeenCalled();
  });

  it.each(['amount', 'lineTotal'])('ignores a browser %s that disagrees with quantity x unit price', async (field) => {
    const result = await repository.create('tenant-1', {
      invoiceNumber: 'INV-1', clientId: 'client-1', dueDate: '2026-12-01T00:00:00.000Z',
      items: [{ description: 'Courtesy repair', quantity: 1, unitPrice: 100, [field]: 0 }],
    });
    expect(result.total).toBe(100);
    expect(db.invoice.create.mock.calls[0][0].data.items.create[0].amount).toBe(100);
  });

  it('keeps the selected payment terms on the invoice terms (#62)', async () => {
    await repository.create('tenant-1', {
      invoiceNumber: 'INV-TERMS', clientId: 'client-1', dueDate: '2026-12-01T00:00:00.000Z',
      paymentTerms: 'Net 30', terms: 'Warranty: 10 years', items: [item],
    } as any);
    expect(db.invoice.create.mock.calls[0][0].data.terms).toBe('Payment terms: Net 30\nWarranty: 10 years');
  });

  it('uses the tenant currency instead of USD when none is sent (#57/#61)', async () => {
    await repository.create('tenant-1', {
      invoiceNumber: 'INV-CUR', clientId: 'client-1', dueDate: '2026-12-01T00:00:00.000Z', items: [item],
    });
    expect(db.invoice.create.mock.calls[0][0].data.currency).toBe('CAD');
  });

  it('still accepts a legacy line that only carries an amount', async () => {
    const result = await repository.create('tenant-1', {
      invoiceNumber: 'INV-LEGACY', clientId: 'client-1', dueDate: '2026-12-01T00:00:00.000Z',
      items: [{ description: 'Flat fee', amount: 75 }],
    });
    expect(result.total).toBe(75);
  });

  it('refuses to delete an invoice that has recorded payments', async () => {
    db.invoice.findFirst.mockResolvedValue({ ...invoice, status: 'PAID', amountPaid: 100 });
    db.invoicePayment.count.mockResolvedValue(1);
    await expect(repository.delete('invoice-1', 'tenant-1')).rejects.toThrow(/payments cannot be deleted/i);
    expect(db.invoice.delete).not.toHaveBeenCalled();
  });

  it('applies both date bounds instead of overwriting the start date', async () => {
    db.invoice.findMany.mockResolvedValue([]);
    db.invoice.count.mockResolvedValue(0);
    await repository.findMany('tenant-1', { startDate: '2026-01-01T00:00:00.000Z', endDate: '2026-02-01T00:00:00.000Z' });
    expect(db.invoice.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: {
      tenantId: 'tenant-1', issueDate: { gte: new Date('2026-01-01'), lte: new Date('2026-02-01') },
    } }));
  });

  it('replaces items atomically without a standalone child delete', async () => {
    await repository.update('invoice-1', 'tenant-1', { items: [item] });
    expect(db.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(db.invoice.findFirst.mock.invocationCallOrder[0]);
    expect(db.invoiceItem.deleteMany).not.toHaveBeenCalled();
    expect(db.invoice.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ items: expect.objectContaining({ deleteMany: { tenantId: 'tenant-1' } }) }),
    }));
  });

  it('does not delete old items before a failed parent update', async () => {
    db.invoice.update.mockRejectedValue(new Error('Duplicate invoice number'));
    await expect(repository.update('invoice-1', 'tenant-1', { items: [item] })).rejects.toThrow('Duplicate invoice number');
    expect(db.invoiceItem.deleteMany).not.toHaveBeenCalled();
  });

  it('does not delete items separately when parent deletion fails', async () => {
    db.invoice.delete.mockRejectedValue(new Error('Delete failed'));
    await expect(repository.delete('invoice-1', 'tenant-1')).rejects.toThrow('Delete failed');
    expect(db.invoiceItem.deleteMany).not.toHaveBeenCalled();
  });

  it('locks the tenant invoice before reading the payment balance', async () => {
    await repository.recordPayment('invoice-1', 'tenant-1', { amount: 50, paymentMethod: 'CASH' });
    expect(db.$queryRaw).toHaveBeenCalled();
    expect(db.$queryRaw.mock.calls[0].slice(1)).toEqual(['invoice-1', 'tenant-1']);
    expect(db.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(db.invoice.findFirst.mock.invocationCallOrder[0]);
    expect(db.invoice.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ amountPaid: 50, amountDue: 50, status: 'PARTIALLY_PAID' }),
    }));
  });

  it('rejects a stale payment request that exceeds the current balance', async () => {
    db.invoice.findFirst.mockResolvedValue({ ...invoice, amountPaid: 80, amountDue: 20 });
    await expect(repository.recordPayment('invoice-1', 'tenant-1', { amount: 50, paymentMethod: 'CASH' })).rejects.toThrow(/balance/i);
    expect(db.invoicePayment.create).not.toHaveBeenCalled();
  });

  it('rejects an invoice outside the tenant before creating a payment', async () => {
    db.invoice.findFirst.mockResolvedValue(null);
    await expect(repository.recordPayment('invoice-1', 'other-tenant', { amount: 50, paymentMethod: 'CASH' })).rejects.toThrow('Invoice not found');
    expect(db.invoice.findFirst).toHaveBeenCalledWith({ where: { id: 'invoice-1', tenantId: 'other-tenant' } });
    expect(db.invoicePayment.create).not.toHaveBeenCalled();
  });

  it.each([0, -1, Infinity, NaN, 0.001])('rejects invalid payment amount %s before persistence', async (amount) => {
    await expect(repository.recordPayment('invoice-1', 'tenant-1', { amount, paymentMethod: 'CASH' })).rejects.toThrow();
    expect(db.invoicePayment.create).not.toHaveBeenCalled();
  });

  it('does not resurrect a cancelled invoice by accepting payment', async () => {
    db.invoice.findFirst.mockResolvedValue({ ...invoice, status: 'CANCELLED' });
    await expect(repository.recordPayment('invoice-1', 'tenant-1', { amount: 50, paymentMethod: 'CASH' })).rejects.toThrow(/cancelled/i);
    expect(db.invoicePayment.create).not.toHaveBeenCalled();
  });

  it('settles decimal currency values without leaving a phantom balance', async () => {
    db.invoice.findFirst.mockResolvedValue({ ...invoice, total: 0.3, amountPaid: 0.1, amountDue: 0.2 });
    const result = await repository.recordPayment('invoice-1', 'tenant-1', { amount: 0.2, paymentMethod: 'CASH' });
    expect(result).toMatchObject({ amountPaid: 0.3, amountDue: 0, status: 'PAID' });
  });
});
