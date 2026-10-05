import type { Prisma } from '@prisma/client';

export async function lockStripeKey(tx: Prisma.TransactionClient, key: string): Promise<void> {
  await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${`zodo-stripe:${key}`}, 0))`;
}
