import { Router } from 'express';
import { z } from 'zod';
import { rateLimiter } from '../../common/middleware/rateLimiter.middleware';
import { tenantMailerService } from '../../common/services/tenant-mailer.service';
import { logger } from '../../common/utils/logger';
import { sendError, sendSuccess } from '../../common/utils/responseFormatter';

const router = Router();

const contactSchema = z.object({
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().max(40).optional().default(''),
  company: z.string().trim().max(160).optional().default(''),
  topic: z.enum(['sales', 'support', 'partnership', 'careers', 'other']),
  message: z.string().trim().min(5).max(500),
  consent: z.union([z.literal('on'), z.literal('true'), z.literal(true)]),
  website: z.string().max(0).optional().default(''),
});

const escapeHtml = (value: string): string => value
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#039;');

router.post(
  '/contact',
  rateLimiter({ windowMs: 60 * 60 * 1000, max: 5 }),
  async (req, res, next) => {
    try {
    // Bots commonly fill this off-screen field. Return the normal response so
    // the field cannot be used to probe the anti-spam rule.
    if (typeof req.body?.website === 'string' && req.body.website.trim()) {
      sendSuccess(res, null, 'Thanks. Our team will contact you shortly.', 202);
      return;
    }

    const parsed = contactSchema.safeParse(req.body);
    if (!parsed.success) {
      const errors = Object.entries(parsed.error.flatten().fieldErrors).map(([field, messages]) => ({ field, messages }));
      sendError(res, 'Please review the highlighted contact form fields.', 400, 'INVALID_CONTACT_REQUEST', errors);
      return;
    }

    const input = parsed.data;
    const delivery = await tenantMailerService.sendSignupEmail({
      to: 'support@zodo.ca',
      subject: `Website contact: ${input.topic} - ${input.firstName} ${input.lastName}`,
      text: [
        `Name: ${input.firstName} ${input.lastName}`,
        `Email: ${input.email}`,
        `Phone: ${input.phone || 'Not provided'}`,
        `Company: ${input.company || 'Not provided'}`,
        `Topic: ${input.topic}`,
        '',
        input.message,
      ].join('\n'),
      html: `
        <h2>New ZODO website contact</h2>
        <p><strong>Name:</strong> ${escapeHtml(`${input.firstName} ${input.lastName}`)}</p>
        <p><strong>Email:</strong> ${escapeHtml(input.email)}</p>
        <p><strong>Phone:</strong> ${escapeHtml(input.phone || 'Not provided')}</p>
        <p><strong>Company:</strong> ${escapeHtml(input.company || 'Not provided')}</p>
        <p><strong>Topic:</strong> ${escapeHtml(input.topic)}</p>
        <hr>
        <p>${escapeHtml(input.message).replace(/\n/g, '<br>')}</p>
      `,
    });

    if (!delivery.sent) {
      logger.error('Public contact message could not be delivered', { error: delivery.error });
      sendError(res, 'Contact delivery is temporarily unavailable. Please email support@zodo.ca.', 503, 'CONTACT_DELIVERY_UNAVAILABLE');
      return;
    }

      sendSuccess(res, null, 'Thanks. Our team will contact you shortly.', 202);
    } catch (error) {
      next(error);
    }
  },
);

export default router;
