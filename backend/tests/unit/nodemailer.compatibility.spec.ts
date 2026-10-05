import { createRequire } from 'module';

const parserRequire = createRequire(require.resolve('mailparser'));
const loaders = [
  ['application', require],
  ['mailparser dependency', parserRequire],
] as const;

describe.each(loaders)('%s Nodemailer compatibility', (_name, load) => {
  it('retains the CommonJS transport API and legacy subpath exports', () => {
    expect(typeof load('nodemailer').createTransport).toBe('function');
    expect(typeof load('nodemailer/lib/shared').resolveHostname).toBe('function');
    expect(typeof load('nodemailer/lib/addressparser')).toBe('function');
  });

  it('does not reuse another tenant TLS identity from the process-wide DNS cache', async () => {
    const shared = load('nodemailer/lib/shared');
    const host = 'synthetic-smtp.example.invalid';
    // A primed cache must supply addresses only, never another connection's TLS policy.
    shared.dnsCache.set(host, {
      value: { addresses: ['127.0.0.1'], servername: 'tenant-a.example.invalid' },
      expires: Date.now() + 60_000,
    });
    const resolve = (servername?: string) => new Promise((resolve, reject) => {
      shared.resolveHostname({ host, servername }, (error: Error | null, result: unknown) => {
        if (error) reject(error);
        else resolve(result);
      });
    });
    try {
      await expect(resolve('tenant-a.example.invalid')).resolves.toMatchObject({
        host: '127.0.0.1', servername: 'tenant-a.example.invalid', cached: true,
      });
      await expect(resolve('tenant-b.example.invalid')).resolves.toMatchObject({
        host: '127.0.0.1', servername: 'tenant-b.example.invalid', cached: true,
      });
      await expect(resolve()).resolves.toMatchObject({ host: '127.0.0.1', servername: host, cached: true });
    } finally {
      shared.dnsCache.delete(host);
    }
  });
});

it('round-trips a synthetic MIME message and attachment through Nodemailer and mailparser without a network', async () => {
  const transport = require('nodemailer').createTransport({ streamTransport: true, buffer: true });
  try {
    const { message } = await transport.sendMail({
      from: { name: 'Synthetic sender', address: 'sender@example.invalid' },
      to: 'recipient@example.invalid',
      subject: 'LOCAL MIME COMPATIBILITY TEST',
      text: 'Synthetic text body',
      html: '<p>Synthetic text body</p>',
      attachments: [{ filename: 'synthetic.txt', content: Buffer.from('synthetic attachment'), contentType: 'text/plain' }],
    });
    const parsed = await require('mailparser').simpleParser(message);
    expect(parsed.subject).toBe('LOCAL MIME COMPATIBILITY TEST');
    expect(parsed.from.value[0].address).toBe('sender@example.invalid');
    expect(parsed.to.value[0].address).toBe('recipient@example.invalid');
    expect(parsed.text.trim()).toBe('Synthetic text body');
    expect(parsed.html).toContain('<p>Synthetic text body</p>');
    expect(parsed.attachments).toHaveLength(1);
    expect(parsed.attachments[0].filename).toBe('synthetic.txt');
    expect(parsed.attachments[0].content.toString()).toBe('synthetic attachment');
  } finally {
    transport.close();
  }
});
