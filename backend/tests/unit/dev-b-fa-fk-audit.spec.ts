import { readFileSync } from 'fs';
import path from 'path';

const read = (p: string) => readFileSync(path.join(__dirname, '../..', p), 'utf8');
const model = (schema: string, name: string) => {
  const start = schema.indexOf(`model ${name} {`);
  return schema.slice(start, schema.indexOf('\n}', start));
};

describe('#135 foreign keys for Task.leadId, Lead.convertedToClientId, Project.salesRepId', () => {
  const schema = read('prisma/schema.prisma');
  const migration = read('prisma/migrations/20261220220000_fk_task_lead_client_salesrep/migration.sql');

  it('declares the relations with ON DELETE SET NULL', () => {
    expect(model(schema, 'Task')).toMatch(/lead\s+Lead\?\s+@relation\("TaskLead", fields: \[leadId\], references: \[id\], onDelete: SetNull\)/);
    expect(model(schema, 'Lead')).toMatch(/convertedToClient\s+Client\?\s+@relation\("LeadConvertedToClient", fields: \[convertedToClientId\], references: \[id\], onDelete: SetNull\)/);
    expect(model(schema, 'Project')).toMatch(/salesRep\s+Employee\?\s+@relation\("ProjectSalesRep", fields: \[salesRepId\], references: \[id\], onDelete: SetNull\)/);
  });

  it('adds exactly those constraints and their indexes in the migration', () => {
    expect(migration).toMatch(/ALTER TABLE "Task" ADD CONSTRAINT "Task_leadId_fkey" FOREIGN KEY \("leadId"\) REFERENCES "Lead"\("id"\) ON DELETE SET NULL/);
    expect(migration).toMatch(/ALTER TABLE "Lead" ADD CONSTRAINT "Lead_convertedToClientId_fkey" FOREIGN KEY \("convertedToClientId"\) REFERENCES "Client"\("id"\) ON DELETE SET NULL/);
    expect(migration).toMatch(/ALTER TABLE "Project" ADD CONSTRAINT "Project_salesRepId_fkey" FOREIGN KEY \("salesRepId"\) REFERENCES "Employee"\("id"\) ON DELETE SET NULL/);
    expect(migration.match(/^ALTER TABLE .* ADD CONSTRAINT/gm)).toHaveLength(3);
    expect(migration).toMatch(/CREATE INDEX "Lead_convertedToClientId_idx"/);
    expect(migration).toMatch(/CREATE INDEX "Project_salesRepId_idx"/);
  });

  it('documents the remaining columns with orphan checks and an order', () => {
    const audit = read('prisma/FK-AUDIT.md');
    expect(audit).toMatch(/No constraint in this list has been applied to production/);
    expect(audit).toMatch(/### Phase 1: tenantId columns/);
    expect((audit.match(/SELECT count\(\*\) FROM/g) || []).length).toBeGreaterThanOrEqual(77);
  });
});
