// Explicit, single-recipient SMTP smoke test. No application boot, .env reads, or database.
const APPROVED_RECIPIENT = 'it@yoursoftdigital.ca';

async function run(args, env = process.env, dependencies = {}) {
  const output = dependencies.output || (result => console.log(JSON.stringify(result)));
  if (args.length === 1 && args[0] === '--help') {
    output({ usage: `node scripts/send-launch-test-email.cjs --send-test --to ${APPROVED_RECIPIENT}`,
      configuration: ['SMTP_HOST', 'SMTP_PORT (default 587)', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM (defaults to SMTP_USER)'],
      note: 'Uses injected environment only. Sends exactly one labeled email; SMTP acceptance is not confirmed delivery.' });
    return 0;
  }
  if (args.length !== 3 || args[0] !== '--send-test' || args[1] !== '--to' || args[2].toLowerCase() !== APPROVED_RECIPIENT) {
    output({ status: 'not_sent', reason: 'Explicit --send-test and the approved --to recipient are required.' });
    return 2;
  }

  const host = env.SMTP_HOST?.trim();
  const user = env.SMTP_USER?.trim();
  const pass = env.SMTP_PASS;
  const from = env.SMTP_FROM?.trim() || user;
  const port = env.SMTP_PORT ? Number(env.SMTP_PORT) : 587;
  const missing = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'].filter(key => !env[key]?.trim());
  const { z } = require('zod');
  if (missing.length || !Number.isInteger(port) || port < 1 || port > 65535 || !z.string().email().safeParse(from).success) {
    output({ status: 'not_sent', reason: 'SMTP configuration is missing or invalid.', missing,
      portValid: Number.isInteger(port) && port >= 1 && port <= 65535, senderValid: z.string().email().safeParse(from).success });
    return 2;
  }

  const testId = require('crypto').randomUUID();
  let transport;
  try {
    const createTransport = dependencies.createTransport || require('nodemailer').createTransport;
    transport = createTransport({
      host, port, secure: port === 465, requireTLS: port !== 465,
      auth: { user, pass }, tls: { servername: host },
      connectionTimeout: 15000, greetingTimeout: 15000, dnsTimeout: 15000, socketTimeout: 15000,
      disableFileAccess: true, disableUrlAccess: true, logger: false, debug: false,
    });
    const info = await transport.sendMail({
      envelope: { from, to: [APPROVED_RECIPIENT] },
      from: { name: 'ZODO Launch Readiness Test', address: from }, to: APPROVED_RECIPIENT,
      subject: `[ZODO LAUNCH TEST] SMTP check ${testId}`,
      text: `This is a single, explicitly authorized ZODO launch-readiness test.\nTest ID: ${testId}\nUTC: ${new Date().toISOString()}\n\nNo account was created, password reset, or customer data accessed. Please confirm receipt with the launch operator. SMTP acceptance alone does not confirm inbox delivery.`,
    });
    const accepted = Array.isArray(info?.accepted) && info.accepted.some(address => typeof address === 'string' && address.toLowerCase() === APPROVED_RECIPIENT);
    const rejected = Array.isArray(info?.rejected) && info.rejected.length > 0;
    output({ status: accepted && !rejected ? 'smtp_accepted' : 'smtp_not_accepted', testId,
      accepted: accepted && !rejected, delivered: 'unconfirmed', automaticRetries: 0 });
    return accepted && !rejected ? 0 : 1;
  } catch (error) {
    const category = ['EAUTH', 'ETIMEDOUT', 'ECONNECTION', 'ESOCKET', 'EDNS', 'EENVELOPE', 'EMESSAGE'].includes(error?.code) ? error.code : 'SMTP_ERROR';
    output({ status: 'smtp_failed_or_unknown', testId, category, accepted: 'unknown', delivered: 'unconfirmed', automaticRetries: 0,
      note: 'Check provider logs and the approved inbox before manually retrying; the message may have been accepted before a connection failure.' });
    return 1;
  } finally {
    try { transport?.close(); } catch { /* Delivery outcome must not be overwritten by cleanup. */ }
  }
}

module.exports = { run };
if (require.main === module) {
  run(process.argv.slice(2)).then(code => { process.exitCode = code; }).catch(() => {
    console.error(JSON.stringify({ status: 'not_completed', reason: 'Launch test could not complete.' }));
    process.exitCode = 1;
  });
}
