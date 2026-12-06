/**
 * Short-lived cache for the per-tenant security policy read by the auth
 * middleware on every request. A page load fires many API calls at once; with
 * this they share one settings query instead of one each.
 *
 * Kept deliberately short: other API processes keep their own copy, so a
 * policy change (for example turning on two-step verification) reaches them
 * within TTL_MS. Writes in this process clear the entry at once. Only the
 * per-request auth check uses it; sign-in and policy changes read the stored
 * policy directly.
 */
const TTL_MS = 5_000;
// Unit tests swap settings between requests under frozen clocks; they read fresh.
const DEFAULT_TTL_MS = process.env.NODE_ENV === 'test' ? 0 : TTL_MS;
const MAX_ENTRIES = 1_000;

const entries = new Map<string, { loadedAt: number; value: Promise<unknown> }>();

export function cachedSecurityPolicy<T>(
  tenantId: string,
  load: () => Promise<T>,
  now = Date.now(),
  ttlMs = DEFAULT_TTL_MS,
): Promise<T> {
  const hit = entries.get(tenantId);
  if (hit && now - hit.loadedAt < ttlMs) return hit.value as Promise<T>;

  if (entries.size >= MAX_ENTRIES) entries.clear();
  const value = load();
  entries.set(tenantId, { loadedAt: now, value });
  // A failed read must not be served to the next request.
  value.catch(() => {
    if (entries.get(tenantId)?.value === value) entries.delete(tenantId);
  });
  return value;
}

/** Drops the cached policy for one tenant, or for all tenants. */
export function forgetSecurityPolicy(tenantId?: string): void {
  if (tenantId) entries.delete(tenantId);
  else entries.clear();
}
