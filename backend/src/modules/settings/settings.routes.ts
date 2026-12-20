import { Router } from 'express';
import { authenticate, loadEmployee } from '../../common/middleware/auth.middleware';
import { requireAnyPermission, requirePermission } from '../../common/middleware/permission.middleware';
import { validate } from '../../common/middleware/validate.middleware';
import { PERMISSIONS } from '../../common/constants/permissions';
import { settingsController } from './settings.controller';
import { uploadCompanyLogo } from './settings-upload.middleware';
import { rateLimiter } from '../../common/middleware/rateLimiter.middleware';
import { twoStepService, twoStepSchema } from '../auth/two-step.service';
import { authService } from '../auth/auth.service';
import { sendSuccess } from '../../common/utils/responseFormatter';
import { getSecurityPolicy } from './security-policy';
import { BadRequestError } from '../../common/errors/HttpErrors';
import {
  sendTestEmailSchema,
  updateBillingSchema,
  updateCompanySchema,
  updateEmailTemplatesSchema,
  updateGeneralSchema,
  updateImapSettingsSchema,
  updateNotificationSettingsSchema,
  updateSecuritySettingsSchema,
  updateSettingsSchema,
  updateSmtpSettingsSchema,
} from './settings.validators';

const router = Router();

router.use(authenticate);
router.use(loadEmployee);

router.get('/', requirePermission(PERMISSIONS.SETTINGS_VIEW), settingsController.get.bind(settingsController));
router.put('/', requirePermission(PERMISSIONS.SETTINGS_UPDATE), validate(updateSettingsSchema), settingsController.update.bind(settingsController));

router.get('/general', requirePermission(PERMISSIONS.SETTINGS_VIEW), settingsController.getGeneral.bind(settingsController));
router.put('/general', requirePermission(PERMISSIONS.SETTINGS_UPDATE), validate(updateGeneralSchema), settingsController.updateGeneral.bind(settingsController));

router.get('/company/branding', settingsController.getCompanyBranding.bind(settingsController));
router.get('/company', requirePermission(PERMISSIONS.SETTINGS_VIEW), settingsController.getCompany.bind(settingsController));
router.put('/company', requirePermission(PERMISSIONS.SETTINGS_UPDATE), validate(updateCompanySchema), settingsController.updateCompany.bind(settingsController));
router.post('/company/logo', requirePermission(PERMISSIONS.SETTINGS_UPDATE), uploadCompanyLogo, settingsController.uploadCompanyLogo.bind(settingsController));

router.get('/billing', requirePermission(PERMISSIONS.SETTINGS_VIEW), settingsController.getBilling.bind(settingsController));
router.put('/billing', requirePermission(PERMISSIONS.SETTINGS_UPDATE), validate(updateBillingSchema), settingsController.updateBilling.bind(settingsController));
router.post('/billing/cancel', requirePermission(PERMISSIONS.SETTINGS_UPDATE), settingsController.cancelBilling.bind(settingsController));
router.post('/billing/reactivate', requirePermission(PERMISSIONS.SETTINGS_UPDATE), settingsController.reactivateBilling.bind(settingsController));
router.get('/invoices', requirePermission(PERMISSIONS.SETTINGS_VIEW), settingsController.getBillingInvoices.bind(settingsController));

router.get(
  '/email',
  requireAnyPermission([PERMISSIONS.SETTINGS_VIEW, PERMISSIONS.SETTINGS_MANAGE_INTEGRATIONS, PERMISSIONS.EMAILS_VIEW, PERMISSIONS.EMAILS_SEND]),
  settingsController.getEmail.bind(settingsController),
);
router.post(
  '/email/smtp',
  requireAnyPermission([PERMISSIONS.SETTINGS_MANAGE_INTEGRATIONS, PERMISSIONS.EMAILS_VIEW, PERMISSIONS.EMAILS_SEND]),
  validate(updateSmtpSettingsSchema),
  settingsController.updateSmtp.bind(settingsController),
);
router.post(
  '/email/imap',
  requireAnyPermission([PERMISSIONS.SETTINGS_MANAGE_INTEGRATIONS, PERMISSIONS.EMAILS_VIEW, PERMISSIONS.EMAILS_SEND]),
  validate(updateImapSettingsSchema),
  settingsController.updateImap.bind(settingsController),
);
router.put('/email/templates', requirePermission(PERMISSIONS.SETTINGS_MANAGE_INTEGRATIONS), validate(updateEmailTemplatesSchema), settingsController.updateTemplates.bind(settingsController));
router.post(
  '/email/test',
  requireAnyPermission([PERMISSIONS.SETTINGS_MANAGE_INTEGRATIONS, PERMISSIONS.EMAILS_VIEW, PERMISSIONS.EMAILS_SEND]),
  validate(sendTestEmailSchema),
  settingsController.sendTestEmail.bind(settingsController),
);

router.get('/notifications', requirePermission(PERMISSIONS.NOTIFICATIONS_VIEW), settingsController.getNotifications.bind(settingsController));
// Company-wide settings: notifications.manage alone (held by every Employee for their own inbox) is not enough.
router.put('/notifications', requirePermission(PERMISSIONS.SETTINGS_UPDATE), validate(updateNotificationSettingsSchema), settingsController.updateNotifications.bind(settingsController));

router.get('/security', requirePermission(PERMISSIONS.SETTINGS_VIEW), settingsController.getSecurity.bind(settingsController));
router.post('/security/two-step/start', requirePermission(PERMISSIONS.SETTINGS_UPDATE), rateLimiter({ windowMs: 15 * 60 * 1000, max: 5 }), async (req, res, next) => {
  try {
    if ((await getSecurityPolicy(req.user!.tenantId)).enforce2FA) throw new BadRequestError('Two-step verification is already active.');
    const user = req.employee!.user;
    if (!user || user.status !== 'ACTIVE' || user.id !== req.user!.userId || !req.user!.sessionId) throw new BadRequestError('An active account and session are required.');
    sendSuccess(res, await twoStepService.start(user, req.user!.tenantId, { purpose: 'activation', sessionId: req.user!.sessionId }));
  } catch (error) { next(error); }
});
router.post('/security/two-step/verify', requirePermission(PERMISSIONS.SETTINGS_UPDATE), rateLimiter({ windowMs: 15 * 60 * 1000, max: 15 }), validate(twoStepSchema), async (req, res, next) => {
  try {
    sendSuccess(res, await authService.verifyTwoStep(req.body.challengeId, req.body.code, {
      userAgent: req.headers['user-agent'], ipAddress: req.ip,
    }, { userId: req.user!.userId, tenantId: req.user!.tenantId, sessionId: req.user!.sessionId! }));
  } catch (error) { next(error); }
});
router.put('/security', requirePermission(PERMISSIONS.SETTINGS_UPDATE), validate(updateSecuritySettingsSchema), settingsController.updateSecurity.bind(settingsController));

export default router;
