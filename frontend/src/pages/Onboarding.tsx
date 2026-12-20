import { offerGuidanceAfterSetup } from "@/features/guidance/storage";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Bot,
  Building2,
  Check,
  CheckCircle2,
  ClipboardList,
  FolderKanban,
  Layers3,
  Loader2,
  Plus,
  ReceiptText,
  Rocket,
  Settings2,
  Sparkles,
  Trash2,
  Upload,
  Users2,
  X,
  Zap,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import AddressAutocompleteInput from "@/components/address/AddressAutocompleteInput";
import { OnboardingNumberInput } from "@/components/onboarding/OnboardingNumberInput";
import { OnboardingTimezoneSelect } from "@/components/onboarding/OnboardingTimezoneSelect";
import { OnboardingTaxSettings } from "@/components/onboarding/OnboardingTaxSettings";
import { COUNTRIES } from "@/hooks/useSignupWizard";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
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
import {
  AI_BUSINESS_TYPE_OPTIONS,
  ANALYTICS_METRIC_OPTIONS,
  CURRENCY_OPTIONS,
  DATE_FORMAT_OPTIONS,
  ONBOARDING_MODULES,
  PROJECT_STATUS_OPTIONS,
  ROOFING_SERVICE_OPTIONS,
  TASK_STATUS_OPTIONS,
  TEAM_ROLE_OPTIONS,
  getAllowedOnboardingModules,
  getDefaultOnboardingPayload,
  resolveEnabledFeaturePreview,
  type OnboardingJobTemplate,
  type OnboardingModuleId,
  type OnboardingPayload,
  type TenantAccessPayload,
  type TenantOnboardingApiResponse,
} from "@/lib/onboarding-config";
import { cn } from "@/lib/utils";
import {
  completeTenantOnboarding,
  getTenantOnboarding,
  getOnboardingAddressSuggestions,
} from "@/features/onboarding/services/onboarding-service";
import { uploadCompanyLogo } from "@/features/settings/services/settings-service";
import { pushWorkspaceBranding } from "@/features/settings/context/workspace-branding";
import { detectUserLocalization } from "@/lib/user-localization";
import logo from "../Images/Logo/logo.png";
import roofingHouse from "@/assets/onboarding/roofing-house.png";

type LegacyStepId = "modules" | "settings" | "projects" | "ai" | "analytics";
type StepId = "brand" | "services" | "workflow" | "invoice" | "team" | "templates" | "complete" | LegacyStepId;

interface WizardStep {
  id: StepId;
  title: string;
  subtitle: string;
  icon: typeof Layers3;
  optional?: boolean;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_COMPANY_LOGO_SIZE_BYTES = 2 * 1024 * 1024;

const STEP_META: Record<Exclude<StepId, "complete" | LegacyStepId>, WizardStep> = {
  brand: {
    id: "brand",
    title: "Company Identity",
    subtitle: "Set the name, contact details, and billing identity used across estimates, invoices, and emails.",
    icon: Building2,
  },
  services: {
    id: "services",
    title: "Roofing Profile",
    subtitle: "Tell Zodo what kind of roofing work you sell and how fast jobs usually move.",
    icon: ClipboardList,
  },
  workflow: {
    id: "workflow",
    title: "Workflow Builder",
    subtitle: "Choose launch modules and automation defaults for lead-to-job delivery.",
    icon: Settings2,
  },
  invoice: {
    id: "invoice",
    title: "Estimate & Invoice Defaults",
    subtitle: "Configure numbering, tax, payment terms, and deposit expectations.",
    icon: ReceiptText,
  },
  team: {
    id: "team",
    title: "Team Setup",
    subtitle: "Invite teammates now or skip and do it later.",
    icon: Users2,
    optional: true,
  },
  templates: {
    id: "templates",
    title: "Job Templates",
    subtitle: "Preload repeatable repair and replacement task plans.",
    icon: FolderKanban,
    optional: true,
  },
};

const PLAN_ACCENTS: Record<PlanKey, { badge: string; tone: string; highlight: string }> = {
  basic: {
    badge: "Starter Plan",
    tone: "text-cyan-700",
    highlight: "from-cyan-500/15 via-sky-500/10 to-white",
  },
  standard: {
    badge: "Professional Plan",
    tone: "text-emerald-700",
    highlight: "from-emerald-500/15 via-cyan-500/10 to-white",
  },
  premium: {
    badge: "Enterprise Plan",
    tone: "text-fuchsia-700",
    highlight: "from-fuchsia-500/15 via-cyan-500/10 to-white",
  },
};

const MODULE_CARD_TONES = [
  "from-emerald-400 to-emerald-600",
  "from-violet-500 to-fuchsia-600",
  "from-sky-400 to-blue-600",
  "from-orange-400 to-orange-600",
  "from-indigo-400 to-blue-600",
  "from-lime-400 to-emerald-500",
  "from-cyan-400 to-teal-600",
  "from-purple-400 to-violet-600",
  "from-teal-400 to-emerald-500",
  "from-amber-400 to-orange-500",
  "from-blue-400 to-indigo-600",
] as const;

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
    // A Canadian roofing CRM: CAD unless the browser names another listed
    // country ("en-US" is the default locale for many Canadians).
    currency: (country !== "US" && currencyByCountry[country]) || "CAD",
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

function buildSteps(plan: PlanKey): WizardStep[] {
  return [
    STEP_META.brand,
    STEP_META.services,
    STEP_META.workflow,
    STEP_META.invoice,
    STEP_META.team,
    ...(plan !== "basic" ? [STEP_META.templates] : []),
    {
      id: "complete",
      title: "Workspace Ready",
      subtitle: "Your workspace is configured and ready to use.",
      icon: CheckCircle2,
    },
  ];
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
  const [invitationResults, setInvitationResults] = useState<TenantOnboardingApiResponse["invitationResults"]>([]);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const plan = tenant?.plan || "standard";
  const steps = useMemo(() => buildSteps(plan), [plan]);
  const currentStep = steps[stepIndex] || steps[0];
  const progress = steps.length > 1 ? (stepIndex / (steps.length - 1)) * 100 : 0;
  const selectedFeatures = useMemo(
    () => resolveEnabledFeaturePreview(payload?.modules || []),
    [payload?.modules]
  );
  const allowedModules = useMemo(
    () => getAllowedOnboardingModules(plan),
    [plan]
  );
  const currentStepError = payload ? getStepError(currentStep?.id || "brand", payload) : null;
  const nextDisabled = isSaving || (currentStep.id !== "team" && Boolean(currentStepError));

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
          setStepIndex(buildSteps(data.tenant.plan).length - 1);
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
  };

  if (isLoading || !tenant || !payload) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(circle_at_top_left,rgba(6,182,212,0.15),transparent_35%),radial-gradient(circle_at_bottom_right,rgba(34,197,94,0.12),transparent_30%),#f8fafc]">
        <div className="flex items-center gap-3 rounded-full border border-slate-200 bg-white/85 px-5 py-3 text-sm font-medium text-slate-700 shadow-lg backdrop-blur">
          <Loader2 className="h-3 w-3 animate-spin text-cyan-600" />
          Loading your workspace setup...
        </div>
      </div>
    );
  }

  const accent = PLAN_ACCENTS[plan];
  const stepCountLabel =
    currentStep.id === "complete"
      ? "Complete"
      : `Step ${Math.min(stepIndex + 1, steps.length - 1)} of ${steps.length - 1}`;
  const countryLabel = tenant.country || "Canada";
  const countryFlag = /canada/i.test(countryLabel) ? "🇨🇦" : "🌐";

  return (
    <div className="min-h-screen bg-card text-foreground">
      <div className="grid min-h-screen overflow-hidden bg-card lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="relative hidden min-h-screen overflow-hidden border-r border-slate-100 bg-[linear-gradient(180deg,#ffffff_0%,#f8fffd_56%,#edf9f6_100%)] lg:px-6 lg:py-5 lg:flex lg:flex-col">
          <div className="flex items-center gap-2">
            <img src={logo} alt="Zodo CRM" className="h-7 w-auto" />
            <span className="text-lg font-semibold tracking-tight text-slate-500">CRM</span>
          </div>

          <div className="mt-5">
            <h1 className="text-[23px] font-semibold leading-[1.08] tracking-[-0.01em] text-foreground">
              Configure your workspace
            </h1>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Badge className={cn("border border-amber-200 bg-amber-50 px-2.5 py-1 text-[12px] font-medium", accent.tone)}>
                {accent.badge}
              </Badge>
              <span className="text-xs text-slate-500">Upgrade anytime</span>
            </div>
          </div>

          <p className="mt-5 text-sm font-medium text-foreground">{stepCountLabel}</p>

          <div className="relative mt-3 flex-1">
            <div className="absolute left-[15px] top-6 bottom-6 w-px bg-slate-200" />
            <div className="relative space-y-2">
                {steps.map((step, index) => {
                  const Icon = step.icon;
                  const isActive = index === stepIndex;
                  const isPast = index < stepIndex;

                  return (
                    <div
                      key={step.id}
                      className={cn(
                        "relative flex items-start gap-3 rounded-xl px-3 py-2 transition-all",
                        isActive
                          ? "bg-emerald-50 shadow-[0_14px_35px_rgba(16,185,129,0.10)] ring-1 ring-emerald-100"
                          : isPast
                            ? "bg-card"
                            : "bg-transparent"
                      )}
                    >
                      <div
                        className={cn(
                          "relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border",
                          isPast
                            ? "border-emerald-200 bg-emerald-500 text-white"
                            : isActive
                              ? "border-emerald-500 bg-emerald-500 text-white"
                              : "border-slate-200 bg-card text-slate-400"
                        )}
                      >
                        {isPast ? <Check className="h-3 w-3" /> : <Icon className="h-3 w-3" />}
                      </div>
                      <div className="min-w-0">
                        <p className="text-[13px] font-semibold text-slate-900">
                          {step.title}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-4 text-slate-500">
                          {step.subtitle}
                        </p>
                        {step.optional ? (
                          <p className="mt-1 inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                            Optional
                          </p>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>

          <div className="pointer-events-none -mx-6 mt-4">
            <div className="h-28 bg-[radial-gradient(circle_at_20%_100%,rgba(16,185,129,0.18),transparent_38%),radial-gradient(circle_at_90%_88%,rgba(59,130,246,0.12),transparent_34%)]">
              <img src={roofingHouse} alt="" className="mx-auto h-full w-full object-contain object-bottom" />
            </div>
          </div>
        </aside>

        <section className="flex min-w-0 flex-col bg-card">
          <div className="flex items-center justify-between gap-4 border-b border-slate-100 px-4 py-3 sm:px-6">
            <div className="flex flex-wrap items-center gap-4">
              <button type="button" className="flex items-center gap-2 text-sm font-medium text-slate-900">
                <span>{tenant.name}</span>
                <span className="text-slate-400">⌄</span>
              </button>
              <button type="button" className="flex items-center gap-2 text-sm font-medium text-slate-700">
                <span>{countryFlag}</span>
                <span>{countryLabel}</span>
                <span className="text-slate-400">⌄</span>
              </button>
            </div>
            <Button type="button" variant="outline" size="icon" className="h-8 w-8 rounded-lg border-slate-200" onClick={() => navigate("/dashboard", { replace: true })}>
              <X className="h-3 w-3" />
            </Button>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6">
            <div className="rounded-xl border border-slate-200/80 bg-card px-4 py-3 shadow-[0_12px_40px_rgba(15,23,42,0.04)]">
              <div className="grid gap-3 lg:grid-cols-[1fr_1.35fr_0.55fr_0.55fr] lg:items-center">
                <div className="space-y-2 border-slate-100 lg:border-r lg:pr-10">
                  <p className="text-sm font-medium text-slate-700">Progress</p>
                  <div className="flex items-center gap-4">
                    <span className="text-xl font-semibold text-emerald-600">{Math.round(progress)}%</span>
                    <Progress value={progress} className="h-1.5 flex-1 bg-slate-100" />
                  </div>
                </div>
                <div className="flex items-center gap-4 border-slate-100 lg:border-r lg:px-10">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                    <Zap className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900">Automation Ready</p>
                    <p className="mt-1 text-xs leading-4 text-slate-500">
                      Default stages, statuses, invoice settings, and module access will be prepared as soon as you finish.
                    </p>
                  </div>
                </div>
                <div className="text-center border-slate-100 lg:border-r">
                  <p className="text-xl font-semibold text-emerald-600">{payload.modules.length}</p>
                  <p className="mt-1 text-sm text-slate-500">Modules selected</p>
                </div>
                <div className="text-center">
                  <p className="text-xl font-semibold text-sky-500">{selectedFeatures.length}</p>
                  <p className="mt-1 text-sm text-slate-500">Features enabled</p>
                </div>
              </div>
            </div>

            <div className="mt-5">
              <h2 className="text-xl font-semibold tracking-[-0.01em] text-slate-950">{currentStep.title}</h2>
              <p className="mt-1.5 text-xs text-slate-500">{currentStep.subtitle}</p>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={currentStep.id}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.22, ease: "easeOut" }}
                className="py-4"
              >
                {currentStep.id === "brand" ? (
                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="md:col-span-2">
                      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-center gap-3">
                          <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-card">
                            {logoPreviewUrl ? (
                              <img src={logoPreviewUrl} alt="Company logo preview" className="h-full w-full object-contain p-2" />
                            ) : (
                              <Building2 className="h-6 w-6 text-slate-400" />
                            )}
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-slate-900">Company logo</p>
                            <p className="mt-0.5 text-xs text-slate-500">PNG, JPG, WEBP, or SVG. Maximum 2MB.</p>
                          </div>
                        </div>
                        <input
                          ref={logoInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/svg+xml"
                          className="hidden"
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            if (file) void handleLogoUpload(file);
                          }}
                        />
                        <Button
                          type="button"
                          variant="outline"
                          className="h-10 rounded-xl"
                          onClick={() => logoInputRef.current?.click()}
                          disabled={isUploadingLogo}
                        >
                          {isUploadingLogo ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                          {isUploadingLogo ? "Uploading..." : "Upload logo"}
                        </Button>
                      </div>
                    </div>
                    {[
                      ["companyName", "Company Name", "Company name"],
                      ["domain", "Website / Domain", "Your website or domain"],
                      ["email", "Company Email", "Your business email address"],
                      ["phone", "Company Phone", "Your business phone number"],
                      ["taxId", "GST/HST Number", "Your registered GST/HST number"],
                    ].map(([field, label, placeholder]) => (
                      <div key={field} className="space-y-2">
                        <Label htmlFor={`company-${field}`}>{label}{field === "companyName" ? " *" : ""}</Label>
                        <Input
                          id={`company-${field}`}
                          value={String(payload.companyProfile?.[field as keyof NonNullable<OnboardingPayload["companyProfile"]>] || "")}
                          onChange={(event) =>
                            setPayload((current) =>
                              current
                                ? {
                                    ...current,
                                    companyProfile: {
                                      companyName: current.companyProfile?.companyName || "",
                                      domain: current.companyProfile?.domain || "",
                                      email: current.companyProfile?.email || "",
                                      phone: current.companyProfile?.phone || "",
                                      address: current.companyProfile?.address || "",
                                      taxId: current.companyProfile?.taxId || "",
                                      [field]: event.target.value,
                                    },
                                  }
                                : current
                            )
                          }
                          placeholder={placeholder}
                          className="h-10 rounded-xl"
                        />
                      </div>
                    ))}
                    <div className="space-y-2 md:col-span-2">
                      <Label>Business Address</Label>
                      <AddressAutocompleteInput
                        aria-label="Business Address"
                        fetchSuggestions={getOnboardingAddressSuggestions}
                        value={payload.companyProfile?.address || ""}
                        onValueChange={(address) =>
                          setPayload((current) =>
                            current
                              ? {
                                  ...current,
                                  companyProfile: {
                                    companyName: current.companyProfile?.companyName || "",
                                    domain: current.companyProfile?.domain || "",
                                    email: current.companyProfile?.email || "",
                                    phone: current.companyProfile?.phone || "",
                                    address,
                                    taxId: current.companyProfile?.taxId || "",
                                  },
                                }
                              : current
                          )
                        }
                        placeholder="Street, city, province/state, postal code"
                        className="h-10 rounded-xl"
                      />
                    </div>
                  </div>
                ) : null}

                {currentStep.id === "services" ? (
                  <div className="space-y-4">
                    <div className="grid gap-3 md:grid-cols-3">
                      {ROOFING_SERVICE_OPTIONS.map((option) => {
                        const selected = payload.businessProfile?.services?.includes(option.value) ?? false;
                        return (
                          <label
                            key={option.value}
                            className={cn(
                              "flex items-center gap-3 rounded-xl border px-4 py-3",
                              selected ? "border-slate-950 bg-slate-950 text-white" : "border-slate-200 bg-card text-slate-700"
                            )}
                          >
                            <Checkbox
                              checked={selected}
                              onCheckedChange={(checked) =>
                                setPayload((current) => {
                                  if (!current) return current;
                                  const services = current.businessProfile?.services || [];
                                  return {
                                    ...current,
                                    businessProfile: {
                                      services: checked
                                        ? [...services, option.value]
                                        : services.filter((service) => service !== option.value),
                                      serviceArea: current.businessProfile?.serviceArea || "",
                                      primaryRoofMaterial: current.businessProfile?.primaryRoofMaterial || "",
                                      averageJobDays: current.businessProfile?.averageJobDays || 5,
                                      emergencyJobs: current.businessProfile?.emergencyJobs === true,
                                    },
                                  };
                                })
                              }
                            />
                            <span className="text-sm font-medium">{option.label}</span>
                          </label>
                        );
                      })}
                    </div>
                    <div className="grid gap-3 md:grid-cols-3">
                      <div className="space-y-2">
                        <Label>Service Area *</Label>
                        <Input
                          value={payload.businessProfile?.serviceArea || ""}
                          onChange={(event) =>
                            setPayload((current) =>
                              current
                                ? {
                                    ...current,
                                    businessProfile: {
                                      services: current.businessProfile?.services || [],
                                      serviceArea: event.target.value,
                                      primaryRoofMaterial: current.businessProfile?.primaryRoofMaterial || "",
                                      averageJobDays: current.businessProfile?.averageJobDays || 5,
                                      emergencyJobs: current.businessProfile?.emergencyJobs === true,
                                    },
                                  }
                                : current
                            )
                          }
                          placeholder="Surrey, BC + 50km"
                          className="h-10 rounded-xl"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Primary Roof Material</Label>
                        <Input
                          value={payload.businessProfile?.primaryRoofMaterial || ""}
                          onChange={(event) =>
                            setPayload((current) =>
                              current
                                ? {
                                    ...current,
                                    businessProfile: {
                                      services: current.businessProfile?.services || [],
                                      serviceArea: current.businessProfile?.serviceArea || "",
                                      primaryRoofMaterial: event.target.value,
                                      averageJobDays: current.businessProfile?.averageJobDays || 5,
                                      emergencyJobs: current.businessProfile?.emergencyJobs === true,
                                    },
                                  }
                                : current
                            )
                          }
                          placeholder="Asphalt shingles"
                          className="h-10 rounded-xl"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Standard Job Time</Label>
                        <Input
                          type="number"
                          min={1}
                          max={30}
                          value={payload.businessProfile?.averageJobDays || 5}
                          onChange={(event) =>
                            setPayload((current) =>
                              current
                                ? {
                                    ...current,
                                    businessProfile: {
                                      services: current.businessProfile?.services || [],
                                      serviceArea: current.businessProfile?.serviceArea || "",
                                      primaryRoofMaterial: current.businessProfile?.primaryRoofMaterial || "",
                                      averageJobDays: Number(event.target.value) || 5,
                                      emergencyJobs: current.businessProfile?.emergencyJobs === true,
                                    },
                                  }
                                : current
                            )
                          }
                          className="h-10 rounded-xl"
                        />
                      </div>
                    </div>
                  </div>
                ) : null}

                {currentStep.id === "workflow" ? (
                  <div className="space-y-4">
                    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                      {allowedModules.map((moduleId, moduleIndex) => {
                        const module = ONBOARDING_MODULES[moduleId];
                        const enabled = payload.modules.includes(moduleId);
                        const Icon = STEP_META.workflow.icon;
                        return (
                          <button
                            key={moduleId}
                            type="button"
                            onClick={() =>
                              setPayload((current) =>
                                current
                                  ? {
                                      ...current,
                                      modules: enabled
                                        ? current.modules.filter((value) => value !== moduleId)
                                        : [...current.modules, moduleId],
                                    }
                                  : current
                              )
                            }
                            className={cn(
                              "group relative min-h-[108px] rounded-xl border bg-card p-4 text-left transition-all hover:-translate-y-0.5 hover:shadow-[0_18px_45px_rgba(15,23,42,0.08)]",
                              enabled ? "border-emerald-200 shadow-[0_12px_34px_rgba(15,23,42,0.05)]" : "border-slate-200"
                            )}
                          >
                            <div className="flex items-start gap-4">
                              <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-lg", MODULE_CARD_TONES[moduleIndex % MODULE_CARD_TONES.length])}>
                                <Icon className="h-4 w-4" />
                              </div>
                              <div className="min-w-0 pr-5">
                                <p className="font-semibold text-slate-950">{module.label}</p>
                                <p className="mt-1 text-xs leading-4 text-slate-500">{module.description}</p>
                              </div>
                            </div>
                            {enabled ? (
                              <span className="absolute right-3 top-3 flex h-4 w-4 items-center justify-center rounded-md bg-emerald-500 text-white">
                                <Check className="h-3 w-3" />
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid gap-4 md:grid-cols-3">
                      {[
                        ["autoCreateClientFromWonLead", "Won lead creates client"],
                        ["autoCreateProjectFromClient", "Converted client creates job"],
                        ["requireInspectionBeforeEstimate", "Flag skipped inspections"],
                      ].map(([field, label]) => (
                        <label key={field} className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                          <span className="text-sm font-medium text-slate-700">{label}</span>
                          <Switch
                            checked={payload.workflowSettings?.[field as keyof NonNullable<OnboardingPayload["workflowSettings"]>] !== false}
                            onCheckedChange={(checked) =>
                              setPayload((current) =>
                                current
                                  ? {
                                      ...current,
                                      workflowSettings: {
                                        autoCreateClientFromWonLead: current.workflowSettings?.autoCreateClientFromWonLead !== false,
                                        autoCreateProjectFromClient: current.workflowSettings?.autoCreateProjectFromClient !== false,
                                        requireInspectionBeforeEstimate: current.workflowSettings?.requireInspectionBeforeEstimate !== false,
                                        defaultProjectPipeline: "roofing_repair_replacement",
                                        [field]: checked,
                                      },
                                    }
                                  : current
                              )
                            }
                          />
                        </label>
                      ))}
                    </div>

                    <div className="grid gap-3 md:grid-cols-3">
                      <div className="space-y-2">
                        <Label>Currency</Label>
                        <Select value={payload.settings.currency} onValueChange={(value) => setPayload((current) => current ? { ...current, settings: { ...current.settings, currency: value as OnboardingPayload["settings"]["currency"] } } : current)}>
                          <SelectTrigger className="h-10 rounded-xl"><SelectValue /></SelectTrigger>
                          <SelectContent>{CURRENCY_OPTIONS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label>Timezone</Label>
                        <OnboardingTimezoneSelect value={payload.settings.timezone} onValueChange={(timezone) => setPayload((current) => current ? { ...current, settings: { ...current.settings, timezone } } : current)} />
                      </div>
                      <div className="space-y-2">
                        <Label>Date Format</Label>
                        <Select value={payload.settings.dateFormat} onValueChange={(value) => setPayload((current) => current ? { ...current, settings: { ...current.settings, dateFormat: value as OnboardingPayload["settings"]["dateFormat"] } } : current)}>
                          <SelectTrigger className="h-10 rounded-xl"><SelectValue /></SelectTrigger>
                          <SelectContent>{DATE_FORMAT_OPTIONS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                    </div>
                  </div>
                ) : null}

                {currentStep.id === "invoice" ? (
                  <div className="grid gap-3 md:grid-cols-3">
                    {[
                      ["invoicePrefix", "Invoice Prefix", "INV-"],
                      ["paymentTermsDays", "Payment Terms Days", "14"],
                      ["defaultDepositPercent", "Default Deposit %", "30"],
                    ].map(([field, label, placeholder]) => (
                      <div key={field} className="space-y-2">
                        <Label>{label}</Label>
                        <Input
                          aria-label={label}
                          type={field === "invoicePrefix" ? "text" : "number"}
                          min={field === "invoicePrefix" ? undefined : 0}
                          max={field === "invoicePrefix" ? undefined : field === "paymentTermsDays" ? 120 : 100}
                          value={String(payload.invoiceSettings?.[field as keyof NonNullable<OnboardingPayload["invoiceSettings"]>] ?? "")}
                          placeholder={placeholder}
                          onChange={(event) =>
                            setPayload((current) =>
                              current
                                ? {
                                    ...current,
                                    invoiceSettings: {
                                      invoicePrefix: current.invoiceSettings?.invoicePrefix || "INV-",
                                      paymentTermsDays: current.invoiceSettings?.paymentTermsDays ?? 14,
                                      defaultDepositPercent: current.invoiceSettings?.defaultDepositPercent ?? 30,
                                      gstRate: current.invoiceSettings?.gstRate || 0,
                                      pstRate: current.invoiceSettings?.pstRate || 0,
                                      enablePst: current.invoiceSettings?.enablePst !== false,
                                      ...current.invoiceSettings,
                                      [field]: field === "invoicePrefix" ? event.target.value : Number(event.target.value),
                                    },
                                  }
                                : current
                            )
                          }
                          className="h-10 rounded-xl"
                        />
                      </div>
                    ))}
                    <p className="text-sm text-slate-600 md:col-span-3">Default deposit is the percentage requested upfront on a job, not an additional tax or charge. Set 0 for no deposit.</p>
                    <OnboardingTaxSettings value={payload.invoiceSettings || {}} onChange={(patch) =>
                      setPayload((current) => current ? {
                        ...current,
                        invoiceSettings: { ...getDefaultOnboardingPayload(plan).invoiceSettings!, ...current.invoiceSettings, ...patch },
                      } : current)
                    } />
                  </div>
                ) : null}

                {currentStep.id === "modules" ? (
                  <div className="space-y-4">
                    <div className="rounded-3xl border border-slate-200/80 bg-slate-50/80 p-4">
                      <p className="text-sm text-slate-600">
                        Dashboard, calendar, and tasks are already ready for every workspace.
                        Choose the rest of the modules you want live on day one.
                      </p>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                      {allowedModules.map((moduleId) => {
                        const module = ONBOARDING_MODULES[moduleId];
                        const enabled = payload.modules.includes(moduleId);

                        return (
                          <Card
                            key={moduleId}
                            className={cn(
                              "border transition-all",
                              enabled
                                ? "border-slate-950 bg-slate-950 text-white shadow-lg shadow-slate-950/10"
                                : "border-slate-200 bg-card hover:border-slate-300",
                              "highlight" in module && module.highlight && enabled
                                ? "bg-[radial-gradient(circle_at_top_left,rgba(34,211,238,0.22),transparent_35%),linear-gradient(145deg,#0f172a,#111827)]"
                                : ""
                            )}
                          >
                            <CardContent className="p-4">
                              <div className="flex items-start justify-between gap-3">
                                <div>
                                  <div className="flex items-center gap-2">
                                    <p className="text-base font-semibold">
                                      {module.label}
                                    </p>
                                    {"highlight" in module && module.highlight ? (
                                      <Badge
                                        className={cn(
                                          "border-0",
                                          enabled
                                            ? "bg-white/15 text-white"
                                            : "bg-fuchsia-100 text-fuchsia-700"
                                        )}
                                      >
                                        AI
                                      </Badge>
                                    ) : null}
                                  </div>
                                  <p
                                    className={cn(
                                      "mt-2 text-sm leading-6",
                                      enabled ? "text-slate-200" : "text-slate-600"
                                    )}
                                  >
                                    {module.description}
                                  </p>
                                </div>
                                <Switch
                                  checked={enabled}
                                  onCheckedChange={(checked) =>
                                    setPayload((current) =>
                                      current
                                        ? {
                                            ...current,
                                            modules: checked
                                              ? [...current.modules, moduleId]
                                              : current.modules.filter((value) => value !== moduleId),
                                          }
                                        : current
                                    )
                                  }
                                />
                              </div>

                              <div
                                className={cn(
                                  "mt-3 flex flex-wrap gap-2",
                                  enabled ? "text-slate-100" : "text-slate-500"
                                )}
                              >
                                {module.featureIds.map((feature) => (
                                  <span
                                    key={feature}
                                    className={cn(
                                      "rounded-full border px-3 py-1 text-xs font-medium capitalize",
                                      enabled
                                        ? "border-white/15 bg-white/10"
                                        : "border-slate-200 bg-slate-50"
                                    )}
                                  >
                                    {feature.replace(/([A-Z])/g, " $1")}
                                  </span>
                                ))}
                              </div>
                            </CardContent>
                          </Card>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                {currentStep.id === "settings" ? (
                  <div className="grid gap-3 md:grid-cols-3">
                    <div className="space-y-2">
                      <Label>Currency</Label>
                      <Select
                        value={payload.settings.currency}
                        onValueChange={(value) =>
                          setPayload((current) =>
                            current
                              ? {
                                  ...current,
                                  settings: { ...current.settings, currency: value as OnboardingPayload["settings"]["currency"] },
                                }
                              : current
                          )
                        }
                      >
                        <SelectTrigger className="h-10 rounded-xl">
                          <SelectValue placeholder="Select currency" />
                        </SelectTrigger>
                        <SelectContent>
                          {CURRENCY_OPTIONS.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label>Timezone</Label>
                      <OnboardingTimezoneSelect
                        value={payload.settings.timezone}
                        onValueChange={(timezone) =>
                          setPayload((current) =>
                            current
                              ? {
                                  ...current,
                                  settings: { ...current.settings, timezone },
                                }
                              : current
                          )
                        }
                      />
                    </div>

                    <div className="space-y-2">
                      <Label>Date Format</Label>
                      <Select
                        value={payload.settings.dateFormat}
                        onValueChange={(value) =>
                          setPayload((current) =>
                            current
                              ? {
                                  ...current,
                                  settings: { ...current.settings, dateFormat: value as OnboardingPayload["settings"]["dateFormat"] },
                                }
                              : current
                          )
                        }
                      >
                        <SelectTrigger className="h-10 rounded-xl">
                          <SelectValue placeholder="Select format" />
                        </SelectTrigger>
                        <SelectContent>
                          {DATE_FORMAT_OPTIONS.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                ) : null}

                {currentStep.id === "team" ? (
                  <div className="space-y-2">
                    {payload.teamInvites.map((invite, index) => {
                      const showInviteError =
                        showValidation &&
                        invite.email.trim().length > 0 &&
                        !EMAIL_REGEX.test(invite.email.trim());

                      return (
                        <div
                          key={index}
                          className="grid gap-3 rounded-3xl border border-slate-200/80 bg-slate-50/70 p-4 md:grid-cols-[minmax(0,1fr)_200px_auto]"
                        >
                          <div className="space-y-2">
                            <Label>Teammate Email</Label>
                            <Input
                              value={invite.email}
                              onChange={(event) =>
                                setPayload((current) =>
                                  current
                                    ? {
                                        ...current,
                                        teamInvites: current.teamInvites.map((item, rowIndex) =>
                                          rowIndex === index
                                            ? { ...item, email: event.target.value }
                                            : item
                                        ),
                                      }
                                    : current
                                )
                              }
                              placeholder="name@company.com"
                              className={cn("h-10 rounded-xl", showInviteError && "border-rose-300 focus-visible:ring-rose-200")}
                            />
                            {showInviteError ? (
                              <p className="text-sm text-rose-600">
                                Enter a valid email address.
                              </p>
                            ) : null}
                          </div>

                          <div className="space-y-2">
                            <Label>Role</Label>
                            <Select
                              value={invite.role}
                              onValueChange={(value) =>
                                setPayload((current) =>
                                  current
                                    ? {
                                        ...current,
                                        teamInvites: current.teamInvites.map((item, rowIndex) =>
                                          rowIndex === index
                                            ? { ...item, role: value as typeof invite.role }
                                            : item
                                        ),
                                      }
                                    : current
                                )
                              }
                            >
                              <SelectTrigger className="h-10 rounded-xl">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {TEAM_ROLE_OPTIONS.map((option) => (
                                  <SelectItem key={option.value} value={option.value}>
                                    {option.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          <div className="flex items-end">
                            <Button
                              type="button"
                              variant="ghost"
                              className="h-10 rounded-xl text-slate-500"
                              onClick={() =>
                                setPayload((current) =>
                                  current
                                    ? {
                                        ...current,
                                        teamInvites:
                                          current.teamInvites.length === 1
                                            ? [{ email: "", role: "manager" }]
                                            : current.teamInvites.filter((_, rowIndex) => rowIndex !== index),
                                      }
                                    : current
                                )
                              }
                            >
                              Remove
                            </Button>
                          </div>
                        </div>
                      );
                    })}

                    <div className="flex flex-wrap items-center gap-3">
                      <Button
                        type="button"
                        variant="outline"
                        className="rounded-xl"
                        onClick={() =>
                          setPayload((current) =>
                            current
                              ? {
                                  ...current,
                                  teamInvites: [...current.teamInvites, { email: "", role: "employee" }],
                                }
                              : current
                          )
                        }
                      >
                        Add another
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        className="rounded-xl text-slate-500"
                        onClick={() => {
                          setPayload((current) =>
                            current
                              ? { ...current, teamInvites: [{ email: "", role: "manager" }] }
                              : current
                          );
                          setShowValidation(false);
                          setStepIndex((current) => Math.min(current + 1, steps.length - 1));
                        }}
                      >
                        Skip for now
                      </Button>
                    </div>
                  </div>
                ) : null}

                {currentStep.id === "projects" ? (
                  <div className="space-y-4">
                    <div className="space-y-3">
                      <Label>Default Project Status</Label>
                      <div className="grid gap-3 md:grid-cols-3">
                        {PROJECT_STATUS_OPTIONS.map((option) => {
                          const selected =
                            payload.projectSettings?.defaultProjectStatus === option.value;

                          return (
                            <button
                              key={option.value}
                              type="button"
                              onClick={() =>
                                setPayload((current) =>
                                  current
                                    ? {
                                        ...current,
                                        projectSettings: {
                                          defaultProjectStatus: option.value,
                                          taskStatuses:
                                            current.projectSettings?.taskStatuses || ["pending", "in_progress", "done"],
                                        },
                                      }
                                    : current
                                )
                              }
                              className={cn(
                                "rounded-3xl border px-4 py-4 text-left transition-all",
                                selected
                                  ? "border-slate-950 bg-slate-950 text-white"
                                  : "border-slate-200 bg-card text-slate-700 hover:border-slate-300"
                              )}
                            >
                              <p className="font-semibold">{option.label}</p>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-3">
                      <Label>Task Statuses</Label>
                      <div className="grid gap-3 md:grid-cols-3">
                        {TASK_STATUS_OPTIONS.map((option) => {
                          const selected =
                            payload.projectSettings?.taskStatuses?.includes(option.value) ?? false;

                          return (
                            <label
                              key={option.value}
                              className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3"
                            >
                              <Checkbox
                                checked={selected}
                                onCheckedChange={(checked) =>
                                  setPayload((current) => {
                                    if (!current) return current;
                                    const currentStatuses = current.projectSettings?.taskStatuses || [];
                                    const nextStatuses = checked
                                      ? [...currentStatuses, option.value]
                                      : currentStatuses.filter((status) => status !== option.value);

                                    return {
                                      ...current,
                                      projectSettings: {
                                        defaultProjectStatus:
                                          current.projectSettings?.defaultProjectStatus || "not_started",
                                        taskStatuses: nextStatuses,
                                      },
                                    };
                                  })
                                }
                              />
                              <span className="text-sm font-medium text-slate-700">
                                {option.label}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ) : null}

                {currentStep.id === "ai" ? (
                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label>Business Type</Label>
                      <Select
                        value={payload.aiSettings?.businessType || "roofing"}
                        onValueChange={(value) =>
                          setPayload((current) =>
                            current
                              ? {
                                  ...current,
                                  aiSettings: {
                                    businessType: value as NonNullable<typeof current.aiSettings>["businessType"],
                                    materialType: current.aiSettings?.materialType || "",
                                    costingMethod: current.aiSettings?.costingMethod || "",
                                  },
                                }
                              : current
                          )
                        }
                      >
                        <SelectTrigger className="h-10 rounded-xl">
                          <SelectValue placeholder="Select business type" />
                        </SelectTrigger>
                        <SelectContent>
                          {AI_BUSINESS_TYPE_OPTIONS.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label>Material Type</Label>
                      <Input
                        value={payload.aiSettings?.materialType || ""}
                        onChange={(event) =>
                          setPayload((current) =>
                            current
                              ? {
                                  ...current,
                                  aiSettings: {
                                    businessType: current.aiSettings?.businessType || "roofing",
                                    materialType: event.target.value,
                                    costingMethod: current.aiSettings?.costingMethod || "",
                                  },
                                }
                              : current
                          )
                        }
                        placeholder="e.g. Asphalt shingle"
                        className="h-10 rounded-xl"
                      />
                    </div>

                    <div className="space-y-2 md:col-span-2">
                      <Label>Costing Method</Label>
                      <Input
                        value={payload.aiSettings?.costingMethod || ""}
                        onChange={(event) =>
                          setPayload((current) =>
                            current
                              ? {
                                  ...current,
                                  aiSettings: {
                                    businessType: current.aiSettings?.businessType || "roofing",
                                    materialType: current.aiSettings?.materialType || "",
                                    costingMethod: event.target.value,
                                  },
                                }
                              : current
                          )
                        }
                        placeholder="e.g. Per square + labor blend"
                        className="h-10 rounded-xl"
                      />
                    </div>
                  </div>
                ) : null}

                {currentStep.id === "analytics" ? (
                  <div className="grid gap-3 md:grid-cols-2">
                    {ANALYTICS_METRIC_OPTIONS.map((option) => {
                      const selected =
                        payload.analyticsSettings?.metrics?.includes(option.value) ?? false;

                      return (
                        <label
                          key={option.value}
                          className={cn(
                            "flex items-center gap-3 rounded-3xl border px-4 py-4 transition-all",
                            selected
                              ? "border-slate-950 bg-slate-950 text-white"
                              : "border-slate-200 bg-card text-slate-700"
                          )}
                        >
                          <Checkbox
                            checked={selected}
                            onCheckedChange={(checked) =>
                              setPayload((current) => {
                                if (!current) return current;
                                const metrics = current.analyticsSettings?.metrics || [];
                                const nextMetrics = checked
                                  ? [...metrics, option.value]
                                  : metrics.filter((metric) => metric !== option.value);

                                return {
                                  ...current,
                                  analyticsSettings: {
                                    metrics: nextMetrics,
                                  },
                                };
                              })
                            }
                          />
                          <div>
                            <p className="font-semibold">{option.label}</p>
                            <p className={cn("text-sm", selected ? "text-slate-200" : "text-slate-500")}>
                              Include {option.label.toLowerCase()} in your launch dashboard.
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                ) : null}

                {currentStep.id === "templates" ? (
                  <div className="space-y-5">
                    {(payload.jobTemplates || []).map((template, templateIndex) => (
                      <div key={templateIndex} className="space-y-2 rounded-3xl border border-slate-200 bg-slate-50/70 p-4">
                        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_180px_140px_120px_auto]">
                          <div className="space-y-2">
                            <Label>Template Name</Label>
                            <Input aria-label="Template Name" value={template.name} onChange={(event) => updateTemplate(templateIndex, { name: event.target.value })} className="h-10 rounded-xl bg-card" />
                          </div>
                          <div className="space-y-2">
                            <Label>Job Type</Label>
                            <Select value={template.jobType} onValueChange={(value) => updateTemplate(templateIndex, { jobType: value })}>
                              <SelectTrigger className="h-10 rounded-xl bg-card"><SelectValue /></SelectTrigger>
                              <SelectContent>
                                {["REPLACEMENT", "REPAIR", "INSPECTION", "MAINTENANCE", "INSURANCE_CLAIM", "OTHER"].map((value) => (
                                  <SelectItem key={value} value={value}>{value.replace(/_/g, " ")}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-2">
                            <Label>Days</Label>
                            <OnboardingNumberInput aria-label="Template days" min={1} max={30} value={template.defaultTimeline} onValueChange={(defaultTimeline) => updateTemplate(templateIndex, { defaultTimeline })} className="h-10 rounded-xl bg-card" />
                          </div>
                          <div className="space-y-2">
                            <Label>Crew</Label>
                            <OnboardingNumberInput aria-label="Crew size" min={1} max={20} value={template.crewSize} onValueChange={(crewSize) => updateTemplate(templateIndex, { crewSize })} className="h-10 rounded-xl bg-card" />
                          </div>
                          <div className="flex items-end">
                            <Button
                              type="button"
                              variant="ghost"
                              className="h-10 rounded-xl text-rose-600"
                              onClick={() => setPayload((current) => current ? { ...current, jobTemplates: (current.jobTemplates || []).filter((_, index) => index !== templateIndex) } : current)}
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </div>
                        </div>

                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-3">
                            <Label>Task Plan</Label>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="rounded-xl"
                              onClick={() =>
                                updateTemplate(templateIndex, {
                                  tasks: [...template.tasks, { title: "", offsetDays: template.tasks.length, estimatedMinutes: 120 }],
                                })
                              }
                            >
                              <Plus className="mr-2 h-3 w-3" />
                              Add task
                            </Button>
                          </div>
                          {template.tasks.map((task, taskIndex) => (
                            <div key={taskIndex} className="grid gap-3 md:grid-cols-[minmax(0,1fr)_110px_140px_auto]">
                              <Input value={task.title} onChange={(event) => updateTemplateTask(templateIndex, taskIndex, { title: event.target.value })} placeholder="Task title" className="h-11 rounded-xl bg-card" />
                              <OnboardingNumberInput aria-label="Days after job start" min={0} max={30} value={task.offsetDays} onValueChange={(offsetDays) => updateTemplateTask(templateIndex, taskIndex, { offsetDays })} className="h-11 rounded-xl bg-card" />
                              <OnboardingNumberInput aria-label="Estimated minutes" min={0} max={1440} value={task.estimatedMinutes} onValueChange={(estimatedMinutes) => updateTemplateTask(templateIndex, taskIndex, { estimatedMinutes })} placeholder="Minutes" className="h-11 rounded-xl bg-card" />
                              <Button
                                type="button"
                                variant="ghost"
                                className="h-11 rounded-xl text-rose-600"
                                onClick={() => updateTemplate(templateIndex, { tasks: template.tasks.filter((_, index) => index !== taskIndex) })}
                              >
                                Remove
                              </Button>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}

                    <Button
                      type="button"
                      variant="outline"
                      className="rounded-xl"
                      onClick={() =>
                        setPayload((current) =>
                          current
                            ? {
                                ...current,
                                jobTemplates: [
                                  ...(current.jobTemplates || []),
                                  {
                                    name: "New Roofing Job Template",
                                    jobType: "REPLACEMENT",
                                    defaultTimeline: current.businessProfile?.averageJobDays || 5,
                                    crewSize: 4,
                                    tasks: [{ title: "Confirm job scope and schedule crew", offsetDays: 0, estimatedMinutes: 120 }],
                                  },
                                ],
                              }
                            : current
                        )
                      }
                    >
                      <Plus className="mr-2 h-3 w-3" />
                      Add job template
                    </Button>
                  </div>
                ) : null}

                {currentStep.id === "complete" ? (
                  <div className="space-y-4">
                    <div className="rounded-[28px] border border-emerald-200 bg-[radial-gradient(circle_at_top_left,rgba(16,185,129,0.18),transparent_35%),linear-gradient(145deg,#f0fdf4,#ffffff)] p-6">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500 text-white shadow-lg shadow-emerald-500/20">
                          <Rocket className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-emerald-600">
                            Workspace Ready
                          </p>
                          <h4 className="text-xl font-semibold text-slate-950">
                            Welcome to {tenant?.name || "Zodo"}
                          </h4>
                        </div>
                      </div>
                      <p className="mt-4 text-sm leading-7 text-slate-600">
                        Modules, settings, and automation-ready defaults are now live for your team.
                      </p>
                    </div>

                    <div className="grid gap-4 md:grid-cols-4">
                      {[
                        { label: "Modules", value: payload.modules.length },
                        { label: "Features", value: selectedFeatures.length },
                        {
                          label: "Invitations sent",
                          value: invitationResults?.filter((invite) => invite.sent).length || 0,
                        },
                        {
                          label: "Metrics",
                          value: payload.analyticsSettings?.metrics?.length || 0,
                        },
                      ].map((item) => (
                        <div key={item.label} className="rounded-3xl border border-slate-200 bg-slate-50/70 p-4">
                          <p className="text-xl font-semibold text-slate-950">{item.value}</p>
                          <p className="mt-1 text-sm text-slate-500">{item.label}</p>
                        </div>
                      ))}
                    </div>

                    {invitationResults?.some((invite) => !invite.sent) ? (
                      <div role="alert" className="space-y-2 border-l-4 border-amber-500 bg-amber-50 p-4 text-sm text-amber-950">
                        <p className="font-semibold">Some invitations need attention</p>
                        {invitationResults.filter((invite) => !invite.sent).map((invite) => (
                          <p key={invite.email}>{invite.email}: {invite.message}</p>
                        ))}
                      </div>
                    ) : null}
                    <Button
                      type="button"
                      onClick={() => navigate("/dashboard", { replace: true })}
                      className="h-10 rounded-xl px-6"
                    >
                      <Rocket className="mr-2 h-3 w-3" />
                      Go to Dashboard
                    </Button>
                  </div>
                ) : null}

                {showValidation && currentStepError ? (
                  <p className="mt-6 text-sm font-medium text-rose-600">
                    {currentStepError}
                  </p>
                ) : null}
              </motion.div>
            </AnimatePresence>

            {currentStep.id !== "complete" ? (
              <div className="flex flex-col gap-3 border-t border-slate-100 py-3 sm:flex-row sm:items-center sm:justify-between">
                <Button
                  type="button"
                  variant="ghost"
                  className="rounded-xl"
                  onClick={goBack}
                  disabled={stepIndex === 0 || isSaving}
                >
                  <ArrowLeft className="mr-2 h-3 w-3" />
                  Back
                </Button>

                <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
                  <div className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-500">
                    {selectedFeatures.length} features will launch with this workspace
                  </div>
                  <Button
                    type="button"
                    onClick={() => void goNext()}
                    disabled={nextDisabled}
                    className="h-10 rounded-xl px-5"
                  >
                    {isSaving ? (
                      <>
                        <Loader2 className="mr-2 h-3 w-3 animate-spin" />
                        Finalizing
                      </>
                    ) : stepIndex === steps.length - 2 ? (
                      <>
                        Finish Setup
                        <Sparkles className="ml-2 h-3 w-3" />
                      </>
                    ) : (
                      <>
                        Continue
                        <ArrowRight className="ml-2 h-3 w-3" />
                      </>
                    )}
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  );
}
