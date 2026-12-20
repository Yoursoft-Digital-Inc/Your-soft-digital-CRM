import { proposalsRepository } from './proposals.repository';
import { nextDocumentNumber } from '../../common/utils/document-number';
import { toProposalResponseDto } from './proposals.dto';
import type { CreateProposalDto, UpdateProposalDto, ProposalQueryDto } from '@contracts/proposal';
import { NotFoundError, BadRequestError, ConflictError } from '../../common/errors/HttpErrors';
import { ErrorCodes } from '../../common/errors/errorCodes';
import { activityLogger } from '../../common/services/activity-logger.service';
import { eventBus } from '../../common/events/event-bus';
import { generateProposalPdfBuffer } from './proposal-pdf';
import { proposalReminderService } from './proposal-reminder.service';
import { decimalsToNumbers } from '../../common/utils/decimal';
import { prisma } from '../../config/database';
import { randomUUID } from 'crypto';
import { logger } from '../../common/utils/logger';
import { config } from '../../config';
import jwt from 'jsonwebtoken';


// ============================================================================
// PROPOSALS SERVICE — Stage 3C
//
// Orchestrates proposal creation from a quote + AI estimate.
// Enforces the validation chain: estimate → quote → proposal.
// ============================================================================

export class ProposalsService {

    // ── Create Proposal from Quote ──────────────────────────────────────

    async create(tenantId: string, data: CreateProposalDto, createdById?: string) {
        // 1. Validate: quote must exist and belong to this tenant
        const quote = await prisma.quote.findFirst({
            where: { id: data.quoteId, tenantId },
            include: {
                items: { orderBy: { sortOrder: 'asc' } },
                lead: { select: { id: true, firstName: true, lastName: true, propertyAddress: true } },
            },
        });
        if (!quote) {
            throw new BadRequestError('Quote not found. A proposal cannot be created without a quote.');
        }

        // 2. Validate: quote must be linked to a lead
        if (!quote.leadId || quote.leadId !== data.leadId) {
            throw new BadRequestError('Lead ID mismatch. The quote must be linked to the same lead.');
        }

        // 3. Validate: quote should have a linked AI estimate (soft check — warn but allow)
        let roofEstimateId = data.roofEstimateId || quote.roofEstimateId || null;
        // An estimate id from the request must belong to this company.
        if (data.roofEstimateId) {
            const ownEstimate = await prisma.roofEstimate.findFirst({ where: { id: data.roofEstimateId, tenantId }, select: { id: true } });
            if (!ownEstimate) throw new NotFoundError('Roof estimate not found', ErrorCodes.RESOURCE_NOT_FOUND);
        }
        if (!roofEstimateId) {
            logger.warn('[ProposalsService] Creating proposal without AI estimate link', {
                quoteId: data.quoteId,
                leadId: data.leadId,
            });
        }

        // 4. Generate proposal number: PR-YYYY-NNNN
        //    Continue after the highest number issued this year (a row count
        //    collided with an existing number after any deletion → 409).
        const prefix = `PR-${new Date().getFullYear()}-`;
        const issued = await (prisma as any).proposal.findMany({
            where: { tenantId, proposalNumber: { startsWith: prefix } },
            select: { proposalNumber: true },
        }) as Array<{ proposalNumber: string }>;
        const proposalNumber = nextDocumentNumber(prefix, issued.map((row) => row.proposalNumber), 4);

        // 5. Generate default scope of work
        const leadName = quote.lead
            ? `${quote.lead.firstName} ${quote.lead.lastName}`.trim()
            : 'the client';
        const propertyAddr = quote.lead?.propertyAddress || 'the specified address';

        const defaultScope = [
            `Complete roof replacement for ${leadName} at ${propertyAddr}.`,
            '',
            'The scope of work includes:',
            '• Removal and disposal of existing roofing materials',
            '• Inspection and repair of roof decking as needed',
            '• Installation of new underlayment and ice/water shield',
            '• Installation of new roofing materials as specified in the quote',
            '• Installation of new flashing, ridge caps, and ventilation',
            '• Full cleanup and debris removal',
            '• Final walkthrough and inspection',
        ].join('\n');

        // 6. Create the proposal
        const proposal = await proposalsRepository.create(
            tenantId,
            {
                ...data,
                roofEstimateId,
                proposalNumber,
                scopeOfWork: data.scopeOfWork || defaultScope,
            },
            createdById,
        );
        const dto = toProposalResponseDto(proposal);

        activityLogger.log({
            tenantId,
            entityType: 'Proposal',
            entityId: dto.id,
            action: 'CREATE',
            module: 'proposals',
            description: `Created proposal "${proposalNumber}" for lead "${dto.leadName}"`,
            metadata: { proposalNumber, quoteId: data.quoteId, leadId: data.leadId, createdById },
        });

        return dto;
    }

    // ── Get by ID ───────────────────────────────────────────────────────

    async getById(id: string, tenantId: string) {
        const proposal = await proposalsRepository.findById(id, tenantId);
        if (!proposal) throw new NotFoundError('Proposal not found', ErrorCodes.RESOURCE_NOT_FOUND);
        return toProposalResponseDto(proposal);
    }

    // ── Get many ────────────────────────────────────────────────────────

    async getMany(tenantId: string, query: ProposalQueryDto) {
        const { data, total } = await proposalsRepository.findMany(tenantId, query);
        const page = query.page || 1;
        const limit = query.limit || 20;
        return {
            data: data.map(toProposalResponseDto),
            meta: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
                hasNextPage: page < Math.ceil(total / limit),
                hasPrevPage: page > 1,
            },
        };
    }

    // ── Update ──────────────────────────────────────────────────────────

    async update(id: string, tenantId: string, data: UpdateProposalDto) {
        const existing = await proposalsRepository.findById(id, tenantId);
        if (!existing) throw new NotFoundError('Proposal not found', ErrorCodes.RESOURCE_NOT_FOUND);
        // Acceptance and signatures come only from the customer's signing flow.
        const d = data as Record<string, unknown>;
        if ((d.status === 'ACCEPTED' && (existing as any).status !== 'ACCEPTED')
            || d.signedAt != null || d.signedByName != null || d.signatureData != null) {
            throw new BadRequestError('A proposal is accepted only through the customer signing flow');
        }

        const proposal = await proposalsRepository.update(id, tenantId, data);
        const dto = toProposalResponseDto(proposal);

        activityLogger.log({
            tenantId,
            entityType: 'Proposal',
            entityId: dto.id,
            action: 'UPDATE',
            module: 'proposals',
            description: `Updated proposal "${dto.proposalNumber}"`,
            metadata: { updatedFields: Object.keys(data) },
        });

        return dto;
    }

    // ── Delete ──────────────────────────────────────────────────────────

    async delete(id: string, tenantId: string) {
        const existing = await proposalsRepository.findById(id, tenantId);
        if (!existing) throw new NotFoundError('Proposal not found', ErrorCodes.RESOURCE_NOT_FOUND);

        activityLogger.log({
            tenantId,
            entityType: 'Proposal',
            entityId: id,
            action: 'DELETE',
            module: 'proposals',
            description: `Deleted proposal "${(existing as any).proposalNumber || id}"`,
        });

        await proposalsRepository.delete(id, tenantId);
    }

    // ── Generate Proposal PDF ───────────────────────────────────────────

    async generatePdf(id: string, tenantId: string): Promise<{ buffer: Buffer; fileName: string }> {
        const proposal = await proposalsRepository.findById(id, tenantId);
        if (!proposal) throw new NotFoundError('Proposal not found', ErrorCodes.RESOURCE_NOT_FOUND);

        // Load full quote data with items
        const quote = await prisma.quote.findFirst({
            where: { id: proposal.quoteId, tenantId },
            include: { items: { orderBy: { sortOrder: 'asc' } } },
        });
        if (!quote) throw new BadRequestError('Linked quote not found');

        // Load AI estimate data
        let estimate: any = null;
        if (proposal.roofEstimateId) {
            estimate = decimalsToNumbers(await prisma.roofEstimate.findFirst({
                where: { id: proposal.roofEstimateId, tenantId },
            }));
        }

        // Load company settings
        const settings = await prisma.roofEstimateSettings.findUnique({
            where: { tenantId },
        });

        // Load lead info
        const lead = await prisma.lead.findUnique({
            where: { id: proposal.leadId },
            select: { firstName: true, lastName: true, propertyAddress: true },
        });

        const leadName = lead
            ? `${lead.firstName} ${lead.lastName}`.trim()
            : 'Unknown';

        // Generate PDF
        const { buffer, fileName } = generateProposalPdfBuffer({
            companyName: settings?.companyName || 'ZODO Roofing',
            companyPhone: settings?.companyPhone || undefined,
            companyEmail: settings?.companyEmail || undefined,
            companyAddress: settings?.companyAddress || undefined,
            proposalNumber: (proposal as any).proposalNumber,
            createdAt: proposal.createdAt.toISOString(),
            leadName,
            propertyAddress: lead?.propertyAddress || '',
            customMessage: proposal.customMessageToClient || undefined,
            scopeOfWork: proposal.scopeOfWork || undefined,
            quoteNumber: quote.quoteNumber,
            currency: quote.currency || 'CAD',
            items: (quote.items || []).map((item: any) => ({
                description: item.description,
                quantity: Number(item.quantity),
                unitPrice: Number(item.unitPrice),
                total: Number(item.total),
            })),
            subtotal: Number(quote.subtotal),
            taxAmount: Number(quote.taxAmount),
            discountAmount: Number(quote.discountAmount),
            total: Number(quote.total),
            paymentScheduleType: (quote as any).paymentScheduleType || undefined,
            warrantySelected: (quote as any).warrantySelected || undefined,
            quoteNotes: quote.notes || undefined,
            roofAreaSqft: estimate?.roofAreaSqft || undefined,
            roofPitch: estimate?.pitch || undefined,
            roofType: estimate?.roofType || undefined,
            stories: estimate?.stories || undefined,
            ridgeLengthFt: estimate?.ridgeLengthFt || undefined,
            valleyLengthFt: estimate?.valleyLengthFt || undefined,
            eaveLengthFt: estimate?.eaveLengthFt || undefined,
            totalEstimate: estimate?.totalEstimate || undefined,
            termsAndConditions: proposal.termsAndConditions || undefined,
        });

        // Update proposal with PDF metadata. Only a DRAFT moves to GENERATED:
        // re-rendering (download, email attachment, a late background render)
        // must not pull a Sent/Viewed proposal back to Generated.
        await prisma.proposal.updateMany({
            where: { id, tenantId },
            data: { pdfGeneratedAt: new Date() },
        });
        await prisma.proposal.updateMany({
            where: { id, tenantId, status: 'DRAFT' },
            data: { status: 'GENERATED' },
        });

        activityLogger.log({
            tenantId,
            entityType: 'Proposal',
            entityId: id,
            action: 'UPDATE',
            module: 'proposals',
            description: `Generated PDF for proposal "${(proposal as any).proposalNumber}"`,
            metadata: { fileName },
        });

        return { buffer, fileName };
    }

    // ── Generate + Emit Event (used after create) ───────────────────────

    async generateAndEmit(id: string, tenantId: string): Promise<void> {
        // Create already starts a background render and the editor may call
        // /generate as well: only the first caller renders and emits.
        const claim = await prisma.proposal.updateMany({
            where: { id, tenantId, status: 'DRAFT' },
            data: { status: 'GENERATED' },
        });
        if (claim.count === 0) {
            logger.info('[ProposalsService] Proposal already generated, skipping duplicate render', { proposalId: id });
            return;
        }

        let buffer: Buffer;
        let fileName: string;
        try {
            ({ buffer, fileName } = await this.generatePdf(id, tenantId));
        } catch (err) {
            await prisma.proposal.updateMany({
                where: { id, tenantId, status: 'GENERATED' },
                data: { status: 'DRAFT' },
            });
            throw err;
        }

        const proposal = await proposalsRepository.findById(id, tenantId);
        if (!proposal) return;

        const p = proposal as any;

        // Load lead for name resolution
        const lead = await prisma.lead.findUnique({
            where: { id: proposal.leadId },
            select: {
                firstName: true,
                lastName: true,
                assignedToId: true,
                assignedTo: { select: { userId: true } },
            },
        });

        const leadName = lead
            ? `${lead.firstName} ${lead.lastName}`.trim()
            : 'Unknown';

        // Emit proposal.generated event for downstream automations
        eventBus.emit('proposal.generated', {
            tenantId,
            leadId: proposal.leadId,
            leadName,
            proposalId: proposal.id,
            quoteId: proposal.quoteId,
            quoteNumber: p.quote?.quoteNumber || '',
            estimateId: proposal.roofEstimateId || '',
            total: p.quote ? Number(p.quote.total) : 0,
            pdfUrl: p.pdfUrl || undefined,
            ownerId: lead?.assignedToId || undefined,
            ownerUserId: lead?.assignedTo?.userId || undefined,
        });

        logger.info('[ProposalsService] proposal.generated event emitted', {
            proposalId: proposal.id,
            tenantId,
            leadName,
        });
    }

    // ── Stage 4: Send Proposal ──────────────────────────────────────────

    async sendProposal(
        id: string,
        tenantId: string,
        deliveryMethod: 'email' | 'sms' | 'email_sms',
        salesRepId: string,
    ) {
        const proposal = await proposalsRepository.findById(id, tenantId);
        if (!proposal) throw new NotFoundError('Proposal not found', ErrorCodes.RESOURCE_NOT_FOUND);

        const p = proposal as any;
        if (!['DRAFT', 'GENERATED'].includes(p.status)) {
            throw new BadRequestError(`Cannot send proposal in "${p.status}" status. Must be DRAFT or GENERATED.`);
        }

        // Load lead data for email/phone/name
        const lead = await prisma.lead.findUnique({
            where: { id: proposal.leadId },
            select: {
                firstName: true,
                lastName: true,
                email: true,
                phone: true,
                propertyAddress: true,
                assignedToId: true,
                assignedTo: { select: { userId: true } },
            },
        });
        if (!lead) throw new BadRequestError('Lead not found for this proposal');

        const leadName = `${lead.firstName} ${lead.lastName}`.trim();
        const leadEmail = lead.email || undefined;
        const leadPhone = lead.phone || undefined;

        // Validate delivery method vs available contact info
        if ((deliveryMethod === 'email' || deliveryMethod === 'email_sms') && !leadEmail) {
            throw new BadRequestError('Lead has no email address. Cannot send via email.');
        }
        if ((deliveryMethod === 'sms' || deliveryMethod === 'email_sms') && !leadPhone) {
            throw new BadRequestError('Lead has no phone number. Cannot send via SMS.');
        }

        // Generate signed JWT token for secure proposal link
        const tokenPayload = {
            proposalId: proposal.id,
            leadId: proposal.leadId,
            type: 'proposal_access',
        };
        const publicToken = jwt.sign(tokenPayload, config.jwt.accessSecret, {
            expiresIn: '30d',
        });

        const proposalLink = `/proposal-view/${proposal.id}?token=${publicToken}`;

        // Load AI estimate for report URL
        let aiReportUrl: string | undefined;
        if (proposal.roofEstimateId) {
            const estimate = await prisma.roofEstimate.findFirst({
                where: { id: proposal.roofEstimateId, tenantId },
                select: { pdfUrl: true },
            });
            aiReportUrl = estimate?.pdfUrl || undefined;
        }

        const sentEvent = {
            tenantId,
            proposalId: proposal.id,
            leadId: proposal.leadId,
            leadName,
            leadEmail,
            leadPhone,
            quoteId: proposal.quoteId,
            quoteNumber: p.quote?.quoteNumber || '',
            proposalPdfUrl: p.pdfUrl || undefined,
            aiReportUrl,
            deliveryMethod,
            publicToken,
            proposalLink,
            total: p.quote ? Number(p.quote.total) : 0,
            salesRepId,
            ownerUserId: lead.assignedTo?.userId || undefined,
            recipientEmail: leadEmail,
        };

        // The link in the message must work as soon as it arrives.
        await proposalsRepository.update(id, tenantId, { publicToken, deliveryMethod } as any);

        // Deliver first and report the real outcome (QA-1 #34): the proposal
        // is Sent, and the follow-ups are scheduled, only when the email or
        // SMS actually went out.
        const { stage4SendWorkflowService } = await import('./stage4-send-workflow.service');
        const delivery = await stage4SendWorkflowService.deliver(sentEvent);
        if (!delivery.delivered) {
            await stage4SendWorkflowService.recordDeliveryFailure(sentEvent, delivery.reason);
            throw new BadRequestError(`Proposal was not delivered: ${delivery.reason}`);
        }

        await proposalsRepository.update(id, tenantId, {
            status: 'SENT',
            sentAt: new Date(),
        } as any);

        // proposal.sent now means delivered: pipeline, follow-up task,
        // calendar event and reminders hang off it.
        eventBus.emit('proposal.sent', sentEvent);

        activityLogger.log({
            tenantId,
            entityType: 'Proposal',
            entityId: id,
            action: 'STATUS_CHANGE',
            module: 'proposals',
            description: `Proposal "${p.proposalNumber}" sent to ${leadName} via ${deliveryMethod}`,
            // AuditLog.userId is a user id; the sender is an employee id, so
            // the signed-in user from the request context is recorded instead.
            metadata: { deliveryMethod, proposalLink, leadEmail, leadPhone, salesRepId },
        });

        logger.info('[ProposalsService] Proposal sent', {
            proposalId: id,
            deliveryMethod,
            leadName,
        });

        return {
            success: true,
            status: 'SENT',
            proposalLink,
            deliveryMethod,
            proposalNumber: p.proposalNumber,
        };
    }

    // ── Stage 4: Track Proposal View ────────────────────────────────────

    async trackView(token: string): Promise<void> {
        const proposal = await this.findByValidPublicToken(token);
        if (!proposal) return; // silently ignore invalid tokens for tracking pixel

        const p = proposal as any;
        const newViewCount = (p.viewCount || 0) + 1;
        const isFirstView = newViewCount === 1;

        // Update view tracking
        const updateData: Record<string, any> = {
            viewCount: newViewCount,
            lastViewedAt: new Date(),
        };

        // Transition status to VIEWED only on first view of a SENT proposal
        if (isFirstView && p.status === 'SENT') {
            updateData.status = 'VIEWED';
        }

        await proposalsRepository.update(proposal.id, proposal.tenantId, updateData);

        // Emit proposal.viewed event on first view
        if (isFirstView) {
            const lead = await prisma.lead.findUnique({
                where: { id: proposal.leadId },
                select: {
                    firstName: true,
                    lastName: true,
                    assignedTo: { select: { userId: true } },
                },
            });

            const leadName = lead
                ? `${lead.firstName} ${lead.lastName}`.trim()
                : 'Unknown';

            eventBus.emit('proposal.viewed', {
                tenantId: proposal.tenantId,
                proposalId: proposal.id,
                leadId: proposal.leadId,
                leadName,
                ownerUserId: lead?.assignedTo?.userId || undefined,
                viewCount: newViewCount,
            });

            logger.info('[ProposalsService] First proposal view tracked', {
                proposalId: proposal.id,
                leadName,
            });
        }
    }

    // ── Public: get proposal by token (for e-signature) ─────────────────

    /**
     * The proposal a public link points at. The link is a signed JWT with a
     * 30-day expiry: an expired, tampered or replaced token finds nothing.
     */
    private async findByValidPublicToken(token: string) {
        let payload: { proposalId?: string; type?: string };
        try {
            payload = jwt.verify(token, config.jwt.accessSecret) as { proposalId?: string; type?: string };
        } catch {
            return null;
        }
        if (payload?.type !== 'proposal_access' || !payload.proposalId) return null;
        const proposal = await proposalsRepository.findByPublicToken(token);
        if (!proposal || proposal.id !== payload.proposalId) return null;
        return proposal;
    }

    private async requireValidPublicToken(token: string) {
        const proposal = await this.findByValidPublicToken(token);
        if (!proposal) throw new NotFoundError('Proposal not found or link has expired');
        return proposal;
    }

    /** What the customer sees: no internal ids, notes about staff, or file URLs. */
    async getByPublicToken(token: string) {
        const proposal = await this.requireValidPublicToken(token) as any;
        const tenant = await prisma.tenant.findUnique({ where: { id: proposal.tenantId }, select: { name: true } });
        const quote = proposal.quote;
        const estimate = proposal.roofEstimate;
        return {
            proposalNumber: proposal.proposalNumber,
            status: proposal.status,
            companyName: tenant?.name || null,
            customerName: proposal.lead ? `${proposal.lead.firstName} ${proposal.lead.lastName}`.trim() : null,
            propertyAddress: proposal.lead?.propertyAddress || estimate?.address || null,
            customMessageToClient: proposal.customMessageToClient || null,
            scopeOfWork: proposal.scopeOfWork || null,
            termsAndConditions: proposal.termsAndConditions || null,
            sentAt: proposal.sentAt || null,
            signedAt: proposal.signedAt || null,
            signedByName: proposal.signedByName || null,
            quote: quote ? {
                quoteNumber: quote.quoteNumber,
                currency: quote.currency || 'CAD',
                items: (quote.items || []).map((item: any) => ({
                    description: item.description,
                    quantity: Number(item.quantity),
                    unitPrice: Number(item.unitPrice),
                    total: Number(item.total),
                })),
                subtotal: Number(quote.subtotal || 0),
                discountAmount: Number(quote.discountAmount || 0),
                taxAmount: Number(quote.taxAmount || 0),
                total: Number(quote.total || 0),
                paymentScheduleType: quote.paymentScheduleType || null,
                warrantySelected: quote.warrantySelected || null,
                terms: quote.terms || null,
            } : null,
            roof: estimate ? {
                roofAreaSqft: estimate.roofAreaSqft ?? null,
                pitch: estimate.pitch ?? null,
                roofType: estimate.roofType ?? null,
                stories: estimate.stories ?? null,
            } : null,
        };
    }

    // ── Public: sign proposal ───────────────────────────────────────────

    async signProposal(token: string, data: {
        signedByName: string;
        signatureData?: string;
        initials?: string;
        ipAddress?: string;
    }) {
        const proposal = await this.requireValidPublicToken(token);

        if (!['SENT', 'GENERATED', 'VIEWED'].includes((proposal as any).status)) {
            throw new ConflictError(`This proposal has already been ${(proposal as any).status.toLowerCase()}`);
        }

        const now = new Date();

        // Accept + record the signed contract atomically. The status update is
        // conditional, so a repeated or concurrent submit changes nothing (409)
        // and the deal is converted once.
        await prisma.$transaction(async (tx) => {
            const claimed = await tx.proposal.updateMany({
                where: { id: proposal.id, tenantId: proposal.tenantId, status: { in: ['SENT', 'GENERATED', 'VIEWED'] } as any },
                data: {
                    status: 'ACCEPTED',
                    signedAt: now,
                    signedByName: data.signedByName,
                    signatureData: data.signatureData || null,
                    initials: data.initials || null,
                    signerIpAddress: data.ipAddress || null,
                } as any,
            });
            if (claimed.count === 0) {
                throw new ConflictError('This proposal has already been signed');
            }

            // Stage 5: Create SignedContract record
            await (tx as any).signedContract.create({
                data: {
                    proposalId: proposal.id,
                    leadId: proposal.leadId,
                    fullLegalName: data.signedByName,
                    signatureImage: data.signatureData || '',
                    initials: data.initials || '',
                    dateSigned: now,
                    ipAddress: data.ipAddress || 'unknown',
                    tenantId: proposal.tenantId,
                },
            });
        });

        // Get lead details for the enhanced event
        const lead = await prisma.lead.findUnique({
            where: { id: proposal.leadId },
            select: {
                firstName: true,
                lastName: true,
                email: true,
                phone: true,
                assignedTo: { select: { userId: true } },
                assignedToId: true,
            },
        });

        const leadName = lead ? `${lead.firstName} ${lead.lastName}` : '';

        // Emit enhanced proposal.accepted event (Stage 5)
        eventBus.emit('proposal.accepted', {
            tenantId: proposal.tenantId,
            proposalId: proposal.id,
            leadId: proposal.leadId,
            leadName,
            quoteId: proposal.quoteId,
            quoteNumber: (proposal as any).quote?.quoteNumber || '',
            total: (proposal as any).quote ? Number((proposal as any).quote.total) : 0,
            clientEmail: lead?.email || undefined,
            clientPhone: lead?.phone || undefined,
            salesRepId: lead?.assignedToId || undefined,
            ownerUserId: lead?.assignedTo?.userId,
        });

        activityLogger.log({
            tenantId: proposal.tenantId,
            entityType: 'Proposal',
            entityId: proposal.id,
            action: 'STATUS_CHANGE',
            module: 'proposals',
            description: `Proposal "${(proposal as any).proposalNumber}" accepted and signed by ${data.signedByName}`,
            metadata: { action: 'accept', signedByName: data.signedByName, initials: data.initials },
        });

        return { success: true, status: 'ACCEPTED', proposalNumber: (proposal as any).proposalNumber };
    }

    // ── Public: decline proposal ────────────────────────────────────────

    async declineProposal(token: string) {
        const proposal = await this.requireValidPublicToken(token);

        if (!['SENT', 'GENERATED', 'VIEWED'].includes((proposal as any).status)) {
            throw new ConflictError(`This proposal has already been ${(proposal as any).status.toLowerCase()}`);
        }

        const declined = await prisma.proposal.updateMany({
            where: { id: proposal.id, tenantId: proposal.tenantId, status: { in: ['SENT', 'GENERATED', 'VIEWED'] } as any },
            data: { status: 'DECLINED' },
        });
        if (declined.count === 0) {
            throw new ConflictError('This proposal has already been answered');
        }
        await proposalReminderService.cancelReminders(proposal.tenantId, proposal.id);

        eventBus.emit('proposal.declined', {
            tenantId: proposal.tenantId,
            leadId: proposal.leadId,
            quoteId: proposal.quoteId,
            quoteNumber: (proposal as any).quote?.quoteNumber || '',
            ownerUserId: undefined,
        });

        activityLogger.log({
            tenantId: proposal.tenantId,
            entityType: 'Proposal',
            entityId: proposal.id,
            action: 'STATUS_CHANGE',
            module: 'proposals',
            description: `Proposal "${(proposal as any).proposalNumber}" declined via public link`,
            metadata: { action: 'decline' },
        });

        return { success: true, status: 'DECLINED', proposalNumber: (proposal as any).proposalNumber };
    }
}

export const proposalsService = new ProposalsService();
