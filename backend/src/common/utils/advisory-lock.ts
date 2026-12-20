import { prisma } from '../../config/database';
import { logger } from './logger';

export interface AdvisoryLockResult<T> {
    acquired: boolean;
    result?: T;
}

/**
 * Runs `fn` only if this process wins a Postgres advisory lock named `name`.
 * App-wide sweeps (overdue invoices, scheduled email, IMAP polling, ...) run in
 * every API process; the lock makes sure only one of them works at a time and
 * the others skip that tick instead of doing the same work twice.
 *
 * The lock is transaction-scoped (pg_try_advisory_xact_lock), so it is always
 * released on the same pooled connection that took it, even if `fn` throws.
 */
export async function withAdvisoryLock<T>(
    name: string,
    fn: () => Promise<T>,
    options: { timeoutMs?: number } = {},
): Promise<AdvisoryLockResult<T>> {
    const timeoutMs = options.timeoutMs ?? 10 * 60 * 1000;
    return prisma.$transaction(async (tx) => {
        const rows = await tx.$queryRaw<Array<{ locked: boolean }>>`SELECT pg_try_advisory_xact_lock(hashtext(${name})) AS "locked"`;
        if (!rows[0]?.locked) {
            logger.debug(`[AdvisoryLock] ${name} is held by another process; skipping this run`);
            return { acquired: false };
        }
        return { acquired: true, result: await fn() };
    }, { maxWait: 10_000, timeout: timeoutMs });
}
