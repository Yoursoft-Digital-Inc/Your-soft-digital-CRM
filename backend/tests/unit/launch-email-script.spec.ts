export {};
const { run } = require('../../scripts/send-launch-test-email.cjs');
const env = { SMTP_HOST: 'smtp.example.invalid', SMTP_USER: 'sender@example.invalid', SMTP_PASS: 'synthetic-only', SMTP_PORT: '587' };
const args = ['--send-test', '--to', 'it@yoursoftdigital.ca'];
let transport: { sendMail: jest.Mock; close: jest.Mock };
let createTransport: jest.Mock;
let output: jest.Mock;
beforeEach(() => {
  transport = { sendMail: jest.fn().mockResolvedValue({ accepted: ['it@yoursoftdigital.ca'], rejected: [] }), close: jest.fn() };
  createTransport = jest.fn(() => transport); output = jest.fn();
});

it.each([[], ['--help'], ['--to', 'it@yoursoftdigital.ca'], ['--send-test'], ['--send-test', '--to', 'other@example.invalid'], [...args, '--cc', 'other@example.invalid']].map(input => ({ input })))('does not send without the exact authorized command %#', async ({ input }) => {
  await run(input, env, { createTransport, output });
  expect(createTransport).not.toHaveBeenCalled();
});

it.each([{ SMTP_HOST: '' }, { SMTP_USER: '' }, { SMTP_PASS: '' }, { SMTP_PORT: 'invalid' }, { SMTP_PORT: '65536' }, { SMTP_FROM: 'not an email' }])('rejects invalid configuration before connecting %#', async patch => {
  expect(await run(args, { ...env, ...patch }, { createTransport, output })).toBe(2);
  expect(createTransport).not.toHaveBeenCalled();
});

it('sends exactly one labeled message to the approved envelope without customer data or extra recipients', async () => {
  expect(await run(args, env, { createTransport, output })).toBe(0);
  expect(transport.sendMail).toHaveBeenCalledTimes(1);
  const message = transport.sendMail.mock.calls[0][0];
  expect(message.envelope).toEqual({ from: env.SMTP_USER, to: ['it@yoursoftdigital.ca'] });
  expect(message.subject).toMatch(/^\[ZODO LAUNCH TEST\]/);
  expect(message).not.toHaveProperty('cc'); expect(message).not.toHaveProperty('bcc'); expect(message).not.toHaveProperty('attachments');
  expect(output).toHaveBeenCalledWith(expect.objectContaining({ status: 'smtp_accepted', accepted: true, delivered: 'unconfirmed', automaticRetries: 0 }));
  expect(transport.close).toHaveBeenCalledTimes(1);
});

it.each([['587', false, true], ['465', true, false]])('port %s enforces encrypted transport', async (port, secure, requireTLS) => {
  await run(args, { ...env, SMTP_PORT: port }, { createTransport, output });
  expect(createTransport).toHaveBeenCalledWith(expect.objectContaining({ secure, requireTLS, socketTimeout: 15000, disableFileAccess: true, disableUrlAccess: true }));
});

it('rejected recipients are not reported as accepted or delivered', async () => {
  transport.sendMail.mockResolvedValue({ accepted: [], rejected: ['it@yoursoftdigital.ca'] });
  expect(await run(args, env, { createTransport, output })).toBe(1);
  expect(output).toHaveBeenCalledWith(expect.objectContaining({ status: 'smtp_not_accepted', accepted: false, delivered: 'unconfirmed' }));
});

it('ambiguous exceptions never expose raw errors or retry automatically', async () => {
  transport.sendMail.mockRejectedValue(Object.assign(new Error('synthetic sensitive diagnostics'), { code: 'ETIMEDOUT', response: 'synthetic raw response' }));
  expect(await run(args, env, { createTransport, output })).toBe(1);
  expect(transport.sendMail).toHaveBeenCalledTimes(1);
  expect(output).toHaveBeenCalledWith(expect.objectContaining({ accepted: 'unknown', delivered: 'unconfirmed', category: 'ETIMEDOUT' }));
  expect(JSON.stringify(output.mock.calls)).not.toMatch(/sensitive|raw response|synthetic-only|sender@example/);
  expect(transport.close).toHaveBeenCalledTimes(1);
});
