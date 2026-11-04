import { GuidanceRoot } from "@/features/guidance/GuidanceRoot";
// src/App.tsx

import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { GlobalAiFloatingButton } from "@/components/ai/GlobalAiFloatingButton";
import { AppLoadingScreen } from "@/components/AppLoadingScreen";
import { PublicRouteMeta } from "@/components/PublicRouteMeta";
import { GlobalCommandPalette } from "@/components/GlobalCommandPalette";
import { MobileBottomNav } from "@/components/MobileBottomNav";
import { SessionTakeoverGuard } from "@/components/SessionTakeoverGuard";
import { WorkspaceCommandBar } from "@/components/WorkspaceCommandBar";
import { NotificationProvider } from "@/features/notifications/context/notification-provider";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Routes, Route, useLocation, useNavigate } from "react-router-dom";
import { ThemeProvider, useTheme } from "next-themes";
import { CopilotContextProvider } from "@/contexts/CopilotContext";
import { Sidebar, SidebarSuppressionContext } from "@/components/Sidebar";
import { getAccessToken, updateStoredAccessContext } from "@/features/auth/lib/auth-storage";
import { getCurrentAccessContext } from "@/features/auth/services/access-context-service";
import { WorkspaceBrandingProvider, useWorkspaceBranding } from "@/features/settings/context/workspace-branding";
import { getGeneralSettings } from "@/features/settings/services/settings-service";
import { canPerformAction } from "@/lib/access-control";
import { isOnboardingRequired } from "@/lib/enabled-features";
import { markApplicationReady } from "@/lib/app-readiness";
import { toast } from "@/hooks/use-toast";
import useIsMobile from "@/hooks/useIsMobile";
import {
  closeAiShortcutPanel,
  openAiShortcutPanel,
  triggerCreateUiAction,
  triggerExportUiAction,
  triggerImportUiAction,
  triggerSaveUiAction,
} from "@/lib/app-shortcuts";
import {
  normalizeWorkspaceTheme,
  readStoredWorkspaceTheme,
  syncLegacyThemeStorage,
  WORKSPACE_THEME_STORAGE_KEY,
} from "@/lib/workspace-theme";

// Layout
import Layout from "./components/Layout";
import { FeatureGuard } from "@/components/FeatureGuard";
import { AccessGuard } from "@/components/AccessGuard";

const FeaturesPage = lazy(() => import("./pages/FeaturesPage"));
const ResourcesPage = lazy(() => import("./pages/ResourcesPage"));
const PublicIntegrationsPage = lazy(() => import("./pages/PublicIntegrationsPage"));
const ProductAiRoofEstimatorPage = lazy(() => import("./pages/ProductAiRoofEstimatorPage"));
const ProductJobManagementPage = lazy(() => import("./pages/ProductJobManagementPage"));
const ProductCustomerCrmPage = lazy(() => import("./pages/ProductCustomerCrmPage"));
const ProductProposalsPage = lazy(() => import("./pages/ProductProposalsPage"));
const ProductInvoicingPage = lazy(() => import("./pages/ProductInvoicingPage"));
const ProductMobileAppPage = lazy(() => import("./pages/ProductMobileAppPage"));
const ProductReportsPage = lazy(() => import("./pages/ProductReportsPage"));
const SolutionsPage = lazy(() => import("./pages/SolutionsPage"));
const SolutionResidentialRoofersPage = lazy(() => import("./pages/SolutionResidentialRoofersPage"));
const SolutionCommercialRoofingPage = lazy(() => import("./pages/SolutionCommercialRoofingPage"));
const SolutionStormRestorationPage = lazy(() => import("./pages/SolutionStormRestorationPage"));
const SolutionMultiLocationPage = lazy(() => import("./pages/SolutionMultiLocationPage"));
const AIEstimatorPage = lazy(() => import("./pages/AIEstimatorPage"));
const LegalPolicyPage = lazy(() => import("./pages/LegalPolicyPage"));
const TermsOfServicePage = lazy(() => import("./pages/TermsOfServicePage"));
const SecurityInfoPage = lazy(() => import("./pages/SecurityInfoPage"));
const CompareJobNimbusPage = lazy(() => import("./pages/CompareJobNimbusPage"));
const CompareAccuLynxPage = lazy(() => import("./pages/CompareAccuLynxPage"));
const CompareRoofrPage = lazy(() => import("./pages/CompareRoofrPage"));
const CompareJobProgressPage = lazy(() => import("./pages/CompareJobProgressPage"));
const CompareLeapPage = lazy(() => import("./pages/CompareLeapPage"));
const PublicQuoteView = lazy(() => import("./pages/PublicQuoteView"));
const StaticLandingPage = lazy(() => import("./pages/StaticLandingPage"));
const DemoBookingRedirect = lazy(() => import("./pages/RoofingDemoBookingRedirect"));
const BlogArticlePage = lazy(() => import("./pages/BlogArticlePage"));
const Onboarding = lazy(() => import("./pages/Onboarding"));
const TasksPage = lazy(() => import("./pages/Tasks"));
const AllLeads = lazy(() => import("./pages/Leads/AllLeads"));
const Pipeline = lazy(() => import("./pages/Leads/Pipeline"));
const LeadDetailPage = lazy(() => import("./pages/Leads/LeadDetailPage"));
const ClientGroupPage = lazy(() => import("./pages/ClientGroups"));
const LeadSources = lazy(() => import("./pages/LeadSources/LeadSources"));
const LeadSourceDetail = lazy(() => import("./pages/LeadSources/LeadSourceDetail"));
const CalendarPage = lazy(() => import("./pages/Calendar"));
const CRMPage = lazy(() => import("./pages/CRMPage"));
const ClientDetailPage = lazy(() => import("./pages/ClientDetail"));
const InvoiceList = lazy(() => import("./components/invoices/InvoiceList"));
const CreateInvoice = lazy(() => import("./components/invoices/CreateInvoice"));
const Index = lazy(() => import("./pages/Index"));
const NotFound = lazy(() => import("./pages/NotFound"));
const ProjectsPage = lazy(() => import("./pages/Projects"));
const ProjectDetailPage = lazy(() => import("./pages/ProjectDetail"));
const ClientListPage = lazy(() => import("./pages/ClientList"));
const ClientContactListPage = lazy(() => import("./pages/ClientContactList"));
const AddProjectPage = lazy(() => import("./pages/AddProject"));
const ProjectCreateWizardPage = lazy(() => import("./pages/ProjectCreateWizard"));
const KanbanPage = lazy(() => import("./pages/Kanban"));
const AddClientPage = lazy(() => import("./pages/AddClient"));
const LetterBoxPage = lazy(() => import("./pages/LetterBoxPage"));
const FileManagerPage = lazy(() => import("./pages/FileManager"));
const LoginPage = lazy(() => import("./pages/Login"));
const ForgotPasswordPage = lazy(() => import("./pages/AuthRecovery").then((module) => ({ default: module.ForgotPasswordPage })));
const ResetPasswordPage = lazy(() => import("./pages/AuthRecovery").then((module) => ({ default: module.ResetPasswordPage })));
const AuthCallbackPage = lazy(() => import("./pages/AuthCallback"));
const SignupPage = lazy(() => import("./pages/Signup"));
const UsersPage = lazy(() => import("@/pages/Users"));
const InvoicePage = lazy(() => import("./pages/Invoice"));
const InvoiceDetailPage = lazy(() => import("./pages/InvoiceDetail"));
const PaymentsPage = lazy(() => import("./pages/Payments"));
const ChatPage = lazy(() => import("./pages/Chat"));
const TimeTrackingPage = lazy(() => import("./pages/TimeTracking"));
const AllEmployeesPage = lazy(() => import("./pages/employees/AllEmployees"));
const DepartmentsPage = lazy(() => import("./pages/employees/Departments"));
const AttendancePage = lazy(() => import("./pages/employees/Attendance"));
const LeaveRequestsPage = lazy(() => import("./pages/employees/LeaveRequests"));
const RoofEstimator = lazy(() => import("./pages/RoofEstimator"));
const RoofEstimatorWizard = lazy(() => import("./pages/RoofEstimatorWizard"));
const RoofEstimatorPolygonEditor = lazy(() => import("./pages/RoofEstimatorPolygonEditor"));
const ConstructionEstimator = lazy(() => import("./pages/ConstructionEstimator"));
const InspectionList = lazy(() => import("./pages/Inspections/InspectionList"));
const InspectionDetail = lazy(() => import("./pages/Inspections/InspectionDetail"));
const InspectionForm = lazy(() => import("./pages/Inspections/InspectionForm"));
const InsuranceClaimsPage = lazy(() => import("./pages/InsuranceClaims"));
const HelpCenterPage = lazy(() => import("./pages/HelpCenter"));
const WorkspaceIntegrationsPage = lazy(() => import("./pages/integrations/IntegrationsPage"));
const StripeIntegrationPage = lazy(() => import("./pages/integrations/StripeIntegrationPage"));
const PaymentResultPage = lazy(() => import("./pages/PaymentResult"));
const WhatsAppIntegrationPage = lazy(() => import("./pages/integrations/WhatsAppIntegrationPage"));
const SettingsPage = lazy(() => import("./pages/settings/SettingsPage"));
const AnalyticsPage = lazy(() => import("./pages/analytics/AnalyticsPage"));
const ReportsPage = lazy(() => import("./pages/reports/ReportsPage"));
const DemoWorkspace = lazy(() => import("@/features/demo/DemoWorkspace"));
const QuotesPage = lazy(() => import("./pages/Quotes"));
const ProfilePage = lazy(() => import("./pages/Profile"));
const NotificationsPage = lazy(() => import("./pages/Notifications"));
const SupportPage = lazy(() => import("./pages/Support"));
const DocumentsPage = lazy(() => import("./pages/Documents"));
const RolesPage = lazy(() => import("./pages/roles/RolesPage"));
const SalesPermissionsPage = lazy(() => import("./pages/sales-permissions/SalesPermissionsPage"));

import { isDemoPath } from "@/features/demo/demo-safety";
import { usesZodoReferenceDesign } from "@/lib/zodo-reference-route";
import "@/styles/crm-reference-system.css";
// Reference v2 design — scoped under `.zodo-crm-v2` so it never leaks to non-redesigned pages.
import "@/styles/zodo-reference-scoped.css";

const queryClient = new QueryClient();

const WorkspaceThemeSync = () => {
  const { theme, setTheme } = useTheme();
  const accessToken = getAccessToken();

  useEffect(() => {
    const storedTheme = readStoredWorkspaceTheme();
    if (!storedTheme) {
      return;
    }

    setTheme(storedTheme);
    syncLegacyThemeStorage(storedTheme);
  }, [setTheme]);

  useEffect(() => {
    if (!theme || theme === "system") {
      return;
    }

    syncLegacyThemeStorage(normalizeWorkspaceTheme(theme));
  }, [theme]);

  useEffect(() => {
    // A choice made from the workspace header is authoritative on this device.
    // The backend setting remains the fallback for a first visit with no saved
    // browser preference.
    if (!accessToken || readStoredWorkspaceTheme()) {
      return;
    }

    let cancelled = false;

    const loadWorkspaceTheme = async () => {
      try {
        const general = await getGeneralSettings();
        if (cancelled) return;

        const nextTheme = normalizeWorkspaceTheme(general.theme);
        setTheme(nextTheme);
        syncLegacyThemeStorage(nextTheme);
      } catch {
        // Non-blocking: keep the last stored theme if settings are unavailable.
      }
    };

    void loadWorkspaceTheme();

    return () => {
      cancelled = true;
    };
  }, [accessToken, setTheme]);

  return null;
};

const SETTINGS_ROUTE_PERMISSIONS = [
  "settings.view",
  "settings.manage-integrations",
  "emails.view",
  "emails.send",
  "notifications.view",
  "users.view",
  "roles.view",
  "audit.view",
];

const EMAIL_ROUTE_PERMISSIONS = ["emails.view", "emails.send"];

const resolveCreateRoute = (pathname: string): {
  path: string;
  permissionModule?: string;
  action?: "create";
} | null => {
  if (pathname.startsWith("/quotes")) return { path: "/quotes?action=create", permissionModule: "quotes", action: "create" };
  if (pathname.startsWith("/invoice")) return { path: "/invoice/create", permissionModule: "invoices", action: "create" };
  if (pathname.startsWith("/client-list")) return { path: "/client-list/add", permissionModule: "clients", action: "create" };
  if (pathname.startsWith("/projects") || pathname.startsWith("/kanban")) return { path: "/projects/add", permissionModule: "projects", action: "create" };
  if (pathname.startsWith("/inspections")) return { path: "/inspections/new", permissionModule: "leads", action: "create" };
  if (pathname.startsWith("/roof-estimator")) return { path: "/roof-estimator/new", permissionModule: "roof-estimator", action: "create" };
  return null;
};

const PUBLIC_SITE_PATHS = new Set([
  "/",
  "/payment-result",
  "/login",
  "/signin",
  "/sign-in.html",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/auth/callback",
  "/onboarding",
  "/features",
  "/resources",
  "/integrations",
  "/product",
  "/product.html",
  "/solutions",
  "/ai-estimator",
  "/pricing",
  "/contact",
  "/contact-us",
  "/book-demo",
  "/roofing/get-demo",
  "/about",
  "/about-us",
  "/about-us.html",
  "/whats-new",
  "/blog",
  "/privacy-policy",
  "/cookie-policy",
  "/accessibility",
  "/terms-of-service",
  "/security",
  "/compare",
]);

const STATIC_LANDING_PATHS = new Set([
  "/",
  "/product",
  "/product.html",
  "/pricing",
  "/contact",
  "/contact-us",
  "/book-demo",
  "/roofing/get-demo",
  "/about",
  "/about-us",
  "/about-us.html",
  "/whats-new",
  "/blog",
  "/blog/roofing-crm",
]);

const InitialRouteReady = ({ deferred }: { deferred: boolean }) => {
  useEffect(() => {
    if (!deferred) {
      void markApplicationReady();
    }
  }, [deferred]);

  return null;
};

const isPublicPath = (pathname: string): boolean => {
  if (PUBLIC_SITE_PATHS.has(pathname)) {
    return true;
  }
  if (pathname.startsWith("/product/")) {
    return true;
  }
  if (pathname.startsWith("/solutions/")) {
    return true;
  }
  if (pathname.startsWith("/compare/")) {
    return true;
  }
  if (pathname.startsWith("/blog/")) {
    return true;
  }
  if (pathname.startsWith("/quote/")) {
    return true;
  }
  if (pathname.startsWith("/estimate/sign/")) {
    return true;
  }
  return false;
};

const AppRoutes = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { isMobile } = useIsMobile();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const { branding } = useWorkspaceBranding();
  const onboardingLocked =
    Boolean(getAccessToken()) &&
    isOnboardingRequired() &&
    !isDemoPath(location.pathname) &&
    !isPublicPath(location.pathname);
  const showPersistentSidebar = useMemo(
    () => !isPublicPath(location.pathname),
    [location.pathname],
  );
  const demoMode = isDemoPath(location.pathname);
  const crmRoutePath = demoMode
    ? location.pathname.replace(/^\/demo(?=\/|$)/, "") || "/dashboard"
    : location.pathname;
  // Pages excluded from the v2 redesign keep their existing reference design.
  // Client Directory (/client-list) and Client Contract (/contacts) are now included in the redesign.
  const excludedFromRedesign = !usesZodoReferenceDesign(crmRoutePath);
  const usesDedicatedReferenceUi =
    crmRoutePath === "/dashboard" ||
    crmRoutePath === "/leads" ||
    crmRoutePath === "/leads/pipeline" ||
    crmRoutePath === "/analytics" ||
    crmRoutePath === "/analytics/sales-permissions" ||
    crmRoutePath === "/letterbox";
  const companyName = demoMode ? "Your Soft Digital Demo Co." : branding?.companyName?.trim() || "ZODO CRM";
  const companyLogoUrl = branding?.logoUrl || null;

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const root = document.documentElement;
    const userAgent = window.navigator.userAgent;
    const isIosSafari =
      /iP(ad|hone|od)/i.test(userAgent) &&
      /WebKit/i.test(userAgent) &&
      !/(CriOS|FxiOS|EdgiOS|OPiOS|OPT|DuckDuckGo|YaBrowser)/i.test(userAgent);

    const resetBottomOffset = () => {
      root.style.setProperty("--mobile-browser-bottom-offset", "0px");
    };

    if (!isIosSafari || !window.visualViewport) {
      resetBottomOffset();
      return;
    }

    let frameId = 0;

    const updateBottomOffset = () => {
      window.cancelAnimationFrame(frameId);
      frameId = window.requestAnimationFrame(() => {
        const viewport = window.visualViewport;
        if (!viewport) {
          resetBottomOffset();
          return;
        }

        const occludedBottom = Math.max(
          0,
          Math.round(window.innerHeight - viewport.height - viewport.offsetTop),
        );
        const activeElement = document.activeElement;
        const editingField =
          activeElement instanceof HTMLElement &&
          (activeElement.tagName === "INPUT" ||
            activeElement.tagName === "TEXTAREA" ||
            activeElement.tagName === "SELECT" ||
            activeElement.isContentEditable);
        const bottomOffset =
          occludedBottom > 120 && editingField
            ? 0
            : Math.min(80, occludedBottom);

        root.style.setProperty("--mobile-browser-bottom-offset", `${bottomOffset}px`);
      });
    };

    updateBottomOffset();

    window.visualViewport.addEventListener("resize", updateBottomOffset);
    window.visualViewport.addEventListener("scroll", updateBottomOffset);
    window.addEventListener("resize", updateBottomOffset);
    window.addEventListener("orientationchange", updateBottomOffset);

    return () => {
      window.cancelAnimationFrame(frameId);
      window.visualViewport?.removeEventListener("resize", updateBottomOffset);
      window.visualViewport?.removeEventListener("scroll", updateBottomOffset);
      window.removeEventListener("resize", updateBottomOffset);
      window.removeEventListener("orientationchange", updateBottomOffset);
      resetBottomOffset();
    };
  }, []);

  const syncAccessContext = useCallback(async () => {
    if (!getAccessToken() || demoMode) {
      return;
    }

    try {
      const currentAccessContext = await getCurrentAccessContext();
      updateStoredAccessContext({
        employee: currentAccessContext.employee,
        permissions: currentAccessContext.permissions,
      });
    } catch {
      // Non-blocking: route/API guards still enforce access server-side.
    }
  }, [demoMode]);

  const toggleAppSidebar = useCallback(() => {
    if (isMobile) {
      setMobileOpen((current) => !current);
      return;
    }
    setSidebarCollapsed((current) => !current);
  }, [isMobile]);

  const handleOpenHelp = useCallback(() => {
    navigate("/help");
  }, [navigate]);

  const handleOpenAiAssistant = useCallback(() => {
    openAiShortcutPanel();
  }, []);

  const handleCreateShortcut = useCallback(async () => {
    if (/^\/(?:demo\/)?calendar(?:\/|$)/.test(location.pathname)) {
      window.dispatchEvent(new CustomEvent("zodo:calendar-create", { detail: "work" }));
      return;
    }
    const createRoute = resolveCreateRoute(location.pathname);
    if (createRoute) {
      if (
        createRoute.permissionModule
        && createRoute.action
        && !canPerformAction(createRoute.permissionModule, createRoute.action)
      ) {
        toast({
          title: "Access denied",
          description: "You no longer have permission to create records from this screen.",
          variant: "destructive",
        });
        return;
      }

      navigate(createRoute.path);
      return;
    }

    const triggered = await triggerCreateUiAction();
    if (!triggered) {
      setCommandPaletteOpen(true);
      toast({
        title: "Choose what to create",
        description: "Pick a create action from the command palette.",
      });
    }
  }, [location.pathname, navigate]);

  useEffect(() => {
    if (!getAccessToken()) {
      return;
    }

    void syncAccessContext();
  }, [demoMode, location.pathname, syncAccessContext]);

  useEffect(() => {
    if (!getAccessToken() || demoMode) {
      return;
    }

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        void syncAccessContext();
      }
    };

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void syncAccessContext();
      }
    }, 10000);

    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, [demoMode, syncAccessContext]);

  const handleSaveShortcut = useCallback(async () => {
    const triggered = await triggerSaveUiAction();
    if (!triggered) {
      toast({
        title: "No form to save",
        description: "Open a form or editor first, then press Command+S again.",
      });
    }
  }, []);

  const handleExportShortcut = useCallback(async () => {
    const triggered = await triggerExportUiAction();
    if (!triggered) {
      toast({
        title: "No export action found",
        description: "This screen does not have a visible export action right now.",
      });
    }
  }, []);

  const handleImportShortcut = useCallback(async () => {
    const triggered = await triggerImportUiAction();
    if (!triggered) {
      toast({
        title: "No import action found",
        description: "This screen does not have a visible import action right now.",
      });
    }
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const modifier = event.metaKey || event.ctrlKey;
      if (!modifier) {
        if (event.key === "Escape") {
          setCommandPaletteOpen(false);
          closeAiShortcutPanel();
          setMobileOpen(false);
        }
        return;
      }

      const key = event.key.toLowerCase();

      if (key === "k" && !event.shiftKey) {
        event.preventDefault();
        setCommandPaletteOpen(true);
        return;
      }

      if (key === "p" && event.shiftKey) {
        event.preventDefault();
        setCommandPaletteOpen(true);
        return;
      }

      if (key === "n" && !event.shiftKey) {
        event.preventDefault();
        void handleCreateShortcut();
        return;
      }

      if (key === "b" && !event.shiftKey) {
        event.preventDefault();
        toggleAppSidebar();
        return;
      }

      if (key === "/" || key === "?") {
        event.preventDefault();
        handleOpenHelp();
        return;
      }

      if (key === "a" && event.shiftKey) {
        event.preventDefault();
        handleOpenAiAssistant();
        return;
      }

      if (key === "s" && !event.shiftKey) {
        event.preventDefault();
        void handleSaveShortcut();
        return;
      }

      if (key === "e" && event.shiftKey) {
        event.preventDefault();
        void handleExportShortcut();
        return;
      }

      if (key === "i" && event.shiftKey) {
        event.preventDefault();
        void handleImportShortcut();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    handleCreateShortcut,
    handleExportShortcut,
    handleImportShortcut,
    handleOpenAiAssistant,
    handleOpenHelp,
    handleSaveShortcut,
    toggleAppSidebar,
  ]);

  if (onboardingLocked) {
    return <Navigate to="/onboarding" replace />;
  }

  const routesContent = (
    <SidebarSuppressionContext.Provider value={showPersistentSidebar}>
      <Suspense
        fallback={(
          <AppLoadingScreen
            variant={showPersistentSidebar ? "workspace" : "public"}
            label={showPersistentSidebar ? "Loading workspace" : "Loading page"}
          />
        )}
      >
        <Routes>
        {/* ========== PUBLIC ROUTES ========== */}
        <Route path="/" element={<StaticLandingPage fileName="index.html" />} />
        <Route path="/payment-result" element={<PaymentResultPage />} />
        <Route path="/features" element={<FeaturesPage />} />
        <Route path="/resources" element={<ResourcesPage />} />
        <Route path="/integrations" element={<PublicIntegrationsPage />} />
        <Route path="/product" element={<StaticLandingPage fileName="product.html" />} />
        <Route path="/product.html" element={<StaticLandingPage fileName="product.html" />} />
        <Route path="/product/ai-roof-estimator" element={<ProductAiRoofEstimatorPage />} />
        <Route path="/product/job-management" element={<ProductJobManagementPage />} />
        <Route path="/product/customer-crm" element={<ProductCustomerCrmPage />} />
        <Route path="/product/proposals" element={<ProductProposalsPage />} />
        <Route path="/product/invoicing" element={<ProductInvoicingPage />} />
        <Route path="/product/mobile-app" element={<ProductMobileAppPage />} />
        <Route path="/product/reports" element={<ProductReportsPage />} />
        <Route path="/solutions" element={<SolutionsPage />} />
        <Route path="/solutions/residential-roofers" element={<SolutionResidentialRoofersPage />} />
        <Route path="/solutions/commercial-roofing" element={<SolutionCommercialRoofingPage />} />
        <Route path="/solutions/storm-restoration" element={<SolutionStormRestorationPage />} />
        <Route path="/solutions/multi-location" element={<SolutionMultiLocationPage />} />
        <Route path="/ai-estimator" element={<AIEstimatorPage />} />
        <Route path="/pricing" element={<StaticLandingPage fileName="pricing.html" />} />
        <Route path="/contact" element={<StaticLandingPage fileName="contact-us.html" />} />
        <Route path="/contact-us" element={<Navigate to="/contact" replace />} />
        <Route path="/book-demo" element={<DemoBookingRedirect />} />
        <Route path="/roofing/get-demo" element={<DemoBookingRedirect />} />
        <Route path="/about" element={<StaticLandingPage fileName="about-us.html" />} />
        <Route path="/about-us" element={<Navigate to="/about" replace />} />
        <Route path="/about-us.html" element={<StaticLandingPage fileName="about-us.html" />} />
        <Route path="/whats-new" element={<StaticLandingPage fileName="whats-new.html" />} />
        <Route path="/blog" element={<StaticLandingPage fileName="blog.html" />} />
        <Route path="/blog/roofing-crm" element={<StaticLandingPage fileName="roofing-blog-details.html" />} />
        <Route path="/blog/:slug" element={<BlogArticlePage />} />
        <Route path="/privacy-policy" element={<LegalPolicyPage policy="privacy-policy" />} />
        <Route path="/cookie-policy" element={<LegalPolicyPage policy="cookie-policy" />} />
        <Route path="/accessibility" element={<LegalPolicyPage policy="accessibility" />} />
        <Route path="/terms-of-service" element={<TermsOfServicePage />} />
        <Route path="/security" element={<SecurityInfoPage />} />
        <Route path="/compare" element={<Navigate to="/compare/jobnimbus" replace />} />
        <Route path="/compare/jobnimbus" element={<CompareJobNimbusPage />} />
        <Route path="/compare/acculynx" element={<CompareAccuLynxPage />} />
        <Route path="/compare/roofr" element={<CompareRoofrPage />} />
        <Route path="/compare/jobprogress" element={<CompareJobProgressPage />} />
        <Route path="/compare/leap" element={<CompareLeapPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signin" element={<LoginPage />} />
        <Route path="/sign-in.html" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/auth/callback" element={<AuthCallbackPage />} />
        <Route path="/quote/:token" element={<PublicQuoteView />} />
        <Route path="/estimate/sign/:token" element={<PublicQuoteView />} />
        <Route path="/demo/*" element={<DemoWorkspace />} />

        {/* ========== DASHBOARD ========== */}
        <Route
          path="/dashboard"
          element={
            <AccessGuard permissionModule="dashboard" action="view">
              <Index />
            </AccessGuard>
          }
        />
        <Route
          path="/tasks"
          element={
            <AccessGuard featureId="tasks" permissionModule="tasks" action="view">
              <TasksPage />
            </AccessGuard>
          }
        />

        {/* ========== LEAD ROUTES ========== */}
        <Route
          path="/leads"
          element={
            <AccessGuard featureId="leads" permissionModule="leads" action="view">
              <AllLeads />
            </AccessGuard>
          }
        />
        <Route
          path="/leads/pipeline"
          element={
            <AccessGuard featureId="leads" permissionModule="leads" action="view">
              <Pipeline />
            </AccessGuard>
          }
        />
        <Route
          path="/leads/sources"
          element={
            <AccessGuard featureId="leads" permissionModule="lead-sources" action="view">
              <LeadSources />
            </AccessGuard>
          }
        />
        <Route
          path="/lead-sources/:id"
          element={
            <AccessGuard featureId="leads" permissionModule="lead-sources" action="view">
              <LeadSourceDetail />
            </AccessGuard>
          }
        />
        <Route
          path="/leads/:id"
          element={
            <AccessGuard featureId="leads" permissionModule="leads" action="view">
              <LeadDetailPage />
            </AccessGuard>
          }
        />

        {/* ========== INSPECTION ROUTES ========== */}
        <Route
          path="/inspections"
          element={
            <AccessGuard featureId="leads" permissionModule="leads" action="view">
              <InspectionList />
            </AccessGuard>
          }
        />
        <Route
          path="/inspections/new"
          element={
            <AccessGuard featureId="leads" permissionModule="leads" action="create">
              <InspectionForm />
            </AccessGuard>
          }
        />
        <Route
          path="/inspections/:id"
          element={
            <AccessGuard featureId="leads" permissionModule="leads" action="view">
              <InspectionDetail />
            </AccessGuard>
          }
        />
        <Route
          path="/insurance-claims"
          element={
            <AccessGuard featureId="leads" permissionModule="leads" action="view">
              <InsuranceClaimsPage />
            </AccessGuard>
          }
        />

        {/* ========== CLIENT ROUTES ========== */}
        <Route
          path="/client-list"
          element={
            <AccessGuard featureId="clients" permissionModule="clients" action="view">
              <ClientListPage />
            </AccessGuard>
          }
        />
        <Route
          path="/client-list/add"
          element={
            <AccessGuard featureId="clients" permissionModule="clients" action="create">
              <AddClientPage />
            </AccessGuard>
          }
        />
        <Route
          path="/client-list/:id"
          element={
            <AccessGuard featureId="clients" permissionModule="clients" action="view">
              <ClientDetailPage />
            </AccessGuard>
          }
        />
        <Route
          path="/contacts"
          element={
            <AccessGuard featureId="clients" permissionModule="contacts" action="view">
              <ClientContactListPage />
            </AccessGuard>
          }
        />
        <Route path="/client-contact-list" element={<Navigate to="/contacts" replace />} />
        <Route
          path="/client-list/:id/edit"
          element={
            <AccessGuard featureId="clients" permissionModule="clients" action="update">
              <AddClientPage />
            </AccessGuard>
          }
        />
        <Route
          path="/clients/groups"
          element={
            <AccessGuard featureId="clients" permissionModule="groups" action="view">
              <ClientGroupPage />
            </AccessGuard>
          }
        />
        <Route
          path="/crm"
          element={
            <AccessGuard featureId={["leads", "clients"]} anyOf={["leads.view", "clients.view"]}>
              <CRMPage />
            </AccessGuard>
          }
        />

        {/* ========== PROJECT ROUTES ========== */}
        <Route
          path="/projects"
          element={
            <AccessGuard featureId="projects" permissionModule="projects" action="view">
              <ProjectsPage />
            </AccessGuard>
          }
        />
        <Route
          path="/projects/active"
          element={
            <AccessGuard featureId="projects" permissionModule="projects" action="view">
              <ProjectsPage />
            </AccessGuard>
          }
        />
        <Route
          path="/projects/archived"
          element={
            <AccessGuard featureId="projects" permissionModule="projects" action="view">
              <ProjectsPage />
            </AccessGuard>
          }
        />
        <Route
          path="/projects/templates"
          element={
            <AccessGuard featureId="projects" permissionModule="projects" action="view">
              <ProjectsPage />
            </AccessGuard>
          }
        />
        <Route
          path="/jobs"
          element={
            <AccessGuard featureId="projects" permissionModule="projects" action="view">
              <ProjectsPage />
            </AccessGuard>
          }
        />
        <Route
          path="/jobs/active"
          element={
            <AccessGuard featureId="projects" permissionModule="projects" action="view">
              <ProjectsPage />
            </AccessGuard>
          }
        />
        <Route
          path="/jobs/archived"
          element={
            <AccessGuard featureId="projects" permissionModule="projects" action="view">
              <ProjectsPage />
            </AccessGuard>
          }
        />
        <Route
          path="/jobs/templates"
          element={
            <AccessGuard featureId="projects" permissionModule="projects" action="view">
              <ProjectsPage />
            </AccessGuard>
          }
        />
        <Route
          path="/projects/add"
          element={
            <AccessGuard featureId="projects" permissionModule="projects" action="create">
              <ProjectCreateWizardPage />
            </AccessGuard>
          }
        />
        <Route
          path="/projects/:id"
          element={
            <AccessGuard featureId="projects" permissionModule="projects" action="view">
              <ProjectDetailPage />
            </AccessGuard>
          }
        />
        <Route
          path="/projects/:id/edit"
          element={
            <AccessGuard featureId="projects" permissionModule="projects" action="update">
              <ProjectCreateWizardPage />
            </AccessGuard>
          }
        />
        <Route
          path="/kanban"
          element={
            <AccessGuard featureId="kanban" permissionModule="projects" action="view">
              <KanbanPage />
            </AccessGuard>
          }
        />

        {/* ✅ Time Tracking Route */}
        <Route
          path="/time-tracking"
          element={
            <FeatureGuard featureId="timeTracking">
              <TimeTrackingPage />
            </FeatureGuard>
          }
        />

        {/* ========== FINANCE ROUTES ========== */}
        <Route
          path="/invoice"
          element={
            <AccessGuard featureId="finance" permissionModule="invoices" action="view">
              <InvoicePage />
            </AccessGuard>
          }
        />
        <Route
          path="/invoice/:id"
          element={
            <AccessGuard featureId="finance" permissionModule="invoices" action="view">
              <InvoiceDetailPage />
            </AccessGuard>
          }
        />
        <Route
          path="/payments"
          element={
            <AccessGuard featureId="finance" permissionModule="invoices" action="view">
              <PaymentsPage />
            </AccessGuard>
          }
        />
        {/* DRAFT — re-enable next year */}
        {/* <Route
          path="/expenses"
          element={
            <FeatureGuard featureId="invoices">
              <ExpensesPage />
            </FeatureGuard>
          }
        /> */}

        {/* ========== QUOTES ROUTE ========== */}
        <Route
          path="/quotes"
          element={
            <AccessGuard featureId="finance" permissionModule="quotes" action="view">
              <QuotesPage />
            </AccessGuard>
          }
        />

        {/* ========== NOTIFICATIONS ROUTE ========== */}
        <Route
          path="/notifications"
          element={
            <AccessGuard featureId="letterbox" permissionModule="notifications" action="view">
              <NotificationsPage />
            </AccessGuard>
          }
        />

        {/* ========== SUPPORT ROUTES ========== */}
        <Route
          path="/support/tickets"
          element={
            <AccessGuard featureId="support" permissionModule="support" action="view">
              <SupportPage />
            </AccessGuard>
          }
        />
        <Route
          path="/support/knowledge-base"
          element={
            <AccessGuard featureId="support" permissionModule="support" action="view">
              <SupportPage />
            </AccessGuard>
          }
        />
        <Route
          path="/support/faq"
          element={
            <AccessGuard featureId="support" permissionModule="support" action="view">
              <SupportPage />
            </AccessGuard>
          }
        />

        {/* ========== DOCUMENTS ROUTE ========== */}
        <Route
          path="/documents"
          element={
            <AccessGuard featureId="files" permissionModule="files" action="view">
              <DocumentsPage />
            </AccessGuard>
          }
        />

        {/* Invoice routes using Layout wrapper */}
        <Route element={<Layout />}>
          <Route
            path="/invoice/list"
            element={
              <AccessGuard featureId="finance" permissionModule="invoices" action="view">
                <InvoiceList />
              </AccessGuard>
            }
          />
          <Route
            path="/invoice/create"
            element={
              <AccessGuard featureId="finance" permissionModule="invoices" action="create">
                <CreateInvoice />
              </AccessGuard>
            }
          />
          <Route
            path="/invoice/:id/edit"
            element={
              <AccessGuard featureId="finance" permissionModule="invoices" action="update">
                <CreateInvoice />
              </AccessGuard>
            }
          />
          {/* ✅ NEW: Employee Management Routes */}
          <Route
            path="/employees"
            element={
              <AccessGuard featureId="team" permissionModule="employees" action="view">
                <AllEmployeesPage />
              </AccessGuard>
            }
          />
          <Route
            path="/employees/all"
            element={
              <AccessGuard featureId="team" permissionModule="employees" action="view">
                <AllEmployeesPage />
              </AccessGuard>
            }
          />
          <Route
            path="/employees/departments"
            element={
              <AccessGuard featureId="team" permissionModule="employees" action="view">
                <DepartmentsPage />
              </AccessGuard>
            }
          />
          <Route
            path="/employees/attendance"
            element={
              <AccessGuard featureId="team" permissionModule="employees" action="view">
                <AttendancePage />
              </AccessGuard>
            }
          />
          <Route
            path="/employees/leave-requests"
            element={
              <AccessGuard featureId="team" permissionModule="employees" action="view">
                <LeaveRequestsPage />
              </AccessGuard>
            }
          />
        </Route>

        {/* ========== BUSINESS ROUTES ========== */}
        {/* DRAFT — re-enable next year */}
        {/* <Route path="/services" element={<ServicesPage />} /> */}
        {/* <Route
          path="/bookings"
          element={
            <FeatureGuard featureId="calendar">
              <BookingsPage />
            </FeatureGuard>
          }
        /> */}
        {/* <Route
          path="/booking-pages"
          element={
            <FeatureGuard featureId="calendar">
              <BookingPagesPage />
            </FeatureGuard>
          }
        /> */}
        {/* <Route
          path="/ecommerce"
          element={
            <FeatureGuard featureId="api">
              <EcommercePage />
            </FeatureGuard>
          }
        /> */}

        {/* ========== TEAM / EMPLOYEE ROUTES ========== */}
        {/* Legacy employee page */}



        {/* Other Team Routes */}
        <Route
          path="/users"
          element={
            <AccessGuard featureId="team" permissionModule="users" action="view">
              <UsersPage />
            </AccessGuard>
          }
        />


        {/* ========== COMMUNICATION ROUTES ========== */}
        <Route
          path="/letterbox"
          element={
            <AccessGuard featureId="letterbox" anyOf={EMAIL_ROUTE_PERMISSIONS}>
              <LetterBoxPage />
            </AccessGuard>
          }
        />
        <Route
          path="/filemanager"
          element={
            <AccessGuard featureId="files" permissionModule="files" action="view">
              <FileManagerPage />
            </AccessGuard>
          }
        />
        <Route
          path="/calendar"
          element={
            <AccessGuard featureId="calendar" permissionModule="calendar" action="view">
              <CalendarPage />
            </AccessGuard>
          }
        />
        <Route path="/profile" element={<ProfilePage />} />

        {/* ✅ Chat Route */}
        <Route
          path="/chats"
          element={
            <AccessGuard featureId="chat" permissionModule="chat" action="view">
              <ChatPage />
            </AccessGuard>
          }
        />

        {/* ========== SETTINGS ROUTES ========== */}
        <Route path="/reports" element={<AccessGuard featureId="reports" permissionModule="analytics" action="view"><ReportsPage /></AccessGuard>} />
        <Route path="/settings" element={<AccessGuard anyOf={SETTINGS_ROUTE_PERMISSIONS}><SettingsPage /></AccessGuard>} />
        <Route path="/settings/profile" element={<Navigate to="/profile" replace />} />
        <Route path="/settings/general" element={<AccessGuard anyOf={SETTINGS_ROUTE_PERMISSIONS}><SettingsPage /></AccessGuard>} />
        <Route path="/settings/company" element={<AccessGuard anyOf={SETTINGS_ROUTE_PERMISSIONS}><SettingsPage /></AccessGuard>} />
        <Route path="/settings/billing" element={<AccessGuard anyOf={SETTINGS_ROUTE_PERMISSIONS}><SettingsPage /></AccessGuard>} />
        <Route path="/settings/email" element={<AccessGuard anyOf={SETTINGS_ROUTE_PERMISSIONS}><SettingsPage /></AccessGuard>} />
        <Route path="/settings/security" element={<AccessGuard anyOf={SETTINGS_ROUTE_PERMISSIONS}><SettingsPage /></AccessGuard>} />
        <Route path="/settings/notifications" element={<AccessGuard anyOf={SETTINGS_ROUTE_PERMISSIONS}><SettingsPage /></AccessGuard>} />
        <Route path="/settings/team" element={<AccessGuard anyOf={SETTINGS_ROUTE_PERMISSIONS}><SettingsPage /></AccessGuard>} />
        <Route path="/settings/integrations" element={<AccessGuard anyOf={SETTINGS_ROUTE_PERMISSIONS}><WhatsAppIntegrationPage /></AccessGuard>} />
        <Route path="/settings/integrations/whatsapp" element={<AccessGuard anyOf={SETTINGS_ROUTE_PERMISSIONS}><WhatsAppIntegrationPage /></AccessGuard>} />
        <Route path="/integrations/whatsapp" element={<AccessGuard anyOf={SETTINGS_ROUTE_PERMISSIONS}><WhatsAppIntegrationPage /></AccessGuard>} />
        <Route path="/onboarding" element={<Onboarding />} />

        {/* ========== AI MODULES ========== */}
        <Route
          path="/roof-estimator"
          element={
            <AccessGuard featureId="roofEstimator" permissionModule="roof-estimator" action="view">
              <RoofEstimator />
            </AccessGuard>
          }
        />
        <Route
          path="/roof-estimator/new"
          element={
            <AccessGuard featureId="roofEstimator" permissionModule="roof-estimator" action="create">
              <RoofEstimatorWizard />
            </AccessGuard>
          }
        />
        <Route
          path="/roof-estimator/:id/edit"
          element={
            <AccessGuard featureId="roofEstimator" permissionModule="roof-estimator" action="update">
              <RoofEstimatorWizard />
            </AccessGuard>
          }
        />
        <Route
          path="/roof-estimator/editor"
          element={
            <AccessGuard featureId="roofEstimator" permissionModule="roof-estimator" action="create">
              <RoofEstimatorPolygonEditor />
            </AccessGuard>
          }
        />
        <Route
          path="/construction-estimator"
          element={
            <AccessGuard featureId="roofEstimator" permissionModule="roof-estimator" action="create">
              <ConstructionEstimator />
            </AccessGuard>
          }
        />
        <Route
          path="/construction-estimator/:id"
          element={
            <AccessGuard featureId="roofEstimator" permissionModule="roof-estimator" action="view">
              <ConstructionEstimator />
            </AccessGuard>
          }
        />

        {/* ========== HELP CENTER ========== */}
        <Route path="/help" element={<HelpCenterPage />} />

        {/* ========== INTEGRATIONS ========== */}
        <Route path="/workspace/integrations" element={<WorkspaceIntegrationsPage />} />
        <Route path="/workspace/integrations/stripe" element={<AccessGuard anyOf={["settings.view"]}><StripeIntegrationPage /></AccessGuard>} />

        {/* ========== ANALYTICS ========== */}
        <Route
          path="/analytics"
          element={
            <AccessGuard featureId="analytics" permissionModule="analytics" action="view">
              <AnalyticsPage />
            </AccessGuard>
          }
        />
        <Route
          path="/analytics/sales-permissions"
          element={
            <AccessGuard featureId="analytics" permissionModule="analytics" action="view">
              <SalesPermissionsPage />
            </AccessGuard>
          }
        />

        {/* ========== REPORTS ========== */}
        <Route
          path="/reports"
          element={
            <AccessGuard featureId="reports" permissionModule="analytics" action="view">
              <ReportsPage />
            </AccessGuard>
          }
        />
        <Route
          path="/reports/sales"
          element={
            <AccessGuard featureId="reports" permissionModule="analytics" action="view">
              <ReportsPage />
            </AccessGuard>
          }
        />
        <Route
          path="/reports/revenue"
          element={
            <AccessGuard featureId="reports" permissionModule="analytics" action="view">
              <ReportsPage />
            </AccessGuard>
          }
        />
        <Route
          path="/reports/expenses"
          element={
            <AccessGuard featureId="reports" permissionModule="analytics" action="view">
              <ReportsPage />
            </AccessGuard>
          }
        />
        <Route
          path="/reports/custom"
          element={
            <AccessGuard featureId="reports" permissionModule="analytics" action="view">
              <ReportsPage />
            </AccessGuard>
          }
        />

        {/* ========== ROLES ========== */}
        <Route
          path="/roles"
          element={
            <AccessGuard featureId="team" permissionModule="roles" action="view">
              <RolesPage />
            </AccessGuard>
          }
        />

        {/* ========== 404 CATCH-ALL ========== */}
        <Route path="*" element={<NotFound />} />
        </Routes>
        <InitialRouteReady deferred={STATIC_LANDING_PATHS.has(location.pathname)} />
      </Suspense>
    </SidebarSuppressionContext.Provider>
  );

  return (
    <>
      <PublicRouteMeta />
      <GuidanceRoot enabled={showPersistentSidebar && (demoMode || Boolean(getAccessToken()))} />
      {showPersistentSidebar ? (
        <div className={`${excludedFromRedesign ? "" : "zodo-crm-v2 "}flex min-h-screen overflow-x-clip bg-[#F8FAFC]`}>
          {/* Mobile top navbar */}
          <div className="mobile-navbar md:hidden">
            <button
              onClick={() => setMobileOpen(true)}
              className="p-2 rounded-md hover:bg-[#F1F5F9] text-[#475569] touch-exempt"
              aria-label="Open menu"
              data-guidance="mobile-menu"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="18" x2="21" y2="18" /></svg>
            </button>
            <div className="flex min-w-0 items-center gap-2">
              {companyLogoUrl ? (
                <img src={companyLogoUrl} alt={companyName} className="h-8 w-8 rounded-md object-contain" />
              ) : (
                <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#F0EEFF] text-[11px] font-bold uppercase text-[#6637F4]">
                  {companyName.slice(0, 2).toUpperCase()}
                </div>
              )}
              <span className="max-w-[180px] truncate text-sm font-bold text-[#0F172A] tracking-tight">{companyName}</span>
            </div>
            <div className="flex items-center gap-2">
              <button data-guidance="global-search" onClick={() => setCommandPaletteOpen(true)} className="p-2 rounded-md hover:bg-[#F1F5F9] text-[#475569] touch-exempt" aria-label="Search">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
              </button>
            </div>
          </div>

          <Sidebar
            collapsed={sidebarCollapsed}
            setCollapsed={setSidebarCollapsed}
            forceRender
            mobileOpen={mobileOpen}
            setMobileOpen={setMobileOpen}
          />
          <div
            className={`min-w-0 flex-1 overflow-x-clip main-content md:pt-0 ${
              excludedFromRedesign
                ? (!usesDedicatedReferenceUi ? "zodo-crm-reference-workspace" : "")
                : "zodo-crm-v2"
            }`}
            data-crm-route={crmRoutePath}
            data-testid="crm-reference-workspace"
          >
            <WorkspaceCommandBar
              onOpenSearch={() => setCommandPaletteOpen(true)}
              onCreate={() => void handleCreateShortcut()}
              onSave={() => void handleSaveShortcut()}
              onExport={() => void handleExportShortcut()}
            />
            <div data-guidance="dock-slot" />
            {routesContent}
          </div>
          <MobileBottomNav />
        </div>
      ) : (
        routesContent
      )}
      <GlobalCommandPalette
        open={commandPaletteOpen}
        onOpenChange={setCommandPaletteOpen}
        onCreate={() => void handleCreateShortcut()}
        onExport={() => void handleExportShortcut()}
        onImport={() => void handleImportShortcut()}
        onOpenHelp={handleOpenHelp}
        onOpenAi={handleOpenAiAssistant}
        onToggleSidebar={toggleAppSidebar}
      />
      <SessionTakeoverGuard />
      <GlobalAiFloatingButton />
    </>
  );
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} storageKey={WORKSPACE_THEME_STORAGE_KEY}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
            <WorkspaceBrandingProvider>
              <CopilotContextProvider>
                <WorkspaceThemeSync />
                <NotificationProvider><AppRoutes /></NotificationProvider>
              </CopilotContextProvider>
            </WorkspaceBrandingProvider>
        </BrowserRouter>
      </TooltipProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
