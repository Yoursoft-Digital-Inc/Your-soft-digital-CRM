import { prisma } from '../../config/database';

// ============================================================================
// DEALS WON — one definition for every screen (#119).
//
// A deal is won when, inside the date range:
//   - its lead reached WON, or
//   - one of its quotes was SIGNED / ACCEPTED, or
//   - one of its proposals was ACCEPTED.
// One lead is one deal, however many of those happened; a won quote with no
// lead is a deal of its own. The deal's value is its largest won quote
// (else its proposal's quote, else the lead's potential value).
//
// Analytics overview, Reports, Sales Analytics win/loss and lead-source
// "won" all read this, so they agree.
// ============================================================================

export interface DealsWonRange {
    gte?: Date;
    lte?: Date;
    lt?: Date;
}

export interface DealsWonScope {
    /** Deals owned by this sales rep (employee id): lead owner, else quote creator. */
    salesRepId?: string;
}

export interface WonDeal {
    key: string;
    leadId: string | null;
    leadSourceId: string | null;
    value: number;
    /** Sales rep (employee id) the deal counts for: lead owner, else quote creator. */
    ownerId: string | null;
}

export interface DealsWonSummary {
    dealsWon: number;
    dealsWonValue: number;
    deals: WonDeal[];
}

const round2 = (value: number) => Math.round(value * 100) / 100;

export async function getDealsWon(
    tenantId: string,
    range?: DealsWonRange,
    scope: DealsWonScope = {},
): Promise<DealsWonSummary> {
    const inRange = range && Object.keys(range).length > 0 ? range : undefined;
    const leadOwner = scope.salesRepId ? { assignedToId: scope.salesRepId } : undefined;

    const [quotes, proposals, leads] = await Promise.all([
        prisma.quote.findMany({
            where: {
                tenantId,
                status: { in: ['SIGNED', 'ACCEPTED'] },
                ...(inRange && {
                    OR: [
                        { signedAt: inRange },
                        { signedAt: null, acceptedAt: inRange },
                        { signedAt: null, acceptedAt: null, updatedAt: inRange },
                    ],
                }),
                ...(scope.salesRepId && {
                    AND: [{ OR: [{ lead: leadOwner }, { leadId: null, createdById: scope.salesRepId }] }],
                }),
            },
            select: { id: true, leadId: true, total: true, createdById: true, lead: { select: { leadSourceId: true, assignedToId: true } } },
        }),
        (prisma as any).proposal.findMany({
            where: {
                tenantId,
                status: 'ACCEPTED',
                ...(inRange && { OR: [{ signedAt: inRange }, { signedAt: null, updatedAt: inRange }] }),
                ...(leadOwner && { lead: leadOwner }),
            },
            select: { leadId: true, quote: { select: { total: true } }, lead: { select: { leadSourceId: true, assignedToId: true } } },
        }) as Promise<Array<{ leadId: string; quote: { total: unknown } | null; lead: { leadSourceId: string | null; assignedToId: string | null } | null }>>,
        prisma.lead.findMany({
            where: {
                tenantId,
                status: 'WON',
                ...(inRange && {
                    OR: [
                        { closedAt: inRange },
                        { closedAt: null, convertedAt: inRange },
                        { closedAt: null, convertedAt: null, updatedAt: inRange },
                    ],
                }),
                ...leadOwner,
            },
            select: { id: true, potentialValue: true, leadSourceId: true, assignedToId: true },
        }),
    ]);

    const deals = new Map<string, WonDeal & { fromQuote: boolean }>();
    const upsert = (key: string, leadId: string | null, leadSourceId: string | null, value: number, fromQuote: boolean, ownerId: string | null) => {
        const current = deals.get(key);
        if (!current) {
            deals.set(key, { key, leadId, leadSourceId, value, fromQuote, ownerId });
            return;
        }
        current.ownerId = current.ownerId || ownerId;
        // A won quote's total beats a lead's estimated potential value.
        if (fromQuote && !current.fromQuote) {
            current.value = value;
            current.fromQuote = true;
        } else if (fromQuote === current.fromQuote) {
            current.value = Math.max(current.value, value);
        }
        current.leadSourceId = current.leadSourceId || leadSourceId;
    };

    for (const quote of quotes) {
        upsert(quote.leadId || `quote:${quote.id}`, quote.leadId, quote.lead?.leadSourceId || null, Number(quote.total) || 0, true,
            quote.leadId ? quote.lead?.assignedToId || null : quote.createdById || null);
    }
    for (const proposal of proposals) {
        upsert(proposal.leadId, proposal.leadId, proposal.lead?.leadSourceId || null, Number(proposal.quote?.total) || 0, true, proposal.lead?.assignedToId || null);
    }
    for (const lead of leads) {
        upsert(lead.id, lead.id, lead.leadSourceId, Number(lead.potentialValue) || 0, false, lead.assignedToId || null);
    }

    const list = [...deals.values()].map(({ fromQuote: _fromQuote, ...deal }) => ({ ...deal, value: round2(deal.value) }));
    return {
        dealsWon: list.length,
        dealsWonValue: round2(list.reduce((sum, deal) => sum + deal.value, 0)),
        deals: list,
    };
}
