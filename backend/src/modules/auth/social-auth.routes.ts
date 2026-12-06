import { Router } from 'express';
import { config } from '../../config';
import { rateLimiter } from '../../common/middleware/rateLimiter.middleware';
import { getRequestIp } from '../../common/utils/request-ip';
import { logger } from '../../common/utils/logger';
import { sendSuccess } from '../../common/utils/responseFormatter';
import { socialAuthService } from './social-auth.service';

const router = Router();
const socialLimiter = rateLimiter({ windowMs: 15 * 60 * 1000, max: 30 });

router.get('/providers', (_req, res) => {
  sendSuccess(res, socialAuthService.getProviderAvailability());
});

router.get('/:provider/start', socialLimiter, (req, res, next) => {
  try {
    if (!socialAuthService.isProvider(req.params.provider)) throw new Error('Unsupported social provider');
    res.redirect(302, socialAuthService.getAuthorizationUrl(req.params.provider));
  } catch (error) {
    next(error);
  }
});

const completeCallback = async (req: any, res: any) => {
  const provider = String(req.params.provider || '');
  try {
    if (!socialAuthService.isProvider(provider)) throw new Error('Unsupported social provider');
    const code = String(req.query.code || req.body?.code || '');
    const state = String(req.query.state || req.body?.state || '');
    if (!code || !state) throw new Error('Missing authorization response');
    const oneTimeCode = await socialAuthService.completeAuthorization(provider, code, state, {
      userAgent: req.headers['user-agent'],
      ipAddress: getRequestIp(req),
    });
    const callbackUrl = new URL('/auth/callback', config.frontend.url);
    callbackUrl.hash = new URLSearchParams({ code: oneTimeCode, provider }).toString();
    res.redirect(302, callbackUrl.toString());
  } catch (error: any) {
    logger.warn('Social authentication callback failed', { provider, error: error?.message });
    const loginUrl = new URL('/login', config.frontend.url);
    loginUrl.searchParams.set('socialError', error?.message || 'Social sign-in failed');
    res.redirect(302, loginUrl.toString());
  }
};

router.get('/:provider/callback', socialLimiter, completeCallback);
router.post('/:provider/callback', socialLimiter, completeCallback);

router.post('/exchange', socialLimiter, async (req, res, next) => {
  try {
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    const result = await socialAuthService.exchangeOneTimeCode(code);
    sendSuccess(res, result, 'Social login successful');
  } catch (error) {
    next(error);
  }
});

export default router;
