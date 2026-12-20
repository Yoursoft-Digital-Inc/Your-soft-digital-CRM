import { validate } from '../../src/common/middleware/validate.middleware';
import { createLeadSourceSchema, updateLeadSourceSchema } from '../../src/modules/lead-sources/lead-sources.validators';

async function run(schema: any, body: Record<string, unknown>) {
  const req: any = { body, query: {}, params: {} };
  let error: any;
  await validate(schema)(req, {} as any, (err?: any) => { error = err; });
  return { error, body: req.body };
}

describe('lead-source create/update reject unknown keys with a validation error (422)', () => {
  it('returns a validation error naming the unknown key instead of passing it to Prisma', async () => {
    const { error } = await run(createLeadSourceSchema, { name: 'Web', bogusField: 1 });
    expect(error?.statusCode).toBe(422);
    expect(JSON.stringify(error.details ?? error.errors ?? error.message)).toMatch(/bogusField/);
  });

  it('does not let the client set server-owned columns', async () => {
    for (const key of ['id', 'webhookSecret', 'tenantId', 'totalLeads', 'accessToken']) {
      const { error } = await run(updateLeadSourceSchema, { name: 'x', [key]: 'v' });
      expect(error?.statusCode).toBe(422);
    }
  });

  it('still accepts the fields the app sends', async () => {
    const { error, body } = await run(createLeadSourceSchema, { name: 'Web', sourceType: 'WEBSITE', costPerLead: 5, autoAssign: true });
    expect(error).toBeUndefined();
    expect(body.name).toBe('Web');
  });
});
