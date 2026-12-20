import crypto from 'crypto';

/**
 * Lead-source webhook secrets are shown once (on regenerate) and stored only as
 * a SHA-256 hash, like an API key. Secrets are 32 random bytes, so an unsalted
 * hash is not guessable. Rows written before hashing still hold the plain value;
 * those keep working until the secret is regenerated.
 */
const HASH_PREFIX = 'sha256:';

export function generateWebhookSecret(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function hashWebhookSecret(secret: string): string {
  return HASH_PREFIX + crypto.createHash('sha256').update(secret).digest('hex');
}

/** Constant-time check of a provided secret against the stored (hashed or legacy plain) value. */
export function webhookSecretMatches(provided: string, stored: string): boolean {
  const expected = stored.startsWith(HASH_PREFIX) ? stored : hashWebhookSecret(stored);
  const actual = hashWebhookSecret(provided);
  const a = Buffer.from(actual);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
