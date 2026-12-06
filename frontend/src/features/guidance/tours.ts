import type { Step, Tour } from "./model";
const page = (route: string) => `[data-crm-route="${route}"] h1, [data-crm-route="${route}"] [data-testid="workspace-command-bar"] strong`;
const read = (id: string, title: string, body: string, route: string, permissions: string[] = [], feature?: string): Step => ({ id, title, body, route, target: page(route), permissions, feature });
export const tours: Tour[] = [
  { id: "getting-started", version: 1, title: "Getting Started", description: "Find your way around your workspace.", steps: [
    { ...read("dashboard", "Your daily overview", "Review active work and outstanding payments. The full lifecycle is Lead, Client, Job, Estimate, Invoice, then Payment.", "/dashboard", ["dashboard.view"]), target: '[data-testid="roofing-dashboard"] h1' },
    { ...read("navigation", "Workspace navigation", "Open the menu on mobile. Your available modules reflect your role and subscription. Help contains Product Tour whenever you need it.", "/dashboard", ["dashboard.view"]), target: '[data-guidance="mobile-menu"], [data-guidance="product-tour"]' },
    { ...read("search", "Find work quickly", "Enter a job, client, or estimate code in Search. Results appear when a query is entered; opening a result takes you to its record.", "/dashboard", ["dashboard.view"]), target: '[data-guidance="dashboard-search"], [data-guidance="global-search"]', revealed: '[data-guidance="search-results"], [data-guidance="search-dialog"]' },
    { ...read("notifications", "Review notifications", "Open the bell to check updates. Viewing notifications does not send a message to anyone.", "/dashboard", ["dashboard.view", "notifications.view"], "letterbox"), target: '[data-guidance="notifications"]', revealed: '[data-guidance="notifications-open"]' },
    { ...read("help", "Help when you need it", "Find tutorials and support here. Product Tour lets you resume, restart, or choose a different workflow.", "/help"), target: '[data-guidance="help-tour"]' },
  ] },
  { id: "sales", version: 1, title: "Sales CRM", description: "Capture a lead and turn qualified interest into a client.", steps: [
    { ...read("capture", "Capture a lead", "Choose Add Lead and complete the form. Next unlocks only after the lead is saved successfully. Use a real prospect only when you intend to create a record.", "/leads", ["leads.view", "leads.create"], "leads"), target: '[data-testid="demo-create-lead-toolbar"], [data-testid="demo-create-lead"]', event: "lead.created", preview: "A lead holds contact information, source, priority, and a request. Saving creates a workspace record; this preview does not create one." },
    { ...read("details", "Review lead details", "Open a lead from the list to review contact details and assignment before planning the next action.", "/leads", ["leads.view"], "leads"), target: '[data-guidance="lead-open"]', revealed: '[data-guidance="lead-details"]' },
    { ...read("task", "Assign a follow-up task", "Add a task with a clear title, owner, and due date. Confirm the save before continuing.", "/tasks", ["tasks.view", "tasks.create"], "tasks"), target: '[data-testid="demo-add-task"]', event: "task.created", preview: "A follow-up task keeps an owner and deadline attached to the work. This preview creates no task and sends no notification." },
    { ...read("convert", "Convert a qualified lead", "Open a lead, choose Full Details, then Convert to Client when it is qualified. Review the confirmation. This step completes only when conversion succeeds.", "/leads", ["leads.view", "leads.convert"], "leads"), target: '[data-guidance="convert-lead"], [data-guidance="lead-open"]', event: "lead.converted", preview: "Conversion creates or links the client while retaining the lead history. In the demo, use this preview; no production client is created." },
    read("clients", "Continue the lifecycle", "The client becomes the account for jobs, estimates, invoices, and payments. Review the client before creating new work.", "/client-list", ["clients.view"], "clients"),
  ] },
  { id: "jobs", version: 1, title: "Job Management", description: "Review work, crew assignments, files, and scheduling.", steps: [
    read("review", "Review a job", "Open a job to inspect its scope, client, and current stage. Editing a job uses the existing form and permissions.", "/projects", ["projects.view"], "projects"),
    { ...read("crew", "Assign the crew", "Open a job and its edit form. Choose the crew and save only when you want to update the job. A successful crew assignment unlocks Next.", "/projects", ["projects.view", "projects.update"], "projects"), event: "crew.assigned", preview: "Crew assignment links employees to the job. Review availability and responsibility before saving. This preview changes no assignment." },
    read("files", "Inspect job files", "Find the plans, photos, and documents associated with the work. Open existing files; uploading is not required for this tour.", "/filemanager", ["files.view"], "files"),
    { ...read("schedule", "Schedule the work", "Edit the job's start date and save when the team is ready. Confirm the schedule with your crew through your normal process.", "/projects", ["projects.view", "projects.update"], "projects"), event: "work.scheduled", preview: "A scheduled start date coordinates field work. This preview does not change the calendar or contact your team." },
    { ...read("board", "Move a work card", "Move a card to its next stage using drag and drop or its menu. Wait for the save to succeed. The production board tracks tasks associated with your work.", "/kanban", ["projects.view", "tasks.update"], "kanban"), target: '[data-testid^="demo-kanban-card-"]', event: "kanban.moved", preview: "A stage change updates the work card. In production it must be saved by the backend; demo moves remain local." },
  ] },
  { id: "finance", version: 1, title: "Finance", description: "Follow an estimate through invoicing and payment status.", steps: [
    { ...read("estimate", "Review an estimate", "Open an estimate to inspect the customer, scope, line items, and total. Nothing is sent by viewing it.", "/quotes", ["quotes.view"], "finance"), revealed: '[data-guidance="estimate-preview"]' },
    { ...read("approval", "Understand approval", "Review the estimate status and approval controls. Sending or approving an estimate can affect a real customer; use the preview unless you intend to act.", "/quotes", ["quotes.view"], "finance"), preview: "After the customer approves an estimate, use the existing invoice flow. Confirm the client, taxes, amounts, and terms before creating or sending financial records." },
    { ...read("invoice", "Inspect an invoice", "Open an invoice to review amounts and payment status. Keep existing confirmation steps when sending or recording payment.", "/invoice", ["invoices.view"], "finance"), revealed: '[data-testid="demo-invoice-preview"], [data-guidance="invoice-details"]', preview: "Invoice preview is read-only. Creating, sending, and recording payments are separate actions that you must explicitly authorize." },
    read("payment", "Check payment status", "Review recorded and pending payments. The tour never processes a charge or marks an invoice paid.", "/payments", ["invoices.view"], "finance"),
  ] },
  { id: "roofing-ai", version: 1, title: "Roofing Tools", description: "Explore estimation, inspections, and insurance workflows.", steps: [
    { ...read("estimator", "Explore AI estimation", "Review the property inputs and credit information before requesting an analysis. Production analysis may consume credits; the tour never starts it automatically.", "/roof-estimator", ["roof-estimator.view"], "roofEstimator"), preview: "An estimate needs a property, scope, and a review of generated measurements. Demo analysis is labeled sample output. Validate AI results before quoting a customer." },
    read("inspection", "Plan an inspection", "Review inspections and their linked jobs. Check the property, date, and assigned inspector before creating a new inspection.", "/inspections", ["leads.view"], "leads"),
    read("claim", "Review insurance claims", "Inspect the claim status and supporting evidence. Creating or submitting a claim is outside this tour.", "/insurance-claims", ["leads.view"], "leads"),
    read("documents", "Keep the evidence together", "Use job photos and inspection documents to support estimates and claims. Uploads remain subject to the existing file controls.", "/filemanager", ["files.view"], "files"),
    read("estimate", "Turn findings into an estimate", "Review scope and price before customer approval. Continue from the estimate to the job, invoice, and payment using the usual CRM actions.", "/quotes", ["quotes.view"], "finance"),
  ] },
  { id: "admin", version: 1, title: "Team Administration", description: "Understand people, access, and workspace settings.", steps: [
    read("employees", "Review your team", "Inspect employee records and assignments. Only add people when you intend to give them workspace access.", "/employees", ["employees.view"], "team"),
    { ...read("invitations", "Understand invitations", "Check user access and invitation status. Sending an invitation emails a real person, so this tour provides a preview instead of sending anything.", "/users", ["users.view"], "team"), preview: "Confirm the recipient and role before using the existing invitation form. The recipient follows the secure account setup link. No email is sent by this preview." },
    read("roles", "Review roles and permissions", "Inspect a role's allowed actions. Changes can affect access for multiple employees; preserve least-privilege access and review changes before saving.", "/roles", ["roles.view"], "team"),
    read("settings", "Workspace settings", "Review company, notifications, and security settings. The walkthrough does not change your workspace configuration.", "/settings/general", ["settings.view"]),
  ] },
];

export const checklist = [
  { signal: "lead.created", label: "Capture a lead", tour: "sales", permission: "leads.create", feature: "leads" },
  { signal: "task.created", label: "Save a follow-up task", tour: "sales", permission: "tasks.create", feature: "tasks" },
  { signal: "lead.converted", label: "Convert a qualified lead", tour: "sales", permission: "leads.convert", feature: "leads" },
  { signal: "kanban.moved", label: "Move a work card", tour: "jobs", permission: "tasks.update", feature: "kanban" },
  { signal: "estimate.created", label: "Create an estimate", tour: "finance", permission: "quotes.create", feature: "finance" },
] as const;
