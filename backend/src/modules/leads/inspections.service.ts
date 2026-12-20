import { ClientType } from '@prisma/client';
import { inspectionsRepository } from './inspections.repository';
import { CreateLeadInspectionDto, UpdateLeadInspectionDto, toLeadInspectionResponseDto } from './inspections.dto';
import { BadRequestError, NotFoundError } from '../../common/errors/HttpErrors';
import { clientsService } from '../clients/clients.service';
import { projectsService } from '../projects/projects.service';
import { prisma } from '../../config/database';
import { logger } from '../../common/utils/logger';
import { eventBus } from '../../common/events/event-bus';
import type { DataAccessContext } from '../../common/access/data-access';
import {
    buildClientAccessWhere,
    buildLeadAccessWhere,
    mergeWhereWithAccess,
} from '../../common/access/data-access';

/** Estimate statuses that mean the inspection is done and its estimate is out. */
const COMPLETED_ESTIMATE_STATUSES = new Set(['SENT', 'ACCEPTED']);
const isCompletedEstimate = (status?: string | null) => COMPLETED_ESTIMATE_STATUSES.has(String(status || '').trim().toUpperCase());

interface InspectionListFilters {
    leadId?: string;
    clientId?: string;
}

export class InspectionsService {
    async create(
        tenantId: string,
        data: CreateLeadInspectionDto,
        createdByEmployeeId?: string,
        createdByUserId?: string,
        dataAccess?: DataAccessContext,
    ) {
        const normalizedData = await this.normalizeCreateData(
            tenantId,
            data,
            createdByUserId,
            dataAccess,
        );

        const inspection = await inspectionsRepository.create(tenantId, normalizedData, createdByEmployeeId);
        const dto = toLeadInspectionResponseDto(inspection);
        if (isCompletedEstimate(dto.estimateStatus)) this.emitCompleted(tenantId, dto);

        await projectsService.syncLeadInspectionToProject(
            tenantId,
            dto as Record<string, any>,
            createdByEmployeeId,
        ).catch((error) => {
            logger.warn('[InspectionsService] Inspection created but project pipeline sync failed', {
                tenantId,
                inspectionId: dto.id,
                leadId: dto.leadId,
                clientId: dto.clientId,
                error: error instanceof Error ? error.message : String(error),
            });
        });

        return dto;
    }

    async getAll(tenantId: string, dataAccess?: DataAccessContext, filters: InspectionListFilters = {}) {
        const inspections = await inspectionsRepository.findAll(tenantId, dataAccess, filters);
        return inspections.map(toLeadInspectionResponseDto);
    }

    async getByLeadId(leadId: string, tenantId: string, dataAccess?: DataAccessContext) {
        const inspections = await inspectionsRepository.findByLeadId(leadId, tenantId, dataAccess);
        return inspections.map(toLeadInspectionResponseDto);
    }

    async getById(inspectionId: string, tenantId: string, dataAccess?: DataAccessContext, leadId?: string) {
        const inspection = await inspectionsRepository.findById(inspectionId, tenantId, dataAccess);
        if (!inspection || (leadId && inspection.leadId !== leadId)) {
            throw new NotFoundError('Inspection not found');
        }
        return toLeadInspectionResponseDto(inspection);
    }

    async update(inspectionId: string, tenantId: string, data: UpdateLeadInspectionDto, dataAccess?: DataAccessContext, leadId?: string) {
        const before = await this.getById(inspectionId, tenantId, dataAccess, leadId);
        const updated = await inspectionsRepository.update(inspectionId, tenantId, data, dataAccess);
        const dto = toLeadInspectionResponseDto(updated);
        // Estimate went out (Sent/Accepted): the lead's estimation workflow moves on.
        if (isCompletedEstimate(dto.estimateStatus) && !isCompletedEstimate(before.estimateStatus)) {
            this.emitCompleted(tenantId, dto);
        }

        await projectsService.syncLeadInspectionToProject(
            tenantId,
            dto as Record<string, any>,
        ).catch((error) => {
            logger.warn('[InspectionsService] Inspection updated but project pipeline sync failed', {
                tenantId,
                inspectionId: dto.id,
                leadId: dto.leadId,
                clientId: dto.clientId,
                error: error instanceof Error ? error.message : String(error),
            });
        });

        return dto;
    }

    private emitCompleted(tenantId: string, dto: ReturnType<typeof toLeadInspectionResponseDto>) {
        if (!dto.leadId) return;
        eventBus.emit('inspection.completed', {
            tenantId,
            leadId: dto.leadId,
            inspectionId: dto.id,
            inspectorName: dto.inspectorName || undefined,
            totalEstimate: dto.totalEstimate ?? undefined,
        });
    }

    async delete(inspectionId: string, tenantId: string, dataAccess?: DataAccessContext, leadId?: string) {
        const existing = await inspectionsRepository.findById(inspectionId, tenantId, dataAccess);
        if (!existing || (leadId && existing.leadId !== leadId)) {
            throw new NotFoundError('Inspection not found');
        }

        await inspectionsRepository.delete(inspectionId, tenantId, dataAccess);
    }

    private async normalizeCreateData(
        tenantId: string,
        data: CreateLeadInspectionDto,
        createdByUserId?: string,
        dataAccess?: DataAccessContext,
    ): Promise<CreateLeadInspectionDto> {
        const sourceCount = [data.leadId, data.clientId, data.manualClient].filter(Boolean).length;
        if (sourceCount !== 1) {
            throw new BadRequestError('Inspection must be linked to exactly one source.');
        }

        let leadId = data.leadId;
        let clientId = data.clientId;

        if (leadId) {
            const lead = await prisma.lead.findFirst({
                where: mergeWhereWithAccess(
                    { id: leadId, tenantId },
                    buildLeadAccessWhere(dataAccess),
                ),
                select: {
                    id: true,
                    convertedToClientId: true,
                },
            });

            if (!lead) {
                throw new NotFoundError('Lead not found');
            }

            clientId = lead.convertedToClientId || undefined;
        }

        if (clientId && !leadId) {
            const client = await prisma.client.findFirst({
                where: mergeWhereWithAccess(
                    { id: clientId, tenantId },
                    buildClientAccessWhere(dataAccess),
                ),
                select: { id: true },
            });

            if (!client) {
                throw new NotFoundError('Client not found');
            }
        }

        if (data.manualClient) {
            const createdClient = await clientsService.create(tenantId, {
                clientName: data.manualClient.clientName,
                companyName: data.manualClient.companyName || null,
                clientType: data.manualClient.companyName ? ClientType.BUSINESS : ClientType.INDIVIDUAL,
                primaryEmail: data.manualClient.primaryEmail,
                primaryPhone: data.manualClient.primaryPhone,
                streetAddress: data.manualClient.streetAddress,
                city: data.manualClient.city || null,
                province: data.manualClient.province || null,
                postalCode: data.manualClient.postalCode || null,
                country: 'Canada',
                contactName: data.manualClient.clientName,
                directPhone: data.manualClient.primaryPhone,
                serviceType: data.manualClient.inspectionPurpose || data.inspectionType || null,
                internalNotes: data.manualClient.internalNotes || data.internalNotes || null,
            }, createdByUserId);

            clientId = createdClient.id;
        }

        if (clientId && !leadId && !(await inspectionsRepository.supportsClientLink())) {
            throw new BadRequestError('Client-linked inspections require the latest inspection database update.');
        }

        return {
            ...data,
            leadId,
            clientId,
            manualClient: undefined,
        };
    }
}

export const inspectionsService = new InspectionsService();
