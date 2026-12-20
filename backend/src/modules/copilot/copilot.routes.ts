// src/modules/copilot/copilot.routes.ts
// ============================================================================
// COPILOT ROUTES — Context-Aware Hybrid AI Assistant
//
// POST   /copilot/ask      — Main copilot chat endpoint
// DELETE /copilot/history   — Clear session conversation history
//
// Protected by: authenticate + tenantContext + ai-assistant module enablement
// Context-specific data access is enforced by CopilotPermissionGuard.
// ============================================================================

import { Router } from 'express';
import { loadEmployee } from '../../common/middleware/auth.middleware';
import { loadDataAccess } from '../../common/middleware/data-access.middleware';
import { copilotController } from './copilot.controller';
import { requirePaidCopilotUsage } from './paid-provider-access';

const router = Router();

// ── Load employee for permission checks ─────────────────────────────────
router.use(loadEmployee);
// ── Same record visibility as the REST API (own/assigned/shared records) ─
router.use(loadDataAccess);

// ── Main copilot endpoint ───────────────────────────────────────────────
router.post('/ask',
    requirePaidCopilotUsage,
    copilotController.ask.bind(copilotController),
);

// ── Clear session history ───────────────────────────────────────────────
router.delete('/history',
    copilotController.clearHistory.bind(copilotController),
);

export default router;
