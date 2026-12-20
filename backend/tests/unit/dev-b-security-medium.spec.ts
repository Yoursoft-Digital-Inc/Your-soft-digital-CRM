jest.mock('../../src/config/database', () => ({
  prisma: { leadSource: { findUnique: jest.fn(), update: jest.fn() } },
}));
jest.mock('../../src/modules/lead-sources/lead-sources.repository', () => ({
  leadSourcesRepository: { updateStats: jest.fn(), createLog: jest.fn() },
}));
jest.mock('../../src/common/utils/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), debug: jest.fn(), error: jest.fn() } }));

import fs from 'fs';
import os from 'os';
import path from 'path';
import { prisma } from '../../src/config/database';
import { leadSourceSyncService } from '../../src/modules/lead-sources/lead-source-sync.service';
import settingsRouter from '../../src/modules/settings/settings.routes';
import { signupSchema } from '../../src/modules/auth/auth.validators';
import { detectImageType, verifyEmployeeAvatarContent } from '../../src/modules/employees/employees-upload.middleware';
import { isOriginAllowed } from '../../src/common/middleware/cors.middleware';
import { PERMISSIONS } from '../../src/common/constants/permissions';

const db = prisma as any;

describe('#13 lead webhooks require the source secret', () => {
  it('rejects a webhook for a source with no secret', async () => {
    db.leadSource.findUnique.mockResolvedValueOnce({ id: 'src', tenantId: 't', webhookSecret: null });
    await expect(leadSourceSyncService.ingestWebhook('src', {}, {})).rejects.toMatchObject({ statusCode: 401 });
  });

  it('rejects a wrong secret', async () => {
    db.leadSource.findUnique.mockResolvedValueOnce({ id: 'src', tenantId: 't', webhookSecret: 'right-secret' });
    await expect(leadSourceSyncService.ingestWebhook('src', {}, { 'x-webhook-secret': 'wrong' })).rejects.toMatchObject({ statusCode: 401 });
  });

  it('returns 404, not 500, for an unknown source', async () => {
    db.leadSource.findUnique.mockResolvedValueOnce(null);
    await expect(leadSourceSyncService.ingestWebhook('nope', {}, {})).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('#12 company notification settings need settings.update', () => {
  it('PUT /settings/notifications is refused with notifications.manage alone and allowed with settings.update', async () => {
    const layer = (settingsRouter as any).stack.find((l: any) => l.route?.path === '/notifications' && l.route.methods.put);
    const guard = layer.route.stack[0].handle;
    const run = (permissions: string[]) => new Promise<any>((resolve) => {
      void guard({ permissions, user: { userId: 'u' } }, {}, resolve);
    });
    expect(await run([PERMISSIONS.NOTIFICATIONS_MANAGE])).toMatchObject({ statusCode: 403 });
    expect(await run([PERMISSIONS.SETTINGS_UPDATE])).toBeUndefined();
  });
});

describe('#17 signup uses the same password rule as every other path', () => {
  const body = { name: 'Ann Lee', email: 'ann@example.com', companyName: 'Acme', companyType: undefined as any, phone: '6045550100', country: 'Canada' };
  it('rejects a 6-character password', () => {
    const result = signupSchema.safeParse({ body: { ...body, password: 'abcdef' } });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues.some((issue) => issue.path.join('.') === 'body.password')).toBe(true);
  });
  it('accepts a strong password', () => {
    const result = signupSchema.safeParse({ body: { ...body, password: 'Str0ng!pass' } });
    if (!result.success) expect(result.error.issues.some((issue) => issue.path.join('.') === 'body.password')).toBe(false);
  });
});

describe('#18 avatar uploads must really be images', () => {
  it('recognises PNG / JPEG / WEBP headers and nothing else', () => {
    expect(detectImageType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]))).toBe('png');
    expect(detectImageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpeg');
    expect(detectImageType(Buffer.from('RIFF\0\0\0\0WEBP', 'binary'))).toBe('webp');
    expect(detectImageType(Buffer.from('hello world, not an image'))).toBeNull();
    expect(detectImageType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg">'))).toBeNull();
  });

  it('deletes a renamed text file and rejects the request', async () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'avatar-')), 'fake.png');
    fs.writeFileSync(file, 'just some text');
    const error = await new Promise<any>((resolve) => {
      void verifyEmployeeAvatarContent({ file: { path: file } } as any, {} as any, resolve);
    });
    expect(error).toMatchObject({ statusCode: 400 });
    expect(fs.existsSync(file)).toBe(false);
  });
});

describe('#20 wildcard CORS origins match on a dot boundary', () => {
  const saved = process.env.ADDITIONAL_CORS_ORIGINS;
  afterEach(() => {
    if (saved === undefined) delete process.env.ADDITIONAL_CORS_ORIGINS;
    else process.env.ADDITIONAL_CORS_ORIGINS = saved;
  });

  it('allows a real subdomain but not a look-alike domain', () => {
    process.env.ADDITIONAL_CORS_ORIGINS = '*.zodo.ca';
    expect(isOriginAllowed('https://staging.zodo.ca')).toBe(true);
    expect(isOriginAllowed('https://evilzodo.ca')).toBe(false);
    expect(isOriginAllowed('https://zodo.ca.evil.com')).toBe(false);
  });
});
