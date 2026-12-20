jest.mock('../../src/config/database', () => ({
  prisma: {
    quote: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn(), delete: jest.fn() },
    quoteItem: { deleteMany: jest.fn(), findMany: jest.fn() },
  },
}));
jest.mock('../../src/modules/quotes/quote-schema-compat', () => ({
  buildQuoteSelect: jest.fn().mockResolvedValue({ id: true }),
  stripUnsupportedQuoteSignatureFields: jest.fn(async (data) => data),
}));

import { prisma } from '../../src/config/database';
import { QuotesRepository } from '../../src/modules/quotes/quotes.repository';
import { createQuoteSchema, updateQuoteSchema } from '../../src/modules/quotes/quotes.validators';
import { toQuoteResponseDto } from '../../src/modules/quotes/quotes.dto';

const db = prisma as any;
const repository = new QuotesRepository();
const item = { description: 'Roof repair', quantity: 1, unitPrice: 100, total: 100 };

beforeEach(() => {
  jest.resetAllMocks();
  const compat = jest.requireMock('../../src/modules/quotes/quote-schema-compat');
  compat.buildQuoteSelect.mockResolvedValue({ id: true });
  compat.stripUnsupportedQuoteSignatureFields.mockImplementation(async (data: unknown) => data);
  db.quote.findFirst.mockResolvedValue({ id: 'quote-1', taxRate: 10, discountAmount: 5, items: [item] });
  db.quoteItem.findMany.mockResolvedValue([item]);
  db.quote.update.mockImplementation(async ({ data }: any) => data);
  db.quote.create.mockImplementation(async ({ data }: any) => data);
});

describe('Estimate edit lifecycle', () => {
  it('accepts and persists title and project name on create', async () => {
    const payload = createQuoteSchema.parse({ quoteNumber: 'QT-META', title: ' Roof replacement ', projectName: 'QA Home', validUntil: '2026-12-01', items: [item] });
    const quote = await repository.create('tenant-1', payload);
    expect(quote).toMatchObject({ title: 'Roof replacement', projectName: 'QA Home' });
  });

  it('updates metadata without dropping fields or recalculating money', async () => {
    const quote = await repository.update('quote-1', 'tenant-1', updateQuoteSchema.parse({ title: 'Revised', projectName: 'QA Project' }));
    expect(quote).toEqual({ title: 'Revised', projectName: 'QA Project' });
  });

  it('allows explicit null clearing and leaves omitted metadata untouched', async () => {
    expect(await repository.update('quote-1', 'tenant-1', { title: null, projectName: null })).toEqual({ title: null, projectName: null });
    expect(await repository.update('quote-1', 'tenant-1', { notes: 'Note only' })).toEqual({ notes: 'Note only' });
  });

  it('returns persisted metadata and existing recipient relations without invented historical values', () => {
    const quote = toQuoteResponseDto({ id: 'quote-1', title: null, projectName: null,
      client: { id: 'client-1', clientName: 'QA', primaryEmail: '', contacts: [{ contactName: 'Owner', email: 'contact@example.invalid', mobilePhone: '4165550100', privateField: 'hidden' }] },
      lead: { id: 'lead-1', firstName: 'QA', lastName: 'Lead', email: 'lead@example.invalid' },
    } as any);
    expect(quote).toMatchObject({ title: null, projectName: null, client: { primaryEmail: null }, lead: { email: 'lead@example.invalid' } });
    expect(quote.client!.contacts).toEqual([{ contactName: 'Owner', email: 'contact@example.invalid', mobilePhone: '4165550100' }]);
  });

  it.each(['title', 'projectName'])('rejects oversized %s through the update schema', field => {
    expect(updateQuoteSchema.safeParse({ [field]: 'x'.repeat(256) }).success).toBe(false);
  });

  it('recalculates totals for a tax-only endpoint payload', async () => {
    const result = await repository.update('quote-1', 'tenant-1', updateQuoteSchema.parse({ taxRate: 20 }));
    // Discount (5) first, then tax on the remaining 95 — same order as invoices.
    expect(result).toMatchObject({ subtotal: 100, taxAmount: 19, total: 114 });
  });

  it('recalculates totals for a discount-only edit', async () => {
    const result = await repository.update('quote-1', 'tenant-1', { discountAmount: 25 });
    expect(result).toMatchObject({ subtotal: 100, taxAmount: 7.5, total: 82.5 });
  });

  it('retains tax and discount when only items are replaced', async () => {
    const result = await repository.update('quote-1', 'tenant-1', { items: [{ ...item, quantity: 2 }] });
    expect(result).toMatchObject({ subtotal: 200, taxAmount: 19.5, total: 214.5 });
  });

  it('handles Prisma Decimal-like persisted totals without string concatenation', async () => {
    const storedItem = { ...item, total: { toString: () => '100.00' } };
    db.quote.findFirst.mockResolvedValue({ id: 'quote-1', taxRate: 10, discountAmount: 5, items: [storedItem, storedItem] });
    db.quoteItem.findMany.mockResolvedValue([storedItem, storedItem]);
    const result = await repository.update('quote-1', 'tenant-1', { taxRate: null });
    expect(result).toMatchObject({ subtotal: 200, taxAmount: 0, total: 195 });
  });

  it('ignores a browser line total and recomputes quantity x unit price', async () => {
    const result = await repository.create('tenant-1', {
      quoteNumber: 'QT-1', validUntil: '2026-12-01', items: [{ ...item, quantity: 2, unitPrice: 10, total: 5 }],
    });
    expect(result.total).toBe(20);
    expect(result.items.create[0].total).toBe(20);
  });

  it('keeps cents and fractional quantities', async () => {
    const result = await repository.create('tenant-1', {
      quoteNumber: 'QT-2', validUntil: '2026-12-01', taxRate: 13,
      items: [{ description: 'Shingles', quantity: 25.5, unitPrice: 129.99 }],
    });
    expect(result).toMatchObject({ subtotal: 3314.75, taxAmount: 430.92, total: 3745.67 });
  });

  it('rejects a discount larger than the subtotal (no negative totals)', async () => {
    await expect(repository.create('tenant-1', {
      quoteNumber: 'QT-3', validUntil: '2026-12-01', discountAmount: 500, items: [item],
    })).rejects.toThrow(/discount.*subtotal/i);
    expect(db.quote.create).not.toHaveBeenCalled();
  });

  it('replaces items in the atomic parent update', async () => {
    await repository.update('quote-1', 'tenant-1', { items: [item] });
    expect(db.quoteItem.deleteMany).not.toHaveBeenCalled();
    expect(db.quote.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ items: expect.objectContaining({ deleteMany: { tenantId: 'tenant-1' } }) }),
    }));
  });

  it('does not delete old items before a rejected parent update', async () => {
    db.quote.update.mockRejectedValue(new Error('Duplicate quote number'));
    await expect(repository.update('quote-1', 'tenant-1', { items: [item] })).rejects.toThrow('Duplicate quote number');
    expect(db.quoteItem.deleteMany).not.toHaveBeenCalled();
  });

  it('leaves item deletion to the parent cascade so failed deletes preserve items', async () => {
    db.quote.delete.mockRejectedValue(new Error('Delete failed'));
    await expect(repository.delete('quote-1', 'tenant-1')).rejects.toThrow('Delete failed');
    expect(db.quoteItem.deleteMany).not.toHaveBeenCalled();
  });
});
