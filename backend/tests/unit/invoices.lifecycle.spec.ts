jest.mock('../../src/config/database', () => ({
  prisma: {
    $transaction: jest.fn(), $queryRaw: jest.fn(),
    invoice: { findFirst: jest.fn(), findMany: jest.fn(), count: jest.fn(), create: jest.fn(), update: jest.fn(), delete: jest.fn() },
    invoiceItem: { findMany: jest.fn(), deleteMany: jest.fn() },
    invoicePayment: { create: jest.fn() },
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

  it('treats explicit line amounts as pre-tax values and applies the document discount once', async () => {
    const result = await repository.create('tenant-1', {
      invoiceNumber: 'INV-LINE-DISCOUNT', clientId: 'client-1', dueDate: '2026-12-01T00:00:00.000Z',
      taxRate: 13, discountAmount: 100,
      items: [{ description: 'Negotiated repair', quantity: 1, unitPrice: 1200, amount: 1000 }],
    });
    expect(result).toMatchObject({ subtotal: 1000, taxAmount: 117, total: 1017 });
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
    const replaced = await repository.update('invoice-1', 'tenant-1', { items: [{ ...item, amount: 200 }] });
    expect(replaced).toMatchObject({ subtotal: 200, taxAmount: 24.7, total: 214.7 });
  });

  it('rounds tax to cents before adding it to the discounted subtotal', async () => {
    const result = await repository.create('tenant-1', {
      invoiceNumber: 'INV-ROUNDING', clientId: 'client-1', dueDate: '2026-12-01T00:00:00.000Z',
      taxRate: 13, discountAmount: 0.01, items: [{ ...item, amount: 0.06 }],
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
    await expect(repository.update('invoice-1', 'tenant-1', { items: [{ ...item, amount: 40 }] })).rejects.toThrow(/discount.*subtotal/i);
    expect(db.invoice.update).not.toHaveBeenCalled();
  });

  it.each(['amount', 'lineTotal'])('preserves an explicit zero %s', async (field) => {
    const result = await repository.create('tenant-1', {
      invoiceNumber: 'INV-1', clientId: 'client-1', dueDate: '2026-12-01T00:00:00.000Z',
      items: [{ description: 'Courtesy repair', quantity: 1, unitPrice: 100, [field]: 0 }],
    });
    expect(result.total).toBe(0);
    expect(db.invoice.create.mock.calls[0][0].data.items.create[0].amount).toBe(0);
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
