import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { localDateStamp } from "@/pages/reports/report-dates";
import { useTheme } from "next-themes";
import { useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import AddressAutocompleteInput from "@/components/address/AddressAutocompleteInput";
import Icon from "@/components/planora/tpl/Icon";
import Illustration from "@/components/planora/tpl/Illustrations";
import { Avatar, Card, CardHead, Chip, Empty, Field, PageHead, Progress, Ring, Segmented, Select, Toggle } from "@/components/planora/tpl/ui";
import { cx } from "@/components/planora/tpl/format";
import { hueFrom } from "@/components/planora/utils";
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
import { isDeviceFollowingSystemTheme, readStoredWorkspaceTheme, setDeviceFollowsSystemTheme, syncLegacyThemeStorage } from "@/lib/workspace-theme";
import useIsMobile from "@/hooks/useIsMobile";
import { isDemoPath } from "@/features/demo/DemoContext";
import { ACCENTS, readAppearancePrefs, updateAppearancePrefs, type AppearancePrefs } from "@/lib/appearance-prefs";
import api from "@/lib/axios";
import { setAuthSession } from "@/features/auth";
import { parseAuthSessionResponse } from "@/features/auth/lib/auth-session-response";
import { TwoStepDialog, parseTwoStepChallenge, type TwoStepChallenge } from "@/features/auth/components/TwoStepDialog";
import { useSettingsConfirmation } from "@/features/settings/components/useSettingsConfirmation";
import { BillingPlanSelectionNotice } from "@/components/billing/BillingPlanSelectionNotice";
import { SuspendUsersDialog } from "@/features/users/components/SuspendUsersDialog";
import { useHasAnyPermission, useHasPermission } from "@/hooks/usePermissionAccess";
import { useStripeBilling } from "@/features/billing/useStripeBilling";
import { getBillingAccessContext } from "@/features/billing/services/stripe-billing-service";
import "./settings-planora.css";

type SettingsTab = "general" | "appearance" | "company" | "billing" | "email" | "security" | "notifications" | "team";

/** Template stagger index for `.rv` children. */
const iv = (i: number) => ({ "--i": i }) as CSSProperties;

function MailboxPassword({ value, onChange, protocol }: { value: string; onChange: (value: string) => void; protocol: string }) {
  const [visible, setVisible] = useState(false);
  const [showSavedNotice, setShowSavedNotice] = useState(false);
  const stored = value === "••••••••";
  return <div className="stp-secret">
    <div className="stp-secret-field">
      <input className="input" aria-label={`${protocol} password`} autoComplete="new-password" type={visible && !stored ? "text" : "password"} value={value} onChange={(event) => { setShowSavedNotice(false); onChange(event.target.value); }} />
      <button type="button" className="stp-secret-eye" disabled={!value} aria-label={`${visible && !stored ? "Hide" : "Show"} ${protocol} password`} aria-pressed={visible && !stored} title={stored ? "Saved password protection" : `${visible ? "Hide" : "Show"} password`} onClick={() => { if (stored) setShowSavedNotice(true); else setVisible((current) => !current); }}>
        {visible && !stored ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </div>
    {stored && <div className="stp-secret-meta">
      <span><Icon name="lock" size={12} /> Saved securely</span><button type="button" className="link-btn" onClick={() => { onChange(""); setVisible(false); setShowSavedNotice(false); }}>Replace {protocol} password</button>
    </div>}
    {stored && showSavedNotice && <p role="status" className="stp-secret-note">Saved passwords are not returned by the server. Replace the password to enter and preview a new value.</p>}
  </div>;
}

interface SettingsTabItem {
  id: SettingsTab;
  label: string;
  description: string;
  icon: string;
}

interface ExternalTabItem {
  id: string;
  label: string;
  description: string;
  icon: string;
  path: string;
}

const settingsTabs: SettingsTabItem[] = [
  { id: "general", label: "General", description: "Workspace preferences", icon: "gear" },
  { id: "appearance", label: "Appearance", description: "Theme, colour and motion", icon: "palette" },
  { id: "company", label: "Company Profile", description: "Branding and contact info", icon: "building" },
  { id: "billing", label: "Billing & Plans", description: "Plan limits and usage", icon: "receipt" },
  { id: "email", label: "Email Settings", description: "Mailbox, sync and templates", icon: "mail" },
  { id: "security", label: "Security", description: "Sessions, policies, and audit", icon: "shield" },
  { id: "notifications", label: "Notifications", description: "Workspace alerts", icon: "bell" },
  { id: "team", label: "Team Management", description: "Invite and manage members", icon: "users" },
];

const integrationsTab: ExternalTabItem = {
  id: "integrations-external",
  label: "Integrations",
  description: "Connected apps and tools",
  icon: "plug",
  path: "/workspace/integrations",
};

const routeMap: Record<string, SettingsTab> = {
  "/settings": "general",
  "/settings/general": "general",
  "/settings/appearance": "appearance",
  "/settings/company": "company",
  "/settings/billing": "billing",
  "/settings/email": "email",
  "/settings/security": "security",
  "/settings/notifications": "notifications",
  "/settings/team": "team",
};

const reverseRouteMap: Record<SettingsTab, string> = {
  general: "/settings/general",
  appearance: "/settings/appearance",
  company: "/settings/company",
  billing: "/settings/billing",
  email: "/settings/email",
  security: "/settings/security",
  notifications: "/settings/notifications",
  team: "/settings/team",
};

const timezones = [
  // Canadian zones first: ZODO serves Canadian roofing companies.
  "America/St_Johns",
  "America/Halifax",
  "America/Toronto",
  "America/Winnipeg",
  "America/Regina",
  "America/Edmonton",
  "America/Vancouver",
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

/** Roofing art shown in the section nav for each settings section. */
const promoArt: Record<SettingsTab, string> = {
  general: "crewLadder",
  appearance: "house",
  company: "house",
  billing: "estimateSheet",
  email: "inspection",
  security: "stormShield",
  notifications: "roofMeasure",
  team: "crewLadder",
};

const statusTone: Record<string, string> = { active: "green", invited: "amber", pending: "amber", suspended: "red", inactive: "muted" };

const strOptions = (values: readonly string[]) => values.map((value) => ({ value, label: value }));

// comingSoon: saved but nothing sends it yet, so the switch is shown off and locked.
const notificationItems: Array<{ key: keyof NotificationSettings; label: string; description: string; icon: string; comingSoon?: boolean }> = [
  { key: "emailNotifications", label: "Email notifications", description: "Receive task, lead, and workflow updates by email.", icon: "mail" },
  { key: "pushNotifications", label: "Push notifications", description: "Send push notifications to connected devices.", icon: "phone" },
  { key: "desktopNotifications", label: "Desktop notifications", description: "Show browser desktop notifications while signed in.", icon: "monitor" },
  { key: "notificationSound", label: "Notification sound", description: "Play a sound when a new CRM notification arrives.", icon: "bell" },
  { key: "weeklyDigest", label: "Weekly digest", description: "Send a weekly workspace summary.", icon: "chart", comingSoon: true },
  { key: "productUpdates", label: "Product updates", description: "Receive release notes and product announcements.", icon: "sparkle", comingSoon: true },
];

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
  // Unambiguous for Canadian users: "Dec 22, 2026, 4:50 p.m."
  return date.toLocaleString("en-CA", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}

const AUDIT_MODULE_LABELS: Record<string, string> = {
  auth: "Account",
  "stage5-conversion": "Deal conversion",
  "stage6-workflow": "Project workflow",
  "deal-conversion": "Deal conversion",
};

/** "auth" / "LOGIN" style audit codes as readable words ("Account · Login"). */
function humanizeAuditCode(code?: string | null): string {
  if (!code) return "";
  const words = code.replace(/[-_]+/g, " ").trim().toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "";
}

function auditCategory(module?: string | null, action?: string | null): string {
  const moduleLabel = (module && AUDIT_MODULE_LABELS[module]) || humanizeAuditCode(module);
  return [moduleLabel, humanizeAuditCode(action)].filter(Boolean).join(" · ");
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

// Saving SMTP/IMAP and sending a test email are allowed with any of these (see settings.routes).
const MAILBOX_SAVE_PERMISSIONS = ["settings.manage-integrations", "emails.view", "emails.send"];

function SaveButton({
  onClick,
  loading,
  label = "Save changes",
  allowed = true,
}: {
  onClick: () => void;
  loading: boolean;
  label?: string;
  /** Hidden when the role cannot save this section; the server would refuse it. */
  allowed?: boolean;
}) {
  if (!allowed) return null;
  return (
    <button type="button" className="btn accent" onClick={onClick} disabled={loading}>
      <Icon name={loading ? "refresh" : "check"} size={16} stroke={2.4} className={loading ? "spin" : undefined} />
      {loading ? "Saving..." : label}
    </button>
  );
}

function SettingRow({ icon, tone, title, body, children, slim = false, i = 1 }: { icon?: string; tone?: string; title: ReactNode; body?: ReactNode; children?: ReactNode; slim?: boolean; i?: number }) {
  return (
    <div className={cx("st-row", slim ? "slim" : "rv")} style={slim ? undefined : iv(i)}>
      {icon ? (
        <span className={cx("st-row-ic", tone)}>
          <Icon name={icon} size={18} />
        </span>
      ) : null}
      <div>
        <strong>{title}</strong>
        {body ? <small>{body}</small> : null}
      </div>
      {children}
    </div>
  );
}

function StatusLine({ ok, okText, badText }: { ok: boolean; okText: string; badText: string }) {
  return (
    <Chip tone={ok ? "green" : "amber"} dot className="sm">
      {ok ? okText : badText}
    </Chip>
  );
}

/** Read permissions of GET /settings/email. */
const SETTINGS_EMAIL_READ_PERMISSIONS = ["settings.view", "settings.manage-integrations", "emails.view", "emails.send"];

/** Runs the request only when the role may make it; otherwise a settled "not permitted". */
function allowed<T>(permitted: boolean, request: () => Promise<T>): Promise<T> {
  return permitted ? request() : Promise.reject(new Error("Not permitted for this role"));
}

function AccessDeniedCard({ label }: { label: string }) {
  return (
    <Card className="st-card" d={120}>
      <Empty icon="lock" title="Access restricted" body={`You do not have permission to view ${label} for this workspace.`} />
    </Card>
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
  const { setTheme, resolvedTheme, theme: activeTheme } = useTheme();
  const { updateBranding } = useWorkspaceBranding();
  const userLocalization = useMemo(() => getUserLocalizationSnapshot(), []);
  const [activeTab, setActiveTab] = useState<SettingsTab>(routeMap[settingsPath] || "general");
  const [appearance, setAppearance] = useState<AppearancePrefs>(() => readAppearancePrefs());
  const [appearancePreview, setAppearancePreview] = useState(true);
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
  const hasSettingsUpdate = useHasPermission("settings.update");
  const hasManageIntegrations = useHasPermission("settings.manage-integrations");
  const hasMailboxAccess = useHasAnyPermission(MAILBOX_SAVE_PERMISSIONS);
  const hasUsersCreate = useHasPermission("users.create");
  const canUpdateSettings = demoMode || hasSettingsUpdate;
  const canManageTemplates = demoMode || hasManageIntegrations;
  const canSaveMailbox = demoMode || hasMailboxAccess;
  const canInviteMembers = demoMode || hasUsersCreate;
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
    appearance: { title: "Make it yours", description: "Pick the Zodo colour and motion that suit this device." },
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
        settingsTabs.find((tab) => tab.id === "appearance"),
        settingsTabs.find((tab) => tab.id === "company"),
        settingsTabs.find((tab) => tab.id === "billing"),
      ].filter(Boolean) as SettingsTabItem[],
    },
    {
      label: "Communication",
      items: [
        settingsTabs.find((tab) => tab.id === "email"),
        integrationsTab,
      ].filter(Boolean) as Array<SettingsTabItem | ExternalTabItem>,
    },
    {
      label: "Security & Team",
      items: [
        settingsTabs.find((tab) => tab.id === "security"),
        settingsTabs.find((tab) => tab.id === "notifications"),
        settingsTabs.find((tab) => tab.id === "team"),
      ].filter(Boolean) as Array<SettingsTabItem | ExternalTabItem>,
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

  // Only ask for the sections this role may read, so an Employee opening
  // Settings does not fire a series of 403s (#112).
  const canViewSettings = useHasPermission("settings.view") || demoMode;
  const canViewEmailSettings = useHasAnyPermission(SETTINGS_EMAIL_READ_PERMISSIONS) || demoMode;
  const canViewNotificationSettings = useHasPermission("notifications.view") || demoMode;
  const canViewAuditLog = useHasPermission("audit.view") || demoMode;
  const canViewTeam = useHasPermission("users.view") || demoMode;
  const canViewRoles = useHasPermission("roles.view") || demoMode;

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
      allowed(canViewSettings, () => withTimeout(getGeneralSettings(), "General settings")),
      allowed(canViewSettings, () => withTimeout(getCompanyProfile(), "Company profile")),
      allowed(canViewSettings, () => withTimeout(getBillingSettings(), "Billing settings")),
      allowed(canViewSettings, () => withTimeout(getBillingInvoices(), "Billing invoices")),
      allowed(canViewEmailSettings, () => withTimeout(getEmailSettings(), "Email settings")),
      allowed(canViewSettings, () => withTimeout(getSecuritySettings(), "Security settings")),
      allowed(canViewNotificationSettings, () => withTimeout(getNotificationSettings(), "Notification settings")),
      allowed(canViewSettings, () => withTimeout(getSessions(), "Sessions")),
      allowed(canViewAuditLog, () => withTimeout(getAuditLogs({ limit: 20 }), "Audit log")),
      allowed(canViewTeam, () => withTimeout(getTeamMembers(), "Team members")),
      allowed(canViewRoles, () => withTimeout(getRoles(), "Roles")),
    ]);

    if (generalResult.status === "fulfilled") {
      setGeneral(generalResult.value);
      // Opening Settings must not override this device's Light/Dark/System choice;
      // the workspace default only applies where the device has not chosen one
      // (same rule as App.tsx) or when an admin saves it.
      if (!readStoredWorkspaceTheme() && !isDeviceFollowingSystemTheme()) {
        setTheme(generalResult.value.theme);
        syncLegacyThemeStorage(generalResult.value.theme);
      }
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
  }, [canViewAuditLog, canViewEmailSettings, canViewNotificationSettings, canViewRoles, canViewSettings, canViewTeam]);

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
      anchor.download = `audit-logs-${localDateStamp()}.csv`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast({ title: "Export failed", description: getErrorMessage(error), variant: "destructive" });
    }
  };


  // The nav highlight slides to the active tab, written to the DOM like the template.
  const tabList = useRef<HTMLDivElement | null>(null);
  const tabIndicator = useRef<HTMLSpanElement | null>(null);
  useLayoutEffect(() => {
    const place = () => {
      const button = tabList.current?.querySelector<HTMLElement>(`[data-tab="${activeTab}"]`);
      if (!button || !tabIndicator.current) return;
      tabIndicator.current.style.opacity = "1";
      tabIndicator.current.style.height = `${button.offsetHeight}px`;
      tabIndicator.current.style.transform = `translateY(${button.offsetTop}px)`;
    };
    place();
    if (typeof ResizeObserver === "undefined" || !tabList.current) return;
    const observer = new ResizeObserver(place);
    observer.observe(tabList.current);
    return () => observer.disconnect();
  }, [activeTab, isLoading, isMobile]);

  const demoPrefix = demoMode ? "/demo" : "";
  const billingCycleValue: BillingCycle = billingDraft?.billingCycle ?? billing?.billingCycle ?? "MONTHLY";
  const billingActive = billingStatus === "ACTIVE";
  const roleOptions = roles.map((role) => ({ value: role.id, label: role.name }));
  const notificationsOn = notifications ? notificationItems.filter((item) => notifications[item.key]).length : 0;
  const companyLogo = logoPreviewUrl || company?.logoUrl || "";

  const toggleNotification = async (key: keyof NotificationSettings, next: boolean) => {
    if (!notifications) return;
    if (
      key === "desktopNotifications"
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
      [key]: next,
    });
  };

  const updateTemplate = (patch: Partial<EmailSettings["templates"][number]>) => {
    if (!emailSettings || !selectedTemplate) return;
    setEmailSettings({
      ...emailSettings,
      templates: emailSettings.templates.map((template) => (template.id === selectedTemplate.id ? { ...template, ...patch } : template)),
    });
  };

  if (isLoading) {
    return (
      <div className="pl-tpl">
        <div className="st-page stp-page">
          <Card className="st-card stp-loading" d={60}>
            <Empty icon="refresh" title="Loading workspace settings..." body="Fetching preferences, billing, mailbox, security, and team details." />
          </Card>
        </div>
      </div>
    );
  }

  /* ---------------- General ---------------- */
  const renderGeneral = () =>
    general ? (
      <Card className="st-card" d={120}>
        <CardHead title="General Preferences" sub="Define the workspace language, time behavior, and visual defaults." />
        <p className="st-note blue rv" style={iv(1)}>
          <Icon name="info" size={15} />
          These settings will apply to all users in this workspace.
        </p>
        <div className="form st-fields rv" style={iv(2)}>
          <div className="field-row">
            <Field label="Organization name">
              <input className="input" value={general.organizationName} onChange={(event) => setGeneral({ ...general, organizationName: event.target.value })} />
            </Field>
            <Field label="Language">
              <Select block label="Language" value={general.language} options={languages} onChange={(value: string) => setGeneral({ ...general, language: value })} />
            </Field>
          </div>
          <div className="field-row">
            <Field label="Currency">
              <Select block label="Currency" value={general.currency} options={strOptions(currencies)} onChange={(value: string) => setGeneral({ ...general, currency: value })} />
            </Field>
            <Field label="Date format">
              <Select block label="Date format" value={general.dateFormat} options={strOptions(dateFormats)} onChange={(value: DateFormatValue) => setGeneral({ ...general, dateFormat: value })} />
            </Field>
          </div>
          <Field label="Timezone" hint="Shared schedules and automations use this workspace timezone. Each signed-in user now sees app timestamps in their own local timezone automatically.">
            <Select block label="Timezone" value={general.timezone} options={strOptions(availableTimezones)} onChange={(value: string) => setGeneral({ ...general, timezone: value })} />
          </Field>
          <div className="field">
            <span className="field-label">Workspace theme</span>
            <div className="st-themes stp-themes">
              {(["light", "dark"] as WorkspaceTheme[]).map((theme, index) => (
                <button
                  key={theme}
                  type="button"
                  className={cx("st-theme", general.theme === theme && "on")}
                  style={iv(index)}
                  aria-pressed={general.theme === theme}
                  onClick={() => setGeneral({ ...general, theme })}
                >
                  <span className={cx("tp", theme === "dark" && "dark")} aria-hidden="true">
                    <i className="tp-band" />
                    <span className="tp-body">
                      <i className="tp-line w60" />
                      <span className="tp-cards"><i /><i /><i /></span>
                      <i className="tp-chart" />
                    </span>
                  </span>
                  <span className="st-theme-label">
                    <Icon name={theme === "light" ? "sun" : "moon"} size={16} />
                    {theme === "light" ? "Light" : "Dark"}
                    <span className="st-tick"><Icon name="check" size={13} stroke={2.6} /></span>
                  </span>
                </button>
              ))}
            </div>
          </div>
          <div className="st-actions">
            <SaveButton allowed={canUpdateSettings} onClick={handleSaveGeneral} loading={savingSection === "general"} />
          </div>
        </div>
      </Card>
    ) : (
      <AccessDeniedCard label="general workspace preferences" />
    );

  /* ---------------- Company ---------------- */
  const renderCompany = () =>
    company ? (
      <>
        <Card className="st-card" d={120}>
          <CardHead title="Company Profile" sub="Control how your workspace looks and how customers can contact you." />
          <div className="st-profile">
            <div className="st-avatar rv" style={iv(1)}>
              <span className="st-logo">
                {companyLogo ? <img src={companyLogo} alt="Company logo" /> : <Icon name="building" size={34} />}
              </span>
              <span className="st-avatar-label">{companyLogo ? "Company logo" : "No logo uploaded"}</span>
              <small className="st-logo-hint">PNG, JPG, WEBP, or SVG. Maximum 2MB.</small>
              <input
                ref={logoInputRef}
                type="file"
                hidden
                accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) {
                    void handleUploadLogo(file);
                  }
                }}
              />
              {canUpdateSettings ? (
                <button type="button" className="btn soft sm" onClick={() => logoInputRef.current?.click()} disabled={savingSection === "logo"}>
                  <Icon name={savingSection === "logo" ? "refresh" : "upload"} size={14} className={savingSection === "logo" ? "spin" : undefined} />
                  {savingSection === "logo" ? "Uploading..." : "Upload logo"}
                </button>
              ) : null}
            </div>
            <div className="form st-fields rv" style={iv(2)}>
              <div className="field-row">
                <Field label="Company name">
                  <input className="input" value={company.companyName} onChange={(event) => setCompany({ ...company, companyName: event.target.value })} />
                </Field>
                <Field label="Primary domain">
                  <input className="input" value={company.domain} onChange={(event) => setCompany({ ...company, domain: event.target.value })} />
                </Field>
              </div>
              <div className="field-row">
                <Field label="Company email">
                  <input className="input" type="email" value={company.email} onChange={(event) => setCompany({ ...company, email: event.target.value })} />
                </Field>
                <Field label="Phone">
                  <input className="input" value={company.phone} onChange={(event) => setCompany({ ...company, phone: event.target.value })} />
                </Field>
              </div>
              <div className="field-row">
                <Field label="Tax ID">
                  <input className="input" value={company.taxId} onChange={(event) => setCompany({ ...company, taxId: event.target.value })} />
                </Field>
                <Field label="Address">
                  <AddressAutocompleteInput
                    value={company.address}
                    onValueChange={(value) => setCompany({ ...company, address: value })}
                    onSelectAddress={(details) => setCompany({ ...company, address: details.formattedAddress || details.addressLine1 || company.address })}
                    className="input"
                    containerClassName="st-address"
                    iconClassName="st-address-ic"
                  />
                </Field>
              </div>
              <div className="st-actions">
                <SaveButton allowed={canUpdateSettings} onClick={handleSaveCompany} loading={savingSection === "company"} />
              </div>
            </div>
          </div>
        </Card>

        <Card className="st-card stp-brand" d={200}>
          <CardHead title="Brand preview" sub="How your roofing company appears on estimates, invoices, and customer emails." />
          <div className="stp-brand-sheet rv" style={iv(1)}>
            <div className="stp-brand-top">
              <span className="stp-brand-logo">
                {companyLogo ? <img src={companyLogo} alt="" /> : <Icon name="home" size={22} />}
              </span>
              <span className="stp-brand-name">
                <strong>{company.companyName || "Your roofing company"}</strong>
                <small>{company.domain || "Add your website domain"}</small>
              </span>
              <Chip tone="accent" className="sm">Estimate</Chip>
            </div>
            <div className="stp-brand-body">
              <ul className="stp-brand-lines">
                <li><Icon name="mail" size={14} /> {company.email || "Company email not set"}</li>
                <li><Icon name="phone" size={14} /> {company.phone || "Phone not set"}</li>
                <li><Icon name="pin" size={14} /> {company.address || "Business address not set"}</li>
                <li><Icon name="receipt" size={14} /> {company.taxId ? `Tax ID ${company.taxId}` : "Tax ID not set"}</li>
              </ul>
              <Illustration name="house" className="stp-brand-art" />
            </div>
          </div>
        </Card>
      </>
    ) : (
      <AccessDeniedCard label="company profile settings" />
    );

  /* ---------------- Billing ---------------- */
  const renderBilling = () => {
    if (!billing) return <AccessDeniedCard label="billing and plan details" />;
    const meters = [
      { label: "Users", icon: "users", used: billing.usage.users.used, max: billing.usage.users.limit, percent: billing.usage.users.percent, format: (value: number) => String(value) },
      { label: "Contacts", icon: "user", used: billing.usage.contacts.used, max: billing.usage.contacts.limit, percent: billing.usage.contacts.percent, format: (value: number) => String(value) },
      { label: "Storage", icon: "layers", used: billing.usage.storage.usedBytes, max: billing.usage.storage.limitBytes, percent: billing.usage.storage.percent, format: formatBytes },
      { label: "API calls", icon: "bolt", used: billing.usage.apiCalls.used, max: billing.usage.apiCalls.limit, percent: billing.usage.apiCalls.percent, format: (value: number) => String(value) },
    ];
    const selectedPrice = billingCycleValue === "YEARLY"
      ? selectedBillingPlan?.yearlyRate || billing.yearlyRate
      : selectedBillingPlan?.monthlyRate || billing.monthlyRate;
    const hasStripeNotes = Boolean(stripe.unavailableReason || stripe.message || stripe.error || (canManageBilling && billing.hasSubscription !== false && !stripe.portalAvailable));
    return (
      <>
        <div className="stp-notice">
          <BillingPlanSelectionNotice billing={billing} />
        </div>
        {hasStripeNotes || (canManageBilling && !demoMode) ? (
          <Card className="st-card stp-stripe" d={80}>
            <div className="stp-stripe-row">
              <span className="st-row-ic"><Icon name="dollar" size={18} /></span>
              <div className="stp-stripe-copy">
                <strong>Stripe checkout</strong>
                {stripe.unavailableReason && <p>{stripe.unavailableReason}</p>}
                {canManageBilling && billing.hasSubscription !== false && !stripe.portalAvailable && <p>Stripe subscription management is unavailable for this workspace.</p>}
                {stripe.message && <p role="status">{stripe.message}</p>}
                {stripe.error && <p role="alert" className="stp-error">{stripe.error}</p>}
                {!hasStripeNotes && <p>Plan changes open a secure Stripe checkout. Your plan updates only after Stripe confirms payment.</p>}
              </div>
              {canManageBilling && !demoMode && <button type="button" className="btn outline sm" onClick={stripe.refresh} disabled={stripe.checking || stripe.busy}>
                <Icon name="refresh" size={14} className={stripe.checking ? "spin" : undefined} />{stripe.checking ? "Checking payment..." : "Refresh payment status"}
              </button>}
            </div>
          </Card>
        ) : null}

        <div className="st-two st-billing-top">
          <Card className={cx("st-card st-plan", billingActive && "pro")} d={120}>
            <span className="st-plan-glow" aria-hidden="true" />
            <div className="st-plan-head rv" style={iv(0)}>
              <span className="eyebrow">Current plan · {formatBillingStatus(billing.status)}</span>
              <Icon name="home" size={20} />
            </div>
            <h3 className="rv" style={iv(1)}>
              {billing.name} Plan
            </h3>
            <p className="st-plan-price rv" style={iv(2)}>
              <strong>{formatMoney(billing.currentRate)}</strong>
              <span>{billing.hasSubscription === false ? "No active subscription" : billing.rateSource === "catalog" ? `${billing.billingCycle === "YEARLY" ? "Yearly" : "Monthly"} catalog price, not a payment record` : billing.billingCycle === "YEARLY" ? "Billed yearly" : "Billed monthly"}</span>
            </p>
            <p className="stp-plan-copy rv" style={iv(3)}>Manage your workspace subscription, switch billing cadence, and review usage against current plan limits.</p>
            <div className="st-plan-foot rv" style={iv(4)}>
              <small>
                {billingIsCancelled
                  ? "This workspace will not renew until you reactivate it."
                  : billing.nextBillingDate
                    ? `Next renewal scheduled for ${formatDateTime(billing.nextBillingDate)}.`
                    : "No renewal is scheduled yet for this workspace."}
              </small>
            </div>
          </Card>

          <Card className="st-card" d={200}>
            <CardHead title="Subscription" sub="Payments and renewal for this workspace" />
            <SettingRow icon="dollar" title={formatMoney(billing.totalPaid)} body="Total paid · Lifetime subscription payments" />
            <SettingRow icon="calendar" i={2} title={billingIsCancelled ? formatDateTime(billing.cancelledAt) : billing.nextBillingDate ? formatDateTime(billing.nextBillingDate) : "Not scheduled"} body={billingIsCancelled ? "Cancelled on" : "Next billing date"} />
            <SettingRow icon="tag" i={3} title={formatMoney(selectedPrice)} body={billingCycleValue === "YEARLY" ? "Selected plan price · Yearly catalog price for the selected plan" : "Selected plan price · Monthly catalog price for the selected plan"} />
          </Card>
        </div>

        <Card className="st-card" d={240}>
          <CardHead title="Choose a plan" sub="Choose how this workspace should renew going forward.">
            <Segmented
              size="sm"
              className="round"
              label="Billing cycle"
              items={[
                { value: "MONTHLY", label: "Monthly" },
                { value: "YEARLY", label: "Yearly" },
              ]}
              value={billingCycleValue}
              onChange={(cycle: BillingCycle) => {
                if (!canManageBilling || stripe.busy) return;
                setBillingDraft((current) => current ? { ...current, billingCycle: cycle } : { planType: billing.key, billingCycle: cycle });
              }}
            />
          </CardHead>
          <div className="plans stp-plans">
            {billing.availablePlans.map((plan: BillingPlanOption, index) => {
              const selected = billingDraft?.planType === plan.key;
              const isCurrentPlan = billing.hasSubscription !== false && billing.key === plan.key && billing.billingCycle === billingDraft?.billingCycle;
              const displayPrice = billingDraft?.billingCycle === "YEARLY" ? plan.yearlyRate : plan.monthlyRate;
              const originalYearlyPrice = plan.monthlyRate * 12;
              return (
                <button
                  key={plan.key}
                  type="button"
                  disabled={!canManageBilling || stripe.busy}
                  aria-pressed={selected}
                  className={cx("plan stp-plan", selected && "best")}
                  style={iv(index)}
                  onClick={() => setBillingDraft((current) => ({ planType: plan.key, billingCycle: current?.billingCycle || billing.billingCycle }))}
                >
                  <h4>{plan.name}</h4>
                  <p className="plan-blurb">{plan.description}</p>
                  {billingDraft?.billingCycle === "YEARLY" ? (
                    <span className="stp-plan-was">
                      <s>{formatMoney(originalYearlyPrice)}</s>
                      <Chip tone="green" className="sm">10% off</Chip>
                    </span>
                  ) : null}
                  <span className="plan-price">
                    <strong>{formatMoney(displayPrice)}</strong>
                    <span>{billingDraft?.billingCycle === "YEARLY" ? "/year" : "/month"}</span>
                  </span>
                  <small className="stp-plan-alt">
                    {billingDraft?.billingCycle === "YEARLY"
                      ? `${formatMoney(plan.yearlyRate / 12)} per month when billed yearly`
                      : `${formatMoney(plan.yearlyRate)} if billed yearly`}
                  </small>
                  <ul>
                    <li><Icon name="check" size={15} stroke={2.6} />{formatPlanLimit(plan.limits.users)} users</li>
                    <li><Icon name="check" size={15} stroke={2.6} />{formatPlanLimit(plan.limits.contacts)} contacts</li>
                    <li><Icon name="check" size={15} stroke={2.6} />{formatPlanLimit(plan.limits.storageBytes, formatBytes)} storage</li>
                    <li><Icon name="check" size={15} stroke={2.6} />{formatPlanLimit(plan.limits.apiCalls)} API calls</li>
                    {plan.features.map((feature) => (
                      <li key={feature}><Icon name="check" size={15} stroke={2.6} />{feature}</li>
                    ))}
                  </ul>
                  {isCurrentPlan ? <span className="plan-flag">Current</span> : null}
                </button>
              );
            })}
          </div>
          <div className="stp-checkout rv" style={iv(4)}>
            <div>
              <strong>
                {selectedBillingPlan ? `${selectedBillingPlan.name} ${billingDraft?.billingCycle === "YEARLY" ? "yearly" : "monthly"} plan selected` : "Select a plan"}
              </strong>
              <small>
                {billingIsCancelled
                  ? "This workspace will not renew until you reactivate it."
                  : billing.nextBillingDate
                    ? `Next renewal scheduled for ${formatDateTime(billing.nextBillingDate)}.`
                    : "No renewal is scheduled yet for this workspace."}
              </small>
            </div>
            <div className="stp-checkout-actions">
              {canManageBilling && billing.hasSubscription !== false && (
                <button type="button" className="btn outline" onClick={stripe.openPortal} disabled={stripe.busy || !stripe.portalAvailable}>
                  <Icon name="external" size={15} />Manage subscription in Stripe
                </button>
              )}
              {canManageBilling && <button type="button" className="btn accent" onClick={handleSaveBilling} disabled={!billingDraft || !stripe.checkoutAvailable || stripe.busy}>
                <Icon name={stripe.busy ? "refresh" : "dollar"} size={15} className={stripe.busy ? "spin" : undefined} />
                {stripe.busy ? "Opening Stripe..." : "Continue to Stripe"}
              </button>}
            </div>
          </div>
        </Card>

        <Card className="st-card" d={280}>
          <CardHead title="Usage Tracking" sub="Track current workspace usage against your plan allowances." />
          <div className="st-meters">
            {meters.map((meter, index) => {
              const percent = Math.min(100, Math.max(0, meter.percent));
              return (
                <div key={meter.label} className="st-meter rv" style={iv(index + 1)}>
                  <div className="st-meter-top">
                    <span className="st-row-ic"><Icon name={meter.icon} size={16} /></span>
                    <strong>{meter.label}</strong>
                    <span className="st-meter-val">
                      {meter.format(meter.used)} / {meter.max === null ? "Unlimited" : meter.format(meter.max)}
                    </span>
                  </div>
                  <Progress value={percent} color={percent > 90 ? "var(--red)" : percent > 70 ? "var(--amber)" : "var(--accent)"} />
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="st-card" d={360}>
          <CardHead title="Billing Invoices" sub="Recent subscription billing records for this workspace." />
          {billingInvoices.length ? (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Invoice</th>
                    <th>Date</th>
                    <th>Amount</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {billingInvoices.map((invoice) => (
                    <tr key={invoice.id}>
                      <td>
                        <span className="st-inv">
                          <span className="st-row-ic"><Icon name="receipt" size={16} /></span>
                          <b>{invoice.label}</b>
                        </span>
                      </td>
                      <td>{invoice.status === "PAID" ? `Paid on ${formatDateTime(invoice.billedAt)}` : `Due ${formatDateTime(invoice.dueAt)}`}</td>
                      <td><b>{formatMoney(invoice.amount)}</b></td>
                      <td>
                        <Chip tone={invoice.status === "PAID" ? "green" : "amber"} dot className="sm">{invoice.status}</Chip>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="muted st-none">No billing invoices are available yet for this workspace.</p>
          )}
        </Card>
      </>
    );
  };

  /* ---------------- Email ---------------- */
  const renderEmail = () => {
    if (!emailSettings) return <AccessDeniedCard label="email configuration" />;
    const smtp = emailSettings.smtp;
    const imap = emailSettings.imap;
    return (
      <>
        <Card className="st-card" d={120}>
          <CardHead title="Your personal mailbox powers all email actions" sub="The SMTP and IMAP settings below are tied to your user account. Zodo Mail, lead/client quick-send, and test email all use this same mailbox." />
          <SettingRow
            icon="mail"
            title={emailSettings.mailboxAddress ? `Currently connected as ${emailSettings.mailboxAddress}.` : "No personal mailbox is connected yet."}
            body={emailSettings.mailboxAddress ? "Status reflects the saved configuration for your account." : "Add your SMTP and IMAP details below to connect one."}
          >
            <span className="st-chips">
              <StatusLine ok={smtp.configured} okText="SMTP configured" badText="SMTP incomplete" />
              <StatusLine ok={imap.configured} okText="IMAP configured" badText="IMAP incomplete" />
            </span>
          </SettingRow>
        </Card>

        <Card as="div" className="st-card stp-hook rounded-md border bg-card p-6" d={200}>
          <CardHead title="Personal SMTP Configuration" sub="Use your own mailbox for Zodo Mail sends, lead/client quick-send, and test email delivery." />
          <div className="form st-fields rv" style={iv(1)}>
            <div className="field-row">
              <Field label="SMTP host">
                <input className="input" value={smtp.host} onChange={(event) => setEmailSettings({ ...emailSettings, smtp: { ...smtp, host: event.target.value } })} />
              </Field>
              <Field label="Port">
                <input className="input" type="number" value={smtp.port} onChange={(event) => setEmailSettings({ ...emailSettings, smtp: { ...smtp, port: Number(event.target.value || 0) } })} />
              </Field>
            </div>
            <div className="field-row">
              <Field label="Username">
                <input className="input" value={smtp.username} onChange={(event) => setEmailSettings({ ...emailSettings, smtp: { ...smtp, username: event.target.value } })} />
              </Field>
              <Field label="Password">
                <MailboxPassword protocol="SMTP" value={smtp.passwordMasked} onChange={(value) => setEmailSettings({ ...emailSettings, smtp: { ...smtp, passwordMasked: value } })} />
              </Field>
            </div>
            <div className="field-row">
              <Field label="Encryption">
                <Select block label="SMTP encryption" value={smtp.encryption} options={strOptions(emailEncryptions)} onChange={(encryption: EmailSettings["smtp"]["encryption"]) => setEmailSettings({ ...emailSettings, smtp: { ...smtp, encryption } })} />
              </Field>
              <Field label="Sender name">
                <input className="input" value={smtp.senderName} onChange={(event) => setEmailSettings({ ...emailSettings, smtp: { ...smtp, senderName: event.target.value } })} />
              </Field>
            </div>
            <div className="field-row">
              <Field label="Sender email">
                <input className="input" type="email" value={smtp.senderEmail} onChange={(event) => setEmailSettings({ ...emailSettings, smtp: { ...smtp, senderEmail: event.target.value } })} />
              </Field>
              <span />
            </div>
            <Field label="Signature" hint="Stored with your mailbox profile for future personal email defaults.">
              <textarea className="input" value={smtp.signature} onChange={(event) => setEmailSettings({ ...emailSettings, smtp: { ...smtp, signature: event.target.value } })} />
            </Field>
            <div className="st-actions stp-split-actions">
              <StatusLine ok={smtp.configured} okText="SMTP configured for your account" badText="SMTP incomplete for your account" />
              <SaveButton allowed={canSaveMailbox} onClick={handleSaveSmtp} loading={savingSection === "smtp"} />
            </div>
          </div>
        </Card>

        <Card as="div" className="st-card stp-hook rounded-md border bg-card p-6" d={280}>
          <CardHead title="Personal IMAP Configuration" sub="Connect your mailbox for Zodo Mail inbox sync. Each user must connect their own mailbox." />
          <div className="form st-fields rv" style={iv(1)}>
            <div className="field-row">
              <Field label="IMAP host">
                <input className="input" value={imap.host} onChange={(event) => setEmailSettings({ ...emailSettings, imap: { ...imap, host: event.target.value } })} />
              </Field>
              <Field label="Port">
                <input className="input" type="number" value={imap.port} onChange={(event) => setEmailSettings({ ...emailSettings, imap: { ...imap, port: Number(event.target.value || 0) } })} />
              </Field>
            </div>
            <div className="field-row">
              <Field label="Username">
                <input className="input" value={imap.username} onChange={(event) => setEmailSettings({ ...emailSettings, imap: { ...imap, username: event.target.value } })} />
              </Field>
              <Field label="Password">
                <MailboxPassword protocol="IMAP" value={imap.passwordMasked} onChange={(value) => setEmailSettings({ ...emailSettings, imap: { ...imap, passwordMasked: value } })} />
              </Field>
            </div>
            <div className="field-row">
              <Field label="Encryption">
                <Select block label="IMAP encryption" value={imap.encryption} options={strOptions(emailEncryptions)} onChange={(encryption: EmailSettings["imap"]["encryption"]) => setEmailSettings({ ...emailSettings, imap: { ...imap, encryption } })} />
              </Field>
              <span />
            </div>
            <div className="st-actions stp-split-actions">
              <StatusLine ok={imap.configured} okText="IMAP configured for your account" badText="IMAP incomplete for your account" />
              <SaveButton allowed={canSaveMailbox} onClick={handleSaveImap} loading={savingSection === "imap"} />
            </div>
          </div>
        </Card>

        <Card className="st-card" d={360}>
          <CardHead title="Test Email & Templates" sub="Verify your own mailbox delivery and manage workspace email templates." />
          <div className="st-mail-split">
            <div className="st-mail-side rv" style={iv(1)}>
              <div className="form">
                <Field label="Send a test email">
                  <input className="input" type="email" value={testEmailAddress} onChange={(event) => setTestEmailAddress(event.target.value)} />
                </Field>
                {canSaveMailbox ? (
                  <button type="button" className="btn soft block" onClick={handleSendTestEmail} disabled={savingSection === "test-email"}>
                    <Icon name={savingSection === "test-email" ? "refresh" : "send"} size={15} className={savingSection === "test-email" ? "spin" : undefined} />
                    {savingSection === "test-email" ? "Sending..." : "Send test email"}
                  </button>
                ) : null}
              </div>
              <span className="field-label st-tpl-label">Templates</span>
              <div className="st-tpl-list">
                {emailSettings.templates.map((template) => (
                  <button
                    key={template.id}
                    type="button"
                    className={cx("st-tpl-item", selectedTemplateId === template.id && "on")}
                    aria-pressed={selectedTemplateId === template.id}
                    onClick={() => setSelectedTemplateId(template.id)}
                  >
                    <strong>{template.name}</strong>
                    <small>{template.subject}</small>
                  </button>
                ))}
              </div>
            </div>
            {selectedTemplate ? (
              <div className="form rv" style={iv(2)}>
                <Field label="Subject">
                  <input className="input" value={selectedTemplate.subject} onChange={(event) => updateTemplate({ subject: event.target.value })} />
                </Field>
                <Field label="HTML body">
                  <textarea className="input st-tall" value={selectedTemplate.bodyHtml} onChange={(event) => updateTemplate({ bodyHtml: event.target.value })} />
                </Field>
                <Field label="Plain text body">
                  <textarea className="input st-tall" value={selectedTemplate.bodyText} onChange={(event) => updateTemplate({ bodyText: event.target.value })} />
                </Field>
                <div className="st-actions">
                  <SaveButton allowed={canManageTemplates} onClick={handleSaveTemplate} loading={savingSection === "template"} label="Save template" />
                </div>
              </div>
            ) : (
              <p className="muted st-none">Pick a template to edit it.</p>
            )}
          </div>
        </Card>
      </>
    );
  };

  /* ---------------- Security ---------------- */
  const renderSecurity = () =>
    security ? (
      <>
        <Card className="st-card" d={120}>
          <CardHead title="Security Policy" sub="Set the authentication requirements and access guardrails for this workspace.">
            <Chip tone={security.enforce2FA ? "green" : "muted"} dot className="sm">
              Two-step verification {security.enforce2FA ? "required" : "optional"}
            </Chip>
          </CardHead>
          <SettingRow icon="shield" title="Require email two-step verification" body="Email verification at sign-in for every workspace member.">
            <Toggle on={security.enforce2FA} label="Require email two-step verification" onChange={(next: boolean) => setSecurity({ ...security, enforce2FA: next })} />
          </SettingRow>
          <div className="form st-fields rv" style={iv(2)}>
            <div className="field-row">
              <Field label="Password minimum length">
                <input className="input" type="number" value={security.passwordMinLength} onChange={(event) => setSecurity({ ...security, passwordMinLength: Number(event.target.value || 8) })} />
              </Field>
              <Field label="Session timeout (minutes)">
                <input className="input" type="number" value={security.sessionTimeoutMinutes} onChange={(event) => setSecurity({ ...security, sessionTimeoutMinutes: Number(event.target.value || 30) })} />
              </Field>
            </div>
            <Field label="IP whitelist" hint="One IP address per line. Leave empty to allow all.">
              <textarea
                className="input"
                value={security.ipWhitelist.join("\n")}
                onChange={(event) =>
                  setSecurity({
                    ...security,
                    ipWhitelist: event.target.value.split("\n").map((value) => value.trim()).filter(Boolean),
                  })
                }
              />
            </Field>
            <div className="st-actions">
              <SaveButton allowed={canUpdateSettings} onClick={handleSaveSecurity} loading={savingSection === "security"} />
            </div>
          </div>
        </Card>

        <Card className="st-card" d={200}>
          <CardHead title="Active Sessions" sub="Current active sessions for your account.">
            <Chip tone="muted" className="sm">{sessions.length} active {sessions.length === 1 ? "session" : "sessions"}</Chip>
          </CardHead>
          {sessions.length ? (
            sessions.map((session, index) => (
              <SettingRow
                key={session.id}
                icon="monitor"
                i={index + 1}
                title={
                  <>
                    {session.device}
                    {session.current ? <em className="st-you">Current</em> : null}
                  </>
                }
                body={`${session.browser} • ${session.ip} • ${session.location} • Last active ${formatDateTime(session.lastActive)}`}
              >
                <button type="button" className="btn soft sm" disabled={session.current} onClick={() => void handleRevokeSession(session.id)}>
                  Revoke
                </button>
              </SettingRow>
            ))
          ) : (
            <p className="muted st-none">No active sessions were found.</p>
          )}
        </Card>

        <Card className="st-card" d={280}>
          <CardHead title="Audit Log" sub="Recent profile, security, export, and access events for this workspace.">
            <button type="button" className="btn outline sm" onClick={handleExportAudit}>
              <Icon name="download" size={14} /> Export CSV
            </button>
          </CardHead>
          {auditLogs.length ? (
            <div className="table-wrap">
              <table className="table st-audit">
                <thead>
                  <tr>
                    <th>Event</th>
                    <th>User</th>
                    <th>IP</th>
                    <th>When</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="st-audit-c-ev">
                        <span className="st-audit-ev">
                          <b>{log.description}</b>
                          <small>{auditCategory(log.module, log.action)}</small>
                        </span>
                      </td>
                      <td className="st-audit-c-user">{log.user ? `${log.user.firstName} ${log.user.lastName}` : "System"}</td>
                      <td className="st-audit-c-ip">{log.ipAddress || "Unknown"}</td>
                      <td className="st-audit-c-when">{formatDateTime(log.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="muted st-none">No audit events have been recorded yet.</p>
          )}
        </Card>
      </>
    ) : (
      <AccessDeniedCard label="security settings" />
    );

  /* ---------------- Appearance (this device only) ---------------- */
  const setAppearancePref = (patch: Partial<AppearancePrefs>) => setAppearance(updateAppearancePrefs(patch));
  const appearanceRows: Array<{ key: "reduced" | "live" | "compact"; icon: string; title: string; body: string }> = [
    { key: "reduced", icon: "pause", title: "Reduce motion", body: "Turn off entrance animations, count-ups and chart draw-ins." },
    { key: "live", icon: "bolt", title: "Live data", body: "Keep notifications and menu badges refreshing in the background while you work." },
    { key: "compact", icon: "rows", title: "Compact density", body: "Tighter spacing so more fits on screen." },
  ];
  const themeChoices: Array<{ value: "light" | "dark" | "system"; label: string; icon: string }> = [
    { value: "light", label: "Light", icon: "sun" },
    { value: "dark", label: "Dark", icon: "moon" },
    { value: "system", label: "System", icon: "monitor" },
  ];
  const currentTheme = activeTheme === "system" ? "system" : resolvedTheme === "dark" ? "dark" : "light";
  // Same as the header's Light/Dark switch: a per-device choice. System follows
  // the operating system; the workspace default stays under General.
  const chooseTheme = (value: "light" | "dark" | "system") => {
    if (value === "system") {
      setDeviceFollowsSystemTheme(true);
      setTheme("system");
      toast({ title: "Following your system theme", description: "This device now matches your operating system." });
      return;
    }
    setDeviceFollowsSystemTheme(false);
    setTheme(value);
    syncLegacyThemeStorage(value);
  };
  const renderAppearance = () => (
    <>
      <Card className="st-card" d={120}>
        <CardHead title="Theme" sub="Light and Dark apply on this device, like the header switch; System follows your device" />
        <div className="st-themes">
          {themeChoices.map((choice, index) => (
            <button
              key={choice.value}
              type="button"
              className={cx("st-theme", currentTheme === choice.value && "on")}
              style={iv(index)}
              aria-pressed={currentTheme === choice.value}
              onClick={() => chooseTheme(choice.value)}
            >
              <span className={cx("tp", choice.value)} aria-hidden="true">
                <i className="tp-band" />
                <span className="tp-body">
                  <i className="tp-line w60" />
                  <span className="tp-cards"><i /><i /><i /></span>
                  <i className="tp-chart" />
                </span>
              </span>
              <span className="st-theme-label">
                <Icon name={choice.icon} size={16} /> {choice.label}
                <span className="st-tick"><Icon name="check" size={12} stroke={3} /></span>
              </span>
            </button>
          ))}
        </div>
      </Card>

      <Card className="st-card" d={200}>
        <CardHead title="Accent colour" sub="Used for buttons, charts, the side band and highlights on this device" />
        <div className="st-accents rv" style={{ "--i": 1 } as CSSProperties}>
          {ACCENTS.map((accent) => (
            <button
              key={accent.id}
              type="button"
              className={cx("st-swatch", appearance.accent === accent.id && "on")}
              style={{ "--sw": accent.hex } as CSSProperties}
              aria-pressed={appearance.accent === accent.id}
              onClick={() => setAppearancePref({ accent: accent.id })}
            >
              <span>
                <Icon name="check" size={16} stroke={3} />
              </span>
              {accent.label}
            </button>
          ))}
        </div>
        <div className="st-preview rv" style={{ "--i": 2 } as CSSProperties}>
          <span className="eyebrow">Live preview</span>
          <div className="st-preview-row">
            <button type="button" className="btn accent sm">
              <Icon name="plus" size={14} stroke={2.6} /> New job
            </button>
            <Chip tone="accent" dot>
              Inspection booked
            </Chip>
            <Toggle on={appearancePreview} onChange={setAppearancePreview} size="sm" label="Preview toggle" />
            <span className="st-preview-prog">
              <Progress value={64} />
            </span>
            <Ring value={0.72} size={42} stroke={5}>
              <small className="st-ring-txt">72%</small>
            </Ring>
          </div>
        </div>
      </Card>

      <Card className="st-card" d={280}>
        <CardHead title="Motion & data" sub="Fine-tune how lively Zodo feels on this device" />
        {appearanceRows.map((row, index) => (
          <SettingRow key={row.key} icon={row.icon} i={index + 1} title={row.title} body={row.body}>
            <Toggle
              on={Boolean(appearance[row.key])}
              label={row.title}
              onChange={(next: boolean) => {
                setAppearancePref({ [row.key]: next });
                toast({ title: `${row.title} ${next ? "on" : "off"}` });
              }}
            />
          </SettingRow>
        ))}
        <SettingRow icon="replay" i={4} title="Intro animation" body="Watch the dashboard assemble itself again.">
          <button type="button" className="btn soft" onClick={() => navigate(`${demoMode ? "/demo" : ""}/dashboard`)}>
            <Icon name="play" size={14} /> Replay intro
          </button>
        </SettingRow>
      </Card>
    </>
  );

  /* ---------------- Notifications ---------------- */
  const renderNotifications = () =>
    notifications ? (
      <Card className="st-card" d={120}>
        <CardHead title="Notification Preferences" sub={`Choose which product and workflow notifications your workspace should receive. ${notificationsOn} of ${notificationItems.length} on.`} />
        {notificationItems.map((item, index) => (
          <SettingRow key={item.key} icon={item.icon} i={index + 1} title={item.comingSoon ? `${item.label} (Coming soon)` : item.label} body={item.description}>
            <Toggle on={item.comingSoon ? false : Boolean(notifications[item.key])} disabled={item.comingSoon} label={item.label} onChange={(next: boolean) => void toggleNotification(item.key, next)} />
          </SettingRow>
        ))}
        <div className="st-actions">
          <SaveButton allowed={canUpdateSettings} onClick={handleSaveNotifications} loading={savingSection === "notifications"} />
        </div>
      </Card>
    ) : (
      <AccessDeniedCard label="notification settings" />
    );

  /* ---------------- Team ---------------- */
  const renderTeam = () =>
    teamMembers.length > 0 || roles.length > 0 ? (
      <>
        <Card className="st-card" d={120}>
          <CardHead title="Invite Team Members" sub="Invite new members to this workspace and assign their role immediately." />
          <div className="form st-fields rv" style={iv(1)}>
            <div className="field-row">
              <Field label="Email">
                <input className="input" type="email" value={inviteForm.email} onChange={(event) => setInviteForm({ ...inviteForm, email: event.target.value })} />
              </Field>
              <Field label="Role">
                <Select block label="Role" value={inviteForm.roleId} options={roleOptions.length ? roleOptions : [{ value: "", label: "No roles available" }]} onChange={(roleId: string) => setInviteForm({ ...inviteForm, roleId })} />
              </Field>
            </div>
            <div className="field-row stp-row-3">
              <Field label="First name">
                <input className="input" value={inviteForm.firstName} onChange={(event) => setInviteForm({ ...inviteForm, firstName: event.target.value })} />
              </Field>
              <Field label="Last name">
                <input className="input" value={inviteForm.lastName} onChange={(event) => setInviteForm({ ...inviteForm, lastName: event.target.value })} />
              </Field>
              <Field label="Phone">
                <input className="input" value={inviteForm.phone} onChange={(event) => setInviteForm({ ...inviteForm, phone: event.target.value })} />
              </Field>
            </div>
            <div className="st-actions">
              {canInviteMembers ? (
                <button type="button" className="btn accent" onClick={handleInviteUser} disabled={savingSection === "invite"}>
                  <Icon name={savingSection === "invite" ? "refresh" : "userPlus"} size={15} className={savingSection === "invite" ? "spin" : undefined} />
                  {savingSection === "invite" ? "Inviting..." : "Invite member"}
                </button>
              ) : null}
            </div>
          </div>
        </Card>

        <Card className="st-card" d={200}>
          <CardHead title="Team Directory" sub="Review active workspace members, their roles, and access state.">
            <Chip tone="muted" className="sm">{teamMembers.length} {teamMembers.length === 1 ? "member" : "members"}</Chip>
          </CardHead>
          {teamMembers.length === 0 ? (
            <p className="muted st-none">No workspace members were found.</p>
          ) : (
            <div className="table-wrap">
              <table className="table st-team">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Role</th>
                    <th>Last login</th>
                    <th>Status</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {teamMembers.map((member) => {
                    const name = member.fullName || member.email;
                    const status = member.membershipStatus;
                    return (
                      <tr key={member.id}>
                        <td>
                          <span className="person">
                            <Avatar name={name} hue={hueFrom(name)} size={36} />
                            <span>
                              <strong>{name}</strong>
                              <small>{member.email}</small>
                            </span>
                          </span>
                        </td>
                        <td>
                          <Select
                            className="st-role"
                            label={`Role for ${name}`}
                            value={member.role?.id || ""}
                            options={member.role ? roleOptions : [{ value: "", label: "Unassigned" }, ...roleOptions]}
                            onChange={(roleId: string) => {
                              if (roleId && roleId !== member.role?.id) void handleRoleChange(member.id, roleId);
                            }}
                          />
                        </td>
                        <td>{formatDateTime(member.lastLoginAt)}</td>
                        <td>
                          <Chip tone={statusTone[String(status || "").toLowerCase()] || "muted"} dot className="sm">
                            {status ? status.charAt(0).toUpperCase() + status.slice(1) : "Unknown"}
                          </Chip>
                        </td>
                        <td className="st-td-act">
                          <button
                            type="button"
                            className="btn soft sm"
                            onClick={() => setSuspendMember(member)}
                            disabled={!canSuspendUsers || member.membershipStatus === "suspended"}
                          >
                            {member.membershipStatus === "suspended" ? "Suspended" : "Suspend"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </>
    ) : (
      <AccessDeniedCard label="team management" />
    );

  const panels: Record<SettingsTab, () => ReactNode> = {
    general: renderGeneral,
    appearance: renderAppearance,
    company: renderCompany,
    billing: renderBilling,
    email: renderEmail,
    security: renderSecurity,
    notifications: renderNotifications,
    team: renderTeam,
  };

  const navItems: Array<(SettingsTabItem | ExternalTabItem) & { path: string }> = [
    ...settingsTabs.map((tab) => ({ ...tab, path: reverseRouteMap[tab.id] })),
    integrationsTab,
  ];
  const openNavItem = (item: (SettingsTabItem | ExternalTabItem) & { path: string }) => {
    if (item.id in reverseRouteMap) navigateToTab(item.id as SettingsTab);
    else navigate(`${demoPrefix}${item.path}`);
  };

  return (
    <div className="pl-tpl">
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
      <div className={`st-page stp-page stp-${activeTab}`}>
        <PageHead
          eyebrow={activeTabItem && !showMobileSettingsIndex ? `Settings · ${activeTabItem.label}` : "Settings"}
          title="Workspace Settings"
          sub={(!showMobileSettingsIndex && activeTabItem?.description) || "Manage workspace preferences, billing, email, security, and connected tools."}
        />

        {loadError ? (
          <div className="stp-alert" role="alert">
            <Icon name="info" size={16} />
            <span>{loadError}</span>
            <button type="button" className="btn outline sm" onClick={() => void loadSettingsData()}>
              <Icon name="refresh" size={14} />
              Try again
            </button>
          </div>
        ) : null}

        {showMobileSettingsIndex ? (
          <div className="stp-index">
            {mobileSettingsGroups.map((group, groupIndex) => (
              <Card key={group.label} className="st-card stp-index-group" d={80 + groupIndex * 60}>
                <h2 className="stp-index-label">{group.label}</h2>
                <div className="st-tabs">
                  {group.items.map((item) => {
                    const path = "path" in item ? item.path : reverseRouteMap[item.id];
                    return (
                      <button key={item.id} type="button" className="st-tab" onClick={() => navigate(`${demoPrefix}${path}`)}>
                        <span className="st-tab-ic"><Icon name={item.icon} size={18} /></span>
                        <span className="st-tab-txt">
                          <strong>{item.label}</strong>
                          <small>{item.description}</small>
                        </span>
                        <Icon name="chevRight" size={15} className="st-tab-out" />
                      </button>
                    );
                  })}
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <>
            <div className="st-mobile-tabs rv" style={iv(0)}>
              <Segmented
                size="sm"
                label="Settings section"
                items={navItems.map((tab) => ({ value: tab.id, label: tab.label, icon: tab.icon }))}
                value={activeTab}
                onChange={(id: string) => {
                  const item = navItems.find((tab) => tab.id === id);
                  if (item && item.id !== activeTab) openNavItem(item);
                }}
              />
            </div>

            <div className="st-layout">
              <Card as="nav" className="st-nav" d={60} aria-label="Settings sections">
                <div className="st-tabs" ref={tabList}>
                  <span className="st-ind" ref={tabIndicator} />
                  {navItems.map((tab, index) => {
                    const internal = tab.id in reverseRouteMap;
                    const on = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        data-tab={tab.id}
                        className={cx("st-tab rv", on && "on")}
                        style={iv(index)}
                        onClick={() => openNavItem(tab)}
                        aria-current={on ? "page" : undefined}
                      >
                        <span className="st-tab-ic"><Icon name={tab.icon} size={18} /></span>
                        <span className="st-tab-txt">
                          <strong>{tab.label}</strong>
                          {/* A billing status pill takes the description line so every item keeps one height. */}
                          {tab.id === "billing" && billing && !billingActive ? (
                            <em className="st-tab-badge" title={tab.description}>{formatBillingStatus(billing.status)}</em>
                          ) : (
                            <small>{tab.description}</small>
                          )}
                        </span>
                        {!internal ? <Icon name="arrowUpRight" size={15} className="st-tab-out" /> : null}
                      </button>
                    );
                  })}
                </div>
                <div className="stp-promo rv" style={iv(navItems.length)}>
                  <Illustration name={promoArt[activeTab]} className="stp-promo-art" />
                  <strong>{settingsPromo.title}</strong>
                  <small>{settingsPromo.description}</small>
                </div>
                <button type="button" className="st-help rv" style={iv(navItems.length + 1)} onClick={() => navigate(`${demoPrefix}/help`)}>
                  <Icon name="help" size={18} />
                  <span>
                    <strong>Need a hand?</strong>
                    <small>Open the help center</small>
                  </span>
                </button>
              </Card>

              <div key={activeTab} className="st-panel">
                {panels[activeTab]()}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
