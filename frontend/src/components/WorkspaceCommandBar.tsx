import { useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { isDemoPath } from "@/features/demo/DemoContext";
import { WorkspaceThemeToggle } from "@/components/WorkspaceThemeToggle";
import { NotificationBell } from "@/components/NotificationBell";
import { useWorkspaceProfile } from "@/components/useWorkspaceProfile";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

interface WorkspaceCommandBarProps {
  onOpenSearch: () => void;
  onCreate: () => void;
  onSave: () => void;
  onExport: () => void;
}

const routeCopy = (pathname: string) => {
  const path = pathname.replace(/^\/demo(?=\/|$)/, "") || "/dashboard";

  if (path === "/dashboard") return { placeholder: "Search jobs, clients, codes...", action: "Create Roofing Job", intent: "create" as const, primaryEvent: "zodo:dashboard-create", priorityEvent: "zodo:dashboard-priority" };
  if (path.startsWith("/leads/pipeline")) return { placeholder: "Search jobs, clients, codes...", action: "Create Roofing Job", intent: "create" as const, primaryEvent: "zodo:pipeline-create-job", priorityEvent: "zodo:pipeline-priority" };
  if (path === "/leads") return { placeholder: "Search leads, clients, companies...", action: "Add Lead", intent: "create" as const, primaryEvent: "zodo:leads-create", priorityEvent: "zodo:leads-priority" };
  if (path.startsWith("/leads/sources")) return { placeholder: "Search lead sources, channels...", action: "Add Lead Source", intent: "create" as const, primaryEvent: "zodo:lead-sources-create" };
  if (path.startsWith("/client-list") || path.startsWith("/contacts") || path.startsWith("/clients")) return { placeholder: "Search clients, contacts, companies...", action: "Add Client", intent: "create" as const };
  if (path.startsWith("/tasks")) return {
    placeholder: "Search tasks, projects, leads...",
    action: "Add Task",
    intent: "create" as const,
    primaryEvent: "zodo:tasks-create",
  };
  if (path.startsWith("/kanban")) return { placeholder: "Search tasks, projects, leads...", action: "Add Task", intent: "create" as const, primaryEvent: "zodo:kanban-create", priorityEvent: "zodo:kanban-priority" };
  if (path.startsWith("/calendar")) return { placeholder: "Search events, clients, jobs...", action: "Add Event", intent: "create" as const, priorityEvent: "zodo:calendar-priority" };
  if (path === "/invoice/create") return {
    placeholder: "",
    action: "",
    intent: "create" as const,
    context: "Create Invoice",
    parent: "Invoices",
    showPriority: false,
    hideSearch: true,
    hideAction: true,
  };
  if (path === "/invoice" || path === "/invoice/list") return {
    placeholder: "Search invoices, clients, or payments...",
    action: "Sync",
    intent: "refresh" as const,
    context: "Invoices",
    showPriority: false,
  };
  if (path.startsWith("/invoice")) return { placeholder: "Search invoices, clients, amounts...", action: "Create Invoice", intent: "create" as const };
  if (path.startsWith("/quotes")) return { placeholder: "Search estimates, clients, jobs...", action: "Create Estimate", intent: "create" as const };
  if (path.startsWith("/payments")) return {
    placeholder: "",
    action: "",
    intent: "create" as const,
    context: "Create Payment",
    parent: "Payments",
    hideSearch: true,
    hideAction: true,
    showPriority: false,
  };
  if (path.startsWith("/employees/departments")) return { placeholder: "Search departments by name, head, or location...", action: "Add Department", intent: "create" as const, primaryEvent: "zodo:departments-create", showPriority: false };
  if (path.startsWith("/employees/attendance")) return { placeholder: "Search attendance records...", action: "Refresh", intent: "refresh" as const, primaryEvent: "zodo:attendance-refresh", showPriority: false };
  if (path.startsWith("/employees/leave-requests")) return {
    placeholder: "Search by employee, reason...",
    action: "Request Leave",
    intent: "create" as const,
    primaryEvent: "zodo:leave-requests-create",
    headline: "Leave Requests",
    subheadline: "Manage and approve employee leave requests",
    showPriority: false,
  };
  if (path.startsWith("/employees")) return { placeholder: "Search employees, teams, departments...", action: "Add Employee", intent: "create" as const, primaryEvent: "zodo:employees-create", showPriority: false };
  if (path.startsWith("/users")) return {
    placeholder: "Search by name, email or role...",
    action: "Add User",
    intent: "create" as const,
    primaryEvent: "zodo:users-create",
    headline: "User Management",
    subheadline: "Manage your team members, roles, departments and access permissions",
    secondaryAction: "Invite Users",
    secondaryEvent: "zodo:users-invite",
    showPriority: false,
  };
  if (path.startsWith("/roles")) return {
    placeholder: "Search by role name or permission...",
    action: "New Role",
    primaryEvent: "zodo:roles-create",
    intent: "create" as const,
    headline: "Roles & Permissions",
    subheadline: "Manage access control and team permissions efficiently",
    secondaryAction: "Export",
    secondaryEvent: "zodo:roles-export",
    showPriority: false,
  };
  if (path.startsWith("/profile")) return { placeholder: "Search or type a command...", action: "", intent: "save" as const, hideAction: true, showPriority: false };
  if (path.startsWith("/settings")) return { placeholder: "Search anything...", action: "Save Changes", intent: "save" as const, showPriority: false };
  if (path.includes("integrations")) return { placeholder: "Search integrations, apps...", action: "Connect App", intent: "create" as const };
  if (path.startsWith("/filemanager")) return {
    placeholder: "Search files and folders...",
    action: "Sync",
    intent: "refresh" as const,
    context: "File Manager",
    showPriority: false,
  };
  if (path === "/inspections/new") return {
    placeholder: "",
    action: "",
    intent: "create" as const,
    context: "Create Inspection Report",
    parent: "Inspections",
    showLauncher: true,
    showPriority: false,
    hideSearch: true,
    hideAction: true,
  };
  if (path.startsWith("/inspections")) return { placeholder: "Search inspections, jobs, clients...", action: "New Inspection", intent: "create" as const };
  if (path.startsWith("/reports")) return {
    placeholder: "Search by rep, deal, or company...",
    action: "Export CSV",
    intent: "export" as const,
    headline: path.includes("/revenue") ? "Revenue Report" : "Sales Performance",
    subheadline: path.includes("/revenue") ? "Revenue trends across completed jobs" : "Real-time insights across your pipeline",
    secondaryAction: "Refresh",
    secondaryEvent: "zodo:reports-refresh",
    showPriority: false,
  };
  if (path.startsWith("/analytics")) return { placeholder: "Search analytics, metrics, teams...", action: "Export Report", intent: "export" as const };
  if (path.startsWith("/chats")) return {
    placeholder: "Search conversations, messages, contacts...",
    action: "New Chat",
    intent: "create" as const,
    primaryEvent: "zodo:chats-new",
    showPriority: false,
  };
  if (path.startsWith("/letterbox")) return { placeholder: "Search emails, contacts, files...", action: "Compose", intent: "create" as const, primaryEvent: "zodo:mail-compose", showPriority: false };
  if (path.startsWith("/notifications")) return {
    placeholder: "",
    action: "Refresh",
    intent: "refresh" as const,
    primaryEvent: "zodo:notifications-refresh",
    secondaryAction: "Preferences",
    secondaryEvent: "zodo:notifications-preferences",
    context: "Notifications",
    hideSearch: true,
    showLauncher: false,
    showPriority: false,
  };
  if (path.startsWith("/help")) return {
    placeholder: "Search help articles...",
    action: "Contact Support",
    intent: "create" as const,
    primaryEvent: "zodo:help-contact",
    headline: "Help Center",
    subheadline: "Everything you need to master ZODO CRM",
    showPriority: false,
  };
  if (path.startsWith("/support")) return {
    placeholder: "",
    action: "New Ticket",
    intent: "create" as const,
    primaryEvent: "zodo:support-new-ticket",
    secondaryAction: "Refresh",
    secondaryEvent: "zodo:support-refresh",
    tertiaryAction: "Live Sync",
    tertiaryEvent: "zodo:support-refresh",
    hideSearch: true,
    showLauncher: false,
    showPriority: false,
  };
  return { placeholder: "Search jobs, clients, codes...", action: "Create Roofing Job", intent: "create" as const };
};

const secondaryIconClass = (action: string) =>
  action === "Export"
    ? "fa-solid fa-download"
    : action === "Refresh"
      ? "fa-solid fa-rotate-right"
      : action === "Preferences"
        ? "fa-solid fa-sliders"
        : "fa-regular fa-envelope";

export function WorkspaceCommandBar({ onOpenSearch, onCreate, onSave, onExport }: WorkspaceCommandBarProps) {
  const location = useLocation();
  const demoMode = isDemoPath(location.pathname);
  const isCalendar = /^\/(?:demo\/)?calendar(?:\/|$)/.test(location.pathname);
  const isDashboard = /^\/(?:demo|dashboard)$/.test(location.pathname);
  const isLeadPriority = /^\/(?:demo\/)?leads(?:\/pipeline)?$/.test(location.pathname);
  const copy = useMemo(() => routeCopy(location.pathname), [location.pathname]);
  const [priority, setPriority] = useState("all");
  const profile = useWorkspaceProfile();
  const prefix = demoMode ? "/demo" : "";
  const hideAction = "hideAction" in copy && copy.hideAction === true;
  const currentDate = new Intl.DateTimeFormat("en-CA", { month: "long", day: "numeric" }).format(new Date());
  const handleAction = "primaryEvent" in copy
    ? () => window.dispatchEvent(new Event(copy.primaryEvent))
    : copy.intent === "save"
      ? onSave
      : copy.intent === "export"
        ? onExport
        : copy.intent === "refresh"
          ? () => window.dispatchEvent(new Event("zodo:workspace-refresh"))
          : onCreate;

  const primaryIconClass =
    copy.intent === "refresh"
      ? "fa-solid fa-rotate-right"
      : copy.action === "Save Changes"
        ? "fa-solid fa-floppy-disk"
        : copy.action === "Contact Support"
          ? "fa-regular fa-comment-dots"
          : "fa-solid fa-plus";

  return (
    <header
      className="top-header al-top-header workspace-command-bar !hidden md:!flex"
      data-testid="workspace-command-bar"
    >
      <button type="button" className="workspace-command-icon" onClick={onOpenSearch} aria-label="Open applications">
        <i className="fa-solid fa-table-cells-large" aria-hidden />
      </button>

      <button data-guidance="global-search" type="button" className="header-search workspace-command-search" onClick={onOpenSearch} aria-label={copy.placeholder || "Search workspace"}>
        <i className="fa-solid fa-magnifying-glass" aria-hidden />
        <span>{copy.placeholder || "Search workspace..."}</span>
        <span className="shortcut">Ctrl + K</span>
      </button>

      <label className="header-priority workspace-command-priority">
          <i className="fa-solid fa-bolt" aria-hidden />
          <select value={priority} onChange={(event) => {
            setPriority(event.target.value);
            if ("priorityEvent" in copy) window.dispatchEvent(new CustomEvent(copy.priorityEvent, { detail: event.target.value }));
          }} aria-label="Priority filter">
            <option value="all">All Priorities</option>
            {isDashboard ? <>
              <option value="at-risk">At Risk</option><option value="delayed">Delayed</option><option value="on-track">On Track</option><option value="completed">Completed</option>
            </> : isLeadPriority ? <>
              <option value="hot">Hot</option><option value="warm">Warm</option><option value="cold">Cold</option>
            </> : <>
              <option value="urgent">Urgent</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option>
            </>}
          </select>
          <i className="fa-solid fa-chevron-down" aria-hidden />
      </label>

      <div className="header-right workspace-command-actions">

      {"secondaryAction" in copy ? (
        <button
          type="button"
          className="workspace-command-secondary"
          aria-label={copy.secondaryAction}
          title={copy.secondaryAction}
          data-shortcut-ignore="true"
          onClick={() => window.dispatchEvent(new Event(copy.secondaryEvent))}
        >
          <i className={secondaryIconClass(copy.secondaryAction)} aria-hidden />
          <span>{copy.secondaryAction}</span>
        </button>
      ) : null}

      {"tertiaryAction" in copy ? (
        <button
          type="button"
          className="workspace-command-secondary workspace-command-live"
          data-shortcut-ignore="true"
          onClick={() => window.dispatchEvent(new Event(copy.tertiaryEvent))}
        >
          <i className="fa-solid fa-rotate-right" aria-hidden />
          <span>{copy.tertiaryAction}</span>
        </button>
      ) : null}

      {isCalendar ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" className="header-create-btn workspace-command-create" aria-label="Add calendar item" data-shortcut-ignore="true">
              <i className="fa-solid fa-plus" aria-hidden /><span>Add Event</span><i className="fa-solid fa-chevron-down" aria-hidden />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-[var(--radix-dropdown-menu-trigger-width)]">
            <DropdownMenuItem onClick={() => window.dispatchEvent(new CustomEvent("zodo:calendar-create", { detail: "work" }))}>Add Event</DropdownMenuItem>
            <DropdownMenuItem onClick={() => window.dispatchEvent(new CustomEvent("zodo:calendar-create", { detail: "meeting" }))}>Add Meeting</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : !hideAction ? (
        <button
          type="button"
          className="header-create-btn workspace-command-create"
          aria-label={copy.action}
          title={copy.action}
          data-shortcut-ignore="true"
          onClick={handleAction}
        >
          <i className={primaryIconClass} aria-hidden />
          <span>{copy.action}</span>
          {copy.intent === "refresh" ? null : <i className="fa-solid fa-chevron-down" aria-hidden />}
        </button>
      ) : null}

      </div>

      <time className="workspace-command-date" dateTime={new Date().toLocaleDateString("en-CA")}>{currentDate}</time>

      <WorkspaceThemeToggle />

      {demoMode ? <Link to={`${prefix}/notifications`} className="header-notification workspace-command-notification" aria-label="Notifications, 4 unread">
        <i className="fa-regular fa-bell" aria-hidden />
        <span className="notif-badge">4</span>
      </Link> : <NotificationBell buttonClassName="header-notification workspace-command-notification" />}

      <Link to={`${prefix}/profile`} className="workspace-command-user" aria-label="Open profile">
        <span className="workspace-command-user-copy">
          <strong className="max-w-40 truncate" title={profile.name}>{profile.name}</strong>
          <small className="max-w-40 truncate" title={profile.role}>{profile.role}</small>
        </span>
        <span className="header-avatar workspace-command-avatar">
          {profile.initials}
          <span className="online-dot" aria-hidden />
        </span>
      </Link>
    </header>
  );
}
