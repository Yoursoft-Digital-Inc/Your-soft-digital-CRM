-- Data-only, like 20261220200000_viewer_without_tenant_permissions: the
-- built-in Manager role was seeded with tenants.view/create/update (and
-- tenants.delete through the permission backfill). Those are Owner-only
-- company permissions that Admins do not hold, so Managers could edit company
-- records and the role guard stopped Admins managing Managers. Remove the
-- Owner-only permissions from every Manager role: the seeded one
-- (isSystemRole = true) and the one tenant onboarding creates at signup
-- (onboarding.service.ts, isSystemRole = false). A custom role a company
-- renamed to something else is left alone.
DELETE FROM "RolePermission" rp
USING "Role" r, "Permission" p
WHERE rp."roleId" = r."id"
  AND rp."permissionId" = p."id"
  AND r."name" = 'Manager'
  AND (p."code" LIKE 'tenants.%' OR p."code" LIKE 'billing.%');
