jest.mock('../../src/config/database', () => ({
  prisma: {
    leadInsuranceClaim: {
      findMany: jest.fn(),
    },
  },
}));

import { prisma } from '../../src/config/database';
import { InsuranceClaimsRepository } from '../../src/modules/leads/insurance-claims.repository';

const findMany = prisma.leadInsuranceClaim.findMany as jest.Mock;

describe('InsuranceClaimsRepository.findAll', () => {
  const repository = new InsuranceClaimsRepository();

  beforeEach(() => {
    findMany.mockResolvedValue([]);
  });

  it('always scopes the claims list to the current tenant', async () => {
    await repository.findAll('tenant-1', {
      hasFullAccess: true,
      allowedClientIds: [],
      allowedProjectIds: [],
      employeeId: 'employee-1',
      roleName: 'Admin',
    });

    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { tenantId: 'tenant-1' },
    }));
  });

  it('filters claims through the accessible lead relationship', async () => {
    await repository.findAll('tenant-1', {
      hasFullAccess: false,
      allowedClientIds: ['client-1'],
      allowedProjectIds: ['project-1'],
      employeeId: 'employee-1',
      roleName: 'Sales Rep',
    });

    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        AND: [
          { tenantId: 'tenant-1' },
          {
            lead: {
              OR: expect.arrayContaining([
                { assignedToId: 'employee-1' },
                { createdById: 'employee-1' },
                { convertedToClientId: { in: ['client-1'] } },
                {
                  projects: {
                    some: {
                      deletedAt: null,
                      id: { in: ['project-1'] },
                    },
                  },
                },
              ]),
            },
          },
        ],
      },
    }));
  });

  it('returns no claims when a restricted employee has no accessible leads', async () => {
    await repository.findAll('tenant-1', {
      hasFullAccess: false,
      allowedClientIds: [],
      allowedProjectIds: [],
      roleName: 'Viewer',
    });

    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        AND: [
          { tenantId: 'tenant-1' },
          { lead: { id: '__no_access__' } },
        ],
      },
    }));
  });
});
