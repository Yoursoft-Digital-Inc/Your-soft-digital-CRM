import { Prisma } from '@prisma/client';

export async function lockInvoice(tx: Prisma.TransactionClient, id: string, tenantId: string): Promise<void> {
    // Serialize balance changes across invoice edits and payment create/update/delete.
    await tx.$queryRaw`SELECT "id" FROM "Invoice" WHERE "id" = ${id} AND "tenantId" = ${tenantId} FOR UPDATE`;
}
