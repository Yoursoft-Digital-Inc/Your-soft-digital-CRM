jest.mock('@prisma/client', () => ({ PrismaClient: jest.fn(() => ({
  wallet: { upsert: jest.fn() },
  walletTransaction: { create: jest.fn() },
})) }));

import { PrismaClient } from '@prisma/client';
import { WalletRepository } from '../../src/modules/wallet/wallet.repository';

const db = (PrismaClient as unknown as jest.Mock).mock.results[0].value;
const repository = new WalletRepository();

describe('Wallet initialization', () => {
  it('creates new wallets with zero funds and no fabricated credit', async () => {
    db.wallet.upsert.mockResolvedValue({ id: 'wallet-1', balance: 0, currency: 'CAD' });
    expect(await repository.getBalance('tenant-1')).toBe(0);
    expect(db.wallet.upsert).toHaveBeenCalledWith({
      where: { tenantId: 'tenant-1' },
      create: { tenantId: 'tenant-1', balance: 0, currency: 'CAD' },
      update: { tenantId: 'tenant-1' },
    });
    expect(db.walletTransaction.create).not.toHaveBeenCalled();
  });

  it('preserves existing balances without resetting or granting funds', async () => {
    db.wallet.upsert.mockResolvedValue({ id: 'wallet-1', balance: 73, currency: 'CAD' });
    expect(await repository.getBalance('tenant-1')).toBe(73);
    expect(db.wallet.upsert.mock.calls.at(-1)[0].update).toEqual({ tenantId: 'tenant-1' });
    expect(db.walletTransaction.create).not.toHaveBeenCalled();
  });
});
