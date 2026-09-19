import { z } from 'zod';
import {
    ONBOARDING_AI_BUSINESS_TYPES,
    ONBOARDING_ANALYTICS_METRICS,
    ONBOARDING_MODULE_IDS,
    ONBOARDING_PROJECT_STATUSES,
    ONBOARDING_TASK_STATUSES,
    ONBOARDING_TEAM_ROLES,
} from './tenant-onboarding.config';

export const createTenantSchema = z.object({
    body: z.object({
        name: z.string().min(1).max(255),
        slug: z.string().min(1).max(100).regex(/^[a-z0-9-]+$/),
        domain: z.string().max(255).optional().nullable(),
        plan: z.enum(['FREE', 'STARTER', 'PROFESSIONAL', 'ENTERPRISE']).default('FREE'),
        settings: z.record(z.unknown()).optional(),
    }),
});

export const updateTenantSchema = z.object({
    body: z.object({
        name: z.string().min(1).max(255).optional(),
        domain: z.string().max(255).optional().nullable(),
        plan: z.enum(['FREE', 'STARTER', 'PROFESSIONAL', 'ENTERPRISE']).optional(),
        settings: z.record(z.unknown()).optional(),
        isActive: z.boolean().optional(),
    }),
});

export const tenantQuerySchema = z.object({
    query: z.object({
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(20),
        search: z.string().optional(),
        plan: z.enum(['FREE', 'STARTER', 'PROFESSIONAL', 'ENTERPRISE']).optional(),
        isActive: z.coerce.boolean().optional(),
        sortBy: z.enum(['name', 'createdAt', 'plan']).default('createdAt'),
        sortOrder: z.enum(['asc', 'desc']).default('desc'),
    }),
});

export const tenantIdSchema = z.object({
    params: z.object({ id: z.string().uuid() }),
});

const onboardingModuleSchema = z.enum(
    ONBOARDING_MODULE_IDS as [typeof ONBOARDING_MODULE_IDS[number], ...typeof ONBOARDING_MODULE_IDS[number][]]
);

const onboardingTeamInviteSchema = z.object({
    email: z.string().email(),
    role: z.enum(ONBOARDING_TEAM_ROLES),
});

const companyProfileSchema = z.object({
    companyName: z.string().trim().max(255).optional().or(z.literal('')),
    domain: z.string().trim().max(255).optional().or(z.literal('')),
    email: z.string().trim().email().optional().or(z.literal('')),
    phone: z.string().trim().max(50).optional().or(z.literal('')),
    address: z.string().trim().max(500).optional().or(z.literal('')),
    taxId: z.string().trim().max(100).optional().or(z.literal('')),
});

const businessProfileSchema = z.object({
    services: z.array(z.string().trim().min(1).max(80)).default([]),
    serviceArea: z.string().trim().max(255).optional().or(z.literal('')),
    primaryRoofMaterial: z.string().trim().max(120).optional().or(z.literal('')),
    averageJobDays: z.coerce.number().int().min(1).max(30).default(5),
    emergencyJobs: z.boolean().default(false),
});

const workflowSettingsSchema = z.object({
    autoCreateClientFromWonLead: z.boolean().default(true),
    autoCreateProjectFromClient: z.boolean().default(true),
    requireInspectionBeforeEstimate: z.boolean().default(true),
    defaultProjectPipeline: z.literal('roofing_repair_replacement').default('roofing_repair_replacement'),
});

const invoiceSettingsSchema = z.object({
    taxCountry: z.string().trim().toUpperCase().regex(/^([A-Z]{2})?$/).optional(),
    taxRegion: z.string().trim().max(100).optional(),
    hstRate: z.coerce.number().min(0).max(100).default(0),
    invoicePrefix: z.string().trim().min(1).max(20).default('INV-'),
    paymentTermsDays: z.coerce.number().int().min(0).max(120).default(14),
    defaultDepositPercent: z.coerce.number().min(0).max(100).default(30),
    gstRate: z.coerce.number().min(0).max(100).default(0),
    pstRate: z.coerce.number().min(0).max(100).default(0),
    enablePst: z.boolean().default(true),
}).refine((invoice) => !invoice.hstRate || (!invoice.gstRate && (!invoice.enablePst || !invoice.pstRate)), {
    message: 'HST cannot be combined with GST or enabled PST',
    path: ['hstRate'],
}).refine((invoice) => invoice.taxCountry !== 'CA' || !invoice.taxRegion ||
    ['AB', 'BC', 'MB', 'NB', 'NL', 'NS', 'NT', 'NU', 'ON', 'PE', 'QC', 'SK', 'YT'].includes(invoice.taxRegion), {
    message: 'Choose a valid Canadian province or territory',
    path: ['taxRegion'],
});

const jobTemplateSchema = z.object({
    name: z.string().trim().min(1).max(120),
    jobType: z.string().trim().min(1).max(80),
    defaultTimeline: z.coerce.number().int().min(1).max(30).default(5),
    crewSize: z.coerce.number().int().min(1).max(20).default(4),
    tasks: z.array(z.object({
        title: z.string().trim().min(1).max(160),
        offsetDays: z.coerce.number().int().min(0).max(30).default(0),
        estimatedMinutes: z.coerce.number().int().min(0).max(1440).optional(),
    })).default([]),
});

const projectSettingsSchema = z.object({
    defaultProjectStatus: z.enum(ONBOARDING_PROJECT_STATUSES),
    taskStatuses: z.array(z.enum(ONBOARDING_TASK_STATUSES)).default([]),
});

const aiSettingsSchema = z.object({
    businessType: z.enum(ONBOARDING_AI_BUSINESS_TYPES),
    materialType: z.string().trim().max(120).optional(),
    costingMethod: z.string().trim().max(120).optional(),
});

const analyticsSettingsSchema = z.object({
    metrics: z.array(z.enum(ONBOARDING_ANALYTICS_METRICS)).min(1),
});

export const tenantOnboardingSchema = z.object({
    body: z.object({
        modules: z.array(onboardingModuleSchema).min(1),
        settings: z.object({
            currency: z.enum(['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'INR', 'JPY', 'CNY']),
            timezone: z.string().trim().min(1).max(100).refine((value) => {
                try { new Intl.DateTimeFormat('en', { timeZone: value }); return true; }
                catch { return false; }
            }, 'Choose a valid timezone'),
            dateFormat: z.enum(['MM/DD/YYYY', 'DD/MM/YYYY', 'YYYY-MM-DD']),
        }),
        companyProfile: companyProfileSchema.optional(),
        businessProfile: businessProfileSchema.optional(),
        workflowSettings: workflowSettingsSchema.optional(),
        invoiceSettings: invoiceSettingsSchema.optional(),
        teamInvites: z.array(onboardingTeamInviteSchema).default([]),
        jobTemplates: z.array(jobTemplateSchema).max(8).default([]),
        projectSettings: projectSettingsSchema.optional(),
        aiSettings: aiSettingsSchema.optional(),
        analyticsSettings: analyticsSettingsSchema.optional(),
    }),
});
