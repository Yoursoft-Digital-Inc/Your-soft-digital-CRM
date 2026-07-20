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
  const invoices = [
    { id: "inv-2048", invoiceNumber: "INV-2048", client, total: 5625, amountPaid: 0, amountDue: 5625, status: "SENT", currency: "CAD", dueDate: nowIso(), createdAt: nowIso(), updatedAt: nowIso() },
    { id: "inv-2050", invoiceNumber: "INV-2050", client: { ...client, clientName: "Northview Plaza Management", companyName: "Northview Plaza Management" }, total: 12960, amountPaid: 0, amountDue: 12960, status: "OVERDUE", currency: "CAD", dueDate: nowIso(), createdAt: nowIso(), updatedAt: nowIso() },
  ];
  const employees = [
    { id: "emp-demo", employeeNumber: "DEMO-001", firstName: "Demo", lastName: "Admin", email: "demo@yoursoftdigital.ca", department: "Operations", position: "Admin", isActive: true, status: "ACTIVE", createdAt: nowIso(), user: { id: "demo-user", email: "demo@yoursoftdigital.ca", firstName: "Demo", lastName: "Admin", lastLoginAt: nowIso() }, role: { id: "role-admin", name: "Admin" } },
    { id: "emp-ava", employeeNumber: "DEMO-002", firstName: "Ava", lastName: "Thompson", email: "ava@example.com", department: "Sales", position: "Estimator", isActive: true, status: "ACTIVE", createdAt: nowIso(), user: { id: "ava-user", email: "ava@example.com", firstName: "Ava", lastName: "Thompson", lastLoginAt: nowIso() }, role: { id: "role-estimator", name: "Estimator" } },
  ];
  const permissions = ["leads", "clients", "projects", "invoices", "employees", "roles", "calendar", "tasks", "emails", "analytics", "settings"].flatMap((module) =>
    ["view", "create", "update", "delete"].map((action) => ({ id: `${module}-${action}`, code: `${module}.${action}`, name: `${module} ${action}`, description: null, module, action })),
  );

  if (url.includes("/settings/notifications")) return demoEnvelope({ email: true, push: false, sms: false });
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
  if (url.includes("/emails/mailbox/settings")) return demoEnvelope({ smtp: { host: "smtp.demo.local", port: 587, username: "demo", passwordMasked: "********", encryption: "STARTTLS", senderName: "Demo Admin", senderEmail: "demo@yoursoftdigital.ca", configured: true }, imap: { host: "imap.demo.local", port: 993, username: "demo", passwordMasked: "********", encryption: "SSL/TLS", configured: true }, mailboxAddress: "demo@yoursoftdigital.ca" });
  if (url.includes("/emails/labels")) return demoEnvelope([{ id: "label-1", name: "Storm", color: "#0891B2" }]);
  if (url.includes("/emails")) return demoEnvelope([{ id: "mail-1", subject: "Storm damage photos attached", bodyHtml: "<p>Can your team confirm the back slope?</p>", bodyText: "Can your team confirm the back slope?", fromAddress: "sarah.johnson@example.com", fromName: "Sarah Johnson", toAddresses: [{ email: "demo@yoursoftdigital.ca", name: "Demo Admin" }], status: "RECEIVED", isRead: false, isStarred: false, isImportant: true, folder: "INBOX", hasAttachments: false, createdAt: nowIso(), receivedAt: nowIso() }]);
  if (url.includes("/employees/me")) return demoEnvelope(employees[0]);
  if (url.includes("/employees/departments")) return demoEnvelope([{ id: "dept-sales", name: "Sales" }, { id: "dept-production", name: "Production" }]);
  if (url.includes("/employees") || url.includes("/users")) return demoEnvelope(employees);
  if (url.includes("/permissions/modules")) return demoEnvelope(["leads", "clients", "projects", "invoices", "employees", "roles"]);
  if (url.includes("/permissions")) return demoEnvelope(permissions);
  if (url.includes("/roles")) return demoEnvelope([{ id: "role-admin", name: "Admin", description: "Full workspace access", isSystemRole: true, isDefault: true, employeesCount: 1, createdAt: nowIso(), updatedAt: nowIso(), permissions }]);
  if (url.includes("/calendar")) return demoEnvelope([{ id: "event-1", title: "Johnson Residence roof inspection", startTime: nowIso(), endTime: new Date(Date.now() + 3600000).toISOString(), start: nowIso(), end: new Date(Date.now() + 3600000).toISOString(), location: "Toronto", category: "inspection" }]);
  if (url.includes("/tasks") || url.includes("/kanban")) return demoEnvelope([{ id: "task-1", title: "Call Sarah Johnson about shingle color", status: "TODO", priority: "HIGH", dueDate: nowIso(), createdAt: nowIso(), updatedAt: nowIso(), assignee: employees[0] }]);
  if (url.includes("/leads")) return demoEnvelope([{ id: "lead-sarah", firstName: "Sarah", lastName: "Johnson", propertyAddress: "Toronto", status: "NEW", temperature: "HOT", potentialValue: 18750, serviceType: "Storm damage roof inspection", createdAt: nowIso(), updatedAt: nowIso() }]);
  if (url.includes("/clients") || url.includes("/contacts")) return demoEnvelope([client, { ...client, id: "client-northview", clientName: "Northview Plaza Management", companyName: "Northview Plaza Management" }]);
  if (url.includes("/projects") || url.includes("/jobs")) return demoEnvelope([{ id: "job-johnson", name: "Johnson Residence Roof Replacement", status: "IN_PROGRESS", budget: 18750, client, createdAt: nowIso(), updatedAt: nowIso() }]);
  if (url.includes("/reports/sales-summary")) return demoEnvelope({ totalProjects: 11, completedProjects: 4, cancelledProjects: 0, openProjects: 7, totalRevenue: 84500, winRate: 32, avgDealCycle: 14, avgDealSize: 18750 });
  if (url.includes("/reports/sales-rep-performance")) return demoEnvelope([{ salesRepId: "demo-user", name: "Demo Admin", totalProjects: 11, wonProjects: 4, lostProjects: 1, openProjects: 6, revenue: 84500, pipeline: 54000, winRate: 32, avgDealSize: 18750 }]);
  if (url.includes("/reports/revenue-over-time")) return demoEnvelope([{ period: "Jul 2026", revenue: 84500, count: 11 }]);
  if (url.includes("/reports/sales-reps")) return demoEnvelope([{ id: "demo-user", name: "Demo Admin" }]);
  if (url.includes("/analytics") || url.includes("/reports")) return demoEnvelope([]);
  if (url.includes("/integrations") || url.includes("/settings")) return demoEnvelope({ companyName: "Your Soft Digital Demo Co.", theme: "light" });
  if (url.includes("/chat") || url.includes("/conversations")) return demoEnvelope([]);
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
