// Workspace-menu counts for the roofing CRM. The roofing backend has no
// aggregate `/nav/badges` endpoint, so the counts come from the same list
// endpoints the old sidebar called. One failing (or forbidden) source leaves
// its badge out instead of failing the rest.
import { getSharedTaskList, type TaskEntity } from "@/features/tasks/services/tasks-service";
import { getNotificationCounts } from "@/features/notifications";
import { getEmails } from "@/features/emails/services/emails-service";
import { getTicketStats } from "@/services/supportTicketsService";
import { getLeaveRequests, getMyLeaveRequests } from "@/features/users/services/users-service";
import { getLeads, type LeadEntity } from "@/features/leads/services/leads-service";
import { getConversations } from "@/features/chat";

export type NavBadgeSource = "tasks" | "leads" | "emails" | "chat" | "support" | "notifications" | "leave";

export interface NavBadges {
  tasksPending?: number;
  leadsRecent?: boolean;
  emailsUnread?: number;
  chatUnread?: number;
  ticketsActive?: number;
  notificationsUnread?: number;
  leavePending?: number;
}

export interface NavBadgeOptions {
  /** Owners/admins with the employees permission count every pending leave request, others only their own. */
  canManageLeave?: boolean;
}

/** Fixed counts shown in the demo workspace (same as the old sidebar). */
export const DEMO_NAV_BADGES: NavBadges = {
  tasksPending: 9,
  emailsUnread: 6,
  notificationsUnread: 4,
  chatUnread: 2,
};

const RECENT_LEAD_WINDOW_MS = 1000 * 60 * 60 * 24 * 3;

function isPendingTask(task: TaskEntity): boolean {
  const status = String(task.status || "").toUpperCase();
  return status !== "DONE" && status !== "COMPLETED" && status !== "CANCELLED";
}

function isRecentLead(lead: LeadEntity): boolean {
  const createdAt = new Date(String(lead.createdAt || ""));
  if (Number.isNaN(createdAt.getTime())) return false;
  return Date.now() - createdAt.getTime() <= RECENT_LEAD_WINDOW_MS;
}

const LOADERS: Record<NavBadgeSource, (options: NavBadgeOptions) => Promise<NavBadges>> = {
  tasks: async () => ({ tasksPending: (await getSharedTaskList()).filter(isPendingTask).length }),
  leads: async () => ({
    leadsRecent: (await getLeads({ limit: 20, sortBy: "createdAt", sortOrder: "desc" })).some(isRecentLead),
  }),
  emails: async () => ({
    emailsUnread: (await getEmails({ folder: "INBOX", limit: 200 })).filter((email) => !email.isRead).length,
  }),
  chat: async () => ({
    chatUnread: (await getConversations()).reduce((total, c) => total + Number(c.unreadCount || 0), 0),
  }),
  support: async () => {
    const stats = await getTicketStats();
    return { ticketsActive: Number(stats.open || 0) + Number(stats.inProgress || 0) + Number(stats.waiting || 0) };
  },
  notifications: async () => ({ notificationsUnread: Number((await getNotificationCounts()).unread || 0) }),
  leave: async ({ canManageLeave }) => ({
    leavePending: (await (canManageLeave ? getLeaveRequests() : getMyLeaveRequests()))
      .filter((request) => request.status === "pending").length,
  }),
};

/** Every requested workspace-menu count, fetched in parallel. */
export async function getNavBadges(sources: NavBadgeSource[], options: NavBadgeOptions = {}): Promise<NavBadges> {
  if (sources.length === 0) return {};
  const results = await Promise.all(
    sources.map((source) => LOADERS[source](options).catch((): NavBadges => ({}))),
  );
  return Object.assign({}, ...results);
}
