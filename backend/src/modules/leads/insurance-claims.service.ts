import { insuranceClaimsRepository } from './insurance-claims.repository';
import { CreateInsuranceClaimDto, UpdateInsuranceClaimDto, toInsuranceClaimResponseDto } from './insurance-claims.dto';
import { ConflictError, NotFoundError } from '../../common/errors/HttpErrors';
import { prisma } from '../../config/database';
import type { DataAccessContext } from '../../common/access/data-access';

export class InsuranceClaimsService {
    /** A claim number identifies one claim per company (blank means none). */
    private async assertClaimNumberFree(tenantId: string, claimNumber: string | null | undefined, excludeClaimId?: string) {
        const number = claimNumber?.trim();
        if (!number) return;
        const clash = await prisma.leadInsuranceClaim.findFirst({
            where: {
                tenantId,
                claimNumber: { equals: number, mode: 'insensitive' },
                ...(excludeClaimId ? { id: { not: excludeClaimId } } : {}),
            },
            select: { id: true },
        });
        if (clash) throw new ConflictError(`Claim number ${number} is already used by another claim`);
    }

    async create(leadId: string, tenantId: string, data: CreateInsuranceClaimDto, createdById?: string) {
        await this.assertClaimNumberFree(tenantId, data.claimNumber);
        const claim = await insuranceClaimsRepository.create(leadId, tenantId, data, createdById);
        return toInsuranceClaimResponseDto(claim);
    }

    async getByLeadId(leadId: string, tenantId: string) {
        const claims = await insuranceClaimsRepository.findByLeadId(leadId, tenantId);
        return claims.map(toInsuranceClaimResponseDto);
    }

    async getAll(tenantId: string, dataAccess?: DataAccessContext) {
        const claims = await insuranceClaimsRepository.findAll(tenantId, dataAccess);
        return claims.map(toInsuranceClaimResponseDto);
    }

    async getById(claimId: string, tenantId: string, leadId?: string) {
        const claim = await insuranceClaimsRepository.findById(claimId, tenantId, leadId);
        if (!claim) throw new NotFoundError('Insurance claim not found');
        return toInsuranceClaimResponseDto(claim);
    }

    async update(claimId: string, tenantId: string, data: UpdateInsuranceClaimDto, leadId?: string) {
        const existing = await insuranceClaimsRepository.findById(claimId, tenantId, leadId);
        if (!existing) throw new NotFoundError('Insurance claim not found');
        if (data.claimNumber !== undefined) await this.assertClaimNumberFree(tenantId, data.claimNumber, claimId);
        const updated = await insuranceClaimsRepository.update(claimId, tenantId, data);
        return toInsuranceClaimResponseDto(updated);
    }

    async delete(claimId: string, tenantId: string, leadId?: string) {
        const existing = await insuranceClaimsRepository.findById(claimId, tenantId, leadId);
        if (!existing) throw new NotFoundError('Insurance claim not found');
        await insuranceClaimsRepository.delete(claimId, tenantId);
    }
}

export const insuranceClaimsService = new InsuranceClaimsService();
