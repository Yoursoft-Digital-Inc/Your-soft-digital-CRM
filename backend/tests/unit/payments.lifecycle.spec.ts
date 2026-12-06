jest.mock('../../src/config/database', () => ({
  prisma: {
    $transaction: jest.fn(), $queryRaw: jest.fn(),
    invoice: { findFirst: jest.fn(), update: jest.fn() },
    invoicePayment: { findFirst: jest.fn(), findFirstOrThrow: jest.fn(), update: jest.fn(), delete: jest.fn(), aggregate: jest.fn() },
    stripeCheckout: { findFirst: jest.fn() },
  },
}));

import { prisma } from '../../src/config/database';
import { PaymentsRepository } from '../../src/modules/payments/payments.repository';

const db = prisma as any;
const repository = new PaymentsRepository();
const invoice = { id: 'invoice-1', status: 'PARTIALLY_PAID', total: 100, amountPaid: 40, amountDue: 60 };
const payment = { id: 'payment-1', invoiceId: 'invoice-1', amount: 40 };

beforeEach(() => {
  jest.resetAllMocks();
  db.$transaction.mockImplementation(async (callback: any) => callback(db));
  db.$queryRaw.mockResolvedValue([{ id: 'invoice-1' }]);
  db.invoice.findFirst.mockResolvedValue(invoice);
  db.invoicePayment.findFirst.mockResolvedValue(payment);
  db.invoicePayment.update.mockResolvedValue({ ...payment, invoice });
  db.invoicePayment.findFirstOrThrow.mockResolvedValue({ ...payment, amount: 60, invoice: { ...invoice, amountPaid: 60, amountDue: 40 } });
  db.invoicePayment.aggregate.mockResolvedValue({ _sum: { amount: 60 } });
});

describe('Payment corrections', () => {
  it('returns refreshed invoice balances after reconciliation', async () => {
    const result = await repository.update('payment-1', 'tenant-1', { notes: 'Corrected reference' });
    expect(result.invoice).toMatchObject({ amountPaid: 60, amountDue: 40 });
    expect(db.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(db.invoicePayment.update.mock.invocationCallOrder[0]);
    expect(db.invoice.update.mock.invocationCallOrder[0]).toBeLessThan(db.invoicePayment.findFirstOrThrow.mock.invocationCallOrder[0]);
  });

  it('locks before deleting a payment and reconciling the invoice', async () => {
    await repository.delete('payment-1', 'tenant-1');
    expect(db.$queryRaw).toHaveBeenCalled();
    expect(db.$queryRaw.mock.calls[0].slice(1)).toEqual(['invoice-1', 'tenant-1']);
    expect(db.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(db.invoicePayment.delete.mock.invocationCallOrder[0]);
  });

  it('does not resurrect a cancelled invoice when correcting payment metadata', async () => {
    db.invoice.findFirst.mockResolvedValue({ ...invoice, status: 'CANCELLED' });
    await repository.update('payment-1', 'tenant-1', { notes: 'Correction' });
    expect(db.invoice.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: 'CANCELLED' }) }));
  });

  it.each([0, -1, Infinity, NaN, 0.001])('rejects invalid correction amount %s', async (amount) => {
    await expect(repository.update('payment-1', 'tenant-1', { amount })).rejects.toThrow();
    expect(db.invoicePayment.update).not.toHaveBeenCalled();
  });

  it('rejects overpayments before changing the payment', async () => {
    await expect(repository.update('payment-1', 'tenant-1', { amount: 50 })).rejects.toThrow(/remaining invoice balance/);
    expect(db.invoicePayment.update).not.toHaveBeenCalled();
  });

  it('scopes payment corrections to the current tenant', async () => {
    db.invoicePayment.findFirst.mockResolvedValue(null);
    await expect(repository.update('foreign-payment', 'tenant-1', { notes: 'No access' })).rejects.toThrow('Payment not found');
    expect(db.invoicePayment.findFirst).toHaveBeenCalledWith({ where: { id: 'foreign-payment', tenantId: 'tenant-1' } });
    expect(db.invoicePayment.update).not.toHaveBeenCalled();
  });
});
