const net = require('node:net');
const tls = require('node:tls');
// The QA process receives its complete configuration from its isolated launcher.
// A developer's .env must never enable live services in this process.
require('dotenv').config = () => ({ parsed: {} });
const { PrismaClient } = require('@prisma/client');

const assertLocalConnection = (args) => {
  const normalized = Array.isArray(args[0]) ? args[0] : args;
  const options = typeof normalized[0] === 'object' ? normalized[0] : { host: typeof normalized[1] === 'string' ? normalized[1] : 'localhost' };
  const host = options.host || options.hostname || 'localhost';
  if (options.path || !['localhost', '127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(host)) {
    throw new Error('External connections are disabled in the isolated QA runtime.');
  }
};
const socketConnect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  assertLocalConnection(args);
  return socketConnect.apply(this, args);
};

// QA must not reach external SMTP, SMS, payment, AI, or webhook providers,
// including legacy service defaults not supplied through environment variables.
for (const transport of [net, tls]) {
  const connect = transport.connect;
  transport.connect = function (...args) {
    assertLocalConnection(args);
    return connect.apply(this, args);
  };
  transport.createConnection = transport.connect;
}

const database = new URL(process.env.DATABASE_URL || '');
if (!['localhost', '127.0.0.1', '[::1]'].includes(database.hostname)
  || !database.pathname.startsWith('/zodo_qa_')) {
  throw new Error('QA runtime requires an explicitly named local QA database.');
}
for (const key of ['SMTP_HOST', 'SMTP_PASS', 'TWILIO_AUTH_TOKEN', 'OPENAI_API_KEY', 'EAGLEVIEW_API_KEY', 'EAGLEVIEW_CLIENT_SECRET', 'STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'STRIPE_CONNECT_WEBHOOK_SECRET']) {
  if (process.env[key]) throw new Error(`Do not supply external provider credentials to QA: ${key}`);
}

// Pin these before dotenv loads so missing shell variables cannot restore SMTP from .env.
for (const key of ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM']) process.env[key] = '';

async function main() {
  const prisma = new PrismaClient();
  const tenant = await prisma.tenant.findUniqueOrThrow({ where: { slug: 'demo-company' } });
  if (process.argv.includes('--prepare')) {
    await prisma.tenant.update({
      where: { id: tenant.id },
      data: { name: 'ZODO Local QA - Synthetic Data', status: 'ACTIVE', subscriptionTier: 'PREMIUM', onboardingCompleted: true, settings: { onboardingCompleted: true } },
    });
    await prisma.tenantSettings.update({ where: { tenantId: tenant.id }, data: { currency: 'CAD', timezone: 'America/Toronto' } });
    await prisma.subscription.upsert({
      where: { tenantId: tenant.id },
      create: { tenantId: tenant.id, planType: 'PREMIUM', status: 'ACTIVE', monthlyRate: 399 },
      update: { planType: 'PREMIUM', status: 'ACTIVE', monthlyRate: 399 },
    });
    await prisma.$disconnect();
    console.log('Prepared isolated QA workspace. No external service credentials or schedulers.');
    return;
  }
  await prisma.$disconnect();
  const { app } = require('../dist/backend/src/app');
  require('../dist/backend/src/common/services/lifecycle-cron.service').lifecycleCronService.stop();
  require('../dist/backend/src/modules/lead-sources/lead-source-sync.scheduler').leadSourceSyncScheduler.stop();
  const server = app.listen(Number(process.env.PORT || 4306), '127.0.0.1', () => {
    console.log(`QA API listening only on 127.0.0.1:${process.env.PORT || 4306}; external providers are not configured.`);
  });
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)));
}

main().catch(error => { console.error(error.message); process.exit(1); });
