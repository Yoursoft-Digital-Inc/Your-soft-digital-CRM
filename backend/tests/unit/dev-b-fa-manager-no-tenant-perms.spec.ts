import { readFileSync } from 'fs';
import path from 'path';
import { getRoleDefinition, SYSTEM_ROLES } from '../../src/common/constants/roles';

describe('built-in Manager role holds no Owner-only company permissions', () => {
  it('ROLE_DEFINITIONS Manager has no tenants.* or billing.* but keeps its day-to-day permissions', () => {
    const perms = getRoleDefinition(SYSTEM_ROLES.MANAGER)!.permissions;
    expect(perms.filter((p) => p.startsWith('tenants.') || p.startsWith('billing.'))).toEqual([]);
    expect(perms).toEqual(expect.arrayContaining(['leads.view', 'leads.create', 'employees.update', 'calendar.manage']));
  });

  it('onboarding Manager list has none either', () => {
    const src = readFileSync(path.join(__dirname, '../../src/modules/tenants/onboarding.service.ts'), 'utf8');
    const list = src.slice(src.indexOf('const MANAGER_PERMISSIONS'), src.indexOf('];', src.indexOf('const MANAGER_PERMISSIONS')));
    expect(list).not.toMatch(/PERMISSIONS\.(TENANTS|BILLING)_/);
  });

  it('ships a data migration removing them from existing Manager roles', () => {
    const sql = readFileSync(path.join(__dirname, '../../prisma/migrations/20261220230200_manager_without_tenant_permissions/migration.sql'), 'utf8');
    // Every Manager role: the seeded one and the one onboarding creates at signup.
    expect(sql).toMatch(/r\."name" = 'Manager'\s+AND \(p\."code" LIKE 'tenants\.%' OR p\."code" LIKE 'billing\.%'\)/);
    expect(sql).not.toMatch(/AND r\."isSystemRole" = true/);
  });
});
