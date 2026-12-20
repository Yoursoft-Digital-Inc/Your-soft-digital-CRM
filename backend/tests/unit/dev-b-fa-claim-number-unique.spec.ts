jest.mock('../../src/config/database', () => ({ prisma: { leadInsuranceClaim: { findFirst: jest.fn() } } }));
jest.mock('../../src/modules/leads/insurance-claims.repository', () => ({
  insuranceClaimsRepository: {
    create: jest.fn(async (leadId: string, tenantId: string, data: any) => ({ id: 'new', leadId, tenantId, createdAt: new Date(), updatedAt: new Date(), ...data })),
    findById: jest.fn(async () => ({ id: 'c1' })),
    update: jest.fn(async (id: string, tenantId: string, data: any) => ({ id, tenantId, createdAt: new Date(), updatedAt: new Date(), ...data })),
  },
}));

import { prisma } from '../../src/config/database';
import { insuranceClaimsService } from '../../src/modules/leads/insurance-claims.service';
import { insuranceClaimsRepository } from '../../src/modules/leads/insurance-claims.repository';

const findFirst = (prisma as any).leadInsuranceClaim.findFirst as jest.Mock;

describe('claim numbers are unique per company', () => {
  beforeEach(() => jest.clearAllMocks());

  it('rejects a claim number already used in the tenant (409), case-insensitive', async () => {
    findFirst.mockResolvedValue({ id: 'other' });
    await expect(insuranceClaimsService.create('lead1', 't1', { claimNumber: ' clm-1 ' } as any)).rejects.toMatchObject({ statusCode: 409 });
    expect(findFirst.mock.calls[0][0].where).toMatchObject({ tenantId: 't1', claimNumber: { equals: 'clm-1', mode: 'insensitive' } });
    expect(insuranceClaimsRepository.create).not.toHaveBeenCalled();
  });

  it('allows a new number, a blank number, and re-saving the same claim', async () => {
    findFirst.mockResolvedValue(null);
    await insuranceClaimsService.create('lead1', 't1', { claimNumber: 'CLM-2' } as any);
    await insuranceClaimsService.create('lead1', 't1', { claimNumber: '' } as any);
    await insuranceClaimsService.update('c1', 't1', { claimNumber: 'CLM-2' } as any);
    expect(findFirst).toHaveBeenCalledTimes(2);
    expect(findFirst.mock.calls[1][0].where.id).toEqual({ not: 'c1' });
  });
});
