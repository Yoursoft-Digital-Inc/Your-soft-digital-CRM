export type ModuleSafety = "read-only" | "safe-crud" | "form-only" | "skip";

export interface ExpectedModule {
  label: string;
  href: string;
  group: string;
  safety?: ModuleSafety;
}

export const EXPECTED_CRM_MODULES: ExpectedModule[] = [
  { group: "Main", label: "Dashboard", href: "/dashboard" },
  { group: "Main", label: "Calendar", href: "/calendar" },
  { group: "Main", label: "Tasks", href: "/tasks", safety: "safe-crud" },
  { group: "Leads", label: "All Leads", href: "/leads", safety: "form-only" },
  { group: "Leads", label: "Pipeline", href: "/leads/pipeline" },
  { group: "Leads", label: "Lead Sources", href: "/leads/sources" },
  { group: "Clients", label: "Client List", href: "/client-list", safety: "safe-crud" },
  { group: "Clients", label: "Client Contacts", href: "/contacts" },
  { group: "Clients", label: "Client Groups", href: "/clients/groups" },
  { group: "Jobs", label: "Active Jobs", href: "/projects/active" },
  { group: "Jobs", label: "Archived", href: "/projects/archived" },
  { group: "Jobs", label: "Templates", href: "/projects/templates" },
  { group: "Jobs", label: "Kanban Board", href: "/kanban" },
  { group: "Jobs", label: "File Manager", href: "/filemanager" },
  { group: "Finance", label: "All Invoices", href: "/invoice" },
  { group: "Finance", label: "Create Invoice", href: "/invoice/create", safety: "form-only" },
  { group: "Finance", label: "Estimates / Quotes", href: "/quotes", safety: "safe-crud" },
  { group: "Finance", label: "Payments", href: "/payments" },
  { group: "Business", label: "AI Roof Estimator", href: "/roof-estimator", safety: "form-only" },
  { group: "Business", label: "New Roof Estimate", href: "/roof-estimator/new", safety: "form-only" },
  { group: "Business", label: "Inspections", href: "/inspections", safety: "form-only" },
  { group: "Business", label: "New Inspection", href: "/inspections/new", safety: "form-only" },
  { group: "Communication", label: "Zodo Mail / Letterbox", href: "/letterbox" },
  { group: "Communication", label: "Chats", href: "/chats" },
  { group: "Communication", label: "Support Tickets", href: "/support/tickets" },
  { group: "Communication", label: "Support Knowledge Base", href: "/support/knowledge-base" },
  { group: "Communication", label: "Support FAQ", href: "/support/faq" },
  { group: "Communication", label: "Notifications", href: "/notifications" },
  { group: "Team", label: "All Employees", href: "/employees" },
  { group: "Team", label: "Departments", href: "/employees/departments" },
  { group: "Team", label: "Attendance", href: "/employees/attendance" },
  { group: "Team", label: "Leave Requests", href: "/employees/leave-requests" },
  { group: "Team", label: "Users", href: "/users" },
  { group: "Team", label: "Roles & Permissions", href: "/roles" },
  { group: "Analytics", label: "Reports", href: "/reports" },
  { group: "Analytics", label: "Analytics", href: "/analytics" },
  { group: "Settings", label: "General", href: "/settings/general" },
  { group: "Settings", label: "Company Profile", href: "/settings/company" },
  { group: "Settings", label: "Billing", href: "/settings/billing" },
  { group: "Settings", label: "Email Settings", href: "/settings/email" },
  { group: "Settings", label: "Security", href: "/settings/security" },
  { group: "Settings", label: "Integrations Settings", href: "/settings/integrations/whatsapp" },
  { group: "Settings", label: "Help Center", href: "/help" },
  { group: "Settings", label: "Integrations page", href: "/workspace/integrations" },
];

export function mergeDiscoveredWithExpected(discovered: ExpectedModule[]): ExpectedModule[] {
  const merged = new Map<string, ExpectedModule>();

  for (const expected of EXPECTED_CRM_MODULES) {
    merged.set(expected.href, expected);
  }

  for (const module of discovered) {
    if (!merged.has(module.href)) {
      merged.set(module.href, module);
      continue;
    }
    merged.set(module.href, { ...merged.get(module.href)!, ...module });
  }

  return [...merged.values()];
}
