import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { sendSuccess, sendError } from '../../common/utils/responseFormatter';
import { websiteChatService } from './website-chat.service';
import { adminAuthService } from '../super-admin/admin-auth.service';

export const websiteChatPublic = Router();
export const websiteChatAdmin = Router();
const idSchema = z.string().uuid();
const tokenSchema = z.string().regex(/^[a-f0-9]{64}$/);
const messageSchema = z.object({ message: z.string().trim().min(1).max(2000), clientMessageId: z.string().uuid() });
const createSchema = messageSchema.extend({ name: z.string().trim().min(1).max(80), email: z.string().trim().email().max(254).optional(),
  site: z.enum(['zodo', 'roofing', 'sales']), pagePath: z.string().max(500).regex(/^\/(?!\/)[^?#]*$/), consent: z.literal(true), website: z.string().max(0).default('') });
const route = (fn: (req: Request, res: Response) => Promise<void>) => async (req: Request, res: Response, next: NextFunction) => {
  res.setHeader('Cache-Control', 'no-store');
  try { await fn(req, res); } catch (error) {
    if (error instanceof z.ZodError) { sendError(res, 'Please check the chat details.', 400, 'INVALID_CHAT_REQUEST'); return; }
    next(error);
  }
};
const visitorToken = (req: Request) => tokenSchema.parse(req.headers.authorization?.replace(/^Bearer /, ''));
// Use Express' configured proxy trust; never accept a caller-supplied IP key.
websiteChatPublic.use(rateLimit({ windowMs: 60000, limit: 80, standardHeaders: true, legacyHeaders: false }));
websiteChatPublic.get('/availability', route(async (_req, res) => { sendSuccess(res, await websiteChatService.availability()); }));
websiteChatPublic.post('/', rateLimit({ windowMs: 3600000, limit: 5, standardHeaders: true, legacyHeaders: false }), route(async (req, res) => {
  const data = createSchema.parse(req.body);
  sendSuccess(res, await websiteChatService.create(data), 'Conversation started', 201);
}));
websiteChatPublic.get('/:id', route(async (req, res) => { sendSuccess(res, await websiteChatService.getVisitor(idSchema.parse(req.params.id), visitorToken(req))); }));
websiteChatPublic.post('/:id/messages', rateLimit({ windowMs: 60000, limit: 20, standardHeaders: true, legacyHeaders: false }), route(async (req, res) => {
  const id = idSchema.parse(req.params.id); const token = visitorToken(req);
  await websiteChatService.addMessage(id, messageSchema.parse(req.body), { token });
  sendSuccess(res, await websiteChatService.getVisitor(id, token));
}));

// Mounted only after the existing admin JWT middleware, never tenant authentication.
websiteChatAdmin.use(async (req, res, next) => {
  try {
    const admin = await adminAuthService.getProfile(req.admin!.adminId);
    if (!admin.isActive || !['SUPER_ADMIN', 'MANAGER'].includes(admin.role)) { sendError(res, 'Active administrator access required.', 403); return; }
    next();
  } catch (error) { next(error); }
});
websiteChatAdmin.post('/presence', route(async (req, res) => {
  const { online } = z.object({ online: z.boolean() }).parse(req.body);
  await websiteChatService.heartbeat(req.admin!.adminId, online); sendSuccess(res, null);
}));
websiteChatAdmin.get('/', route(async (req, res) => {
  const query = z.object({ status: z.enum(['OPEN', 'CLOSED']).default('OPEN'), page: z.coerce.number().int().min(1).max(10000).default(1) }).parse(req.query);
  sendSuccess(res, await websiteChatService.list(query.status, query.page));
}));
websiteChatAdmin.get('/:id', route(async (req, res) => { sendSuccess(res, await websiteChatService.getAdmin(idSchema.parse(req.params.id))); }));
websiteChatAdmin.post('/:id/messages', route(async (req, res) => {
  const id = idSchema.parse(req.params.id);
  const admin = await adminAuthService.getProfile(req.admin!.adminId);
  await websiteChatService.addMessage(id, messageSchema.parse(req.body), { adminName: [admin.firstName, admin.lastName].filter(Boolean).join(' ') || 'ZODO Support' });
  await adminAuthService.logAction(req.admin!.adminId, 'WEBSITE_CHAT_REPLY', 'WebsiteConversation', id);
  sendSuccess(res, await websiteChatService.getAdmin(id));
}));
websiteChatAdmin.patch('/:id/status', route(async (req, res) => {
  const id = idSchema.parse(req.params.id); const { status } = z.object({ status: z.enum(['OPEN', 'CLOSED']) }).parse(req.body);
  await websiteChatService.setStatus(id, status);
  await adminAuthService.logAction(req.admin!.adminId, 'WEBSITE_CHAT_STATUS', 'WebsiteConversation', id, { status });
  sendSuccess(res, await websiteChatService.getAdmin(id));
}));
