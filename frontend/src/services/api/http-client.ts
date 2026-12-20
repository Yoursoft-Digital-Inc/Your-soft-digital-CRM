import axios, { AxiosHeaders } from "axios";
import { observeGuidanceRequest, observeGuidanceResponse } from "@/features/guidance/events";
import type { AxiosAdapter, AxiosResponse, InternalAxiosRequestConfig } from "axios";
import { ACCESS_DENIED_EVENT, getAccessToken, clearAuthSession, getRefreshToken, updateStoredTokens } from "@/features/auth/lib/auth-storage";
import { API_BASE_URL, normalizeApiEndpoint } from "@/services/api";
import { getUserLocalizationSnapshot } from "@/lib/user-localization";
import { BLOCKED_MESSAGE, isDemoPath, showDemoBlockedToast } from "@/features/demo/demo-safety";
import { toast } from "@/hooks/use-toast";

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

const DEMO_NOW_MS = Date.parse("2026-08-31T14:00:00.000Z");
const nowIso = () => new Date(DEMO_NOW_MS).toISOString();
const demoDate = (offsetMs = 0) => new Date(DEMO_NOW_MS + offsetMs).toISOString();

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
  const client = { id: "client-sarah", clientName: "Sarah Johnson", companyName: null, clientType: "INDIVIDUAL", primaryEmail: "sarah.johnson@example.com", primaryPhone: "416-555-0141", contactName: "Sarah Johnson", city: "Toronto", province: "ON", status: "ACTIVE", totalRevenue: 18750, outstandingBalance: 5625, leadSource: "Website", tags: ["Residential", "Storm"], createdAt: nowIso(), updatedAt: nowIso() };
  const clients = [
    client,
    { id: "client-northview", clientName: "Northview Plaza Management", companyName: "Northview Plaza Management", clientType: "BUSINESS", primaryEmail: "ops@northview.example", primaryPhone: "905-555-0160", contactName: "Elena Brooks", city: "Mississauga", province: "ON", status: "ACTIVE", totalRevenue: 32400, outstandingBalance: 12960, leadSource: "Referral", tags: ["Commercial", "Priority"], createdAt: nowIso(), updatedAt: nowIso() },
    { id: "client-patel", clientName: "Patel Family Homes", companyName: "Patel Family Homes", clientType: "BUSINESS", primaryEmail: "priya.patel@example.com", primaryPhone: "905-555-0184", contactName: "Priya Patel", city: "Brampton", province: "ON", status: "ACTIVE", totalRevenue: 2850, outstandingBalance: 0, leadSource: "Emergency Call", tags: ["Residential", "Paid"], createdAt: nowIso(), updatedAt: nowIso() },
    { id: "client-wilson", clientName: "Wilson Property Group", companyName: "Wilson Property Group", clientType: "BUSINESS", primaryEmail: "david@wilsonproperty.example", primaryPhone: "289-555-0117", contactName: "David Wilson", city: "Oakville", province: "ON", status: "ACTIVE", totalRevenue: 9800, outstandingBalance: 0, leadSource: "Partner", tags: ["Commercial"], createdAt: nowIso(), updatedAt: nowIso() },
  ];
  const leads = [
    { id: "lead-sarah", firstName: "Sarah", lastName: "Johnson", email: "sarah.johnson@example.com", phone: "416-555-0141", propertyAddress: "28 Wellington Street", city: "Toronto", location: "Toronto", status: "NEW", temperature: "HOT", potentialValue: 18750, currency: "CAD", serviceType: "Storm damage roof inspection", urgencyLevel: "HIGH", leadSourceName: "Website", assignedToName: "Demo Admin", leadScore: 92, createdAt: nowIso(), updatedAt: nowIso() },
    { id: "lead-michael", firstName: "Michael", lastName: "Chen", email: "michael.chen@example.com", phone: "905-555-0136", propertyAddress: "114 Lakeshore Road", city: "Mississauga", location: "Mississauga", status: "CONTACTED", temperature: "WARM", potentialValue: 16400, currency: "CAD", serviceType: "Roof replacement quote", urgencyLevel: "MEDIUM", leadSourceName: "Google Ads", assignedToName: "Maya Lee", leadScore: 76, createdAt: nowIso(), updatedAt: nowIso() },
    { id: "lead-priya", firstName: "Priya", lastName: "Patel", email: "priya.patel@example.com", phone: "905-555-0184", propertyAddress: "55 Queen Street East", city: "Brampton", location: "Brampton", status: "QUALIFIED", temperature: "HOT", potentialValue: 2850, currency: "CAD", serviceType: "Leak repair request", urgencyLevel: "URGENT", leadSourceName: "Referral", assignedToName: "Alex Grant", leadScore: 96, createdAt: nowIso(), updatedAt: nowIso() },
    { id: "lead-david", firstName: "David", lastName: "Wilson", email: "david.wilson@example.com", phone: "289-555-0117", companyName: "Wilson Property Group", propertyAddress: "3200 Cornwall Road", city: "Oakville", location: "Oakville", status: "PROPOSAL", temperature: "HOT", potentialValue: 32400, currency: "CAD", serviceType: "Commercial flat roof estimate", urgencyLevel: "HIGH", leadSourceName: "Partner", assignedToName: "Demo Admin", leadScore: 88, createdAt: nowIso(), updatedAt: nowIso() },
  ];
  // Demo reads use the same relation and score shapes as the production DTO.
  const leadRecords = leads.map((lead) => ({
    ...lead,
    fullName: `${lead.firstName} ${lead.lastName}`,
    tags: [],
    leadScore: lead.leadScore / 10,
    leadSource: { id: `source-${lead.leadSourceName.toLowerCase().replace(/\s+/g, "-")}`, name: lead.leadSourceName },
  }));
  const invoices = [
    { id: "inv-2048", invoiceNumber: "INV-2048", title: "Johnson Deposit Invoice", client: clients[0], clientId: clients[0].id, subtotal: 4977.88, tax: 647.12, total: 5625, amountPaid: 0, amountDue: 5625, status: "SENT", currency: "CAD", dueDate: nowIso(), createdAt: nowIso(), updatedAt: nowIso() },
    { id: "inv-2049", invoiceNumber: "INV-2049", title: "Patel Emergency Repair", client: clients[2], clientId: clients[2].id, subtotal: 2522.12, tax: 327.88, total: 2850, amountPaid: 2850, amountDue: 0, status: "PAID", currency: "CAD", dueDate: nowIso(), paidAt: nowIso(), createdAt: nowIso(), updatedAt: nowIso() },
    { id: "inv-2050", invoiceNumber: "INV-2050", title: "Northview Plaza Progress Invoice", client: clients[1], clientId: clients[1].id, subtotal: 11469.03, tax: 1490.97, total: 12960, amountPaid: 0, amountDue: 12960, status: "OVERDUE", currency: "CAD", dueDate: nowIso(), createdAt: nowIso(), updatedAt: nowIso() },
  ];
  const emails = [
    { id: "mail-1", subject: "Storm damage photos attached", bodyHtml: "<p>Can your team confirm the back slope?</p>", bodyText: "Can your team confirm the back slope?", fromAddress: "sarah.johnson@example.com", fromName: "Sarah Johnson", toAddresses: [{ email: "demo@yoursoftdigital.ca", name: "Demo Admin" }], status: "RECEIVED", isRead: false, isStarred: true, isImportant: true, folder: "INBOX", hasAttachments: true, createdAt: nowIso(), receivedAt: nowIso() },
    { id: "mail-2", subject: "Northview Plaza access confirmation", bodyHtml: "<p>The maintenance team will meet your crew at 8:00 AM.</p>", bodyText: "The maintenance team will meet your crew at 8:00 AM.", fromAddress: "facilities@northview.example.com", fromName: "Northview Plaza", toAddresses: [{ email: "demo@yoursoftdigital.ca", name: "Demo Admin" }], status: "RECEIVED", isRead: false, isStarred: false, isImportant: true, folder: "INBOX", hasAttachments: false, createdAt: nowIso(), receivedAt: nowIso() },
    { id: "mail-3", subject: "Shingle colour selection", bodyHtml: "<p>We prefer charcoal architectural shingles.</p>", bodyText: "We prefer charcoal architectural shingles.", fromAddress: "michael.chen@example.com", fromName: "Michael Chen", toAddresses: [{ email: "demo@yoursoftdigital.ca", name: "Demo Admin" }], status: "RECEIVED", isRead: false, isStarred: false, isImportant: false, folder: "INBOX", hasAttachments: false, createdAt: nowIso(), receivedAt: nowIso() },
    { id: "mail-4", subject: "Emergency repair invoice", bodyHtml: "<p>Thank you. The leak repair looks great.</p>", bodyText: "Thank you. The leak repair looks great.", fromAddress: "priya.patel@example.com", fromName: "Priya Patel", toAddresses: [{ email: "demo@yoursoftdigital.ca", name: "Demo Admin" }], status: "RECEIVED", isRead: false, isStarred: false, isImportant: false, folder: "INBOX", hasAttachments: false, createdAt: nowIso(), receivedAt: nowIso() },
    { id: "mail-5", subject: "Commercial inspection scope", bodyHtml: "<p>Please include the west parapet in the report.</p>", bodyText: "Please include the west parapet in the report.", fromAddress: "david.wilson@example.com", fromName: "David Wilson", toAddresses: [{ email: "demo@yoursoftdigital.ca", name: "Demo Admin" }], status: "RECEIVED", isRead: false, isStarred: false, isImportant: true, folder: "INBOX", hasAttachments: true, createdAt: nowIso(), receivedAt: nowIso() },
    { id: "mail-6", subject: "Crew schedule for next week", bodyHtml: "<p>Crew A is available Tuesday through Friday.</p>", bodyText: "Crew A is available Tuesday through Friday.", fromAddress: "maya.lee@example.com", fromName: "Maya Lee", toAddresses: [{ email: "demo@yoursoftdigital.ca", name: "Demo Admin" }], status: "RECEIVED", isRead: false, isStarred: false, isImportant: false, folder: "INBOX", hasAttachments: false, createdAt: nowIso(), receivedAt: nowIso() },
  ];
  const chatMessagesByConversation: Record<string, Array<Record<string, unknown>>> = {
    "chat-johnson": [
      { id: "chat-message-1", roomId: "chat-johnson", senderId: "sarah-user", senderName: "Sarah Johnson", senderAvatar: "/crm-reference/chat/sarah.jpg", content: "Could you include a cost breakdown for the recommended repairs?", messageType: "text", attachments: [], isEdited: false, editedAt: null, createdAt: demoDate(-96 * 60000) },
      { id: "chat-message-2", roomId: "chat-johnson", senderId: "demo-user", senderName: "Demo Admin", senderAvatar: null, content: "Here is the sample cost breakdown. I have included materials, labor, and the disposal allowance.", messageType: "text", attachments: [{ id: "chat-file-1", type: "file", name: "Estimated_Cost_Breakdown.pdf", url: "/crm-reference/chat/Estimated_Cost_Breakdown.pdf", size: "2.4 MB" }], isEdited: false, editedAt: null, createdAt: demoDate(-88 * 60000) },
      { id: "chat-message-3", roomId: "chat-johnson", senderId: "sarah-user", senderName: "Sarah Johnson", senderAvatar: "/crm-reference/chat/sarah.jpg", content: "Thanks! This helps a lot. I will review it with my family and get back to you soon.", messageType: "text", attachments: [], isEdited: false, editedAt: null, createdAt: demoDate(-76 * 60000) },
      { id: "chat-message-4", roomId: "chat-johnson", senderId: "demo-user", senderName: "Demo Admin", senderAvatar: null, content: "Sounds good! I will send the proposal by end of day.", messageType: "text", attachments: [], isEdited: false, editedAt: null, createdAt: demoDate(-18 * 60000) },
      { id: "chat-message-5", roomId: "chat-johnson", senderId: "sarah-user", senderName: "Sarah Johnson", senderAvatar: "/crm-reference/chat/sarah.jpg", content: "The inspection photos look clear. Thank you for the quick turnaround.", messageType: "text", attachments: [
        { id: "chat-image-1", type: "image", name: "Johnson roof front", url: "/crm-reference/chat/roof-1.jpg", size: "1.8 MB" },
        { id: "chat-image-2", type: "image", name: "Johnson roof slope", url: "/crm-reference/chat/roof-2.jpg", size: "1.3 MB" },
        { id: "chat-image-3", type: "image", name: "Johnson residence", url: "/crm-reference/chat/roof-3.jpg", size: "2.1 MB" },
      ], isEdited: false, editedAt: null, createdAt: demoDate(-9 * 60000) },
    ],
    "chat-michael": [{ id: "chat-michael-1", roomId: "chat-michael", senderId: "michael-user", senderName: "Michael Chen", senderAvatar: "/crm-reference/chat/michael.jpg", content: "Thanks for the inspection report. Let us use the charcoal shingle option.", messageType: "text", attachments: [], isEdited: false, editedAt: null, createdAt: demoDate(-34 * 60000) }],
    "chat-priya": [{ id: "chat-priya-1", roomId: "chat-priya", senderId: "priya-user", senderName: "Priya Patel", senderAvatar: "/crm-reference/chat/ava.jpg", content: "Can we schedule the follow-up inspection tomorrow morning?", messageType: "text", attachments: [], isEdited: false, editedAt: null, createdAt: demoDate(-68 * 60000) }],
    "chat-roofing-team": [{ id: "chat-team-1", roomId: "chat-roofing-team", senderId: "ava-user", senderName: "Ava Thompson", senderAvatar: "/crm-reference/chat/ava.jpg", content: "The Johnson inspection photos and measurements are ready.", messageType: "text", attachments: [], isEdited: false, editedAt: null, createdAt: demoDate(-142 * 60000) }],
    "chat-david": [{ id: "chat-david-1", roomId: "chat-david", senderId: "david-user", senderName: "David Wilson", senderAvatar: "/crm-reference/chat/david.jpg", content: "Please check the latest commercial estimate before we send it.", messageType: "text", attachments: [], isEdited: false, editedAt: null, createdAt: demoDate(-86400000) }],
    "chat-ava": [{ id: "chat-ava-1", roomId: "chat-ava", senderId: "ava-user", senderName: "Ava Thompson", senderAvatar: "/crm-reference/chat/ava.jpg", content: "Great work on the project update.", messageType: "text", attachments: [], isEdited: false, editedAt: null, createdAt: demoDate(-93600000) }],
    "chat-support": [{ id: "chat-support-1", roomId: "chat-support", senderId: "support-user", senderName: "Support Team", senderAvatar: null, content: "Ticket #INSP-4215 has been updated.", messageType: "text", attachments: [], isEdited: false, editedAt: null, createdAt: demoDate(-172800000) }],
    "chat-billing": [{ id: "chat-billing-1", roomId: "chat-billing", senderId: "billing-user", senderName: "Billing Department", senderAvatar: null, content: "Your invoice INV-2049 is paid.", messageType: "text", attachments: [], isEdited: false, editedAt: null, createdAt: demoDate(-259200000) }],
  };
  const chatMessages = chatMessagesByConversation["chat-johnson"];
  const participant = (id: string, name: string, email: string, avatar: string | null, position: string, department: string, status: string, phone: string | null = null) => ({
    id: `participant-${id}`,
    employeeId: `emp-${id}`,
    userId: `${id}-user`,
    name,
    email,
    avatar,
    phone,
    position,
    department,
    role: position,
    status,
    lastSeen: nowIso(),
  });
  const conversations = [
    { id: "chat-johnson", name: "Sarah Johnson", isGroup: false, lastMessageAt: nowIso(), lastMessagePreview: String(chatMessages[4].content), lastMessage: chatMessages[4], unreadCount: 2, isPinned: true, isMuted: false, isArchived: false, participants: [participant("sarah", "Sarah Johnson", "sarah.johnson@example.com", "/crm-reference/chat/sarah.jpg", "Homeowner", "Johnson Residence", "online", "+1 (416) 555-0141")], createdAt: nowIso(), updatedAt: nowIso() },
    { id: "chat-michael", name: "Michael Chen", isGroup: false, lastMessageAt: demoDate(-34 * 60000), lastMessagePreview: String(chatMessagesByConversation["chat-michael"][0].content), lastMessage: chatMessagesByConversation["chat-michael"][0], unreadCount: 1, isPinned: false, isMuted: false, isArchived: false, participants: [participant("michael", "Michael Chen", "michael.chen@example.com", "/crm-reference/chat/michael.jpg", "Property Owner", "Chen Properties", "online", "+1 (905) 555-0136")], createdAt: nowIso(), updatedAt: nowIso() },
    { id: "chat-priya", name: "Priya Patel", isGroup: false, lastMessageAt: demoDate(-68 * 60000), lastMessagePreview: String(chatMessagesByConversation["chat-priya"][0].content), lastMessage: chatMessagesByConversation["chat-priya"][0], unreadCount: 0, isPinned: false, isMuted: false, isArchived: false, participants: [participant("priya", "Priya Patel", "priya.patel@example.com", "/crm-reference/chat/ava.jpg", "Property Manager", "Patel Family Homes", "away", "+1 (905) 555-0184")], createdAt: nowIso(), updatedAt: nowIso() },
    { id: "chat-roofing-team", name: "Roofing Team Group", isGroup: true, lastMessageAt: demoDate(-142 * 60000), lastMessagePreview: String(chatMessagesByConversation["chat-roofing-team"][0].content), lastMessage: chatMessagesByConversation["chat-roofing-team"][0], unreadCount: 5, isPinned: false, isMuted: false, isArchived: false, participants: [participant("ava", "Ava Thompson", "ava@example.com", "/crm-reference/chat/ava.jpg", "Estimator", "Sales", "online"), participant("marcus", "Marcus Reed", "marcus@example.com", null, "Crew Lead", "Production", "online")], createdAt: nowIso(), updatedAt: nowIso() },
    { id: "chat-david", name: "David Wilson", isGroup: false, lastMessageAt: demoDate(-86400000), lastMessagePreview: String(chatMessagesByConversation["chat-david"][0].content), lastMessage: chatMessagesByConversation["chat-david"][0], unreadCount: 1, isPinned: false, isMuted: false, isArchived: false, participants: [participant("david", "David Wilson", "david.wilson@example.com", "/crm-reference/chat/david.jpg", "Director", "Wilson Property Group", "offline", "+1 (289) 555-0117")], createdAt: nowIso(), updatedAt: nowIso() },
    { id: "chat-ava", name: "Ava Thompson", isGroup: false, lastMessageAt: demoDate(-93600000), lastMessagePreview: String(chatMessagesByConversation["chat-ava"][0].content), lastMessage: chatMessagesByConversation["chat-ava"][0], unreadCount: 0, isPinned: false, isMuted: false, isArchived: false, participants: [participant("ava", "Ava Thompson", "ava@example.com", "/crm-reference/chat/ava.jpg", "Estimator", "Sales", "online")], createdAt: nowIso(), updatedAt: nowIso() },
    { id: "chat-support", name: "Support Team", isGroup: true, lastMessageAt: demoDate(-172800000), lastMessagePreview: String(chatMessagesByConversation["chat-support"][0].content), lastMessage: chatMessagesByConversation["chat-support"][0], unreadCount: 0, isPinned: false, isMuted: false, isArchived: false, participants: [participant("support", "Support Team", "support@zodo.ca", null, "Customer Support", "ZODO", "online")], createdAt: nowIso(), updatedAt: nowIso() },
    { id: "chat-billing", name: "Billing Department", isGroup: true, lastMessageAt: demoDate(-259200000), lastMessagePreview: String(chatMessagesByConversation["chat-billing"][0].content), lastMessage: chatMessagesByConversation["chat-billing"][0], unreadCount: 0, isPinned: false, isMuted: false, isArchived: false, participants: [participant("billing", "Billing Department", "billing@zodo.ca", null, "Billing", "Finance", "online")], createdAt: nowIso(), updatedAt: nowIso() },
  ];
  const employees = [
    { id: "emp-demo", employeeNumber: "DEMO-001", firstName: "Demo", lastName: "Admin", email: "demo@yoursoftdigital.ca", department: "Operations", position: "Admin", isActive: true, status: "ACTIVE", createdAt: nowIso(), user: { id: "demo-user", email: "demo@yoursoftdigital.ca", firstName: "Demo", lastName: "Admin", profileImage: "/crm-reference/chat/david.jpg", lastLoginAt: nowIso() }, role: { id: "role-admin", name: "Admin" } },
    { id: "emp-ava", employeeNumber: "DEMO-002", firstName: "Ava", lastName: "Thompson", email: "ava@example.com", department: "Sales", position: "Estimator", isActive: true, status: "ACTIVE", createdAt: nowIso(), user: { id: "ava-user", email: "ava@example.com", firstName: "Ava", lastName: "Thompson", profileImage: "/crm-reference/chat/ava.jpg", lastLoginAt: nowIso() }, role: { id: "role-estimator", name: "Estimator" } },
    { id: "emp-marcus", employeeNumber: "DEMO-003", firstName: "Marcus", lastName: "Reed", email: "marcus@example.com", department: "Production", position: "Crew Lead", isActive: true, status: "ACTIVE", createdAt: nowIso(), user: { id: "marcus-user", email: "marcus@example.com", firstName: "Marcus", lastName: "Reed", profileImage: "/crm-reference/chat/michael.jpg", lastLoginAt: nowIso() }, role: { id: "role-crew", name: "Crew Lead" } },
    { id: "emp-lena", employeeNumber: "DEMO-004", firstName: "Lena", lastName: "Ortiz", email: "lena@example.com", department: "Operations", position: "Office Admin", isActive: true, status: "ACTIVE", createdAt: nowIso(), user: { id: "lena-user", email: "lena@example.com", firstName: "Lena", lastName: "Ortiz", profileImage: "/crm-reference/chat/sarah.jpg", lastLoginAt: nowIso() }, role: { id: "role-admin", name: "Admin" } },
    { id: "emp-noah", employeeNumber: "DEMO-005", firstName: "Noah", lastName: "Brooks", email: "noah@example.com", department: "Production", position: "Installer", isActive: true, status: "ACTIVE", createdAt: nowIso(), user: { id: "noah-user", email: "noah@example.com", firstName: "Noah", lastName: "Brooks", profileImage: "/crm-reference/chat/noah.png", lastLoginAt: nowIso() }, role: { id: "role-crew", name: "Crew" } },
  ];
  const departments = [
    { id: "dept-operations", name: "Operations", code: "OPS", description: "Office, scheduling, and customer operations", headId: "emp-demo", headName: "Demo Admin", headAvatar: null, employeeCount: 2, budget: 620000, color: "#6C5CE7", createdAt: nowIso(), isActive: true },
    { id: "dept-sales", name: "Sales", code: "SAL", description: "Roofing sales and estimating", headId: "emp-ava", headName: "Ava Thompson", headAvatar: null, employeeCount: 1, budget: 480000, color: "#3F8CF3", createdAt: nowIso(), isActive: true },
    { id: "dept-production", name: "Production", code: "PRD", description: "Crews, materials, and field delivery", headId: "emp-marcus", headName: "Marcus Reed", headAvatar: null, employeeCount: 2, budget: 840000, color: "#28C76F", createdAt: nowIso(), isActive: true },
    { id: "dept-finance", name: "Finance", code: "FIN", description: "Billing, payments, and reporting", headId: "emp-lena", headName: "Lena Ortiz", headAvatar: null, employeeCount: 0, budget: 210000, color: "#F5A623", createdAt: nowIso(), isActive: true },
    { id: "dept-success", name: "Customer Success", code: "CS", description: "Customer communication and follow-up", headId: "emp-noah", headName: "Noah Brooks", headAvatar: null, employeeCount: 0, budget: 180000, color: "#EC4899", createdAt: nowIso(), isActive: true },
    { id: "dept-admin", name: "Administration", code: "ADM", description: "Workspace and people administration", headId: null, headName: "", headAvatar: null, employeeCount: 0, budget: 120000, color: "#8A8AA8", createdAt: nowIso(), isActive: true },
  ];
  const attendanceRecords = employees.map((employee, index) => ({
    id: `attendance-${index + 1}`,
    employeeId: employee.id,
    employeeName: `${employee.user.firstName} ${employee.user.lastName}`,
    employeeAvatar: null,
    date: nowIso(),
    checkIn: demoDate((index * 7 - 300) * 60000),
    checkOut: index === 4 ? undefined : demoDate((index * 7 + 180) * 60000),
    status: index === 3 ? "late" : "present",
    workHours: index === 4 ? 4.1 : 8,
    workMinutes: index === 4 ? 246 : 480,
    overtime: index === 2 ? 0.5 : 0,
    overtimeMinutes: index === 2 ? 30 : 0,
    notes: index === 3 ? "Delayed by a supplier pickup" : null,
    location: index === 1 ? "Remote" : "Toronto Office",
    isRemote: index === 1,
    breakMinutes: 30,
    clockInLat: 43.6532,
    clockInLng: -79.3832,
    clockOutLat: 43.6532,
    clockOutLng: -79.3832,
    clockInAccuracy: 12,
    clockOutAccuracy: 15,
    clockInCapturedAt: demoDate((index * 7 - 300) * 60000),
    clockOutCapturedAt: index === 4 ? null : demoDate((index * 7 + 180) * 60000),
    lastSeenLat: 43.6532,
    lastSeenLng: -79.3832,
    lastSeenAccuracy: 14,
    lastSeenAt: nowIso(),
  }));
  const attendanceSummary = { totalEmployees: 5, presentCount: 4, absentCount: 0, lateCount: 1, halfDayCount: 0, onLeaveCount: 0, totalWorkingDays: 22, averageCheckIn: "09:05", averageWorkHours: 7.6, overtimeHours: 0.5 };
  const leaveRequests = [
    { id: "leave-1", employeeId: "emp-ava", employeeName: "Ava Thompson", employeeAvatar: null, employeePosition: "Estimator", departmentName: "Sales", leaveType: "annual", startDate: demoDate(8 * 86400000), endDate: demoDate(10 * 86400000), totalDays: 3, reason: "Family trip", status: "approved", appliedAt: demoDate(-7 * 86400000), approvedBy: "Demo Admin", approvedAt: demoDate(-6 * 86400000) },
    { id: "leave-2", employeeId: "emp-marcus", employeeName: "Marcus Reed", employeeAvatar: null, employeePosition: "Crew Lead", departmentName: "Production", leaveType: "personal", startDate: demoDate(14 * 86400000), endDate: demoDate(14 * 86400000), totalDays: 1, reason: "Personal appointment", status: "pending", appliedAt: demoDate(-2 * 86400000) },
    { id: "leave-3", employeeId: "emp-lena", employeeName: "Lena Ortiz", employeeAvatar: null, employeePosition: "Office Admin", departmentName: "Operations", leaveType: "sick", startDate: demoDate(-12 * 86400000), endDate: demoDate(-11 * 86400000), totalDays: 2, reason: "Medical recovery", status: "rejected", appliedAt: demoDate(-16 * 86400000), rejectionReason: "Dates overlap payroll close" },
  ];
  const permissions = ["leads", "clients", "projects", "invoices", "employees", "roles", "calendar", "tasks", "emails", "analytics", "settings"].flatMap((module) =>
    ["view", "create", "update", "delete"].map((action) => ({ id: `${module}-${action}`, code: `${module}.${action}`, name: `${module} ${action}`, description: null, module, action })),
  );
  const leadSources = [
    { id: "source-cold-call", name: "Cold Call", slug: "cold-call", description: "Outbound homeowner and property manager calls", sourceType: "COLD_CALL", category: "MANUAL", color: "#6366F1", integrationStatus: "CONNECTED", status: "ACTIVE", totalLeads: 1, convertedLeads: 0, totalRevenue: 0, costPerLead: 0, lastLeadAt: nowIso(), autoAssign: true, sendWelcomeEmail: false, createFollowupTask: true, createdAt: nowIso() },
    { id: "source-email", name: "Email Campaign", slug: "email-campaign", description: "Seasonal roofing email campaign", sourceType: "EMAIL_CAMPAIGN", category: "DIGITAL", color: "#EC4899", integrationStatus: "CONNECTED", status: "ACTIVE", totalLeads: 0, convertedLeads: 0, totalRevenue: 0, costPerLead: 0, lastLeadAt: null, autoAssign: true, sendWelcomeEmail: true, createFollowupTask: true, createdAt: nowIso() },
    { id: "source-google", name: "Google Ads", slug: "google-ads", description: "Roof replacement and emergency repair ads", sourceType: "GOOGLE_ADS", category: "DIGITAL", color: "#4285F4", integrationStatus: "CONNECTED", status: "ACTIVE", totalLeads: 1, convertedLeads: 0, totalRevenue: 0, costPerLead: 84, lastLeadAt: nowIso(), autoAssign: true, sendWelcomeEmail: true, createFollowupTask: true, createdAt: nowIso() },
    { id: "source-referral", name: "Referral", slug: "referral", description: "Customer and trade partner referrals", sourceType: "REFERRAL", category: "MANUAL", color: "#10B981", integrationStatus: "CONNECTED", status: "ACTIVE", totalLeads: 1, convertedLeads: 1, totalRevenue: 30000, costPerLead: 0, lastLeadAt: nowIso(), autoAssign: true, sendWelcomeEmail: true, createFollowupTask: true, createdAt: nowIso() },
    { id: "source-social", name: "Social Media", slug: "social-media", description: "Organic social inquiries", sourceType: "SOCIAL_MEDIA", category: "DIGITAL", color: "#3B82F6", integrationStatus: "CONNECTED", status: "ACTIVE", totalLeads: 0, convertedLeads: 0, totalRevenue: 0, costPerLead: 0, lastLeadAt: null, autoAssign: false, sendWelcomeEmail: true, createFollowupTask: false, createdAt: nowIso() },
    { id: "source-trade-show", name: "Trade Show", slug: "trade-show", description: "Local property and construction events", sourceType: "TRADE_SHOW", category: "EVENT", color: "#F59E0B", integrationStatus: "CONNECTED", status: "ACTIVE", totalLeads: 0, convertedLeads: 0, totalRevenue: 0, costPerLead: 0, lastLeadAt: null, autoAssign: false, sendWelcomeEmail: true, createFollowupTask: true, createdAt: nowIso() },
    { id: "source-walk-in", name: "Walk In", slug: "walk-in", description: "Direct office inquiries", sourceType: "WALK_IN", category: "MANUAL", color: "#8B5CF6", integrationStatus: "CONNECTED", status: "ACTIVE", totalLeads: 0, convertedLeads: 0, totalRevenue: 0, costPerLead: 0, lastLeadAt: null, autoAssign: false, sendWelcomeEmail: false, createFollowupTask: true, createdAt: nowIso() },
    { id: "source-website", name: "Website", slug: "website", description: "Roofing website request forms", sourceType: "WEBSITE", category: "DIGITAL", color: "#6C5CE7", integrationStatus: "CONNECTED", status: "ACTIVE", totalLeads: 1, convertedLeads: 0, totalRevenue: 0, costPerLead: 0, lastLeadAt: nowIso(), autoAssign: true, sendWelcomeEmail: true, createFollowupTask: true, createdAt: nowIso() },
  ];
  const leadSourceSummary = {
    totalSources: 8,
    activeSources: 8,
    totalLeads: 4,
    totalConverted: 1,
    totalRevenue: 30000,
    avgConversionRate: 25,
  };
  const projects = [
    { id: "job-johnson", projectNumber: "JOB-3101", code: "JOB-3101", name: "Johnson Residence Roof Replacement", description: "Storm-damage replacement with architectural shingles", projectType: "REPLACEMENT", status: "INSPECTION", priority: "HIGH", budget: 18750, estimatedValue: 18750, clientId: clients[0].id, client: clients[0], assignedCrew: "Crew A", startDate: nowIso(), estimatedEndDate: demoDate(3 * 86400000), createdAt: nowIso(), updatedAt: nowIso(), customFields: { address: "28 Wellington Street, Toronto", crewName: "Crew A" }, _count: { tasks: 3, invoices: 1 } },
    { id: "job-northview", projectNumber: "JOB-3102", code: "JOB-3102", name: "Northview Plaza Flat Roof Repair", description: "Commercial membrane and flashing repair", projectType: "COMMERCIAL", status: "ESTIMATE_SENT", priority: "HIGH", budget: 32400, estimatedValue: 32400, clientId: clients[1].id, client: clients[1], assignedCrew: "Commercial Crew", startDate: nowIso(), estimatedEndDate: demoDate(6 * 86400000), createdAt: nowIso(), updatedAt: nowIso(), customFields: { address: "114 Lakeshore Road, Mississauga", crewName: "Commercial Crew" }, _count: { tasks: 2, invoices: 1 } },
    { id: "job-patel", projectNumber: "JOB-3103", code: "JOB-3103", name: "Patel Home Emergency Leak Repair", description: "Emergency leak isolation and shingle repair", projectType: "REPAIR", status: "COMPLETED", priority: "URGENT", budget: 2850, estimatedValue: 2850, clientId: clients[2].id, client: clients[2], assignedCrew: "Emergency Crew", startDate: nowIso(), estimatedEndDate: nowIso(), createdAt: nowIso(), updatedAt: nowIso(), customFields: { address: "55 Queen Street East, Brampton", crewName: "Emergency Crew" }, _count: { tasks: 2, invoices: 1 } },
    { id: "job-wilson", projectNumber: "JOB-3104", code: "JOB-3104", name: "Wilson Commercial Inspection", description: "Commercial flat roof condition assessment", projectType: "INSPECTION", status: "NEW", priority: "HIGH", budget: 9800, estimatedValue: 9800, clientId: clients[3].id, client: clients[3], assignedCrew: "Estimator Team", startDate: nowIso(), estimatedEndDate: demoDate(2 * 86400000), createdAt: nowIso(), updatedAt: nowIso(), customFields: { address: "3200 Cornwall Road, Oakville", crewName: "Estimator Team" }, _count: { tasks: 2, invoices: 0 } },
  ];
  const taskTitles = [
    "Call Sarah Johnson about shingle colour",
    "Assign crew for Johnson inspection",
    "Confirm Northview Plaza roof access",
    "Review Patel emergency repair photos",
    "Send Wilson commercial scope",
    "Order architectural shingles",
    "Book disposal bin for Crew A",
    "Prepare Northview progress invoice",
    "Follow up on Johnson deposit",
  ];
  const tasks = taskTitles.map((title, index) => ({
    id: `task-${index + 1}`,
    title,
    description: "Sample roofing workflow task",
    status: index === 2 ? "IN_PROGRESS" : "TODO",
    priority: index === 3 ? "URGENT" : index < 5 ? "HIGH" : "MEDIUM",
    dueDate: nowIso(),
    startDate: nowIso(),
    category: index < 2 ? "roof_inspection" : index < 5 ? "customer_follow_up" : "materials_delivery",
    tags: ["Demo", index < 5 ? "Customer" : "Operations"],
    isStarred: index === 0 || index === 4,
    isRecurring: false,
    project: projects[index % projects.length],
    assignedTo: employees[index % employees.length],
    createdBy: employees[0],
    attachmentCount: index % 3,
    commentCount: index % 2,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  }));
  const quotes = [
    { id: "quote-1001", quoteNumber: "EST-1001", title: "Johnson Residence Roof Replacement", status: "SENT", subtotal: 16592.92, tax: 2157.08, total: 18750, client: clients[0], clientId: clients[0].id, project: projects[0], recipientName: "Sarah Johnson", validUntil: demoDate(14 * 86400000), createdAt: nowIso(), sentAt: nowIso() },
    { id: "quote-1002", quoteNumber: "EST-1002", title: "Northview Plaza Flat Roof Repair", status: "SENT", subtotal: 28672.57, tax: 3727.43, total: 32400, client: clients[1], clientId: clients[1].id, project: projects[1], recipientName: "Northview Plaza Management", validUntil: demoDate(21 * 86400000), createdAt: nowIso(), sentAt: nowIso() },
    { id: "quote-1003", quoteNumber: "EST-1003", title: "Patel Leak Repair", status: "ACCEPTED", subtotal: 2522.12, tax: 327.88, total: 2850, client: clients[2], clientId: clients[2].id, project: projects[2], recipientName: "Priya Patel", validUntil: demoDate(7 * 86400000), createdAt: nowIso(), sentAt: nowIso(), acceptedAt: nowIso() },
  ];
  const payments = [
    { id: "pay-patel", amount: 2850, status: "COMPLETED", paymentMethod: "CREDIT_CARD", paymentDate: nowIso(), createdAt: nowIso(), updatedAt: nowIso(), client: clients[2], invoice: invoices[1], reference: "DEMO-CARD", notes: "Patel Emergency Repair paid by card" },
    { id: "pay-johnson", amount: 5625, status: "PENDING", paymentMethod: "CARD", paymentDate: demoDate(-86400000), createdAt: nowIso(), updatedAt: nowIso(), client: clients[0], invoice: invoices[0], reference: "DEMO-PENDING-1", notes: "Johnson Deposit pending" },
    { id: "pay-northview", amount: 12960, status: "PENDING", paymentMethod: "BANK_TRANSFER", paymentDate: demoDate(-2 * 86400000), createdAt: nowIso(), updatedAt: nowIso(), client: clients[1], invoice: invoices[2], reference: "DEMO-PENDING-2", notes: "Northview progress payment pending" },
  ];
  const inspections = projects.map((project, index) => ({
    id: `inspection-${index + 1}`,
    inspectionNumber: `INSP-${4100 + index}`,
    title: `${project.name} inspection`,
    inspectionType: index === 0 ? "Storm damage" : index === 1 ? "Commercial flat roof" : index === 2 ? "Leak assessment" : "Condition report",
    inspectionDate: demoDate(index * 86400000),
    totalEstimate: Number(project.budget),
    status: index === 2 ? "COMPLETED" : index === 3 ? "IN_REVIEW" : "SCHEDULED",
    projectId: project.id,
    project,
    clientId: project.clientId,
    client: project.client,
    leadId: leadRecords[index]?.id,
    lead: leadRecords[index],
    createdAt: nowIso(),
    updatedAt: nowIso(),
  }));
  const demoFolders = [
    { id: "folder-projects", name: "Project Documents", isShared: true, isStarred: true, parentId: null, parent: null, filesCount: 3, childrenCount: 0, createdAt: nowIso(), updatedAt: nowIso(), deletedAt: null },
    { id: "folder-clients", name: "Client Deliverables", isShared: true, isStarred: false, parentId: null, parent: null, filesCount: 2, childrenCount: 0, createdAt: nowIso(), updatedAt: nowIso(), deletedAt: null },
    { id: "folder-marketing", name: "Marketing Materials", isShared: false, isStarred: false, parentId: null, parent: null, filesCount: 1, childrenCount: 0, createdAt: nowIso(), updatedAt: nowIso(), deletedAt: null },
    { id: "folder-design", name: "Design Assets", isShared: false, isStarred: true, parentId: null, parent: null, filesCount: 2, childrenCount: 0, createdAt: nowIso(), updatedAt: nowIso(), deletedAt: null },
    { id: "folder-inspections", name: "Inspection Reports", isShared: true, isStarred: false, parentId: null, parent: null, filesCount: 2, childrenCount: 0, createdAt: nowIso(), updatedAt: nowIso(), deletedAt: null },
  ];
  const fileNames = [
    ["Johnson-storm-photos.zip", "application/zip", "zip", "folder-projects", 2908160],
    ["Johnson-roof-estimate.pdf", "application/pdf", "pdf", "folder-projects", 483328],
    ["Johnson-measurement-report.pdf", "application/pdf", "pdf", "folder-projects", 712704],
    ["Northview-scope.pdf", "application/pdf", "pdf", "folder-clients", 524288],
    ["Patel-paid-invoice.pdf", "application/pdf", "pdf", "folder-clients", 286720],
    ["Roofing-service-brochure.pdf", "application/pdf", "pdf", "folder-marketing", 1048576],
    ["ZODO-job-board.png", "image/png", "png", "folder-design", 786432],
    ["Roof-colour-palette.jpg", "image/jpeg", "jpg", "folder-design", 655360],
    ["Wilson-inspection-draft.pdf", "application/pdf", "pdf", "folder-inspections", 458752],
    ["Northview-site-photos.zip", "application/zip", "zip", "folder-inspections", 3145728],
  ] as const;
  const demoFiles = fileNames.map(([name, mimeType, extension, folderId, size], index) => ({
    id: `file-${index + 1}`,
    name,
    originalName: name,
    mimeType,
    size,
    path: `/demo/${name}`,
    extension,
    folderId,
    folder: demoFolders.find((folder) => folder.id === folderId) || null,
    isShared: index < 4,
    isStarred: index === 1 || index === 6,
    shareLink: null,
    shareExpiresAt: null,
    checksum: `demo-checksum-${index + 1}`,
    tags: [{ id: "tag-demo", name: "Sample", color: "#6C5CE7" }],
    createdAt: nowIso(),
    updatedAt: nowIso(),
    deletedAt: null,
  }));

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
    notificationSound: true,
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
    nextBillingDate: demoDate(14 * 86400000),
    subscribedSince: demoDate(-180 * 86400000),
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
  if (url.includes("/notifications")) return demoEnvelope([
    { id: "notif-1", type: "calendar", title: "Johnson inspection due", message: "Sample inspection is scheduled today.", isRead: false, createdAt: nowIso() },
    { id: "notif-2", type: "invoice", title: "Northview invoice is overdue", message: "INV-2050 is ready for a sample follow-up.", isRead: false, createdAt: nowIso() },
    { id: "notif-3", type: "lead", title: "New storm lead assigned", message: "Sarah Johnson was assigned to Demo Admin.", isRead: false, createdAt: nowIso() },
    { id: "notif-4", type: "inspection", title: "Wilson report needs review", message: "The commercial inspection draft is available.", isRead: false, createdAt: nowIso() },
  ]);
  if (url.includes("/lead-sources/stats/summary")) return demoEnvelope(leadSourceSummary);
  if (url.includes("/lead-sources/statistics")) return demoEnvelope(leadSources);
  if (url.includes("/lead-sources")) return demoEnvelope(leadSources);
  if (url.includes("/invoices")) return demoEnvelope(invoices, { totalAmount: 18585 });
  if (url.includes("/invoice")) return demoEnvelope(invoices);
  if (url.includes("/quotes") || url.includes("/proposals")) return demoEnvelope(quotes);
  if (url.includes("/payments")) return demoEnvelope(payments, { meta: { page: 1, limit: 20, total: payments.length, totalPages: 1, totalAmount: 21435 } });
  if (url.includes("/roof-estimator/statistics")) return demoEnvelope({ totalEstimates: 3, totalRevenue: 54000, avgRoofArea: 2350, avgConfidence: 92 });
  if (url.includes("/roof-estimator") || url.includes("/estimates")) return demoEnvelope([{ id: "roof-1", address: "Johnson Residence", latitude: 43.6532, longitude: -79.3832, satelliteImageUrl: null, roofAreaSqft: 2350, confidence: 92, processingTimeSec: 3, aiModel: "Demo", pricePerSqft: 7.98, manualAdjustment: 0, totalEstimate: 18750, snowMode: false, notes: "Sample/demo output", clientId: client.id, leadId: "lead-sarah", createdAt: nowIso(), client, status: "COMPLETED", currentStep: 7, wastePercent: 10, finalEstimatePrice: 18750 }]);
  if (url.includes("/wallet")) return demoEnvelope({ balance: 100, currency: "CAD" });
  if (url.includes("/transactions")) return demoEnvelope([]);
  if (url.includes("/inspections")) return demoEnvelope(inspections);
  if (url.includes("/files/storage")) return demoEnvelope({
    totalUsed: demoFiles.reduce((total, file) => total + file.size, 0),
    totalLimit: 10 * 1024 * 1024 * 1024,
    fileCount: demoFiles.length,
    breakdown: {
      documents: demoFiles.filter((file) => file.mimeType === "application/pdf").reduce((total, file) => total + file.size, 0),
      images: demoFiles.filter((file) => file.mimeType.startsWith("image/")).reduce((total, file) => total + file.size, 0),
      videos: 0,
      audio: 0,
      other: demoFiles.filter((file) => !file.mimeType.startsWith("image/") && file.mimeType !== "application/pdf").reduce((total, file) => total + file.size, 0),
    },
  });
  if (url.includes("/files/recent")) return demoEnvelope(demoFiles.slice(0, 6));
  if (url.includes("/files/starred")) return demoEnvelope(demoFiles.filter((file) => file.isStarred));
  if (url.includes("/files/trash")) return demoEnvelope([]);
  if (url.includes("/files")) return demoEnvelope(demoFiles);
  if (url.includes("/folders/tree")) return demoEnvelope(demoFolders);
  if (url.includes("/folders/trash")) return demoEnvelope([]);
  if (url.includes("/folders")) return demoEnvelope(demoFolders);
  if (url.includes("/emails/config-status")) return demoEnvelope({ configured: true, smtpConfigured: true, imapConfigured: true });
  if (url.includes("/emails/mailbox/settings")) return demoEnvelope(emailSettings);
  if (url.includes("/emails/labels")) return demoEnvelope([{ id: "label-1", name: "Storm", color: "#6c5ce7" }]);
  if (url.includes("/emails")) return demoEnvelope(emails);
  if (url.includes("/employees/attendance/summary")) return demoEnvelope(attendanceSummary);
  if (url.includes("/employees/attendance/current")) return demoEnvelope({ isCheckedIn: true, isOnBreak: false, breakMinutes: 30, activeEntry: attendanceRecords[4] });
  if (url.includes("/employees/attendance")) return demoEnvelope(attendanceRecords);
  if (url.includes("/employees/leave-requests")) return demoEnvelope(leaveRequests);
  if (url.includes("/employees/me")) return demoEnvelope(employees[0]);
  if (url.includes("/employees/departments")) return demoEnvelope(departments);
  if (url.includes("/employees") || url.includes("/users")) return demoEnvelope(employees);
  if (url.includes("/permissions/modules")) return demoEnvelope(["leads", "clients", "projects", "invoices", "employees", "roles"]);
  if (url.includes("/permissions")) return demoEnvelope(permissions);
  if (url.includes("/roles")) return demoEnvelope([
    { id: "role-admin", name: "Admin", description: "Full workspace access", isSystemRole: true, isDefault: true, employeesCount: 2, createdAt: nowIso(), updatedAt: nowIso(), permissions },
    { id: "role-estimator", name: "Estimator", description: "Leads, estimates, and inspections", isSystemRole: false, isDefault: false, employeesCount: 1, createdAt: nowIso(), updatedAt: nowIso(), permissions: permissions.filter((item) => ["leads", "clients", "projects"].includes(item.module)) },
    { id: "role-crew", name: "Crew", description: "Jobs, files, tasks, and inspections", isSystemRole: false, isDefault: false, employeesCount: 2, createdAt: nowIso(), updatedAt: nowIso(), permissions: permissions.filter((item) => ["projects", "tasks"].includes(item.module)) },
  ]);
  if (url.includes("/calendar")) return demoEnvelope([
    { id: "event-johnson", title: "Johnson Residence roof inspection", startTime: nowIso(), endTime: demoDate(3600000), start: nowIso(), end: demoDate(3600000), location: "Toronto", category: "client", priority: "HIGH", client: clients[0] },
    { id: "event-northview", title: "Northview Plaza site review", startTime: demoDate(86400000), endTime: demoDate(90000000), start: demoDate(86400000), end: demoDate(90000000), location: "Mississauga", category: "inspection", priority: "MEDIUM", client: clients[1] },
    { id: "event-wilson", title: "Wilson commercial intake call", startTime: demoDate(172800000), endTime: demoDate(176400000), start: demoDate(172800000), end: demoDate(176400000), location: "Oakville", category: "meeting", priority: "HIGH", client: clients[3] },
  ]);
  if (url.includes("/tasks") || url.includes("/kanban")) return demoEnvelope(tasks);
  if (url.includes("/leads")) {
    const leadId = url.match(/\/leads\/([^/?]+)(?:\?|$)/)?.[1];
    const lead = leadRecords.find((record) => record.id === leadId);
    return demoEnvelope(lead || leadRecords);
  }
  if (url.includes("/clients") || url.includes("/contacts")) return demoEnvelope(clients);
  if (url.includes("/projects/stages")) return demoEnvelope([
    { id: "stage-new", name: "New", slug: "insurance", color: "#3F8CF3", isDefault: true },
    { id: "stage-inspection", name: "Inspection", slug: "inspection", color: "#8A6CF6", isDefault: false },
    { id: "stage-estimate", name: "Estimate Sent", slug: "estimate", color: "#FF9F43", isDefault: false },
    { id: "stage-approved", name: "Approved", slug: "permit", color: "#28C76F", isDefault: false },
    { id: "stage-scheduled", name: "Scheduled", slug: "production", color: "#0EA5E9", isDefault: false },
    { id: "stage-progress", name: "In Progress", slug: "quality-check", color: "#6C5CE7", isDefault: false },
    { id: "stage-completed", name: "Completed", slug: "completed", color: "#22C55E", isDefault: false },
    { id: "stage-invoiced", name: "Invoiced", slug: "invoiced", color: "#697386", isDefault: false },
  ]);
  if (url.includes("/projects") || url.includes("/jobs")) return demoEnvelope(projects);
  if (url.includes("/reports/sales-summary")) return demoEnvelope({ totalProjects: 11, completedProjects: 4, cancelledProjects: 0, openProjects: 7, totalRevenue: 84500, winRate: 32, avgDealCycle: 14, avgDealSize: 18750 });
  if (url.includes("/reports/sales-rep-performance")) return demoEnvelope([{ salesRepId: "demo-user", name: "Demo Admin", totalProjects: 11, wonProjects: 4, lostProjects: 1, openProjects: 6, revenue: 84500, pipeline: 54000, winRate: 32, avgDealSize: 18750 }]);
  if (url.includes("/reports/revenue-over-time")) return demoEnvelope([{ period: "Jul 2026", revenue: 84500, count: 11 }]);
  if (url.includes("/reports/sales-reps")) return demoEnvelope([{ id: "demo-user", name: "Demo Admin" }]);
  if (url.includes("/reports/custom")) {
    const rows = [
      { period: "2026-06-01", area: "Toronto", leadsCreated: 9, jobsCreated: 4, jobsWon: 2, contractValue: 48500, revenue: 31200, outstanding: 8600 },
      { period: "2026-06-01", area: "Mississauga", leadsCreated: 5, jobsCreated: 2, jobsWon: 1, contractValue: 21000, revenue: 12400, outstanding: 3100 },
      { period: "2026-07-01", area: "Toronto", leadsCreated: 11, jobsCreated: 5, jobsWon: 3, contractValue: 61200, revenue: 40900, outstanding: 9800 },
    ];
    const sum = (key: string) => rows.reduce((total, row) => total + Number((row as Record<string, unknown>)[key] || 0), 0);
    return demoEnvelope({ groupBy: "month", area: "city", timeZone: "America/Toronto", from: null, to: null, rows,
      totals: { leadsCreated: sum("leadsCreated"), jobsCreated: sum("jobsCreated"), jobsWon: sum("jobsWon"), contractValue: sum("contractValue"), revenue: sum("revenue"), outstanding: sum("outstanding") } });
  }
  if (url.includes("/analytics") || url.includes("/reports")) return demoEnvelope([]);
  if (url.includes("/integrations")) return demoEnvelope([]);
  if (url.includes("/chat/conversations/") && url.includes("/messages")) {
    const conversationId = url.match(/\/chat\/conversations\/([^/?]+)\/messages/i)?.[1] || "chat-johnson";
    return demoEnvelope(chatMessagesByConversation[conversationId] || chatMessages);
  }
  if (/\/chat\/conversations\/[^/]+$/i.test(url)) {
    const conversationId = url.match(/\/chat\/conversations\/([^/?]+)$/i)?.[1] || "chat-johnson";
    return demoEnvelope(conversations.find((conversation) => conversation.id === conversationId) || conversations[0]);
  }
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

    config.headers = config.headers || new AxiosHeaders();

    const method = String(config.method || "get").toLowerCase();
    if (
      typeof window !== "undefined" &&
      isDemoPath(window.location.pathname) &&
      !["get", "head", "options"].includes(method)
    ) {
      window.setTimeout(() => showDemoBlockedToast("Demo action blocked"), 0);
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

    observeGuidanceRequest(config);
    return config;
  },
  (error) => Promise.reject(error)
);

/**
 * The API answers bad input with message "Validation failed" plus the reason per
 * field in details.errors. Most screens only show `message`, so put the field
 * reasons into it (e.g. "Validation failed: potentialValue: Number must be
 * greater than or equal to 0"). details are left untouched.
 */
function surfaceFieldValidationErrors(error: any): void {
  const data = error?.response?.data;
  const fieldErrors = data?.details?.errors;
  if (!data || typeof data.message !== "string" || !/^validation failed$/i.test(data.message.trim())) return;
  if (!fieldErrors || typeof fieldErrors !== "object") return;

  const reasons = Object.entries(fieldErrors as Record<string, unknown>)
    .flatMap(([field, messages]) => (Array.isArray(messages) ? messages : [messages])
      .filter((message): message is string => typeof message === "string" && message.length > 0)
      .map((message) => {
        const name = field.replace(/^(body|query|params)\./, "");
        return name && name !== "general" ? `${name}: ${message}` : message;
      }))
    .slice(0, 3);

  if (reasons.length) data.message = `Validation failed: ${reasons.join("; ")}`;
}

export const PERMISSION_DENIED_DEFAULT_MESSAGE = "You don't have permission to do this.";

/** The message to show for a refused request: the server's reason when it gave one. */
export function permissionDeniedMessage(error: any): string {
  const message = error?.response?.data?.message;
  return typeof message === "string" && message.trim() ? message.trim() : PERMISSION_DENIED_DEFAULT_MESSAGE;
}

/**
 * A refused change (403 on POST/PUT/PATCH/DELETE) always tells the user why,
 * with the server's reason, even where the page only has a generic error toast.
 * Pages can check `error.permissionDeniedShown` to skip their own toast.
 */
function surfacePermissionDenied(error: any): void {
  if (error?.response?.status !== 403) return;
  const method = String(error?.config?.method || "get").toLowerCase();
  if (typeof window !== "undefined") window.dispatchEvent(new Event(ACCESS_DENIED_EVENT));
  if (method === "get" || method === "head" || method === "options") return;
  if (typeof window !== "undefined" && isDemoPath(window.location.pathname)) return;
  toast({ title: "Not allowed", description: permissionDeniedMessage(error), variant: "destructive" });
  error.permissionDeniedShown = true;
}

/** The server's error message, or the fallback. */
export function getApiErrorMessage(error: any, fallback: string): string {
  const message = error?.response?.data?.message;
  return typeof message === "string" && message.trim() ? message.trim() : fallback;
}

export function wasPermissionDeniedShown(error: unknown): boolean {
  return Boolean((error as { permissionDeniedShown?: boolean } | null)?.permissionDeniedShown);
}

/**
 * Access tokens are short-lived; when one expires, swap the refresh token for a
 * new pair once (shared by all requests that failed at the same time) and retry.
 */
let refreshInFlight: Promise<string | null> | null = null;

function refreshAccessToken(): Promise<string | null> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return Promise.resolve(null);
  if (!refreshInFlight) {
    refreshInFlight = axios
      .post(`${API_BASE_URL}/auth/refresh`, { refreshToken }, { timeout: 15000 })
      .then((response) => {
        const tokens = response.data?.data;
        if (!tokens?.accessToken) return null;
        updateStoredTokens(tokens.accessToken, tokens.refreshToken);
        return tokens.accessToken as string;
      })
      .catch(() => null)
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

apiClient.interceptors.response.use(
  (response) => {
    observeGuidanceResponse(response.config, response.status >= 200 && response.status < 300 && response.data?.success !== false);
    return response;
  },
  async (error) => {
    observeGuidanceResponse(error.config, false);
    surfaceFieldValidationErrors(error);
    surfacePermissionDenied(error);
    const url = typeof error.config?.url === "string" ? error.config.url : "";
    const normalizedUrl = url ? normalizeApiEndpoint(url) : "";
    const skipRedirect401 =
      normalizedUrl === "/auth/login" ||
      normalizedUrl === "/auth/register" ||
      normalizedUrl === "/auth/signup" ||
      normalizedUrl === "/auth/signup/otp/send" ||
      normalizedUrl === "/auth/signup/otp/verify" ||
      normalizedUrl === "/sessions/current-status" ||
      normalizedUrl === "/sessions/activity";

    const rejectedToken = error.config?.headers?.Authorization;
    const isCurrentSession = rejectedToken === `Bearer ${getAccessToken()}`;
    if (
      error.response?.status === 401 &&
      !skipRedirect401 &&
      normalizedUrl !== "/auth/refresh" &&
      isCurrentSession &&
      error.config &&
      !error.config._authRetried &&
      !isDemoPath(window.location.pathname)
    ) {
      const newToken = await refreshAccessToken();
      if (newToken) {
        error.config._authRetried = true;
        error.config.headers = error.config.headers || new AxiosHeaders();
        error.config.headers.Authorization = `Bearer ${newToken}`;
        return apiClient.request(error.config);
      }
    }
    if (error.response?.status === 401 && !skipRedirect401 && isCurrentSession && !isDemoPath(window.location.pathname)) {
      clearAuthSession();
      if (window.location.pathname !== "/login") {
        window.location.href = "/login";
      }
    }
    return Promise.reject(error);
  }
);

export default apiClient;
