import fs from 'fs';
import path from 'path';
import vm from 'vm';

it('pins SMTP configuration off before the QA app can load dotenv', async () => {
  const runtime = fs.readFileSync(path.join(__dirname, '../../scripts/qa-audit-runtime.cjs'), 'utf8');
  const env: Record<string, string> = { DATABASE_URL: 'postgresql://localhost/zodo_qa_isolation' };
  const onAppLoad = jest.fn();
  const loadDotenv = jest.fn(() => { throw new Error('Credential files must not load'); });
  const dotenv = { config: loadDotenv };
  const socketConnect = jest.fn();
  const net = { connect: jest.fn(), Socket: { prototype: { connect: socketConnect } } };
  const tls = { connect: jest.fn() };
  let done!: () => void;
  const loaded = new Promise<void>(resolve => { done = resolve; });
  const exit = jest.fn(done);
  const context = {
    process: { env, argv: [], on: jest.fn(), exit },
    console: { log: jest.fn(), error: jest.fn() }, URL,
    require: (id: string) => {
      if (id === 'node:net') return net;
      if (id === 'node:tls') return tls;
      if (id === 'dotenv') return dotenv;
      if (id === '@prisma/client') return { PrismaClient: class {
        tenant = { findUniqueOrThrow: async () => ({ id: 'qa-tenant' }) };
        $disconnect = async () => undefined;
      } };
      if (id.endsWith('/app')) {
        expect(dotenv.config()).toEqual({ parsed: {} });
        onAppLoad({ ...env });
        return { app: { listen: () => { done(); return { close: jest.fn() }; } } };
      }
      if (id.endsWith('/lifecycle-cron.service')) return { lifecycleCronService: { stop: jest.fn() } };
      if (id.endsWith('/lead-source-sync.scheduler')) return { leadSourceSyncScheduler: { stop: jest.fn() } };
      throw new Error('Unexpected QA runtime import');
    },
  };
  vm.runInNewContext(runtime, context);
  await loaded;
  expect(exit).not.toHaveBeenCalled();
  expect(loadDotenv).not.toHaveBeenCalled();
  expect(onAppLoad).toHaveBeenCalledWith(expect.objectContaining({
    SMTP_HOST: '', SMTP_PORT: '', SMTP_USER: '', SMTP_PASS: '', SMTP_FROM: '',
  }));
  expect(() => net.Socket.prototype.connect({ host: 'smtp.example.invalid', port: 587 })).toThrow(/External connections are disabled/);
  expect(() => tls.connect({ host: 'api.example.invalid', port: 443 })).toThrow(/External connections are disabled/);
  expect(socketConnect).not.toHaveBeenCalled();
});
