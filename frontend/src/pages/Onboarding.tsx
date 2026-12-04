import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";

import { useToast } from "@/components/ui/use-toast";
import { AUTH_STORAGE_KEYS, getAccessToken } from "@/features/auth/lib/auth-storage";
import {
  clearOnboardingData,
  normalizeEnabledFeatures,
  setAvailableFeatures,
  setEnabledFeatures,
  setOnboardingCompleted,
  type PlanKey,
} from "@/lib/enabled-features";
import { COUNTRIES } from "@/hooks/useSignupWizard";
import { canadianProvinces } from "@/lib/invoice-tax";
import {
  CURRENCY_OPTIONS,
  DATE_FORMAT_OPTIONS,
  ONBOARDING_MODULES,
  ROOFING_SERVICE_OPTIONS,
  TEAM_ROLE_OPTIONS,
  getAllowedOnboardingModules,
  getDefaultOnboardingPayload,
  resolveEnabledFeaturePreview,
  type OnboardingJobTemplate,
  type OnboardingModuleId,
  type OnboardingPayload,
  type RoofingServiceValue,
  type TeamRoleValue,
  type TenantAccessPayload,
  type TenantOnboardingApiResponse,
} from "@/lib/onboarding-config";
import {
  completeTenantOnboarding,
  getOnboardingAddressSuggestions,
  getTenantOnboarding,
} from "@/features/onboarding/services/onboarding-service";
import { uploadCompanyLogo } from "@/features/settings/services/settings-service";
import { pushWorkspaceBranding } from "@/features/settings/context/workspace-branding";
import { offerGuidanceAfterSetup } from "@/features/guidance/storage";
import { detectUserLocalization } from "@/lib/user-localization";
import zodoFavicon from "@/assets/onboarding/zodofavicon512by512gg.svg";
import heroHouseImg from "@/assets/onboarding/canada-roof-house.jpg";
import previewBannerImg from "@/assets/onboarding/signinroofing.png";
import "@/styles/roofing-onboarding-reference.css";

type StepId = "brand" | "services" | "workflow" | "invoice" | "team" | "templates" | "complete";

interface WizardStep {
  id: StepId;
  title: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_COMPANY_LOGO_SIZE_BYTES = 2 * 1024 * 1024;
const JOB_TYPE_OPTIONS = ["REPLACEMENT", "REPAIR", "INSPECTION", "MAINTENANCE", "INSURANCE_CLAIM", "OTHER"] as const;

const STEP_TITLES: Record<StepId, string> = {
  brand: "Company Identity",
  services: "Roofing Profile",
  workflow: "Workflow Builder",
  invoice: "Estimate & Invoice Defaults",
  team: "Team Setup",
  templates: "Job Templates",
  complete: "Workspace Ready",
};

const STEP_SIDEBAR_DESC: Record<StepId, string> = {
  brand: "Add your business details and branding",
  services: "Set up your services, service areas and trade info",
  workflow: "Configure your pipeline, statuses and automation",
  invoice: "Set up templates, tax, payment terms and more",
  team: "Invite team members and set roles",
  templates: "Preload repeatable repair and replacement task plans.",
  complete: "Your workspace is configured and ready to use.",
};

function buildSteps(plan: PlanKey): WizardStep[] {
  const ids: StepId[] = ["brand", "services", "workflow", "invoice", "team"];
  if (plan !== "basic") ids.push("templates");
  ids.push("complete");
  return ids.map((id) => ({ id, title: STEP_TITLES[id] }));
}

function detectLocaleSettings(): OnboardingPayload["settings"] {
  const detected = detectUserLocalization();
  const country = detected.countryCode;

  const currencyByCountry: Record<string, OnboardingPayload["settings"]["currency"]> = {
    US: "USD",
    CA: "CAD",
    GB: "GBP",
    AU: "AUD",
    IN: "INR",
    JP: "JPY",
    CN: "CNY",
    DE: "EUR",
    FR: "EUR",
    IT: "EUR",
    ES: "EUR",
    NL: "EUR",
  };

  const dateFormat = country === "US"
    ? "MM/DD/YYYY"
    : country === "JP" || country === "CN"
      ? "YYYY-MM-DD"
      : "DD/MM/YYYY";

  return {
    currency: currencyByCountry[country] || "USD",
    timezone: detected.timezone,
    dateFormat,
  };
}

function sanitizePayload(plan: PlanKey, payload: OnboardingPayload): OnboardingPayload {
  const modules = Array.from(
    new Set(
      payload.modules.filter((moduleId): moduleId is OnboardingModuleId =>
        getAllowedOnboardingModules(plan).includes(moduleId)
      )
    )
  );

  const teamInvites = payload.teamInvites
    .map((invite) => ({
      email: invite.email.trim().toLowerCase(),
      role: invite.role,
    }))
    .filter((invite) => invite.email.length > 0 && EMAIL_REGEX.test(invite.email));

  return {
    modules,
    settings: {
      currency: payload.settings.currency,
      timezone: payload.settings.timezone.trim(),
      dateFormat: payload.settings.dateFormat,
    },
    companyProfile: {
      companyName: payload.companyProfile?.companyName?.trim() || "",
      domain: payload.companyProfile?.domain?.trim() || "",
      email: payload.companyProfile?.email?.trim().toLowerCase() || "",
      phone: payload.companyProfile?.phone?.trim() || "",
      address: payload.companyProfile?.address?.trim() || "",
      taxId: payload.companyProfile?.taxId?.trim() || "",
    },
    businessProfile: {
      services: payload.businessProfile?.services?.length
        ? payload.businessProfile.services
        : ["replacement", "repair", "inspection"],
      serviceArea: payload.businessProfile?.serviceArea?.trim() || "",
      primaryRoofMaterial: payload.businessProfile?.primaryRoofMaterial?.trim() || "",
      averageJobDays: Number(payload.businessProfile?.averageJobDays) || 5,
      emergencyJobs: payload.businessProfile?.emergencyJobs === true,
    },
    workflowSettings: {
      autoCreateClientFromWonLead: payload.workflowSettings?.autoCreateClientFromWonLead !== false,
      autoCreateProjectFromClient: payload.workflowSettings?.autoCreateProjectFromClient !== false,
      requireInspectionBeforeEstimate: payload.workflowSettings?.requireInspectionBeforeEstimate !== false,
      defaultProjectPipeline: "roofing_repair_replacement",
    },
    invoiceSettings: {
      taxCountry: payload.invoiceSettings?.taxCountry?.trim() || "",
      taxRegion: payload.invoiceSettings?.taxRegion?.trim() || "",
      hstRate: Number(payload.invoiceSettings?.hstRate) || 0,
      invoicePrefix: payload.invoiceSettings?.invoicePrefix?.trim() || "INV-",
      paymentTermsDays: payload.invoiceSettings?.paymentTermsDays ?? 14,
      defaultDepositPercent: payload.invoiceSettings?.defaultDepositPercent ?? 30,
      gstRate: Number(payload.invoiceSettings?.gstRate) || 0,
      pstRate: Number(payload.invoiceSettings?.pstRate) || 0,
      enablePst: payload.invoiceSettings?.enablePst !== false,
    },
    teamInvites,
    jobTemplates: (payload.jobTemplates || [])
      .map((template) => ({
        ...template,
        name: template.name.trim(),
        jobType: template.jobType,
        defaultTimeline: Number(template.defaultTimeline) || 5,
        crewSize: Number(template.crewSize) || 4,
        tasks: template.tasks
          .map((task, index) => ({
            title: task.title.trim(),
            offsetDays: Number.isFinite(Number(task.offsetDays)) ? Number(task.offsetDays) : index,
            estimatedMinutes: Number.isFinite(Number(task.estimatedMinutes)) ? Number(task.estimatedMinutes) : undefined,
          }))
          .filter((task) => task.title.length > 0),
      }))
      .filter((template) => template.name.length > 0 && template.tasks.length > 0),
    ...(plan !== "basic"
      ? {
          projectSettings: {
            defaultProjectStatus:
              payload.projectSettings?.defaultProjectStatus || "not_started",
            taskStatuses:
              payload.projectSettings?.taskStatuses || ["pending", "in_progress", "done"],
          },
        }
      : {}),
    ...(plan === "premium"
      ? {
          aiSettings: {
            businessType: payload.aiSettings?.businessType || "roofing",
            ...(payload.aiSettings?.materialType?.trim()
              ? { materialType: payload.aiSettings.materialType.trim() }
              : {}),
            ...(payload.aiSettings?.costingMethod?.trim()
              ? { costingMethod: payload.aiSettings.costingMethod.trim() }
              : {}),
          },
          analyticsSettings: {
            metrics: payload.analyticsSettings?.metrics || ["revenue", "leads", "projects", "performance"],
          },
        }
      : {}),
  };
}

function mergeIncomingPayload(plan: PlanKey, incoming?: OnboardingPayload): OnboardingPayload {
  const defaults = getDefaultOnboardingPayload(plan);
  const localeDefaults = detectLocaleSettings();

  return {
    ...defaults,
    ...(incoming || {}),
    modules: incoming?.modules?.length ? incoming.modules : defaults.modules,
    settings: {
      ...localeDefaults,
      ...defaults.settings,
      ...(incoming?.settings || {}),
    },
    companyProfile: {
      ...defaults.companyProfile,
      ...(incoming?.companyProfile || {}),
    },
    businessProfile: {
      ...defaults.businessProfile,
      ...(incoming?.businessProfile || {}),
      services:
        incoming?.businessProfile?.services?.length
          ? incoming.businessProfile.services
          : defaults.businessProfile?.services || [],
    },
    workflowSettings: {
      ...defaults.workflowSettings,
      ...(incoming?.workflowSettings || {}),
    },
    invoiceSettings: {
      ...defaults.invoiceSettings,
      ...(incoming?.invoiceSettings || {}),
    },
    teamInvites:
      incoming?.teamInvites?.length
        ? incoming.teamInvites
        : defaults.teamInvites,
    jobTemplates:
      incoming?.jobTemplates?.length
        ? incoming.jobTemplates
        : defaults.jobTemplates,
    ...(plan !== "basic"
      ? {
          projectSettings: {
            ...defaults.projectSettings,
            ...(incoming?.projectSettings || {}),
            taskStatuses:
              incoming?.projectSettings?.taskStatuses?.length
                ? incoming.projectSettings.taskStatuses
                : defaults.projectSettings?.taskStatuses || [],
          },
        }
      : {}),
    ...(plan === "premium"
      ? {
          aiSettings: {
            ...defaults.aiSettings,
            ...(incoming?.aiSettings || {}),
          },
          analyticsSettings: {
            ...defaults.analyticsSettings,
            ...(incoming?.analyticsSettings || {}),
            metrics:
              incoming?.analyticsSettings?.metrics?.length
                ? incoming.analyticsSettings.metrics
                : defaults.analyticsSettings?.metrics || [],
          },
        }
      : {}),
  };
}

function getStepError(stepId: StepId, payload: OnboardingPayload): string | null {
  switch (stepId) {
    case "brand":
      if (!payload.companyProfile?.companyName?.trim()) return "Company name is required.";
      if (payload.companyProfile?.email && !EMAIL_REGEX.test(payload.companyProfile.email.trim())) {
        return "Enter a valid company email.";
      }
      return null;
    case "services":
      if (!payload.businessProfile?.services?.length) return "Select at least one roofing service.";
      if (!payload.businessProfile?.serviceArea?.trim()) return "Enter your primary service area.";
      return null;
    case "workflow":
      if (payload.modules.length === 0) return "Select at least one module to continue.";
      if (!payload.settings.currency || !payload.settings.timezone || !payload.settings.dateFormat) {
        return "Currency, timezone, and date format are required.";
      }
      return null;
    case "invoice":
      if (!payload.invoiceSettings?.invoicePrefix?.trim()) return "Invoice prefix is required.";
      if (!Number.isInteger(payload.invoiceSettings?.paymentTermsDays) || Number(payload.invoiceSettings?.paymentTermsDays) < 0 || Number(payload.invoiceSettings?.paymentTermsDays) > 120) return "Payment terms must be a whole number from 0 to 120 days.";
      if ([payload.invoiceSettings?.defaultDepositPercent, payload.invoiceSettings?.gstRate, payload.invoiceSettings?.pstRate, payload.invoiceSettings?.hstRate ?? 0].some((value) => !Number.isFinite(value) || Number(value) < 0 || Number(value) > 100)) return "Deposit and tax percentages must be from 0 to 100.";
      if (Number(payload.invoiceSettings?.hstRate) > 0 && (Number(payload.invoiceSettings?.gstRate) > 0 || (payload.invoiceSettings?.enablePst !== false && Number(payload.invoiceSettings?.pstRate) > 0))) return "HST cannot be combined with GST or enabled PST.";
      return null;
    case "team": {
      const invalidInvite = payload.teamInvites.some((invite) => {
        const email = invite.email.trim();
        return email.length > 0 && !EMAIL_REGEX.test(email);
      });
      return invalidInvite ? "Please fix invalid teammate email addresses." : null;
    }
    case "templates":
      return (payload.jobTemplates || []).some((template) => template.name.trim() && template.tasks.length > 0)
        ? null
        : "Keep at least one job template or add one task to continue.";
    default:
      return null;
  }
}

function updateStoredTenant(tenant: TenantAccessPayload): void {
  localStorage.setItem(AUTH_STORAGE_KEYS.tenant, JSON.stringify(tenant));
}

function initialsOf(value: string): string {
  const parts = value.replace(/@.*$/, "").replace(/[._-]+/g, " ").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return (parts[0][0] + (parts[1]?.[0] || parts[0][1] || "")).toUpperCase();
}

function roleLabelOf(role: TeamRoleValue | string): string {
  return TEAM_ROLE_OPTIONS.find((option) => option.value === role)?.label || role;
}

/* ---------------- Reference design shared bits ---------------- */

function Ico({ children, sw = 2 }: { children: ReactNode; sw?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}

const Chk = ({ sw = 3 }: { sw?: number }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

const ArrowR = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
    <line x1="5" y1="12" x2="19" y2="12" />
    <polyline points="12 5 19 12 12 19" />
  </svg>
);

const ChevR = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
    <polyline points="9 18 15 12 9 6" />
  </svg>
);

const ChevD = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
    <polyline points="6 9 12 15 18 9" />
  </svg>
);

const TrashIco = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 21 6" />
    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
    <path d="M10 11v6M14 11v6" />
    <path d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" />
  </svg>
);

const PlusIco = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);

const GripIco = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" stroke="none">
    <circle cx="9" cy="5" r="1.6" />
    <circle cx="15" cy="5" r="1.6" />
    <circle cx="9" cy="12" r="1.6" />
    <circle cx="15" cy="12" r="1.6" />
    <circle cx="9" cy="19" r="1.6" />
    <circle cx="15" cy="19" r="1.6" />
  </svg>
);

const HOUSE_ICON = (
  <>
    <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    <polyline points="9 22 9 12 15 12 15 22" />
  </>
);

const ROCKET_ICON = (
  <>
    <path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" />
    <path d="M12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z" />
    <path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0" />
    <path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5" />
  </>
);

const GEAR_ICON = (
  <>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </>
);

const DOC_ICON = (
  <>
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <polyline points="14 2 14 8 20 8" />
    <line x1="16" y1="13" x2="8" y2="13" />
    <line x1="16" y1="17" x2="8" y2="17" />
  </>
);

const DOC_LINES_ICON = (
  <>
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <polyline points="14 2 14 8 20 8" />
    <line x1="9" y1="13" x2="15" y2="13" />
    <line x1="9" y1="17" x2="13" y2="17" />
  </>
);

const USERS_ICON = (
  <>
    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </>
);

const USER_ICON = (
  <>
    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
    <circle cx="12" cy="7" r="4" />
  </>
);

const CLIPBOARD_ICON = (
  <>
    <rect x="8" y="2" width="8" height="4" rx="1" />
    <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
    <path d="M9 12l2 2 4-4" />
    <path d="M9 17h6" />
  </>
);

const STEP_ICONS: Record<StepId, { tone: string; icon: ReactNode }> = {
  brand: { tone: "ico-purple", icon: <Ico>{USER_ICON}</Ico> },
  services: { tone: "ico-blue", icon: <Ico>{HOUSE_ICON}</Ico> },
  workflow: { tone: "ico-indigo", icon: <Ico>{GEAR_ICON}</Ico> },
  invoice: { tone: "ico-teal", icon: <Ico>{DOC_ICON}</Ico> },
  team: { tone: "ico-violet", icon: <Ico>{USERS_ICON}</Ico> },
  templates: { tone: "ico-sky", icon: <Ico>{CLIPBOARD_ICON}</Ico> },
  complete: { tone: "ico-violet", icon: <Ico>{ROCKET_ICON}</Ico> },
};

const MODULE_UI_ICONS: Record<OnboardingModuleId, { tone: string; icon: ReactNode }> = {
  leads: {
    tone: "mi-purple",
    icon: (
      <Ico>
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      </Ico>
    ),
  },
  clients: {
    tone: "mi-indigo",
    icon: (
      <Ico>
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <polyline points="17 11 19 13 23 9" />
      </Ico>
    ),
  },
  finance: {
    tone: "mi-blue",
    icon: (
      <Ico>
        <line x1="12" y1="1" x2="12" y2="23" />
        <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
      </Ico>
    ),
  },
  letterbox: {
    tone: "mi-blue",
    icon: (
      <Ico>
        <rect x="2" y="4" width="20" height="16" rx="2" />
        <polyline points="2 6 12 13 22 6" />
      </Ico>
    ),
  },
  support: {
    tone: "mi-orange",
    icon: (
      <Ico>
        <path d="M4 14v-3a8 8 0 0 1 16 0v3" />
        <path d="M4 14a2 2 0 0 0 2 2h1v-6H6a2 2 0 0 0-2 2zM20 14a2 2 0 0 1-2 2h-1v-6h1a2 2 0 0 1 2 2z" />
        <path d="M18 16v1a3 3 0 0 1-3 3h-3" />
      </Ico>
    ),
  },
  projects: {
    tone: "mi-sky",
    icon: (
      <Ico>
        <rect x="3" y="3" width="7" height="18" rx="1" />
        <rect x="14" y="3" width="7" height="10" rx="1" />
      </Ico>
    ),
  },
  communication: {
    tone: "mi-green",
    icon: <Ico><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></Ico>,
  },
  team: { tone: "mi-teal", icon: <Ico>{USERS_ICON}</Ico> },
  roofEstimator: {
    tone: "mi-violet",
    icon: (
      <Ico>
        <path d="M12 3l1.9 4.6L18.5 9l-4.6 1.9L12 15.5l-1.9-4.6L5.5 9l4.6-1.4z" />
        <path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z" />
      </Ico>
    ),
  },
  analytics: {
    tone: "mi-emerald",
    icon: (
      <Ico>
        <line x1="4" y1="20" x2="20" y2="20" />
        <rect x="6" y="12" width="3" height="8" />
        <rect x="11" y="8" width="3" height="12" />
        <rect x="16" y="4" width="3" height="16" />
      </Ico>
    ),
  },
  reports: {
    tone: "mi-amber",
    icon: (
      <Ico>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="8" y1="13" x2="16" y2="13" />
        <line x1="8" y1="17" x2="14" y2="17" />
      </Ico>
    ),
  },
  aiAssistant: {
    tone: "mi-cyan",
    icon: (
      <Ico>
        <rect x="4" y="8" width="16" height="12" rx="3" />
        <line x1="12" y1="4" x2="12" y2="8" />
        <circle cx="12" cy="3" r="1.4" />
        <circle cx="9" cy="14" r="1.2" fill="currentColor" />
        <circle cx="15" cy="14" r="1.2" fill="currentColor" />
      </Ico>
    ),
  },
};

const TPL_TYPE_ICONS: Record<string, { cls: string; icon: ReactNode }> = {
  REPLACEMENT: { cls: "ob6-ti-replacement", icon: <Ico>{HOUSE_ICON}</Ico> },
  REPAIR: {
    cls: "ob6-ti-repair",
    icon: (
      <Ico>
        <path d="M14.7 6.3a4 4 0 0 0-5.6 4.6L3 18l3 3 7.1-6.1a4 4 0 0 0 4.6-5.6l-2.6 2.6-2.1-.5-.5-2.1z" />
      </Ico>
    ),
  },
  INSPECTION: {
    cls: "ob6-ti-installation",
    icon: (
      <Ico>
        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
        <circle cx="12" cy="12" r="3" />
      </Ico>
    ),
  },
  INSTALLATION: {
    cls: "ob6-ti-installation",
    icon: (
      <Ico>
        <rect x="2" y="7" width="20" height="14" rx="2" />
        <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
      </Ico>
    ),
  },
  MAINTENANCE: {
    cls: "ob6-ti-maintenance",
    icon: (
      <Ico>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82 2 2 0 1 1-2.83 2.83 1.65 1.65 0 0 0-2.82 1.18V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4" />
      </Ico>
    ),
  },
  INSURANCE_CLAIM: {
    cls: "ob6-ti-maintenance",
    icon: <Ico><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></Ico>,
  },
  OTHER: {
    cls: "ob6-ti-installation",
    icon: (
      <Ico>
        <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
        <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
        <line x1="12" y1="22.08" x2="12" y2="12" />
      </Ico>
    ),
  },
};

const PIN_ICON = (
  <Ico>
    <path d="M21 10c0 7-9 12-9 12s-9-5-9-12a9 9 0 0 1 18 0z" />
    <circle cx="12" cy="10" r="3" />
  </Ico>
);

const LOGO_PLACEHOLDER_SVG = (
  <svg width="66" height="52" viewBox="0 0 66 52" fill="none">
    <path d="M2 46L20 12l12 20 6-9 20 23H2z" fill="#2563EB" opacity="0.85" />
    <path d="M20 12l6 10-4 6-8-16z" fill="#1D4ED8" />
    <text x="33" y="34" fontFamily="Inter" fontSize="9" fontWeight="800" fill="#1D4ED8" textAnchor="middle">YOUR LOGO</text>
    <text x="33" y="45" fontFamily="Inter" fontSize="9" fontWeight="800" fill="#1D4ED8" textAnchor="middle">HERE</text>
  </svg>
);

/* ---------------- Decorative state persisted to localStorage (mirrors the reference design) ---------------- */

function useLocalState<T extends object>(key: string, initial: T): [T, (patch: Partial<T>) => void] {
  const [state, setState] = useState<T>(() => {
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? { ...initial, ...(JSON.parse(raw) as Partial<T>) } : initial;
    } catch {
      return initial;
    }
  });
  const timerRef = useRef<number | null>(null);

  const patch = (next: Partial<T>) => {
    setState((prev) => {
      const merged = { ...prev, ...next };
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        try {
          window.localStorage.setItem(key, JSON.stringify(merged));
        } catch {
          /* storage unavailable â€” keep in-memory only */
        }
      }, 500);
      return merged;
    });
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  return [state, patch];
}

interface Step4Deco {
  template: string;
  validityValue: number;
  validityUnit: string;
  terms: string;
  notes: string;
  include: Record<string, boolean>;
  numberFormat: string;
  invTemplate: string;
  invTerms: string;
  invNotes: string;
  invInclude: Record<string, boolean>;
  taxEnabled: boolean;
  taxCalculation: string;
  taxAppliesTo: string;
  methods: Record<string, boolean>;
  instructions: string;
}

const DEFAULT_STEP4_DECO: Step4Deco = {
  template: "Modern Roofing Template",
  validityValue: 30,
  validityUnit: "Days",
  terms: "Thank you for considering our services. This estimate is valid for 30 days from the date of issue. Any changes to the scope of work may result in a revised estimate. Please contact us with any questions.",
  notes: "We appreciate your business!\nIf you have any questions, please reach out to our team.",
  include: { labor: true, materials: true, equipment: true, tax: true, discount: true, notes: true },
  numberFormat: "EST-(YYYY)-(MM)-(####)",
  invTemplate: "Modern Roofing Invoice",
  invTerms: "Payment is due within the stated period. Late payments may incur a service charge. Please quote the invoice number with your payment.",
  invNotes: "Thank you for your business!\nPlease reach out if you have any questions about this invoice.",
  invInclude: { labor: true, materials: true, equipment: true, tax: true, discount: true, notes: true },
  taxEnabled: true,
  taxCalculation: "after-discount",
  taxAppliesTo: "both",
  methods: { bank: true, card: true, cash: false, cheque: false, other: false },
  instructions: "Please make payments via bank transfer. Include your invoice number as the payment reference.",
};

interface Step5Deco {
  defaultRole: string;
  roleSwitches: boolean[];
}

const DEFAULT_STEP5_DECO: Step5Deco = {
  defaultRole: "Team Member",
  roleSwitches: [true, true, true, true, true, false, true, false],
};

/* ---------------- Particle canvas behind each step panel (reference design) ---------------- */

function ObParticles({ active }: { active: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const parent = canvas?.parentElement;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !parent || !ctx) return;

    const COLORS = ["99, 102, 241", "124, 58, 237", "37, 99, 235", "16, 185, 129"];
    let dots: Array<{ x: number; y: number; r: number; vx: number; vy: number; c: string; a: number }> = [];
    let width = 0;
    let height = 0;
    let rafId: number | null = null;

    const size = () => {
      const rect = parent.getBoundingClientRect();
      width = canvas.width = Math.max(320, Math.floor(rect.width));
      height = canvas.height = Math.max(320, Math.floor(parent.scrollHeight || rect.height));
    };
    const seed = () => {
      dots = [];
      const count = Math.min(42, Math.max(18, Math.floor((width * height) / 46000)));
      for (let i = 0; i < count; i += 1) {
        dots.push({
          x: Math.random() * width,
          y: Math.random() * height,
          r: 1.5 + Math.random() * 3.5,
          vx: (Math.random() - 0.5) * 0.35,
          vy: (Math.random() - 0.5) * 0.35,
          c: COLORS[i % COLORS.length],
          a: 0.14 + Math.random() * 0.3,
        });
      }
    };
    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      for (let i = 0; i < dots.length; i += 1) {
        const d = dots[i];
        d.x += d.vx;
        d.y += d.vy;
        if (d.x < 0 || d.x > width) d.vx *= -1;
        if (d.y < 0 || d.y > height) d.vy *= -1;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${d.c},${d.a})`;
        ctx.fill();
        for (let j = i + 1; j < dots.length; j += 1) {
          const o = dots[j];
          const dx = d.x - o.x;
          const dy = d.y - o.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 120) {
            ctx.beginPath();
            ctx.moveTo(d.x, d.y);
            ctx.lineTo(o.x, o.y);
            ctx.strokeStyle = `rgba(124, 58, 237, ${0.12 * (1 - dist / 120)})`;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      }
      rafId = requestAnimationFrame(draw);
    };

    if (active) {
      size();
      seed();
      draw();
    }

    const observer = window.ResizeObserver
      ? new ResizeObserver(() => {
          if (active) {
            size();
            seed();
          }
        })
      : null;
    if (observer) observer.observe(parent);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      observer?.disconnect();
    };
  }, [active]);

  return <canvas ref={canvasRef} className="ob-anim-canvas" aria-hidden="true" />;
}

/* ---------------- Address autocomplete styled as reference ob-input ---------------- */

function ObAddressInput({
  value,
  onValueChange,
  placeholder,
  label,
}: {
  value: string;
  onValueChange: (next: string) => void;
  placeholder?: string;
  label: string;
}) {
  const [suggestions, setSuggestions] = useState<Array<{ description: string; placeId: string }>>([]);
  const [isOpen, setIsOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    const handleMouseDown = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleMouseDown);
    return () => document.removeEventListener("mousedown", handleMouseDown);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleChange = (next: string) => {
    onValueChange(next);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    if (next.trim().length < 3) {
      setSuggestions([]);
      setIsOpen(false);
      return;
    }
    timerRef.current = window.setTimeout(async () => {
      try {
        const results = await getOnboardingAddressSuggestions(next.trim());
        setSuggestions(results);
        setIsOpen(results.length > 0);
      } catch {
        setSuggestions([]);
        setIsOpen(false);
      }
    }, 300);
  };

  return (
    <div className="ob-input-wrap" ref={wrapRef}>
      <span className="in-ico">{PIN_ICON}</span>
      <input
        className="ob-input"
        type="text"
        value={value}
        placeholder={placeholder}
        aria-label={label}
        autoComplete="off"
        onChange={(event) => handleChange(event.target.value)}
      />
      {isOpen && suggestions.length > 0 ? (
        <div
          style={{
            position: "absolute",
            top: 46,
            left: 0,
            right: 0,
            zIndex: 30,
            background: "#fff",
            border: "1px solid #E5E9F2",
            borderRadius: 12,
            boxShadow: "0 14px 34px rgba(15,23,42,0.14)",
            maxHeight: 220,
            overflowY: "auto",
          }}
        >
          {suggestions.map((suggestion, index) => (
            <button
              key={`${suggestion.placeId}-${index}`}
              type="button"
              onMouseDown={(event) => {
                event.preventDefault();
                onValueChange(suggestion.description);
                setSuggestions([]);
                setIsOpen(false);
              }}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                width: "100%",
                textAlign: "left",
                padding: "10px 12px",
                fontSize: 12.5,
                color: "#334155",
                background: "#fff",
                borderBottom: index === suggestions.length - 1 ? "none" : "1px solid #F1F4F9",
              }}
            >
              <span style={{ width: 14, height: 14, color: "#2563EB", flexShrink: 0, display: "inline-flex" }}>{PIN_ICON}</span>
              {suggestion.description}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/* ---------------- Wizard page ---------------- */

type CompanyProfile = NonNullable<OnboardingPayload["companyProfile"]>;
type BusinessProfile = NonNullable<OnboardingPayload["businessProfile"]>;
type InvoiceSettings = NonNullable<OnboardingPayload["invoiceSettings"]>;
type WorkflowSettings = NonNullable<OnboardingPayload["workflowSettings"]>;
type WizardSettings = OnboardingPayload["settings"];
type InviteRow = { key: number; email: string; role: TeamRoleValue; error: string };

const FALLBACK_TIMEZONES = [
  "America/Toronto",
  "America/Vancouver",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "Asia/Kolkata",
  "Asia/Tokyo",
  "Asia/Shanghai",
  "Australia/Sydney",
  "UTC",
];

function timezoneOptions(): string[] {
  const intlWithSupport = Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] };
  try {
    if (typeof intlWithSupport.supportedValuesOf === "function") {
      const list = intlWithSupport.supportedValuesOf("timeZone");
      if (list.length) return list;
    }
  } catch {
    /* fall through to the curated list */
  }
  return FALLBACK_TIMEZONES;
}

const AVATAR_TONES = ["av-blue", "av-violet", "av-green", "av-orange", "av-sky"];

const RTYPE_CARDS: Array<{ title: string; sub: string; icon: ReactNode; tone?: string }> = [
  {
    title: "Residential Roofing",
    sub: "Homes, townhouses, and residential properties.",
    icon: <Ico>{HOUSE_ICON}</Ico>,
  },
  {
    title: "Commercial Roofing",
    sub: "Businesses, warehouses and commercial buildings.",
    icon: (
      <Ico>
        <path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" />
        <path d="M9 6h.01M15 6h.01M9 10h.01M15 10h.01M9 14h.01M15 14h.01M8 22v-4h8v4" />
      </Ico>
    ),
    tone: "ico-blue",
  },
  {
    title: "Industrial Roofing",
    sub: "Factories, plants and industrial facilities.",
    icon: (
      <Ico>
        <path d="M2 20a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8l-7 5V8l-7 5V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" />
        <path d="M17 18h1M12 18h1M7 18h1" />
      </Ico>
    ),
    tone: "ico-indigo",
  },
];

const GROWTH_ART_SVG = (
  <svg className="ob-growth-art" viewBox="0 0 320 260" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="gaSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#EAF1FE" /><stop offset="1" stopColor="#F4EEFC" /></linearGradient>
      <linearGradient id="gaRoof" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#3B82F6" /><stop offset="1" stopColor="#7C3AED" /></linearGradient>
      <linearGradient id="gaBar" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#93C5FD" /><stop offset="1" stopColor="#2563EB" /></linearGradient>
    </defs>
    <circle cx="230" cy="150" r="120" fill="url(#gaSky)" opacity="0.7" />
    <ellipse cx="120" cy="52" rx="26" ry="12" fill="#fff" opacity="0.8" />
    <ellipse cx="150" cy="46" rx="20" ry="10" fill="#fff" opacity="0.7" />
    <path d="M60 200C110 190 150 150 200 90" stroke="#7C3AED" strokeWidth="4" strokeLinecap="round" fill="none" opacity="0.85" />
    <polyline points="186 92 202 88 200 104" fill="none" stroke="#7C3AED" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    <rect x="70" y="176" width="16" height="34" rx="4" fill="url(#gaBar)" opacity="0.85" />
    <rect x="94" y="158" width="16" height="52" rx="4" fill="url(#gaBar)" opacity="0.85" />
    <rect x="118" y="136" width="16" height="74" rx="4" fill="url(#gaBar)" opacity="0.85" />
    <g transform="translate(168 150)">
      <rect x="12" y="34" width="86" height="56" rx="4" fill="#fff" stroke="#C7D2E5" strokeWidth="2" />
      <path d="M4 38L55 6l51 32z" fill="url(#gaRoof)" />
      <rect x="30" y="56" width="20" height="34" rx="2" fill="#DBEAFE" />
      <rect x="60" y="56" width="24" height="20" rx="2" fill="#BFDBFE" />
    </g>
    <g transform="translate(232 96)">
      <path d="M20 0l18 7v13c0 12-8 19-18 24C10 46 2 39 2 27V7z" fill="#10B981" opacity="0.9" />
      <polyline points="12 22 18 28 30 15" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    </g>
    <circle cx="60" cy="120" r="14" fill="#fff" stroke="#DBEAFE" strokeWidth="2" />
    <path d="M54 120h12M60 114v12" stroke="#2563EB" strokeWidth="2.4" strokeLinecap="round" />
    <circle cx="286" cy="188" r="12" fill="#fff" stroke="#EDE4FB" strokeWidth="2" />
    <path d="M281 188l4 4 7-8" stroke="#7C3AED" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const AUTOMATION_BANNER = (
  <div className="ob-automation-art">
    <div className="aa-left">
      <div className="aa-head">
        <span className="aa-rocket"><Ico>{ROCKET_ICON}</Ico></span>
        <div>
          <div className="t">Automate. Organize. Grow.</div>
          <div className="s">Your workflow is the engine behind every successful job. Set it up today and save hours every week.</div>
        </div>
      </div>
      <div className="aa-benefits">
        <div className="aa-b">
          <span className="b-ic">
            <Ico sw={2}>
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82 2 2 0 1 1-2.83 2.83 1.65 1.65 0 0 0-2.82 1.18V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33 2 2 0 1 1-2.83-2.83 1.65 1.65 0 0 0 .33-1.82A1.65 1.65 0 0 0 3 13.5 2 2 0 0 1 3 9h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82 2 2 0 1 1 2.83-2.83A1.65 1.65 0 0 0 9 4.6 1.65 1.65 0 0 0 10 3.09V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33 2 2 0 1 1 2.83 2.83A1.65 1.65 0 0 0 19.4 9c.14.61.68 1.05 1.31 1.05H21a2 2 0 0 1 0 4h-.09c-.63 0-1.17.44-1.31 1.05z" />
            </Ico>
          </span>More Efficiency
        </div>
        <div className="aa-b">
          <span className="b-ic"><Ico><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></Ico></span>Better Communication
        </div>
        <div className="aa-b">
          <span className="b-ic">
            <Ico>
              <circle cx="12" cy="12" r="9" />
              <path d="M8 14s1.5 2 4 2 4-2 4-2" />
              <line x1="9" y1="9" x2="9.01" y2="9" />
              <line x1="15" y1="9" x2="15.01" y2="9" />
            </Ico>
          </span>Happier Customers
        </div>
        <div className="aa-b">
          <span className="b-ic">
            <Ico>
              <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
              <polyline points="17 6 23 6 23 12" />
            </Ico>
          </span>More Revenue
        </div>
      </div>
    </div>
    <div className="aa-right">
      <div className="aa-flow">
        <span className="aa-chip">
          <Ico>{USER_ICON}</Ico>Lead
        </span>
        <span className="aa-arrow">â†’</span>
        <span className="aa-chip">
          <Ico>
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
          </Ico>Estimate
        </span>
        <span className="aa-arrow">â†’</span>
        <span className="aa-chip">
          <Ico>
            <rect x="2" y="7" width="20" height="14" rx="2" />
            <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
          </Ico>Job
        </span>
        <span className="aa-arrow">â†’</span>
        <span className="aa-chip">
          <Ico>
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
          </Ico>Invoice
        </span>
      </div>
      <svg className="aa-illus" viewBox="0 0 300 180" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="wbRoof" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#3B82F6" /><stop offset="1" stopColor="#7C3AED" /></linearGradient>
          <linearGradient id="wbBar" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#93C5FD" /><stop offset="1" stopColor="#2563EB" /></linearGradient>
        </defs>
        <circle cx="150" cy="110" r="86" fill="#EAF1FE" opacity="0.7" />
        <ellipse cx="70" cy="40" rx="24" ry="10" fill="#fff" opacity="0.8" />
        <ellipse cx="96" cy="34" rx="18" ry="8" fill="#fff" opacity="0.7" />
        <g transform="translate(70 78)">
          <rect x="10" y="30" width="80" height="50" rx="4" fill="#fff" stroke="#C7D2E5" strokeWidth="2" />
          <path d="M2 34L50 6l48 28z" fill="url(#wbRoof)" />
          <rect x="26" y="50" width="18" height="30" rx="2" fill="#DBEAFE" />
          <rect x="54" y="50" width="22" height="18" rx="2" fill="#BFDBFE" />
        </g>
        <rect x="188" y="118" width="14" height="30" rx="3" fill="url(#wbBar)" />
        <rect x="208" y="102" width="14" height="46" rx="3" fill="url(#wbBar)" />
        <rect x="228" y="84" width="14" height="64" rx="3" fill="url(#wbBar)" />
        <path d="M186 108C210 100 232 78 250 56" stroke="#7C3AED" strokeWidth="3.4" strokeLinecap="round" fill="none" />
        <polyline points="238 58 251 54 249 67" fill="none" stroke="#7C3AED" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="230" cy="40" r="16" fill="#fff" stroke="#EDE4FB" strokeWidth="2" />
        <path d="M224 40l4 4 8-9" stroke="#7C3AED" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  </div>
);

const SELECT_CAR_CHEV = <span className="sel-car"><ChevD /></span>;

export default function OnboardingPage() {
  const navigate = useNavigate();
  const { toast } = useToast();

  const [tenant, setTenant] = useState<TenantAccessPayload | null>(null);
  const [payload, setPayload] = useState<OnboardingPayload | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [logoPreviewUrl, setLogoPreviewUrl] = useState<string | null>(null);
  const [showValidation, setShowValidation] = useState(false);
  const [invitationResults, setInvitationResults] = useState<NonNullable<TenantOnboardingApiResponse["invitationResults"]>>([]);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  /* reference-UI state */
  const [openDD, setOpenDD] = useState<string | null>(null);
  const [navOpen, setNavOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(true);
  const [maxVisited, setMaxVisited] = useState(0);
  const [autosaveLabel, setAutosaveLabel] = useState("Autosaved just now");
  const [rtypeIdx, setRtypeIdx] = useState(0);
  const [s4tab, setS4tab] = useState<"est" | "inv" | "tax" | "pay">("est");
  const [s5tab, setS5tab] = useState<"t-invite" | "t-members" | "t-roles" | "t-history">("t-invite");
  const [sendFlash, setSendFlash] = useState(false);
  const [newInvites, setNewInvites] = useState<InviteRow[]>([{ key: 0, email: "", role: "manager", error: "" }]);
  const [step4Deco, patchStep4Deco] = useLocalState<Step4Deco>("zodo_roofing_onboarding_step4", DEFAULT_STEP4_DECO);
  const [step5Deco, patchStep5Deco] = useLocalState<Step5Deco>("zodo_roofing_onboarding_step5", DEFAULT_STEP5_DECO);
  const [aboutDeco, patchAboutDeco] = useLocalState<{ text: string }>("zodo_roofing_onboarding_step2_about", {
    text: "We specialize in high-quality roofing solutions for residential and commercial properties. Fast, reliable and professional service.",
  });
  const dragRef = useRef<{ ti: number; i: number } | null>(null);
  const contentRef = useRef<HTMLElement | null>(null);
  const templatesRef = useRef<HTMLDivElement | null>(null);
  const tzOptions = useMemo(() => timezoneOptions(), []);

  const plan = tenant?.plan || "standard";
  const steps = useMemo(() => buildSteps(plan), [plan]);
  const currentStep = steps[stepIndex] || steps[0];
  const selectedFeatures = useMemo(
    () => resolveEnabledFeaturePreview(payload?.modules || []),
    [payload?.modules]
  );
  const allowedModules = useMemo(() => getAllowedOnboardingModules(plan), [plan]);
  const currentStepError = payload ? getStepError(currentStep?.id || "brand", payload) : null;

  const totalDataSteps = Math.max(steps.length - 1, 1);
  const displayStep = Math.min(stepIndex + 1, totalDataSteps);
  const isCompleteStep = currentStep?.id === "complete";
  const percent = isCompleteStep
    ? 100
    : Math.min(100, Math.round(((stepIndex + 1) / totalDataSteps) * 100));
  const ringOffset = (138.2 - (138.2 * percent) / 100).toFixed(1);
  const stepModeClass =
    currentStep?.id === "invoice"
      ? "step4-mode"
      : currentStep?.id === "team"
        ? "step5-mode"
        : currentStep?.id === "templates"
          ? "step6-mode"
          : currentStep?.id === "complete"
            ? "step7-mode"
            : "";

  const heroTitle =
    currentStep?.id === "invoice"
      ? { l1: "Estimate & Invoice Defaults", l2: "" }
      : currentStep?.id === "templates"
        ? { l1: "Job Templates", l2: "" }
        : { l1: "Build your", l2: "roofing workspace" };
  const heroSubText =
    currentStep?.id === "invoice"
      ? "Set up your default templates, tax settings, payment terms and more to save time and keep your estimates & invoices consistent and professional."
      : currentStep?.id === "templates"
        ? "Preload repeatable repair and replacement task plans for faster, consistent job delivery."
        : "Complete a few simple steps to set up your workspace. This will power your estimates, invoices, jobs and customer communication.";
  const growthLabels =
    currentStep?.id === "templates"
      ? ["Save Time", "Work Smarter", "Get More Jobs!"]
      : ["More Leads", "More Jobs", "More Growth"];

  useEffect(() => {
    if (!getAccessToken()) {
      navigate("/login", { replace: true });
      return;
    }

    let cancelled = false;

    const load = async () => {
      try {
        const response = await getTenantOnboarding();
        const data = response?.data as TenantOnboardingApiResponse | undefined;

        if (!data?.tenant || cancelled) {
          return;
        }

        const incomingPayload = mergeIncomingPayload(data.tenant.plan, data.onboarding);
        if (incomingPayload.invoiceSettings && !incomingPayload.invoiceSettings.taxCountry) {
          incomingPayload.invoiceSettings.taxCountry = COUNTRIES.find((country) =>
            country.code === data.tenant.country || country.name === data.tenant.country)?.code || "";
        }
        if (!incomingPayload.companyProfile?.companyName?.trim()) {
          incomingPayload.companyProfile = {
            ...(incomingPayload.companyProfile || {
              companyName: "",
              domain: "",
              email: "",
              phone: "",
              address: "",
              taxId: "",
            }),
            companyName: data.tenant.name,
          };
        }

        setTenant(data.tenant);
        setPayload(incomingPayload);
        setInvitationResults(data.invitationResults || []);
        setAvailableFeatures(normalizeEnabledFeatures(data.tenant.availableFeatures));
        setOnboardingCompleted(data.tenant.onboardingCompleted === true);

        if (data.tenant.onboardingCompleted) {
          setEnabledFeatures(normalizeEnabledFeatures(data.tenant.enabledFeatures));
          updateStoredTenant(data.tenant);
          const lastIdx = buildSteps(data.tenant.plan).length - 1;
          setStepIndex(lastIdx);
          setMaxVisited(lastIdx);
        }
      } catch (error: any) {
        if (!cancelled) {
          toast({
            title: "Unable to load onboarding",
            description:
              error?.response?.data?.message ||
              error?.message ||
              "Please refresh and try again.",
            variant: "destructive",
          });
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [navigate, toast]);

  useEffect(() => {
    return () => {
      if (logoPreviewUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(logoPreviewUrl);
      }
    };
  }, [logoPreviewUrl]);

  /* close every ob-dd on outside mousedown (reference behaviour) */
  useEffect(() => {
    const close = () => setOpenDD(null);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  /* scroll content back to top on step change (reference goToStep) */
  useEffect(() => {
    contentRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }, [stepIndex]);

  useEffect(() => {
    setMaxVisited((current) => Math.max(current, stepIndex));
  }, [stepIndex]);

  /* clear draggable attributes after any mouse release (task drag) */
  useEffect(() => {
    const cleanup = () => {
      templatesRef.current
        ?.querySelectorAll('.ob6-task[draggable="true"]')
        .forEach((row) => row.removeAttribute("draggable"));
    };
    document.addEventListener("mouseup", cleanup);
    return () => document.removeEventListener("mouseup", cleanup);
  }, []);

  const markAutosaved = () => setAutosaveLabel("Autosaved just now");

  const patchCompany = (next: Partial<CompanyProfile>) => {
    setPayload((current) =>
      current ? { ...current, companyProfile: { ...current.companyProfile!, ...next } } : current
    );
    markAutosaved();
  };

  const patchBusiness = (next: Partial<BusinessProfile>) => {
    setPayload((current) =>
      current ? { ...current, businessProfile: { ...current.businessProfile!, ...next } } : current
    );
    markAutosaved();
  };

  const patchSettings = (next: Partial<WizardSettings>) => {
    setPayload((current) =>
      current ? { ...current, settings: { ...current.settings, ...next } } : current
    );
    markAutosaved();
  };

  const patchInvoice = (next: Partial<InvoiceSettings>) => {
    setPayload((current) =>
      current ? { ...current, invoiceSettings: { ...current.invoiceSettings!, ...next } } : current
    );
    markAutosaved();
  };

  const patchWorkflow = (next: Partial<WorkflowSettings>) => {
    setPayload((current) =>
      current ? { ...current, workflowSettings: { ...current.workflowSettings!, ...next } } : current
    );
    markAutosaved();
  };

  const toggleModule = (moduleId: OnboardingModuleId) => {
    setPayload((current) => {
      if (!current) return current;
      const modules = current.modules.includes(moduleId)
        ? current.modules.filter((id) => id !== moduleId)
        : [...current.modules, moduleId];
      return { ...current, modules };
    });
    markAutosaved();
  };

  const toggleService = (service: RoofingServiceValue) => {
    setPayload((current) => {
      if (!current) return current;
      const services = current.businessProfile?.services?.includes(service)
        ? current.businessProfile.services.filter((s) => s !== service)
        : [...(current.businessProfile?.services || []), service];
      return { ...current, businessProfile: { ...current.businessProfile!, services } };
    });
    markAutosaved();
  };

  const goNext = async () => {
    if (!payload || !tenant) return;

    if (currentStep.id !== "complete" && currentStepError) {
      setShowValidation(true);
      return;
    }

    if (stepIndex === steps.length - 2) {
      setIsSaving(true);
      try {
        const response = await completeTenantOnboarding(sanitizePayload(plan, payload));
        const data = response?.data as TenantOnboardingApiResponse | undefined;

        if (!data?.tenant) {
          throw new Error(response?.message || "Onboarding could not be completed.");
        }

        setTenant(data.tenant);
        setPayload(mergeIncomingPayload(data.tenant.plan, data.onboarding));
        setInvitationResults(data.invitationResults || []);
        setAvailableFeatures(normalizeEnabledFeatures(data.tenant.availableFeatures));
        setEnabledFeatures(normalizeEnabledFeatures(data.tenant.enabledFeatures));
        clearOnboardingData();
        setOnboardingCompleted(true);
        updateStoredTenant(data.tenant);
        offerGuidanceAfterSetup();
        setShowValidation(false);
        setStepIndex(steps.length - 1);

        toast({
          title: "Workspace ready",
          description: "Your CRM is configured and ready to go.",
        });
      } catch (error: any) {
        toast({
          title: "Could not finish onboarding",
          description:
            error?.response?.data?.message ||
            error?.message ||
            "Please try again.",
          variant: "destructive",
        });
      } finally {
        setIsSaving(false);
      }
      return;
    }

    setShowValidation(false);
    setStepIndex((current) => Math.min(current + 1, steps.length - 1));
  };

  const goBack = () => {
    setShowValidation(false);
    setStepIndex((current) => Math.max(current - 1, 0));
  };

  const goSlide = (idx: number) => {
    if (idx < 0 || idx > steps.length - 1 || idx > maxVisited) return;
    setShowValidation(false);
    setStepIndex(idx);
    setNavOpen(false);
  };

  const handleLogoUpload = async (file: File) => {
    if (file.size > MAX_COMPANY_LOGO_SIZE_BYTES) {
      toast({
        title: "Upload failed",
        description: "Please upload a logo image smaller than 2MB.",
        variant: "destructive",
      });
      if (logoInputRef.current) {
        logoInputRef.current.value = "";
      }
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    setLogoPreviewUrl((current) => {
      if (current?.startsWith("blob:")) URL.revokeObjectURL(current);
      return previewUrl;
    });
    setIsUploadingLogo(true);
    try {
      const branding = await uploadCompanyLogo(file);
      pushWorkspaceBranding(branding);
      setLogoPreviewUrl(branding.logoUrl || previewUrl);
      toast({ title: "Logo uploaded", description: "Your company logo is ready for invoices and estimates." });
    } catch (error: any) {
      setLogoPreviewUrl(null);
      toast({
        title: "Upload failed",
        description: error?.response?.data?.message || error?.message || "Could not upload the company logo.",
        variant: "destructive",
      });
    } finally {
      if (logoInputRef.current) {
        logoInputRef.current.value = "";
      }
      setIsUploadingLogo(false);
      markAutosaved();
    }
  };

  const updateTemplate = (index: number, patch: Partial<OnboardingJobTemplate>) => {
    setPayload((current) =>
      current
        ? {
            ...current,
            jobTemplates: (current.jobTemplates || []).map((template, rowIndex) =>
              rowIndex === index ? { ...template, ...patch } : template
            ),
          }
        : current
    );
    markAutosaved();
  };

  const updateTemplateTask = (
    templateIndex: number,
    taskIndex: number,
    patch: Partial<OnboardingJobTemplate["tasks"][number]>
  ) => {
    setPayload((current) =>
      current
        ? {
            ...current,
            jobTemplates: (current.jobTemplates || []).map((template, rowIndex) =>
              rowIndex === templateIndex
                ? {
                    ...template,
                    tasks: template.tasks.map((task, itemIndex) =>
                      itemIndex === taskIndex ? { ...task, ...patch } : task
                    ),
                  }
                : template
            ),
          }
        : current
    );
    markAutosaved();
  };

  const addTemplate = () => {
    setPayload((current) =>
      current
        ? {
            ...current,
            jobTemplates: [
              ...(current.jobTemplates || []),
              {
                name: "New Job Template",
                jobType: "REPAIR",
                defaultTimeline: 1,
                crewSize: 2,
                tasks: [{ title: "", offsetDays: 0, estimatedMinutes: 60 }],
              },
            ],
          }
        : current
    );
    markAutosaved();
    window.setTimeout(() => {
      const box = templatesRef.current;
      if (!box) return;
      const cards = box.querySelectorAll(".ob6-tpl");
      const last = cards[cards.length - 1];
      if (last) {
        last.scrollIntoView({ behavior: "smooth", block: "center" });
        const nameInput = last.querySelector<HTMLInputElement>('input[data-field="name"]');
        if (nameInput) {
          nameInput.focus();
          nameInput.select();
        }
      }
    }, 60);
  };

  const deleteTemplate = (index: number) => {
    if (!window.confirm("Delete this job template? This cannot be undone.")) return;
    setPayload((current) =>
      current
        ? { ...current, jobTemplates: (current.jobTemplates || []).filter((_, i) => i !== index) }
        : current
    );
    markAutosaved();
  };

  const addTemplateTask = (ti: number) => {
    setPayload((current) =>
      current
        ? {
            ...current,
            jobTemplates: (current.jobTemplates || []).map((tpl, idx) =>
              idx === ti
                ? { ...tpl, tasks: [...tpl.tasks, { title: "", offsetDays: 0, estimatedMinutes: 60 }] }
                : tpl
            ),
          }
        : current
    );
    markAutosaved();
  };

  const removeTemplateTask = (ti: number, taskIndex: number) => {
    setPayload((current) =>
      current
        ? {
            ...current,
            jobTemplates: (current.jobTemplates || []).map((tpl, idx) =>
              idx === ti ? { ...tpl, tasks: tpl.tasks.filter((_, i) => i !== taskIndex) } : tpl
            ),
          }
        : current
    );
    markAutosaved();
  };

  const reorderTemplateTasks = (ti: number, from: number, to: number) => {
    setPayload((current) => {
      if (!current) return current;
      return {
        ...current,
        jobTemplates: (current.jobTemplates || []).map((tpl, idx) => {
          if (idx !== ti) return tpl;
          const tasks = [...tpl.tasks];
          const [moved] = tasks.splice(from, 1);
          tasks.splice(to, 0, moved);
          return { ...tpl, tasks };
        }),
      };
    });
    markAutosaved();
  };

  /* team invites (reference step 5 behaviours, payload-backed) */
  const updateInviteRow = (key: number, next: Partial<InviteRow>) => {
    setNewInvites((rows) => rows.map((row) => (row.key === key ? { ...row, ...next, error: "" } : row)));
  };

  const addInviteRow = () => {
    setNewInvites((rows) => [...rows, { key: Date.now(), email: "", role: "manager", error: "" }]);
  };

  const removeInviteRow = (key: number) => {
    setNewInvites((rows) => (rows.length > 1 ? rows.filter((row) => row.key !== key) : rows));
  };

  const inviteResultFor = (email: string) =>
    invitationResults.find((result) => result.email.toLowerCase() === email.toLowerCase());

  const updateInviteRole = (index: number, role: TeamRoleValue) => {
    setPayload((current) =>
      current
        ? { ...current, teamInvites: current.teamInvites.map((invite, i) => (i === index ? { ...invite, role } : invite)) }
        : current
    );
    markAutosaved();
  };

  const removeInvite = (index: number) => {
    setPayload((current) =>
      current
        ? { ...current, teamInvites: current.teamInvites.filter((_, i) => i !== index) }
        : current
    );
    markAutosaved();
  };

  const hasValidInviteRow = newInvites.some((row) => EMAIL_REGEX.test(row.email.trim()));

  const sendInvites = () => {
    if (!payload) return;
    const existing = new Set(payload.teamInvites.map((invite) => invite.email.toLowerCase()));
    const added: Array<{ email: string; role: TeamRoleValue }> = [];
    let hasError = false;

    const updatedRows = newInvites.map((row) => {
      const value = row.email.trim();
      if (!value) return { ...row, error: "" };
      if (!EMAIL_REGEX.test(value)) {
        hasError = true;
        return { ...row, error: "invalid" };
      }
      const normalized = value.toLowerCase();
      if (existing.has(normalized) || added.some((item) => item.email === normalized)) {
        hasError = true;
        return { ...row, error: "dup" };
      }
      added.push({ email: normalized, role: row.role });
      return { ...row, email: "", error: "" };
    });

    if (!added.length) {
      setNewInvites(updatedRows);
      return;
    }

    setPayload((current) =>
      current ? { ...current, teamInvites: [...current.teamInvites, ...added] } : current
    );
    setNewInvites(hasError ? updatedRows : [{ key: 0, email: "", role: "manager", error: "" }]);
    setSendFlash(true);
    window.setTimeout(() => setSendFlash(false), 1800);
    markAutosaved();
  };

  const teamMetrics = useMemo(() => {
    const invites = payload?.teamInvites || [];
    return {
      members: invites.length + 1,
      pending: invites.filter((invite) => {
        const result = invitationResults.find((r) => r.email.toLowerCase() === invite.email.toLowerCase());
        return !result || !result.sent;
      }).length,
      managers: invites.filter((invite) => invite.role === "manager").length,
      admins: invites.filter((invite) => invite.role === "admin").length,
    };
  }, [payload?.teamInvites, invitationResults]);

  const stepOfLabel = isCompleteStep ? "Your workspace is ready!" : `Step ${displayStep} of ${totalDataSteps}`;
  const continueLabel = isCompleteStep
    ? "Go to Dashboard"
    : stepIndex === steps.length - 2
      ? isSaving
        ? "Saving..."
        : "Finish Setup"
      : "Continue";
  const nextDisabled = isSaving || (currentStep.id !== "team" && Boolean(currentStepError));

  if (isLoading || !tenant || !payload) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(160deg,#F5F8FF 0%,#F7F4FF 60%,#EFF5FF 100%)",
          fontFamily: "Inter, sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 14,
            padding: "18px 26px",
            borderRadius: 999,
            background: "rgba(255,255,255,0.9)",
            border: "1px solid #E5E9F2",
            boxShadow: "0 18px 44px rgba(15,23,42,0.12)",
            fontSize: 14,
            fontWeight: 600,
            color: "#334155",
          }}
        >
          <svg width="26" height="26" viewBox="0 0 52 52" style={{ animation: "obSpin 1s linear infinite" }}>
            <defs>
              <linearGradient id="obGradLoad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#2563EB" />
                <stop offset="1" stopColor="#7C3AED" />
              </linearGradient>
            </defs>
            <circle cx="26" cy="26" r="22" fill="none" stroke="url(#obGradLoad)" strokeWidth="6" strokeLinecap="round" strokeDasharray="100 38.2" />
          </svg>
          <img src={zodoFavicon} alt="" style={{ width: 22, height: 22 }} />
          Loading your workspace setup...
          <style>{"@keyframes obSpin { to { transform: rotate(360deg); } }"}</style>
        </div>
      </div>
    );
  }

  const company = payload.companyProfile!;
  const business = payload.businessProfile!;
  const invoice = payload.invoiceSettings!;
  const workflow = payload.workflowSettings!;
  const settings = payload.settings;
  const templates = payload.jobTemplates || [];
  const workspaceName = tenant.name || company.companyName || "Your Workspace";
  const countryLabel = tenant.country || "Canada";
  const previewLogoUrl = logoPreviewUrl;
  const toggleSwitchBase = "ob-switch";

  return (
    <div className={`zodo-onboard ${stepModeClass} ${navOpen ? "nav-open" : ""}`.trim()}>
      {/* ============================ SIDEBAR ============================ */}
      <aside className="ob-sidebar">
        <div className="ob-brand">
          <img src={zodoFavicon} alt="ZODO" />
          <div className="ob-brand-txt">
            <div className="b1">ZODO CRM</div>
            <div className="b2">Roofing CRM</div>
          </div>
        </div>

        <div
          className={`ob-ws ob-dd ${openDD === "ws-side" ? "open" : ""}`}
          onMouseDown={(event) => {
            event.stopPropagation();
            setOpenDD(openDD === "ws-side" ? null : "ws-side");
          }}
        >
          <div className="ws-ico"><Ico>{HOUSE_ICON}</Ico></div>
          <div className="ws-txt">
            <div className="t">{workspaceName}</div>
            <div className="s">Main Workspace</div>
          </div>
          <span className="ws-arrow"><ChevD /></span>
          <div className="ob-dd-menu">
            <a href="#/" onClick={(event) => event.preventDefault()}><Ico>{HOUSE_ICON}</Ico>{workspaceName}</a>
            <a href="#/" onClick={(event) => event.preventDefault()}><Ico><path d="M12 5v14M5 12h14" /></Ico>Create workspace</a>
          </div>
        </div>

        <div className="ob-journey-title">Onboarding Journey</div>
        <div className="ob-steps">
          {steps.map((step, idx) => {
            const meta = STEP_ICONS[step.id];
            const isActive = idx === stepIndex;
            const isDone = idx < stepIndex;
            return (
              <div
                key={step.id}
                className={`ob-step ${isActive ? "is-active" : ""}`}
                role="button"
                tabIndex={0}
                onClick={() => goSlide(idx)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    goSlide(idx);
                  }
                }}
              >
                <span className="num">{idx + 1}</span>
                <span className={`step-ico ${meta.tone}`}>{meta.icon}</span>
                <div className="step-txt">
                  <div className="st">
                    {STEP_TITLES[step.id]}
                    {isDone ? <span className="done"><Chk /></span> : null}
                  </div>
                  <div className="sd">{STEP_SIDEBAR_DESC[step.id]}</div>
                  {step.id === "templates" ? (
                    <div style={{ marginTop: 6 }}>
                      <span className="ob-badge-opt">Optional</span>
                    </div>
                  ) : null}
                </div>
                {isActive ? <span className="chev"><ChevR /></span> : null}
              </div>
            );
          })}
        </div>

        <div className="ob-progress-card">
          <div className="ob-ring">
            <svg width="52" height="52" viewBox="0 0 52 52">
              <defs>
                <linearGradient id="obGradRing" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor="#2563EB" />
                  <stop offset="1" stopColor="#7C3AED" />
                </linearGradient>
              </defs>
              <circle className="ring-bg" cx="26" cy="26" r="22" fill="none" strokeWidth="6" />
              <circle
                className="ring-fg"
                cx="26"
                cy="26"
                r="22"
                fill="none"
                strokeWidth="6"
                strokeDasharray="138.2"
                strokeDashoffset={ringOffset}
              />
            </svg>
          </div>
          <div className="pc-txt" style={{ flex: 1 }}>
            <div className="t">Setup</div>
            <div className="v">{percent}% complete</div>
            <div className="pc-bar"><i style={{ width: `${percent}%` }} /></div>
          </div>
        </div>

        {helpOpen ? (
          <div className="ob-help">
            <button className="h-close" aria-label="Close" onClick={() => setHelpOpen(false)}>
              <Ico sw={2.4}><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></Ico>
            </button>
            <svg className="robot" viewBox="0 0 64 64" fill="none">
              <rect x="14" y="20" width="36" height="28" rx="10" fill="#DCE7FB" stroke="#2563EB" strokeWidth="2" />
              <circle cx="26" cy="34" r="3.4" fill="#2563EB" /><circle cx="38" cy="34" r="3.4" fill="#2563EB" />
              <path d="M26 42c2.5 2.4 9.5 2.4 12 0" stroke="#7C3AED" strokeWidth="2" strokeLinecap="round" />
              <line x1="32" y1="20" x2="32" y2="12" stroke="#2563EB" strokeWidth="2" /><circle cx="32" cy="10" r="3" fill="#7C3AED" />
              <rect x="8" y="28" width="6" height="12" rx="3" fill="#BBD3F7" /><rect x="50" y="28" width="6" height="12" rx="3" fill="#BBD3F7" />
            </svg>
            <div className="h-txt">
              <div className="t">Need help?</div>
              <div className="s">Our team is here for you</div>
              <a href="#/contact-us" className="support-btn">Get Support <ArrowR /></a>
            </div>
          </div>
        ) : null}

        <div className="ob-version">
          <Ico><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></Ico>
          ZODO CRM v2.1.0
        </div>
      </aside>

      <div className="ob-overlay" onClick={() => setNavOpen(false)} />

      {/* ============================ MAIN ============================ */}
      <div className="ob-main">
        <header className="ob-header">
          <div className="h-left">
            <button className="ob-mobtoggle" aria-label="Menu" onClick={() => setNavOpen((open) => !open)}>
              <Ico sw={2.2}><line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" /></Ico>
            </button>
            <button className="ob-hbtn home" aria-label="Home" onClick={() => navigate("/")}>
              <Ico><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></Ico>
            </button>
            <div
              className={`ob-hbtn ob-dd ${openDD === "ws-head" ? "open" : ""}`}
              onMouseDown={(event) => {
                event.stopPropagation();
                setOpenDD(openDD === "ws-head" ? null : "ws-head");
              }}
            >
              <span style={{ color: "#2563EB" }}>
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                </svg>
              </span>
              {workspaceName}
              <span className="car"><ChevD /></span>
              <div className="ob-dd-menu">
                <a href="#/" onClick={(event) => event.preventDefault()}>{workspaceName}</a>
              </div>
            </div>
            <span className="ob-hdivider" />
            <div
              className={`ob-hbtn ob-dd ${openDD === "country" ? "open" : ""}`}
              onMouseDown={(event) => {
                event.stopPropagation();
                setOpenDD(openDD === "country" ? null : "country");
              }}
            >
              <span style={{ color: "#2563EB", display: "inline-flex", width: 20, height: 16 }}>
                <svg viewBox="0 0 24 24" width="18" height="14" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="9" /><line x1="3" y1="12" x2="21" y2="12" />
                  <path d="M12 3a15 15 0 0 1 0 18 15 15 0 0 1 0-18z" />
                </svg>
              </span>
              {countryLabel}
              <span className="car"><ChevD /></span>
              <div className="ob-dd-menu">
                <a href="#/" onClick={(event) => event.preventDefault()}>Canada</a>
                <a href="#/" onClick={(event) => event.preventDefault()}>United States</a>
              </div>
            </div>
          </div>
          <div className="h-right">
            <span className="ob-autosave"><span className="dot"><Chk /></span>{autosaveLabel}</span>
            <a href="#/contact-us" className="ob-help-link"><span className="q">?</span>Help</a>
            <button className="ob-bell" aria-label="Notifications">
              <Ico>
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </Ico>
              <span className="badge">3</span>
            </button>
            <div
              className={`ob-user ob-dd ${openDD === "user" ? "open" : ""}`}
              onMouseDown={(event) => {
                event.stopPropagation();
                setOpenDD(openDD === "user" ? null : "user");
              }}
            >
              <span className="avatar">{initialsOf(workspaceName)}</span>
              <div className="u-txt">
                <div className="n">Admin</div>
                <div className="r">Administrator</div>
              </div>
              <span className="car"><ChevD /></span>
              <div className="ob-dd-menu" style={{ left: "auto", right: 0 }}>
                <a href="#/sign-in" onClick={(event) => event.preventDefault()}>My Profile</a>
                <a href="#/sign-in" onClick={(event) => event.preventDefault()}>Sign out</a>
              </div>
            </div>
          </div>
        </header>

        <main className="ob-content" ref={contentRef}>
          <section className="ob-hero">
            <div className="hero-art">
              <img className="house" src={heroHouseImg} alt="Roofing workspace illustration" />
            </div>
            <div className="hero-copy">
              <span className="ob-hero-badge">
                <span className="b-ico">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="9" />
                    <polyline points="12 7 12 12 15 14" stroke="#fff" />
                  </svg>
                </span>Onboarding
              </span>
              <h1><span className="l1">{heroTitle.l1}</span><span className="l2">{heroTitle.l2}</span></h1>
              <p className="hero-sub">{heroSubText}</p>
              <div className="ob-hero-progress">
                <div className="hp-top">
                  <span className="step">Step {displayStep} of {totalDataSteps}</span>
                  <span className="sep" />
                  <span className="name">{currentStep.title}</span>
                </div>
                <div className="ob-hero-seg">
                  {Array.from({ length: totalDataSteps }).map((_, idx) => (
                    <i key={idx} className={idx <= stepIndex ? "on" : ""} />
                  ))}
                </div>
              </div>
            </div>

            <div className="ob-float f-leads">
              <span className="f-ico fl-purple">
                <Ico>
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                </Ico>
              </span>
              <span className="f-lbl">Leads</span>
            </div>
            <div className="ob-float f-estimates">
              <span className="f-ico fl-blue">{DOC_LINES_ICON ? <Ico>{DOC_LINES_ICON}</Ico> : null}</span>
              <span className="f-lbl">Estimates</span>
            </div>
            <div className="ob-float f-jobs">
              <span className="f-ico fl-green">
                <Ico>
                  <rect x="2" y="7" width="20" height="14" rx="2" />
                  <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
                </Ico>
              </span>
              <span className="f-lbl">Jobs</span>
            </div>
            <div className="ob-float f-invoices">
              <span className="f-ico fl-orange">
                <Ico>
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                  <line x1="9" y1="15" x2="15" y2="15" />
                </Ico>
              </span>
              <span className="f-lbl">Invoices</span>
            </div>

            <div className="growth">
              <div className="g1">{growthLabels[0]}</div>
              <div className="g2">{growthLabels[1]}</div>
              <div className="g3">{growthLabels[2]}</div>
              <svg viewBox="0 0 40 26" fill="none" stroke="#7C3AED" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M2 24C8 10 24 4 38 6" />
                <polyline points="30 3 38 6 34 13" />
              </svg>
            </div>
          </section>

          <div className="ob-body">
            {showValidation && currentStepError ? (
              <div
                style={{
                  gridColumn: "1 / -1",
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "10px 14px",
                  borderRadius: 12,
                  border: "1px solid #FECACA",
                  background: "#FEF2F2",
                  color: "#B91C1C",
                  fontSize: 13,
                  fontWeight: 600,
                  marginBottom: 4,
                }}
                role="alert"
              >
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
                {currentStepError}
              </div>
            ) : null}

            {/* ============ STEP 1 â€” COMPANY IDENTITY ============ */}
            <div className={`ob-step-panel ${currentStep.id === "brand" ? "is-active" : ""}`} id="stepPanel1">
              <ObParticles active={currentStep.id === "brand"} />
              <div className="ob-form-head">
                <span className="cnum">{steps.findIndex((s) => s.id === "brand") + 1}</span>
                <div className="fh-txt">
                  <h2>Company Identity</h2>
                  <p>Add your business information and branding. This helps customers recognize and trust your company.</p>
                </div>
              </div>

              <div className="ob-logo-sec">
                <div className="ls-head">
                  <span className="ls-ico">
                    <Ico>
                      <rect x="3" y="3" width="18" height="18" rx="2" />
                      <circle cx="8.5" cy="8.5" r="1.5" />
                      <path d="M21 15l-5-5L5 21" />
                    </Ico>
                  </span>
                  <div>
                    <div className="t">Business Logo</div>
                    <div className="s">Upload your company logo (PNG, JPG, SVG). Max size 2MB.</div>
                  </div>
                </div>
                <div className="ob-logo-grid">
                  <div
                    className="ob-dropzone"
                    tabIndex={0}
                    role="button"
                    aria-label="Upload logo"
                    onClick={() => logoInputRef.current?.click()}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        logoInputRef.current?.click();
                      }
                    }}
                    onDragOver={(event) => {
                      event.preventDefault();
                      event.currentTarget.classList.add("drag");
                    }}
                    onDragLeave={(event) => {
                      event.preventDefault();
                      event.currentTarget.classList.remove("drag");
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      event.currentTarget.classList.remove("drag");
                      const file = event.dataTransfer.files && event.dataTransfer.files[0];
                      if (file) void handleLogoUpload(file);
                    }}
                  >
                    <div className="logo-ph">
                      {previewLogoUrl ? (
                        <img src={previewLogoUrl} alt="Company logo" />
                      ) : (
                        LOGO_PLACEHOLDER_SVG
                      )}
                    </div>
                    <div className="dz-mid">
                      <div className="cloud">
                        <Ico sw={1.8}>
                          <path d="M16 16l-4-4-4 4" />
                          <path d="M12 12v9" />
                          <path d="M20 16.5A4.5 4.5 0 0 0 17.5 8h-1.3A7 7 0 1 0 4 14.9" />
                        </Ico>
                      </div>
                      <div className="a">
                        {isUploadingLogo ? "Uploading your logoâ€¦" : "Drag & drop your logo here"}
                        {!isUploadingLogo ? <span>or click to browse</span> : null}
                      </div>
                      <div className="b">PNG, JPG, SVG (Max 2MB)</div>
                    </div>
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/svg+xml"
                      hidden
                      onChange={(event) => {
                        const file = event.target.files && event.target.files[0];
                        if (file) void handleLogoUpload(file);
                      }}
                    />
                  </div>
                  <div className="ob-preview-box">
                    <span className="pv-lbl">Preview</span>
                    <div className="pv-img">
                      {previewLogoUrl ? (
                        <img src={previewLogoUrl} alt="Company logo preview" />
                      ) : (
                        <svg width="70" height="56" viewBox="0 0 66 52" fill="none">
                          <path d="M2 46L20 12l12 20 6-9 20 23H2z" fill="#2563EB" opacity="0.85" />
                          <text x="33" y="34" fontFamily="Inter" fontSize="9" fontWeight="800" fill="#1D4ED8" textAnchor="middle">YOUR LOGO</text>
                          <text x="33" y="45" fontFamily="Inter" fontSize="9" fontWeight="800" fill="#1D4ED8" textAnchor="middle">HERE</text>
                        </svg>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="ob-fields">
                <div className="ob-field">
                  <label>
                    <span className="lab-ico"><Ico><path d="M3 21h18M5 21V7l7-4 7 4v14" /></Ico></span>
                    Company Name <span className="req">*</span>
                  </label>
                  <div className="ob-input-wrap">
                    <span className="in-ico"><Ico><path d="M3 21h18M5 21V7l7-4 7 4v14" /></Ico></span>
                    <input
                      className="ob-input"
                      type="text"
                      value={company.companyName || ""}
                      onChange={(event) => patchCompany({ companyName: event.target.value })}
                      aria-label="Company Name"
                    />
                  </div>
                  <div className="hint">This will appear on your estimates, invoices and customer communications.</div>
                </div>
                <div className="ob-field">
                  <label>
                    <span className="lab-ico"><Ico><circle cx="12" cy="12" r="9" /><line x1="3" y1="12" x2="21" y2="12" /><path d="M12 3a15 15 0 0 1 0 18 15 15 0 0 1 0-18z" /></Ico></span>
                    Website / Domain
                  </label>
                  <div className="ob-input-wrap">
                    <span className="in-ico"><Ico><circle cx="12" cy="12" r="9" /><line x1="3" y1="12" x2="21" y2="12" /></Ico></span>
                    <input
                      className="ob-input"
                      type="text"
                      value={company.domain || ""}
                      placeholder="yourcompany.ca"
                      onChange={(event) => patchCompany({ domain: event.target.value })}
                      aria-label="Website / Domain"
                    />
                  </div>
                  <div className="hint">Your website or domain (e.g. yourcompany.com).</div>
                </div>
                <div className="ob-field">
                  <label>
                    <span className="lab-ico"><Ico><rect x="3" y="5" width="18" height="14" rx="2" /><polyline points="3 7 12 13 21 7" /></Ico></span>
                    Company Email
                  </label>
                  <div className="ob-input-wrap">
                    <span className="in-ico"><Ico><rect x="3" y="5" width="18" height="14" rx="2" /><polyline points="3 7 12 13 21 7" /></Ico></span>
                    <input
                      className="ob-input"
                      type="email"
                      value={company.email || ""}
                      placeholder="office@company.com"
                      onChange={(event) => patchCompany({ email: event.target.value })}
                      aria-label="Company Email"
                    />
                  </div>
                  <div className="hint">Used for business communications and notifications.</div>
                </div>
                <div className="ob-field">
                  <label>
                    <span className="lab-ico"><Ico><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.4-1.2a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" /></Ico></span>
                    Company Phone
                  </label>
                  <div className="ob-input-wrap">
                    <span className="in-ico"><Ico><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.4-1.2a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" /></Ico></span>
                    <input
                      className="ob-input"
                      type="tel"
                      value={company.phone || ""}
                      placeholder="+1 (000) 000-0000"
                      onChange={(event) => patchCompany({ phone: event.target.value })}
                      aria-label="Company Phone"
                    />
                  </div>
                  <div className="hint">Main business phone number.</div>
                </div>
                <div className="ob-field">
                  <label>
                    <span className="lab-ico"><Ico><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></Ico></span>
                    GST/HST Number
                  </label>
                  <div className="ob-input-wrap">
                    <span className="in-ico"><Ico><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></Ico></span>
                    <input
                      className="ob-input"
                      type="text"
                      value={company.taxId || ""}
                      placeholder="123456789RT0001"
                      onChange={(event) => patchCompany({ taxId: event.target.value })}
                      aria-label="GST/HST Number"
                    />
                  </div>
                  <div className="hint">Enter your GST/HST number (if applicable).</div>
                </div>
                <div className="ob-field">
                  <label>
                    <span className="lab-ico"><Ico><path d="M21 10c0 7-9 12-9 12s-9-5-9-12a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" /></Ico></span>
                    Business Address
                  </label>
                  <ObAddressInput
                    value={company.address || ""}
                    onValueChange={(next) => patchCompany({ address: next })}
                    placeholder="Street, city, province/state, postal code"
                    label="Business Address"
                  />
                  <div className="hint">This address will be used on your invoices and customer documents.</div>
                </div>
              </div>
            </div>

            {/* ============ STEP 2 â€” ROOFING PROFILE ============ */}
            <div className={`ob-step-panel ${currentStep.id === "services" ? "is-active" : ""}`} id="stepPanel2">
              <ObParticles active={currentStep.id === "services"} />
              <div className="ob-form-head">
                <span className="cnum">{steps.findIndex((s) => s.id === "services") + 1}</span>
                <div className="fh-txt">
                  <h2>Roofing Profile</h2>
                  <p>Tell Zodo what kind of roofing work you sell and how fast jobs usually move.</p>
                </div>
              </div>

              <div className="ob-rtypes">
                {RTYPE_CARDS.map((card, idx) => (
                  <div
                    key={card.title}
                    className={`ob-rtype ${rtypeIdx === idx ? "is-selected" : ""}`}
                    role="button"
                    tabIndex={0}
                    aria-pressed={rtypeIdx === idx}
                    onClick={() => setRtypeIdx(idx)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setRtypeIdx(idx);
                      }
                    }}
                  >
                    <span className="rt-check"><Chk /></span>
                    <span className={`rt-ico ${card.tone || ""}`}>{card.icon}</span>
                    <div className="rt-txt">
                      <div className="t">{card.title}</div>
                      <div className="s">{card.sub}</div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="ob-profile-row">
                <div className="ob-field">
                  <label>
                    <span className="lab-ico">{PIN_ICON}</span>
                    Service Area <span className="req">*</span>
                  </label>
                  <ObAddressInput
                    value={business.serviceArea || ""}
                    onValueChange={(next) => patchBusiness({ serviceArea: next })}
                    placeholder="Surrey, BC + 50km"
                    label="Service Area"
                  />
                  <div className="hint">Select the area where you provide services.</div>
                </div>
                <div className="ob-field">
                  <label>
                    <span className="lab-ico">
                      <Ico sw={2}>
                        <polygon points="12 2 2 7 12 12 22 7 12 2" />
                        <polyline points="2 17 12 22 22 17" />
                        <polyline points="2 12 12 17 22 12" />
                      </Ico>
                    </span>
                    Primary Roof Material
                  </label>
                  <div className="ob-input-wrap">
                    <span className="in-ico">
                      <Ico sw={2}>
                        <polygon points="12 2 2 7 12 12 22 7 12 2" />
                        <polyline points="2 12 12 17 22 12" />
                      </Ico>
                    </span>
                    <input
                      className="ob-input"
                      type="text"
                      value={business.primaryRoofMaterial || ""}
                      placeholder="Asphalt shingles"
                      onChange={(event) => patchBusiness({ primaryRoofMaterial: event.target.value })}
                      aria-label="Primary Roof Material"
                    />
                  </div>
                  <div className="hint">What type of roofing material do you primarily work with?</div>
                </div>
                <div className="ob-field">
                  <label>
                    <span className="lab-ico"><Ico><circle cx="12" cy="12" r="9" /><polyline points="12 7 12 12 15 14" /></Ico></span>
                    Standard Job Time
                  </label>
                  <div className="ob-input-wrap">
                    <span className="in-ico">
                      <Ico>
                        <circle cx="12" cy="13" r="8" />
                        <line x1="12" y1="10" x2="12" y2="13" />
                        <line x1="9" y1="2" x2="15" y2="2" />
                      </Ico>
                    </span>
                    <input
                      className="ob-input"
                      type="number"
                      min="1"
                      value={business.averageJobDays ?? 5}
                      onChange={(event) => patchBusiness({ averageJobDays: Number(event.target.value) || 0 })}
                      aria-label="Standard Job Time (days)"
                    />
                  </div>
                  <div className="hint">Average time to complete a standard job (days).</div>
                </div>
              </div>

              <div className="ob-two-col">
                <div className="ob-box">
                  <div className="box-head">
                    <Ico>
                      <path d="M14.7 6.3a4 4 0 0 0-5.6 4.6L3 18l3 3 7.1-6.1a4 4 0 0 0 4.6-5.6l-2.6 2.6-2.1-.5-.5-2.1z" />
                    </Ico>
                    Services You Offer
                  </div>
                  <div className="ob-checks">
                    {ROOFING_SERVICE_OPTIONS.map((option) => {
                      const checked = Boolean(business.services?.includes(option.value));
                      return (
                        <div
                          key={option.value}
                          className={`ob-check ${checked ? "checked" : ""}`}
                          role="checkbox"
                          aria-checked={checked}
                          tabIndex={0}
                          onClick={() => toggleService(option.value)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              toggleService(option.value);
                            }
                          }}
                        >
                          <span className="cb"><Chk /></span>
                          {option.label}
                        </div>
                      );
                    })}
                  </div>
                  <div className="ob-toggle" style={{ marginTop: 14 }}>
                    <span className="tg-l">
                      <span className="tg-ico">
                        <Ico><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" /></Ico>
                      </span>
                      Offer emergency / after-hours jobs
                    </span>
                    <span
                      className={`${toggleSwitchBase} ${business.emergencyJobs ? "on" : ""}`}
                      role="switch"
                      aria-checked={Boolean(business.emergencyJobs)}
                      tabIndex={0}
                      onClick={() => patchBusiness({ emergencyJobs: !business.emergencyJobs })}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          patchBusiness({ emergencyJobs: !business.emergencyJobs });
                        }
                      }}
                    />
                  </div>
                </div>

                <div className="ob-box kd">
                  <div className="box-head">
                    <Ico>
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                      <polyline points="14 2 14 8 20 8" />
                      <line x1="9" y1="13" x2="15" y2="13" />
                      <line x1="9" y1="17" x2="13" y2="17" />
                    </Ico>
                    Key Details
                  </div>
                  <textarea
                    className="ob-textarea"
                    placeholder="Tell customers about your roofing businessâ€¦"
                    value={aboutDeco.text}
                    onChange={(event) => patchAboutDeco({ text: event.target.value })}
                    aria-label="Key Details"
                  />
                  {GROWTH_ART_SVG}
                </div>
              </div>
            </div>

            {/* ============ STEP 3 â€” WORKFLOW BUILDER ============ */}
            <div className={`ob-step-panel ${currentStep.id === "workflow" ? "is-active" : ""}`} id="stepPanel3">
              <ObParticles active={currentStep.id === "workflow"} />
              <div className="ob-status">
                <div className="st-prog">
                  <div className="st-lbl">Progress</div>
                  <div className="st-val">{percent}%</div>
                  <div className="st-bar"><i style={{ width: `${percent}%` }} /></div>
                </div>
                <div className="st-auto">
                  <span className="bolt">
                    <Ico><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" /></Ico>
                  </span>
                  <div>
                    <div className="t">Automation Ready</div>
                    <div className="s">Default stages, statuses, invoice settings, and module access will be prepared as soon as you finish.</div>
                  </div>
                </div>
                <div className="st-counts">
                  <div className="c">
                    <div className="n">{payload.modules.length}</div>
                    <div className="l">Modules selected</div>
                  </div>
                  <span className="vdiv" />
                  <div className="c">
                    <div className="n">{selectedFeatures.length}</div>
                    <div className="l">Features enabled</div>
                  </div>
                </div>
              </div>

              <h2 className="ob-wb-title">Workflow Builder</h2>
              <p className="ob-wb-sub">Choose launch modules and automation defaults for lead-to-job delivery.</p>

              <div className="ob-modules">
                {(Object.keys(ONBOARDING_MODULES) as OnboardingModuleId[])
                  .filter((id) => allowedModules.includes(id))
                  .map((id) => {
                    const module = ONBOARDING_MODULES[id];
                    const ui = MODULE_UI_ICONS[id];
                    const on = payload.modules.includes(id);
                    return (
                      <div
                        key={id}
                        className={`ob-module ${on ? "is-on" : ""}`}
                        role="button"
                        tabIndex={0}
                        aria-pressed={on}
                        onClick={() => toggleModule(id)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            toggleModule(id);
                          }
                        }}
                      >
                        <span className="m-check"><Chk /></span>
                        <span className={`m-ico ${ui.tone}`}>{ui.icon}</span>
                        <div className="m-txt">
                          <div className="t">{module.label}</div>
                          <div className="s">{module.description}</div>
                        </div>
                      </div>
                    );
                  })}
              </div>

              <div className="ob-toggles">
                <div className="ob-toggle">
                  <span className="tg-l">
                    <span className="tg-ico"><Ico><path d="M20 6L9 17l-5-5" /></Ico></span>
                    Won lead creates client
                  </span>
                  <span
                    className={`${toggleSwitchBase} ${workflow.autoCreateClientFromWonLead ? "on" : ""}`}
                    role="switch"
                    aria-checked={Boolean(workflow.autoCreateClientFromWonLead)}
                    tabIndex={0}
                    onClick={() => patchWorkflow({ autoCreateClientFromWonLead: !workflow.autoCreateClientFromWonLead })}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        patchWorkflow({ autoCreateClientFromWonLead: !workflow.autoCreateClientFromWonLead });
                      }
                    }}
                  />
                </div>
                <div className="ob-toggle">
                  <span className="tg-l">
                    <span className="tg-ico"><Ico><circle cx="12" cy="12" r="9" /><polyline points="9 12 11 14 15 10" /></Ico></span>
                    Converted client creates job
                  </span>
                  <span
                    className={`${toggleSwitchBase} ${workflow.autoCreateProjectFromClient ? "on" : ""}`}
                    role="switch"
                    aria-checked={Boolean(workflow.autoCreateProjectFromClient)}
                    tabIndex={0}
                    onClick={() => patchWorkflow({ autoCreateProjectFromClient: !workflow.autoCreateProjectFromClient })}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        patchWorkflow({ autoCreateProjectFromClient: !workflow.autoCreateProjectFromClient });
                      }
                    }}
                  />
                </div>
                <div className="ob-toggle">
                  <span className="tg-l">
                    <span className="tg-ico">
                      <Ico>
                        <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V4s-1 1-4 1-5-2-8-2-4 1-4 1z" />
                        <line x1="4" y1="22" x2="4" y2="15" />
                      </Ico>
                    </span>
                    Flag skipped inspections
                  </span>
                  <span
                    className={`${toggleSwitchBase} ${workflow.requireInspectionBeforeEstimate ? "on" : ""}`}
                    role="switch"
                    aria-checked={Boolean(workflow.requireInspectionBeforeEstimate)}
                    tabIndex={0}
                    onClick={() => patchWorkflow({ requireInspectionBeforeEstimate: !workflow.requireInspectionBeforeEstimate })}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        patchWorkflow({ requireInspectionBeforeEstimate: !workflow.requireInspectionBeforeEstimate });
                      }
                    }}
                  />
                </div>
              </div>

              <div className="ob-defaults">
                <div className="ob-field">
                  <label>
                    <span className="lab-ico"><Ico><line x1="12" y1="1" x2="12" y2="23" /><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></Ico></span>
                    Currency
                  </label>
                  <div className="ob-input-wrap">
                    <span className="in-ico"><Ico><rect x="2" y="5" width="20" height="14" rx="2" /><line x1="2" y1="10" x2="22" y2="10" /></Ico></span>
                    <select
                      className="ob-select"
                      value={settings.currency}
                      onChange={(event) => patchSettings({ currency: event.target.value as WizardSettings["currency"] })}
                      aria-label="Currency"
                    >
                      {CURRENCY_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </select>
                    {SELECT_CAR_CHEV}
                  </div>
                </div>
                <div className="ob-field">
                  <label>
                    <span className="lab-ico"><Ico><circle cx="12" cy="12" r="9" /><polyline points="12 7 12 12 15 14" /></Ico></span>
                    Timezone
                  </label>
                  <div className="ob-input-wrap">
                    <span className="in-ico"><Ico><circle cx="12" cy="12" r="9" /><line x1="2" y1="12" x2="22" y2="12" /><path d="M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20z" /></Ico></span>
                    <select
                      className="ob-select"
                      value={settings.timezone}
                      onChange={(event) => patchSettings({ timezone: event.target.value })}
                      aria-label="Timezone"
                    >
                      {tzOptions.includes(settings.timezone) ? null : (
                        <option value={settings.timezone}>{settings.timezone}</option>
                      )}
                      {tzOptions.map((zone) => (
                        <option key={zone} value={zone}>{zone}</option>
                      ))}
                    </select>
                    {SELECT_CAR_CHEV}
                  </div>
                </div>
                <div className="ob-field">
                  <label>
                    <span className="lab-ico">
                      <Ico>
                        <rect x="3" y="4" width="18" height="18" rx="2" />
                        <line x1="16" y1="2" x2="16" y2="6" />
                        <line x1="8" y1="2" x2="8" y2="6" />
                        <line x1="3" y1="10" x2="21" y2="10" />
                      </Ico>
                    </span>
                    Date Format
                  </label>
                  <div className="ob-input-wrap">
                    <span className="in-ico"><Ico><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="3" y1="10" x2="21" y2="10" /></Ico></span>
                    <select
                      className="ob-select"
                      value={settings.dateFormat}
                      onChange={(event) => patchSettings({ dateFormat: event.target.value as WizardSettings["dateFormat"] })}
                      aria-label="Date Format"
                    >
                      {DATE_FORMAT_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </select>
                    {SELECT_CAR_CHEV}
                  </div>
                </div>
              </div>
              <p className="ob-note"><b>{selectedFeatures.length}</b> features will launch with this workspace.</p>

              {AUTOMATION_BANNER}
            </div>

            {/* ============ STEP 4 â€” ESTIMATE & INVOICE DEFAULTS ============ */}
            <div className={`ob-step-panel ${currentStep.id === "invoice" ? "is-active" : ""}`} id="stepPanel4">
              <div className="ob4-wrap">
                <div className="ob4-main">
                  <div className="ob4-tabs" role="tablist">
                    <div className={`ob4-tab ${s4tab === "est" ? "is-active" : ""}`} role="tab" tabIndex={0} aria-selected={s4tab === "est"} onClick={() => setS4tab("est")} onKeyDown={(event) => { if (event.key === "Enter") setS4tab("est"); }}>
                      <Ico><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="M21 15l-5-5L5 21" /></Ico>
                      Estimate Defaults
                    </div>
                    <div className={`ob4-tab ${s4tab === "inv" ? "is-active" : ""}`} role="tab" tabIndex={0} aria-selected={s4tab === "inv"} onClick={() => setS4tab("inv")} onKeyDown={(event) => { if (event.key === "Enter") setS4tab("inv"); }}>
                      <Ico><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="9" y1="13" x2="15" y2="13" /><line x1="9" y1="17" x2="13" y2="17" /></Ico>
                      Invoice Defaults
                    </div>
                    <div className={`ob4-tab ${s4tab === "tax" ? "is-active" : ""}`} role="tab" tabIndex={0} aria-selected={s4tab === "tax"} onClick={() => setS4tab("tax")} onKeyDown={(event) => { if (event.key === "Enter") setS4tab("tax"); }}>
                      <Ico><line x1="19" y1="5" x2="5" y2="19" /><circle cx="6.5" cy="6.5" r="2.5" /><circle cx="17.5" cy="17.5" r="2.5" /></Ico>
                      Tax Settings
                    </div>
                    <div className={`ob4-tab ${s4tab === "pay" ? "is-active" : ""}`} role="tab" tabIndex={0} aria-selected={s4tab === "pay"} onClick={() => setS4tab("pay")} onKeyDown={(event) => { if (event.key === "Enter") setS4tab("pay"); }}>
                      <Ico><rect x="2" y="5" width="20" height="14" rx="2" /><line x1="2" y1="10" x2="22" y2="10" /></Ico>
                      Payment Terms
                    </div>
                  </div>

                  {/* --- TAB: ESTIMATE --- */}
                  <div className={`ob4-tabpane ${s4tab === "est" ? "is-active" : ""}`} id="tab-est" role="tabpanel">
                    <div className="ob4-sec-head">
                      <span className="cnum"><Ico><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="M21 15l-5-5L5 21" /></Ico></span>
                      <div><h3>Estimate Defaults</h3><p>Configure your default estimate template, settings and options for creating estimates.</p></div>
                    </div>
                    <div className="ob4-grid">
                      <div className="ob4-card">
                        <div className="ch"><span className="ci"><Ico><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="M21 15l-5-5L5 21" /></Ico></span><div><div className="t">Default Template</div><div className="s">Choose the template that will be used for all new estimates.</div></div></div>
                        <select className="ob4-select" aria-label="Default estimate template" value={step4Deco.template} onChange={(event) => patchStep4Deco({ template: event.target.value })}>
                          {["Modern Roofing Template", "Professional Roofing Estimate", "Classic Roofing Template", "Minimal Estimate", "Premium Contractor Estimate"].map((option) => (
                            <option key={option} value={option}>{option}</option>
                          ))}
                        </select>
                      </div>
                      <div className="ob4-card">
                        <div className="ch"><span className="ci"><Ico><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></Ico></span><div><div className="t">Estimate Validity Period</div><div className="s">How long your estimates will be valid.</div></div></div>
                        <div className="ob4-row">
                          <input className="ob4-input" type="number" min={1} max={365} value={step4Deco.validityValue} aria-label="Validity number" onChange={(event) => patchStep4Deco({ validityValue: Number(event.target.value) || 0 })} />
                          <select className="ob4-select" aria-label="Validity unit" value={step4Deco.validityUnit} onChange={(event) => patchStep4Deco({ validityUnit: event.target.value })}>
                            {["Days", "Weeks", "Months"].map((option) => <option key={option} value={option}>{option}</option>)}
                          </select>
                        </div>
                      </div>
                      <div className="ob4-card">
                        <div className="ch"><span className="ci"><Ico><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="9" y1="13" x2="15" y2="13" /><line x1="9" y1="17" x2="13" y2="17" /></Ico></span><div><div className="t">Default Terms &amp; Conditions</div><div className="s">Add your standard terms and conditions for estimates.</div></div></div>
                        <textarea className="ob4-textarea" maxLength={500} aria-label="Estimate terms" value={step4Deco.terms} onChange={(event) => patchStep4Deco({ terms: event.target.value })} />
                        <div className="ob4-count">{(step4Deco.terms || "").length}/500</div>
                      </div>
                      <div className="ob4-card">
                        <div className="ch"><span className="ci"><Ico><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="9" y1="13" x2="15" y2="13" /><line x1="9" y1="17" x2="13" y2="17" /></Ico></span><div><div className="t">Default Notes</div><div className="s">Add any additional notes that will appear on every estimate.</div></div></div>
                        <textarea className="ob4-textarea" maxLength={500} aria-label="Estimate notes" value={step4Deco.notes} onChange={(event) => patchStep4Deco({ notes: event.target.value })} />
                        <div className="ob4-count">{(step4Deco.notes || "").length}/500</div>
                      </div>
                      <div className="ob4-card">
                        <div className="ch"><span className="ci"><Ico><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82 2 2 0 1 1-2.83 2.83 1.65 1.65 0 0 0-2.82 1.18V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33 2 2 0 1 1-2.83-2.83 1.65 1.65 0 0 0 .33-1.82A1.65 1.65 0 0 0 3 13.5 2 2 0 0 1 3 9h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82 2 2 0 1 1 2.83-2.83A1.65 1.65 0 0 0 9 4.6 1.65 1.65 0 0 0 10 3.09V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33 2 2 0 1 1 2.83 2.83A1.65 1.65 0 0 0 19.4 9c.14.61.68 1.05 1.31 1.05H21a2 2 0 0 1 0 4h-.09c-.63 0-1.17.44-1.31 1.05z" /></Ico></span><div><div className="t">Include Options</div><div className="s">Choose what to include in your default estimates.</div></div></div>
                        <div className="ob4-pills">
                          {([["labor", "Labor Costs"], ["materials", "Materials"], ["equipment", "Equipment"], ["tax", "Tax"], ["discount", "Discount"], ["notes", "Notes"]] as const).map(([key, label]) => (
                            <div key={key} className={`ob4-pill ${step4Deco.include[key] ? "on" : ""}`} role="checkbox" aria-checked={Boolean(step4Deco.include[key])} tabIndex={0}
                              onClick={() => patchStep4Deco({ include: { ...step4Deco.include, [key]: !step4Deco.include[key] } })}
                              onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); patchStep4Deco({ include: { ...step4Deco.include, [key]: !step4Deco.include[key] } }); } }}>
                              <span className="pk"><Chk sw={3.4} /></span>{label}
                            </div>
                          ))}
                        </div>
                      </div>
                      <div className="ob4-card">
                        <div className="ch"><span className="ci"><Ico><line x1="4" y1="9" x2="20" y2="9" /><line x1="4" y1="15" x2="20" y2="15" /><line x1="10" y1="3" x2="8" y2="21" /><line x1="16" y1="3" x2="14" y2="21" /></Ico></span><div><div className="t">Estimate Number Format</div><div className="s">Set the format for your estimate numbers.</div></div></div>
                        <input className="ob4-input" type="text" aria-label="Estimate number format" value={step4Deco.numberFormat} onChange={(event) => patchStep4Deco({ numberFormat: event.target.value })} />
                        <div className="ob4-hint">Example: <b>EST-2025-09-0001</b></div>
                      </div>
                    </div>
                  </div>

                  {/* --- TAB: INVOICE --- */}
                  <div className={`ob4-tabpane ${s4tab === "inv" ? "is-active" : ""}`} id="tab-inv" role="tabpanel">
                    <div className="ob4-sec-head">
                      <span className="cnum"><Ico><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="9" y1="13" x2="15" y2="13" /><line x1="9" y1="17" x2="13" y2="17" /></Ico></span>
                      <div><h3>Invoice Defaults</h3><p>Configure your default invoice template, terms and numbering.</p></div>
                    </div>
                    <div className="ob4-grid">
                      <div className="ob4-card">
                        <div className="ch"><span className="ci"><Ico><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="M21 15l-5-5L5 21" /></Ico></span><div><div className="t">Default Invoice Template</div><div className="s">Choose the template used for all new invoices.</div></div></div>
                        <select className="ob4-select" aria-label="Default invoice template" value={step4Deco.invTemplate} onChange={(event) => patchStep4Deco({ invTemplate: event.target.value })}>
                          {["Modern Roofing Invoice", "Professional Invoice", "Classic Invoice"].map((option) => (
                            <option key={option} value={option}>{option}</option>
                          ))}
                        </select>
                      </div>
                      <div className="ob4-card">
                        <div className="ch"><span className="ci"><Ico><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></Ico></span><div><div className="t">Invoice Due Period</div><div className="s">When payment is due after the invoice is issued.</div></div></div>
                        <select className="ob4-select" aria-label="Invoice due period" value={String(invoice.paymentTermsDays)} onChange={(event) => patchInvoice({ paymentTermsDays: Number(event.target.value) })}>
                          {[0, 7, 15, 30, 45, 60].includes(invoice.paymentTermsDays) ? null : (
                            <option value={invoice.paymentTermsDays}>{invoice.paymentTermsDays === 0 ? "Due on Receipt" : `${invoice.paymentTermsDays} Days`}</option>
                          )}
                          {[0, 7, 15, 30, 45, 60].map((days) => (
                            <option key={days} value={days}>{days === 0 ? "Due on Receipt" : `${days} Days`}</option>
                          ))}
                        </select>
                      </div>
                      <div className="ob4-card">
                        <div className="ch"><span className="ci"><Ico><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="9" y1="13" x2="15" y2="13" /></Ico></span><div><div className="t">Default Invoice Terms &amp; Conditions</div><div className="s">Standard terms shown on every invoice.</div></div></div>
                        <textarea className="ob4-textarea" maxLength={500} aria-label="Invoice terms" value={step4Deco.invTerms} onChange={(event) => patchStep4Deco({ invTerms: event.target.value })} />
                        <div className="ob4-count">{(step4Deco.invTerms || "").length}/500</div>
                      </div>
                      <div className="ob4-card">
                        <div className="ch"><span className="ci"><Ico><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="9" y1="13" x2="15" y2="13" /></Ico></span><div><div className="t">Default Invoice Notes</div><div className="s">Additional notes that appear on every invoice.</div></div></div>
                        <textarea className="ob4-textarea" maxLength={500} aria-label="Invoice notes" value={step4Deco.invNotes} onChange={(event) => patchStep4Deco({ invNotes: event.target.value })} />
                        <div className="ob4-count">{(step4Deco.invNotes || "").length}/500</div>
                      </div>
                      <div className="ob4-card">
                        <div className="ch"><span className="ci"><Ico><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82 2 2 0 1 1-2.83 2.83 1.65 1.65 0 0 0-2.82 1.18V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33 2 2 0 1 1-2.83-2.83 1.65 1.65 0 0 0 .33-1.82A1.65 1.65 0 0 0 3 13.5 2 2 0 0 1 3 9h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82 2 2 0 1 1 2.83-2.83A1.65 1.65 0 0 0 9 4.6 1.65 1.65 0 0 0 10 3.09V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33 2 2 0 1 1 2.83 2.83A1.65 1.65 0 0 0 19.4 9c.14.61.68 1.05 1.31 1.05H21a2 2 0 0 1 0 4h-.09c-.63 0-1.17.44-1.31 1.05z" /></Ico></span><div><div className="t">Invoice Options</div><div className="s">Choose what to include on your invoices.</div></div></div>
                        <div className="ob4-pills">
                          {([["labor", "Labor Costs"], ["materials", "Materials"], ["equipment", "Equipment"], ["tax", "Tax"], ["discount", "Discount"], ["notes", "Notes"]] as const).map(([key, label]) => (
                            <div key={key} className={`ob4-pill ${step4Deco.invInclude[key] ? "on" : ""}`} role="checkbox" aria-checked={Boolean(step4Deco.invInclude[key])} tabIndex={0}
                              onClick={() => patchStep4Deco({ invInclude: { ...step4Deco.invInclude, [key]: !step4Deco.invInclude[key] } })}
                              onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); patchStep4Deco({ invInclude: { ...step4Deco.invInclude, [key]: !step4Deco.invInclude[key] } }); } }}>
                              <span className="pk"><Chk sw={3.4} /></span>{label}
                            </div>
                          ))}
                        </div>
                      </div>
                      <div className="ob4-card">
                        <div className="ch"><span className="ci"><Ico><line x1="4" y1="9" x2="20" y2="9" /><line x1="4" y1="15" x2="20" y2="15" /><line x1="10" y1="3" x2="8" y2="21" /><line x1="16" y1="3" x2="14" y2="21" /></Ico></span><div><div className="t">Invoice Number Format</div><div className="s">Set the prefix for your invoice numbers.</div></div></div>
                        <input className="ob4-input" type="text" aria-label="Invoice number format" value={invoice.invoicePrefix} onChange={(event) => patchInvoice({ invoicePrefix: event.target.value })} />
                        <div className="ob4-hint">Example: <b>{`${invoice.invoicePrefix || "INV-"}2025-09-0001`}</b></div>
                      </div>
                    </div>
                  </div>

                  {/* --- TAB: TAX --- */}
                  <div className={`ob4-tabpane ${s4tab === "tax" ? "is-active" : ""}`} id="tab-tax" role="tabpanel">
                    <div className="ob4-sec-head">
                      <span className="cnum"><Ico><line x1="19" y1="5" x2="5" y2="19" /><circle cx="6.5" cy="6.5" r="2.5" /><circle cx="17.5" cy="17.5" r="2.5" /></Ico></span>
                      <div><h3>Tax Settings</h3><p>Configure default tax for your estimates and invoices. These are business defaults â€” set rates that apply to you.</p></div>
                    </div>
                    <div className="ob4-grid">
                      <div className="ob4-card full">
                        <div className="ob4-toggle" style={{ border: "none", padding: 0, background: "transparent" }}>
                          <span className="tg-l"><span className="tg-ico"><Ico><path d="M9 12l2 2 4-4" /><circle cx="12" cy="12" r="9" /></Ico></span>Enable tax on estimates &amp; invoices</span>
                          <span className={`${toggleSwitchBase} ${step4Deco.taxEnabled ? "on" : ""}`} role="switch" aria-checked={step4Deco.taxEnabled} tabIndex={0}
                            onClick={() => patchStep4Deco({ taxEnabled: !step4Deco.taxEnabled })}
                            onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); patchStep4Deco({ taxEnabled: !step4Deco.taxEnabled }); } }} />
                        </div>
                      </div>
                      <div className="ob4-card">
                        <div className="ch"><span className="ci"><Ico><path d="M4 7V5h16v2M9 5v14M6 19h12" /></Ico></span><div><div className="t">Tax Country</div><div className="s">Two-letter country code used for tax (e.g. CA, US).</div></div></div>
                        <input className="ob4-input" type="text" aria-label="Tax country" placeholder="CA" value={invoice.taxCountry} onChange={(event) => patchInvoice({ taxCountry: event.target.value })} />
                      </div>
                      <div className="ob4-card">
                        <div className="ch"><span className="ci"><Ico><path d="M21 10c0 7-9 12-9 12s-9-5-9-12a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" /></Ico></span><div><div className="t">Tax Region / Province</div><div className="s">Province or state where your tax applies.</div></div></div>
                        {invoice.taxCountry?.trim().toUpperCase() === "CA" ? (
                          <select className="ob4-select" aria-label="Tax province" value={invoice.taxRegion} onChange={(event) => patchInvoice({ taxRegion: event.target.value })}>
                            {canadianProvinces.some((province) => province.code === invoice.taxRegion) ? null : (
                              <option value={invoice.taxRegion}>{invoice.taxRegion || "Select province"}</option>
                            )}
                            {canadianProvinces.map((province) => (
                              <option key={province.code} value={province.code}>{province.name} ({province.taxType})</option>
                            ))}
                          </select>
                        ) : (
                          <input className="ob4-input" type="text" aria-label="Tax region" placeholder="Province / State" value={invoice.taxRegion} onChange={(event) => patchInvoice({ taxRegion: event.target.value })} />
                        )}
                      </div>
                      <div className="ob4-card">
                        <div className="ch"><span className="ci"><Ico><line x1="19" y1="5" x2="5" y2="19" /><circle cx="6.5" cy="6.5" r="2.5" /><circle cx="17.5" cy="17.5" r="2.5" /></Ico></span><div><div className="t">GST Rate (%)</div><div className="s">Federal goods &amp; services tax rate.</div></div></div>
                        <input className="ob4-input" type="number" min={0} max={100} step="0.01" aria-label="GST rate" value={invoice.gstRate} onChange={(event) => patchInvoice({ gstRate: Number(event.target.value) || 0, hstRate: 0 })} />
                      </div>
                      <div className="ob4-card">
                        <div className="ch"><span className="ci"><Ico><line x1="19" y1="5" x2="5" y2="19" /><circle cx="6.5" cy="6.5" r="2.5" /><circle cx="17.5" cy="17.5" r="2.5" /></Ico></span><div><div className="t">PST Rate (%)</div><div className="s">Provincial sales tax rate (when applicable).</div></div></div>
                        <input className="ob4-input" type="number" min={0} max={100} step="0.01" aria-label="PST rate" value={invoice.pstRate} onChange={(event) => patchInvoice({ pstRate: Number(event.target.value) || 0, hstRate: 0 })} />
                        <div className="ob4-hint" style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8 }}>
                          <span className={`${toggleSwitchBase} ${invoice.enablePst ? "on" : ""}`} role="switch" aria-checked={invoice.enablePst} tabIndex={0}
                            onClick={() => patchInvoice({ enablePst: !invoice.enablePst })}
                            onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); patchInvoice({ enablePst: !invoice.enablePst }); } }} />
                          PST enabled
                        </div>
                      </div>
                      <div className="ob4-card">
                        <div className="ch"><span className="ci"><Ico><path d="M12 2v20M5 5l14 14M19 5L5 19" /></Ico></span><div><div className="t">HST Rate (%)</div><div className="s">Combined tax rate â€” setting HST clears GST/PST.</div></div></div>
                        <input className="ob4-input" type="number" min={0} max={100} step="0.01" aria-label="HST rate" value={invoice.hstRate ?? 0} onChange={(event) => {
                          const hst = Number(event.target.value) || 0;
                          patchInvoice(hst > 0 ? { hstRate: hst, gstRate: 0, pstRate: 0, enablePst: false } : { hstRate: 0 });
                        }} />
                      </div>
                      <div className="ob4-card">
                        <div className="ch"><span className="ci"><Ico><path d="M12 2v20M5 5l14 14M19 5L5 19" /></Ico></span><div><div className="t">Tax Calculation</div><div className="s">Apply tax before or after discounts.</div></div></div>
                        <div className="ob4-radios">
                          {([["before-discount", "Before Discount"], ["after-discount", "After Discount"]] as const).map(([val, label]) => (
                            <div key={val} className={`ob4-radio ${step4Deco.taxCalculation === val ? "on" : ""}`} role="radio" tabIndex={0} aria-checked={step4Deco.taxCalculation === val}
                              onClick={() => patchStep4Deco({ taxCalculation: val })}
                              onKeyDown={(event) => { if (event.key === "Enter") patchStep4Deco({ taxCalculation: val }); }}>
                              <span className="rd" />{label}
                            </div>
                          ))}
                        </div>
                      </div>
                      <div className="ob4-card">
                        <div className="ch"><span className="ci"><Ico><path d="M20 6L9 17l-5-5" /></Ico></span><div><div className="t">Include Tax On</div><div className="s">Where should this tax be applied?</div></div></div>
                        <div className="ob4-radios">
                          {([["estimates", "Estimates"], ["invoices", "Invoices"], ["both", "Both"]] as const).map(([val, label]) => (
                            <div key={val} className={`ob4-radio ${step4Deco.taxAppliesTo === val ? "on" : ""}`} role="radio" tabIndex={0} aria-checked={step4Deco.taxAppliesTo === val}
                              onClick={() => patchStep4Deco({ taxAppliesTo: val })}
                              onKeyDown={(event) => { if (event.key === "Enter") patchStep4Deco({ taxAppliesTo: val }); }}>
                              <span className="rd" />{label}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* --- TAB: PAYMENT --- */}
                  <div className={`ob4-tabpane ${s4tab === "pay" ? "is-active" : ""}`} id="tab-pay" role="tabpanel">
                    <div className="ob4-sec-head">
                      <span className="cnum"><Ico><rect x="2" y="5" width="20" height="14" rx="2" /><line x1="2" y1="10" x2="22" y2="10" /></Ico></span>
                      <div><h3>Payment Terms</h3><p>Set default payment terms, accepted methods and deposit settings.</p></div>
                    </div>
                    <div className="ob4-grid">
                      <div className="ob4-card">
                        <div className="ch"><span className="ci"><Ico><circle cx="12" cy="12" r="9" /><polyline points="12 7 12 12 15 14" /></Ico></span><div><div className="t">Default Payment Terms</div><div className="s">Applied to new invoices.</div></div></div>
                        <select className="ob4-select" aria-label="Default payment terms" value={String(invoice.paymentTermsDays)} onChange={(event) => patchInvoice({ paymentTermsDays: Number(event.target.value) })}>
                          {[0, 7, 15, 30, 45, 60].includes(invoice.paymentTermsDays) ? null : (
                            <option value={invoice.paymentTermsDays}>{invoice.paymentTermsDays === 0 ? "Due on Receipt" : `Net ${invoice.paymentTermsDays}`}</option>
                          )}
                          {[0, 7, 15, 30, 45, 60].map((days) => (
                            <option key={days} value={days}>{days === 0 ? "Due on Receipt" : `Net ${days}`}</option>
                          ))}
                        </select>
                      </div>
                      <div className="ob4-card">
                        <div className="ch"><span className="ci"><Ico><path d="M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></Ico></span><div><div className="t">Deposit</div><div className="s">Require an upfront deposit.</div></div></div>
                        <div className="ob4-row" style={{ alignItems: "center" }}>
                          <span className={`${toggleSwitchBase} ${invoice.defaultDepositPercent > 0 ? "on" : ""}`} role="switch" aria-checked={invoice.defaultDepositPercent > 0} tabIndex={0}
                            onClick={() => patchInvoice({ defaultDepositPercent: invoice.defaultDepositPercent > 0 ? 0 : 30 })}
                            onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); patchInvoice({ defaultDepositPercent: invoice.defaultDepositPercent > 0 ? 0 : 30 }); } }} />
                          <input className="ob4-input" type="number" min={0} max={100} aria-label="Deposit percentage" placeholder="%" value={invoice.defaultDepositPercent} onChange={(event) => patchInvoice({ defaultDepositPercent: Number(event.target.value) || 0 })} />
                          <span style={{ fontSize: 13, fontWeight: 700, color: "#64748B" }}>% deposit</span>
                        </div>
                      </div>
                      <div className="ob4-card full">
                        <div className="ch"><span className="ci"><Ico><rect x="2" y="5" width="20" height="14" rx="2" /><line x1="2" y1="10" x2="22" y2="10" /></Ico></span><div><div className="t">Accepted Payment Methods</div><div className="s">Show these options to your customers.</div></div></div>
                        <div className="ob4-pills" style={{ gridTemplateColumns: "repeat(5,1fr)" }}>
                          {([["bank", "Bank Transfer"], ["card", "Credit/Debit Card"], ["cash", "Cash"], ["cheque", "Cheque"], ["other", "Other"]] as const).map(([key, label]) => (
                            <div key={key} className={`ob4-pill ${step4Deco.methods[key] ? "on" : ""}`} role="checkbox" aria-checked={Boolean(step4Deco.methods[key])} tabIndex={0}
                              onClick={() => patchStep4Deco({ methods: { ...step4Deco.methods, [key]: !step4Deco.methods[key] } })}
                              onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); patchStep4Deco({ methods: { ...step4Deco.methods, [key]: !step4Deco.methods[key] } }); } }}>
                              <span className="pk"><Chk sw={3.4} /></span>{label}
                            </div>
                          ))}
                        </div>
                      </div>
                      <div className="ob4-card full">
                        <div className="ch"><span className="ci"><Ico><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></Ico></span><div><div className="t">Payment Instructions</div><div className="s">Details shown to customers on how to pay.</div></div></div>
                        <textarea className="ob4-textarea" maxLength={500} aria-label="Payment instructions" value={step4Deco.instructions} onChange={(event) => patchStep4Deco({ instructions: event.target.value })} />
                        <div className="ob4-count">{(step4Deco.instructions || "").length}/500</div>
                      </div>
                    </div>
                  </div>

                  {AUTOMATION_BANNER}
                </div>

                {/* RIGHT RAIL */}
                <aside className="ob4-rail">
                  <div className="ob4-tips">
                    <div className="th"><span className="ti"><Ico><path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.1V17h6v-.2c0-.8.4-1.6 1-2.1A7 7 0 0 0 12 2z" /></Ico></span>Quick Tips</div>
                    <div className="ob4-tip"><span className="tk"><Chk sw={3} /></span>Use a professional template to build trust and win more jobs.</div>
                    <div className="ob4-tip"><span className="tk"><Chk sw={3} /></span>Keep your estimate validity period realistic (usually 30 days).</div>
                    <div className="ob4-tip"><span className="tk"><Chk sw={3} /></span>Customize terms and conditions to protect your business.</div>
                    <div className="ob4-tip"><span className="tk"><Chk sw={3} /></span>Include tax and payment terms to avoid confusion later.</div>
                  </div>

                  <div className="ob4-promo">
                    <div className="ph">Create Estimates<br />That Get Approved!</div>
                    <svg className="part" viewBox="0 0 200 150" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <defs><linearGradient id="p4roof" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#3B82F6" /><stop offset="1" stopColor="#7C3AED" /></linearGradient></defs>
                      <rect x="46" y="18" width="108" height="112" rx="10" fill="#fff" stroke="#E0E5F2" strokeWidth="2" />
                      <rect x="46" y="18" width="108" height="26" rx="10" fill="#EEF2FF" />
                      <g transform="translate(70 24) scale(0.5)"><path d="M2 46L20 12l12 20 6-9 20 23H2z" fill="url(#p4roof)" /></g>
                      <text x="100" y="40" fontFamily="Inter" fontSize="9" fontWeight="800" fill="#4F46E5" textAnchor="middle">ESTIMATE</text>
                      <line x1="60" y1="62" x2="140" y2="62" stroke="#E5E9F2" strokeWidth="4" /><line x1="60" y1="78" x2="128" y2="78" stroke="#E5E9F2" strokeWidth="4" /><line x1="60" y1="94" x2="118" y2="94" stroke="#E5E9F2" strokeWidth="4" />
                      <rect x="60" y="106" width="34" height="14" rx="4" fill="#2563EB" /><text x="77" y="116" fontFamily="Inter" fontSize="8" fontWeight="800" fill="#fff" textAnchor="middle">$2,450</text>
                      <rect x="98" y="106" width="34" height="14" rx="4" fill="#7C3AED" /><text x="115" y="116" fontFamily="Inter" fontSize="8" fontWeight="800" fill="#fff" textAnchor="middle">$2,450</text>
                      <path d="M150 60c8-2 14 4 12 12-2 7-10 8-10 8s1-8-2-20z" fill="#10B981" />
                      <circle cx="150" cy="98" r="18" fill="#10B981" /><polyline points="142 98 148 104 160 90" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </div>

                  <div className="ob4-promo2">
                    <span className="pi"><Ico><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="9" y1="13" x2="15" y2="13" /><line x1="9" y1="17" x2="13" y2="17" /></Ico></span>
                    <div className="pt">Professional templates, clear pricing, better results.</div>
                  </div>
                </aside>
              </div>
            </div>

            {/* ============ STEP 5 â€” TEAM SETUP ============ */}
            <div className={`ob-step-panel ${currentStep.id === "team" ? "is-active" : ""}`} id="stepPanel5">
              <div className="ob4-wrap">
                <div className="ob4-main">
                  <div className="ob4-tabs" role="tablist">
                    <div className={`ob4-tab ${s5tab === "t-invite" ? "is-active" : ""}`} role="tab" tabIndex={0} aria-selected={s5tab === "t-invite"} onClick={() => setS5tab("t-invite")} onKeyDown={(event) => { if (event.key === "Enter") setS5tab("t-invite"); }}>
                      <Ico><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><line x1="19" y1="8" x2="19" y2="14" /><line x1="22" y1="11" x2="16" y2="11" /></Ico>
                      Invite Team
                    </div>
                    <div className={`ob4-tab ${s5tab === "t-members" ? "is-active" : ""}`} role="tab" tabIndex={0} aria-selected={s5tab === "t-members"} onClick={() => setS5tab("t-members")} onKeyDown={(event) => { if (event.key === "Enter") setS5tab("t-members"); }}>
                      <Ico><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></Ico>
                      Team Members
                    </div>
                    <div className={`ob4-tab ${s5tab === "t-roles" ? "is-active" : ""}`} role="tab" tabIndex={0} aria-selected={s5tab === "t-roles"} onClick={() => setS5tab("t-roles")} onKeyDown={(event) => { if (event.key === "Enter") setS5tab("t-roles"); }}>
                      <Ico><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></Ico>
                      Roles &amp; Permissions
                    </div>
                    <div className={`ob4-tab ${s5tab === "t-history" ? "is-active" : ""}`} role="tab" tabIndex={0} aria-selected={s5tab === "t-history"} onClick={() => setS5tab("t-history")} onKeyDown={(event) => { if (event.key === "Enter") setS5tab("t-history"); }}>
                      <Ico><circle cx="12" cy="12" r="9" /><polyline points="12 7 12 12 15 14" /></Ico>
                      Invitation History
                    </div>
                  </div>

                  {/* --- TAB: INVITE --- */}
                  <div className={`ob4-tabpane ${s5tab === "t-invite" ? "is-active" : ""}`} id="t-invite" role="tabpanel">
                    <div className="ob4-sec-head">
                      <span className="cnum"><Ico><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></Ico></span>
                      <div><h3>Invite Your Team</h3><p>Add your team members by entering their email addresses and assigning roles. They will receive an invitation to join your workspace.</p></div>
                    </div>

                    <div className="ob4-card full">
                      <div>
                        {newInvites.map((row, rowIndex) => {
                          const emailInput = (
                            <div className="ob5-field">
                              <label>Email address</label>
                              <div className="ob5-email">
                                <span className="em-ico"><Ico><rect x="2" y="4" width="20" height="16" rx="2" /><polyline points="2 6 12 13 22 6" /></Ico></span>
                                <input
                                  className="ob4-input"
                                  type="email"
                                  placeholder="name@company.com"
                                  value={row.email}
                                  style={row.error ? { borderColor: row.error === "invalid" ? "#EF4444" : "#F59E0B" } : undefined}
                                  onChange={(event) => updateInviteRow(row.key, { email: event.target.value })}
                                  onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); sendInvites(); } }}
                                />
                              </div>
                            </div>
                          );
                          const roleSelect = (
                            <div className="ob5-field">
                              <label>Role</label>
                              <select className="ob4-select" value={row.role} aria-label="Invite role" onChange={(event) => updateInviteRow(row.key, { role: event.target.value as TeamRoleValue })}>
                                {TEAM_ROLE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                              </select>
                            </div>
                          );
                          return rowIndex === 0 ? (
                            <div className="ob5-invite" key={row.key}>
                              {emailInput}
                              {roleSelect}
                              <button type="button" className="ob5-add" onClick={addInviteRow}><Ico sw={2.4}><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></Ico>Add another</button>
                            </div>
                          ) : (
                            <div className="ob5-newrow" key={row.key}>
                              {emailInput}
                              {roleSelect}
                              <button type="button" className="rm" aria-label="Remove row" onClick={() => removeInviteRow(row.key)}><Ico><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></Ico></button>
                            </div>
                          );
                        })}
                      </div>

                      <div className="ob5-members">
                        {payload.teamInvites.map((invite, index) => {
                          const result = inviteResultFor(invite.email);
                          return (
                            <div className="ob5-member" key={`${invite.email}-${index}`}>
                              <span className={`ob5-avatar ${AVATAR_TONES[index % AVATAR_TONES.length]}`}>{initialsOf(invite.email)}</span>
                              <div className="ob5-mtxt">
                                <div className="e">{invite.email}</div>
                                <div className="n">{invite.email.split("@")[0].split(/[._-]+/).filter(Boolean).map((part) => part[0].toUpperCase() + part.slice(1)).join(" ") || invite.email}</div>
                              </div>
                              <select className="ob4-select" aria-label={`Role for ${invite.email}`} value={invite.role} onChange={(event) => updateInviteRole(index, event.target.value as TeamRoleValue)}>
                                {TEAM_ROLE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                              </select>
                              <span className={`ob5-badge ${result?.sent ? "b-sent" : "b-pending"}`}>{result?.sent ? "Sent" : "Pending"}</span>
                              <button type="button" className="ob5-del" aria-label="Remove" onClick={() => removeInvite(index)}><TrashIco /></button>
                            </div>
                          );
                        })}
                      </div>

                      <div className="ob5-actions">
                        <button type="button" className="ob5-send" disabled={!hasValidInviteRow} onClick={sendInvites}>
                          {sendFlash ? (
                            <><Chk sw={3} />Invitations Sent</>
                          ) : (
                            <><Ico><line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></Ico>Send Invitations</>
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="ob5-overview-row">
                      <div className="ob4-card">
                        <div className="ob5-otitle">Team Overview</div>
                        <div className="ob5-metrics">
                          <div className="ob5-metric"><span className="mi mi-blue"><Ico><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /></Ico></span><div className="ml">Team Members</div><div className="mv">{teamMetrics.members}</div></div>
                          <div className="ob5-metric"><span className="mi mi-amber"><Ico><rect x="2" y="4" width="20" height="16" rx="2" /><polyline points="2 6 12 13 22 6" /></Ico></span><div className="ml">Invitations Pending</div><div className="mv">{teamMetrics.pending}</div></div>
                          <div className="ob5-metric"><span className="mi mi-violet"><Ico><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></Ico></span><div className="ml">Managers</div><div className="mv">{teamMetrics.managers}</div></div>
                          <div className="ob5-metric"><span className="mi mi-green"><Ico><path d="M2 18h20l-2-9-5 4-3-6-3 6-5-4z" /></Ico></span><div className="ml">Admins</div><div className="mv">{teamMetrics.admins}</div></div>
                        </div>
                      </div>
                      <div className="ob4-card">
                        <div className="ch"><span className="ci"><Ico><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></Ico></span><div><div className="t">Default Role</div><div className="s">Set the default role for new team members.</div></div></div>
                        <label className="fld">Default role</label>
                        <select className="ob4-select" aria-label="Default role" value={step5Deco.defaultRole} onChange={(event) => patchStep5Deco({ defaultRole: event.target.value })}>
                          {["Admin", "Manager", "Team Member", "Viewer"].map((option) => <option key={option} value={option}>{option}</option>)}
                        </select>
                        <div className="ob4-hint">Full access to jobs, estimates, basic settings</div>
                      </div>
                    </div>
                  </div>

                  {/* --- TAB: TEAM MEMBERS --- */}
                  <div className={`ob4-tabpane ${s5tab === "t-members" ? "is-active" : ""}`} id="t-members" role="tabpanel">
                    <div className="ob4-sec-head">
                      <span className="cnum"><Ico><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></Ico></span>
                      <div><h3>Team Members</h3><p>Everyone who has access to this workspace.</p></div>
                    </div>
                    <div className="ob4-card full">
                      <div className="ob5-members" style={{ marginTop: 0 }}>
                        <div className="ob5-member">
                          <span className="ob5-avatar av-orange">{initialsOf(workspaceName)}</span>
                          <div className="ob5-mtxt"><div className="e">{company.email || "you@company.com"}</div><div className="n">You (Workspace Owner)</div></div>
                          <select className="ob4-select" disabled aria-label="Owner role" value="admin"><option value="admin">Admin</option></select>
                          <span className="ob5-badge b-active">Active</span>
                          <span style={{ width: 34 }} />
                        </div>
                        {payload.teamInvites.map((invite, index) => {
                          const result = inviteResultFor(invite.email);
                          return (
                            <div className="ob5-member" key={`members-${invite.email}-${index}`}>
                              <span className={`ob5-avatar ${AVATAR_TONES[index % AVATAR_TONES.length]}`}>{initialsOf(invite.email)}</span>
                              <div className="ob5-mtxt">
                                <div className="e">{invite.email}</div>
                                <div className="n">{invite.email.split("@")[0].split(/[._-]+/).filter(Boolean).map((part) => part[0].toUpperCase() + part.slice(1)).join(" ") || invite.email}</div>
                              </div>
                              <select className="ob4-select" disabled aria-label={`Role for ${invite.email}`} value={invite.role}>
                                <option value={invite.role}>{roleLabelOf(invite.role)}</option>
                              </select>
                              <span className={`ob5-badge ${result?.sent ? "b-sent" : "b-pending"}`}>{result?.sent ? "Sent" : "Pending"}</span>
                              <span style={{ width: 34 }} />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* --- TAB: ROLES & PERMISSIONS --- */}
                  <div className={`ob4-tabpane ${s5tab === "t-roles" ? "is-active" : ""}`} id="t-roles" role="tabpanel">
                    <div className="ob4-sec-head">
                      <span className="cnum"><Ico><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></Ico></span>
                      <div><h3>Roles &amp; Permissions</h3><p>Control what each role can see and do. You can change these anytime.</p></div>
                    </div>
                    <div className="ob4-grid">
                      {([
                        { t: "Admin", s: "Full workspace control", icon: <path d="M2 18h20l-2-9-5 4-3-6-3 6-5-4z" />, perms: ["Manage team & billing", "Create & edit all jobs"] },
                        { t: "Manager", s: "Jobs, estimates & reports", icon: <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />, perms: ["Create estimates & invoices", "View reports"] },
                        { t: "Team Member", s: "Work on assigned jobs", icon: <><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /></>, perms: ["Update assigned jobs", "Billing access"] },
                        { t: "Viewer", s: "Read-only access", icon: <><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></>, perms: ["View jobs & estimates", "Edit anything"] },
                      ] as Array<{ t: string; s: string; icon: ReactNode; perms: string[] }>).map((roleCard, cardIndex) => (
                        <div className="ob5-rolecard" key={roleCard.t}>
                          <div className="rc-h"><span className="rc-i"><Ico>{roleCard.icon}</Ico></span><div><div className="rc-t">{roleCard.t}</div><div className="rc-s">{roleCard.s}</div></div></div>
                          <ul className="ob5-perms">
                            {roleCard.perms.map((perm, permIndex) => {
                              const switchIdx = cardIndex * 2 + permIndex;
                              const on = step5Deco.roleSwitches[switchIdx] !== false;
                              return (
                                <li key={perm}>{perm}
                                  <span className={`${toggleSwitchBase} ${on ? "on" : ""}`} role="switch" aria-checked={on} tabIndex={0}
                                    onClick={() => patchStep5Deco({ roleSwitches: step5Deco.roleSwitches.map((value, idx) => (idx === switchIdx ? !value : value)) })}
                                    onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); patchStep5Deco({ roleSwitches: step5Deco.roleSwitches.map((value, idx) => (idx === switchIdx ? !value : value)) }); } }} />
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* --- TAB: INVITATION HISTORY --- */}
                  <div className={`ob4-tabpane ${s5tab === "t-history" ? "is-active" : ""}`} id="t-history" role="tabpanel">
                    <div className="ob4-sec-head">
                      <span className="cnum"><Ico><circle cx="12" cy="12" r="9" /><polyline points="12 7 12 12 15 14" /></Ico></span>
                      <div><h3>Invitation History</h3><p>Recent invitations sent to this workspace.</p></div>
                    </div>
                    <div className="ob4-card full">
                      <table className="ob5-table">
                        <thead><tr><th>Email</th><th>Role</th><th>Status</th><th>Sent</th></tr></thead>
                        <tbody>
                          {invitationResults.length ? (
                            invitationResults.map((result) => (
                              <tr key={result.email}>
                                <td>{result.email}</td>
                                <td>{roleLabelOf(result.role)}</td>
                                <td><span className={`ob5-badge ${result.sent ? "b-sent" : "b-pending"}`}>{result.sent ? "Sent" : "Pending"}</span></td>
                                <td>{result.sent ? "Just now" : result.message || "Not sent"}</td>
                              </tr>
                            ))
                          ) : payload.teamInvites.length ? (
                            payload.teamInvites.map((invite, index) => (
                              <tr key={`hist-${invite.email}-${index}`}>
                                <td>{invite.email}</td>
                                <td>{roleLabelOf(invite.role)}</td>
                                <td><span className="ob5-badge b-pending">Pending</span></td>
                                <td>Awaiting send</td>
                              </tr>
                            ))
                          ) : (
                            <tr><td colSpan={4} style={{ textAlign: "center", color: "#94A3B8" }}>No invitations yet â€” invite your team from the Invite Team tab.</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {AUTOMATION_BANNER}
                </div>

                {/* RIGHT RAIL */}
                <aside className="ob4-rail">
                  <div className="ob4-tips">
                    <div className="th"><span className="ti"><Ico><path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.1V17h6v-.2c0-.8.4-1.6 1-2.1A7 7 0 0 0 12 2z" /></Ico></span>Team Tips</div>
                    <div className="ob4-tip"><span className="tk"><Chk sw={3} /></span>Invite only the teammates who need access.</div>
                    <div className="ob4-tip"><span className="tk"><Chk sw={3} /></span>Assign roles based on responsibilities.</div>
                    <div className="ob4-tip"><span className="tk"><Chk sw={3} /></span>You can change permissions anytime.</div>
                    <div className="ob4-tip"><span className="tk"><Chk sw={3} /></span>Skip now and invite teammates later.</div>
                  </div>

                  <div className="ob5-promo">
                    <div className="ph">A Team That Works<br />Together</div>
                    <svg className="part" viewBox="0 0 260 200" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <defs><linearGradient id="p5roof" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#3B82F6" /><stop offset="1" stopColor="#7C3AED" /></linearGradient></defs>
                      <rect x="40" y="40" width="180" height="120" rx="12" fill="#fff" stroke="#E0E5F2" strokeWidth="2" />
                      <rect x="40" y="40" width="180" height="26" rx="12" fill="#EEF2FF" />
                      <text x="54" y="57" fontFamily="Inter" fontSize="10" fontWeight="800" fill="#4F46E5">ZODO CRM</text>
                      <circle cx="70" cy="90" r="12" fill="#DBEAFE" /><circle cx="110" cy="90" r="12" fill="#EDE4FB" /><circle cx="150" cy="90" r="12" fill="#D1FAE5" /><circle cx="190" cy="90" r="12" fill="#FEF3C7" />
                      <line x1="58" y1="118" x2="202" y2="118" stroke="#EEF1F7" strokeWidth="2" />
                      <g transform="translate(58 128) scale(0.4)"><path d="M2 46L20 12l12 20 6-9 20 23H2z" fill="url(#p5roof)" /></g>
                      <text x="70" y="150" fontFamily="Inter" fontSize="8" fontWeight="700" fill="#64748B">Leads</text>
                      <text x="110" y="150" fontFamily="Inter" fontSize="8" fontWeight="700" fill="#64748B">Jobs</text>
                      <text x="150" y="150" fontFamily="Inter" fontSize="8" fontWeight="700" fill="#64748B">Invoices</text>
                      <text x="192" y="150" fontFamily="Inter" fontSize="8" fontWeight="700" fill="#64748B">Team</text>
                      <circle cx="212" cy="52" r="14" fill="#10B981" /><polyline points="205 52 210 57 219 46" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </div>
                </aside>
              </div>
            </div>

            {/* ============ STEP 6 â€” JOB TEMPLATES ============ */}
            <div className={`ob-step-panel ${currentStep.id === "templates" ? "is-active" : ""}`} id="stepPanel6">
              <div className="ob4-wrap">
                <div className="ob4-main">
                  {/* TAB BAR + SUMMARY METRICS */}
                  <div className="ob6-tabbar">
                    <div className="ob6-tab"><Ico><rect x="8" y="2" width="8" height="4" rx="1" /><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" /><path d="M9 12l2 2 4-4" /></Ico>Job Templates</div>
                    <div className="ob6-metrics">
                      <div className="ob6-metric"><span className="ob6-metric-ico ob6-mi-blue"><Ico><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" /><polyline points="3.27 6.96 12 12.01 20.73 6.96" /><line x1="12" y1="22.08" x2="12" y2="12" /></Ico></span><div><div className="mn">{payload.modules.length}</div><div className="ml">Modules selected</div></div></div>
                      <span className="ob6-mdiv" />
                      <div className="ob6-metric"><span className="ob6-metric-ico ob6-mi-violet"><Ico><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" /></Ico></span><div><div className="mn">{selectedFeatures.length}</div><div className="ml">Features enabled</div></div></div>
                    </div>
                  </div>

                  {/* INTRO */}
                  <div className="ob6-intro">
                    <span className="ii"><Ico><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></Ico></span>
                    <div style={{ flex: 1 }}>
                      <h3>Job Templates</h3>
                      <p>Preload repeatable repair and replacement task plans.</p>
                    </div>
                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      {(["REPLACEMENT", "REPAIR", "INSTALLATION", "MAINTENANCE"] as const).map((typeKey) => {
                        const ui = TPL_TYPE_ICONS[typeKey] || TPL_TYPE_ICONS.REPAIR;
                        return (
                          <span key={typeKey} className={`ob6-tpl-type-icon ${ui.cls}`} title={typeKey.charAt(0) + typeKey.slice(1).toLowerCase()}>
                            {ui.icon}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  {/* TEMPLATE CARDS */}
                  <div ref={templatesRef}>
                    {templates.length ? (
                      templates.map((tpl, ti) => {
                        const typeUi = TPL_TYPE_ICONS[tpl.jobType] || TPL_TYPE_ICONS.REPAIR;
                        return (
                          <div className="ob6-tpl" key={`${ti}-${tpl.name}`}>
                            <div className="ob6-tpl-grid">
                              <div>
                                <div className="lbl">Template Name</div>
                                <div className="ob6-name-field">
                                  <span className={`ob6-tpl-type-icon ${typeUi.cls}`}>{typeUi.icon}</span>
                                  <input className="ob4-input" type="text" data-field="name" aria-label="Template name" value={tpl.name} onChange={(event) => updateTemplate(ti, { name: event.target.value })} />
                                </div>
                              </div>
                              <div>
                                <div className="lbl">Job Type</div>
                                <select className="ob4-select" aria-label="Job Type" value={tpl.jobType} onChange={(event) => updateTemplate(ti, { jobType: event.target.value })}>
                                  {JOB_TYPE_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}
                                </select>
                              </div>
                              <div>
                                <div className="lbl">Days</div>
                                <input className="ob4-input" type="number" min={0} aria-label="Days" value={tpl.defaultTimeline} onChange={(event) => updateTemplate(ti, { defaultTimeline: Number(event.target.value) || 0 })} />
                              </div>
                              <div>
                                <div className="lbl">Crew</div>
                                <input className="ob4-input" type="number" min={0} aria-label="Crew" value={tpl.crewSize} onChange={(event) => updateTemplate(ti, { crewSize: Number(event.target.value) || 0 })} />
                              </div>
                              <button type="button" className="ob6-del" aria-label="Delete template" onClick={() => deleteTemplate(ti)}><TrashIco /></button>
                            </div>
                            <div className="ob6-tp-head">
                              <span className="lbl">Task Plan</span>
                              <button type="button" className="ob6-addtask" onClick={() => addTemplateTask(ti)}><PlusIco />Add task</button>
                            </div>
                            <div className="ob6-tasks">
                              {tpl.tasks.length ? (
                                tpl.tasks.map((task, taskIndex) => (
                                  <div
                                    className="ob6-task"
                                    key={`${ti}-${taskIndex}`}
                                    onDragStart={(event) => {
                                      dragRef.current = { ti, i: taskIndex };
                                      event.currentTarget.classList.add("dragging");
                                      if (event.dataTransfer) {
                                        event.dataTransfer.effectAllowed = "move";
                                        try { event.dataTransfer.setData("text/plain", ""); } catch { /* noop */ }
                                      }
                                    }}
                                    onDragOver={(event) => {
                                      const dragging = dragRef.current;
                                      if (!dragging || dragging.ti !== ti) return;
                                      event.preventDefault();
                                      if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
                                      event.currentTarget.classList.add("drag-over");
                                    }}
                                    onDragLeave={(event) => event.currentTarget.classList.remove("drag-over")}
                                    onDrop={(event) => {
                                      const dragging = dragRef.current;
                                      event.currentTarget.classList.remove("drag-over");
                                      if (!dragging || dragging.ti !== ti) return;
                                      event.preventDefault();
                                      if (dragging.i !== taskIndex) reorderTemplateTasks(ti, dragging.i, taskIndex);
                                      dragRef.current = null;
                                    }}
                                    onDragEnd={(event) => {
                                      event.currentTarget.classList.remove("dragging", "drag-over");
                                      event.currentTarget.removeAttribute("draggable");
                                      dragRef.current = null;
                                    }}
                                  >
                                    <span
                                      className="ob6-grip"
                                      title="Drag to reorder"
                                      onMouseDown={(event) => {
                                        const row = (event.currentTarget as HTMLElement).closest(".ob6-task");
                                        if (row) row.setAttribute("draggable", "true");
                                      }}
                                    ><GripIco /></span>
                                    <span className={`ob6-task-status ob6-ts-${taskIndex % 5}`} aria-hidden="true" />
                                    <input className="ob4-input" type="text" aria-label="Task description" value={task.title} onChange={(event) => updateTemplateTask(ti, taskIndex, { title: event.target.value })} />
                                    <input className="ob4-input ob6-num" type="number" min={0} aria-label="Day" value={task.offsetDays} onChange={(event) => updateTemplateTask(ti, taskIndex, { offsetDays: Number(event.target.value) || 0 })} />
                                    <input className="ob4-input ob6-min-wrap" type="number" min={0} aria-label="Estimated minutes" value={task.estimatedMinutes ?? 0} onChange={(event) => updateTemplateTask(ti, taskIndex, { estimatedMinutes: Number(event.target.value) || 0 })} />
                                    <button type="button" className="ob6-remove" onClick={() => removeTemplateTask(ti, taskIndex)}>Remove</button>
                                  </div>
                                ))
                              ) : (
                                <div className="ob6-empty">No tasks yet â€” add the first task to this plan.</div>
                              )}
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="ob6-empty">No job templates yet â€” add your first repeatable task plan.</div>
                    )}
                  </div>

                  {/* ADD JOB TEMPLATE */}
                  <button type="button" className="ob6-addtpl" onClick={addTemplate}><PlusIco />Add job template</button>

                  {AUTOMATION_BANNER}
                </div>

                {/* RIGHT RAIL */}
                <aside className="ob4-rail">
                  <div className="ob4-tips">
                    <div className="th"><span className="ti"><Ico><path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.1V17h6v-.2c0-.8.4-1.6 1-2.1A7 7 0 0 0 12 2z" /></Ico></span>Quick Tips</div>
                    <div className="ob4-tip"><span className="tk"><Chk sw={3} /></span>Create standard templates for common jobs to save time.</div>
                    <div className="ob4-tip"><span className="tk"><Chk sw={3} /></span>Add clear task plans with estimated days and crew size.</div>
                    <div className="ob4-tip"><span className="tk"><Chk sw={3} /></span>Use consistent templates for better accuracy and reporting.</div>
                    <div className="ob4-tip"><span className="tk"><Chk sw={3} /></span>You can always edit or delete templates later.</div>
                  </div>

                  <div className="ob6-promo">
                    <div className="ph">Build Efficiency<br />with Job Templates</div>
                    <svg className="part" viewBox="0 0 280 210" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <defs><linearGradient id="p6roof" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#3B82F6" /><stop offset="1" stopColor="#7C3AED" /></linearGradient></defs>
                      <circle cx="140" cy="120" r="88" fill="#fff" opacity="0.5" />
                      <ellipse cx="58" cy="34" rx="24" ry="10" fill="#fff" opacity="0.85" /><ellipse cx="84" cy="28" rx="18" ry="8" fill="#fff" opacity="0.75" />
                      <g transform="translate(16 118)"><rect x="10" y="28" width="74" height="50" rx="4" fill="#fff" stroke="#C7D2E5" strokeWidth="2" /><path d="M2 30L47 4l45 26z" fill="url(#p6roof)" /><rect x="26" y="50" width="16" height="28" fill="#DBEAFE" /><rect x="50" y="50" width="20" height="16" fill="#BFDBFE" /></g>
                      <g transform="translate(216 24)"><circle cx="22" cy="22" r="20" fill="#E4F6F1" stroke="#10B981" strokeWidth="2" /><path d="M14 22l5 5 10-10" stroke="#10B981" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" /></g>
                      <g transform="translate(96 30)"><rect x="0" y="0" width="118" height="156" rx="10" fill="#fff" stroke="#E0E5F2" strokeWidth="2" /><rect x="34" y="-8" width="50" height="16" rx="5" fill="#6366F1" /><text x="59" y="26" fontFamily="Inter" fontSize="10" fontWeight="800" fill="#4F46E5" textAnchor="middle">JOB TEMPLATE</text><line x1="30" y1="48" x2="104" y2="48" stroke="#E5E9F2" strokeWidth="4" /><line x1="30" y1="72" x2="96" y2="72" stroke="#E5E9F2" strokeWidth="4" /><line x1="30" y1="96" x2="100" y2="96" stroke="#E5E9F2" strokeWidth="4" /><line x1="30" y1="120" x2="88" y2="120" stroke="#E5E9F2" strokeWidth="4" /><circle cx="16" cy="46" r="7" fill="#10B981" /><polyline points="13 46 15 48 19 43" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /><circle cx="16" cy="70" r="7" fill="#10B981" /><polyline points="13 70 15 72 19 67" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /><circle cx="16" cy="94" r="7" fill="#10B981" /><polyline points="13 94 15 96 19 91" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /><circle cx="16" cy="118" r="7" fill="#DBEAFE" /></g>
                      <g transform="translate(214 108)"><circle cx="24" cy="24" r="22" fill="#fff" stroke="#EDE4FB" strokeWidth="2" /><path d="M16 30V16l10 6 10-6v14" stroke="#7C3AED" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" /></g>
                      <circle cx="248" cy="76" r="12" fill="#2563EB" opacity="0.85" /><path d="M243 76h10M248 71v10" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
                    </svg>
                  </div>
                </aside>
              </div>
            </div>

            {/* ============ STEP 7 â€” WORKSPACE READY ============ */}
            <div className={`ob-step-panel ${currentStep.id === "complete" ? "is-active" : ""}`} id="stepPanel7">
              <div className="ob7-wrap">
                {/* HERO */}
                <section className="ob7-hero">
                  <div className="ob7-confetti" aria-hidden="true">
                    <span className="ob7-cf" style={{ left: "52%", background: "#7C3AED", animationDuration: "3.6s", animationDelay: ".2s" }} />
                    <span className="ob7-cf" style={{ left: "60%", background: "#2563EB", animationDuration: "4.2s", animationDelay: "1.1s" }} />
                    <span className="ob7-cf" style={{ left: "68%", background: "#10B981", animationDuration: "3.9s", animationDelay: ".6s" }} />
                    <span className="ob7-cf" style={{ left: "76%", background: "#F59E0B", animationDuration: "4.5s", animationDelay: "1.6s" }} />
                    <span className="ob7-cf" style={{ left: "84%", background: "#EC4899", animationDuration: "3.4s", animationDelay: ".9s" }} />
                  </div>
                  <div className="ob7-hero-copy">
                    <span className="ob7-pill"><Ico sw={2.4}><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" /></Ico>Final Step</span>
                    <h1 className="ob7-h1">You&apos;re All Set!</h1>
                    <p className="ob7-lead">Your Zodo Operating System is ready to go.</p>
                    <p className="ob7-sub">Everything is configured and your workspace is prepared to help you manage, track and grow your roofing business.</p>
                    <div className="ob7-prog"><span className="ps">Step {totalDataSteps} of {totalDataSteps}</span><span className="dot" /><span className="pn">Workspace Ready</span></div>
                    <div className="ob7-seg">
                      {Array.from({ length: totalDataSteps }).map((_, idx) => <i key={idx} className="on" />)}
                    </div>
                  </div>
                  <div className="ob7-hero-art">
                    <svg className="scene" viewBox="0 0 620 260" preserveAspectRatio="xMidYMax slice" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                      <defs>
                        <linearGradient id="ob7sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#CFE4FF" /><stop offset="1" stopColor="#EFE3FB" /></linearGradient>
                        <linearGradient id="ob7roof" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#3B82F6" /><stop offset="1" stopColor="#7C3AED" /></linearGradient>
                        <linearGradient id="ob7rocket" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FFFFFF" /><stop offset="1" stopColor="#DDE5FF" /></linearGradient>
                        <radialGradient id="ob7sun" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#FFF7D6" /><stop offset="1" stopColor="#FFF7D6" stopOpacity="0" /></radialGradient>
                      </defs>
                      <rect width="620" height="260" fill="url(#ob7sky)" />
                      <circle cx="505" cy="52" r="92" fill="url(#ob7sun)" />
                      <g className="ob7-cloud" opacity=".95"><ellipse cx="120" cy="54" rx="34" ry="15" fill="#fff" /><ellipse cx="150" cy="48" rx="26" ry="13" fill="#fff" /><ellipse cx="92" cy="58" rx="20" ry="11" fill="#fff" /></g>
                      <g className="ob7-cloud c2" opacity=".9"><ellipse cx="300" cy="36" rx="26" ry="11" fill="#fff" /><ellipse cx="324" cy="32" rx="18" ry="9" fill="#fff" /></g>
                      <path d="M0 214C90 188 170 206 250 198c90-9 150 16 230 6 60-8 110-24 140-18v72H0z" fill="#DCEBFB" />
                      <path d="M0 232c120-16 220 8 330 0 110-8 190 12 290 4v24H0z" fill="#CBE0F7" />
                      <g transform="translate(150 120)">
                        <rect x="6" y="40" width="120" height="74" rx="4" fill="#fff" stroke="#C7D2E5" strokeWidth="2" />
                        <path d="M-6 44L66 6l72 38z" fill="url(#ob7roof)" />
                        <rect x="74" y="18" width="30" height="18" rx="2" fill="#1E3A8A" transform="skewX(-18)" />
                        <rect x="22" y="58" width="24" height="22" rx="2" fill="#DBEAFE" />
                        <rect x="86" y="58" width="24" height="22" rx="2" fill="#DBEAFE" />
                        <rect x="54" y="74" width="22" height="40" rx="2" fill="#BFDBFE" />
                      </g>
                      <g transform="translate(118 176)"><rect x="12" y="10" width="7" height="26" fill="#8B5E34" /><circle cx="15" cy="8" r="16" fill="#34D399" /><circle cx="6" cy="16" r="11" fill="#10B981" /><circle cx="25" cy="16" r="11" fill="#10B981" /></g>
                      <g transform="translate(286 182)"><rect x="10" y="8" width="6" height="22" fill="#8B5E34" /><circle cx="13" cy="6" r="13" fill="#34D399" /><circle cx="5" cy="13" r="9" fill="#10B981" /><circle cx="21" cy="13" r="9" fill="#10B981" /></g>
                      <g className="ob7-rocket" transform="translate(392 46) rotate(18)">
                        <path d="M40 6c16 12 22 34 22 56 0 14-4 26-10 34H28c-6-8-10-20-10-34C18 40 24 18 40 6z" fill="url(#ob7rocket)" stroke="#C7D2E5" strokeWidth="1.5" />
                        <path d="M28 74L10 96l16-6z" fill="#6366F1" />
                        <path d="M52 74l18 22-16-6z" fill="#6366F1" />
                        <path d="M28 96h24l-12 26z" fill="#818CF8" />
                        <circle cx="40" cy="44" r="10" fill="#0EA5E9" stroke="#fff" strokeWidth="3" />
                        <path d="M35 44l4 4 7-8" stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M32 122c2 12 6 20 8 26 2-6 6-14 8-26-4 4-12 4-16 0z" fill="#F59E0B" />
                        <path d="M36 122c1 8 2 13 4 18 2-5 3-10 4-18-3 2-5 2-8 0z" fill="#FBBF24" />
                      </g>
                      <g fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".85"><path d="M360 70l-10-16M470 66l12-14M420 40l2-18" /></g>
                      <ellipse cx="430" cy="150" rx="70" ry="22" fill="#fff" opacity=".55" />
                    </svg>
                    <div className="ob7-hand">Let&apos;s Build<br />Something<br />Great!<svg viewBox="0 0 66 34" fill="none" stroke="#4338CA" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M2 30C14 10 40 4 62 8" /><polyline points="52 3 63 8 55 17" /></svg></div>
                  </div>
                </section>

                {/* STAT CARDS */}
                <div className="ob7-stats">
                  <div className="ob7-stat">
                    <span className="ob7-sico s-purple"><Ico><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" /><polyline points="3.27 6.96 12 12.01 20.73 6.96" /><line x1="12" y1="22.08" x2="12" y2="12" /></Ico></span>
                    <div><div className="ob7-sval">{payload.modules.length}</div><div className="ob7-slbl">Modules selected</div></div>
                    <span className="ob7-schev">&rsaquo;</span>
                  </div>
                  <div className="ob7-stat">
                    <span className="ob7-sico s-green"><Ico><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></Ico></span>
                    <div><div className="ob7-sval">{selectedFeatures.length}</div><div className="ob7-slbl">Features enabled</div></div>
                    <span className="ob7-schev">&rsaquo;</span>
                  </div>
                  <div className="ob7-stat">
                    <span className="ob7-sico s-blue"><Ico><circle cx="12" cy="12" r="10" /><polyline points="8 12 11 15 16 9" /></Ico></span>
                    <div><div className="ob7-sval">100%</div><div className="ob7-slbl">Setup complete</div></div>
                  </div>
                </div>

                {/* MAIN GRID */}
                <div className="ob7-grid">
                  <div className="ob7-success">
                    <div className="ob7-succ-head">
                      <span className="ob7-bigcheck"><Chk sw={3} /></span>
                      <div>
                        <h2>Workspace Successfully Configured!</h2>
                        <p className="ob7-succ-sub">Your Zodo CRM workspace is now ready. You can start using all the modules, features and templates we&apos;ve set up for your roofing business.</p>
                      </div>
                    </div>
                    <div className="ob7-checklist">
                      {([
                        { id: "brand", cls: "ob7-ii-purple", sub: "Business details & branding", icon: <><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></> },
                        { id: "services", cls: "ob7-ii-teal", sub: "Service areas & job speed", icon: <><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><polyline points="9 22 9 12 15 12 15 22" /></> },
                        { id: "workflow", cls: "ob7-ii-indigo", sub: "Modules & automation", icon: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82 2 2 0 1 1-2.83 2.83 1.65 1.65 0 0 0-2.82 1.18V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33 2 2 0 1 1-2.83-2.83 1.65 1.65 0 0 0 .33-1.82A1.65 1.65 0 0 0 3 13.5 2 2 0 0 1 3 9h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82 2 2 0 1 1 2.83-2.83A1.65 1.65 0 0 0 9 4.6 1.65 1.65 0 0 0 10 3.09V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33 2 2 0 1 1 2.83 2.83A1.65 1.65 0 0 0 19.4 9c.14.61.68 1.05 1.31 1.05H21a2 2 0 0 1 0 4h-.09c-.63 0-1.17.44-1.31 1.05z" /></> },
                        { id: "invoice", cls: "ob7-ii-violet", sub: "Numbering, tax & payments", icon: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="9" y1="13" x2="15" y2="13" /><line x1="9" y1="17" x2="13" y2="17" /></> },
                        { id: "team", cls: "ob7-ii-blue", sub: "Team members & roles", icon: <><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></> },
                        { id: "templates", cls: "ob7-ii-amber", sub: "Repair & replacement plans", icon: <><rect x="8" y="2" width="8" height="4" rx="1" /><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" /><path d="M9 12l2 2 4-4" /></> },
                      ] as Array<{ id: StepId; cls: string; sub: string; icon: ReactNode }>)
                        .filter((item) => steps.some((stepItem) => stepItem.id === item.id))
                        .map((item) => (
                          <div className="ob7-item" key={item.id}>
                            <span className={`ob7-iico ${item.cls}`}><Ico>{item.icon}</Ico></span>
                            <div className="ob7-itxt"><div className="t">{STEP_TITLES[item.id]}</div><div className="s">{item.sub}</div></div>
                            <span className="ob7-icheck"><Chk sw={3} /></span>
                          </div>
                        ))}
                    </div>
                    <div className="ob7-powered" aria-hidden="true">
                      <div className="ob7-pow-hand">Your Roofing<br />Business, Fully<br />Powered!</div>
                      <div className="ob7-glow"><span className="disc"><Chk sw={3} /></span></div>
                      <svg className="ob7-plants" viewBox="0 0 210 60" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M40 60c0-16-8-26-20-30 2 16 8 26 20 30z" fill="#34D399" /><path d="M50 60c0-18 8-28 22-32-2 18-8 28-22 32z" fill="#10B981" /><path d="M150 60c0-14-7-22-17-26 2 14 7 22 17 26z" fill="#34D399" /><path d="M160 60c0-16 7-24 19-27-2 15-7 23-19 27z" fill="#10B981" /><ellipse cx="105" cy="58" rx="60" ry="6" fill="#DCF2E6" opacity=".7" /></svg>
                    </div>
                  </div>

                  {/* LAUNCH CARD */}
                  <aside className="ob7-launch">
                    <div className="ob7-roofer">
                      <svg viewBox="0 0 340 210" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                        <defs>
                          <linearGradient id="ob7rroof" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#3B82F6" /><stop offset="1" stopColor="#7C3AED" /></linearGradient>
                          <linearGradient id="ob7rsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#CFE4FF" /><stop offset="1" stopColor="#EFE3FB" /></linearGradient>
                        </defs>
                        <rect width="340" height="210" fill="url(#ob7rsky)" />
                        <g opacity=".9"><rect x="30" y="96" width="96" height="70" rx="4" fill="#fff" stroke="#C7D2E5" strokeWidth="2" /><path d="M22 100L78 62l64 38z" fill="url(#ob7rroof)" /><rect x="48" y="120" width="22" height="20" fill="#DBEAFE" /><rect x="86" y="120" width="22" height="46" fill="#BFDBFE" /><rect x="84" y="70" width="30" height="16" rx="2" fill="#1E3A8A" transform="skewX(-20)" /></g>
                        <g transform="translate(150 40)"><rect x="12" y="8" width="6" height="20" fill="#8B5E34" /><circle cx="15" cy="6" r="13" fill="#34D399" /><circle cx="6" cy="13" r="9" fill="#10B981" /><circle cx="24" cy="13" r="9" fill="#10B981" /></g>
                        <g transform="translate(150 44)">
                          <path d="M60 78c-2-26 8-42 30-42s32 16 30 42z" fill="#2563EB" />
                          <path d="M90 36c14 0 22 8 24 20l14-30" stroke="#2563EB" strokeWidth="12" strokeLinecap="round" fill="none" />
                          <circle cx="128" cy="20" r="9" fill="#F5C9A6" />
                          <path d="M60 78l-16-24" stroke="#2563EB" strokeWidth="12" strokeLinecap="round" />
                          <circle cx="42" cy="52" r="8" fill="#F5C9A6" />
                          <circle cx="90" cy="22" r="16" fill="#F5C9A6" />
                          <path d="M74 20a16 16 0 0 1 32 0z" fill="#FBBF24" />
                          <rect x="70" y="18" width="40" height="6" rx="3" fill="#F59E0B" />
                          <path d="M84 26c2 6 10 6 12 0" stroke="#7C4A2D" strokeWidth="2" fill="none" strokeLinecap="round" />
                          <path d="M78 30c1 3 3 5 6 6M102 30c-1 3-3 5-6 6" stroke="#E2A176" strokeWidth="2" strokeLinecap="round" />
                        </g>
                        <g transform="translate(250 40)"><circle cx="24" cy="24" r="22" fill="#10B981" /><path d="M14 24l7 7 13-14" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" /></g>
                        <g fill="none" strokeLinecap="round" strokeWidth="4"><path d="M40 40l6 6" stroke="#F59E0B" /><path d="M300 120l6-6" stroke="#7C3AED" /><path d="M280 30l4 8" stroke="#EC4899" /><path d="M60 30l-6 6" stroke="#2563EB" /></g>
                      </svg>
                    </div>
                    <div className="ob7-launch-body">
                      <h3>Ready to Launch!</h3>
                      <p>Start creating jobs, tracking progress, sending invoices and more â€” all from one powerful platform.</p>
                      <a
                        href="#dashboard"
                        className="ob7-cta"
                        onClick={(event) => { event.preventDefault(); navigate("/dashboard", { replace: true }); }}
                      >
                        <Ico><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" /><path d="M12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z" /><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0" /><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5" /></Ico>
                        Go to Dashboard
                        <Ico sw={2.4}><line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" /></Ico>
                      </a>
                      <a href="#support" className="ob7-support" onClick={(event) => event.preventDefault()}>
                        <span className="hp"><Ico><path d="M3 18v-6a9 9 0 0 1 18 0v6" /><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" /></Ico></span>
                        Need help? Get Support
                        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" /></svg>
                      </a>
                    </div>
                  </aside>
                </div>
              </div>
            </div>

            {/* ============================ RIGHT PANEL ============================ */}
            <aside className="ob-right">
              {/* LIVE PREVIEW */}
              <div className="ob-card ob-side-card">
                <div className="ob-side-head">
                  <span className="sh-l"><Ico><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></Ico>Live Preview</span>
                  <a href="#profile" className="sh-r" onClick={(event) => event.preventDefault()}>View Full Profile <ArrowR /></a>
                </div>
                <div className="ob-preview">
                  <div className="pv-banner">
                    <img src={previewBannerImg} alt="Company banner" />
                    <div className="pv-logo">
                      {previewLogoUrl ? <img src={previewLogoUrl} alt="Company logo" /> : LOGO_PLACEHOLDER_SVG}
                    </div>
                  </div>
                  <div className="pv-body">
                    <div className="cn">{company.companyName || workspaceName}</div>
                    <div className="cs">Roofing &amp; Exterior Solutions</div>
                    <div className="pv-row"><Ico><circle cx="12" cy="12" r="9" /><line x1="3" y1="12" x2="21" y2="12" /></Ico>{company.domain || "yourcompany.com"}</div>
                    <div className="pv-row"><Ico><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.4-1.2a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" /></Ico>{company.phone || "+1 (000) 000-0000"}</div>
                    <div className="pv-row"><Ico><path d="M21 10c0 7-9 12-9 12s-9-5-9-12a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" /></Ico>{company.address || "Street, city, province/state, postal code"}</div>
                  </div>
                </div>
              </div>

              {/* SETUP INSIGHTS */}
              <div className="ob-card ob-side-card">
                <div className="ob-side-head">
                  <span className="sh-l"><Ico><path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.1V17h6v-.2c0-.8.4-1.6 1-2.1A7 7 0 0 0 12 2z" /></Ico>Setup Insights</span>
                </div>
                <div className="ob-insight">
                  <span className="ins-ico"><Chk sw={3} /></span>
                  <div className="ins-txt"><div className="t">Branded Estimates</div><div className="s">Your logo will appear on all estimates and proposals.</div></div>
                </div>
                <div className="ob-insight">
                  <span className="ins-ico"><Chk sw={3} /></span>
                  <div className="ins-txt"><div className="t">Invoice Identity</div><div className="s">Your business details will be added to all invoices.</div></div>
                </div>
                <div className="ob-insight">
                  <span className="ins-ico"><Chk sw={3} /></span>
                  <div className="ins-txt"><div className="t">Customer Emails</div><div className="s">Build trust with professional, branded email communication.</div></div>
                </div>
                <div className="ob-promo">
                  <svg className="plane" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></svg>
                  <div className="p-txt">A professional setup builds more trust and brings more jobs!</div>
                </div>
              </div>
            </aside>
          </div>
        </main>

        {/* BOTTOM ACTION BAR */}
        <footer className="ob-actionbar">
          <button type="button" className="ob-back" onClick={goBack} disabled={stepIndex === 0}>
            <Ico sw={2.4}><line x1="19" y1="12" x2="5" y2="12" /><polyline points="12 19 5 12 12 5" /></Ico>
            <span>Back</span>
          </button>
          <div className="ob-ab-center">
            <span className="ob-autosave"><span className="dot"><Chk sw={3} /></span>{autosaveLabel}</span>
            <span className="ab-div" />
            <span className="step-of">{stepOfLabel}</span>
          </div>
          <button
            type="button"
            className="ob-continue"
            disabled={isSaving}
            onClick={() => {
              if (isCompleteStep) {
                navigate("/dashboard", { replace: true });
                return;
              }
              goNext();
            }}
          >
            {continueLabel} <ArrowR />
          </button>
        </footer>
      </div>
    </div>
  );
}
