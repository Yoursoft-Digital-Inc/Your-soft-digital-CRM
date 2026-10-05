// Verify the invitation transport without creating an account or sending email.
const nodemailer = require('nodemailer');
const buildDirectory = process.argv.includes('--staged') ? 'dist.next' : 'dist';
const { config } = require(`../${buildDirectory}/backend/src/config`);
const { normalizeSmtpTransportConfig } = require(`../${buildDirectory}/backend/src/common/utils/email-transport`);

async function main() {
  if (!config.email.host || !config.email.user || !config.email.pass) {
    console.error('GLOBAL_MAIL_NOT_READY: missing server configuration');
    process.exitCode = 1;
    return;
  }
  const smtp = normalizeSmtpTransportConfig(config.email);
  const transport = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.encryption === 'SSL/TLS',
    requireTLS: smtp.encryption === 'STARTTLS',
    auth: { user: smtp.user, pass: smtp.pass },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    dnsTimeout: 15000,
    socketTimeout: 15000,
    tls: { servername: smtp.host },
  });
  try {
    await transport.verify();
    console.log('GLOBAL_MAIL_READY: SMTP connection verified; no email sent');
  } catch {
    console.error('GLOBAL_MAIL_NOT_READY: SMTP connection verification failed');
    process.exitCode = 1;
  } finally {
    transport.close();
  }
}

main().catch(() => {
  console.error('GLOBAL_MAIL_NOT_READY: verification could not complete');
  process.exitCode = 1;
});
