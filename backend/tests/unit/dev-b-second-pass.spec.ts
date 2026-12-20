jest.mock('../../src/config/database', () => ({
  prisma: {
    file: { findFirst: jest.fn(), findMany: jest.fn(), count: jest.fn() },
    lead: { findFirst: jest.fn() },
    client: { findFirst: jest.fn() },
    clientGroup: { create: jest.fn() },
  },
}));

import { prisma } from '../../src/config/database';
import { generateWebhookSecret, hashWebhookSecret, webhookSecretMatches } from '../../src/common/utils/webhook-secret';
import { leadSourceWebhooksController } from '../../src/modules/lead-sources/lead-source-webhooks.controller';
import { redactLogValue, redactText } from '../../src/common/utils/redact';
import { buildFileAccessWhere } from '../../src/common/access/data-access';
import { filesService } from '../../src/modules/files/files.service';
import { canViewTimelineEntity } from '../../src/modules/timeline/timeline-access';
import { createGroupSchema } from '../../src/modules/groups/groups.validators';
import { groupsRepository } from '../../src/modules/groups/groups.repository';
import { escapeHtml } from '../../src/common/utils/escape-html';
import { config } from '../../src/config';

const db = prisma as any;
const restricted = { hasFullAccess: false, allowedClientIds: [], allowedProjectIds: [], employeeId: 'emp-1' };

beforeEach(() => jest.clearAllMocks());

describe('#13 lead webhook secrets', () => {
  it('are stored hashed and still match the plain secret in constant time', () => {
    const secret = generateWebhookSecret();
    const stored = hashWebhookSecret(secret);
    expect(stored).not.toContain(secret);
    expect(webhookSecretMatches(secret, stored)).toBe(true);
    expect(webhookSecretMatches('wrong', stored)).toBe(false);
  });

  it('legacy plain-text rows keep working until regenerated', () => {
    expect(webhookSecretMatches('legacy-secret', 'legacy-secret')).toBe(true);
    expect(webhookSecretMatches('other', 'legacy-secret')).toBe(false);
  });

  it('refuses a secret sent in the URL', async () => {
    const next = jest.fn();
    await leadSourceWebhooksController.receive({ params: { sourceId: 'src' }, query: { secret: 'abc' }, headers: {}, body: {} } as any, {} as any, next);
    expect(next.mock.calls[0][0]).toMatchObject({ statusCode: 400 });
  });
});

describe('#23 personal data is masked in every log line', () => {
  it('masks emails in text and phone query parameters', () => {
    expect(redactText('GET /leads?search=jane.doe@acme.ca&phone=4165550100')).toBe('GET /leads?search=ja******@acme.ca&phone=***');
  });

  it('masks personal fields in metadata but keeps ids', () => {
    expect(redactLogValue({ leadId: 'l1', email: 'jane@acme.ca', phone: '416', firstName: 'Jane', nested: { lastName: 'Doe' } }))
      .toEqual({ leadId: 'l1', email: 'ja**@acme.ca', phone: '***', firstName: '***', nested: { lastName: '***' } });
  });
});

describe('#11 files follow the own-records rule', () => {
  it('full access sees everything; restricted users see company files and files of records they can open', () => {
    expect(buildFileAccessWhere({ ...restricted, hasFullAccess: true })).toEqual({});
    const where: any = buildFileAccessWhere(restricted);
    expect(where.OR[0]).toEqual({ clientId: null, projectId: null, leadId: null, quoteId: null });
    expect(where.OR[1]).toEqual({ client: { OR: [{ assignedOwnerId: 'emp-1' }] } });
  });

  it('a file outside the caller scope is a 404', async () => {
    db.file.findFirst.mockResolvedValueOnce(null);
    await expect(filesService.assertFileAccess('f1', 't1', restricted)).rejects.toMatchObject({ statusCode: 404 });
    expect(db.file.findFirst.mock.calls[0][0].where.AND[1]).toHaveProperty('OR');
  });

  it('the list query carries the scope', async () => {
    db.file.findMany.mockResolvedValueOnce([]);
    db.file.count.mockResolvedValueOnce(0);
    await filesService.getMany('t1', {}, restricted);
    expect(db.file.findMany.mock.calls[0][0].where.AND[1]).toHaveProperty('OR');
  });

  it('cannot attach an upload to a client the caller cannot open', async () => {
    db.client.findFirst.mockResolvedValueOnce(null);
    await expect(filesService.upload('t1', { path: '/nonexistent' } as any, { clientId: 'c-other' }, restricted))
      .rejects.toMatchObject({ statusCode: 403 });
  });
});

describe('#11 timeline follows the own-records rule', () => {
  it('hides the timeline of a lead the caller cannot open', async () => {
    db.lead.findFirst.mockResolvedValueOnce(null);
    expect(await canViewTimelineEntity('t1', 'Lead', 'l1', restricted)).toBe(false);
    expect(await canViewTimelineEntity('t1', 'Lead', 'l1', { ...restricted, hasFullAccess: true })).toBe(true);
  });
});

describe('#88 client group type is saved', () => {
  it('accepts a type and defaults to custom', () => {
    expect(createGroupSchema.parse({ body: { name: 'A', type: 'tier' } }).body.type).toBe('tier');
    expect(createGroupSchema.parse({ body: { name: 'A' } }).body.type).toBe('custom');
    expect(() => createGroupSchema.parse({ body: { name: 'A', type: 'bogus' } })).toThrow();
  });

  it('writes the type to the database', async () => {
    db.clientGroup.create.mockResolvedValueOnce({});
    await groupsRepository.create('t1', { name: 'A', type: 'region' } as any);
    expect(db.clientGroup.create.mock.calls[0][0].data.type).toBe('region');
  });
});

describe('#22 support ticket email escapes user text', () => {
  it('escapes HTML', () => {
    expect(escapeHtml('<img src=x onerror=alert(1)>')).toBe('&lt;img src=x onerror=alert(1)&gt;');
  });
});

describe('#20 short-lived access tokens', () => {
  it('defaults to 1 hour when JWT_ACCESS_EXPIRY is unset', () => {
    if (!process.env.JWT_ACCESS_EXPIRY) expect(config.jwt.accessExpiry).toBe('1h');
  });
});
