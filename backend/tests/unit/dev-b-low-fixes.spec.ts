jest.mock('../../src/config/database', () => ({ prisma: { superAdmin: { findUnique: jest.fn() } } }));

import jwt from 'jsonwebtoken';
import { Prisma } from '@prisma/client';
import { prisma } from '../../src/config/database';
import { config } from '../../src/config';
import { adminAuthenticate } from '../../src/modules/super-admin/admin.middleware';
import { toFileResponseDto } from '../../src/modules/files/files.dto';
import { errorHandler } from '../../src/common/middleware/errorHandler.middleware';
import { maskEmail } from '../../src/common/utils/redact';

const db = prisma as any;
const res = () => {
  const r: any = { statusCode: 200 };
  r.status = jest.fn((code: number) => { r.statusCode = code; return r; });
  r.json = jest.fn(() => r);
  return r;
};

describe('#19 super-admin tokens', () => {
  it('are not signed with the CRM access secret', () => {
    if (!process.env.ADMIN_JWT_SECRET) expect(config.admin.jwtSecret).not.toBe(config.jwt.accessSecret);
  });

  it('a CRM-secret token is rejected', async () => {
    const token = jwt.sign({ adminId: 'a', role: 'SUPER_ADMIN' }, config.jwt.accessSecret);
    const r = res(); const next = jest.fn();
    await adminAuthenticate({ headers: { authorization: `Bearer ${token}` } } as any, r, next);
    expect(next).not.toHaveBeenCalled();
    expect(r.statusCode).toBe(401);
  });

  it('a deactivated admin is refused even with a valid token', async () => {
    const token = jwt.sign({ adminId: 'a', role: 'SUPER_ADMIN' }, config.admin.jwtSecret);
    db.superAdmin.findUnique.mockResolvedValueOnce({ isActive: false, role: 'SUPER_ADMIN' });
    const r = res(); const next = jest.fn();
    await adminAuthenticate({ headers: { authorization: `Bearer ${token}` } } as any, r, next);
    expect(next).not.toHaveBeenCalled();
    expect(r.statusCode).toBe(401);
  });

  it('an active admin passes', async () => {
    const token = jwt.sign({ adminId: 'a', role: 'SUPER_ADMIN' }, config.admin.jwtSecret);
    db.superAdmin.findUnique.mockResolvedValueOnce({ isActive: true, role: 'SUPER_ADMIN' });
    const next = jest.fn();
    await adminAuthenticate({ headers: { authorization: `Bearer ${token}` } } as any, res(), next);
    expect(next).toHaveBeenCalled();
  });
});

describe('#21 file responses do not expose server paths', () => {
  it('returns only the stored file name', () => {
    const dto = toFileResponseDto({ id: 'f', name: 'a.pdf', originalName: 'a.pdf', mimeType: 'application/pdf', size: 1, path: '/var/www/zodo-crm/backend/uploads/t/abc-a.pdf', createdAt: new Date(), updatedAt: new Date() } as any);
    expect(dto.path).toBe('abc-a.pdf');
  });
});

describe('#141 malformed IDs are a 404, not a 500', () => {
  it('maps Prisma P2023 to 404', () => {
    const error = new Prisma.PrismaClientKnownRequestError('Inconsistent column data', { code: 'P2023', clientVersion: 'test' });
    const r = res();
    errorHandler(error, { path: '/x', method: 'GET' } as any, r, jest.fn());
    expect(r.statusCode).toBe(404);
  });
});

describe('#23 emails are masked in logs', () => {
  it('keeps only a hint of the address', () => {
    expect(maskEmail('jane.doe@acme.ca')).toBe('ja******@acme.ca');
    expect(maskEmail(undefined)).toBe('');
  });
});
