import { readFileSync } from 'fs';
import path from 'path';
import { createGroupSchema, updateGroupSchema } from '../../src/modules/groups/groups.validators';

describe('client group colour is stored as hex', () => {
  const body = (color: unknown) => ({ body: { name: 'VIP', color }, params: { id: '00000000-0000-4000-8000-000000000000' }, query: {} });

  it('rejects CSS-variable strings and accepts hex', () => {
    expect(createGroupSchema.safeParse(body('hsl(var(--info-ink))')).success).toBe(false);
    expect(createGroupSchema.safeParse(body('#3B82F6')).success).toBe(true);
    expect(createGroupSchema.safeParse(body(null)).success).toBe(true);
    expect(updateGroupSchema.safeParse(body('var(--primary)')).success).toBe(false);
  });

  it('ships a data migration converting stored CSS-variable colours', () => {
    const sql = readFileSync(path.join(__dirname, '../../prisma/migrations/20261220230000_client_group_color_hex/migration.sql'), 'utf8');
    expect(sql).toMatch(/WHEN 'hsl\(var\(--info-ink\)\)' THEN '#3B82F6'/);
    expect(sql).toMatch(/WHERE "color" IS NOT NULL AND "color" !~ '\^#\[0-9A-Fa-f\]\{6\}\$'/);
  });
});
