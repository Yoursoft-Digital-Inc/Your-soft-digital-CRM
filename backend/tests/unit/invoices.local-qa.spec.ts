// Opt-in repository integration tests, restricted to the user-provided synthetic local database.
// No application boot, event handlers, mailers, or payment providers are loaded.
jest.mock('../../src/config/database', () => {
  if (process.env.RUN_LIFECYCLE_LOCAL_QA !== '1') return { prisma: {} };
  // Use this checkout's generated schema, not another checkout's package resolution.
  const { PrismaClient } = jest.requireActual('../../node_modules/.prisma/client');
  return {
    prisma: new PrismaClient({
      datasources: { db: { url: 'postgresql://lucifer@localhost:5432/zodo_qa_20261005_audit?connection_limit=5' } },
    }),
  };
});

import { randomUUID } from 'crypto';
import { prisma } from '../../src/config/database';
import { InvoicesRepository } from '../../src/modules/invoices/invoices.repository';
import { PaymentsRepository } from '../../src/modules/payments/payments.repository';
import { QuotesRepository } from '../../src/modules/quotes/quotes.repository';

const describeLocal = process.env.RUN_LIFECYCLE_LOCAL_QA === '1' ? describe : describe.skip;
const invoices = new InvoicesRepository();
const payments = new PaymentsRepository();
const quotes = new QuotesRepository();

describeLocal('Local QA PostgreSQL lifecycle integration', () => {
  let tenantId: string | undefined;
  let clientId: string;
  const item = { description: 'Local QA roof repair', quantity: 1, unitPrice: 100, amount: 100 };
  const quoteItem = { description: 'Local QA roof repair', quantity: 1, unitPrice: 100, total: 100 };

  beforeAll(async () => {
    const rows = await prisma.$queryRaw<Array<{ name: string }>>`SELECT current_database() AS name`;
    expect(rows[0].name).toBe('zodo_qa_20261005_audit');
    const tenant = await prisma.tenant.create({ data: { name: 'Local lifecycle QA', slug: `local-lifecycle-qa-${randomUUID()}` } });
    tenantId = tenant.id;
    const client = await prisma.client.create({ data: {
      tenantId, clientName: 'Synthetic QA Client', primaryEmail: 'lifecycle@example.invalid', primaryPhone: '4165550100',
    } });
    clientId = client.id;
  }, 30000);

  afterAll(async () => {
    try {
      if (tenantId) {
        await prisma.invoice.deleteMany({ where: { tenantId } });
        await prisma.quote.deleteMany({ where: { tenantId } });
        await prisma.client.deleteMany({ where: { tenantId } });
        await prisma.tenant.delete({ where: { id: tenantId } });
      }
    } finally {
      await prisma.$disconnect();
    }
  }, 30000);

  const createInvoice = () => invoices.create(tenantId!, {
    invoiceNumber: `LOCAL-${randomUUID()}`, clientId, dueDate: '2026-12-01T00:00:00.000Z', items: [item],
  });
  const createQuote = () => quotes.create(tenantId!, {
    quoteNumber: `LOCAL-${randomUUID()}`, clientId, validUntil: '2026-12-01', taxRate: 10, discountAmount: 5, items: [quoteItem],
  });
  const pay = (id: string, amount: number) => invoices.recordPayment(id, tenantId!, { amount, paymentMethod: 'OTHER' });

  it('persists the pre-tax document discount contract on create and edit', async () => {
    const invoice = await invoices.create(tenantId!, {
      invoiceNumber: `LOCAL-${randomUUID()}`, clientId, dueDate: '2026-12-01T00:00:00.000Z',
      taxRate: 13, discountAmount: 100, items: [{ ...item, unitPrice: 1000, amount: 1000 }],
    });
    expect(Number(invoice.subtotal)).toBe(1000);
    expect(Number(invoice.taxAmount)).toBe(117);
    expect(Number(invoice.total)).toBe(1017);
    await pay(invoice.id, 200);
    const updated = await invoices.update(invoice.id, tenantId!, { discountAmount: 200 });
    expect(Number(updated.taxAmount)).toBe(104);
    expect(Number(updated.total)).toBe(904);
    expect(Number(updated.amountDue)).toBe(704);
  });

  it('preserves persisted invoice items when a discount becomes larger than their replacement subtotal', async () => {
    const invoice = await invoices.create(tenantId!, {
      invoiceNumber: `LOCAL-${randomUUID()}`, clientId, dueDate: '2026-12-01T00:00:00.000Z',
      taxRate: 13, discountAmount: 50, items: [item],
    });
    await expect(invoices.update(invoice.id, tenantId!, { items: [{ ...item, amount: 40 }] })).rejects.toThrow(/discount.*subtotal/i);
    const saved = await invoices.findById(invoice.id, tenantId!);
    expect(saved!.items.map((row) => row.id)).toEqual(invoice.items.map((row) => row.id));
    expect(Number(saved!.total)).toBe(56.5);
  });

  it('accepts only one of two competing payments that would overpay', async () => {
    const invoice = await createInvoice();
    const results = await Promise.allSettled([pay(invoice.id, 70), pay(invoice.id, 70)]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const saved = await invoices.findById(invoice.id, tenantId!);
    expect(saved!.payments).toHaveLength(1);
    expect(Number(saved!.amountPaid)).toBe(70);
    expect(Number(saved!.amountDue)).toBe(30);
  });

  it('retains both non-overpaying concurrent payments without a lost balance update', async () => {
    const invoice = await createInvoice();
    await Promise.all([pay(invoice.id, 40), pay(invoice.id, 60)]);
    const saved = await invoices.findById(invoice.id, tenantId!);
    expect(saved!.payments).toHaveLength(2);
    expect(Number(saved!.amountPaid)).toBe(100);
    expect(Number(saved!.amountDue)).toBe(0);
    expect(saved!.status).toBe('PAID');
  });

  it('serializes payment corrections against new payments', async () => {
    const invoice = await createInvoice();
    const paid = await pay(invoice.id, 40);
    const results = await Promise.allSettled([
      payments.update(paid.payments[0].id, tenantId!, { amount: 50 }),
      pay(invoice.id, 60),
    ]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const saved = await invoices.findById(invoice.id, tenantId!);
    const ledgerTotal = saved!.payments.reduce((sum, payment) => sum + Number(payment.amount), 0);
    expect(ledgerTotal).toBeLessThanOrEqual(100);
    expect(Number(saved!.amountPaid)).toBe(ledgerTotal);
    expect(Number(saved!.amountDue)).toBe(100 - ledgerTotal);
  });

  it('reconciles concurrent payment deletions back to the full outstanding balance', async () => {
    const invoice = await createInvoice();
    await pay(invoice.id, 40);
    const paid = await pay(invoice.id, 60);
    await Promise.all(paid.payments.map((payment) => payments.delete(payment.id, tenantId!)));
    const saved = await invoices.findById(invoice.id, tenantId!);
    expect(saved!.payments).toHaveLength(0);
    expect(Number(saved!.amountPaid)).toBe(0);
    expect(Number(saved!.amountDue)).toBe(100);
    expect(saved!.status).toBe('SENT');
  });

  it('rolls back invoice item replacement when the invoice update violates uniqueness', async () => {
    const first = await createInvoice();
    const second = await createInvoice();
    await expect(invoices.update(first.id, tenantId!, {
      invoiceNumber: second.invoiceNumber, items: [{ ...item, amount: 50 }],
    })).rejects.toMatchObject({ code: 'P2002' });
    const saved = await invoices.findById(first.id, tenantId!);
    expect(saved!.items.map((row) => row.id)).toEqual(first.items.map((row) => row.id));
    expect(Number(saved!.total)).toBe(100);
  });

  it('rolls back quote item replacement when the quote update violates uniqueness', async () => {
    const first = await createQuote();
    const second = await createQuote();
    await expect(quotes.update(first.id, tenantId!, {
      quoteNumber: second.quoteNumber, items: [{ ...quoteItem, total: 50 }],
    })).rejects.toMatchObject({ code: 'P2002' });
    const saved = await quotes.findById(first.id, tenantId!);
    expect(saved.items.map((row: any) => row.id)).toEqual(first.items.map((row: any) => row.id));
    expect(Number(saved.total)).toBe(105);
  });

  it('recalculates persisted Decimal estimate totals for tax-only and item-only edits', async () => {
    const quote = await createQuote();
    const taxed = await quotes.update(quote.id, tenantId!, { taxRate: 20 });
    expect(Number(taxed.total)).toBe(115);
    const updated = await quotes.update(quote.id, tenantId!, { items: [{ ...quoteItem, total: 200 }] });
    expect(Number(updated.total)).toBe(235);
    expect(Number(updated.taxAmount)).toBe(40);
  });
});
