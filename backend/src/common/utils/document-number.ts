// Sequential document numbers (quotes, invoices, contracts, projects).
//
// `count + 1` collides as soon as one record is deleted: the next number is
// one that still exists and the unique index rejects the insert. Instead we
// look at the numbers already issued with the same prefix and continue after
// the highest numeric suffix.

function escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Returns the next number for `prefix` given the numbers already in use.
 * Only numbers that are exactly `prefix` followed by digits are considered,
 * so other formats sharing the prefix (e.g. `QT-2026-0001` vs `QT-00012`)
 * never skew the sequence.
 */
export function nextDocumentNumber(prefix: string, existing: Array<string | null | undefined>, pad = 4): string {
    const pattern = new RegExp(`^${escapeRegExp(prefix)}(\\d+)$`);
    let max = 0;
    for (const value of existing) {
        const match = typeof value === 'string' ? value.match(pattern) : null;
        if (match) {
            const seq = Number(match[1]);
            if (Number.isFinite(seq) && seq > max) max = seq;
        }
    }
    return `${prefix}${String(max + 1).padStart(pad, '0')}`;
}
