import { Router } from 'express';
import { rateLimiter } from '../../common/middleware/rateLimiter.middleware';
import { sendCreated, sendError, sendSuccess } from '../../common/utils/responseFormatter';
import { demoRequestService } from './demo-request.service';
import { demoSmsService } from './demo-sms.service';
import { demoWhatsAppService } from './demo-whatsapp.service';
import { requireTwilioSignature } from './twilio-webhook.middleware';
import {
  createDemoRequestSchema,
  demoRequestTokenSchema,
  scheduleDemoRequestSchema,
} from './demo-request.validators';

const router = Router();

const validationErrors = (error: { flatten: () => { fieldErrors: Record<string, string[] | undefined> } }) =>
  Object.entries(error.flatten().fieldErrors).map(([field, messages]) => ({ field, messages }));

router.post(
  '/twilio/whatsapp/status',
  rateLimiter({ windowMs: 60 * 1000, max: 600 }),
  requireTwilioSignature,
  async (req, res, next) => {
    try {
      await demoWhatsAppService.recordStatus(req.body);
      res.sendStatus(204);
    } catch (error) {
      next(error);
    }
  },
);

router.post(
  '/twilio/whatsapp/inbound',
  rateLimiter({ windowMs: 60 * 1000, max: 300 }),
  requireTwilioSignature,
  async (req, res, next) => {
    try {
      await demoWhatsAppService.recordInbound(req.body);
      res.status(200).type('text/xml').send('<?xml version="1.0" encoding="UTF-8"?><Response></Response>');
    } catch (error) {
      next(error);
    }
  },
);

router.post(
  '/twilio/messages/status',
  rateLimiter({ windowMs: 60 * 1000, max: 600 }),
  requireTwilioSignature,
  async (req, res, next) => {
    try {
      await demoSmsService.recordStatus(req.body);
      res.sendStatus(204);
    } catch (error) {
      next(error);
    }
  },
);

router.post(
  '/twilio/messages/inbound',
  rateLimiter({ windowMs: 60 * 1000, max: 300 }),
  requireTwilioSignature,
  async (req, res, next) => {
    try {
      await demoSmsService.recordInbound(req.body);
      res.status(200).type('text/xml').send('<?xml version="1.0" encoding="UTF-8"?><Response></Response>');
    } catch (error) {
      next(error);
    }
  },
);

router.get(
  '/demo-requests/availability',
  rateLimiter({ windowMs: 60 * 1000, max: 60 }),
  async (_req, res, next) => {
    try {
      sendSuccess(res, await demoRequestService.getAvailability());
    } catch (error) {
      next(error);
    }
  },
);

router.post(
  '/demo-requests',
  rateLimiter({ windowMs: 60 * 60 * 1000, max: 5 }),
  async (req, res, next) => {
    try {
      // Return the normal response for honeypot submissions without storing data.
      if (typeof req.body?.website === 'string' && req.body.website.trim()) {
        sendSuccess(res, null, 'Your demo request has been received.', 202);
        return;
      }

      const parsed = createDemoRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        sendError(
          res,
          'Please review the highlighted demo request fields.',
          400,
          'INVALID_DEMO_REQUEST',
          validationErrors(parsed.error),
        );
        return;
      }

      sendCreated(
        res,
        await demoRequestService.create(parsed.data),
        'Your details are saved. Choose a meeting time to complete your booking.',
      );
    } catch (error) {
      next(error);
    }
  },
);

router.get(
  '/demo-requests/:token',
  rateLimiter({ windowMs: 60 * 1000, max: 30 }),
  async (req, res, next) => {
    try {
      const parsedToken = demoRequestTokenSchema.safeParse(req.params.token);
      if (!parsedToken.success) {
        sendError(res, 'This demo scheduling link is invalid or has expired.', 404, 'DEMO_REQUEST_NOT_FOUND');
        return;
      }
      sendSuccess(res, await demoRequestService.getByToken(parsedToken.data));
    } catch (error) {
      next(error);
    }
  },
);

router.post(
  '/demo-requests/:token/schedule',
  rateLimiter({ windowMs: 60 * 60 * 1000, max: 10 }),
  async (req, res, next) => {
    try {
      const parsedToken = demoRequestTokenSchema.safeParse(req.params.token);
      const parsedBody = scheduleDemoRequestSchema.safeParse(req.body);
      if (!parsedToken.success || !parsedBody.success) {
        sendError(
          res,
          'Please choose a valid available meeting time.',
          400,
          'INVALID_DEMO_SCHEDULE',
          parsedBody.success ? undefined : validationErrors(parsedBody.error),
        );
        return;
      }

      sendSuccess(
        res,
        await demoRequestService.schedule(parsedToken.data, parsedBody.data),
        'Your ZODO demo is booked.',
      );
    } catch (error) {
      next(error);
    }
  },
);

router.get(
  '/demo-requests/:token/calendar',
  rateLimiter({ windowMs: 60 * 1000, max: 30 }),
  async (req, res, next) => {
    try {
      const parsedToken = demoRequestTokenSchema.safeParse(req.params.token);
      if (!parsedToken.success) {
        sendError(res, 'This demo scheduling link is invalid or has expired.', 404, 'DEMO_REQUEST_NOT_FOUND');
        return;
      }

      const calendar = await demoRequestService.calendar(parsedToken.data);
      res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${calendar.filename}"`);
      res.status(200).send(calendar.content);
    } catch (error) {
      next(error);
    }
  },
);

export default router;
