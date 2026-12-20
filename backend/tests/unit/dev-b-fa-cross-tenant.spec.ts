jest.mock('../../src/config/database', () => ({
  prisma: {
    client: { findFirst: jest.fn() },
    lead: { findFirst: jest.fn() },
    quote: { findFirst: jest.fn() },
    roofEstimate: { findFirst: jest.fn() },
  },
}));
jest.mock('../../src/common/utils/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), debug: jest.fn(), error: jest.fn() } }));
jest.mock('../../src/modules/construction-estimator/construction-estimator.repository', () => ({
  constructionEstimatorRepository: { create: jest.fn().mockResolvedValue({ id: 'est' }), findById: jest.fn().mockResolvedValue({ id: 'est' }) },
}));

import { prisma } from '../../src/config/database';
import { constructionEstimatorService } from '../../src/modules/construction-estimator/construction-estimator.service';
import { constructionEstimatorRepository } from '../../src/modules/construction-estimator/construction-estimator.repository';
import { proposalsService } from '../../src/modules/proposals/proposals.service';

const db = prisma as any;
beforeEach(() => jest.clearAllMocks());

describe('#10 foreign ids must belong to the caller company', () => {
  it('construction estimate refuses another company client or lead with 404', async () => {
    db.client.findFirst.mockResolvedValue(null);
    await expect(constructionEstimatorService.create('t1', 'u', { clientId: 'c-other' })).rejects.toMatchObject({ statusCode: 404 });
    expect(db.client.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'c-other', tenantId: 't1' } }));
    db.lead.findFirst.mockResolvedValue(null);
    await expect(constructionEstimatorService.create('t1', 'u', { leadId: 'l-other' })).rejects.toMatchObject({ statusCode: 404 });
    await expect(constructionEstimatorService.update('est', 't1', { leadId: 'l-other' })).rejects.toMatchObject({ statusCode: 404 });
    expect(constructionEstimatorRepository.create).not.toHaveBeenCalled();
  });

  it('construction estimate accepts own records', async () => {
    db.client.findFirst.mockResolvedValue({ id: 'c1' });
    db.lead.findFirst.mockResolvedValue({ id: 'l1' });
    await expect(constructionEstimatorService.create('t1', 'u', { clientId: 'c1', leadId: 'l1' })).resolves.toEqual({ id: 'est' });
  });

  it('proposal refuses another company roof estimate with 404', async () => {
    db.quote.findFirst.mockResolvedValue({ id: 'q1', leadId: 'l1', roofEstimateId: null, items: [], lead: null });
    db.roofEstimate.findFirst.mockResolvedValue(null);
    await expect(proposalsService.create('t1', { quoteId: 'q1', leadId: 'l1', roofEstimateId: 're-other' } as any))
      .rejects.toMatchObject({ statusCode: 404 });
    expect(db.roofEstimate.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 're-other', tenantId: 't1' } }));
  });
});
