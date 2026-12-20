// Per-route copy for the workspace top bar: search placeholder, the primary
// action and the events it fires. Moved unchanged from the roofing
// components/WorkspaceCommandBar.tsx, so the same page events stay wired.
export const routeCopy = (pathname: string) => {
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
  // Appearance changes apply at once on this device; there is nothing to save.
  if (path.startsWith("/settings/appearance")) return { placeholder: "Search anything...", action: "", intent: "save" as const, hideAction: true, showPriority: false };
  // WhatsApp settings say plainly that WhatsApp is unavailable; there is nothing to save.
  if (path === "/settings/integrations" || path.startsWith("/settings/integrations/") || path.startsWith("/integrations/whatsapp")) return { placeholder: "Search anything...", action: "", intent: "save" as const, hideAction: true, showPriority: false };
  if (path.startsWith("/settings")) return { placeholder: "Search anything...", action: "Save Changes", intent: "save" as const, showPriority: false };
  // The catalog page listens for this event and brings the app grid into view;
  // provider detail pages (e.g. Stripe) carry their own connect button.
  if (path === "/workspace/integrations" || path === "/integrations") return { placeholder: "Search integrations, apps...", action: "Connect App", intent: "create" as const, primaryEvent: "zodo:integrations-connect", showPriority: false };
  if (path.includes("integrations")) return { placeholder: "Search integrations, apps...", action: "", intent: "create" as const, hideAction: true, showPriority: false };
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

// Permission each route's top-bar actions need. A button the role cannot use is
// hidden rather than shown and then refused by the server.
export const routeActionPermissions = (pathname: string): { primary?: string; secondary?: string } => {
  const path = pathname.replace(/^\/demo(?=\/|$)/, "") || "/dashboard";

  if (path === "/dashboard" || path.startsWith("/leads/pipeline")) return { primary: "projects.create" };
  if (path === "/leads") return { primary: "leads.create" };
  if (path.startsWith("/leads/sources")) return { primary: "lead-sources.create" };
  if (path.startsWith("/contacts")) return { primary: "contacts.create" };
  if (path.startsWith("/client-list") || path.startsWith("/clients")) return { primary: "clients.create" };
  if (path.startsWith("/tasks") || path.startsWith("/kanban")) return { primary: "tasks.create" };
  if (path.startsWith("/calendar")) return { primary: "calendar.create" };
  if (path === "/invoice" || path === "/invoice/list") return {};
  if (path.startsWith("/invoice")) return { primary: "invoices.create" };
  if (path.startsWith("/quotes")) return { primary: "quotes.create" };
  if (path.startsWith("/employees/departments")) return { primary: "employees.create" };
  if (path.startsWith("/employees/attendance") || path.startsWith("/employees/leave-requests")) return {};
  if (path.startsWith("/employees")) return { primary: "employees.create" };
  if (path.startsWith("/users")) return { primary: "users.create", secondary: "users.create" };
  if (path.startsWith("/roles")) return { primary: "roles.create", secondary: "roles.view" };
  // Mailbox settings can be saved with several permissions; that page hides its own buttons.
  if (path.startsWith("/settings/email")) return {};
  if (path.startsWith("/settings")) return { primary: "settings.update" };
  return {};
};
