import { readFileSync } from 'fs';
import path from 'path';

const read = (p: string) => readFileSync(path.join(__dirname, '../..', p), 'utf8');

describe('#111 workspaces default to CAD', () => {
  it('TenantSettings.currency defaults to CAD in the schema and a migration', () => {
    const schema = read('prisma/schema.prisma');
    const block = schema.slice(schema.indexOf('model TenantSettings {'), schema.indexOf('\n}', schema.indexOf('model TenantSettings {')));
    expect(block).toMatch(/currency\s+Currency\s+@default\(CAD\)/);
    expect(read('prisma/migrations/20261220210000_tenant_settings_currency_cad/migration.sql'))
      .toMatch(/ALTER TABLE "TenantSettings" ALTER COLUMN "currency" SET DEFAULT 'CAD';/);
  });

  it('no USD fallback is left in tenant settings code, and the demo seed moves USD to CAD', () => {
    expect(read('src/modules/tenants/tenants.service.ts')).not.toMatch(/currency \|\| 'USD'/);
    expect(read('src/modules/settings/settings.repository.ts')).toMatch(/currency: 'CAD'/);
    expect(read('prisma/seed.ts')).toMatch(/where: \{ tenantId: demoTenant\.id, currency: 'USD' \},\s*data: \{ currency: 'CAD' \}/);
  });
});
