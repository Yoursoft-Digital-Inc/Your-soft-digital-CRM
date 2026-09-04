import { NextFunction, Request, Response } from 'express';
import twilio from 'twilio';
import { config } from '../../config';
import { logger } from '../../common/utils/logger';

export const buildTwilioWebhookUrl = (req: Pick<Request, 'originalUrl'>): string =>
  new URL(req.originalUrl, `${config.demo.apiUrl}/`).toString();

export const isValidTwilioWebhook = (
  signature: string,
  url: string,
  body: Record<string, unknown>,
  authToken = config.twilio.authToken,
): boolean => Boolean(
  authToken
  && signature
  && twilio.validateRequest(authToken, signature, url, body),
);

export const requireTwilioSignature = (req: Request, res: Response, next: NextFunction): void => {
  if (!config.twilio.authToken) {
    logger.error('[TwilioWebhook] Auth token is unavailable; callback rejected');
    res.status(503).json({ success: false, message: 'Messaging callback is unavailable.' });
    return;
  }

  const signature = req.get('X-Twilio-Signature') || '';
  const url = buildTwilioWebhookUrl(req);
  if (!isValidTwilioWebhook(signature, url, req.body as Record<string, unknown>)) {
    logger.warn('[TwilioWebhook] Rejected callback with an invalid signature', {
      path: req.originalUrl,
    });
    res.status(403).json({ success: false, message: 'Invalid Twilio signature.' });
    return;
  }

  next();
};
