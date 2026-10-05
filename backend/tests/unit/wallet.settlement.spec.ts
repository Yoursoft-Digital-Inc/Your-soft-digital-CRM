jest.mock('@prisma/client', () => ({
  ...jest.requireActual('@prisma/client'),
  PrismaClient: jest.fn(() => ({
    $transaction: jest.fn(), $queryRaw: jest.fn(),
    wallet: { upsert: jest.fn(), findUniqueOrThrow: jest.fn(), update: jest.fn() },
    walletTransaction: { findFirst: jest.fn(), create: jest.fn() },
    roofEstimate: { findFirst: jest.fn() },
    stripeCheckout: { findFirst: jest.fn() },
  })),
}));

import { PrismaClient } from '@prisma/client';
import { WalletRepository } from '../../src/modules/wallet/wallet.repository';
import { walletService } from '../../src/modules/wallet/wallet.service';

const db = (PrismaClient as unknown as jest.Mock).mock.results[0].value;
const repository = new WalletRepository();

beforeEach(() => {
  jest.clearAllMocks();
  db.$transaction.mockImplementation(async (operation: any) => typeof operation === 'function' ? operation(db) : Promise.all(operation));
  db.$queryRaw.mockResolvedValue([{ id: 'wallet-1' }]);
  db.wallet.upsert.mockResolvedValue({ id: 'wallet-1', balance: 100 });
  db.wallet.findUniqueOrThrow.mockResolvedValue({ id: 'wallet-1', balance: 100 });
  db.wallet.update.mockImplementation(async ({ data }: any) => ({ id: 'wallet-1', ...data }));
  db.walletTransaction.findFirst.mockResolvedValue(null);
  db.walletTransaction.create.mockImplementation(async ({ data }: any) => ({ id: 'transaction-1', ...data }));
  db.roofEstimate.findFirst.mockResolvedValue({ id: 'estimate-1' });
  db.stripeCheckout.findFirst.mockResolvedValue(null);
});

it('does not grant unverified funds through the public service', async () => {
  await expect(walletService.addFunds('tenant-1', 100, 'Unverified top-up')).rejects.toMatchObject({ statusCode: 503 });
  expect(db.wallet.upsert).not.toHaveBeenCalled();
  expect(db.$transaction).not.toHaveBeenCalled();
});

it('blocks new wallet spending while a provider payment requires reconciliation', async () => {
  db.stripeCheckout.findFirst.mockResolvedValue({ id: 'held-checkout' });
  await expect(repository.deductFunds('tenant-1', 20, 'Estimate', 'estimate', 'estimate-1')).rejects.toMatchObject({ statusCode: 409 });
  expect(db.wallet.update).not.toHaveBeenCalled();
  expect(db.walletTransaction.create).not.toHaveBeenCalled();
});

it.each([0, -1, NaN, Infinity, 0.001])('rejects invalid ledger amount %s without mutation', async amount => {
  await expect(repository.addFunds('tenant-1', amount, 'Test credit')).rejects.toMatchObject({ statusCode: 400 });
  await expect(repository.deductFunds('tenant-1', amount, 'Test debit')).rejects.toMatchObject({ statusCode: 400 });
  expect(db.wallet.update).not.toHaveBeenCalled();
});

it('credits the locked balance, not the stale initialization result, using cents', async () => {
  db.wallet.findUniqueOrThrow.mockResolvedValue({ id: 'wallet-1', balance: 0.1 });
  const result = await repository.addFunds('tenant-1', 0.2, 'Test credit');
  expect(result.wallet.balance).toBe(0.3);
  expect(result.transaction.balanceAfter).toBe(0.3);
  expect(db.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(db.wallet.findUniqueOrThrow.mock.invocationCallOrder[0]);
});

it('rechecks funds after taking the wallet lock', async () => {
  db.wallet.findUniqueOrThrow.mockResolvedValue({ id: 'wallet-1', balance: 0 });
  await expect(repository.deductFunds('tenant-1', 20, 'Estimate', 'estimate', 'estimate-1')).rejects.toThrow('Insufficient');
  expect(db.wallet.update).not.toHaveBeenCalled();
});

it('replays an estimate charge without a second debit even when the remaining balance is zero', async () => {
  db.wallet.findUniqueOrThrow.mockResolvedValue({ id: 'wallet-1', balance: 0 });
  const previous = { id: 'transaction-1', amount: 20, balanceAfter: 0 };
  db.walletTransaction.findFirst.mockResolvedValue(previous);
  const result = await walletService.chargeForEstimate('tenant-1', 'estimate-1');
  expect(result.transaction).toEqual(previous);
  expect(db.walletTransaction.findFirst).toHaveBeenCalledWith({ where: {
    walletId: 'wallet-1', type: 'debit', referenceType: 'estimate', referenceId: 'estimate-1',
  } });
  expect(db.wallet.update).not.toHaveBeenCalled();
});

it('rejects reuse of a debit reference with a different amount', async () => {
  db.walletTransaction.findFirst.mockResolvedValue({ amount: 10 });
  await expect(repository.deductFunds('tenant-1', 20, 'Estimate', 'estimate', 'estimate-1')).rejects.toMatchObject({ statusCode: 409 });
  expect(db.wallet.update).not.toHaveBeenCalled();
});

it('does not debit an estimate belonging to another tenant', async () => {
  db.roofEstimate.findFirst.mockResolvedValue(null);
  await expect(repository.deductFunds('tenant-1', 20, 'Estimate', 'estimate', 'foreign-estimate')).rejects.toMatchObject({ statusCode: 404 });
  expect(db.roofEstimate.findFirst).toHaveBeenCalledWith({ where: { id: 'foreign-estimate', tenantId: 'tenant-1' }, select: { id: true } });
  expect(db.wallet.update).not.toHaveBeenCalled();
});
