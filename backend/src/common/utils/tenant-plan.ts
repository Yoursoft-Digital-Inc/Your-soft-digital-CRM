/**
 * The single place that decides which plan a company is on.
 *
 * Precedence: the plan chosen for the workspace (`tenant.settings.plan`), then
 * the billing subscription (`subscription.planType`), then the legacy
 * `tenant.subscriptionTier` column. Returns the raw value (trimmed, lower-case)
 * or '' when none is set; callers normalise it to their own plan keys.
 */
export interface TenantPlanSource {
  settings?: unknown;
  subscription?: { planType?: string | null } | null;
  subscriptionTier?: string | null;
}

export function resolveTenantPlanValue(tenant: TenantPlanSource | null | undefined): string {
  if (!tenant) return '';
  const settings = tenant.settings && typeof tenant.settings === 'object'
    ? (tenant.settings as Record<string, unknown>)
    : {};
  const settingsPlan = typeof settings.plan === 'string' ? settings.plan : '';

  return String(settingsPlan.trim() || tenant.subscription?.planType || tenant.subscriptionTier || '')
    .trim()
    .toLowerCase();
}
