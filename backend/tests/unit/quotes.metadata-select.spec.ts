jest.mock('../../src/config/database', () => ({ prisma: { $queryRaw: jest.fn().mockResolvedValue([]) } }));
import { buildQuoteSelect } from '../../src/modules/quotes/quote-schema-compat';

it('selects persisted quote metadata even without optional signature columns', async () => {
  const select = await buildQuoteSelect();
  expect(select).toMatchObject({ title: true, projectName: true });
  expect(select.signedAt).toBeUndefined();
});
