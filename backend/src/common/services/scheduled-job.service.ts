import os from 'os';
import { randomUUID } from 'crypto';
import { Prisma, ScheduledJob, ScheduledJobStatus } from '@prisma/client';
import { prisma } from '../../config/database';
import { logger } from '../utils/logger';

// ============================================================================
// SCHEDULED JOB QUEUE
//
// Per-record reminders (quote signature reminders, proposal follow-ups, ...)
// are stored as ScheduledJob rows instead of in-memory timers, so they survive
// restarts and deploys and run exactly once even with several API processes.
//
// - A job is claimed atomically: UPDATE ... WHERE id IN (SELECT ... FOR UPDATE
//   SKIP LOCKED) RETURNING *. Two workers never get the same row.
// - A failed job is retried with exponential backoff up to MAX_ATTEMPTS, then
//   marked FAILED with the last error.
// - A RUNNING job whose worker died (lock older than STALE_LOCK_MS) is put
//   back to PENDING, or FAILED if it has no attempts left.
// ============================================================================

export type ScheduledJobHandler = (job: ScheduledJob) => Promise<void>;

export const SCHEDULED_JOB_CONFIG = {
    pollIntervalMs: 30 * 1000,
    batchSize: 20,
    maxAttempts: 5,
    baseBackoffMs: 5 * 60 * 1000,
    staleLockMs: 15 * 60 * 1000,
};

/** 5 min, 10 min, 20 min, 40 min ... after the 1st, 2nd, 3rd, 4th failure. */
export function retryDelayMs(attempts: number, baseMs: number = SCHEDULED_JOB_CONFIG.baseBackoffMs): number {
    return baseMs * 2 ** Math.max(0, attempts - 1);
}

export interface EnqueueScheduledJobInput {
    tenantId: string;
    type: string;
    payload: Prisma.InputJsonObject;
    runAt: Date;
}

function errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

export class ScheduledJobService {
    private readonly handlers = new Map<string, ScheduledJobHandler>();
    private timer: ReturnType<typeof setInterval> | null = null;
    private ticking = false;
    readonly workerId = `${os.hostname()}:${process.pid}:${randomUUID().slice(0, 8)}`;

    registerHandler(type: string, handler: ScheduledJobHandler): void {
        this.handlers.set(type, handler);
    }

    async enqueue(input: EnqueueScheduledJobInput): Promise<ScheduledJob> {
        return prisma.scheduledJob.create({
            data: {
                tenantId: input.tenantId,
                type: input.type,
                payload: input.payload,
                runAt: input.runAt,
            },
        });
    }

    async enqueueMany(inputs: EnqueueScheduledJobInput[]): Promise<number> {
        if (inputs.length === 0) return 0;
        const result = await prisma.scheduledJob.createMany({
            data: inputs.map((input) => ({
                tenantId: input.tenantId,
                type: input.type,
                payload: input.payload,
                runAt: input.runAt,
            })),
        });
        return result.count;
    }

    /**
     * Cancels every PENDING job of the given types whose payload has
     * `payload[key] === value` (e.g. all reminders for one quote).
     */
    async cancelPending(tenantId: string, types: string[], key: string, value: string): Promise<number> {
        const result = await prisma.scheduledJob.updateMany({
            where: {
                tenantId,
                type: { in: types },
                status: ScheduledJobStatus.PENDING,
                payload: { path: [key], equals: value },
            },
            data: { status: ScheduledJobStatus.CANCELLED },
        });
        return result.count;
    }

    /**
     * Atomically claims up to `limit` due PENDING jobs of the types this
     * process can handle. SKIP LOCKED means concurrent workers each get a
     * different set of rows instead of waiting on, or double-claiming, them.
     * Timestamps are stored as UTC without a time zone, hence AT TIME ZONE.
     */
    async claimDueJobs(limit: number = SCHEDULED_JOB_CONFIG.batchSize): Promise<ScheduledJob[]> {
        const types = [...this.handlers.keys()];
        if (types.length === 0) return [];
        return prisma.$queryRaw<ScheduledJob[]>`
            UPDATE "ScheduledJob"
            SET "status" = 'RUNNING'::"ScheduledJobStatus",
                "attempts" = "attempts" + 1,
                "lockedAt" = (NOW() AT TIME ZONE 'UTC'),
                "lockedBy" = ${this.workerId},
                "updatedAt" = (NOW() AT TIME ZONE 'UTC')
            WHERE "id" IN (
                SELECT "id" FROM "ScheduledJob"
                WHERE "status" = 'PENDING'::"ScheduledJobStatus"
                  AND "runAt" <= (NOW() AT TIME ZONE 'UTC')
                  AND "type" IN (${Prisma.join(types)})
                ORDER BY "runAt" ASC
                LIMIT ${limit}
                FOR UPDATE SKIP LOCKED
            )
            RETURNING *`;
    }

    /** Puts jobs whose worker died mid-run back in the queue (or fails them). */
    async recoverStaleLocks(now: Date = new Date()): Promise<{ requeued: number; failed: number }> {
        const cutoff = new Date(now.getTime() - SCHEDULED_JOB_CONFIG.staleLockMs);
        const stale = { status: ScheduledJobStatus.RUNNING, lockedAt: { lt: cutoff } };
        const failed = await prisma.scheduledJob.updateMany({
            where: { ...stale, attempts: { gte: SCHEDULED_JOB_CONFIG.maxAttempts } },
            data: {
                status: ScheduledJobStatus.FAILED,
                lockedAt: null,
                lockedBy: null,
                lastError: 'Worker stopped while running the job; no attempts left',
            },
        });
        const requeued = await prisma.scheduledJob.updateMany({
            where: stale,
            data: {
                status: ScheduledJobStatus.PENDING,
                lockedAt: null,
                lockedBy: null,
                lastError: 'Worker stopped while running the job; requeued',
            },
        });
        if (failed.count || requeued.count) {
            logger.warn('[ScheduledJobs] Recovered stale job locks', { requeued: requeued.count, failed: failed.count });
        }
        return { requeued: requeued.count, failed: failed.count };
    }

    /** Runs one claimed job and records DONE, a retry, or FAILED. */
    async runJob(job: ScheduledJob, now: Date = new Date()): Promise<ScheduledJobStatus> {
        const handler = this.handlers.get(job.type);
        // Only rows still locked by this worker are finished here; a row that
        // was recovered as stale and re-claimed elsewhere is left alone.
        const owned = { id: job.id, status: ScheduledJobStatus.RUNNING, lockedBy: this.workerId };
        try {
            if (!handler) throw new Error(`No handler registered for job type ${job.type}`);
            await handler(job);
            await prisma.scheduledJob.updateMany({
                where: owned,
                data: { status: ScheduledJobStatus.DONE, lockedAt: null, lockedBy: null, lastError: null },
            });
            return ScheduledJobStatus.DONE;
        } catch (error) {
            const message = errorMessage(error).slice(0, 2000);
            const exhausted = job.attempts >= SCHEDULED_JOB_CONFIG.maxAttempts;
            await prisma.scheduledJob.updateMany({
                where: owned,
                data: exhausted
                    ? { status: ScheduledJobStatus.FAILED, lockedAt: null, lockedBy: null, lastError: message }
                    : {
                        status: ScheduledJobStatus.PENDING,
                        lockedAt: null,
                        lockedBy: null,
                        lastError: message,
                        runAt: new Date(now.getTime() + retryDelayMs(job.attempts)),
                    },
            });
            logger.warn('[ScheduledJobs] Job failed', {
                jobId: job.id,
                type: job.type,
                attempts: job.attempts,
                willRetry: !exhausted,
                error: message,
            });
            return exhausted ? ScheduledJobStatus.FAILED : ScheduledJobStatus.PENDING;
        }
    }

    /** One worker tick: recover stale locks, claim a batch, run it. */
    async runOnce(): Promise<number> {
        if (this.ticking) return 0;
        this.ticking = true;
        try {
            await this.recoverStaleLocks();
            const jobs = await this.claimDueJobs();
            for (const job of jobs) {
                await this.runJob(job);
            }
            return jobs.length;
        } catch (error) {
            logger.error('[ScheduledJobs] Worker tick failed', { error: errorMessage(error) });
            return 0;
        } finally {
            this.ticking = false;
        }
    }

    start(intervalMs: number = SCHEDULED_JOB_CONFIG.pollIntervalMs): void {
        if (this.timer) return;
        if (String(process.env.SCHEDULED_JOBS_WORKER || '').toLowerCase() === 'false') {
            logger.info('[ScheduledJobs] Worker disabled by SCHEDULED_JOBS_WORKER=false');
            return;
        }
        void this.runOnce();
        this.timer = setInterval(() => {
            void this.runOnce();
        }, intervalMs);
        logger.info('[ScheduledJobs] Worker started', { workerId: this.workerId, intervalMs, types: [...this.handlers.keys()] });
    }

    stop(): void {
        if (this.timer) {
            clearInterval(this.timer);
            this.timer = null;
        }
    }
}

export const scheduledJobService = new ScheduledJobService();
