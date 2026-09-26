import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { prisma } from '../../config/database';
import { tenantMailerService } from '../../common/services/tenant-mailer.service';
import { sendError, sendSuccess } from '../../common/utils/responseFormatter';
import { websiteToken, websiteTokenHash } from './website-chat.service';

const router = Router();
const signup = z.object({ email: z.string().trim().email().max(254).transform(value => value.toLowerCase()), consent: z.literal(true), website: z.string().max(0).default('') });
const tokenInput = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/) });
router.use((_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
router.use(rateLimit({ windowMs: 3600000, limit: 15, standardHeaders: true, legacyHeaders: false }));
router.post('/', async (req, res, next) => {
  try {
    const parsed = signup.safeParse(req.body);
    if (!parsed.success) { sendError(res, 'Enter a valid email and agree to receive product updates.', 400); return; }
    const { email } = parsed.data;
    const existing = await prisma.updateSubscriber.findUnique({ where: { email } });
    const recentlySent = existing?.lastMailSentAt && existing.lastMailSentAt.getTime() > Date.now() - 300000;
    if ((!existing?.confirmedAt || existing.unsubscribedAt) && !recentlySent) {
      const token = websiteToken(), unsubscribe = websiteToken();
      const now = new Date();
      const data = { confirmHash: websiteTokenHash(token), confirmExpiresAt: new Date(Date.now() + 86400000), unsubscribeHash: websiteTokenHash(unsubscribe), consentAt: now, lastMailSentAt: now };
      await prisma.updateSubscriber.upsert({ where: { email }, create: { email, ...data }, update: data });
      const confirmUrl = `https://www.zodo.ca/whats-new/#confirm-updates=${token}`;
      const unsubscribeUrl = `https://www.zodo.ca/whats-new/#unsubscribe-updates=${unsubscribe}`;
      const delivery = await tenantMailerService.sendSignupEmail({ to: email, subject: 'Confirm your ZODO product updates subscription',
        text: `Confirm your subscription to ZODO product updates: ${confirmUrl}\nThis link expires in 24 hours. If you did not request this, ignore this email.\nCancel or unsubscribe: ${unsubscribeUrl}\nZODO / Yoursoft Digital Inc., Surrey, British Columbia, Canada. Contact: support@zodo.ca`,
        html: `<h2>ZODO product updates</h2><p><a href="${confirmUrl}">Confirm your subscription</a></p><p>This link expires in 24 hours. If you did not request this, ignore this email.</p><p><a href="${unsubscribeUrl}">Cancel or unsubscribe</a></p><p>ZODO / Yoursoft Digital Inc., Surrey, British Columbia, Canada. Contact: support@zodo.ca</p>` });
      if (!delivery.sent) {
        await prisma.updateSubscriber.updateMany({ where: { email, confirmHash: data.confirmHash }, data: { lastMailSentAt: null } });
        sendError(res, 'Confirmation email could not be sent. Please try again later.', 503); return;
      }
    }
    sendSuccess(res, null, 'If confirmation is needed, check your inbox for a link. Already confirmed subscriptions remain active.', 202);
  } catch (error) { next(error); }
});
router.post('/confirm', async (req, res, next) => {
  try {
    const parsed = tokenInput.safeParse(req.body);
    if (!parsed.success) { sendError(res, 'Invalid confirmation link.', 400); return; }
    const result = await prisma.updateSubscriber.updateMany({ where: { confirmHash: websiteTokenHash(parsed.data.token), confirmExpiresAt: { gt: new Date() } },
      data: { confirmedAt: new Date(), unsubscribedAt: null, confirmHash: null, confirmExpiresAt: null } });
    if (!result.count) { sendError(res, 'This confirmation link expired or was already used. Subscribe again if needed.', 400); return; }
    sendSuccess(res, null, 'Your subscription is confirmed.');
  } catch (error) { next(error); }
});
router.post('/unsubscribe', async (req, res, next) => {
  try {
    const parsed = tokenInput.safeParse(req.body);
    if (!parsed.success) { sendError(res, 'Invalid unsubscribe link.', 400); return; }
    await prisma.updateSubscriber.updateMany({ where: { unsubscribeHash: websiteTokenHash(parsed.data.token) }, data: { unsubscribedAt: new Date(), confirmHash: null, confirmExpiresAt: null } });
    sendSuccess(res, null, 'You will not receive product update emails.');
  } catch (error) { next(error); }
});
export default router;
