import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTheme } from "next-themes";
import { useLocation, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  Bell,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  Globe2,
  Loader2,
  Mail,
  Plug,
  RefreshCw,
  Save,
  Settings,
  Shield,
  Upload,
  UserPlus,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import AddressAutocompleteInput from "@/components/address/AddressAutocompleteInput";
import { useToast } from "@/hooks/use-toast";
import {
  exportAuditLogs,
  getAuditLogs,
  getBillingInvoices,
  getBillingSettings,
  getCompanyProfile,
  getEmailSettings,
  getGeneralSettings,
  getNotificationSettings,
  getRoles,
  getSecuritySettings,
  getSessions,
  getTeamMembers,
  inviteUser,
  revokeSession,
  sendTestEmail,
  updateCompanyProfile,
  updateEmailTemplates,
  updateGeneralSettings,
  updateImapSettings,
  updateNotificationSettings,
  updateSecuritySettings,
  updateSmtpSettings,
  updateUserRole,
  uploadCompanyLogo,
  type AuditLogItem,
  type BillingCycle,
  type BillingInvoice,
  type BillingPlanKey,
  type BillingPlanOption,
  type BillingSettings,
  type CompanyProfile,
  type DateFormatValue,
  type EmailSettings,
  type EmailTemplateId,
  type GeneralSettings,
  type NotificationSettings,
  type RoleOption,
  type SecuritySettings,
  type SessionInfo,
  type UserTeamMember,
  type WorkspaceTheme,
} from "@/features/settings/services/settings-service";
import { useWorkspaceBranding } from "@/features/settings/context/workspace-branding";
import { writeStoredNotificationPreferences } from "@/features/settings/lib/notification-preferences";
import { getUserLocalizationSnapshot } from "@/lib/user-localization";
import { syncLegacyThemeStorage } from "@/lib/workspace-theme";
import useIsMobile from "@/hooks/useIsMobile";
import { isDemoPath } from "@/features/demo/DemoContext";
import api from "@/lib/axios";
import { setAuthSession } from "@/features/auth";
import { parseAuthSessionResponse } from "@/features/auth/lib/auth-session-response";
import { TwoStepDialog, parseTwoStepChallenge, type TwoStepChallenge } from "@/features/auth/components/TwoStepDialog";
import { useSettingsConfirmation } from "@/features/settings/components/useSettingsConfirmation";
import { BillingPlanSelectionNotice } from "@/components/billing/BillingPlanSelectionNotice";
import { SuspendUsersDialog } from "@/features/users/components/SuspendUsersDialog";
import { useHasPermission } from "@/hooks/usePermissionAccess";
import { useStripeBilling } from "@/features/billing/useStripeBilling";
import "./settings-module-reference.css";
import { getBillingAccessContext } from "@/features/billing/services/stripe-billing-service";

type SettingsTab = "general" | "company" | "billing" | "email" | "security" | "notifications" | "team";

function MailboxPassword({ value, onChange, protocol }: { value: string; onChange: (value: string) => void; protocol: string }) {
  const [visible, setVisible] = useState(false);
  const [showSavedNotice, setShowSavedNotice] = useState(false);
  const stored = value === "••••••••";
  return <div>
    <div className="relative">
    <input className={cn(fieldClass, "pr-12")} aria-label={`${protocol} password`} autoComplete="new-password" type={visible && !stored ? "text" : "password"} value={value} onChange={(event) => { setShowSavedNotice(false); onChange(event.target.value); }} />
    <button type="button" className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground disabled:opacity-40" disabled={!value} aria-label={`${visible && !stored ? "Hide" : "Show"} ${protocol} password`} aria-pressed={visible && !stored} title={stored ? "Saved password protection" : `${visible ? "Hide" : "Show"} password`} onClick={() => { if (stored) setShowSavedNotice(true); else setVisible((current) => !current); }}>
      {visible && !stored ? <EyeOff size={18} /> : <Eye size={18} />}
    </button>
    </div>
    {stored && <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-2">
      <span>Saved securely</span><button type="button" className="font-medium text-info-ink underline" onClick={() => { onChange(""); setVisible(false); setShowSavedNotice(false); }}>Replace {protocol} password</button>
    </div>}
    {stored && showSavedNotice && <p role="status" className="mt-2 text-sm text-ink-2">Saved passwords are not returned by the server. Replace the password to enter and preview a new value.</p>}
  </div>;
}

interface SettingsTabItem {
  id: SettingsTab;
  label: string;
  description: string;
  icon: typeof Settings;
}

const settingsTabs: SettingsTabItem[] = [
  { id: "general", label: "General", description: "Workspace preferences", icon: Settings },
  { id: "company", label: "Company Profile", description: "Branding and contact info", icon: Building2 },
  { id: "billing", label: "Billing & Plans", description: "Plan limits and usage", icon: CreditCard },
  { id: "email", label: "Email Settings", description: "Personal mailbox, sync, and templates", icon: Mail },
  { id: "security", label: "Security", description: "Sessions, policies, and audit", icon: Shield },
  { id: "notifications", label: "Notifications", description: "Workspace alerts", icon: Bell },
  { id: "team", label: "Team Management", description: "Invite and manage workspace members", icon: Users },
];

const routeMap: Record<string, SettingsTab> = {
  "/settings": "email",
  "/settings/general": "general",
  "/settings/company": "company",
  "/settings/billing": "billing",
  "/settings/email": "email",
  "/settings/security": "security",
  "/settings/notifications": "notifications",
  "/settings/team": "team",
};

const reverseRouteMap: Record<SettingsTab, string> = {
  general: "/settings/general",
  company: "/settings/company",
  billing: "/settings/billing",
  email: "/settings/email",
  security: "/settings/security",
  notifications: "/settings/notifications",
  team: "/settings/team",
};

const timezones = [
  "America/Toronto",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Berlin",
  "Asia/Kolkata",
  "Asia/Tokyo",
  "UTC",
];

const languages = [
  { label: "English", value: "en" },
  { label: "French", value: "fr" },
  { label: "Spanish", value: "es" },
  { label: "German", value: "de" },
  { label: "Hindi", value: "hi" },
];

const currencies = ["CAD", "USD", "EUR", "GBP", "INR"];
const dateFormats: DateFormatValue[] = ["YYYY-MM-DD", "DD-MM-YYYY", "MM-DD-YYYY", "DD/MM/YYYY", "MM/DD/YYYY"];
const emailEncryptions = ["SSL/TLS", "STARTTLS", "NONE"] as const;
const MAX_COMPANY_LOGO_SIZE_BYTES = 2 * 1024 * 1024;
const SETTINGS_LOAD_TIMEOUT_MS = 12_000;

const fieldClass =
  "w-full rounded-md border border-[rgba(15,23,42,0.06)] bg-soft px-4 py-3 text-sm text-foreground outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/30";

const cardClass = "rounded-md border border-[rgba(15,23,42,0.06)] bg-card p-6 shadow-sm hover:shadow-lg transition-shadow";

function getErrorMessage(error: unknown): string {
  const maybeError = error as { response?: { data?: { message?: string } }; message?: string };
  return maybeError.response?.data?.message || maybeError.message || "Something went wrong.";
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[index]}`;
}

function formatMoney(value: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value);
}

function formatDateTime(value?: string | null): string {
  if (!value) return "Never";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}

function formatPlanLimit(value: number | null, formatter?: (amount: number) => string): string {
  if (value === null) return "Unlimited";
  return formatter ? formatter(value) : String(value);
}

function withTimeout<T>(promise: Promise<T>, label: string): Promise<T> {
  let timeoutId: number | undefined;

  return new Promise<T>((resolve, reject) => {
    timeoutId = window.setTimeout(() => {
      reject(new Error(`${label} took too long to load.`));
    }, SETTINGS_LOAD_TIMEOUT_MS);

    promise.then(resolve, reject).finally(() => {
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    });
  });
}

function formatBillingStatus(status: string): string {
  const normalized = status.trim().toUpperCase();
  if (normalized === "ACTIVE") return "Active";
  if (normalized === "TRIAL") return "Trial";
  if (normalized === "CANCELLED") return "Cancelled";
  return normalized.replace(/_/g, " ");
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="space-y-1.5">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-foreground">{label}</span>
      </div>
      {children}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </label>
  );
}

function SectionHeader({ title, description, badge }: { title: string; description: string; badge?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <h2 className="text-lg font-semibold text-foreground">{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
      {badge}
    </div>
  );
}

function SaveButton({
  onClick,
  loading,
  label = "Save changes",
}: {
  onClick: () => void;
  loading: boolean;
  label?: string;
}) {
  return (
    <button
      onClick={onClick}
      disabled={loading}
      className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-white transition hover:bg-primary disabled:cursor-not-allowed disabled:opacity-70 sm:w-auto"
    >
      {loading ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
      {loading ? "Saving..." : label}
    </button>
  );
}

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-7 w-12 items-center rounded-full transition",
        checked ? "bg-primary" : "bg-[#CBD5E1]"
      )}
    >
      <span
        className={cn(
          "inline-block h-5 w-5 transform rounded-full bg-card shadow transition",
          checked ? "translate-x-6" : "translate-x-1"
        )}
      />
    </button>
  );
}

function SettingsPromoArt() {
  return (
    <svg viewBox="0 0 160 130" fill="none" aria-hidden="true">
      <rect x="25" y="15" width="115" height="78" rx="8" fill="#ffffff" />
      <rect x="30" y="20" width="105" height="68" rx="5" fill="#f8fafc" />
      <rect x="40" y="55" width="8" height="25" rx="3" fill="#cbd5e1" />
      <rect x="52" y="42" width="8" height="38" rx="3" fill="#818cf8" />
      <rect x="64" y="32" width="8" height="48" rx="3" fill="#6366f1" />
      <circle cx="95" cy="52" r="16" fill="#818cf8" />
      <path d="M95 52V36a16 16 0 0 1 16 16Z" fill="#4f46e5" />
      <path d="M74 93h18l4 14H70Z" fill="#e2e8f0" />
      <rect x="60" y="107" width="46" height="5" rx="2.5" fill="#cbd5e1" />
      <circle cx="18" cy="75" r="9" fill="#a5b4fc" />
      <circle cx="18" cy="75" r="4" fill="#4338ca" />
      <rect x="135" y="78" width="14" height="15" rx="3" fill="#6366f1" />
      <path d="M142 78q-2-16 6-23 2 15-6 23Z" fill="#34d399" />
      <path d="M142 78q2-14-6-20-1 14 6 20Z" fill="#10b981" />
    </svg>
  );
}

function GeneralSettingsArt() {
  return (
    <svg viewBox="0 0 380 180" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="settingsGear" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#8b5cf6" />
          <stop offset="100%" stopColor="#6d28d9" />
        </linearGradient>
      </defs>
      <path d="m280 20 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill="#ffd700" />
      <path d="m120 40 1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5Z" fill="#a78bfa" />
      <g transform="translate(180 15)">
        <rect x="20" y="10" width="160" height="110" rx="12" fill="#fff" stroke="#ede9fe" strokeWidth="2" />
        <rect x="28" y="18" width="144" height="94" rx="8" fill="#f8f7ff" />
        <g transform="translate(68 32)" fill="url(#settingsGear)">
          <circle cx="32" cy="32" r="24" />
          <rect x="27" y="2" width="10" height="60" rx="2" />
          <rect x="2" y="27" width="60" height="10" rx="2" />
          <rect x="10" y="10" width="44" height="44" rx="6" transform="rotate(45 32 32)" />
          <circle cx="32" cy="32" r="11" fill="#fff" />
          <circle cx="32" cy="32" r="5" fill="#ede9fe" />
        </g>
        <rect x="126" y="26" width="36" height="14" rx="4" fill="#3b82f6" />
        <rect x="126" y="46" width="36" height="14" rx="4" fill="#10b981" />
        <path d="M92 120h16l4 20H88Z" fill="#cbd5e1" />
        <rect x="74" y="140" width="52" height="6" rx="3" fill="#94a3b8" />
      </g>
      <g transform="translate(160 45)">
        <path d="M12 40Q6 20 30 18q5 12-18 22Z" fill="#10b981" />
        <path d="M14 42Q5 30 3 19q20 4 11 23Z" fill="#34d399" />
        <rect x="4" y="40" width="22" height="24" rx="5" fill="#f59e0b" />
      </g>
      <g transform="translate(126 92)">
        <circle cx="20" cy="18" r="11" fill="#1f2940" />
        <path d="M6 67q2-36 14-36t14 36Z" fill="#6c5ce7" />
      </g>
      <g transform="translate(86 102)">
        <circle cx="20" cy="17" r="10" fill="#f5c542" />
        <path d="M6 62q2-32 14-32t14 32Z" fill="#4a90e2" />
        <circle cx="16" cy="16" r="4" fill="none" stroke="#1f2940" strokeWidth="2" />
        <circle cx="25" cy="16" r="4" fill="none" stroke="#1f2940" strokeWidth="2" />
      </g>
      <g transform="translate(330 98)">
        <rect x="0" y="10" width="26" height="26" rx="5" fill="#6c5ce7" />
        <path d="M26 16q13 0 9 10-2 6-9 5" stroke="#6c5ce7" strokeWidth="5" />
      </g>
    </svg>
  );
}

function AccessDeniedCard({ label }: { label: string }) {
  return (
    <div className={cardClass}>
      <div className="flex items-start gap-3 rounded-md border border-destructive/40 bg-destructive-soft p-4 text-destructive-ink">
        <AlertTriangle size={18} className="mt-0.5 flex-shrink-0" />
        <div>
          <p className="font-medium">Access restricted</p>
          <p className="mt-1 text-sm">You do not have permission to view {label} for this workspace.</p>
        </div>
      </div>
    </div>
  );
}

function UsageBar({
  label,
  used,
  limit,
  percent,
  formatter = (value: number) => String(value),
}: {
  label: string;
  used: number;
  limit: number | null;
  percent: number;
  formatter?: (value: number) => string;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-4 text-sm">
        <span className="font-medium text-foreground">{label}</span>
        <span className="text-ink-2">
          {formatter(used)} / {limit === null ? "Unlimited" : formatter(limit)}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-soft-2">
        <div className="h-full rounded-full bg-gradient-to-r from-primary to-primary" style={{ width: `${Math.min(percent, 100)}%` }} />
      </div>
    </div>
  );
}

interface BillingDraftState {
  planType: BillingPlanKey;
  billingCycle: BillingCycle;
}

export default function SettingsPage() {
  const { isMobile } = useIsMobile();
  const location = useLocation();
  const { confirm, confirmationDialog } = useSettingsConfirmation(location.pathname);
  const navigate = useNavigate();
  const demoMode = isDemoPath(location.pathname);
  const settingsPath = demoMode ? location.pathname.replace(/^\/demo/, "") : location.pathname;
  const { toast } = useToast();
  const { setTheme } = useTheme();
  const { updateBranding } = useWorkspaceBranding();
  const userLocalization = useMemo(() => getUserLocalizationSnapshot(), []);
  const [activeTab, setActiveTab] = useState<SettingsTab>(routeMap[settingsPath] || "general");
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [savingSection, setSavingSection] = useState<string | null>(null);

  const [general, setGeneral] = useState<GeneralSettings | null>(null);
  const [company, setCompany] = useState<CompanyProfile | null>(null);
  const [billing, setBilling] = useState<BillingSettings | null>(null);
  const billingReadVersion = useRef(0);
  const [billingDraft, setBillingDraft] = useState<BillingDraftState | null>(null);
  const [billingInvoices, setBillingInvoices] = useState<BillingInvoice[]>([]);
  const canManageBilling = useHasPermission("settings.update");
  const [emailSettings, setEmailSettings] = useState<EmailSettings | null>(null);
  const [security, setSecurity] = useState<SecuritySettings | null>(null);
  const savedMfaEnabled = useRef(false);
  const securitySaving = useRef(false);
  const [activation, setActivation] = useState<{ challenge: TwoStepChallenge; draft: SecuritySettings } | null>(null);
  const [notifications, setNotifications] = useState<NotificationSettings | null>(null);
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [teamMembers, setTeamMembers] = useState<UserTeamMember[]>([]);
  const [suspendMember, setSuspendMember] = useState<UserTeamMember | null>(null);
  const canSuspendUsers = useHasPermission("users.manage-status");
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [testEmailAddress, setTestEmailAddress] = useState("");
  const [selectedTemplateId, setSelectedTemplateId] = useState<EmailTemplateId>("TEAM_INVITE");
  const [logoPreviewUrl, setLogoPreviewUrl] = useState<string | null>(null);
  const [inviteForm, setInviteForm] = useState({
    email: "",
    firstName: "",
    lastName: "",
    phone: "",
    roleId: "",
  });
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setActiveTab(routeMap[settingsPath] || "general");
  }, [settingsPath]);

  useEffect(() => {
    return () => {
      if (logoPreviewUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(logoPreviewUrl);
      }
    };
  }, [logoPreviewUrl]);

  const replaceLogoPreview = useCallback((nextUrl: string | null) => {
    setLogoPreviewUrl((current) => {
      if (current?.startsWith("blob:")) {
        URL.revokeObjectURL(current);
      }
      return nextUrl;
    });
  }, []);

  const activeTabItem = settingsTabs.find((tab) => tab.id === activeTab);
  const settingsPromo = {
    general: { title: "Customize your workspace", description: "Tailor every detail to fit your team's workflow and achieve more together." },
    company: { title: "Build a trusted brand", description: "Keep every customer touchpoint aligned with your roofing company." },
    billing: { title: "Plan for your growth", description: "Review usage, billing, and workspace capacity in one place." },
    email: { title: "Power every email action", description: "Connect your mailbox, sync messages, and manage reusable templates." },
    security: { title: "Protect your workspace", description: "Control sessions, policies, and audit activity with confidence." },
    notifications: { title: "Stay in the loop", description: "Choose the alerts that keep your team moving without the noise." },
    team: { title: "Empower your team", description: "Invite members and give each person the right access." },
  }[activeTab];
  const showMobileSettingsIndex = isMobile && settingsPath === "/settings";
  const mobileSettingsGroups = [
    {
      label: "Workspace",
      items: [
        settingsTabs.find((tab) => tab.id === "general"),
        settingsTabs.find((tab) => tab.id === "company"),
        settingsTabs.find((tab) => tab.id === "billing"),
      ].filter(Boolean) as SettingsTabItem[],
    },
    {
      label: "Communication",
      items: [
        settingsTabs.find((tab) => tab.id === "email"),
        {
          id: "integrations-external",
          label: "Integrations",
          description: "Connected apps and external tools",
          icon: Globe2,
          path: "/workspace/integrations",
        },
      ],
    },
    {
      label: "Security & Team",
      items: [
        settingsTabs.find((tab) => tab.id === "security"),
        settingsTabs.find((tab) => tab.id === "notifications"),
        settingsTabs.find((tab) => tab.id === "team"),
      ].filter(Boolean) as Array<SettingsTabItem | { id: string; label: string; description: string; icon: typeof Settings; path: string }>,
    },
  ];

  const selectedTemplate = useMemo(
    () => emailSettings?.templates.find((template) => template.id === selectedTemplateId) || null,
    [emailSettings, selectedTemplateId]
  );

  const selectedBillingPlan = useMemo(
    () => billing?.availablePlans.find((plan) => plan.key === (billingDraft?.planType || billing?.key)) || null,
    [billing, billingDraft?.planType]
  );
  const billingStatus = billing?.status.trim().toUpperCase() || "";
  const billingIsCancelled = billingStatus === "CANCELLED";

  const availableTimezones = useMemo(
    () => Array.from(new Set([userLocalization.timezone, ...(general?.timezone ? [general.timezone] : []), ...timezones])).filter(Boolean),
    [general?.timezone, userLocalization.timezone],
  );

  useEffect(() => {
    if (!billing) return;
    setBillingDraft({
      planType: billing.key,
      billingCycle: billing.billingCycle,
    });
  }, [billing]);

  const refreshBillingData = useCallback(async () => {
    const context = getBillingAccessContext();
    const version = ++billingReadVersion.current;
    const [billingResult, invoicesResult] = await Promise.all([getBillingSettings(), getBillingInvoices()]);
    if (context && getBillingAccessContext() === context && version === billingReadVersion.current) {
      setBilling(billingResult);
      setBillingInvoices(invoicesResult);
    }
    return billingResult;
  }, []);
  const stripe = useStripeBilling({ kind: "SUBSCRIPTION", canManage: canManageBilling, demoMode, search: location.search, refreshAccount: refreshBillingData });

  const loadSettingsData = useCallback(async () => {
    const billingVersion = ++billingReadVersion.current;
    setIsLoading(true);
    setLoadError(null);

    const [
      generalResult,
      companyResult,
      billingResult,
      billingInvoicesResult,
      emailResult,
      securityResult,
      notificationResult,
      sessionsResult,
      auditResult,
      teamResult,
      rolesResult,
    ] = await Promise.allSettled([
      withTimeout(getGeneralSettings(), "General settings"),
      withTimeout(getCompanyProfile(), "Company profile"),
      withTimeout(getBillingSettings(), "Billing settings"),
      withTimeout(getBillingInvoices(), "Billing invoices"),
      withTimeout(getEmailSettings(), "Email settings"),
      withTimeout(getSecuritySettings(), "Security settings"),
      withTimeout(getNotificationSettings(), "Notification settings"),
      withTimeout(getSessions(), "Sessions"),
      withTimeout(getAuditLogs({ limit: 20 }), "Audit log"),
      withTimeout(getTeamMembers(), "Team members"),
      withTimeout(getRoles(), "Roles"),
    ]);

    if (generalResult.status === "fulfilled") {
      setGeneral(generalResult.value);
      setTheme(generalResult.value.theme);
      syncLegacyThemeStorage(generalResult.value.theme);
    }
    if (companyResult.status === "fulfilled") setCompany(companyResult.value);
    if (billingVersion === billingReadVersion.current) {
      if (billingResult.status === "fulfilled") setBilling(billingResult.value);
      if (billingInvoicesResult.status === "fulfilled") setBillingInvoices(billingInvoicesResult.value);
    }
    if (emailResult.status === "fulfilled") {
      setEmailSettings(emailResult.value);
      setTestEmailAddress(emailResult.value.smtp.senderEmail || emailResult.value.smtp.username || emailResult.value.mailboxAddress || "");
    }
    if (securityResult.status === "fulfilled") {
      setSecurity(securityResult.value);
      savedMfaEnabled.current = securityResult.value.enforce2FA;
    }
    if (notificationResult.status === "fulfilled") {
      setNotifications(notificationResult.value);
      writeStoredNotificationPreferences(notificationResult.value);
    }
    if (sessionsResult.status === "fulfilled") setSessions(sessionsResult.value);
    if (auditResult.status === "fulfilled") setAuditLogs(auditResult.value);
    if (teamResult.status === "fulfilled") setTeamMembers(teamResult.value);
    if (rolesResult.status === "fulfilled") {
      setRoles(rolesResult.value);
      setInviteForm((current) => ({
        ...current,
        roleId: current.roleId || rolesResult.value.find((role) => role.isDefault)?.id || rolesResult.value[0]?.id || "",
      }));
    }

    const hasLoadedData = [
      generalResult,
      companyResult,
      billingResult,
      billingInvoicesResult,
      emailResult,
      securityResult,
      notificationResult,
      sessionsResult,
      auditResult,
      teamResult,
      rolesResult,
    ].some((result) => result.status === "fulfilled");

    if (!hasLoadedData) {
      setLoadError("We could not load workspace settings. Check your connection and try again.");
    }

    setIsLoading(false);
  }, []);

  useEffect(() => {
    void loadSettingsData();
  }, [loadSettingsData]);

  const navigateToTab = (tabId: SettingsTab) => {
    setActiveTab(tabId);
    navigate(`${demoMode ? "/demo" : ""}${reverseRouteMap[tabId]}`);
  };

  const handleSaveGeneral = async () => {
    if (!general) return;
    if (!await confirm("Save changes to workspace preferences?")) return;
    setSavingSection("general");
    try {
      const next = await updateGeneralSettings(general);
      setGeneral(next);
      setTheme(next.theme);
      syncLegacyThemeStorage(next.theme);
      toast({ title: "General settings updated", description: "Workspace preferences saved successfully." });
    } catch (error) {
      toast({ title: "Save failed", description: getErrorMessage(error), variant: "destructive" });
    } finally {
      setSavingSection(null);
    }
  };

  const handleSaveCompany = async () => {
    if (!company) return;
    if (!await confirm("Save changes to the company profile?")) return;
    setSavingSection("company");
    try {
      const next = await updateCompanyProfile({
        companyName: company.companyName,
        domain: company.domain,
        email: company.email,
        phone: company.phone,
        taxId: company.taxId,
        address: company.address,
      });
      setCompany(next);
      updateBranding(next);
      if (general) {
        setGeneral({ ...general, organizationName: next.companyName || general.organizationName });
      }
      toast({ title: "Company profile updated", description: "Branding and company details were saved." });
    } catch (error) {
      toast({ title: "Save failed", description: getErrorMessage(error), variant: "destructive" });
    } finally {
      setSavingSection(null);
    }
  };

  const handleUploadLogo = async (file: File) => {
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

    if (!await confirm("Replace the workspace logo?")) {
      if (logoInputRef.current) logoInputRef.current.value = "";
      return;
    }
    const localPreviewUrl = URL.createObjectURL(file);
    replaceLogoPreview(localPreviewUrl);
    setSavingSection("logo");
    try {
      const next = await uploadCompanyLogo(file);
      setCompany((current) => (current ? { ...current, logoUrl: next.logoUrl } : next));
      updateBranding(next);
      toast({ title: "Logo uploaded", description: "Your workspace logo was updated." });
    } catch (error) {
      replaceLogoPreview(null);
      toast({ title: "Upload failed", description: getErrorMessage(error), variant: "destructive" });
    } finally {
      if (logoInputRef.current) {
        logoInputRef.current.value = "";
      }
      setSavingSection(null);
    }
  };

  const handleSaveBilling = async () => {
    if (!billingDraft) return;
    await stripe.startCheckout(billingDraft);
  };

  const handleSaveNotifications = async () => {
    if (!notifications) return;
    if (!await confirm("Save notification preferences?")) return;
    setSavingSection("notifications");
    try {
      if (
        notifications.desktopNotifications
        && typeof window !== "undefined"
        && "Notification" in window
        && Notification.permission === "default"
      ) {
        const permission = await Notification.requestPermission();

        if (permission !== "granted") {
          setNotifications((current) => (current ? { ...current, desktopNotifications: false } : current));
          toast({
            title: "Desktop notifications blocked",
            description: "Allow browser notifications to keep desktop alerts enabled.",
            variant: "destructive",
          });
          return;
        }
      }

      const next = await updateNotificationSettings(notifications);
      setNotifications(next);
      writeStoredNotificationPreferences(next);
      toast({ title: "Notifications updated", description: "Your workspace notification preferences were saved." });
    } catch (error) {
      toast({ title: "Save failed", description: getErrorMessage(error), variant: "destructive" });
    } finally {
      setSavingSection(null);
    }
  };

  const handleSaveSecurity = async () => {
    if (!security || securitySaving.current || activation) return;
    if (!await confirm(security.enforce2FA && !savedMfaEnabled.current
      ? "Enable email two-step verification for everyone in this workspace? You must verify email delivery first. Existing sessions will need to sign in again."
      : "Apply this security policy to the workspace? Shorter timeouts may end idle sessions.")) return;
    securitySaving.current = true;
    setSavingSection("security");
    try {
      if (security.enforce2FA && !savedMfaEnabled.current) {
        const response = await api.post("/settings/security/two-step/start");
        const challenge = response.data.success && parseTwoStepChallenge(response.data.data);
        if (!challenge) throw new Error("Unable to start email verification. No security settings were changed.");
        setActivation({ challenge, draft: { ...security } });
        return;
      }
      const next = await updateSecuritySettings(security);
      setSecurity(next);
      savedMfaEnabled.current = next.enforce2FA;
      toast({ title: "Security policy updated", description: "Security settings were saved for this workspace." });
    } catch (error) {
      toast({ title: "Save failed", description: getErrorMessage(error), variant: "destructive" });
    } finally {
      securitySaving.current = false;
      setSavingSection(null);
    }
  };

  const handleSaveSmtp = async () => {
    if (!emailSettings) return;
    if (!await confirm("Save your outgoing mailbox settings and test the connection?")) return;
    setSavingSection("smtp");
    try {
      const next = await updateSmtpSettings({
        host: emailSettings.smtp.host,
        port: emailSettings.smtp.port,
        username: emailSettings.smtp.username,
        password: emailSettings.smtp.passwordMasked === "••••••••" ? undefined : emailSettings.smtp.passwordMasked,
        encryption: emailSettings.smtp.encryption,
        senderName: emailSettings.smtp.senderName,
        senderEmail: emailSettings.smtp.senderEmail,
        signature: emailSettings.smtp.signature,
      });
      // connectionTest may be returned alongside the settings
      const connectionTest = (next as any).connectionTest as { ok: boolean; error?: string } | undefined;
      setEmailSettings(next);
      if (connectionTest?.ok) {
        toast({ title: "SMTP verified ✅", description: "Settings saved and connection test passed. Your mailbox is ready to send." });
      } else if (connectionTest && !connectionTest.ok) {
        toast({ title: "SMTP saved, but connection failed", description: connectionTest.error || "Could not verify SMTP. Check credentials and try again.", variant: "destructive" });
      } else {
        toast({ title: "SMTP settings updated", description: "Your personal outgoing mailbox configuration was saved." });
      }
    } catch (error) {
      toast({ title: "Save failed", description: getErrorMessage(error), variant: "destructive" });
    } finally {
      setSavingSection(null);
    }
  };

  const handleSaveImap = async () => {
    if (!emailSettings) return;
    if (!await confirm("Save your incoming mailbox settings?")) return;
    setSavingSection("imap");
    try {
      const next = await updateImapSettings({
        host: emailSettings.imap.host,
        port: emailSettings.imap.port,
        username: emailSettings.imap.username,
        password: emailSettings.imap.passwordMasked === "••••••••" ? undefined : emailSettings.imap.passwordMasked,
        encryption: emailSettings.imap.encryption,
      });
      setEmailSettings(next);
      toast({ title: "IMAP settings updated", description: "Your personal incoming mailbox configuration was saved." });
    } catch (error) {
      toast({ title: "Save failed", description: getErrorMessage(error), variant: "destructive" });
    } finally {
      setSavingSection(null);
    }
  };

  const handleSaveTemplate = async () => {
    if (!selectedTemplate) return;
    if (!await confirm("Save changes to this email template?")) return;
    setSavingSection("template");
    try {
      const next = await updateEmailTemplates([selectedTemplate]);
      setEmailSettings(next);
      toast({ title: "Template updated", description: "Email template changes were saved." });
    } catch (error) {
      toast({ title: "Save failed", description: getErrorMessage(error), variant: "destructive" });
    } finally {
      setSavingSection(null);
    }
  };

  const handleSendTestEmail = async () => {
    if (!await confirm(`Send a test email to ${testEmailAddress}?`)) return;
    setSavingSection("test-email");
    try {
      await sendTestEmail(testEmailAddress);
      toast({ title: "Test email sent", description: `A test email was sent to ${testEmailAddress}.` });
    } catch (error) {
      toast({ title: "Test failed", description: getErrorMessage(error), variant: "destructive" });
    } finally {
      setSavingSection(null);
    }
  };

  const handleInviteUser = async () => {
    if (!await confirm(`Invite ${inviteForm.email} to this workspace?`)) return;
    setSavingSection("invite");
    try {
      const result = await inviteUser({
        email: inviteForm.email,
        firstName: inviteForm.firstName || undefined,
        lastName: inviteForm.lastName || undefined,
        phone: inviteForm.phone || undefined,
        roleId: inviteForm.roleId,
      });
      setTeamMembers((current) => [result.user, ...current]);
      setInviteForm({
        email: "",
        firstName: "",
        lastName: "",
        phone: "",
        roleId: roles.find((role) => role.isDefault)?.id || roles[0]?.id || "",
      });
      toast({
        title: "User invited",
        description: result.inviteEmailSent
          ? `${result.user.email} received an invitation email.`
          : `No SMTP invite was sent. Temporary password: ${result.temporaryPassword || "Unavailable"}`,
      });
    } catch (error) {
      toast({ title: "Invite failed", description: getErrorMessage(error), variant: "destructive" });
    } finally {
      setSavingSection(null);
    }
  };

  const handleRoleChange = async (userId: string, roleId: string) => {
    if (!await confirm("Change this team member's role and access permissions?")) return;
    try {
      const updated = await updateUserRole(userId, roleId);
      setTeamMembers((current) => current.map((member) => (member.id === userId ? updated : member)));
      toast({ title: "Role updated", description: `${updated.fullName}'s role has been updated.` });
    } catch (error) {
      toast({ title: "Role update failed", description: getErrorMessage(error), variant: "destructive" });
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    if (!await confirm("Revoke this session and sign out the device?")) return;
    try {
      await revokeSession(sessionId);
      setSessions((current) => current.filter((session) => session.id !== sessionId));
      toast({ title: "Session revoked", description: "The selected session has been revoked." });
    } catch (error) {
      toast({ title: "Revoke failed", description: getErrorMessage(error), variant: "destructive" });
    }
  };

  const handleExportAudit = async () => {
    try {
      const blob = await exportAuditLogs();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast({ title: "Export failed", description: getErrorMessage(error), variant: "destructive" });
    }
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3 text-center">
          <Loader2 size={34} className="animate-spin text-primary" />
          <p className="text-sm text-ink-2">Loading workspace settings...</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`settings-reference-page settings-reference-${activeTab} min-h-screen bg-background`}>
      {confirmationDialog}
      {suspendMember && canSuspendUsers && <SuspendUsersDialog users={[{ id: suspendMember.id, name: suspendMember.fullName || suspendMember.email }]}
        onClose={() => setSuspendMember(null)} onSuspended={async () => {
          setTeamMembers(await getTeamMembers());
          toast({ title: "Access suspended", description: "The user and their records remain in the workspace." });
        }} />}
      {activation && <TwoStepDialog key={activation.challenge.challengeId} challenge={activation.challenge} activation
        onCancel={() => setActivation(null)} onComplete={async (response) => {
          setAuthSession(parseAuthSessionResponse(response));
          setActivation(null);
          securitySaving.current = true;
          setSavingSection("security");
          try {
            const next = await updateSecuritySettings(activation.draft);
            setSecurity(next);
            savedMfaEnabled.current = next.enforce2FA;
            toast({ title: "Security policy updated", description: "Email two-step verification is now active for this workspace." });
          } catch (error) {
            toast({ title: "Security settings not saved", description: getErrorMessage(error), variant: "destructive" });
          } finally {
            securitySaving.current = false;
            setSavingSection(null);
          }
        }} />}
      <header className="crm-module-header sticky top-0 z-20">
        <div className="mx-auto max-w-[1500px] px-4 sm:px-6">
          <div className="crm-toolbar-row">
            <div className="crm-toolbar-meta">
              <div className="crm-toolbar-breadcrumb">
                <span>Settings</span>
                {activeTabItem ? (
                  <>
                    <ChevronRight size={14} />
                    <span className="crm-toolbar-breadcrumb-current">{activeTabItem.label}</span>
                  </>
                ) : null}
              </div>
              <h1 className="crm-toolbar-title">Workspace Settings</h1>
              <p className="crm-toolbar-copy">
                {activeTabItem?.description || "Manage workspace preferences, billing, email, security, and team operations."}
              </p>
            </div>
            {activeTabItem ? <span className="crm-toolbar-status-chip hidden sm:inline-flex">{activeTabItem.label}</span> : null}
          </div>
        </div>
      </header>
      <div className="mx-auto flex max-w-[1500px] flex-col gap-6 px-4 py-6 sm:px-6 min-[1100px]:flex-row">
        {isMobile ? (
          showMobileSettingsIndex ? (
            <div className="space-y-5">
              <div className="rounded-md bg-[linear-gradient(135deg,#6c5ce7_0%,#5b4bd5_55%,#0F172A_100%)] p-5 text-white shadow-sm">
                <div className="flex items-center gap-3">
                  <div className="rounded-md bg-white/15 p-3">
                    <Settings size={22} />
                  </div>
                  <div>
                    <h1 className="text-xl font-semibold">Settings</h1>
                    <p className="mt-1 text-sm text-white/75">Manage workspace preferences, billing, email, security, and connected tools.</p>
                  </div>
                </div>
              </div>

              {mobileSettingsGroups.map((group) => (
                <div key={group.label} className="rounded-md border border-[rgba(15,23,42,0.06)] bg-card p-4 shadow-sm">
                  <h2 className="mb-3 text-sm font-semibold uppercase tracking-[0.18em] text-muted-foreground">{group.label}</h2>
                  <div className="space-y-2">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const path = "path" in item ? item.path : reverseRouteMap[item.id];
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => navigate(`${demoMode ? "/demo" : ""}${path}`)}
                          className="flex w-full items-center gap-3 rounded-md border border-[rgba(15,23,42,0.06)] bg-soft px-4 py-4 text-left transition hover:border-primary hover:bg-card"
                        >
                          <div className="rounded-md bg-card p-2.5 shadow-sm">
                            <Icon size={18} className="text-primary" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-foreground">{item.label}</p>
                            <p className="mt-1 text-xs text-muted-foreground">{item.description}</p>
                          </div>
                          <ChevronRight size={16} className="text-muted-foreground" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          ) : null
        ) : null}

        {!isMobile && (
        <aside className="settings-reference-sidebar min-[1100px]:sticky min-[1100px]:top-20 min-[1100px]:h-[calc(100vh-5rem)] min-[1100px]:w-[320px] min-[1100px]:flex-shrink-0">
          <div className="overflow-hidden rounded-md border border-[rgba(15,23,42,0.06)] bg-white/90 p-5 shadow-sm backdrop-blur">
            <div className="settings-reference-promo mb-6 text-white">
              <div className="settings-reference-promo-copy">
                <h1>{settingsPromo.title}</h1>
                <p>{settingsPromo.description}</p>
              </div>
              <div className="settings-reference-promo-art"><SettingsPromoArt /></div>
            </div>

            <div className="settings-reference-nav space-y-2">
              {settingsTabs.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => navigateToTab(tab.id)}
                    className={cn(
                      "flex w-full items-start gap-3 rounded-md px-4 py-3 text-left transition",
                      active ? "bg-primary/5 text-primary" : "hover:bg-soft text-ink-2"
                    )}
                  >
                    <div className={cn("rounded-md p-2.5", active ? "bg-primary/10" : "bg-soft")}>
                      <Icon size={18} />
                    </div>
                    <div>
                      <div className="text-sm font-semibold">{tab.label}</div>
                      <div className={cn("mt-0.5 text-xs", active ? "text-primary/80" : "text-muted-foreground")}>{tab.description}</div>
                    </div>
                  </button>
                );
              })}
              <button type="button" onClick={() => navigate(`${demoMode ? "/demo" : ""}/workspace/integrations`)} className="flex w-full items-start gap-3 rounded-md px-4 py-3 text-left text-ink-2 transition hover:bg-soft">
                <div className="rounded-md bg-soft p-2.5"><Plug size={18} /></div>
                <div><div className="text-sm font-semibold">Integrations</div><div className="mt-0.5 text-xs text-muted-foreground">Connected apps and tools</div></div>
              </button>
            </div>
          </div>
        </aside>
        )}

        {(!isMobile || !showMobileSettingsIndex) && (
        <main className="flex-1 space-y-6">
          {loadError ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-destructive/40 bg-destructive-soft p-4 text-sm text-destructive-ink" role="alert">
              <span>{loadError}</span>
              <button
                type="button"
                onClick={() => void loadSettingsData()}
                className="inline-flex items-center gap-2 rounded-md border border-destructive/40 bg-card px-3 py-2 font-semibold text-destructive-ink transition hover:bg-destructive-soft"
              >
                <RefreshCw size={15} />
                Try again
              </button>
            </div>
          ) : null}
          {isMobile && activeTabItem ? (
            <div className="sticky top-0 z-10 -mx-4 border-b border-[rgba(15,23,42,0.06)] bg-soft/95 px-4 pb-4 pt-1 backdrop-blur sm:hidden">
              <button
                type="button"
                onClick={() => navigate("/settings")}
                className="mb-3 inline-flex items-center gap-2 text-sm font-medium text-primary"
              >
                <ChevronLeft size={16} />
                Back to settings
              </button>
              <div className="rounded-md border border-[rgba(15,23,42,0.06)] bg-card p-4 shadow-sm">
                <div className="flex items-center gap-3">
                  <div className="rounded-md bg-primary/10 p-2.5">
                    <activeTabItem.icon size={18} className="text-primary" />
                  </div>
                  <div>
                    <h1 className="text-lg font-semibold text-foreground">{activeTabItem.label}</h1>
                    <p className="mt-1 text-xs text-muted-foreground">{activeTabItem.description}</p>
                  </div>
                </div>
              </div>
            </div>
          ) : null}
          {activeTab === "general" && (
            <div className="space-y-6">
              {general ? (
                <div className={`${cardClass} settings-reference-general-card`}>
                  <SectionHeader title="General Preferences" description="Define the workspace language, time behavior, and visual defaults." />
                  <div className="settings-reference-general-art"><GeneralSettingsArt /></div>
                  <div className="settings-reference-info-callout">
                    <span>i</span>
                    <p>These settings will apply to all users in this workspace.</p>
                  </div>
                  <div className="mt-6 grid gap-5 lg:grid-cols-2">
                    <Field label="Organization name">
                      <input className={fieldClass} value={general.organizationName} onChange={(event) => setGeneral({ ...general, organizationName: event.target.value })} />
                    </Field>
                    <Field label="Language">
                      <select className={fieldClass} value={general.language} onChange={(event) => setGeneral({ ...general, language: event.target.value })}>
                        {languages.map((language) => (
                          <option key={language.value} value={language.value}>
                            {language.label}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Timezone" hint="Shared schedules and automations use this workspace timezone. Each signed-in user now sees app timestamps in their own local timezone automatically.">
                      <select className={fieldClass} value={general.timezone} onChange={(event) => setGeneral({ ...general, timezone: event.target.value })}>
                        {availableTimezones.map((timezone) => (
                          <option key={timezone} value={timezone}>
                            {timezone}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Currency">
                      <select className={fieldClass} value={general.currency} onChange={(event) => setGeneral({ ...general, currency: event.target.value })}>
                        {currencies.map((currency) => (
                          <option key={currency} value={currency}>
                            {currency}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Date format">
                      <select className={fieldClass} value={general.dateFormat} onChange={(event) => setGeneral({ ...general, dateFormat: event.target.value as DateFormatValue })}>
                        {dateFormats.map((format) => (
                          <option key={format} value={format}>
                            {format}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Workspace theme">
                      <div className="flex gap-3">
                        {(["light", "dark"] as WorkspaceTheme[]).map((theme) => (
                          <button
                            key={theme}
                            type="button"
                            onClick={() => setGeneral({ ...general, theme })}
                            className={cn(
                              "flex flex-1 items-center justify-center gap-2 rounded-md border px-4 py-3 text-sm font-medium transition",
                              general.theme === theme
                                ? "border-primary bg-primary/5 text-primary"
                                : "border-[rgba(15,23,42,0.06)] bg-soft text-ink-2"
                            )}
                          >
                            {theme === "light" ? "Light" : "Dark"}
                          </button>
                        ))}
                      </div>
                    </Field>
                  </div>
                  <div className="mt-6 flex justify-end">
                    <SaveButton onClick={handleSaveGeneral} loading={savingSection === "general"} />
                  </div>
                </div>
              ) : (
                <AccessDeniedCard label="general workspace preferences" />
              )}
            </div>
          )}

          {activeTab === "company" && (
            <div className="space-y-6">
              {company ? (
                <div className="settings-module-stack">
                  <section className="settings-module-hero settings-company-hero">
                    <span className="settings-module-hero-icon"><Building2 size={23} /></span>
                    <div><span className="settings-module-eyebrow">COMPANY PROFILE</span><h2>Your brand, everywhere</h2><p>Keep your company identity and contact details consistent across the workspace.</p></div>
                    <span className="settings-module-hero-mark" aria-hidden="true"><Building2 size={82} strokeWidth={1.2} /></span>
                  </section>
                <div className={`${cardClass} settings-company-card`}>
                  <SectionHeader title="Company Profile" description="Control how your workspace looks and how customers can contact you." />
                  <div className="mt-6 grid gap-6 xl:grid-cols-[280px_minmax(0,1fr)]">
                    <div className="rounded-md border border-dashed border-[rgba(15,23,42,0.06)] bg-soft p-5">
                      <p className="text-sm font-medium text-foreground">Company logo</p>
                      <p className="mt-1 text-xs text-muted-foreground">PNG, JPG, WEBP, or SVG. Maximum 2MB.</p>
                      <div className="mt-5 flex aspect-square items-center justify-center overflow-hidden rounded-md bg-card">
                        {logoPreviewUrl || company.logoUrl ? (
                          <img src={logoPreviewUrl || company.logoUrl || ""} alt="Company logo" className="h-full w-full object-contain p-4" />
                        ) : (
                          <div className="text-center text-sm text-muted-foreground">
                            <Building2 size={28} className="mx-auto mb-2 text-muted-foreground" />
                            No logo uploaded
                          </div>
                        )}
                      </div>
                      <input
                        ref={logoInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml"
                        className="hidden"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          if (file) {
                            void handleUploadLogo(file);
                          }
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => logoInputRef.current?.click()}
                        className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-md border border-[rgba(15,23,42,0.06)] bg-card px-4 py-3 text-sm font-medium text-foreground transition hover:border-primary"
                      >
                        {savingSection === "logo" ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
                        {savingSection === "logo" ? "Uploading..." : "Upload logo"}
                      </button>
                    </div>

                    <div className="grid gap-5 lg:grid-cols-2">
                      <Field label="Company name">
                        <input className={fieldClass} value={company.companyName} onChange={(event) => setCompany({ ...company, companyName: event.target.value })} />
                      </Field>
                      <Field label="Primary domain">
                        <input className={fieldClass} value={company.domain} onChange={(event) => setCompany({ ...company, domain: event.target.value })} />
                      </Field>
                      <Field label="Company email">
                        <input className={fieldClass} type="email" value={company.email} onChange={(event) => setCompany({ ...company, email: event.target.value })} />
                      </Field>
                      <Field label="Phone">
                        <input className={fieldClass} value={company.phone} onChange={(event) => setCompany({ ...company, phone: event.target.value })} />
                      </Field>
                      <Field label="Tax ID">
                        <input className={fieldClass} value={company.taxId} onChange={(event) => setCompany({ ...company, taxId: event.target.value })} />
                      </Field>
                      <Field label="Address">
                        <AddressAutocompleteInput
                          value={company.address}
                          onValueChange={(value) => setCompany({ ...company, address: value })}
                          onSelectAddress={(details) => setCompany({ ...company, address: details.formattedAddress || details.addressLine1 || company.address })}
                          className={fieldClass}
                          iconClassName="text-muted-foreground"
                        />
                      </Field>
                    </div>
                  </div>
                  <div className="mt-6 flex justify-end">
                    <SaveButton onClick={handleSaveCompany} loading={savingSection === "company"} />
                  </div>
                </div>
                </div>
              ) : (
                <AccessDeniedCard label="company profile settings" />
              )}
            </div>
          )}

          {activeTab === "billing" && (
            billing ? (
              <div className="space-y-6">
                <BillingPlanSelectionNotice billing={billing} />
                <div className="mb-4 space-y-2 text-sm text-ink-2">
                  {stripe.unavailableReason && <p>{stripe.unavailableReason}</p>}
                  {canManageBilling && billing.hasSubscription !== false && !stripe.portalAvailable && <p>Stripe subscription management is unavailable for this workspace.</p>}
                  {stripe.message && <p role="status">{stripe.message}</p>}
                  {stripe.error && <p role="alert" className="text-red-700">{stripe.error}</p>}
                  {canManageBilling && !demoMode && <button type="button" className="inline-flex items-center gap-2 rounded-md border px-3 py-2 disabled:opacity-50" onClick={stripe.refresh} disabled={stripe.checking || stripe.busy}>
                    <RefreshCw size={14} />{stripe.checking ? "Checking payment..." : "Refresh payment status"}
                  </button>}
                </div>
                <div className={cardClass}>
                  <SectionHeader
                    title={`${billing.name} Plan`}
                    description="Manage your workspace subscription, switch billing cadence, and review usage against current plan limits."
                    badge={
                      <div className="rounded-full bg-primary/5 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                        {formatBillingStatus(billing.status)}
                      </div>
                    }
                  />
                  <div className="mt-6 rounded-md border border-[rgba(15,23,42,0.06)] bg-soft p-5">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                      <div>
                        <p className="text-sm font-semibold text-foreground">Billing cycle</p>
                        <p className="mt-1 text-sm text-muted-foreground">Choose how this workspace should renew going forward.</p>
                      </div>
                      <div className="inline-flex rounded-md border border-[rgba(15,23,42,0.08)] bg-card p-1">
                        {(["MONTHLY", "YEARLY"] as BillingCycle[]).map((cycle) => (
                          <button
                            key={cycle}
                            disabled={!canManageBilling || stripe.busy}
                            type="button"
                            onClick={() => setBillingDraft((current) => current ? { ...current, billingCycle: cycle } : { planType: billing.key, billingCycle: cycle })}
                            className={cn(
                              "rounded-md px-4 py-2 text-sm font-medium transition",
                              billingDraft?.billingCycle === cycle
                                ? "bg-primary text-white shadow-sm"
                                : "text-ink-2 hover:bg-soft"
                            )}
                          >
                            {cycle === "YEARLY" ? "Yearly" : "Monthly"}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="mt-5 grid gap-4 xl:grid-cols-3">
                      {billing.availablePlans.map((plan: BillingPlanOption) => {
                        const selected = billingDraft?.planType === plan.key;
                        const isCurrentPlan = billing.hasSubscription !== false && billing.key === plan.key && billing.billingCycle === billingDraft?.billingCycle;
                        const displayPrice = billingDraft?.billingCycle === "YEARLY" ? plan.yearlyRate : plan.monthlyRate;
                        const originalYearlyPrice = plan.monthlyRate * 12;

                        return (
                          <button
                            key={plan.key}
                            disabled={!canManageBilling || stripe.busy}
                            type="button"
                            onClick={() => setBillingDraft((current) => ({ planType: plan.key, billingCycle: current?.billingCycle || billing.billingCycle }))}
                            className={cn(
                              "rounded-md border p-5 text-left transition",
                              selected
                                ? "border-primary bg-card shadow-md ring-4 ring-primary/20"
                                : "border-[rgba(15,23,42,0.06)] bg-card hover:border-primary"
                            )}
                          >
                            <div className="flex items-start justify-between gap-4">
                              <div>
                                <p className="text-base font-semibold text-foreground">{plan.name}</p>
                                <p className="mt-1 text-sm text-muted-foreground">{plan.description}</p>
                              </div>
                              {isCurrentPlan ? (
                                <span className="rounded-full bg-success-soft px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-success-ink">
                                  Current
                                </span>
                              ) : null}
                            </div>

                            <div className="mt-5">
                              {billingDraft?.billingCycle === "YEARLY" ? (
                                <div className="space-y-2">
                                  <div className="flex items-end gap-2">
                                    <span className="text-lg font-medium text-muted-foreground line-through">{formatMoney(originalYearlyPrice)}</span>
                                    <span className="rounded-full bg-success-soft px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-success-ink">
                                      10% off
                                    </span>
                                  </div>
                                  <div className="flex items-end gap-2">
                                    <span className="text-3xl font-semibold text-foreground">{formatMoney(displayPrice)}</span>
                                    <span className="pb-1 text-sm text-muted-foreground">/year</span>
                                  </div>
                                </div>
                              ) : (
                                <div className="flex items-end gap-2">
                                  <span className="text-3xl font-semibold text-foreground">{formatMoney(displayPrice)}</span>
                                  <span className="pb-1 text-sm text-muted-foreground">/month</span>
                                </div>
                              )}
                            </div>

                            {billingDraft?.billingCycle === "YEARLY" ? (
                              <p className="mt-2 text-xs font-medium text-primary">
                                {formatMoney(plan.yearlyRate / 12)} per month when billed yearly
                              </p>
                            ) : (
                              <p className="mt-2 text-xs text-muted-foreground">
                                {formatMoney(plan.yearlyRate)} if billed yearly
                              </p>
                            )}

                            <div className="mt-4 grid grid-cols-2 gap-3 text-xs text-ink-2">
                              <div className="rounded-md bg-soft px-3 py-2">
                                <p className="font-semibold text-foreground">Users</p>
                                <p className="mt-1">{formatPlanLimit(plan.limits.users)}</p>
                              </div>
                              <div className="rounded-md bg-soft px-3 py-2">
                                <p className="font-semibold text-foreground">Contacts</p>
                                <p className="mt-1">{formatPlanLimit(plan.limits.contacts)}</p>
                              </div>
                              <div className="rounded-md bg-soft px-3 py-2">
                                <p className="font-semibold text-foreground">Storage</p>
                                <p className="mt-1">{formatPlanLimit(plan.limits.storageBytes, formatBytes)}</p>
                              </div>
                              <div className="rounded-md bg-soft px-3 py-2">
                                <p className="font-semibold text-foreground">API calls</p>
                                <p className="mt-1">{formatPlanLimit(plan.limits.apiCalls)}</p>
                              </div>
                            </div>

                            <div className="mt-4 space-y-2">
                              {plan.features.map((feature) => (
                                <div key={feature} className="flex items-start gap-2 text-sm text-ink-2">
                                  <CheckCircle2 size={15} className="mt-0.5 text-primary" />
                                  <span>{feature}</span>
                                </div>
                              ))}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    <div className="mt-5 flex flex-col gap-3 rounded-md border border-[rgba(15,23,42,0.06)] bg-card p-4 lg:flex-row lg:items-center lg:justify-between">
                      <div>
                        <p className="text-sm font-semibold text-foreground">
                          {selectedBillingPlan ? `${selectedBillingPlan.name} ${billingDraft?.billingCycle === "YEARLY" ? "yearly" : "monthly"} plan selected` : "Select a plan"}
                        </p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {billingIsCancelled
                            ? "This workspace will not renew until you reactivate it."
                            : billing.nextBillingDate
                              ? `Next renewal scheduled for ${formatDateTime(billing.nextBillingDate)}.`
                              : "No renewal is scheduled yet for this workspace."}
                        </p>
                      </div>
                      <div className="flex flex-col gap-3 sm:flex-row">
                        {canManageBilling && billing.hasSubscription !== false && (
                          <button
                            type="button"
                            onClick={stripe.openPortal}
                            disabled={stripe.busy || !stripe.portalAvailable}
                            className="inline-flex items-center justify-center gap-2 rounded-md border border-[rgba(15,23,42,0.08)] bg-card px-4 py-2.5 text-sm font-medium text-foreground transition hover:border-primary disabled:cursor-not-allowed disabled:opacity-70"
                          >
                            <CreditCard size={15} />Manage subscription in Stripe
                          </button>
                        )}
                        {canManageBilling && <button type="button" onClick={handleSaveBilling} disabled={!billingDraft || !stripe.checkoutAvailable || stripe.busy}
                          className="inline-flex items-center justify-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-white hover:bg-primary disabled:cursor-not-allowed disabled:opacity-50">
                          {stripe.busy ? <Loader2 size={15} className="animate-spin" /> : <CreditCard size={15} />}
                          {stripe.busy ? "Opening Stripe..." : "Continue to Stripe"}
                        </button>}
                      </div>
                    </div>
                  </div>

                  <div className="mt-6 grid gap-4 lg:grid-cols-4">
                    <div className="rounded-md bg-[#0F172A] p-5 text-white">
                      <p className="text-xs uppercase tracking-[0.18em] text-white/65">{billing.rateSource === "catalog" ? "Catalog rate" : "Current rate"}</p>
                      <p className="mt-3 text-3xl font-semibold">{formatMoney(billing.currentRate)}</p>
                      <p className="mt-2 text-sm text-white/70">{billing.hasSubscription === false ? "No active subscription" : billing.rateSource === "catalog" ? `${billing.billingCycle === "YEARLY" ? "Yearly" : "Monthly"} catalog price, not a payment record` : billing.billingCycle === "YEARLY" ? "Billed yearly" : "Billed monthly"}</p>
                    </div>
                    <div className="rounded-md bg-soft p-5">
                      <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Total paid</p>
                      <p className="mt-3 text-3xl font-semibold text-foreground">{formatMoney(billing.totalPaid)}</p>
                      <p className="mt-2 text-sm text-muted-foreground">Lifetime subscription payments</p>
                    </div>
                    <div className="rounded-md bg-soft p-5">
                      <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Selected plan price</p>
                      <p className="mt-3 text-3xl font-semibold text-foreground">
                        {formatMoney(billingDraft?.billingCycle === "YEARLY" ? selectedBillingPlan?.yearlyRate || billing.yearlyRate : selectedBillingPlan?.monthlyRate || billing.monthlyRate)}
                      </p>
                      <p className="mt-2 text-sm text-muted-foreground">
                        {billingDraft?.billingCycle === "YEARLY" ? "Yearly catalog price for the selected plan" : "Monthly catalog price for the selected plan"}
                      </p>
                    </div>
                    <div className="rounded-md bg-soft p-5">
                      <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">{billingIsCancelled ? "Cancelled on" : "Next billing date"}</p>
                      <p className="mt-3 text-lg font-semibold text-foreground">
                        {billingIsCancelled ? formatDateTime(billing.cancelledAt) : billing.nextBillingDate ? formatDateTime(billing.nextBillingDate) : "Not scheduled"}
                      </p>
                    </div>
                  </div>
                </div>

                <div className={cardClass}>
                  <SectionHeader title="Usage Tracking" description="Track current workspace usage against your plan allowances." />
                  <div className="mt-6 grid gap-5 lg:grid-cols-2">
                    <UsageBar label="Users" used={billing.usage.users.used} limit={billing.usage.users.limit} percent={billing.usage.users.percent} />
                    <UsageBar label="Contacts" used={billing.usage.contacts.used} limit={billing.usage.contacts.limit} percent={billing.usage.contacts.percent} />
                    <UsageBar
                      label="Storage"
                      used={billing.usage.storage.usedBytes}
                      limit={billing.usage.storage.limitBytes}
                      percent={billing.usage.storage.percent}
                      formatter={formatBytes}
                    />
                    <UsageBar label="API calls" used={billing.usage.apiCalls.used} limit={billing.usage.apiCalls.limit} percent={billing.usage.apiCalls.percent} />
                  </div>
                </div>

                <div className={cardClass}>
                  <SectionHeader title="Billing Invoices" description="Recent subscription billing records for this workspace." />
                  <div className="mt-6 space-y-3">
                    {billingInvoices.length === 0 ? (
                      <div className="rounded-md border border-dashed border-[rgba(15,23,42,0.06)] p-6 text-sm text-muted-foreground">
                        No billing invoices are available yet for this workspace.
                      </div>
                    ) : (
                      billingInvoices.map((invoice) => (
                        <div key={invoice.id} className="flex flex-col gap-3 rounded-md border border-[rgba(15,23,42,0.06)] bg-soft p-4 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <p className="font-medium text-foreground">{invoice.label}</p>
                            <p className="mt-1 text-sm text-muted-foreground">
                              {invoice.status === "PAID" ? `Paid on ${formatDateTime(invoice.billedAt)}` : `Due ${formatDateTime(invoice.dueAt)}`}
                            </p>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className={cn("rounded-full px-3 py-1 text-xs font-semibold", invoice.status === "PAID" ? "bg-success-soft text-success-ink" : "bg-warning-soft text-warning-ink")}>
                              {invoice.status}
                            </span>
                            <span className="text-sm font-semibold text-foreground">{formatMoney(invoice.amount)}</span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <AccessDeniedCard label="billing and plan details" />
            )
          )}

          {activeTab === "email" && (
            emailSettings ? (
              <div className="space-y-6">
                <section className="settings-module-hero settings-email-hero">
                  <span className="settings-module-hero-icon"><Mail size={23} /></span>
                  <div><span className="settings-module-eyebrow">EMAIL SETTINGS</span><h2>Your personal mailbox</h2><p>Manage sending, inbox sync, and templates from one place.</p></div>
                  <span className="settings-module-hero-mark" aria-hidden="true"><Mail size={82} strokeWidth={1.2} /></span>
                </section>
                <div className={cardClass}>
                  <div className="flex items-start gap-3 rounded-md border border-[rgba(15,23,42,0.06)] bg-soft p-4">
                    <Mail size={18} className="mt-0.5 text-primary" />
                    <div className="space-y-1">
                      <p className="font-medium text-foreground">Your personal mailbox powers all email actions</p>
                      <p className="text-sm text-muted-foreground">
                        The SMTP and IMAP settings below are tied to your user account. Zodo Mail, lead/client quick-send, and test email all use this same mailbox.
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {emailSettings.mailboxAddress
                          ? `Currently connected as ${emailSettings.mailboxAddress}.`
                          : "No personal mailbox is connected yet."}
                      </p>
                    </div>
                  </div>
                </div>

                <div className={cardClass}>
                  <SectionHeader title="Personal SMTP Configuration" description="Use your own mailbox for Zodo Mail sends, lead/client quick-send, and test email delivery." />
                  <div className="mt-6 grid gap-5 lg:grid-cols-2">
                    <Field label="SMTP host">
                      <input className={fieldClass} value={emailSettings.smtp.host} onChange={(event) => setEmailSettings({ ...emailSettings, smtp: { ...emailSettings.smtp, host: event.target.value } })} />
                    </Field>
                    <Field label="Port">
                      <input className={fieldClass} type="number" value={emailSettings.smtp.port} onChange={(event) => setEmailSettings({ ...emailSettings, smtp: { ...emailSettings.smtp, port: Number(event.target.value || 0) } })} />
                    </Field>
                    <Field label="Username">
                      <input className={fieldClass} value={emailSettings.smtp.username} onChange={(event) => setEmailSettings({ ...emailSettings, smtp: { ...emailSettings.smtp, username: event.target.value } })} />
                    </Field>
                    <Field label="Password">
                      <MailboxPassword protocol="SMTP" value={emailSettings.smtp.passwordMasked} onChange={(value) => setEmailSettings({ ...emailSettings, smtp: { ...emailSettings.smtp, passwordMasked: value } })} />
                    </Field>
                    <Field label="Encryption">
                      <select className={fieldClass} value={emailSettings.smtp.encryption} onChange={(event) => setEmailSettings({ ...emailSettings, smtp: { ...emailSettings.smtp, encryption: event.target.value as typeof emailSettings.smtp.encryption } })}>
                        {emailEncryptions.map((encryption) => (
                          <option key={encryption} value={encryption}>
                            {encryption}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Sender name">
                      <input className={fieldClass} value={emailSettings.smtp.senderName} onChange={(event) => setEmailSettings({ ...emailSettings, smtp: { ...emailSettings.smtp, senderName: event.target.value } })} />
                    </Field>
                    <Field label="Sender email">
                      <input className={fieldClass} type="email" value={emailSettings.smtp.senderEmail} onChange={(event) => setEmailSettings({ ...emailSettings, smtp: { ...emailSettings.smtp, senderEmail: event.target.value } })} />
                    </Field>
                    <Field label="Signature" hint="Stored with your mailbox profile for future personal email defaults.">
                      <textarea className={cn(fieldClass, "min-h-[120px]")} value={emailSettings.smtp.signature} onChange={(event) => setEmailSettings({ ...emailSettings, smtp: { ...emailSettings.smtp, signature: event.target.value } })} />
                    </Field>
                  </div>
                  <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                    <div className="inline-flex items-center gap-2 rounded-full bg-soft px-3 py-1 text-xs font-medium text-ink-2">
                      {emailSettings.smtp.configured ? <CheckCircle2 size={14} className="text-success-ink" /> : <AlertTriangle size={14} className="text-warning-ink" />}
                      {emailSettings.smtp.configured ? "SMTP configured for your account" : "SMTP incomplete for your account"}
                    </div>
                    <SaveButton onClick={handleSaveSmtp} loading={savingSection === "smtp"} />
                  </div>
                </div>

                <div className={cardClass}>
                  <SectionHeader title="Personal IMAP Configuration" description="Connect your mailbox for Zodo Mail inbox sync. Each user must connect their own mailbox." />
                  <div className="mt-6 grid gap-5 lg:grid-cols-2">
                    <Field label="IMAP host">
                      <input className={fieldClass} value={emailSettings.imap.host} onChange={(event) => setEmailSettings({ ...emailSettings, imap: { ...emailSettings.imap, host: event.target.value } })} />
                    </Field>
                    <Field label="Port">
                      <input className={fieldClass} type="number" value={emailSettings.imap.port} onChange={(event) => setEmailSettings({ ...emailSettings, imap: { ...emailSettings.imap, port: Number(event.target.value || 0) } })} />
                    </Field>
                    <Field label="Username">
                      <input className={fieldClass} value={emailSettings.imap.username} onChange={(event) => setEmailSettings({ ...emailSettings, imap: { ...emailSettings.imap, username: event.target.value } })} />
                    </Field>
                    <Field label="Password">
                      <MailboxPassword protocol="IMAP" value={emailSettings.imap.passwordMasked} onChange={(value) => setEmailSettings({ ...emailSettings, imap: { ...emailSettings.imap, passwordMasked: value } })} />
                    </Field>
                    <Field label="Encryption">
                      <select className={fieldClass} value={emailSettings.imap.encryption} onChange={(event) => setEmailSettings({ ...emailSettings, imap: { ...emailSettings.imap, encryption: event.target.value as typeof emailSettings.imap.encryption } })}>
                        {emailEncryptions.map((encryption) => (
                          <option key={encryption} value={encryption}>
                            {encryption}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>
                  <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                    <div className="inline-flex items-center gap-2 rounded-full bg-soft px-3 py-1 text-xs font-medium text-ink-2">
                      {emailSettings.imap.configured ? <CheckCircle2 size={14} className="text-success-ink" /> : <AlertTriangle size={14} className="text-warning-ink" />}
                      {emailSettings.imap.configured ? "IMAP configured for your account" : "IMAP incomplete for your account"}
                    </div>
                    <SaveButton onClick={handleSaveImap} loading={savingSection === "imap"} />
                  </div>
                </div>

                <div className={cardClass}>
                  <SectionHeader title="Test Email & Templates" description="Verify your own mailbox delivery and manage workspace email templates." />
                  <div className="mt-6 grid gap-6 xl:grid-cols-[320px_minmax(0,1fr)]">
                    <div className="space-y-4 rounded-md bg-soft p-4">
                      <Field label="Send a test email">
                        <input className={fieldClass} type="email" value={testEmailAddress} onChange={(event) => setTestEmailAddress(event.target.value)} />
                      </Field>
                      <button
                        onClick={handleSendTestEmail}
                        disabled={savingSection === "test-email"}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-[rgba(15,23,42,0.06)] bg-card px-4 py-3 text-sm font-medium text-foreground transition hover:border-primary disabled:opacity-70"
                      >
                        {savingSection === "test-email" ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
                        {savingSection === "test-email" ? "Sending..." : "Send test email"}
                      </button>
                      <div className="space-y-2">
                        <p className="text-sm font-medium text-foreground">Templates</p>
                        {emailSettings.templates.map((template) => (
                          <button
                            key={template.id}
                            type="button"
                            onClick={() => setSelectedTemplateId(template.id)}
                            className={cn(
                              "w-full rounded-md border px-4 py-3 text-left transition",
                              selectedTemplateId === template.id
                                ? "border-primary bg-primary/5"
                                : "border-[rgba(15,23,42,0.06)] bg-card hover:border-[#99F6E4]"
                            )}
                          >
                            <p className="text-sm font-semibold text-foreground">{template.name}</p>
                            <p className="mt-1 text-xs text-muted-foreground">{template.subject}</p>
                          </button>
                        ))}
                      </div>
                    </div>

                    {selectedTemplate ? (
                      <div className="space-y-4">
                        <Field label="Subject">
                          <input
                            className={fieldClass}
                            value={selectedTemplate.subject}
                            onChange={(event) =>
                              setEmailSettings({
                                ...emailSettings,
                                templates: emailSettings.templates.map((template) =>
                                  template.id === selectedTemplate.id ? { ...template, subject: event.target.value } : template
                                ),
                              })
                            }
                          />
                        </Field>
                        <Field label="HTML body">
                          <textarea
                            className={cn(fieldClass, "min-h-[200px]")}
                            value={selectedTemplate.bodyHtml}
                            onChange={(event) =>
                              setEmailSettings({
                                ...emailSettings,
                                templates: emailSettings.templates.map((template) =>
                                  template.id === selectedTemplate.id ? { ...template, bodyHtml: event.target.value } : template
                                ),
                              })
                            }
                          />
                        </Field>
                        <Field label="Plain text body">
                          <textarea
                            className={cn(fieldClass, "min-h-[160px]")}
                            value={selectedTemplate.bodyText}
                            onChange={(event) =>
                              setEmailSettings({
                                ...emailSettings,
                                templates: emailSettings.templates.map((template) =>
                                  template.id === selectedTemplate.id ? { ...template, bodyText: event.target.value } : template
                                ),
                              })
                            }
                          />
                        </Field>
                        <div className="flex justify-end">
                          <SaveButton onClick={handleSaveTemplate} loading={savingSection === "template"} label="Save template" />
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            ) : (
              <AccessDeniedCard label="email configuration" />
            )
          )}

          {activeTab === "security" && (
            security ? (
              <div className="space-y-6">
                <section className="settings-module-hero settings-security-hero">
                  <span className="settings-module-hero-icon"><Shield size={23} /></span>
                  <div><span className="settings-module-eyebrow">SECURITY</span><h2>Secure &amp; protected</h2><p>Review your sign in policy, active sessions, and workspace audit events.</p><div className="settings-module-hero-facts"><span><CheckCircle2 size={14} /> Two-step verification {security.enforce2FA ? "required" : "optional"}</span><span><Clock3 size={14} /> {sessions.length} active {sessions.length === 1 ? "session" : "sessions"}</span></div></div>
                  <span className="settings-module-hero-mark" aria-hidden="true"><Shield size={92} strokeWidth={1.2} /></span>
                </section>
                <div className={cardClass}>
                  <SectionHeader title="Security Policy" description="Set the authentication requirements and access guardrails for this workspace." />
                  <div className="mt-6 grid gap-6 lg:grid-cols-2">
                    <div className="rounded-md bg-soft p-5">
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <p className="font-medium text-foreground">Require email two-step verification</p>
                          <p className="mt-1 text-sm text-muted-foreground">Email verification at sign-in for every workspace member.</p>
                        </div>
                        <Toggle label="Require email two-step verification" checked={security.enforce2FA} onChange={(next) => setSecurity({ ...security, enforce2FA: next })} />
                      </div>
                    </div>
                    <Field label="Password minimum length">
                      <input className={fieldClass} type="number" value={security.passwordMinLength} onChange={(event) => setSecurity({ ...security, passwordMinLength: Number(event.target.value || 8) })} />
                    </Field>
                    <Field label="Session timeout (minutes)">
                      <input className={fieldClass} type="number" value={security.sessionTimeoutMinutes} onChange={(event) => setSecurity({ ...security, sessionTimeoutMinutes: Number(event.target.value || 30) })} />
                    </Field>
                    <Field label="IP whitelist" hint="One IP address per line. Leave empty to allow all.">
                      <textarea
                        className={cn(fieldClass, "min-h-[140px]")}
                        value={security.ipWhitelist.join("\n")}
                        onChange={(event) =>
                          setSecurity({
                            ...security,
                            ipWhitelist: event.target.value.split("\n").map((value) => value.trim()).filter(Boolean),
                          })
                        }
                      />
                    </Field>
                  </div>
                  <div className="mt-6 flex justify-end">
                    <SaveButton onClick={handleSaveSecurity} loading={savingSection === "security"} />
                  </div>
                </div>

                <div className={cardClass}>
                  <SectionHeader title="Active Sessions" description="Current active sessions for your account." />
                  <div className="mt-6 space-y-3">
                    {sessions.length === 0 ? (
                      <div className="rounded-md border border-dashed border-[rgba(15,23,42,0.06)] p-6 text-sm text-muted-foreground">
                        No active sessions were found.
                      </div>
                    ) : (
                      sessions.map((session) => (
                        <div key={session.id} className="flex flex-col gap-3 rounded-md border border-[rgba(15,23,42,0.06)] bg-soft p-4 lg:flex-row lg:items-center lg:justify-between">
                          <div>
                            <div className="flex items-center gap-2">
                              <p className="font-medium text-foreground">{session.device}</p>
                              {session.current ? (
                                <span className="rounded-full bg-success-soft px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-success-ink">
                                  Current
                                </span>
                              ) : null}
                            </div>
                            <p className="mt-1 text-sm text-muted-foreground">
                              {session.browser} • {session.ip} • {session.location}
                            </p>
                            <p className="mt-1 text-xs text-muted-foreground">Last active {formatDateTime(session.lastActive)}</p>
                          </div>
                          <button
                            type="button"
                            disabled={session.current}
                            onClick={() => void handleRevokeSession(session.id)}
                            className="rounded-md border border-[rgba(15,23,42,0.06)] bg-card px-4 py-2 text-sm font-medium text-foreground transition hover:border-destructive hover:text-destructive-ink disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Revoke
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className={cardClass}>
                  <SectionHeader
                    title="Audit Log"
                    description="Recent profile, security, export, and access events for this workspace."
                    badge={
                      <button onClick={handleExportAudit} className="inline-flex items-center gap-2 rounded-md border border-[rgba(15,23,42,0.06)] bg-soft px-3 py-2 text-sm font-medium text-foreground transition hover:border-primary hover:text-primary">
                        <Download size={15} />
                        Export CSV
                      </button>
                    }
                  />
                  <div className="mt-6 space-y-3">
                    {auditLogs.length === 0 ? (
                      <div className="rounded-md border border-dashed border-[rgba(15,23,42,0.06)] p-6 text-sm text-muted-foreground">
                        No audit events have been recorded yet.
                      </div>
                    ) : (
                      auditLogs.map((log) => (
                        <div key={log.id} className="rounded-md border border-[rgba(15,23,42,0.06)] bg-soft p-4">
                          <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
                            <div>
                              <p className="font-medium text-foreground">{log.description}</p>
                              <p className="mt-1 text-sm text-muted-foreground">
                                {log.module} • {log.action} {log.user ? `• ${log.user.firstName} ${log.user.lastName}` : ""}
                              </p>
                            </div>
                            <div className="text-sm text-muted-foreground">{formatDateTime(log.createdAt)}</div>
                          </div>
                          <p className="mt-2 text-xs text-muted-foreground">IP: {log.ipAddress || "Unknown"}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <AccessDeniedCard label="security settings" />
            )
          )}

          {activeTab === "notifications" && (
            notifications ? (
              <div className={cardClass}>
                <SectionHeader title="Notification Preferences" description="Choose which product and workflow notifications your workspace should receive." />
                <div className="mt-6 space-y-4">
                  {[
                    { key: "emailNotifications", label: "Email notifications", description: "Receive task, lead, and workflow updates by email." },
                    { key: "pushNotifications", label: "Push notifications", description: "Send push notifications to connected devices." },
                    { key: "desktopNotifications", label: "Desktop notifications", description: "Show browser desktop notifications while signed in." },
                    { key: "notificationSound", label: "Notification sound", description: "Play a sound when a new CRM notification arrives." },
                    { key: "weeklyDigest", label: "Weekly digest", description: "Send a weekly workspace summary." },
                    { key: "productUpdates", label: "Product updates", description: "Receive release notes and product announcements." },
                  ].map((item) => (
                    <div key={item.key} className="flex items-center justify-between gap-4 rounded-md border border-[rgba(15,23,42,0.06)] bg-soft p-4">
                      <div>
                        <p className="font-medium text-foreground">{item.label}</p>
                        <p className="mt-1 text-sm text-muted-foreground">{item.description}</p>
                      </div>
                      <Toggle
                        checked={notifications[item.key as keyof NotificationSettings]}
                        onChange={async (next) => {
                          if (
                            item.key === "desktopNotifications"
                            && next
                            && typeof window !== "undefined"
                            && "Notification" in window
                            && Notification.permission === "default"
                          ) {
                            const permission = await Notification.requestPermission();

                            if (permission !== "granted") {
                              toast({
                                title: "Desktop notifications blocked",
                                description: "Allow browser notifications to enable this setting.",
                                variant: "destructive",
                              });
                              return;
                            }
                          }

                          setNotifications({
                            ...notifications,
                            [item.key]: next,
                          });
                        }}
                      />
                    </div>
                  ))}
                </div>
                <div className="mt-6 flex justify-end">
                  <SaveButton onClick={handleSaveNotifications} loading={savingSection === "notifications"} />
                </div>
              </div>
            ) : (
              <AccessDeniedCard label="notification settings" />
            )
          )}

          {activeTab === "team" && (
            teamMembers.length > 0 || roles.length > 0 ? (
              <div className="space-y-6">
                <div className={cardClass}>
                  <SectionHeader title="Invite Team Members" description="Invite new members to this workspace and assign their role immediately." />
                  <div className="mt-6 grid gap-5 lg:grid-cols-2 xl:grid-cols-5">
                    <Field label="Email">
                      <input className={fieldClass} type="email" value={inviteForm.email} onChange={(event) => setInviteForm({ ...inviteForm, email: event.target.value })} />
                    </Field>
                    <Field label="First name">
                      <input className={fieldClass} value={inviteForm.firstName} onChange={(event) => setInviteForm({ ...inviteForm, firstName: event.target.value })} />
                    </Field>
                    <Field label="Last name">
                      <input className={fieldClass} value={inviteForm.lastName} onChange={(event) => setInviteForm({ ...inviteForm, lastName: event.target.value })} />
                    </Field>
                    <Field label="Phone">
                      <input className={fieldClass} value={inviteForm.phone} onChange={(event) => setInviteForm({ ...inviteForm, phone: event.target.value })} />
                    </Field>
                    <Field label="Role">
                      <select className={fieldClass} value={inviteForm.roleId} onChange={(event) => setInviteForm({ ...inviteForm, roleId: event.target.value })}>
                        {roles.map((role) => (
                          <option key={role.id} value={role.id}>
                            {role.name}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>
                  <div className="mt-6 flex justify-end">
                    <button
                      onClick={handleInviteUser}
                      disabled={savingSection === "invite"}
                      className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-white transition hover:bg-primary disabled:opacity-70"
                    >
                      {savingSection === "invite" ? <Loader2 size={15} className="animate-spin" /> : <UserPlus size={15} />}
                      {savingSection === "invite" ? "Inviting..." : "Invite member"}
                    </button>
                  </div>
                </div>

                <div className={cardClass}>
                  <SectionHeader title="Team Directory" description="Review active workspace members, their roles, and access state." />
                  <div className="mt-6 space-y-3">
                    {teamMembers.map((member) => (
                      <div key={member.id} className="flex flex-col gap-4 rounded-md border border-[rgba(15,23,42,0.06)] bg-soft p-4 xl:flex-row xl:items-center xl:justify-between">
                        <div>
                          <div className="flex items-center gap-3">
                            <div className="flex h-11 w-11 items-center justify-center rounded-md bg-primary/10 text-sm font-semibold text-primary">
                              {(member.fullName || member.email).slice(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <p className="font-medium text-foreground">{member.fullName || member.email}</p>
                              <p className="text-sm text-muted-foreground">{member.email}</p>
                            </div>
                          </div>
                          <div className="mt-3 flex flex-wrap gap-2 text-xs">
                            <span className="rounded-full bg-card px-3 py-1 font-medium text-ink-2">Status: {member.membershipStatus}</span>
                            <span className="rounded-full bg-card px-3 py-1 font-medium text-ink-2">Last login: {formatDateTime(member.lastLoginAt)}</span>
                          </div>
                        </div>
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                          <select
                            className={cn(fieldClass, "min-w-[180px] py-2.5")}
                            value={member.role?.id || ""}
                            onChange={(event) => void handleRoleChange(member.id, event.target.value)}
                          >
                            {roles.map((role) => (
                              <option key={role.id} value={role.id}>
                                {role.name}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => setSuspendMember(member)}
                            disabled={!canSuspendUsers || member.membershipStatus === "suspended"}
                            className="rounded-md border border-[rgba(15,23,42,0.06)] bg-card px-4 py-2.5 text-sm font-medium text-foreground transition hover:border-destructive hover:text-destructive-ink"
                          >
                            {member.membershipStatus === "suspended" ? "Suspended" : "Suspend"}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <AccessDeniedCard label="team management" />
            )
          )}
        </main>
        )}
      </div>
    </div>
  );
}
