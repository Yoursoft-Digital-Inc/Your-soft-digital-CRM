jest.mock('../../src/config', () => ({ config: { email: {} } }));
jest.mock('nodemailer', () => ({ createTransport: jest.fn() }));

import nodemailer from 'nodemailer';
import { mailerService } from '../../src/common/services/mailer.service';

const smtp = { host: 'smtp.example.invalid', port: 587, user: 'sender@example.invalid', pass: 'synthetic-only' };
const message = { to: 'recipient@example.invalid', subject: 'Synthetic QA', html: '<p>Test only</p>' };
const createTransport = nodemailer.createTransport as jest.Mock;
let transport: { sendMail: jest.Mock; verify: jest.Mock; close: jest.Mock };
beforeEach(() => {
  transport = { sendMail: jest.fn().mockResolvedValue({ messageId: 'synthetic-message', accepted: [message.to], rejected: [], envelope: { to: [message.to] } }), verify: jest.fn().mockResolvedValue(true), close: jest.fn() };
  createTransport.mockReturnValue(transport);
});

it.each([
  ['missing host', { host: '' }], ['blank host', { host: '  ' }], ['missing username', { user: '' }],
  ['missing password', { pass: '' }], ['negative port', { port: -1 }], ['fractional port', { port: 587.5 }],
  ['out of range port', { port: 65536 }], ['non-finite port', { port: NaN }],
])('rejects %s before connecting', async (_name, invalid) => {
  const result = await mailerService.sendMailWithConfigDetailed({ ...smtp, ...invalid }, message);
  expect(result.sent).toBe(false);
  expect(createTransport).not.toHaveBeenCalled();
});

it('missing global configuration returns an honest failure without connecting', async () => {
  await expect(mailerService.sendGlobalMailDetailed(message)).resolves.toMatchObject({ sent: false, error: expect.stringMatching(/not configured/) });
  expect(createTransport).not.toHaveBeenCalled();
});

it.each([[465, true, false], [587, false, true], [25, false, true]])('port %s uses its matching TLS policy', async (port, secure, requireTLS) => {
  await mailerService.sendMailWithConfigDetailed({ ...smtp, port }, message);
  expect(createTransport).toHaveBeenCalledWith(expect.objectContaining({ secure, requireTLS, ignoreTLS: false, socketTimeout: 30000 }));
  expect(transport.close).toHaveBeenCalledTimes(1);
});

it('passes the sender as a structured address and preserves body/attachments', async () => {
  const attachment = { filename: 'synthetic.txt', content: Buffer.from('synthetic'), contentType: 'text/plain' };
  await mailerService.sendMailWithConfigDetailed({ ...smtp, senderName: 'Roofing, "QA"' }, { ...message, attachments: [attachment] });
  expect(transport.sendMail).toHaveBeenCalledWith(expect.objectContaining({
    from: { name: 'Roofing, "QA"', address: smtp.user }, html: message.html, attachments: [attachment],
  }));
});

it('redacts provider responses from returned errors and closes failed transports', async () => {
  transport.sendMail.mockRejectedValue(Object.assign(new Error('unsafe provider diagnostics'), {
    code: 'EAUTH', response: 'unsafe server response', responseCode: 535,
  }));
  const result = await mailerService.sendMailWithConfigDetailed(smtp, message);
  expect(result).toEqual({ sent: false, outcome: 'rejected', error: 'SMTP authentication failed. Check the configured username and password.' });
  expect(transport.close).toHaveBeenCalledTimes(1);
});

it('requires all To, Cc and Bcc envelope recipients to be accepted', async () => {
  const recipients = [message.to, 'copy@example.invalid', 'blind@example.invalid'];
  transport.sendMail.mockResolvedValue({ messageId: 'synthetic-message', accepted: recipients, rejected: [], envelope: { to: recipients } });
  await expect(mailerService.sendMailWithConfigDetailed(smtp, { ...message, cc: recipients[1], bcc: recipients[2] }))
    .resolves.toMatchObject({ sent: true, outcome: 'accepted', acceptedCount: 3, rejectedCount: 0 });
});

it.each([
  { accepted: [message.to], rejected: ['copy@example.invalid'], outcome: 'partial' },
  { accepted: [message.to], rejected: [], outcome: 'partial' },
  { accepted: [], rejected: [message.to, 'copy@example.invalid'], outcome: 'rejected' },
  { accepted: undefined, rejected: undefined, outcome: 'unknown' },
])('does not report incomplete acceptance as sent ($outcome)', async ({ accepted, rejected, outcome }) => {
  transport.sendMail.mockResolvedValue({ messageId: 'synthetic-message', accepted, rejected, envelope: { to: [message.to, 'copy@example.invalid'] } });
  const result = await mailerService.sendMailWithConfigDetailed(smtp, { ...message, cc: 'copy@example.invalid' });
  expect(result).toMatchObject({ sent: false, outcome, messageId: 'synthetic-message' });
  expect(result.error).not.toContain('@');
  expect(transport.sendMail).toHaveBeenCalledTimes(1);
});

it('a timeout is uncertain, never automatically retried, and warns against duplicates', async () => {
  transport.sendMail.mockRejectedValue(Object.assign(new Error('unsafe diagnostic'), { code: 'ETIMEDOUT' }));
  const result = await mailerService.sendMailWithConfigDetailed(smtp, message);
  expect(result).toMatchObject({ sent: false, outcome: 'unknown', error: expect.stringMatching(/before retrying.*duplicate/) });
  expect(transport.sendMail).toHaveBeenCalledTimes(1);
  expect(result.error).not.toContain('unsafe');
});

it('the boolean compatibility method returns false for partial acceptance', async () => {
  transport.sendMail.mockResolvedValue({ accepted: [message.to], rejected: ['copy@example.invalid'], envelope: { to: [message.to, 'copy@example.invalid'] } });
  await expect(mailerService.sendMailWithConfig(smtp, { ...message, cc: 'copy@example.invalid' })).resolves.toBe(false);
});

it('connection checks use the same validation and sanitized errors without sending', async () => {
  await expect(mailerService.testSmtpConnection({ ...smtp, port: -1 })).resolves.toMatchObject({ ok: false });
  expect(createTransport).not.toHaveBeenCalled();
  transport.verify.mockRejectedValue(Object.assign(new Error('unsafe diagnostics'), { code: 'ETIMEDOUT' }));
  const result = await mailerService.testSmtpConnection(smtp);
  expect(result.ok).toBe(false);
  expect(result.error).toMatch(/timed out.*STARTTLS/);
  expect(result.error).not.toContain('unsafe');
  expect(transport.sendMail).not.toHaveBeenCalled();
  expect(transport.close).toHaveBeenCalledTimes(1);
});
