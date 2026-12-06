jest.mock('../../src/config/database', () => ({ prisma: {
  lead: { findFirst: jest.fn() },
  leadInsuranceClaim: { create: jest.fn(), findFirst: jest.fn(), update: jest.fn(), delete: jest.fn() },
} }));

import { prisma } from '../../src/config/database';
import { insuranceClaimsRepository } from '../../src/modules/leads/insurance-claims.repository';
import { InsuranceClaimsService } from '../../src/modules/leads/insurance-claims.service';

const db = prisma as any;
it('refuses to create claims beneath a lead from another tenant', async () => {
  db.lead.findFirst.mockResolvedValue(null);
  await expect(insuranceClaimsRepository.create('foreign-lead', 'tenant-1', {} as any)).rejects.toThrow('Lead not found');
  expect(db.lead.findFirst).toHaveBeenCalledWith({ where: { id: 'foreign-lead', tenantId: 'tenant-1' }, select: { id: true } });
  expect(db.leadInsuranceClaim.create).not.toHaveBeenCalled();
});

it.each(['getById', 'update', 'delete'] as const)('binds nested claim %s to the lead in the URL', async method => {
  db.leadInsuranceClaim.findFirst.mockResolvedValue(null);
  const service = new InsuranceClaimsService();
  const result = method === 'update'
    ? service.update('claim-1', 'tenant-1', {}, 'wrong-lead')
    : service[method]('claim-1', 'tenant-1', 'wrong-lead');
  await expect(result).rejects.toThrow(/not found/i);
  expect(db.leadInsuranceClaim.findFirst).toHaveBeenCalledWith({ where: { id: 'claim-1', tenantId: 'tenant-1', leadId: 'wrong-lead' } });
  expect(db.leadInsuranceClaim.update).not.toHaveBeenCalled();
  expect(db.leadInsuranceClaim.delete).not.toHaveBeenCalled();
});
