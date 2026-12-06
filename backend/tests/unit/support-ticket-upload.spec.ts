import express from 'express';
import type { Server } from 'http';
import fs from 'fs/promises';
import path from 'path';
import { randomUUID } from 'crypto';
import axios from 'axios';
import FormData from 'form-data';

jest.mock('../../src/modules/support-tickets/support-tickets.service', () => ({ supportTicketsService: {
  getRequesterTicketById: jest.fn(), createTicket: jest.fn(), updateRequesterStatus: jest.fn(),
} }));
jest.mock('../../src/modules/support-tickets/support-tickets.realtime', () => ({ supportTicketsRealtimeService: {} }));
jest.mock('../../src/common/middleware/auth.middleware', () => ({
  authenticate: (req: any, _res: any, next: any) => { req.user = { userId: 'owner', email: 'owner@example.test' }; next(); },
  loadEmployee: (_req: any, _res: any, next: any) => next(),
}));
jest.mock('../../src/common/middleware/permission.middleware', () => ({ requirePermission: () => (_req: any, _res: any, next: any) => next() }));

import router from '../../src/modules/support-tickets/support-tickets.routes';
import { supportTicketsService } from '../../src/modules/support-tickets/support-tickets.service';
const service = supportTicketsService as jest.Mocked<typeof supportTicketsService>;
const tenantId = `support-upload-test-${randomUUID()}`;
const directory = path.join(process.cwd(), 'uploads', tenantId);
const id = randomUUID();
let server: Server, base: string;

beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.context = { tenantId } as any; next(); });
  app.use('/support', router);
  app.use((error: any, _req: any, res: any, _next: any) => res.status(error.statusCode || 500).json({ message: error.message }));
  server = await new Promise<Server>(resolve => { const running = app.listen(0, '127.0.0.1', () => resolve(running)); });
  base = `http://127.0.0.1:${(server.address() as any).port}/support`;
});
afterAll(async () => {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  await fs.rm(directory, { recursive: true, force: true });
});
beforeEach(() => {
  jest.clearAllMocks();
  service.getRequesterTicketById.mockResolvedValue({ id } as any);
  service.updateRequesterStatus.mockImplementation(async (...args) => { args[7]?.(); return { id, pageUrl: args[6]?.pageUrl, attachments: args[6]?.attachments } as any; });
  service.createTicket.mockImplementation(async (...args) => { args[3]?.(); return { id, ...args[2] } as any; });
});
function multipart(fields: Record<string, string>, names = ['screenshot.png']) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  for (const name of names) form.append('files', Buffer.from('local-upload-fixture'), { filename: name, contentType: 'image/png' });
  return form;
}
async function send(route: string, form: FormData, method = 'PATCH') {
  return axios.request({ url: base + route, method, data: form, headers: form.getHeaders(), proxy: false, validateStatus: () => true });
}
async function expectFilesRemoved(prefix: string) {
  for (let i = 0; i < 20; i++) {
    if (!(await fs.readdir(directory).catch(() => [])).some(name => name.endsWith(prefix))) return;
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  throw new Error('Rejected upload was not removed');
}
it('accepts real multipart reopening files and forwards normalized URL with requester scope', async () => {
  const response = await send(`/${id}/status`, multipart({ status: 'OPEN', comment: 'Still broken', pageUrl: ' https://roofing.zodo.ca/users ' }));
  expect(response.status).toBe(200);
  expect(service.getRequesterTicketById).toHaveBeenCalledWith(id, tenantId, { userId: 'owner', email: 'owner@example.test' });
  const args = service.updateRequesterStatus.mock.calls[0];
  expect(args[6]).toMatchObject({ pageUrl: 'https://roofing.zodo.ca/users', attachments: [{ name: 'screenshot.png', type: 'image/png' }] });
  expect(await fs.readFile(path.join(directory, (args[6]!.attachments![0] as any).storedName), 'utf8')).toBe('local-upload-fixture');
});
it('accepts page URL and files on creation', async () => {
  const response = await send('/with-attachments', multipart({ subject: 'Test issue', description: 'A local support issue', pageUrl: 'https://roofing.zodo.ca/leads' }), 'POST');
  expect(response.status).toBe(201);
  expect(response.data.data).toMatchObject({ pageUrl: 'https://roofing.zodo.ca/leads', attachments: [{ name: 'screenshot.png' }] });
});
it('keeps JSON close requests working without file or URL', async () => {
  const response = await axios.patch(`${base}/${id}/status`, { status: 'CLOSED' }, { proxy: false });
  expect(response.status).toBe(200);
  expect(service.updateRequesterStatus.mock.calls[0][6]).toEqual({ pageUrl: undefined, attachments: [] });
});
it('cleans up files if page URL validation rejects the request', async () => {
  const response = await send(`/${id}/status`, multipart({ status: 'OPEN', comment: 'Issue', pageUrl: 'javascript:alert(1)' }, ['invalid-url.png']));
  expect(response.status).toBe(422);
  expect(service.updateRequesterStatus).not.toHaveBeenCalled();
  await expectFilesRemoved('invalid-url.png');
});
it('checks ownership before accepting uploads', async () => {
  service.getRequesterTicketById.mockRejectedValueOnce(Object.assign(new Error('Ticket not found'), { statusCode: 404 }));
  const response = await send(`/${id}/status`, multipart({ status: 'OPEN', comment: 'Issue' }, ['foreign.png']));
  expect(response.status).toBe(404);
  expect(service.updateRequesterStatus).not.toHaveBeenCalled();
  await expectFilesRemoved('foreign.png');
});
it('cleans up files if the status transition fails', async () => {
  service.updateRequesterStatus.mockRejectedValueOnce(Object.assign(new Error('Status changed'), { statusCode: 400 }));
  const response = await send(`/${id}/status`, multipart({ status: 'OPEN', comment: 'Issue' }, ['failed-transition.png']));
  expect(response.status).toBe(400);
  await expectFilesRemoved('failed-transition.png');
});
it.each([['script.html'], Array.from({ length: 11 }, (_, i) => `too-many-${i}.png`)])('rejects unsafe types or too many files %#', async (...names) => {
  const response = await send(`/${id}/status`, multipart({ status: 'OPEN', comment: 'Issue' }, names));
  expect(response.status).toBe(400);
  expect(service.updateRequesterStatus).not.toHaveBeenCalled();
});
