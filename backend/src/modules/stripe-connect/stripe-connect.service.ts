import { createHash, createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { Prisma } from '@prisma/client';
import type Stripe from 'stripe';
import { config } from '../../config';
import { prisma } from '../../config/database';
import { DataAccessContext, mergeWhereWithAccess } from '../../common/access/data-access';
import { BadRequestError, ConflictError, NotFoundError, ServiceUnavailableError, UnauthorizedError } from '../../common/errors/HttpErrors';
import { AppError } from '../../common/errors/AppError';
import { invoiceAccessWhere } from '../invoices/finance-access';
import { invoiceCheckoutIdempotencyKeySchema } from '../invoices/invoices.validators';
import { getStripeClient, getStripeConfig } from '../stripe/stripe.client';
import { createHostedCheckout } from '../stripe/stripe.checkout';
import { lockStripeKey } from '../stripe/stripe.locks';
import type { CheckoutResponse, StripeMode } from '../stripe/stripe.types';

export interface InvoiceCheckoutContext {
    tenantId: string;
    userId?: string;
    dataAccess?: DataAccessContext;
}

export interface StripeConnectStatus {
    available: boolean;
    connected: boolean;
    chargesEnabled: boolean;
    payoutsEnabled: boolean;
    readyForPayments: boolean;
    accountId?: string;
    mode: StripeMode;
    reason?: string;
}

function connectConfig() {
    const settings = getStripeConfig();
    if (!settings.connectClientId?.startsWith('ca_') || !settings.connectWebhookSecret?.startsWith('whsec_')) {
        throw new ServiceUnavailableError('Stripe Connect is not configured');
    }
    return settings;
}

function requireUser(context: InvoiceCheckoutContext): string {
    if (!context.userId) throw new UnauthorizedError('Sign in before connecting or using a payment account');
    return context.userId;
}

function stateSignature(nonce: string, context: InvoiceCheckoutContext, mode: StripeMode): string {
    return createHmac('sha256', config.jwt.accessSecret)
        .update(JSON.stringify(['stripe-connect-oauth-v1', nonce, context.tenantId, requireUser(context), mode]))
        .digest('base64url');
}

function tokenHash(state: string): string {
    return createHash('sha256').update(state).digest('hex');
}

function accountReadiness(account: Stripe.Account) {
    return {
        chargesEnabled: account.charges_enabled === true,
        payoutsEnabled: account.payouts_enabled === true,
        cardPaymentsActive: account.capabilities?.card_payments === 'active',
        detailsSubmitted: account.details_submitted === true,
    };
}

export function invoiceAmountCents(invoice: { total: Prisma.Decimal; amountPaid: Prisma.Decimal; amountDue: Prisma.Decimal; status: string; currency: string }): number {
    if (!['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'INR', 'CNY'].includes(invoice.currency)) {
        throw new ConflictError('Hosted invoice checkout currently supports two-decimal invoice currencies only');
    }
    if (['CANCELLED', 'REFUNDED', 'PAID'].includes(invoice.status)) {
        throw new ConflictError('This invoice cannot accept another payment');
    }
    const due = new Prisma.Decimal(invoice.total).minus(invoice.amountPaid);
    if (!due.isFinite() || due.lte(0) || due.decimalPlaces() > 2 || !due.eq(invoice.amountDue)) {
        throw new ConflictError('The invoice has no valid outstanding balance');
    }
    const cents = due.times(100).toNumber();
    if (!Number.isSafeInteger(cents) || cents > 99_999_999) {
        throw new ConflictError('The invoice amount exceeds hosted checkout limits');
    }
    return cents;
}

class StripeConnectService {
    async getStatus(tenantId: string): Promise<StripeConnectStatus> {
        const connection = await prisma.stripeConnection.findUnique({ where: { tenantId } });
        let mode: StripeMode = process.env.STRIPE_MODE === 'live' ? 'live' : 'test';
        let available = false;
        try {
            mode = connectConfig().mode;
            available = true;
        } catch (error) {
            if (!(error instanceof AppError) || error.statusCode !== 503) throw error;
        }
        const disconnecting = connection?.status === 'DISCONNECTING' && connection.mode === mode;
        let connected = (connection?.status === 'ACTIVE' || disconnecting) && connection?.mode === mode;
        let verificationFailed = false;
        if (available && connected && !disconnecting && connection) {
            try {
                const account = await getStripeClient().accounts.retrieve(connection.accountId);
                if (account.id !== connection.accountId || account.type !== 'standard') throw new Error('Ineligible account');
                const readiness = accountReadiness(account);
                const refreshed = await prisma.stripeConnection.updateMany({
                    where: { tenantId, accountId: connection.accountId, mode, status: 'ACTIVE' }, data: readiness,
                });
                connected = refreshed.count === 1;
                Object.assign(connection, readiness);
            } catch {
                verificationFailed = true;
            }
        }
        const verified = available && connected && !disconnecting && !verificationFailed;
        const readyForPayments = verified && connection?.chargesEnabled === true && connection?.payoutsEnabled === true
            && connection?.cardPaymentsActive === true && connection?.detailsSubmitted === true;
        return {
            available: available && !verificationFailed,
            connected,
            chargesEnabled: verified && connection?.chargesEnabled === true,
            payoutsEnabled: verified && connection?.payoutsEnabled === true,
            readyForPayments,
            ...(connected && connection ? { accountId: connection.accountId } : {}),
            mode,
            ...(verificationFailed ? { reason: 'Stripe account readiness could not be verified. Try refreshing again.' }
                : !available ? { reason: 'Stripe Connect is not configured or enabled' }
                : disconnecting ? { reason: 'Stripe disconnection is not confirmed. Retry disconnect or revoke access in Stripe.' }
                    : connection && connection.status !== 'DISCONNECTED' && connection.mode !== mode ? { reason: 'The stored Stripe account belongs to a different payment mode' }
                : !connected ? { reason: 'Connect your Stripe merchant account' }
                    : !readyForPayments
                        ? { reason: 'Complete your account requirements in Stripe before accepting payments' } : {}),
        };
    }

    async authorize(context: InvoiceCheckoutContext): Promise<{ url: string }> {
        const userId = requireUser(context);
        const settings = connectConfig();
        const nonce = randomBytes(32).toString('base64url');
        const state = `${nonce}.${stateSignature(nonce, context, settings.mode)}`;
        await prisma.$transaction(async tx => {
            await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${`stripe-connect:${context.tenantId}`}, 0))`;
            const connection = await tx.stripeConnection.findUnique({ where: { tenantId: context.tenantId } });
            if (connection && connection.status !== 'DISCONNECTED') throw new ConflictError('Disconnect the existing Stripe account before connecting another');
            await tx.stripeOAuthState.updateMany({
                where: { tenantId: context.tenantId, userId, consumedAt: null }, data: { consumedAt: new Date() },
            });
            await tx.stripeOAuthState.create({ data: {
                tenantId: context.tenantId, userId, tokenHash: tokenHash(state), mode: settings.mode,
                expiresAt: new Date(Date.now() + 10 * 60_000),
            } });
        });
        const url = new URL('https://connect.stripe.com/oauth/authorize');
        url.search = new URLSearchParams({
            response_type: 'code', client_id: settings.connectClientId!, scope: 'read_write', state,
            redirect_uri: `${settings.frontendOrigin}/workspace/integrations/stripe`,
        }).toString();
        return { url: url.toString() };
    }

    async complete(context: InvoiceCheckoutContext, input: { state: string; code: string }): Promise<StripeConnectStatus> {
        const userId = requireUser(context);
        const settings = connectConfig();
        const parts = /^([A-Za-z0-9_-]{43})\.([A-Za-z0-9_-]{43})$/.exec(input.state);
        if (!parts || !timingSafeEqual(Buffer.from(parts[2]), Buffer.from(stateSignature(parts[1], context, settings.mode)))) {
            throw new BadRequestError('Invalid Stripe connection state');
        }
        // Consume before the provider call; failures require a fresh authorization.
        const consumed = await prisma.stripeOAuthState.updateMany({ where: {
            tokenHash: tokenHash(input.state), tenantId: context.tenantId, userId, mode: settings.mode,
            consumedAt: null, expiresAt: { gt: new Date() },
        }, data: { consumedAt: new Date() } });
        if (consumed.count !== 1) throw new BadRequestError('Stripe connection state has expired or was already used');
        const stripe = getStripeClient();
        let token: Stripe.OAuthToken;
        let account: Stripe.Account;
        try {
            token = await stripe.oauth.token({ grant_type: 'authorization_code', code: input.code });
            if (token.livemode !== (settings.mode === 'live') || token.scope !== 'read_write' || !/^acct_[A-Za-z0-9]+$/.test(token.stripe_user_id || '')) {
                throw new ConflictError('Stripe authorization does not match the configured account mode or permissions');
            }
            account = await stripe.accounts.retrieve(token.stripe_user_id!);
        } catch (error) {
            if (error instanceof AppError && error.statusCode === 409) throw error;
            throw new ServiceUnavailableError('Stripe connection could not be verified. Start a new connection attempt.');
        }
        if (account.id !== token.stripe_user_id || account.type !== 'standard') {
            throw new ConflictError('Connect an eligible Standard Stripe merchant account');
        }
        try {
            await prisma.$transaction(async tx => {
                await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${`stripe-connect:${context.tenantId}`}, 0))`;
                const stillValid = await tx.stripeOAuthState.findFirst({ where: {
                    tokenHash: tokenHash(input.state), tenantId: context.tenantId, userId, expiresAt: { gt: new Date() },
                } });
                if (!stillValid) throw new ConflictError('Stripe connection was cancelled. Start a new connection attempt.');
                const existing = await tx.stripeConnection.findUnique({ where: { tenantId: context.tenantId } });
                if (existing && existing.status !== 'DISCONNECTED') throw new ConflictError('A Stripe account is already connected or being disconnected');
                const data = { accountId: account.id, mode: settings.mode, status: 'ACTIVE', ...accountReadiness(account), disconnectedAt: null, createdByUserId: userId };
                await tx.stripeConnection.upsert({ where: { tenantId: context.tenantId },
                    create: { tenantId: context.tenantId, ...data }, update: data });
            });
        } catch (error) {
            if ((error as { code?: string }).code === 'P2002') throw new ConflictError('This Stripe account is already connected to another workspace');
            throw error;
        }
        return this.getStatus(context.tenantId);
    }

    async disconnect(context: InvoiceCheckoutContext): Promise<StripeConnectStatus> {
        requireUser(context);
        const settings = connectConfig();
        // Stop issuing new links even if remote revocation fails or times out.
        const connection = await prisma.$transaction(async tx => {
            await lockStripeKey(tx, `tenant:${context.tenantId}`);
            await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${`stripe-connect:${context.tenantId}`}, 0))`;
            const current = await tx.stripeConnection.findUnique({ where: { tenantId: context.tenantId } });
            const pending = await tx.stripeCheckout.findFirst({ where: {
                tenantId: context.tenantId, kind: 'INVOICE', status: { in: ['PENDING', 'OPEN', 'RECONCILIATION_REQUIRED', 'DISPUTED'] },
            } });
            if (pending) throw new ConflictError('Resolve outstanding invoice payment links, disputes, or reconciliation holds before disconnecting Stripe');
            await tx.stripeOAuthState.updateMany({ where: { tenantId: context.tenantId }, data: { expiresAt: new Date(), consumedAt: new Date() } });
            await tx.stripeConnection.updateMany({ where: { tenantId: context.tenantId }, data: {
                status: 'DISCONNECTING', chargesEnabled: false, payoutsEnabled: false, cardPaymentsActive: false, disconnectedAt: new Date(),
            } });
            return current;
        });
        if (connection && connection.mode === settings.mode) {
            try {
                await getStripeClient().oauth.deauthorize({ client_id: settings.connectClientId!, stripe_user_id: connection.accountId });
            } catch {
                throw new ServiceUnavailableError('Payments are disabled locally. Stripe revocation could not be confirmed; retry disconnect or revoke access in Stripe.');
            }
        } else if (connection) {
            throw new ConflictError('Payments are disabled locally. The Stripe account mode differs; revoke access in Stripe before reconnecting.');
        }
        await prisma.stripeConnection.updateMany({ where: { tenantId: context.tenantId, status: 'DISCONNECTING' }, data: { status: 'DISCONNECTED' } });
        return this.getStatus(context.tenantId);
    }

    async createInvoiceCheckout(context: InvoiceCheckoutContext, invoiceId: string, idempotencyKey: string): Promise<CheckoutResponse> {
        const userId = requireUser(context);
        if (!invoiceCheckoutIdempotencyKeySchema.safeParse(idempotencyKey).success) throw new BadRequestError('A valid idempotency key is required');
        const settings = connectConfig();
        const invoice = await prisma.invoice.findFirst({
            where: mergeWhereWithAccess({ id: invoiceId, tenantId: context.tenantId }, invoiceAccessWhere(context.dataAccess)),
            include: { client: { select: { primaryEmail: true } } },
        });
        if (!invoice) throw new NotFoundError('Invoice not found');
        const amountCents = invoiceAmountCents(invoice);
        const connection = await prisma.stripeConnection.findUnique({ where: { tenantId: context.tenantId } });
        if (!connection || connection.status !== 'ACTIVE' || connection.mode !== settings.mode) {
            throw new ConflictError('Connect an active Stripe account for this workspace before creating payment links');
        }
        let account: Stripe.Account;
        try { account = await getStripeClient().accounts.retrieve(connection.accountId); }
        catch { throw new ServiceUnavailableError('Stripe merchant readiness could not be verified'); }
        const readiness = accountReadiness(account);
        if (account.id !== connection.accountId || account.type !== 'standard') throw new ConflictError('The connected Stripe account is not eligible for direct charges');
        const updated = await prisma.stripeConnection.updateMany({
            where: { tenantId: context.tenantId, accountId: connection.accountId, mode: settings.mode, status: 'ACTIVE' }, data: readiness,
        });
        if (updated.count !== 1 || !Object.values(readiness).every(Boolean)) {
            throw new ConflictError('Complete your Stripe account requirements before accepting invoice payments');
        }
        return createHostedCheckout({
            kind: 'INVOICE', tenantId: context.tenantId, userId, invoiceId, connectedAccountId: connection.accountId,
            amountCents, currency: invoice.currency.toLowerCase(), customerEmail: invoice.client?.primaryEmail || undefined,
        }, idempotencyKey);
    }
}

export const stripeConnectService = new StripeConnectService();
