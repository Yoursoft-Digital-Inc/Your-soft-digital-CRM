import assert from 'node:assert/strict';

const { chromium } = await import(process.env.SUPPORT_ATTACHMENTS_PLAYWRIGHT_MODULE || process.env.SUPPORT_COUNTS_PLAYWRIGHT_MODULE || new URL('../../frontend/node_modules/playwright/index.mjs', import.meta.url).href);
const origin = new URL(process.env.SUPPORT_ATTACHMENTS_TEST_ORIGIN || 'http://localhost:4188').origin;
const token = 'synthetic-attachment-token-not-a-credential';
const tenantId = 'fixture-tenant';
const ticketId = 'b3fbe0b8-ec47-4c9e-a9fa-506fc613cb99';
const documentBytes = Buffer.from('Synthetic attachment fixture — no customer data.\n');
const svgBytes = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><text>Download-only fixture</text></svg>');
const pdfText = 'BT /F1 18 Tf 20 100 Td (Attachment preview fixture) Tj ET';
const objects = [
  '<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 180] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
  `<< /Length ${Buffer.byteLength(pdfText)} >>\nstream\n${pdfText}\nendstream`,
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
];
let pdf = '%PDF-1.4\n';
const offsets = objects.map((object, index) => { const offset = Buffer.byteLength(pdf); pdf += `${index + 1} 0 obj\n${object}\nendobj\n`; return offset; });
const xref = Buffer.byteLength(pdf);
pdf += `xref\n0 6\n0000000000 65535 f \n${offsets.map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
const pdfBytes = Buffer.from(pdf);
const browser = await chromium.launch({ headless: true });
const results = [];
try {
  const canvasPage = await browser.newPage();
  const pngBytes = Buffer.from(await canvasPage.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 2; canvas.height = 2;
    const context = canvas.getContext('2d'); context.fillStyle = '#2783ff'; context.fillRect(0, 0, 2, 2);
    return canvas.toDataURL('image/png').split(',')[1];
  }), 'base64');
  await canvasPage.close();

  for (const crm of ['roofing', 'sales']) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block', acceptDownloads: true });
    const requestedFiles = [];
    const leaks = [];
    const unexpected = [];
    const files = new Map([
      ['photo.png', { type: 'image/png', bytes: pngBytes }],
      ['report.pdf', { type: 'application/pdf', bytes: pdfBytes }],
      ['notes.txt', { type: 'text/plain', bytes: documentBytes }],
      ['drawing.svg', { type: 'image/svg+xml', bytes: svgBytes }],
      ['missing.png', { status: 404 }], ['forbidden.png', { status: 403 }],
      ['offline.png', { abort: true }], ['expired.png', { status: 401 }],
    ]);
    const attachments = [...files].map(([name, file]) => ({
      name, storedName: name, type: file.type || 'image/png', size: '1 KB',
      url: `https://${crm === 'roofing' ? 'api.zodo.ca' : 'salesapi.zodo.ca'}/uploads/admin/${tenantId}/${name}`,
    }));
    attachments.push({ name: 'untrusted.png', type: 'image/png', size: '1 KB', url: 'https://untrusted.example.test/collect-token' });
    const ticket = {
      id: ticketId, ticketNumber: 'ATTACH-1', subject: 'Synthetic attachment regression', description: 'Fixture only',
      status: 'OPEN', priority: 'MEDIUM', requesterName: 'Fixture User', requesterEmail: 'fixture@example.test',
      assignedTo: null, assignedToName: null, messagesCount: 0, attachments, activity: [],
      createdAt: '2026-10-01T00:00:00.000Z', updatedAt: '2026-10-01T00:00:00.000Z', tenant: { id: tenantId, name: 'Fixture Workspace' },
    };
    await context.addInitScript(({ crm, token }) => {
      if (window.top !== window) return; // Never seed auth inside a sandboxed PDF frame.
      if (!sessionStorage.getItem('attachment-fixture-seeded')) {
        localStorage.setItem('admin_token', token);
        localStorage.setItem('admin_user', JSON.stringify({ id: 'fixture-admin', firstName: 'Fixture', lastName: 'Admin' }));
        sessionStorage.setItem('zodo-admin-crm', crm);
        sessionStorage.setItem('attachment-fixture-seeded', 'true');
      }
      window.attachmentObjectUrls = { created: [], revoked: [] };
      const create = URL.createObjectURL.bind(URL);
      const revoke = URL.revokeObjectURL.bind(URL);
      URL.createObjectURL = blob => { const url = create(blob); window.attachmentObjectUrls.created.push(url); return url; };
      URL.revokeObjectURL = url => { window.attachmentObjectUrls.revoked.push(url); return revoke(url); };
    }, { crm, token });
    await context.route('**/*', async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.hostname === 'untrusted.example.test') {
        leaks.push({ url: url.href, authorization: request.headers().authorization });
        return route.abort('blockedbyclient');
      }
      const isApi = url.pathname.includes('/api/') || url.pathname.startsWith('/uploads/') || ['fetch', 'xhr', 'eventsource'].includes(request.resourceType());
      if (isApi) {
        const json = data => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data }) });
        const fileName = decodeURIComponent(url.pathname.split('/').at(-1));
        if (files.has(fileName)) {
          const file = files.get(fileName);
          requestedFiles.push({ url: url.href, path: url.pathname, authorization: request.headers().authorization, method: request.method() });
          if (file.abort) return route.abort('failed');
          if (file.status) return route.fulfill({ status: file.status, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'Synthetic attachment error' }) });
          return route.fulfill({ status: 200, contentType: file.type, body: file.bytes });
        }
        if (request.method() === 'GET' && url.pathname.endsWith('/support-tickets')) {
          const matches = !url.searchParams.get('status') || url.searchParams.get('status') === 'OPEN';
          return json({ data: matches ? [ticket] : [], meta: { total: matches ? 1 : 0, page: 1, limit: 100 } });
        }
        if (request.method() === 'GET' && url.pathname.endsWith('/support-team')) return json([]);
        if (request.method() === 'GET' && url.pathname.endsWith('/auth/profile')) return json({ id: 'fixture-admin', firstName: 'Fixture' });
        if (request.method() === 'GET' && url.pathname.endsWith('/support-tickets/stream')) return route.fulfill({ status: 200, contentType: 'text/event-stream', body: 'event: connected\ndata: {}\n\n' });
        unexpected.push(`${request.method()} ${url.pathname}`);
        return route.abort('blockedbyclient');
      }
      if (request.method() === 'GET' && url.origin === origin) return route.continue();
      return route.abort('blockedbyclient');
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    async function openTicket() {
      await page.goto(`${origin}/support-tickets`, { waitUntil: 'domcontentloaded' });
      await page.locator('.support-ticket-link').first().click();
    }
    async function downloadBytes(action, expected, name) {
      const pending = page.waitForEvent('download');
      await action();
      const download = await pending;
      assert.equal(download.suggestedFilename(), name);
      const chunks = [];
      for await (const chunk of await download.createReadStream()) chunks.push(chunk);
      assert.deepEqual(Buffer.concat(chunks), expected, `${crm}: ${name} download bytes`);
    }
    await openTicket();
    await page.getByRole('button', { name: 'Open photo.png', exact: true }).click();
    const image = page.getByRole('img', { name: 'photo.png', exact: true });
    await image.waitFor();
    assert.deepEqual(await image.evaluate(async element => { await element.decode(); return [element.naturalWidth, element.naturalHeight]; }), [2, 2]);
    const imageUrl = await image.getAttribute('src');
    assert.ok(imageUrl.startsWith('blob:'));
    await downloadBytes(() => page.getByRole('link', { name: 'Download photo.png', exact: true }).click(), pngBytes, 'photo.png');
    await page.getByRole('button', { name: 'Close attachment preview', exact: true }).click();
    await page.waitForFunction(url => window.attachmentObjectUrls.revoked.includes(url), imageUrl);

    await downloadBytes(() => page.getByRole('button', { name: 'Open report.pdf', exact: true }).click(), pdfBytes, 'report.pdf');
    assert.equal(await page.locator('.support-attachment-preview iframe').count(), 0, 'PDF must download instead of showing an incompatible iframe');
    const pdfDownload = page.getByRole('link', { name: 'Download report.pdf', exact: true });
    assert.equal(await pdfDownload.evaluate(async link => (await fetch(link.href)).headers.get('content-type')), 'application/octet-stream', 'PDF blob must use safe download-only MIME');
    await downloadBytes(() => page.getByRole('link', { name: 'Download report.pdf', exact: true }).click(), pdfBytes, 'report.pdf');
    await page.getByRole('button', { name: 'Close attachment preview', exact: true }).click();

    await downloadBytes(() => page.getByRole('button', { name: 'Open notes.txt', exact: true }).click(), documentBytes, 'notes.txt');
    const close = page.getByRole('button', { name: 'Close attachment preview', exact: true });
    if (await close.isVisible()) await close.click();
    await downloadBytes(() => page.getByRole('button', { name: 'Open drawing.svg', exact: true }).click(), svgBytes, 'drawing.svg');
    assert.equal(await page.locator('.support-attachment-preview img, .support-attachment-preview iframe').count(), 0, 'SVG must never be previewed inline');
    await close.click();
    for (const [name, message] of [['missing.png', /not be found|removed/i], ['forbidden.png', /access/i], ['offline.png', /unable|try again/i], ['untrusted.png', /unable|try again/i]]) {
      await page.getByRole('button', { name: `Open ${name}`, exact: true }).click();
      await page.getByRole('alert').filter({ hasText: message }).waitFor({ state: 'visible' });
      assert.ok((await page.getByRole('alert').last().innerText()).trim());
      if (await close.isVisible()) await close.click();
    }
    assert.deepEqual(leaks, [], 'Untrusted attachment URL must never receive a request or token');
    await page.getByRole('button', { name: 'Open photo.png', exact: true }).click();
    await image.waitFor();
    const unmountUrl = await image.getAttribute('src');
    await page.evaluate(() => { history.pushState({}, '', '/attachment-fixture-unmount'); dispatchEvent(new PopStateEvent('popstate')); });
    await page.waitForFunction(url => window.attachmentObjectUrls.revoked.includes(url), unmountUrl);
    await openTicket();
    await page.getByRole('button', { name: 'Open expired.png', exact: true }).click();
    await page.waitForURL('**/login');
    assert.equal(await page.evaluate(() => localStorage.getItem('admin_token')), null, 'Expired authentication must clear the session');
    const prefix = crm === 'roofing' ? `/uploads/admin/${tenantId}/` : `/api/v1/admin/crm/sales/support-tickets/${ticketId}/attachments/`;
    for (const request of requestedFiles) {
      assert.equal(new URL(request.url).hostname, 'api.zodo.ca', 'Only the trusted platform API host may receive attachment requests');
      assert.ok(request.path.startsWith(prefix), `${crm}: unexpected attachment route ${request.path}`);
      assert.equal(request.authorization, `Bearer ${token}`);
      assert.equal(request.method, 'GET');
    }
    assert.ok(requestedFiles.length >= 7);
    assert.deepEqual(unexpected, [], 'Unknown API calls are blocked');
    assert.deepEqual(errors, [], 'Browser errors');
    results.push({ crm, passed: true, authenticatedAttachmentRequests: requestedFiles.length, realApiRequests: 0 });
    await context.close();
    console.log(JSON.stringify(results.at(-1)));
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify({ passed: true, origin, results, checks: ['trusted authenticated routes', 'decoded PNG preview', 'PDF automatic download with safe MIME and no iframe', 'exact image/PDF/document download bytes', 'SVG download-only', '404/403/network errors', 'unknown-host token isolation', 'expired-session redirect', 'object URL cleanup on close and unmount'] }));
