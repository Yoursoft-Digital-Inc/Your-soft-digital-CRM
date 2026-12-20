// Final-B: custom report province names, archive/restore status.

jest.mock('../../src/config/database', () => ({
  prisma: { project: { findFirst: jest.fn(), update: jest.fn() } },
}));

import { prisma } from '../../src/config/database';
import { areaKey, areaSql } from '../../src/modules/reports/custom-report.service';
import { projectsRepository } from '../../src/modules/projects/projects.repository';
import { Prisma } from '@prisma/client';

const db = prisma as any;

describe('custom report province normalisation', () => {
  it('maps names and codes to one key', () => {
    expect(areaKey('region', 'ONTARIO')).toBe('ON');
    expect(areaKey('region', 'Ontario')).toBe('ON');
    expect(areaKey('region', ' on ')).toBe('ON');
    expect(areaKey('region', 'British  Columbia')).toBe('BC');
    expect(areaKey('region', 'Québec')).toBe('QC');
    expect(areaKey('region', 'WA')).toBe('WA');
  });

  it('the SQL twin maps names the same way', () => {
    const sql = areaSql('region', [Prisma.sql`c."province"`]);
    expect(sql.sql).toContain('CASE');
    expect(sql.values).toEqual(expect.arrayContaining(['ONTARIO', 'ON', 'BRITISH COLUMBIA', 'BC']));
  });
});

describe('archive remembers the status so Restore can put it back', () => {
  beforeEach(() => jest.clearAllMocks());

  it('stores the status the job had before archiving', async () => {
    db.project.findFirst
      .mockResolvedValueOnce({ id: 'p-1' })
      .mockResolvedValueOnce({ status: 'PENDING', customFields: { jobTemplate: false } });
    db.project.update.mockResolvedValue({ id: 'p-1' });
    await projectsRepository.updateStatus('p-1', 'tenant-1', 'ARCHIVED');
    expect(db.project.update.mock.calls[0][0].data).toEqual(expect.objectContaining({
      status: 'ARCHIVED',
      customFields: { jobTemplate: false, statusBeforeArchive: 'PENDING' },
    }));
  });

  it('other status changes leave customFields alone', async () => {
    db.project.findFirst.mockResolvedValueOnce({ id: 'p-1' });
    db.project.update.mockResolvedValue({ id: 'p-1' });
    await projectsRepository.updateStatus('p-1', 'tenant-1', 'PENDING');
    expect(db.project.update.mock.calls[0][0].data.customFields).toBeUndefined();
  });
});
