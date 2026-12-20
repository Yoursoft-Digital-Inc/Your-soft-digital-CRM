import { readFileSync } from 'fs';
import path from 'path';
import { hashWebhookSecret, webhookSecretMatches } from '../../src/common/utils/webhook-secret';

describe('legacy plaintext lead-source webhook secrets are hashed by migration', () => {
  const sql = readFileSync(path.join(__dirname, '../../prisma/migrations/20261220230100_hash_legacy_webhook_secrets/migration.sql'), 'utf8');

  it('hashes only rows without the sha256: prefix, in the app format', () => {
    expect(sql).toMatch(/SET "webhookSecret" = 'sha256:' \|\| encode\(sha256\(convert_to\("webhookSecret", 'UTF8'\)\), 'hex'\)/);
    expect(sql).toMatch(/WHERE "webhookSecret" IS NOT NULL AND "webhookSecret" NOT LIKE 'sha256:%'/);
  });

  it('a migrated secret still matches what the integration sends', () => {
    const plain = 'legacy-plain-secret';
    const migrated = hashWebhookSecret(plain); // what the SQL produces (verified against Postgres)
    expect(migrated).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(webhookSecretMatches(plain, migrated)).toBe(true);
    expect(webhookSecretMatches('wrong', migrated)).toBe(false);
  });
});
