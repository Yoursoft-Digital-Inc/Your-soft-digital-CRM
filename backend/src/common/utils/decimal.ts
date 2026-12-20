import { Prisma } from '@prisma/client';

/** A Prisma Decimal turned into a plain number, recursively through objects and arrays. */
export type DecimalsToNumbers<T> =
    T extends Prisma.Decimal ? number
    : T extends Date ? T
    : T extends Array<infer U> ? Array<DecimalsToNumbers<U>>
    : T extends object ? { [K in keyof T]: DecimalsToNumbers<T[K]> }
    : T;

function isDecimal(value: unknown): value is Prisma.Decimal {
    // Duck-typed so it also recognises Decimals from another copy of decimal.js.
    return typeof value === 'object'
        && value !== null
        && typeof (value as any).toNumber === 'function'
        && 'd' in value && 'e' in value && 's' in value;
}

/**
 * Money is stored as exact DECIMAL columns, but the API keeps returning plain
 * numbers (a Prisma Decimal would otherwise serialise as a JSON string).
 * Use at the repository / DTO boundary.
 */
export function decimalsToNumbers<T>(value: T): DecimalsToNumbers<T> {
    if (isDecimal(value)) return value.toNumber() as DecimalsToNumbers<T>;
    if (value === null || typeof value !== 'object' || value instanceof Date || Buffer.isBuffer(value)) {
        return value as DecimalsToNumbers<T>;
    }
    if (Array.isArray(value)) return value.map((item) => decimalsToNumbers(item)) as DecimalsToNumbers<T>;
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
        out[key] = decimalsToNumbers(item);
    }
    return out as DecimalsToNumbers<T>;
}

/** Exact money value; accepts numbers, numeric strings and Prisma Decimals. */
export function toDecimal(value: Prisma.Decimal.Value | null | undefined): Prisma.Decimal {
    return new Prisma.Decimal(value ?? 0);
}
