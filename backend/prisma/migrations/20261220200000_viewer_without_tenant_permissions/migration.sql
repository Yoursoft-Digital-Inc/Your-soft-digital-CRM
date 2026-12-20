-- Data-only, runs once: the built-in Viewer role was seeded with tenants.view
-- (and later tenants.create through the permission backfill). Admins do not hold
-- those, so the role guard stopped Admins managing anyone with the Viewer role.
-- Remove the Owner-only company permissions from every built-in Viewer role.
DELETE FROM "RolePermission" rp
USING "Role" r, "Permission" p
WHERE rp."roleId" = r."id"
  AND rp."permissionId" = p."id"
  AND r."name" = 'Viewer'
  AND r."isSystemRole" = true
  AND (p."code" LIKE 'tenants.%' OR p."code" LIKE 'billing.%');
