jest.mock('../../src/config', () => ({ config: { email: {} } }));

import net, { AddressInfo, Server, Socket } from 'net';
import { mailerService } from '../../src/common/services/mailer.service';

let server: Server;
let sockets: Set<Socket>;
let received: string[];
let rejectRecipients: boolean;
let rejectCopy: boolean;
let rejectAuth: boolean;
let port: number;

beforeEach(async () => {
  sockets = new Set(); received = []; rejectRecipients = false; rejectAuth = false; rejectCopy = false;
  // Deliberately small SMTP fixture. All payloads and credentials are synthetic.
  server = net.createServer(socket => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => {});
    socket.write('220 localhost synthetic SMTP fixture\r\n');
    let buffer = '', data = false, authenticated = false;
    let lines: string[] = [];
    socket.on('data', chunk => {
      buffer += chunk.toString('utf8');
      let newline: number;
      while ((newline = buffer.indexOf('\r\n')) >= 0) {
        const line = buffer.slice(0, newline);
        buffer = buffer.slice(newline + 2);
        if (data) {
          if (line === '.') {
            received.push(lines.join('\r\n'));
            lines = []; data = false;
            socket.write('250 2.0.0 accepted locally\r\n');
          } else lines.push(line);
          continue;
        }
        if (/^EHLO|^HELO/.test(line)) socket.write('250-localhost\r\n250-AUTH PLAIN\r\n250 SIZE 1048576\r\n');
        else if (/^AUTH PLAIN/.test(line)) {
          authenticated = !rejectAuth;
          socket.write(rejectAuth ? '535 5.7.8 synthetic auth rejection\r\n' : '235 2.7.0 authenticated\r\n');
        } else if (/^MAIL FROM/.test(line)) socket.write(authenticated ? '250 2.1.0 sender accepted\r\n' : '530 authentication required\r\n');
        else if (/^RCPT TO/.test(line)) socket.write(rejectRecipients || (rejectCopy && line.includes('copy@example.invalid')) ? '550 5.1.1 synthetic recipient rejection\r\n' : '250 2.1.5 recipient accepted\r\n');
        else if (line === 'DATA') { data = true; socket.write('354 end with dot\r\n'); }
        else if (line === 'QUIT') socket.end('221 goodbye\r\n');
        else socket.write('250 OK\r\n');
      }
    });
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  port = (server.address() as AddressInfo).port;
});
afterEach(async () => {
  for (const socket of sockets) socket.destroy();
  await new Promise<void>(resolve => server.close(() => resolve()));
});
const smtp = () => ({ host: '127.0.0.1', port, user: 'sender@example.invalid', pass: 'synthetic-only', encryption: 'NONE', senderName: 'QA, "Local"' });
const message = () => ({ to: 'recipient@example.invalid', subject: 'COMMUNICATIONS QA LOCAL ONLY', text: 'Synthetic local body', html: '<p>Synthetic local body</p>',
  attachments: [{ filename: 'synthetic.txt', content: Buffer.from('local attachment'), contentType: 'text/plain' }] });

it('real Nodemailer delivers a synthetic MIME message only to the owned loopback SMTP fixture', async () => {
  const result = await mailerService.sendMailWithConfigDetailed(smtp(), message());
  expect(result.sent).toBe(true);
  expect(result.messageId).toBeTruthy();
  expect(received).toHaveLength(1);
  expect(received[0]).toContain('Subject: COMMUNICATIONS QA LOCAL ONLY');
  expect(received[0]).toContain('recipient@example.invalid');
  expect(received[0]).toContain('synthetic.txt');
  expect(received[0]).toContain('Content-Type: multipart/mixed');
});

it('SMTP readiness verification authenticates without sending a message', async () => {
  await expect(mailerService.testSmtpConnection(smtp())).resolves.toEqual({ ok: true });
  expect(received).toEqual([]);
});

it('real SMTP partial recipient acceptance is not falsely reported as sent and is not retried', async () => {
  rejectCopy = true;
  const result = await mailerService.sendMailWithConfigDetailed(smtp(), { ...message(), cc: 'copy@example.invalid' });
  expect(result).toMatchObject({ sent: false, outcome: 'partial', acceptedCount: 1, rejectedCount: 1 });
  expect(result.error).toMatch(/Do not resend/);
  expect(result.messageId).toBeTruthy();
  expect(received).toHaveLength(1);
});

it('SMTP recipient rejection is a failure and never automatically retries', async () => {
  rejectRecipients = true;
  await expect(mailerService.sendMailWithConfigDetailed(smtp(), message())).resolves.toMatchObject({ sent: false, error: 'SMTP rejected the sender or recipient address.' });
  expect(received).toEqual([]);
});

it('SMTP authentication failure is sanitized, and an explicit later retry can succeed', async () => {
  rejectAuth = true;
  await expect(mailerService.sendMailWithConfigDetailed(smtp(), message())).resolves.toMatchObject({ sent: false, error: expect.stringMatching(/^SMTP authentication failed/) });
  expect(received).toEqual([]);
  rejectAuth = false;
  await expect(mailerService.sendMailWithConfigDetailed(smtp(), message())).resolves.toMatchObject({ sent: true });
  expect(received).toHaveLength(1);
});
