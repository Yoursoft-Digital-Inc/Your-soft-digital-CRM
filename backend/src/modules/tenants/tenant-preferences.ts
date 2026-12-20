import { prisma } from '../../config/database';
import { DEFAULT_NOTIFICATION_SETTINGS } from '../settings/settings.constants';

/**
 * One place that reads the workspace choices saved at onboarding and in
 * Settings -> Notifications, so the code paths they control actually follow them.
 */

export interface TenantWorkflowSettings {
    autoCreateClientFromWonLead: boolean;
    autoCreateProjectFromClient: boolean;
    requireInspectionBeforeEstimate: boolean;
}

export interface TenantNotificationPreferences {
    emailNotifications: boolean;
    pushNotifications: boolean;
    weeklyDigest: boolean;
}

const asRecord = (value: unknown): Record<string, unknown> =>
    value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

/** Onboarding toggles; a missing value means the onboarding default (on). */
export async function getTenantWorkflowSettings(tenantId: string): Promise<TenantWorkflowSettings> {
    const tenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { settings: true } });
    const settings = asRecord(tenant?.settings);
    const workflow = { ...asRecord(settings.automationSetup), ...asRecord(settings.workflowSettings) };
    return {
        autoCreateClientFromWonLead: workflow.autoCreateClientFromWonLead !== false,
        autoCreateProjectFromClient: workflow.autoCreateProjectFromClient !== false,
        requireInspectionBeforeEstimate: workflow.requireInspectionBeforeEstimate !== false,
    };
}

/** Workspace notification switches from Settings -> Notifications. */
export async function getTenantNotificationPreferences(tenantId: string): Promise<TenantNotificationPreferences> {
    const record = await prisma.tenantSettings.findUnique({
        where: { tenantId },
        select: { notificationSettings: true },
    });
    const raw = asRecord(record?.notificationSettings);
    return {
        emailNotifications: Boolean(raw.emailNotifications ?? raw.email ?? DEFAULT_NOTIFICATION_SETTINGS.emailNotifications),
        pushNotifications: Boolean(raw.pushNotifications ?? raw.push ?? DEFAULT_NOTIFICATION_SETTINGS.pushNotifications),
        weeklyDigest: Boolean(raw.weeklyDigest ?? raw.weekly ?? DEFAULT_NOTIFICATION_SETTINGS.weeklyDigest),
    };
}
