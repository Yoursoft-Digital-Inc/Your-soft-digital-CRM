import type { Prisma } from '@prisma/client';
import { tenantsRepository } from './tenants.repository';
import {
    CreateTenantDto,
    UpdateTenantDto,
    TenantQueryDto,
    TenantOnboardingDto,
    TenantOnboardingResponseDto,
    toTenantResponseDto,
} from './tenants.dto';
import { NotFoundError, BadRequestError } from '../../common/errors/HttpErrors';
import { ErrorCodes } from '../../common/errors/errorCodes';
import { normalizeBusinessType } from './business-type';
import { prisma } from '../../config/database';
import {
    DEFAULT_ANALYTICS_SELECTION,
    DEFAULT_LEAD_STAGES,
    DEFAULT_PLAN_MODULE_SELECTION,
    DEFAULT_PROJECT_COLUMNS,
    DEFAULT_PROJECT_TASK_SELECTION,
    DEFAULT_TASK_STATUS_CONFIG,
    ONBOARDING_AI_BUSINESS_TYPES,
    ONBOARDING_ANALYTICS_METRICS,
    ONBOARDING_MODULE_GROUPS,
    ONBOARDING_PROJECT_STATUSES,
    ONBOARDING_TASK_STATUSES,
    ONBOARDING_TEAM_ROLES,
    type OnboardingAiBusinessType,
    type OnboardingAnalyticsMetric,
    type OnboardingModuleId,
    type OnboardingTaskStatus,
    type OnboardingTeamRole,
    getAllowedOnboardingModules,
    resolveTenantOnboardingAccess,
} from './tenant-onboarding.config';
import { normalizeSignupPlan, type SignupPlan } from '../auth/signup-access';
import { usersService } from '../users/users.service';

type TenantRecord = Prisma.TenantGetPayload<{
    include: {
        tenantSettings: true;
        subscription: true;
    };
}>;

function asRecord(value: unknown): Record<string, any> {
    return value && typeof value === 'object' && !Array.isArray(value)
        ? value as Record<string, any>
        : {};
}

function normalizeStringArray(value: unknown): string[] {
    if (!Array.isArray(value)) {
        return [];
    }

    return Array.from(
        new Set(
            value
                .map((item) => String(item).trim())
                .filter(Boolean)
        )
    );
}

function isEnumValue<T extends readonly string[]>(allowed: T, value: unknown): value is T[number] {
    return typeof value === 'string' && allowed.includes(value as T[number]);
}

export class TenantsService {
    async create(data: CreateTenantDto) {
        const existing = await tenantsRepository.findBySlug(data.slug);
        if (existing) throw new BadRequestError('Tenant slug already exists', ErrorCodes.RESOURCE_ALREADY_EXISTS);
        const tenant = await tenantsRepository.create(data);
        return toTenantResponseDto(tenant);
    }

    async getById(id: string) {
        const tenant = await tenantsRepository.findById(id);
        if (!tenant) throw new NotFoundError('Tenant not found', ErrorCodes.RESOURCE_NOT_FOUND);
        return toTenantResponseDto(tenant);
    }

    async getMany(query: TenantQueryDto) {
        const { data, total } = await tenantsRepository.findMany(query);
        const page = query.page || 1, limit = query.limit || 20;
        return {
            data: data.map(toTenantResponseDto),
            meta: { page, limit, total, totalPages: Math.ceil(total / limit), hasNextPage: page < Math.ceil(total / limit), hasPrevPage: page > 1 },
        };
    }

    async update(id: string, data: UpdateTenantDto) {
        const existing = await tenantsRepository.findById(id);
        if (!existing) throw new NotFoundError('Tenant not found', ErrorCodes.RESOURCE_NOT_FOUND);
        const tenant = await tenantsRepository.update(id, data);
        return toTenantResponseDto(tenant);
    }

    async delete(id: string) {
        const existing = await tenantsRepository.findById(id);
        if (!existing) throw new NotFoundError('Tenant not found', ErrorCodes.RESOURCE_NOT_FOUND);
        await tenantsRepository.delete(id);
    }

    /**
     * Update the tenant's businessType in settings JSON.
     * Input is normalized to a valid BusinessType enum value.
     * Unknown values fall back to 'general'.
     */
    async updateBusinessType(tenantId: string, rawBusinessType: string): Promise<{ businessType: string }> {
        const tenant = await tenantsRepository.findById(tenantId);
        if (!tenant) throw new NotFoundError('Tenant not found', ErrorCodes.RESOURCE_NOT_FOUND);

        const businessType = normalizeBusinessType(rawBusinessType);
        const existingSettings = (tenant.settings as Record<string, any>) || {};

        await prisma.tenant.update({
            where: { id: tenantId },
            data: {
                settings: {
                    ...existingSettings,
                    businessType,
                },
            },
        });

        return { businessType };
    }

    async getOnboarding(tenantId: string): Promise<TenantOnboardingResponseDto> {
        const tenant = await prisma.tenant.findUnique({
            where: { id: tenantId },
            include: { tenantSettings: true, subscription: true },
        });

        if (!tenant) {
            throw new NotFoundError('Tenant not found', ErrorCodes.RESOURCE_NOT_FOUND);
        }

        return this.buildOnboardingResponse(tenant);
    }

    async completeOnboarding(tenantId: string, data: TenantOnboardingDto): Promise<TenantOnboardingResponseDto> {
        const tenant = await prisma.tenant.findUnique({
            where: { id: tenantId },
            include: { tenantSettings: true, subscription: true },
        });

        if (!tenant) {
            throw new NotFoundError('Tenant not found', ErrorCodes.RESOURCE_NOT_FOUND);
        }

        const plan = this.getTenantPlan(tenant);
        const access = resolveTenantOnboardingAccess(plan, data.modules);
        const existingSettings = asRecord(tenant.settings);
        const teamInvites = this.normalizeTeamInvites(data.teamInvites);
        const companyProfile = this.normalizeCompanyProfile(data.companyProfile, tenant.name);
        const businessProfile = this.normalizeBusinessProfile(data.businessProfile);
        const workflowSettings = this.normalizeWorkflowSettings(data.workflowSettings);
        const invoiceSettings = this.normalizeInvoiceSettings(data.invoiceSettings);
        const jobTemplates = this.normalizeJobTemplates(data.jobTemplates);
        const projectSettings = this.normalizeProjectSettings(data.projectSettings);
        const aiSettings = this.normalizeAiSettings(data.aiSettings);
        const analyticsSettings = this.normalizeAnalyticsSettings(data.analyticsSettings);
        const completedAt = new Date().toISOString();

        const mergedSettings: Record<string, unknown> = {
            ...existingSettings,
            plan,
            modules: access.selectedModuleIds,
            enabledModules: access.enabledModules,
            uiFeatures: access.enabledFeatures,
            availableModules: access.availableModules,
            availableFeatures: access.availableFeatures,
            companyProfile,
            businessProfile,
            workflowSettings,
            invoiceSettings,
            jobTemplates,
            teamInvites,
            onboardingCompleted: true,
            pipelineSettings: {
                leadStages: DEFAULT_LEAD_STAGES,
                projectPipeline: workflowSettings.defaultProjectPipeline,
            },
            automationSetup: {
                ready: true,
                initializedAt: completedAt,
                leadStages: DEFAULT_LEAD_STAGES,
                autoCreateClientFromWonLead: workflowSettings.autoCreateClientFromWonLead,
                autoCreateProjectFromClient: workflowSettings.autoCreateProjectFromClient,
                requireInspectionBeforeEstimate: workflowSettings.requireInspectionBeforeEstimate,
                taskStatuses: (projectSettings?.taskStatuses || DEFAULT_PROJECT_TASK_SELECTION).map((status) =>
                    DEFAULT_TASK_STATUS_CONFIG.find((option) => option.key === status) || { key: status, label: status }
                ),
            },
            onboarding: {
                modules: access.selectedModuleIds,
                settings: data.settings,
                companyProfile,
                businessProfile,
                workflowSettings,
                invoiceSettings,
                jobTemplates,
                teamInvites,
                ...(projectSettings ? { projectSettings } : {}),
                ...(aiSettings ? { aiSettings } : {}),
                ...(analyticsSettings ? { analyticsSettings } : {}),
                completedAt,
            },
            ...(projectSettings ? { projectSettings } : {}),
            ...(aiSettings ? { aiSettings } : {}),
            ...(analyticsSettings ? { analyticsSettings } : {}),
        };

        if (aiSettings?.businessType) {
            mergedSettings.businessType = normalizeBusinessType(aiSettings.businessType);
        }

        const updatedTenant = await prisma.$transaction(async (tx) => {
            await tx.tenant.update({
                where: { id: tenantId },
                data: {
                    settings: mergedSettings as any,
                    onboardingCompleted: true,
                },
            });

            await tx.tenantSettings.upsert({
                where: { tenantId },
                create: {
                    tenantId,
                    currency: data.settings.currency as any,
                    timezone: data.settings.timezone,
                    dateFormat: data.settings.dateFormat,
                    timeFormat: 'HH:mm',
                    language: 'en',
                    invoicePrefix: invoiceSettings.invoicePrefix,
                    invoiceNextNumber: 1001,
                    integrations: {
                        companyName: companyProfile.companyName,
                        companyDomain: companyProfile.domain,
                        companyEmail: companyProfile.email,
                        companyPhone: companyProfile.phone,
                        companyAddress: companyProfile.address,
                        taxId: companyProfile.taxId,
                        organizationName: companyProfile.companyName,
                        onboardingBusinessProfile: businessProfile,
                        invoiceSettings,
                    },
                    ...(access.enabledModules.includes('finance')
                        ? {
                            invoiceTerms: `Payment due within ${invoiceSettings.paymentTermsDays} days of issue.`,
                            invoiceNotes: 'Thank you for choosing Zodo CRM.',
                        }
                        : {}),
                },
                update: {
                    currency: data.settings.currency as any,
                    timezone: data.settings.timezone,
                    dateFormat: data.settings.dateFormat,
                    invoicePrefix: invoiceSettings.invoicePrefix,
                    integrations: {
                        ...asRecord(tenant.tenantSettings?.integrations),
                        companyName: companyProfile.companyName,
                        companyDomain: companyProfile.domain,
                        companyEmail: companyProfile.email,
                        companyPhone: companyProfile.phone,
                        companyAddress: companyProfile.address,
                        taxId: companyProfile.taxId,
                        organizationName: companyProfile.companyName,
                        onboardingBusinessProfile: businessProfile,
                        invoiceSettings,
                    },
                    ...(access.enabledModules.includes('finance')
                        ? {
                            invoiceTerms: `Payment due within ${invoiceSettings.paymentTermsDays} days of issue.`,
                            invoiceNotes: 'Thank you for choosing Zodo CRM.',
                        }
                        : {}),
                },
            });

            await tx.tenant.update({
                where: { id: tenantId },
                data: {
                    name: companyProfile.companyName,
                    ...(companyProfile.domain ? { domain: companyProfile.domain } : {}),
                },
            });

            if (access.enabledModules.includes('projects')) {
                for (const column of DEFAULT_PROJECT_COLUMNS) {
                    await tx.projectStage.upsert({
                        where: {
                            tenantId_slug: {
                                tenantId,
                                slug: column.slug,
                            },
                        },
                        create: {
                            tenantId,
                            name: column.label,
                            slug: column.slug,
                            color: column.color,
                            order: column.order,
                            isDefault: projectSettings?.defaultProjectStatus === column.key,
                            isCompleted: "isCompleted" in column ? column.isCompleted : false,
                        },
                        update: {
                            name: column.label,
                            color: column.color,
                            order: column.order,
                            isDefault: projectSettings?.defaultProjectStatus === column.key,
                            isCompleted: "isCompleted" in column ? column.isCompleted : false,
                        },
                    });
                }

                for (const template of jobTemplates) {
                    const existingTemplate = await tx.project.findFirst({
                        where: {
                            tenantId,
                            name: template.name,
                            status: 'DRAFT',
                        },
                        select: { id: true },
                    });

                    const customFields = {
                        jobTemplate: true,
                        templateName: template.name,
                        defaultTimeline: String(template.defaultTimeline),
                        crewSize: template.crewSize,
                        templateTasks: template.tasks,
                        templateDefaults: {
                            projectType: template.jobType,
                            estimatedDuration: String(template.defaultTimeline),
                            createTasksFromTemplate: true,
                            templateTasks: template.tasks,
                        },
                        notifications: { createTasksFromTemplate: false },
                    };

                    if (existingTemplate) {
                        await tx.project.update({
                            where: { id: existingTemplate.id },
                            data: {
                                projectType: this.normalizeProjectType(template.jobType) as any,
                                estimatedDuration: template.defaultTimeline,
                                customFields,
                            },
                        });
                    } else {
                        await tx.project.create({
                            data: {
                                tenantId,
                                name: template.name,
                                status: 'DRAFT',
                                projectType: this.normalizeProjectType(template.jobType) as any,
                                propertyType: 'RESIDENTIAL',
                                estimatedDuration: template.defaultTimeline,
                                customFields,
                                internalNotes: 'Reusable job template created during onboarding.',
                            },
                        });
                    }
                }
            }

            const refreshedTenant = await tx.tenant.findUnique({
                where: { id: tenantId },
                include: { tenantSettings: true, subscription: true },
            });

            if (!refreshedTenant) {
                throw new NotFoundError('Tenant not found', ErrorCodes.RESOURCE_NOT_FOUND);
            }

            return refreshedTenant;
        });

        const invitationResults = await this.processTeamInvites(tenantId, teamInvites);
        await prisma.tenant.update({
            where: { id: tenantId },
            data: { settings: { ...mergedSettings, onboardingInvitationResults: invitationResults } as any },
        });
        return { ...this.buildOnboardingResponse(updatedTenant), invitationResults };
    }

    private getTenantPlan(tenant: {
        subscriptionTier?: string | null;
        settings?: unknown;
        subscription?: { planType?: string | null } | null;
    }): SignupPlan {
        const settings = asRecord(tenant.settings);
        return normalizeSignupPlan(
            settings.plan ||
            tenant.subscription?.planType ||
            tenant.subscriptionTier
        );
    }

    private deriveSelectedModules(plan: SignupPlan, settings: Record<string, any>): OnboardingModuleId[] {
        const explicit = normalizeStringArray(settings.modules);
        const allowed = new Set(getAllowedOnboardingModules(plan));

        const selectedFromModules = explicit.filter(
            (value): value is OnboardingModuleId => allowed.has(value as OnboardingModuleId)
        );

        if (selectedFromModules.length > 0) {
            return selectedFromModules;
        }

        const enabledModules = new Set(normalizeStringArray(settings.enabledModules));
        const derived = getAllowedOnboardingModules(plan).filter((moduleId) =>
            ONBOARDING_MODULE_GROUPS[moduleId].moduleSlugs.some((slug) => enabledModules.has(slug))
        );

        return derived.length > 0 ? derived : DEFAULT_PLAN_MODULE_SELECTION[plan];
    }

    private normalizeCompanyProfile(input: TenantOnboardingDto['companyProfile'], fallbackName = '') {
        const profile = asRecord(input);
        return {
            companyName: String(profile.companyName || fallbackName || 'Roofing Workspace').trim(),
            domain: String(profile.domain || '').trim(),
            email: String(profile.email || '').trim().toLowerCase(),
            phone: String(profile.phone || '').trim(),
            address: String(profile.address || '').trim(),
            taxId: String(profile.taxId || '').trim(),
        };
    }

    private normalizeBusinessProfile(input: TenantOnboardingDto['businessProfile']) {
        const profile = asRecord(input);
        const services = normalizeStringArray(profile.services).slice(0, 12);
        return {
            services: services.length > 0 ? services : ['replacement', 'repair', 'inspection'],
            serviceArea: String(profile.serviceArea || '').trim(),
            primaryRoofMaterial: String(profile.primaryRoofMaterial || 'Asphalt shingles').trim(),
            averageJobDays: Math.min(30, Math.max(1, Number(profile.averageJobDays) || 5)),
            emergencyJobs: Boolean(profile.emergencyJobs),
        };
    }

    private normalizeWorkflowSettings(input: TenantOnboardingDto['workflowSettings']) {
        const workflow = asRecord(input);
        return {
            autoCreateClientFromWonLead: workflow.autoCreateClientFromWonLead !== false,
            autoCreateProjectFromClient: workflow.autoCreateProjectFromClient !== false,
            requireInspectionBeforeEstimate: workflow.requireInspectionBeforeEstimate !== false,
            defaultProjectPipeline: 'roofing_repair_replacement' as const,
        };
    }

    private normalizeInvoiceSettings(input: TenantOnboardingDto['invoiceSettings']) {
        const invoice = asRecord(input);
        return {
            taxCountry: String(invoice.taxCountry || '').trim().toUpperCase(),
            taxRegion: String(invoice.taxRegion || '').trim().slice(0, 100),
            hstRate: Math.min(100, Math.max(0, Number(invoice.hstRate) || 0)),
            invoicePrefix: String(invoice.invoicePrefix || 'INV-').trim().slice(0, 20) || 'INV-',
            paymentTermsDays: Math.min(120, Math.max(0, Number(invoice.paymentTermsDays ?? 14))),
            defaultDepositPercent: Math.min(100, Math.max(0, Number(invoice.defaultDepositPercent ?? 30))),
            gstRate: Math.min(100, Math.max(0, Number(invoice.gstRate) || 0)),
            pstRate: Math.min(100, Math.max(0, Number(invoice.pstRate) || 0)),
            enablePst: invoice.enablePst !== false,
        };
    }

    private normalizeProjectType(value: unknown): string {
        const raw = String(value || '').trim().toUpperCase();
        const allowed = new Set([
            'REPAIR',
            'REPLACEMENT',
            'NEW_CONSTRUCTION',
            'INSPECTION',
            'MAINTENANCE',
            'EMERGENCY',
            'INSURANCE_CLAIM',
            'COMMERCIAL',
            'GUTTER',
            'SIDING',
            'OTHER',
        ]);
        return allowed.has(raw) ? raw : 'REPLACEMENT';
    }

    private normalizeJobTemplates(input: TenantOnboardingDto['jobTemplates']) {
        const templates = Array.isArray(input) ? input : [];
        return templates
            .map((template) => {
                const tasks = (Array.isArray(template.tasks) ? template.tasks : [])
                    .map((task, index) => ({
                        title: String(task.title || '').trim(),
                        offsetDays: Math.min(30, Math.max(0, Number(task.offsetDays ?? index))),
                        ...(Number.isFinite(Number(task.estimatedMinutes)) && Number(task.estimatedMinutes) > 0
                            ? { estimatedMinutes: Number(task.estimatedMinutes) }
                            : {}),
                    }))
                    .filter((task) => task.title);

                return {
                    name: String(template.name || '').trim(),
                    jobType: this.normalizeProjectType(template.jobType),
                    defaultTimeline: Math.min(30, Math.max(1, Number(template.defaultTimeline) || 5)),
                    crewSize: Math.min(20, Math.max(1, Number(template.crewSize) || 4)),
                    tasks,
                };
            })
            .filter((template) => template.name && template.tasks.length > 0)
            .slice(0, 8);
    }

    private normalizeTeamInvites(input: TenantOnboardingDto['teamInvites']): TenantOnboardingDto['teamInvites'] {
        const seen = new Set<string>();
        const invites = Array.isArray(input) ? input : [];

        return invites.flatMap((invite) => {
            const email = invite.email.trim().toLowerCase();
            const role = invite.role.trim().toLowerCase();
            if (!email || seen.has(email) || !isEnumValue(ONBOARDING_TEAM_ROLES, role)) {
                return [];
            }

            seen.add(email);
            return [{
                email,
                role: role as OnboardingTeamRole,
            }];
        });
    }

    private async processTeamInvites(tenantId: string, teamInvites: TenantOnboardingDto['teamInvites']): Promise<NonNullable<TenantOnboardingResponseDto['invitationResults']>> {
        const results: NonNullable<TenantOnboardingResponseDto['invitationResults']> = [];
        if (!teamInvites.length) {
            return results;
        }

        const roles = await prisma.role.findMany({
            where: { tenantId },
            select: { id: true, name: true },
        });
        const roleByName = new Map(roles.map((role) => [role.name.toLowerCase(), role.id]));
        const roleMap: Record<OnboardingTeamRole, string | undefined> = {
            admin: roleByName.get('admin'),
            manager: roleByName.get('manager'),
            employee: roleByName.get('staff') || roleByName.get('employee'),
        };

        for (const invite of teamInvites) {
            const roleId = roleMap[invite.role];
            if (!roleId) {
                results.push({ ...invite, sent: false, message: 'The selected role is unavailable. Invite this teammate from Settings after creating the role.' });
                continue;
            }

            try {
                const result = await usersService.invite({
                    email: invite.email,
                    roleId,
                    firstName: invite.email.split('@')[0],
                    lastName: '',
                }, tenantId, { accountSetup: true });
                results.push({ ...invite, sent: result.inviteEmailSent, ...(!result.inviteEmailSent ? {
                    message: 'Account created, but the setup email could not be sent. The teammate can request a setup link using Forgot password on the sign-in page.',
                } : {}) });
            } catch (error) {
                results.push({ ...invite, sent: false, message: error instanceof Error ? error.message : 'Invitation failed. Review this teammate in Settings.' });
            }
        }
        return results;
    }

    private normalizeProjectSettings(input: TenantOnboardingDto['projectSettings']) {
        if (!input) {
            return undefined;
        }

        const defaultProjectStatus = isEnumValue(ONBOARDING_PROJECT_STATUSES, input.defaultProjectStatus)
            ? input.defaultProjectStatus
            : 'not_started';
        const taskStatuses = Array.from(
            new Set(
                (Array.isArray(input.taskStatuses) ? input.taskStatuses : [])
                    .filter((status): status is OnboardingTaskStatus => isEnumValue(ONBOARDING_TASK_STATUSES, status))
            )
        );

        return {
            defaultProjectStatus,
            taskStatuses,
        };
    }

    private normalizeAiSettings(input: TenantOnboardingDto['aiSettings']) {
        if (!input || !isEnumValue(ONBOARDING_AI_BUSINESS_TYPES, input.businessType)) {
            return undefined;
        }

        return {
            businessType: input.businessType as OnboardingAiBusinessType,
            ...(input.materialType ? { materialType: input.materialType.trim() } : {}),
            ...(input.costingMethod ? { costingMethod: input.costingMethod.trim() } : {}),
        };
    }

    private normalizeAnalyticsSettings(input: TenantOnboardingDto['analyticsSettings']) {
        if (!input) {
            return undefined;
        }

        const metrics = Array.from(
            new Set(
                (Array.isArray(input.metrics) ? input.metrics : [])
                    .filter((metric): metric is OnboardingAnalyticsMetric => isEnumValue(ONBOARDING_ANALYTICS_METRICS, metric))
            )
        );

        return metrics.length > 0 ? { metrics } : undefined;
    }

    private buildOnboardingResponse(tenant: NonNullable<TenantRecord>): TenantOnboardingResponseDto {
        const settings = asRecord(tenant.settings);
        const plan = this.getTenantPlan(tenant);
        const selectedModules = this.deriveSelectedModules(plan, settings);
        const access = resolveTenantOnboardingAccess(plan, selectedModules);
        const onboarding = asRecord(settings.onboarding);
        const integrations = asRecord(tenant.tenantSettings?.integrations);
        const companyProfile = this.normalizeCompanyProfile(
            asRecord(onboarding.companyProfile).companyName
                ? asRecord(onboarding.companyProfile) as TenantOnboardingDto['companyProfile']
                : {
                    companyName: integrations.companyName || tenant.name,
                    domain: integrations.companyDomain || tenant.domain || '',
                    email: integrations.companyEmail || '',
                    phone: integrations.companyPhone || '',
                    address: integrations.companyAddress || '',
                    taxId: integrations.taxId || '',
                },
            tenant.name,
        );
        const businessProfile = this.normalizeBusinessProfile(
            asRecord(onboarding.businessProfile).services
                ? asRecord(onboarding.businessProfile) as TenantOnboardingDto['businessProfile']
                : asRecord(settings.businessProfile) as TenantOnboardingDto['businessProfile']
        );
        const workflowSettings = this.normalizeWorkflowSettings(
            asRecord(onboarding.workflowSettings).defaultProjectPipeline
                ? asRecord(onboarding.workflowSettings) as TenantOnboardingDto['workflowSettings']
                : asRecord(settings.workflowSettings) as TenantOnboardingDto['workflowSettings']
        );
        const invoiceSettings = this.normalizeInvoiceSettings(
            asRecord(onboarding.invoiceSettings).invoicePrefix
                ? asRecord(onboarding.invoiceSettings) as TenantOnboardingDto['invoiceSettings']
                : asRecord(integrations.invoiceSettings) as TenantOnboardingDto['invoiceSettings']
        );
        const jobTemplates = this.normalizeJobTemplates(
            Array.isArray(onboarding.jobTemplates)
                ? onboarding.jobTemplates as TenantOnboardingDto['jobTemplates']
                : Array.isArray(settings.jobTemplates)
                    ? settings.jobTemplates as TenantOnboardingDto['jobTemplates']
                    : []
        );
        const projectSettings = this.normalizeProjectSettings(
            asRecord(onboarding.projectSettings).defaultProjectStatus
                ? asRecord(onboarding.projectSettings) as TenantOnboardingDto['projectSettings']
                : asRecord(settings.projectSettings) as TenantOnboardingDto['projectSettings']
        );
        const aiSettings = this.normalizeAiSettings(
            asRecord(onboarding.aiSettings).businessType
                ? asRecord(onboarding.aiSettings) as TenantOnboardingDto['aiSettings']
                : asRecord(settings.aiSettings) as TenantOnboardingDto['aiSettings']
        );
        const analyticsSettings = this.normalizeAnalyticsSettings(
            asRecord(onboarding.analyticsSettings).metrics
                ? asRecord(onboarding.analyticsSettings) as TenantOnboardingDto['analyticsSettings']
                : asRecord(settings.analyticsSettings) as TenantOnboardingDto['analyticsSettings']
        );
        const teamInvites = this.normalizeTeamInvites(
            Array.isArray(onboarding.teamInvites)
                ? onboarding.teamInvites as TenantOnboardingDto['teamInvites']
                : Array.isArray(settings.teamInvites)
                    ? settings.teamInvites as TenantOnboardingDto['teamInvites']
                    : []
        );

        return {
            invitationResults: Array.isArray(settings.onboardingInvitationResults)
                ? settings.onboardingInvitationResults
                : [],
            tenant: {
                id: tenant.id,
                name: tenant.name,
                slug: tenant.slug,
                plan,
                companyType: typeof settings.companyType === 'string' ? settings.companyType : undefined,
                country: typeof settings.country === 'string' ? settings.country : undefined,
                onboardingCompleted: tenant.onboardingCompleted === true || settings.onboardingCompleted === true,
                availableModules: access.availableModules,
                availableFeatures: access.availableFeatures,
                enabledModules: access.enabledModules.length > 0 ? access.enabledModules : access.availableModules,
                enabledFeatures: access.enabledFeatures.length > 0 ? access.enabledFeatures : access.availableFeatures,
            },
            onboarding: {
                modules: access.selectedModuleIds,
                settings: {
                    currency: tenant.tenantSettings?.currency || 'USD',
                    timezone: tenant.tenantSettings?.timezone || 'UTC',
                    dateFormat: tenant.tenantSettings?.dateFormat || 'MM/DD/YYYY',
                },
                companyProfile,
                businessProfile,
                workflowSettings,
                invoiceSettings,
                jobTemplates,
                teamInvites,
                ...(plan !== 'basic'
                    ? {
                        projectSettings: projectSettings || {
                            defaultProjectStatus: 'not_started',
                            taskStatuses: [...DEFAULT_PROJECT_TASK_SELECTION],
                        },
                    }
                    : {}),
                ...(plan === 'premium'
                    ? {
                        aiSettings: aiSettings || {
                            businessType: 'roofing',
                        },
                        analyticsSettings: analyticsSettings || {
                            metrics: [...DEFAULT_ANALYTICS_SELECTION],
                        },
                    }
                    : {}),
            },
        };
    }
}

export const tenantsService = new TenantsService();
