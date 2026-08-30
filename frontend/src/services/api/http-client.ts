import axios from "axios";
import type { AxiosAdapter, AxiosResponse, InternalAxiosRequestConfig } from "axios";
import { getAccessToken, clearAuthSession } from "@/features/auth/lib/auth-storage";
import { API_BASE_URL, normalizeApiEndpoint } from "@/services/api";
import { getUserLocalizationSnapshot } from "@/lib/user-localization";
import { BLOCKED_MESSAGE, isDemoPath } from "@/features/demo/DemoContext";

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

const nowIso = () => new Date().toISOString();

function demoEnvelope(data: unknown, extra: Record<string, unknown> = {}) {
  return {
    success: true,
    data,
    pagination: { page: 1, limit: 100, total: Array.isArray(data) ? data.length : 1, totalPages: 1 },
    meta: { page: 1, limit: 100, total: Array.isArray(data) ? data.length : 1, totalPages: 1, totalAmount: 15750 },
    ...extra,
  };
}

function demoReadData(rawUrl: string): unknown {
  const url = rawUrl.toLowerCase();
  const client = { id: "client-sarah", clientName: "Sarah Johnson", companyName: null, primaryEmail: "sarah.johnson@example.com", primaryPhone: "416-555-0141" };
  const leads = [
    { id: "lead-sarah", firstName: "Sarah", lastName: "Johnson", email: "sarah.johnson@example.com", phone: "416-555-0141", propertyAddress: "28 Wellington Street", city: "Toronto", location: "Toronto", status: "NEW", temperature: "HOT", potentialValue: 18750, currency: "CAD", serviceType: "Storm damage roof inspection", urgencyLevel: "HIGH", leadSourceName: "Website", assignedToName: "Demo Admin", leadScore: 92, createdAt: nowIso(), updatedAt: nowIso() },
    { id: "lead-michael", firstName: "Michael", lastName: "Chen", email: "michael.chen@example.com", phone: "905-555-0136", propertyAddress: "114 Lakeshore Road", city: "Mississauga", location: "Mississauga", status: "CONTACTED", temperature: "WARM", potentialValue: 16400, currency: "CAD", serviceType: "Roof replacement quote", urgencyLevel: "MEDIUM", leadSourceName: "Google Ads", assignedToName: "Maya Lee", leadScore: 76, createdAt: nowIso(), updatedAt: nowIso() },
    { id: "lead-priya", firstName: "Priya", lastName: "Patel", email: "priya.patel@example.com", phone: "905-555-0184", propertyAddress: "55 Queen Street East", city: "Brampton", location: "Brampton", status: "QUALIFIED", temperature: "HOT", potentialValue: 2850, currency: "CAD", serviceType: "Leak repair request", urgencyLevel: "URGENT", leadSourceName: "Referral", assignedToName: "Alex Grant", leadScore: 96, createdAt: nowIso(), updatedAt: nowIso() },
    { id: "lead-david", firstName: "David", lastName: "Wilson", email: "david.wilson@example.com", phone: "289-555-0117", companyName: "Wilson Property Group", propertyAddress: "3200 Cornwall Road", city: "Oakville", location: "Oakville", status: "PROPOSAL", temperature: "HOT", potentialValue: 32400, currency: "CAD", serviceType: "Commercial flat roof estimate", urgencyLevel: "HIGH", leadSourceName: "Partner", assignedToName: "Demo Admin", leadScore: 88, createdAt: nowIso(), updatedAt: nowIso() },
  ];
  const invoices = [
    { id: "inv-2048", invoiceNumber: "INV-2048", client, total: 5625, amountPaid: 0, amountDue: 5625, status: "SENT", currency: "CAD", dueDate: nowIso(), createdAt: nowIso(), updatedAt: nowIso() },
    { id: "inv-2050", invoiceNumber: "INV-2050", client: { ...client, clientName: "Northview Plaza Management", companyName: "Northview Plaza Management" }, total: 12960, amountPaid: 0, amountDue: 12960, status: "OVERDUE", currency: "CAD", dueDate: nowIso(), createdAt: nowIso(), updatedAt: nowIso() },
  ];
  const emails = [
    { id: "mail-1", subject: "Storm damage photos attached", bodyHtml: "<p>Can your team confirm the back slope?</p>", bodyText: "Can your team confirm the back slope?", fromAddress: "sarah.johnson@example.com", fromName: "Sarah Johnson", toAddresses: [{ email: "demo@yoursoftdigital.ca", name: "Demo Admin" }], status: "RECEIVED", isRead: false, isStarred: true, isImportant: true, folder: "INBOX", hasAttachments: true, createdAt: nowIso(), receivedAt: nowIso() },
    { id: "mail-2", subject: "Northview Plaza access confirmation", bodyHtml: "<p>The maintenance team will meet your crew at 8:00 AM.</p>", bodyText: "The maintenance team will meet your crew at 8:00 AM.", fromAddress: "facilities@northview.example.com", fromName: "Northview Plaza", toAddresses: [{ email: "demo@yoursoftdigital.ca", name: "Demo Admin" }], status: "RECEIVED", isRead: false, isStarred: false, isImportant: true, folder: "INBOX", hasAttachments: false, createdAt: nowIso(), receivedAt: nowIso() },
    { id: "mail-3", subject: "Shingle colour selection", bodyHtml: "<p>We prefer charcoal architectural shingles.</p>", bodyText: "We prefer charcoal architectural shingles.", fromAddress: "michael.chen@example.com", fromName: "Michael Chen", toAddresses: [{ email: "demo@yoursoftdigital.ca", name: "Demo Admin" }], status: "RECEIVED", isRead: false, isStarred: false, isImportant: false, folder: "INBOX", hasAttachments: false, createdAt: nowIso(), receivedAt: nowIso() },
    { id: "mail-4", subject: "Emergency repair invoice", bodyHtml: "<p>Thank you. The leak repair looks great.</p>", bodyText: "Thank you. The leak repair looks great.", fromAddress: "priya.patel@example.com", fromName: "Priya Patel", toAddresses: [{ email: "demo@yoursoftdigital.ca", name: "Demo Admin" }], status: "RECEIVED", isRead: false, isStarred: false, isImportant: false, folder: "INBOX", hasAttachments: false, createdAt: nowIso(), receivedAt: nowIso() },
    { id: "mail-5", subject: "Commercial inspection scope", bodyHtml: "<p>Please include the west parapet in the report.</p>", bodyText: "Please include the west parapet in the report.", fromAddress: "david.wilson@example.com", fromName: "David Wilson", toAddresses: [{ email: "demo@yoursoftdigital.ca", name: "Demo Admin" }], status: "RECEIVED", isRead: false, isStarred: false, isImportant: true, folder: "INBOX", hasAttachments: true, createdAt: nowIso(), receivedAt: nowIso() },
    { id: "mail-6", subject: "Crew schedule for next week", bodyHtml: "<p>Crew A is available Tuesday through Friday.</p>", bodyText: "Crew A is available Tuesday through Friday.", fromAddress: "maya.lee@example.com", fromName: "Maya Lee", toAddresses: [{ email: "demo@yoursoftdigital.ca", name: "Demo Admin" }], status: "RECEIVED", isRead: false, isStarred: false, isImportant: false, folder: "INBOX", hasAttachments: false, createdAt: nowIso(), receivedAt: nowIso() },
  ];
  const chatMessages = [
    { id: "chat-message-1", roomId: "chat-johnson", senderId: "ava-user", senderName: "Ava Thompson", senderAvatar: null, content: "Johnson inspection photos are uploaded and ready for review.", messageType: "text", attachments: [], isEdited: false, editedAt: null, createdAt: nowIso() },
    { id: "chat-message-2", roomId: "chat-johnson", senderId: "demo-user", senderName: "Demo Admin", senderAvatar: null, content: "Perfect. I will finalize the sample estimate this afternoon.", messageType: "text", attachments: [], isEdited: false, editedAt: null, createdAt: nowIso() },
  ];
  const conversations = [
    { id: "chat-johnson", name: "Johnson Roof Team", isGroup: true, lastMessageAt: nowIso(), lastMessagePreview: chatMessages[1].content, lastMessage: chatMessages[1], unreadCount: 2, isPinned: true, isMuted: false, isArchived: false, participants: [{ id: "participant-ava", employeeId: "emp-ava", userId: "ava-user", name: "Ava Thompson", email: "ava@example.com", avatar: null, phone: null, position: "Estimator", department: "Sales", role: "Estimator", status: "online", lastSeen: nowIso() }], createdAt: nowIso(), updatedAt: nowIso() },
  ];
  const employees = [
    { id: "emp-demo", employeeNumber: "DEMO-001", firstName: "Demo", lastName: "Admin", email: "demo@yoursoftdigital.ca", department: "Operations", position: "Admin", isActive: true, status: "ACTIVE", createdAt: nowIso(), user: { id: "demo-user", email: "demo@yoursoftdigital.ca", firstName: "Demo", lastName: "Admin", lastLoginAt: nowIso() }, role: { id: "role-admin", name: "Admin" } },
    { id: "emp-ava", employeeNumber: "DEMO-002", firstName: "Ava", lastName: "Thompson", email: "ava@example.com", department: "Sales", position: "Estimator", isActive: true, status: "ACTIVE", createdAt: nowIso(), user: { id: "ava-user", email: "ava@example.com", firstName: "Ava", lastName: "Thompson", lastLoginAt: nowIso() }, role: { id: "role-estimator", name: "Estimator" } },
  ];
  const permissions = ["leads", "clients", "projects", "invoices", "employees", "roles", "calendar", "tasks", "emails", "analytics", "settings"].flatMap((module) =>
    ["view", "create", "update", "delete"].map((action) => ({ id: `${module}-${action}`, code: `${module}.${action}`, name: `${module} ${action}`, description: null, module, action })),
  );

  const generalSettings = {
    organizationName: "Your Soft Digital Demo Co.",
    language: "English",
    timezone: "America/Toronto",
    currency: "CAD",
    dateFormat: "YYYY-MM-DD",
    theme: "light",
  };
  const companySettings = {
    companyName: "Your Soft Digital Demo Co.",
    domain: "roofing.zodo.ca",
    email: "demo@yoursoftdigital.ca",
    phone: "+1 (416) 555-0198",
    taxId: "DEMO-HST-001",
    address: "250 Front Street West, Toronto, ON",
    logoUrl: null,
    invoiceSettings: { invoicePrefix: "INV", paymentTermsDays: 14, defaultDepositPercent: 30, gstRate: 13, pstRate: 0, enablePst: false },
  };
  const notificationSettings = {
    emailNotifications: true,
    pushNotifications: true,
    desktopNotifications: false,
    weeklyDigest: true,
    productUpdates: false,
  };
  const securitySettings = {
    enforce2FA: true,
    passwordMinLength: 10,
    sessionTimeoutMinutes: 60,
    ipWhitelist: [],
  };
  const emailSettings = {
    smtp: {
      host: "smtp.demo.local",
      port: 587,
      username: "demo@yoursoftdigital.ca",
      passwordMasked: "********",
      encryption: "STARTTLS",
      senderName: "Demo Admin",
      senderEmail: "demo@yoursoftdigital.ca",
      signature: "Demo Admin\nYour Soft Digital Demo Co.",
      configured: true,
    },
    imap: {
      host: "imap.demo.local",
      port: 993,
      username: "demo@yoursoftdigital.ca",
      passwordMasked: "********",
      encryption: "SSL/TLS",
      configured: true,
    },
    mailboxAddress: "demo@yoursoftdigital.ca",
    templates: [
      { id: "TEAM_INVITE", name: "Team invitation", subject: "You're invited to ZODO CRM", bodyHtml: "<p>Welcome to the team.</p>", bodyText: "Welcome to the team." },
      { id: "WELCOME", name: "Welcome", subject: "Welcome to Your Soft Digital Demo Co.", bodyHtml: "<p>We're ready to help with your roofing project.</p>", bodyText: "We're ready to help with your roofing project." },
      { id: "INVOICE_REMINDER", name: "Invoice reminder", subject: "A friendly invoice reminder", bodyHtml: "<p>Your roofing invoice is ready for review.</p>", bodyText: "Your roofing invoice is ready for review." },
    ],
  };
  const plans = [
    { key: "STARTER", name: "Starter", description: "For small roofing teams", monthlyRate: 49, yearlyRate: 490, features: ["3 users", "Core CRM"], limits: { users: 3, contacts: 1000, storageBytes: 5368709120, apiCalls: 10000 } },
    { key: "PROFESSIONAL", name: "Professional", description: "For growing roofing companies", monthlyRate: 99, yearlyRate: 990, features: ["10 users", "Automation", "AI roof tools"], limits: { users: 10, contacts: 10000, storageBytes: 53687091200, apiCalls: 100000 } },
    { key: "ENTERPRISE", name: "Enterprise", description: "For multi-location operations", monthlyRate: 199, yearlyRate: 1990, features: ["Unlimited users", "Advanced permissions"], limits: { users: null, contacts: null, storageBytes: null, apiCalls: null } },
  ];
  const billingSettings = {
    ...plans[1],
    billingCycle: "MONTHLY",
    status: "ACTIVE",
    currentRate: 99,
    totalPaid: 1188,
    nextBillingDate: new Date(Date.now() + 14 * 86400000).toISOString(),
    subscribedSince: new Date(Date.now() - 180 * 86400000).toISOString(),
    cancelledAt: null,
    availablePlans: plans,
    usage: {
      users: { used: 5, limit: 10, percent: 50, remaining: 5 },
      contacts: { used: 60, limit: 10000, percent: 1, remaining: 9940 },
      storage: { usedBytes: 8589934592, limitBytes: 53687091200, percent: 16, remainingBytes: 45097156608 },
      apiCalls: { used: 3240, limit: 100000, percent: 3, remaining: 96760 },
    },
  };

  if (url.includes("/settings/general")) return demoEnvelope(generalSettings);
  if (url.includes("/settings/company/branding") || url.includes("/settings/company")) return demoEnvelope(companySettings);
  if (url.includes("/settings/invoices")) return demoEnvelope([{ id: "billing-demo-1", label: "Professional plan", amount: 99, status: "PAID", billedAt: nowIso(), dueAt: null }]);
  if (url.includes("/settings/billing")) return demoEnvelope(billingSettings);
  if (url.includes("/settings/email")) return demoEnvelope(emailSettings);
  if (url.includes("/settings/security")) return demoEnvelope(securitySettings);
  if (url.includes("/settings/notifications")) return demoEnvelope(notificationSettings);
  if (url === "/settings" || url.endsWith("/settings")) return demoEnvelope({ general: generalSettings, company: companySettings, email: emailSettings, notifications: notificationSettings, security: securitySettings, updatedAt: nowIso() });
  if (url.includes("/sessions")) return demoEnvelope([{ id: "session-demo", device: "Mac", browser: "Chrome", ip: "127.0.0.1", location: "Toronto, Canada", lastActive: nowIso(), createdAt: nowIso(), current: true }]);
  if (url.includes("/audit-logs")) return demoEnvelope([{ id: "audit-demo", action: "VIEW", module: "settings", description: "Demo workspace settings viewed", createdAt: nowIso(), ipAddress: "127.0.0.1" }]);
  if (url.includes("/notifications/counts")) return demoEnvelope({ total: 4, unread: 4 });
  if (url.includes("/notifications")) return demoEnvelope([{ id: "notif-1", type: "calendar", title: "Johnson inspection due", message: "Sample inspection is scheduled today.", isRead: false, createdAt: nowIso() }]);
  if (url.includes("/invoices")) return demoEnvelope(invoices, { totalAmount: 18585 });
  if (url.includes("/invoice")) return demoEnvelope(invoices);
  if (url.includes("/quotes") || url.includes("/proposals")) return demoEnvelope([{ id: "quote-1001", quoteNumber: "EST-1001", status: "sent", total: 18750, client, recipientName: "Sarah Johnson", validUntil: nowIso(), createdAt: nowIso(), sentAt: nowIso() }]);
  if (url.includes("/payments")) return demoEnvelope([{ id: "pay-1", amount: 2850, paymentMethod: "CREDIT_CARD", paymentDate: nowIso(), createdAt: nowIso(), updatedAt: nowIso(), client, invoice: invoices[0], reference: "DEMO-CARD", notes: "Sample card payment" }]);
  if (url.includes("/roof-estimator/statistics")) return demoEnvelope({ totalEstimates: 3, totalRevenue: 54000, avgRoofArea: 2350, avgConfidence: 92 });
  if (url.includes("/roof-estimator") || url.includes("/estimates")) return demoEnvelope([{ id: "roof-1", address: "Johnson Residence", latitude: 43.6532, longitude: -79.3832, satelliteImageUrl: null, roofAreaSqft: 2350, confidence: 92, processingTimeSec: 3, aiModel: "Demo", pricePerSqft: 7.98, manualAdjustment: 0, totalEstimate: 18750, snowMode: false, notes: "Sample/demo output", clientId: client.id, leadId: "lead-sarah", createdAt: nowIso(), client, status: "COMPLETED", currentStep: 7, wastePercent: 10, finalEstimatePrice: 18750 }]);
  if (url.includes("/wallet")) return demoEnvelope({ balance: 100, currency: "CAD" });
  if (url.includes("/transactions")) return demoEnvelope([]);
  if (url.includes("/inspections")) return demoEnvelope([{ id: "inspection-1", title: "Johnson Residence roof inspection", inspectionType: "Storm damage", inspectionDate: nowIso(), totalEstimate: 18750, status: "SCHEDULED", leadId: "lead-sarah", lead: { firstName: "Sarah", lastName: "Johnson", propertyAddress: "Toronto" } }]);
  if (url.includes("/emails/config-status")) return demoEnvelope({ configured: true, smtpConfigured: true, imapConfigured: true });
  if (url.includes("/emails/mailbox/settings")) return demoEnvelope(emailSettings);
  if (url.includes("/emails/labels")) return demoEnvelope([{ id: "label-1", name: "Storm", color: "#0891B2" }]);
  if (url.includes("/emails")) return demoEnvelope(emails);
  if (url.includes("/employees/me")) return demoEnvelope(employees[0]);
  if (url.includes("/employees/departments")) return demoEnvelope([{ id: "dept-sales", name: "Sales" }, { id: "dept-production", name: "Production" }]);
  if (url.includes("/employees") || url.includes("/users")) return demoEnvelope(employees);
  if (url.includes("/permissions/modules")) return demoEnvelope(["leads", "clients", "projects", "invoices", "employees", "roles"]);
  if (url.includes("/permissions")) return demoEnvelope(permissions);
  if (url.includes("/roles")) return demoEnvelope([{ id: "role-admin", name: "Admin", description: "Full workspace access", isSystemRole: true, isDefault: true, employeesCount: 1, createdAt: nowIso(), updatedAt: nowIso(), permissions }]);
  if (url.includes("/calendar")) return demoEnvelope([{ id: "event-1", title: "Johnson Residence roof inspection", startTime: nowIso(), endTime: new Date(Date.now() + 3600000).toISOString(), start: nowIso(), end: new Date(Date.now() + 3600000).toISOString(), location: "Toronto", category: "inspection" }]);
  if (url.includes("/tasks") || url.includes("/kanban")) return demoEnvelope([{ id: "task-1", title: "Call Sarah Johnson about shingle color", status: "TODO", priority: "HIGH", dueDate: nowIso(), createdAt: nowIso(), updatedAt: nowIso(), assignee: employees[0] }]);
  if (url.includes("/leads")) return demoEnvelope(leads);
  if (url.includes("/clients") || url.includes("/contacts")) return demoEnvelope([client, { ...client, id: "client-northview", clientName: "Northview Plaza Management", companyName: "Northview Plaza Management" }]);
  if (url.includes("/projects") || url.includes("/jobs")) return demoEnvelope([{ id: "job-johnson", name: "Johnson Residence Roof Replacement", status: "IN_PROGRESS", budget: 18750, client, createdAt: nowIso(), updatedAt: nowIso() }]);
  if (url.includes("/reports/sales-summary")) return demoEnvelope({ totalProjects: 11, completedProjects: 4, cancelledProjects: 0, openProjects: 7, totalRevenue: 84500, winRate: 32, avgDealCycle: 14, avgDealSize: 18750 });
  if (url.includes("/reports/sales-rep-performance")) return demoEnvelope([{ salesRepId: "demo-user", name: "Demo Admin", totalProjects: 11, wonProjects: 4, lostProjects: 1, openProjects: 6, revenue: 84500, pipeline: 54000, winRate: 32, avgDealSize: 18750 }]);
  if (url.includes("/reports/revenue-over-time")) return demoEnvelope([{ period: "Jul 2026", revenue: 84500, count: 11 }]);
  if (url.includes("/reports/sales-reps")) return demoEnvelope([{ id: "demo-user", name: "Demo Admin" }]);
  if (url.includes("/analytics") || url.includes("/reports")) return demoEnvelope([]);
  if (url.includes("/integrations")) return demoEnvelope([]);
  if (url.includes("/chat/conversations/") && url.includes("/messages")) return demoEnvelope(chatMessages);
  if (/\/chat\/conversations\/[^/]+$/i.test(url)) return demoEnvelope(conversations[0]);
  if (url.includes("/chat/conversations") || url.includes("/conversations")) return demoEnvelope(conversations);
  if (url.includes("/chat")) return demoEnvelope(conversations);
  return demoEnvelope([]);
}

const demoAdapter: AxiosAdapter = async (config): Promise<AxiosResponse> => ({
  data: demoReadData(String(config.url || "")),
  status: 200,
  statusText: "OK",
  headers: {},
  config,
});

apiClient.interceptors.request.use(
  (config) => {
    if (config.url) {
      config.url = normalizeApiEndpoint(config.url);
    }

    config.headers = config.headers || {};

    const method = String(config.method || "get").toLowerCase();
    if (
      typeof window !== "undefined" &&
      isDemoPath(window.location.pathname) &&
      !["get", "head", "options"].includes(method)
    ) {
      return Promise.reject(new Error(BLOCKED_MESSAGE));
    }

    if (
      typeof window !== "undefined" &&
      isDemoPath(window.location.pathname) &&
      ["get", "head", "options"].includes(method)
    ) {
      (config as InternalAxiosRequestConfig).adapter = demoAdapter;
    }

    const token = getAccessToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    const localization = getUserLocalizationSnapshot();
    config.headers["X-User-Timezone"] = localization.timezone;
    config.headers["X-User-Locale"] = localization.locale;

    return config;
  },
  (error) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const url = typeof error.config?.url === "string" ? error.config.url : "";
    const normalizedUrl = url ? normalizeApiEndpoint(url) : "";
    const skipRedirect401 =
      normalizedUrl === "/auth/login" ||
      normalizedUrl === "/auth/register" ||
      normalizedUrl === "/auth/signup" ||
      normalizedUrl === "/auth/signup/otp/send" ||
      normalizedUrl === "/auth/signup/otp/verify";

    if (error.response?.status === 401 && !skipRedirect401 && !isDemoPath(window.location.pathname)) {
      clearAuthSession();
      if (window.location.pathname !== "/login") {
        window.location.href = "/login";
      }
    }
    return Promise.reject(error);
  }
);

export default apiClient;
