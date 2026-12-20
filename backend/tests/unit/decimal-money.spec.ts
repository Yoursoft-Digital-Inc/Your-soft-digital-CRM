// #72: money is stored as exact DECIMAL; the API keeps returning numbers.

const mockDb = {
  $transaction: jest.fn(), $queryRaw: jest.fn(),
  wallet: { upsert: jest.fn(), findUniqueOrThrow: jest.fn(), update: jest.fn() },
  walletTransaction: { findFirst: jest.fn(), create: jest.fn(), findMany: jest.fn(), count: jest.fn() },
  roofEstimate: { findFirst: jest.fn(), findMany: jest.fn(), count: jest.fn(), aggregate: jest.fn() },
  stripeCheckout: { findFirst: jest.fn() },
};
jest.mock('@prisma/client', () => ({
  ...jest.requireActual('@prisma/client'),
  PrismaClient: jest.fn(() => mockDb),
}));

import { Prisma } from '@prisma/client';
import { decimalsToNumbers } from '../../src/common/utils/decimal';
import { WalletRepository } from '../../src/modules/wallet/wallet.repository';
import { RoofEstimatorRepository } from '../../src/modules/roof-estimator/roof-estimator.repository';

const D = (v: string | number) => new Prisma.Decimal(v);
const repository = new WalletRepository();

beforeEach(() => {
  jest.clearAllMocks();
  mockDb.$transaction.mockImplementation(async (operation: any) => operation(mockDb));
  mockDb.$queryRaw.mockResolvedValue([{ id: 'wallet-1' }]);
  mockDb.wallet.upsert.mockResolvedValue({ id: 'wallet-1', balance: D('100.00'), currency: 'CAD' });
  mockDb.wallet.update.mockImplementation(async ({ data }: any) => ({ id: 'wallet-1', currency: 'CAD', ...data }));
  mockDb.walletTransaction.findFirst.mockResolvedValue(null);
  mockDb.walletTransaction.create.mockImplementation(async ({ data }: any) => ({ id: 'tx-1', ...data }));
  mockDb.roofEstimate.findFirst.mockResolvedValue({ id: 'estimate-1' });
  mockDb.stripeCheckout.findFirst.mockResolvedValue(null);
});

describe('decimalsToNumbers', () => {
  it('turns Decimals into numbers through nested objects and arrays, leaving other values alone', () => {
    const when = new Date('2026-12-20T00:00:00Z');
    const out = decimalsToNumbers({
      balance: D('12.34'),
      nothing: null,
      when,
      name: 'w',
      transactions: [{ amount: D('0.10') }, { amount: D('19.99') }],
    });
    expect(out).toEqual({ balance: 12.34, nothing: null, when, name: 'w', transactions: [{ amount: 0.1 }, { amount: 19.99 }] });
    expect(out.when).toBe(when);
    expect(JSON.parse(JSON.stringify(out)).balance).toBe(12.34); // a number in JSON, not "12.34"
  });
});

describe('wallet arithmetic in Decimal', () => {
  it('adds 0.10 + 0.20 to exactly 0.30 and writes Decimals, returning numbers', async () => {
    mockDb.wallet.findUniqueOrThrow.mockResolvedValue({ id: 'wallet-1', balance: D('0.10') });

    const result = await repository.addFunds('tenant-1', 0.2, 'Credit');

    const written = mockDb.wallet.update.mock.calls[0][0].data.balance;
    expect(Prisma.Decimal.isDecimal(written)).toBe(true);
    expect(written.toString()).toBe('0.3');
    const ledger = mockDb.walletTransaction.create.mock.calls[0][0].data;
    expect(ledger.amount.toString()).toBe('0.2');
    expect(ledger.balanceAfter.toString()).toBe('0.3');
    expect(result.wallet.balance).toBe(0.3);
    expect(result.transaction.amount).toBe(0.2);
    expect(typeof result.transaction.balanceAfter).toBe('number');
  });

  it('a 19.99 balance cannot pay a 20.00 charge, and 20.00 leaves exactly 0', async () => {
    mockDb.wallet.findUniqueOrThrow.mockResolvedValue({ id: 'wallet-1', balance: D('19.99') });
    await expect(repository.deductFunds('tenant-1', 20, 'Estimate', 'estimate', 'estimate-1')).rejects.toThrow('Current: $19.99');
    expect(mockDb.wallet.update).not.toHaveBeenCalled();

    mockDb.wallet.findUniqueOrThrow.mockResolvedValue({ id: 'wallet-1', balance: D('20.00') });
    const result = await repository.deductFunds('tenant-1', 20, 'Estimate', 'estimate', 'estimate-1');
    expect(mockDb.wallet.update.mock.calls[0][0].data.balance.isZero()).toBe(true);
    expect(result.wallet.balance).toBe(0);
  });

  it('ten 0.10 debits from 1.00 leave exactly 0 (no float drift)', async () => {
    let balance = D('1.00');
    mockDb.wallet.findUniqueOrThrow.mockImplementation(async () => ({ id: 'wallet-1', balance }));
    mockDb.wallet.update.mockImplementation(async ({ data }: any) => { balance = data.balance; return { id: 'wallet-1', ...data }; });
    for (let i = 0; i < 10; i += 1) {
      await repository.deductFunds('tenant-1', 0.1, 'Small debit');
    }
    expect(balance.toString()).toBe('0');
  });

  it('wallet reads and transaction history come back as plain numbers', async () => {
    mockDb.walletTransaction.findMany.mockResolvedValue([{ id: 'tx-1', amount: D('20.00'), balanceAfter: D('80.00') }]);
    mockDb.walletTransaction.count.mockResolvedValue(1);

    await expect(repository.getBalance('tenant-1')).resolves.toBe(100);
    const history = await repository.getTransactions('tenant-1', { page: 1, limit: 20 });
    expect(history.data[0]).toEqual({ id: 'tx-1', amount: 20, balanceAfter: 80 });
  });
});

describe('roof estimate money fields', () => {
  it('the repository returns numbers for Decimal money columns', async () => {
    const estimates = new RoofEstimatorRepository();
    mockDb.roofEstimate.findFirst.mockResolvedValue({
      id: 'estimate-1', pricePerSqft: D('5.5000'), totalEstimate: D('11000.00'), taxAmount: null,
      takeoffs: [{ totalPrice: D('9000.00'), items: [{ unitPrice: D('0.0350'), totalPrice: D('12.25') }] }],
    });
    const estimate = await estimates.findById('estimate-1', 'tenant-1');
    expect(estimate).toEqual({
      id: 'estimate-1', pricePerSqft: 5.5, totalEstimate: 11000, taxAmount: null,
      takeoffs: [{ totalPrice: 9000, items: [{ unitPrice: 0.035, totalPrice: 12.25 }] }],
    });

    mockDb.roofEstimate.count.mockResolvedValue(3);
    mockDb.roofEstimate.aggregate
      .mockResolvedValueOnce({ _sum: { totalEstimate: D('33000.10') } })
      .mockResolvedValueOnce({ _avg: { roofAreaSqft: 2000 } })
      .mockResolvedValueOnce({ _avg: { confidence: 0.9 } });
    const stats = await estimates.getStatistics('tenant-1');
    expect(stats.totalRevenue).toBe(33000.1);
  });
});
