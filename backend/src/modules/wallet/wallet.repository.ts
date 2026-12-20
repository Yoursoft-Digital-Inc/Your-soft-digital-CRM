import { Prisma } from '@prisma/client';
import { prisma } from '../../config/database';
import { BadRequestError, ConflictError, NotFoundError } from '../../common/errors/HttpErrors';
import { WalletTransactionQueryDto } from './wallet.dto';
import { decimalsToNumbers } from '../../common/utils/decimal';


function validateAmount(amount: number) {
    const decimal = new Prisma.Decimal(amount);
    if (!decimal.isFinite() || decimal.lte(0) || decimal.decimalPlaces() > 2 || decimal.times(100).gt(Number.MAX_SAFE_INTEGER)) {
        throw new BadRequestError('Wallet amount must be positive with at most two decimal places');
    }
    return decimal;
}

async function lockWallet(tx: Prisma.TransactionClient, tenantId: string) {
    await tx.$queryRaw`SELECT "id" FROM "Wallet" WHERE "tenantId" = ${tenantId} FOR UPDATE`;
    return tx.wallet.findUniqueOrThrow({ where: { tenantId } });
}

export class WalletRepository {
    /**
     * Reading a wallet must never grant funds.
     */
    async getOrCreateWallet(tenantId: string) {
        return decimalsToNumbers(await prisma.wallet.upsert({
            where: { tenantId },
            create: { tenantId, balance: 0, currency: 'CAD' },
            // A non-empty no-op update keeps concurrent first reads on a database upsert.
            update: { tenantId },
        }));
    }

    /**
     * Get wallet balance for a tenant.
     */
    async getBalance(tenantId: string): Promise<number> {
        const wallet = await this.getOrCreateWallet(tenantId);
        return wallet.balance;
    }

    /**
     * Add funds to wallet (credit).
     * Returns updated wallet.
     */
    async addFunds(
        tenantId: string,
        amount: number,
        description: string,
        createdBy?: string,
    ) {
        const credit = validateAmount(amount);
        await this.getOrCreateWallet(tenantId);
        return prisma.$transaction(async tx => {
            const wallet = await lockWallet(tx, tenantId);
            // Exact decimal arithmetic: the balance column is DECIMAL(12,2).
            const newBalance = new Prisma.Decimal(wallet.balance).plus(credit);
            validateAmount(newBalance.toNumber());
            const updatedWallet = await tx.wallet.update({
                where: { id: wallet.id },
                data: { balance: newBalance },
            });
            const transaction = await tx.walletTransaction.create({
                data: {
                    walletId: wallet.id,
                    type: 'credit',
                    amount: credit,
                    description: description || `Added $${credit.toFixed(2)}`,
                    balanceAfter: newBalance,
                    referenceType: 'topup',
                    createdBy,
                },
            });
            return decimalsToNumbers({ wallet: updatedWallet, transaction });
        });
    }

    /**
     * Deduct funds from wallet (debit).
     * Throws if insufficient balance.
     */
    async deductFunds(
        tenantId: string,
        amount: number,
        description: string,
        referenceType?: string,
        referenceId?: string,
        createdBy?: string,
    ) {
        const debit = validateAmount(amount);
        if (referenceType === 'estimate' && !referenceId) {
            throw new BadRequestError('An estimate ID is required');
        }
        await this.getOrCreateWallet(tenantId);
        return prisma.$transaction(async tx => {
            const wallet = await lockWallet(tx, tenantId);
            if (referenceType === 'estimate' && !(await tx.roofEstimate.findFirst({
                where: { id: referenceId, tenantId }, select: { id: true },
            }))) {
                throw new NotFoundError('Estimate not found');
            }
            // Reference replay is checked under the same lock as the debit.
            if (referenceType && referenceId) {
                const previous = await tx.walletTransaction.findFirst({
                    where: { walletId: wallet.id, type: 'debit', referenceType, referenceId },
                });
                if (previous) {
                    if (!debit.equals(previous.amount)) throw new ConflictError('Debit reference already used with a different amount');
                    return decimalsToNumbers({ wallet, transaction: previous });
                }
            }
            if (await tx.stripeCheckout.findFirst({ where: { tenantId, kind: 'WALLET', status: 'RECONCILIATION_REQUIRED' }, select: { id: true } })) {
                throw new ConflictError('Wallet payment reconciliation is required before spending more credit');
            }
            const currentBalance = new Prisma.Decimal(wallet.balance);
            if (currentBalance.lessThan(debit)) {
                throw new BadRequestError(`Insufficient wallet balance. Current: $${currentBalance.toFixed(2)}, Required: $${debit.toFixed(2)}`);
            }

            const newBalance = currentBalance.minus(debit);
            const updatedWallet = await tx.wallet.update({
                where: { id: wallet.id },
                data: { balance: newBalance },
            });
            const transaction = await tx.walletTransaction.create({
                data: {
                    walletId: wallet.id,
                    type: 'debit',
                    amount: debit,
                    description,
                    balanceAfter: newBalance,
                    referenceType: referenceType || null,
                    referenceId: referenceId || null,
                    createdBy,
                },
            });
            return decimalsToNumbers({ wallet: updatedWallet, transaction });
        });
    }

    /**
     * Get paginated transaction history.
     */
    async getTransactions(tenantId: string, query: WalletTransactionQueryDto) {
        const { page = 1, limit = 20 } = query;
        const wallet = await this.getOrCreateWallet(tenantId);

        const [data, total] = await Promise.all([
            prisma.walletTransaction.findMany({
                where: { walletId: wallet.id },
                orderBy: { createdAt: 'desc' },
                skip: (page - 1) * limit,
                take: limit,
            }),
            prisma.walletTransaction.count({
                where: { walletId: wallet.id },
            }),
        ]);

        return { data: decimalsToNumbers(data), total, page, limit };
    }
}

export const walletRepository = new WalletRepository();
