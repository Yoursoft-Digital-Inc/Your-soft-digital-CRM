import { Prisma } from '@prisma/client';
import { prisma } from '../../config/database';
import { NotFoundError } from '../../common/errors/HttpErrors';
import { CreateInsuranceClaimDto, UpdateInsuranceClaimDto } from './insurance-claims.dto';
import type { DataAccessContext } from '../../common/access/data-access';
import {
    buildLeadAccessWhere,
    mergeWhereWithAccess,
} from '../../common/access/data-access';

const claimLeadSelect = {
    id: true,
    firstName: true,
    lastName: true,
    companyName: true,
    email: true,
    phone: true,
    propertyAddress: true,
    city: true,
    state: true,
    zipCode: true,
} satisfies Prisma.LeadSelect;

export class InsuranceClaimsRepository {
    async create(leadId: string, tenantId: string, data: CreateInsuranceClaimDto, createdById?: string) {
        const lead = await prisma.lead.findFirst({ where: { id: leadId, tenantId }, select: { id: true } });
        if (!lead) throw new NotFoundError('Lead not found');
        return prisma.leadInsuranceClaim.create({
            data: {
                leadId,
                tenantId,
                createdById: createdById || null,
                ...data,
            },
        });
    }

    async findByLeadId(leadId: string, tenantId: string) {
        return prisma.leadInsuranceClaim.findMany({
            where: { leadId, tenantId },
            orderBy: { createdAt: 'desc' },
        });
    }

    async findAll(tenantId: string, dataAccess?: DataAccessContext) {
        const leadAccessWhere = buildLeadAccessWhere(dataAccess);
        const accessWhere = Object.keys(leadAccessWhere).length > 0
            ? { lead: leadAccessWhere }
            : undefined;
        const where = mergeWhereWithAccess<Prisma.LeadInsuranceClaimWhereInput>(
            { tenantId },
            accessWhere,
        );

        return prisma.leadInsuranceClaim.findMany({
            where,
            include: {
                lead: {
                    select: claimLeadSelect,
                },
            },
            orderBy: { createdAt: 'desc' },
        });
    }

    async findById(claimId: string, tenantId: string, leadId?: string) {
        return prisma.leadInsuranceClaim.findFirst({
            where: { id: claimId, tenantId, ...(leadId && { leadId }) },
        });
    }

    async update(claimId: string, tenantId: string, data: UpdateInsuranceClaimDto) {
        const existing = await prisma.leadInsuranceClaim.findFirst({
            where: { id: claimId, tenantId },
            select: { id: true },
        });
        if (!existing) throw new Error('Insurance claim not found or access denied');

        return prisma.leadInsuranceClaim.update({
            where: { id_tenantId: { id: claimId, tenantId } },
            data,
        });
    }

    async delete(claimId: string, tenantId: string) {
        const existing = await prisma.leadInsuranceClaim.findFirst({
            where: { id: claimId, tenantId },
            select: { id: true },
        });
        if (!existing) throw new Error('Insurance claim not found or access denied');

        return prisma.leadInsuranceClaim.delete({
            where: { id_tenantId: { id: claimId, tenantId } },
        });
    }
}

export const insuranceClaimsRepository = new InsuranceClaimsRepository();
