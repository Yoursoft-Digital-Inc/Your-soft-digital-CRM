import { Prisma } from '@prisma/client';
import { walletRepository } from './wallet.repository';
import { WalletTransactionQueryDto } from './wallet.dto';
import { ServiceUnavailableError } from '../../common/errors/HttpErrors';

const ESTIMATE_COST = 20; // $20 per AI estimate

export class WalletService {
    /**
     * Get wallet details for a tenant.
     */
    async getWallet(tenantId: string) {
        const wallet = await walletRepository.getOrCreateWallet(tenantId);
        return {
            id: wallet.id,
            balance: wallet.balance,
            currency: wallet.currency,
            estimateCost: ESTIMATE_COST,
        };
    }

    /**
     * Add funds to the wallet.
     */
    async addFunds(_tenantId: string, _amount: number, _description?: string, _createdBy?: string): Promise<Awaited<ReturnType<typeof walletRepository.addFunds>>> {
        // User-supplied amounts are not evidence of a settled provider payment.
        throw new ServiceUnavailableError('Wallet top-ups are unavailable until payment processing is configured and verified. No funds were added.');
    }

    /**
     * Check if tenant has sufficient balance for an amount.
     */
    async checkBalance(tenantId: string, amount: number) {
        const balance = await walletRepository.getBalance(tenantId);
        return {
            sufficient: balance >= amount,
            currentBalance: balance,
            requiredAmount: amount,
            shortfall: balance < amount ? new Prisma.Decimal(amount).minus(balance).toNumber() : 0,
        };
    }

    /**
     * Charge for an AI estimate generation.
     * Deducts $20 from wallet.
     */
    async chargeForEstimate(tenantId: string, estimateId: string, createdBy?: string) {
        return walletRepository.deductFunds(
            tenantId,
            ESTIMATE_COST,
            `AI Estimate generation — EST-${estimateId?.slice(0, 8)?.toUpperCase() || 'NEW'}`,
            'estimate',
            estimateId,
            createdBy,
        );
    }

    /**
     * Get paginated transaction history.
     */
    async getTransactions(tenantId: string, query: WalletTransactionQueryDto) {
        return walletRepository.getTransactions(tenantId, query);
    }
}

export const walletService = new WalletService();
