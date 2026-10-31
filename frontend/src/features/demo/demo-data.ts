export type DemoPriority = "Urgent" | "High" | "Medium";
export type DemoStatus = "New" | "Inspection" | "Estimate Sent" | "Approved" | "Scheduled" | "In Progress" | "Completed" | "Invoiced";

export const DEMO_COMPANY = "Your Soft Digital Demo Co.";
export const DEMO_ROLE = "Demo Admin";
export const DEMO_BADGE = "Demo Mode · Sample data only";

export const demoDashboardMetrics = [
  { id: "active-leads", label: "Active leads", value: "42", detail: "12 storm-restoration opportunities" },
  { id: "clients", label: "Clients", value: "18", detail: "4 active commercial accounts" },
  { id: "jobs-progress", label: "Jobs in progress", value: "11", detail: "6 scheduled this week" },
  { id: "pipeline", label: "Estimated pipeline", value: "$84,500", detail: "Weighted roofing pipeline" },
  { id: "unpaid-invoices", label: "Unpaid invoices", value: "7", detail: "$18,585 outstanding" },
  { id: "inspections", label: "Inspections due", value: "4", detail: "Due this week" },
  { id: "claims", label: "Claims in review", value: "3", detail: "Carrier follow-up required" },
  { id: "tasks", label: "Tasks due today", value: "9", detail: "5 sales follow-ups" },
  { id: "mail", label: "Unread Zodo Mail", value: "6", detail: "2 high-priority customer replies" },
  { id: "team", label: "Active team members", value: "5", detail: "2 crews, 1 estimator, 2 admins" },
];

export const demoKanbanStages: DemoStatus[] = [
  "New",
  "Inspection",
  "Estimate Sent",
  "Approved",
  "Scheduled",
  "In Progress",
  "Completed",
  "Invoiced",
];

export const initialDemoLeads = [
  { id: "lead-sarah-johnson", name: "Sarah Johnson", request: "Storm damage roof inspection", location: "Toronto", priority: "High" as DemoPriority, status: "New", value: 18750, source: "Website form" },
  { id: "lead-michael-chen", name: "Michael Chen", request: "Roof replacement quote", location: "Mississauga", priority: "Medium" as DemoPriority, status: "New", value: 14200, source: "Google Ads" },
  { id: "lead-priya-patel", name: "Priya Patel", request: "Leak repair request", location: "Brampton", priority: "Urgent" as DemoPriority, status: "Inspection", value: 2850, source: "Emergency call" },
  { id: "lead-david-wilson", name: "David Wilson", request: "Commercial flat roof estimate", location: "Oakville", priority: "High" as DemoPriority, status: "Estimate Sent", value: 32400, source: "Referral" },
];

export const initialDemoClients = [
  { id: "client-sarah-johnson", name: "Sarah Johnson", contact: "sarah.johnson@example.com", location: "Toronto", openJobs: 1, balance: 5625 },
  { id: "client-northview", name: "Northview Plaza Management", contact: "ops@northview.example", location: "Mississauga", openJobs: 1, balance: 12960 },
  { id: "client-patel", name: "Patel Family Homes", contact: "priya.patel@example.com", location: "Brampton", openJobs: 1, balance: 0 },
  { id: "client-wilson", name: "Wilson Property Group", contact: "david@wilsonproperty.example", location: "Oakville", openJobs: 1, balance: 0 },
];

export const initialDemoJobs = [
  { id: "job-johnson", title: "Johnson Residence Roof Replacement", client: "Sarah Johnson", stage: "Inspection" as DemoStatus, crew: "Crew A", value: 18750, due: "Jul 9" },
  { id: "job-northview", title: "Northview Plaza Flat Roof Repair", client: "Northview Plaza Management", stage: "Estimate Sent" as DemoStatus, crew: "Commercial Crew", value: 32400, due: "Jul 12" },
  { id: "job-patel", title: "Patel Home Emergency Leak Repair", client: "Patel Family Homes", stage: "Completed" as DemoStatus, crew: "Emergency Crew", value: 2850, due: "Today" },
  { id: "job-wilson", title: "Wilson Commercial Inspection", client: "Wilson Property Group", stage: "New" as DemoStatus, crew: "Estimator Team", value: 9800, due: "Jul 11" },
];

export const demoEstimates = [
  { id: "EST-1001", title: "Johnson Residence Roof Replacement", client: "Sarah Johnson", amount: 18750, status: "Ready for approval" },
  { id: "EST-1002", title: "Northview Plaza Flat Roof Repair", client: "Northview Plaza Management", amount: 32400, status: "Sent" },
  { id: "EST-1003", title: "Patel Leak Repair", client: "Patel Family Homes", amount: 2850, status: "Approved" },
];

export const demoInvoices = [
  { id: "INV-2048", title: "Johnson Deposit Invoice", client: "Sarah Johnson", amount: 5625, status: "Unpaid" },
  { id: "INV-2049", title: "Patel Emergency Repair", client: "Patel Family Homes", amount: 2850, status: "Paid" },
  { id: "INV-2050", title: "Northview Plaza Progress Invoice", client: "Northview Plaza Management", amount: 12960, status: "Unpaid" },
];

export const demoPayments = [
  { id: "pay-patel", title: "Patel Emergency Repair", amount: 2850, status: "Paid by card" },
  { id: "pay-johnson", title: "Johnson Deposit", amount: 5625, status: "Pending" },
  { id: "pay-northview", title: "Northview Plaza Progress Invoice", amount: 12960, status: "Pending" },
];

export const demoTasks = [
  { id: "task-1", title: "Call Sarah Johnson about shingle color", owner: "Demo Admin", due: "Today", status: "Open" },
  { id: "task-2", title: "Assign commercial inspection crew", owner: "Ava Roofing", due: "Today", status: "Open" },
  { id: "task-3", title: "Send Northview Plaza warranty document", owner: "Demo Admin", due: "Tomorrow", status: "Open" },
];

export const demoCalendarEvents = [
  { id: "event-johnson", title: "Johnson Residence roof inspection", time: "Today, 2:00 PM", location: "Toronto", owner: "Estimator Team" },
  { id: "event-northview", title: "Northview Plaza site review", time: "Tomorrow, 10:30 AM", location: "Mississauga", owner: "Commercial Crew" },
  { id: "event-wilson", title: "Wilson commercial intake call", time: "Thu, 9:00 AM", location: "Oakville", owner: "Demo Admin" },
];

export const demoMail = [
  { id: "mail-sarah", from: "Sarah Johnson", subject: "Storm damage photos attached", preview: "Can your team confirm whether the back slope needs full replacement?", unread: true },
  { id: "mail-northview", from: "Northview Plaza Management", subject: "Estimate review", preview: "The board wants the repair scheduled before the next rain window.", unread: true },
  { id: "mail-patel", from: "Priya Patel", subject: "Payment confirmation", preview: "Thanks for handling the emergency repair so quickly.", unread: false },
];

export const demoEmployees = [
  { id: "emp-ava", name: "Ava Thompson", role: "Estimator", department: "Estimating", email: "ava@example.test", joinedAt: "2025-01-15", status: "Active" },
  { id: "emp-marcus", name: "Marcus Reed", role: "Crew Lead", department: "Field Operations", email: "marcus@example.test", joinedAt: "2025-02-20", status: "Active" },
  { id: "emp-lena", name: "Lena Ortiz", role: "Office Admin", department: "Administration", email: "lena@example.test", joinedAt: "2025-03-10", status: "Active" },
  { id: "emp-noah", name: "Noah Brooks", role: "Installer", department: "Field Operations", email: "noah@example.test", joinedAt: "2025-05-06", status: "Active" },
  { id: "emp-eli", name: "Eli Martin", role: "Installer", department: "Field Operations", email: "eli@example.test", joinedAt: "2025-06-18", status: "Active" },
];

export const demoRoles = [
  { id: "role-admin", name: "Admin", permissions: "Full workspace access" },
  { id: "role-estimator", name: "Estimator", permissions: "Leads, estimates, inspections" },
  { id: "role-crew", name: "Crew", permissions: "Jobs, files, inspections" },
];

export const roofEstimatorResult = {
  property: "Johnson Residence",
  roofType: "Asphalt shingles",
  roofArea: "2,350 sq ft",
  material: "Architectural shingles",
  labor: "3 days",
  total: "$18,750",
  confidence: "92%",
};

export type DemoExperienceId = "sales" | "jobs" | "finance" | "roofing-ai" | "admin";

export const demoExperiences: Array<{
  id: DemoExperienceId;
  title: string;
  includes: string[];
  flow: string;
  recommended?: boolean;
}> = [
  { id: "sales", title: "Sales CRM", includes: ["Leads", "Clients", "Calendar", "Tasks", "Zodo Mail", "Chats"], flow: "Lead created -> task assigned -> email sent -> client converted -> follow-up booked" },
  { id: "jobs", title: "Job Management", includes: ["Jobs", "Kanban Board", "File Manager", "Inspections"], flow: "New job -> assign crew -> upload files -> inspection scheduled -> move across Kanban" },
  { id: "finance", title: "Finance", includes: ["Estimates", "Invoices", "Payments", "Reports"], flow: "Estimate approved -> invoice generated -> payment recorded -> dashboard updated" },
  { id: "roofing-ai", title: "Roofing / AI Tools", includes: ["AI Roof Estimator", "Insurance Claims", "Inspections", "File Manager"], flow: "Lead -> AI Roof Estimator -> inspection -> estimate -> insurance claim -> job board -> invoice", recommended: true },
  { id: "admin", title: "Admin & Team", includes: ["Employees", "Users", "Roles & Permissions", "Settings", "Integrations"], flow: "Create team member -> assign role -> review permissions -> connect integration preview" },
];

export const demoTours: Record<DemoExperienceId, Array<{ title: string; body: string; path: string }>> = {
  sales: [
    { title: "Capture a lead", body: "Start with Sarah Johnson's storm-damage request and see how new roofing demand enters the CRM.", path: "/demo/leads" },
    { title: "Convert lead to client", body: "Conversion is simulated locally so the sample customer moves into the client list without touching production data.", path: "/demo/leads" },
    { title: "Assign sales follow-up", body: "Create a local task and book a follow-up from the same workspace.", path: "/demo/tasks" },
    { title: "Review customer messages", body: "Open Zodo Mail previews and see customer context without sending a real email.", path: "/demo/letterbox" },
    { title: "Ready to run this live?", body: "Start a trial, book a live demo, or talk to sales when the sample lifecycle is complete.", path: "/demo/complete" },
  ],
  jobs: [
    { title: "Review active jobs", body: "See roofing work grouped by customer, crew, due date, and value.", path: "/demo/projects" },
    { title: "Move work across Kanban", body: "Drag the job lifecycle forward with local-only status changes.", path: "/demo/kanban" },
    { title: "Schedule inspection", body: "Preview inspection work tied to jobs and calendar commitments.", path: "/demo/inspections" },
    { title: "Review files", body: "File actions are preview-only in demo mode and uploads are blocked.", path: "/demo/filemanager" },
    { title: "Complete the workflow", body: "Hand off approved work to finance and customer communication.", path: "/demo/complete" },
  ],
  finance: [
    { title: "Review estimates", body: "Open sample estimates with clear status and customer linkage.", path: "/demo/quotes" },
    { title: "Preview invoice", body: "Inspect invoices safely without creating financial records.", path: "/demo/invoice" },
    { title: "Simulate payment status", body: "Payments are visible as sample records; processing is blocked.", path: "/demo/payments" },
    { title: "Track reports", body: "Use sample reports to understand pipeline, collections, and conversion.", path: "/demo/reports" },
    { title: "Complete finance tour", body: "Move from estimate to invoice to conversion CTA.", path: "/demo/complete" },
  ],
  "roofing-ai": [
    { title: "Start with a roofing lead", body: "Sarah Johnson's storm-damage request anchors the full roofing lifecycle.", path: "/demo/leads" },
    { title: "Run AI roof analysis", body: "Trigger a simulated roof estimate with staged progress and sample output.", path: "/demo/roof-estimator" },
    { title: "Schedule inspection", body: "Connect the AI estimate to a site visit and inspection checklist.", path: "/demo/inspections" },
    { title: "Review claim and job board", body: "Preview insurance claim status, then move the job across Kanban.", path: "/demo/insurance-claims" },
    { title: "Invoice the work", body: "Preview the invoice while real invoice creation remains blocked.", path: "/demo/invoice" },
    { title: "Ready to run this with your own customers?", body: "Choose the next conversion step after completing the sample lifecycle.", path: "/demo/complete" },
  ],
  admin: [
    { title: "Review employees", body: "See a working roofing team with roles and active status.", path: "/demo/employees" },
    { title: "Review users", body: "User and invite actions are guarded so no real invitations are sent.", path: "/demo/users" },
    { title: "Review permissions", body: "Roles are sample-only and permission changes are blocked.", path: "/demo/roles" },
    { title: "Preview settings", body: "Workspace settings and API keys are display-only in demo mode.", path: "/demo/settings" },
    { title: "Preview integrations", body: "Integration connection actions show the demo safety toast.", path: "/demo/workspace/integrations" },
    { title: "Complete admin tour", body: "Move from team setup to trial or live-demo conversion.", path: "/demo/complete" },
  ],
};
