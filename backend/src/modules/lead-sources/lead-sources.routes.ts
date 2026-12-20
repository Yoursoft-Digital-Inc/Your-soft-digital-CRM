import { Router } from 'express';
import { leadSourcesController } from './lead-sources.controller';
import { validate } from '../../common/middleware/validate.middleware';
import { authenticate, loadEmployee } from '../../common/middleware/auth.middleware';
import { requirePermission, requireAnyPermission } from '../../common/middleware/permission.middleware';
import { PERMISSIONS } from '../../common/constants/permissions';
import {
  createLeadSourceSchema,
  updateLeadSourceSchema,
  leadSourceQuerySchema,
  leadSourceIdSchema,
  leadSourceLogQuerySchema,
} from './lead-sources.validators';

const router = Router();

// Every lead-source route needs a signed-in employee and a matching permission.
// Reading the list is also open to anyone who can work with leads, so lead forms can show it.
router.use(authenticate);
router.use(loadEmployee);
const canRead = requireAnyPermission([PERMISSIONS.LEAD_SOURCES_VIEW, PERMISSIONS.LEADS_VIEW]);
const canViewDetails = requirePermission(PERMISSIONS.LEAD_SOURCES_VIEW);
const canCreate = requirePermission(PERMISSIONS.LEAD_SOURCES_CREATE);
const canUpdate = requirePermission(PERMISSIONS.LEAD_SOURCES_UPDATE);
const canDelete = requirePermission(PERMISSIONS.LEAD_SOURCES_DELETE);

// ── Static lists (must be before /:id routes) ──────────────────────
/**
 * GET /lead-sources/types
 * Get available source types for the "Add Source" wizard
 */
router.get(
  '/types',
  canRead,
  leadSourcesController.getTypes.bind(leadSourcesController)
);

/**
 * GET /lead-sources/active
 * Get all active lead sources (for dropdowns)
 */
router.get(
  '/active',
  canRead,
  leadSourcesController.getActive.bind(leadSourcesController)
);

/**
 * GET /lead-sources/statistics
 * Get per-source statistics
 */
router.get(
  '/statistics',
  canViewDetails,
  leadSourcesController.getStatistics.bind(leadSourcesController)
);

/**
 * GET /lead-sources/stats/summary
 * Get summary stats across all sources
 */
router.get(
  '/stats/summary',
  canViewDetails,
  leadSourcesController.getStatsSummary.bind(leadSourcesController)
);

// ── CRUD ────────────────────────────────────────────────────────────
/**
 * GET /lead-sources
 * List sources with pagination, search, and filters
 */
router.get(
  '/',
  canRead,
  validate(leadSourceQuerySchema),
  leadSourcesController.getMany.bind(leadSourcesController)
);

/**
 * POST /lead-sources
 * Create a new lead source
 */
router.post(
  '/',
  canCreate,
  validate(createLeadSourceSchema),
  leadSourcesController.create.bind(leadSourcesController)
);

/**
 * GET /lead-sources/:id
 * Get lead source details
 */
router.get(
  '/:id',
  canViewDetails,
  validate(leadSourceIdSchema),
  leadSourcesController.getById.bind(leadSourcesController)
);

/**
 * PUT /lead-sources/:id
 * Update a lead source
 */
router.put(
  '/:id',
  canUpdate,
  validate(leadSourceIdSchema),
  validate(updateLeadSourceSchema),
  leadSourcesController.update.bind(leadSourcesController)
);

/**
 * DELETE /lead-sources/:id
 * Delete a lead source
 */
router.delete(
  '/:id',
  canDelete,
  validate(leadSourceIdSchema),
  leadSourcesController.delete.bind(leadSourcesController)
);

// ── Actions ─────────────────────────────────────────────────────────
/**
 * POST /lead-sources/:id/pause
 * Pause a lead source
 */
router.post(
  '/:id/pause',
  canUpdate,
  validate(leadSourceIdSchema),
  leadSourcesController.pause.bind(leadSourcesController)
);

/**
 * POST /lead-sources/:id/resume
 * Resume a lead source
 */
router.post(
  '/:id/resume',
  canUpdate,
  validate(leadSourceIdSchema),
  leadSourcesController.resume.bind(leadSourcesController)
);

/**
 * POST /lead-sources/:id/test
 * Test connection
 */
router.post(
  '/:id/test',
  canUpdate,
  validate(leadSourceIdSchema),
  leadSourcesController.testConnection.bind(leadSourcesController)
);

// ── Webhook Management ──────────────────────────────────────────────
/**
 * POST /lead-sources/:id/webhook/regenerate
 * Regenerate webhook secret
 */
router.post(
  '/:id/webhook/regenerate',
  canUpdate,
  validate(leadSourceIdSchema),
  leadSourcesController.regenerateWebhookSecret.bind(leadSourcesController)
);

// ── Logs ────────────────────────────────────────────────────────────
/**
 * GET /lead-sources/:id/logs
 * Get webhook/event logs
 */
router.get(
  '/:id/logs',
  canViewDetails,
  validate(leadSourceIdSchema),
  validate(leadSourceLogQuerySchema),
  leadSourcesController.getLogs.bind(leadSourcesController)
);

export default router;
