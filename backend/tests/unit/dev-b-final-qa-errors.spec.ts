jest.mock('../../src/config/database', () => ({ prisma: { client: { findFirst: jest.fn().mockResolvedValue(null) } } }));
jest.mock('../../src/common/utils/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), debug: jest.fn(), error: jest.fn() } }));
jest.mock('../../src/common/middleware/auth.middleware', () => ({ authenticate: jest.fn(), loadEmployee: jest.fn() }));
jest.mock('../../src/common/middleware/data-access.middleware', () => ({ loadDataAccess: jest.fn() }));

import { config } from '../../src/config';
import { prisma } from '../../src/config/database';
import { errorHandler } from '../../src/common/middleware/errorHandler.middleware';
import { BadRequestError } from '../../src/common/errors/HttpErrors';
import clientsRouter from '../../src/modules/clients/clients.routes';

const res = () => {
  const r: any = {};
  r.status = jest.fn().mockReturnValue(r);
  r.json = jest.fn().mockReturnValue(r);
  return r;
};

describe('API errors never carry stack traces by default', () => {
  const savedEnv = process.env.EXPOSE_ERROR_STACK;
  const savedDev = (config.app as any).isDevelopment;
  afterEach(() => {
    process.env.EXPOSE_ERROR_STACK = savedEnv;
    (config.app as any).isDevelopment = savedDev;
  });

  it('omits the stack even in development unless the debug flag is on', () => {
    (config.app as any).isDevelopment = true;
    delete process.env.EXPOSE_ERROR_STACK;
    const r = res();
    errorHandler(new BadRequestError('Bad email'), { path: '/x', method: 'POST' } as any, r, jest.fn());
    expect(r.json.mock.calls[0][0]).not.toHaveProperty('stack');

    const r500 = res();
    errorHandler(new Error('boom'), { path: '/x', method: 'POST' } as any, r500, jest.fn());
    expect(r500.json.mock.calls[0][0]).not.toHaveProperty('stack');
  });

  it('the flag alone does nothing outside development', () => {
    (config.app as any).isDevelopment = false;
    process.env.EXPOSE_ERROR_STACK = 'true';
    const r = res();
    errorHandler(new BadRequestError('Bad email'), { path: '/x', method: 'POST' } as any, r, jest.fn());
    expect(r.json.mock.calls[0][0]).not.toHaveProperty('stack');
  });

  it('development plus the flag shows it', () => {
    (config.app as any).isDevelopment = true;
    process.env.EXPOSE_ERROR_STACK = 'true';
    const r = res();
    errorHandler(new BadRequestError('Bad email'), { path: '/x', method: 'POST' } as any, r, jest.fn());
    expect(r.json.mock.calls[0][0]).toHaveProperty('stack');
  });
});

describe('client routes answer 403 for a missing permission before the record check', () => {
  async function run(method: string, permissions: string[]) {
    const layer: any = (clientsRouter as any).stack.find((l: any) => l.route?.path === '/:id' && l.route.methods[method]);
    const req: any = {
      params: { id: '107302a7-6cc9-407a-bfe1-99e72592ce96' }, body: {}, query: {}, permissions,
      context: { tenantId: 't1' }, dataAccess: { hasFullAccess: false, allowedClientIds: [], allowedProjectIds: [], employeeId: 'e1' },
    };
    for (const step of layer.route.stack) {
      const err = await new Promise<any>((resolve) => {
        const out = step.handle(req, res(), (e?: any) => resolve(e ?? null));
        if (out && typeof out.then === 'function') out.then(() => undefined);
      });
      if (err) return err.statusCode;
    }
    return 200;
  }

  it.each([['put', ['clients.view']], ['delete', ['clients.view']]])('%s without permission is 403', async (method, perms) => {
    (prisma.client.findFirst as jest.Mock).mockClear();
    expect(await run(method, perms)).toBe(403);
    expect(prisma.client.findFirst).not.toHaveBeenCalled();
  });

  it('with permission, a record outside the user scope stays 404', async () => {
    expect(await run('put', ['clients.update'])).toBe(404);
  });
});
