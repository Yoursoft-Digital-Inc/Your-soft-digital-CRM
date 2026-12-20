// src/modules/copilot/copilot-permission.guard.ts
// ============================================================================
// COPILOT PERMISSION GUARD — Module-Level RBAC for AI Context Resolution
//
// Validates that the user has VIEW permission for the module they're
// requesting AI assistance on. This prevents the copilot from becoming
// a data-access bypass tool.
//
// Called BEFORE ContextResolverService so no entity data is fetched
// for unauthorized modules.
// ============================================================================

import { ForbiddenError } from '../../common/errors/HttpErrors';
import { ErrorCodes } from '../../common/errors/errorCodes';
import { PERMISSIONS } from '../../common/constants/permissions';
import type { TenantAIContext } from '../analytics/ai-context.dto';

// ── Module → Required Permission Mapping ────────────────────────────────

const MODULE_PERMISSION_MAP: Record<string, string> = {
    leads: PERMISSIONS.LEADS_VIEW,
    clients: PERMISSIONS.CLIENTS_VIEW,
    projects: PERMISSIONS.PROJECTS_VIEW,
    tasks: PERMISSIONS.TASKS_VIEW,
    finance: PERMISSIONS.INVOICES_VIEW,
    bookings: PERMISSIONS.BOOKINGS_VIEW,
    analytics: PERMISSIONS.ANALYTICS_VIEW,
    dashboard: PERMISSIONS.DASHBOARD_VIEW,
    hr: PERMISSIONS.EMPLOYEES_VIEW,
    communication: PERMISSIONS.EMAILS_VIEW,
    files: PERMISSIONS.FILES_VIEW,
    ecommerce: PERMISSIONS.PRODUCTS_VIEW,
    settings: PERMISSIONS.SETTINGS_VIEW,
};

// ── Guard ───────────────────────────────────────────────────────────────

class CopilotPermissionGuard {

    /**
     * Validate that the user has VIEW permission for the requested module.
     *
     * @param permissions - User's permission codes from req.permissions
     * @param module      - The copilot context module (e.g., 'leads', 'clients')
     *
     * If no specific permission is mapped (e.g., 'general' context),
     * the guard allows access and the response falls back to high-level
     * assistant behavior without forcing unrelated module permissions.
     */
    validateModuleAccess(permissions: string[], module?: string): void {
        if (!module) return; // No specific module → general context, allowed

        const requiredPermission = MODULE_PERMISSION_MAP[module];
        if (!requiredPermission) return; // Unknown module → no restriction

        if (!permissions.includes(requiredPermission)) {
            throw new ForbiddenError(
                `You do not have permission to access ${module} data via AI Copilot. Required: ${requiredPermission}`,
                ErrorCodes.AUTHZ_INSUFFICIENT_PERMISSIONS,
            );
        }
    }

    /** Copilot entity search modules a user may look up records in. */
    allowedSearchModules(permissions: string[], modules: string[]): string[] {
        return modules.filter((module) => {
            const required = MODULE_PERMISSION_MAP[module];
            return !required || permissions.includes(required);
        });
    }

    /**
     * Company-wide figures are only shown to people allowed to see that area.
     * Sections the user may not see are emptied (numbers become 0, lists become empty).
     */
    redactContext(context: TenantAIContext, permissions: string[]): TenantAIContext {
        const has = (...codes: string[]) => codes.some((code) => permissions.includes(code));
        const copy: TenantAIContext = { ...context };
        const canSeeMoney = has(PERMISSIONS.INVOICES_VIEW, PERMISSIONS.ANALYTICS_VIEW);
        if (!canSeeMoney) {
            copy.revenue = emptied(context.revenue);
            copy.expenses = emptied(context.expenses);
        }
        if (!has(PERMISSIONS.LEADS_VIEW)) copy.pipeline = emptied(context.pipeline);
        if (!has(PERMISSIONS.CLIENTS_VIEW)) copy.clients = emptied(context.clients);
        if (!has(PERMISSIONS.PROJECTS_VIEW)) copy.projects = emptied(context.projects);
        if (!has(PERMISSIONS.BOOKINGS_VIEW)) copy.bookings = emptied(context.bookings);
        if (!has(PERMISSIONS.TASKS_VIEW)) copy.tasks = emptied(context.tasks);
        if (!has(PERMISSIONS.ANALYTICS_VIEW)) {
            copy.growthIndicators = emptied(context.growthIndicators);
            copy.insights = [];
        }
        return copy;
    }

    /** A plain refusal when someone asks about figures they are not allowed to see, otherwise null. */
    deniedTopicAnswer(message: string, permissions: string[]): string | null {
        const lower = message.toLowerCase();
        const has = (...codes: string[]) => codes.some((code) => permissions.includes(code));
        if (/\b(revenue|sales|income|profit|earnings|outstanding|expenses?|invoice[sd]?|cash ?flow)\b/.test(lower)
            && !has(PERMISSIONS.INVOICES_VIEW, PERMISSIONS.ANALYTICS_VIEW)) {
            return 'Your role does not have access to revenue or invoice figures, so I cannot share them.';
        }
        if (/\b(pipeline|conversion rate|close rate|leads?)\b/.test(lower) && !has(PERMISSIONS.LEADS_VIEW)) {
            return 'Your role does not have access to leads or the sales pipeline, so I cannot share that.';
        }
        return null;
    }
}

/** Same shape, with every number set to 0 and every list emptied. */
function emptied<T>(value: T): T {
    if (typeof value === 'number') return 0 as unknown as T;
    if (Array.isArray(value)) return [] as unknown as T;
    if (value && typeof value === 'object') {
        return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, emptied(v)])) as T;
    }
    return value;
}

export const copilotPermissionGuard = new CopilotPermissionGuard();
