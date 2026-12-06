# Zodo CRM — Frontend UI & Page Map

> Source: `frontend/src` (React + Vite + TypeScript + Tailwind + shadcn/ui). Router: `src/App.tsx`.
> Generated 2026-12-06 from code. Labels are the exact strings rendered in the UI.
> Legend: 🔒 = permission-guarded (`AccessGuard featureId / module.action`), ⚠️ = dead-end / no-op / inconsistency.

## Contents
1. [Architecture at a glance](#1-architecture-at-a-glance)
2. [Route map (sitemap)](#2-route-map-sitemap)
3. [App shell: sidebar, command bar, mobile nav, shortcuts](#3-app-shell)
4. [Workspace pages — Core & CRM](#4-workspace-pages--core--crm)
5. [Workspace pages — Finance, Team & Communication](#5-workspace-pages--finance-team--communication)
6. [Workspace pages — Settings, AI, Analytics, Support, Auth](#6-workspace-pages--settings-ai-analytics-support-auth)
7. [Public marketing site](#7-public-marketing-site)
8. [Shared component library](#8-shared-component-library)
9. [Issues & dead-ends found](#9-issues--dead-ends-found)
10. [Forms & popups](#10-forms--popups) — popup inventory (10.1), critical form findings (10.5), per-form field/validation/submit catalog: CRM & jobs (10.2), Finance/Team/Comms (10.3), Settings/Auth/Onboarding/Estimators/Global/Public (10.4)

---

## 1. Architecture at a glance

```
main.tsx → App.tsx
 ├─ Public routes (no shell)          → StaticLandingPage (public/landing/*.html) | public-v2 templates
 ├─ Auth routes                       → Login, Signup, AuthRecovery, AuthCallback
 ├─ /onboarding                       → forced redirect while onboarding is incomplete
 ├─ /demo/*                           → features/demo/DemoWorkspace (sandbox copy of the workspace)
 └─ Workspace routes (persistent shell)
      ├─ <Sidebar/>                   components/Sidebar.tsx
      ├─ <WorkspaceCommandBar/>       per-route search + primary/secondary action
      ├─ <page/>                      wrapped in <AccessGuard> / <FeatureGuard>
      ├─ <MobileBottomNav/>           4 tabs on mobile
      └─ Global overlays: GlobalCommandPalette · GlobalAiFloatingButton (AiCopilotPanel)
                          SessionTakeoverGuard · Toaster + Sonner
```

| Folder | Role |
|---|---|
| `src/pages/` | 108 route-level pages (+ module subfolders: Leads, LeadSources, Inspections, employees, settings, reports, analytics, roles, integrations, signup) |
| `src/components/ui/` | shadcn primitives (Button, Card, Dialog, Sheet, Tabs, Table, Select, …) |
| `src/components/<module>/` | module widgets: dashboard, employees, time-tracking, chat, invoices, kanban, projects/wizard, booking, ai, public-v2, site |
| `src/features/<module>/` | API services + a few feature components (auth TwoStepDialog, emails ComposeEmailSheet, whatsapp, roof-estimator panels, projects cards) |
| `src/styles/`, `pages/*.css` | "reference" design CSS per module (zodo-reference-*, crm-reference-system, zform-system) |
| `public/landing/` | static marketing HTML pages rendered inside React |

---

## 2. Route map (sitemap)

### 2.1 Public / marketing (no auth)
| Route | Page |
|---|---|
| `/` | StaticLandingPage → `landing/index.html` |
| `/product`, `/product.html` | StaticLandingPage → `product.html` |
| `/product/ai-roof-estimator` · `/job-management` · `/customer-crm` · `/proposals` · `/invoicing` · `/mobile-app` · `/reports` | Product*Page (ProductFeatureTemplate) |
| `/solutions` | SolutionsPage |
| `/solutions/residential-roofers` · `/commercial-roofing` · `/storm-restoration` · `/multi-location` | Solution*Page (SolutionFeatureTemplate) |
| `/features` · `/resources` · `/integrations` · `/ai-estimator` | FeaturesPage · ResourcesPage · PublicIntegrationsPage · AIEstimatorPage |
| `/pricing` · `/contact` · `/about` · `/whats-new` · `/blog` · `/blog/roofing-crm` | StaticLandingPage (pricing / contact-us / about-us / whats-new / blog / roofing-blog-details .html) |
| `/blog/:slug` | BlogArticlePage |
| `/book-demo`, `/roofing/get-demo` | RoofingDemoBookingRedirect |
| `/privacy-policy` · `/cookie-policy` · `/accessibility` · `/terms-of-service` · `/security` | LegalPolicyPage ×3 · TermsOfServicePage · SecurityInfoPage |
| `/compare` → `/compare/jobnimbus`; `/compare/acculynx` · `/roofr` · `/jobprogress` · `/leap` | Compare*Page (ComparePageTemplate) |
| `/quote/:token`, `/estimate/sign/:token` | PublicQuoteView (client-facing e-sign) |
| `/payment-result` | PaymentResult |
| Redirects | `/contact-us`→`/contact`, `/about-us`→`/about`, `/client-contact-list`→`/contacts`, `/settings/profile`→`/profile` |

### 2.2 Auth
`/login` = `/signin` = `/sign-in.html` → Login · `/signup` → Signup · `/forgot-password`, `/reset-password` → AuthRecovery · `/auth/callback` → AuthCallback · `/onboarding` → Onboarding · `/demo/*` → DemoWorkspace

### 2.3 Workspace (inside shell)
| Section | Route | Page | Guard 🔒 |
|---|---|---|---|
| Main | `/dashboard` | Index | dashboard.view |
| | `/calendar` | Calendar | calendar.view |
| | `/tasks` | Tasks | tasks.view |
| CRM · Leads | `/leads` | Leads/AllLeads | leads.view |
| | `/leads/pipeline` | Leads/Pipeline | leads.view |
| | `/leads/sources`, `/lead-sources/:id` | LeadSources, LeadSourceDetail | lead-sources.view |
| | `/leads/:id` | Leads/LeadDetailPage | leads.view |
| CRM · Clients | `/client-list` · `/client-list/add` · `/client-list/:id` · `/client-list/:id/edit` | ClientList · AddClient · ClientDetail · AddClient | clients.view/create/update |
| | `/contacts` | ClientContactList | contacts.view |
| | `/clients/groups` | ClientGroups | groups.view |
| | `/crm` | CRMPage | leads.view OR clients.view |
| Jobs | `/projects` (+`/active` `/archived` `/templates`; `/jobs/*` aliases) | Projects | projects.view |
| | `/projects/add`, `/projects/:id/edit` | ProjectCreateWizard | projects.create/update |
| | `/projects/:id` | ProjectDetail | projects.view |
| | `/kanban` | Kanban | projects.view |
| | `/filemanager` · `/documents` | FileManager · Documents | files.view |
| | `/time-tracking` | TimeTracking | feature: timeTracking |
| Finance | `/invoice` · `/invoice/:id` | Invoice · InvoiceDetail | invoices.view |
| | `/invoice/list` · `/invoice/create` · `/invoice/:id/edit` | InvoiceList · CreateInvoice | invoices.view/create/update |
| | `/quotes` | Quotes ("Estimates") | quotes.view |
| | `/payments` | Payments | invoices.view |
| Business | `/roof-estimator` · `/new` · `/:id/edit` · `/editor` | RoofEstimator · RoofEstimatorWizard · RoofEstimatorPolygonEditor | roof-estimator.* |
| | `/construction-estimator`, `/:id` | ConstructionEstimator | roof-estimator.* |
| | `/inspections` · `/new` · `/:id` | InspectionList · InspectionForm · InspectionDetail | leads.* |
| | `/insurance-claims` | InsuranceClaims | leads.view |
| Communication | `/letterbox` | LetterBoxPage ("Zodo Mail") | email perms |
| | `/chats` | Chat | chat.view |
| | `/support/tickets` · `/knowledge-base` · `/faq` | Support | support.view |
| | `/notifications` | Notifications | notifications.view |
| Team | `/employees` (`/all`) · `/departments` · `/attendance` · `/leave-requests` | AllEmployees · Departments · Attendance · LeaveRequests | employees.view |
| | `/users` | Users | users.view |
| | `/roles` | RolesPage | roles.view |
| Analytics | `/reports` (+`/sales` `/revenue` `/expenses` `/custom`) | ReportsPage | analytics.view |
| | `/analytics`, `/analytics/sales-permissions` | AnalyticsPage, SalesPermissionsPage | analytics.view |
| Settings | `/settings` (+`/general` `/company` `/billing` `/email` `/security` `/notifications` `/team`) | settings/SettingsPage | settings perms |
| | `/settings/integrations(/whatsapp)`, `/integrations/whatsapp` | WhatsAppIntegrationPage | settings perms |
| | `/workspace/integrations`, `/workspace/integrations/stripe` | IntegrationsPage, StripeIntegrationPage | — / settings.view |
| | `/profile` · `/help` | Profile · HelpCenter | — |
| Catch-all | `*` | NotFound | — |

**Disabled (commented out in App.tsx):** `/expenses`, `/services`, `/bookings`, `/booking-pages`, `/ecommerce` — page files still exist (Expenses, Services, ServicesPage, Bookings, BookingPages, Ecommerce).

---

## 3. App shell

### 3.1 Sidebar (`components/Sidebar.tsx`)
Top: brand logo + workspace name · **Collapse/Expand navigation** button · **Open applications** (app launcher) button.

| Group | Item → route | Submenu |
|---|---|---|
| **Main** | Dashboard → `/dashboard` | |
| | Calendar → `/calendar` | |
| | Tasks → `/tasks` | |
| **CRM** | Leads ▾ | All Leads `/leads` · Pipeline `/leads/pipeline` · Lead Sources `/leads/sources` |
| | Clients ▾ | Client List `/client-list` · Client Contacts `/contacts` · Client Groups `/clients/groups` |
| **Jobs** | All Jobs ▾ | Active Jobs `/projects/active` · Archived `/projects/archived` · Templates `/projects/templates` |
| | Kanban Board → `/kanban` | |
| | File Manager → `/filemanager` | |
| **Finance** | Invoices ▾ | All Invoices `/invoice` · Create Invoice `/invoice/create` · Recurring `/invoice/recurring` ⚠️ disabled "Soon" (no route) |
| | Estimates → `/quotes` | |
| | Payments → `/payments` | |
| **Business** | AI Roof Estimator → `/roof-estimator` | |
| | Inspections → `/inspections` | |
| | Insurance Claims → `/insurance-claims` | |
| **Communication** | Zodo Mail → `/letterbox` | |
| | Chats → `/chats` | |
| | Support ▾ | Tickets · Knowledge Base · FAQ (`/support/*`) |
| | Notifications → `/notifications` (unread badge) | |
| **Team** | Employees ▾ | All Employees (admin) · Departments (admin, "New") · Attendance · Leave Requests |
| | Users → `/users` | |
| | Roles & Permissions → `/roles` | |
| **Analytics** | Reports → `/reports` | |
| | Analytics → `/analytics` | |
| **Settings** | Settings ▾ | General · Company Profile · Billing · Email Settings · Security · Integrations (`/settings/integrations/whatsapp`) |
| | Integrations → `/workspace/integrations` | |
| | Help Center → `/help` | |

Footer of sidebar: **Product Tour** button · **Upgrade to {plan}** card (+ **Dismiss upgrade offer** ×) · user menu ("Signed in as …" → **My Profile**, **Settings**, **Help & Support**, **Logout**) · Version label.
Items hidden per feature flag / permission; "Coming Soon" items show a **Soon** pill.

⚠️ Not in sidebar but routed: `/crm`, `/time-tracking`, `/documents`, `/construction-estimator`, `/analytics/sales-permissions`, `/reports/*` sub-tabs, `/settings/notifications`, `/settings/team`, `/invoice/list`.

### 3.2 Workspace command bar (`components/WorkspaceCommandBar.tsx`)
Every workspace page gets the same top bar: **Open applications** icon · search button (placeholder varies) · optional **Priority filter** select · optional secondary action · primary action (fires a `zodo:*` window event the page listens for) · notification bell · profile avatar → `/profile`.

| Route | Search placeholder | Primary action | Secondary / priority filter |
|---|---|---|---|
| `/dashboard` (default) | Search jobs, clients, codes... | **Create Roofing Job** | Priority: At Risk / Delayed / On Track / Completed |
| `/leads/pipeline` | Search jobs, clients, codes... | **Create Roofing Job** | Priority |
| `/leads` | Search leads, clients, companies... | **Add Lead** | Priority: Hot / Warm / Cold |
| `/leads/sources` | Search lead sources, channels... | **Add Lead Source** | |
| `/client-list`, `/contacts`, `/clients/*` | Search clients, contacts, companies... | **Add Client** | |
| `/tasks`, `/kanban` | Search tasks, projects, leads... | **Add Task** | Priority: Urgent / High / Medium / Low |
| `/calendar` | Search events, clients, jobs... | **Add Event ▾** (Add Event · Add Meeting) | Priority |
| `/invoice`, `/invoice/list` | Search invoices, clients, or payments... | **Sync** | |
| `/invoice/:id…` | Search invoices, clients, amounts... | **Create Invoice** | |
| `/invoice/create`, `/payments`, `/inspections/new` | (hidden) | (hidden) | |
| `/quotes` | Search estimates, clients, jobs... | **Create Estimate** | |
| `/employees` | Search employees, teams, departments... | **Add Employee** | |
| `/employees/departments` | Search departments by name, head, or location... | **Add Department** | |
| `/employees/attendance` | Search attendance records... | **Refresh** | |
| `/employees/leave-requests` | Search by employee, reason... | **Request Leave** | |
| `/users` | Search by name, email or role... | **Add User** | **Invite Users** |
| `/roles` | Search by role name or permission... | **New Role** | **Export** |
| `/profile` | Search or type a command... | (hidden) | |
| `/settings*` | Search anything... | **Save Changes** | |
| `*integrations*` | Search integrations, apps... | **Connect App** | |
| `/filemanager` | Search files and folders... | **Sync** | |
| `/inspections` | Search inspections, jobs, clients... | **New Inspection** | |
| `/reports*` | Search by rep, deal, or company... | **Export CSV** | **Refresh**; headline "Sales Performance" / "Revenue Report" |
| `/analytics` | Search analytics, metrics, teams... | **Export Report** | |
| `/chats` | Search conversations, messages, contacts... | **New Chat** | |
| `/letterbox` | Search emails, contacts, files... | **Compose** | |
| `/notifications` | — | **Refresh** | **Preferences** |
| `/help` | Search help articles... | **Contact Support** | |
| `/support*` | — | **New Ticket** | **Refresh** |

### 3.3 Mobile bottom nav (`components/MobileBottomNav.tsx`)
Dashboard `/dashboard` · AI Estimator `/roof-estimator` · Invoice `/invoice` · Leads `/leads` (each hidden without its view permission).

### 3.4 Global overlays & keyboard shortcuts (`App.tsx`)
| Overlay | Trigger |
|---|---|
| GlobalCommandPalette | Ctrl/⌘+K, Ctrl/⌘+Shift+P, search button |
| AiCopilotPanel (GlobalAiFloatingButton) | floating button, Ctrl/⌘+Shift+A |
| Help / tutorial | Ctrl/⌘+/ or ? |
| SessionTakeoverGuard | another session signs in |
| Toaster + Sonner | toasts |

Other shortcuts: Ctrl/⌘+N create (page primary action) · Ctrl/⌘+B toggle sidebar · Ctrl/⌘+S save · Ctrl/⌘+Shift+E export · Ctrl/⌘+Shift+I import · Esc closes palette/AI/mobile drawer.

---

## 4. Workspace pages — Core & CRM

> **Create-button wiring:** the command-bar primary action fires a `zodo:*` event the page listens for (e.g. `zodo:dashboard-create` → `/projects/add`, `zodo:leads-create` → Lead form). Without an event, `handleCreateShortcut` (App.tsx) routes `/client-list*` → `/client-list/add`, `/projects*` & `/kanban` → `/projects/add`, `/inspections*` → `/inspections/new`, else clicks the first visible "add/new/create" button. That's why many pages hide their own create button on desktop (`md:hidden`).

### 4.1 `/dashboard` — `pages/Index.tsx`
- **Own top bar:** search "Search jobs, clients, codes..." (results → `/projects/:id`, `/client-list/:id`, `/quotes?preview=:id`) · priority select (All / At Risk / Delayed / On Track / Completed) · **Create Roofing Job** → `/projects/add` · theme toggle · bell panel (**Mark all read**, item → actionUrl, **View all notifications**) · profile menu (**Profile settings** → `/profile`, **Workspace settings** → `/settings`)
- **Greeting:** "Good Morning/Afternoon/Evening, {name}" · dropdown "Send estimate?" → **New Estimate** (`/quotes?action=create`), **Email Client** (`/letterbox`), **Estimate History** (`/quotes`)
- **KPI cards (clickable):** Total Jobs → `/projects` · Jobs At Risk → `/projects` · Estimate Queue → `/quotes` · Inspections → `/inspections` · Pending Payments ($) → `/invoice`
- **Panels:**
  - **Active Jobs** (**View Jobs**) — 4 job cards: name, client, status badge, Location, Value, Crew, Deadline, category · ⋮ → edit · **View Job** · empty **Create roofing job**
  - **Recent Clients** (**View Clients**) — 5 rows: **Call**/**View Client**, **Create Estimate**, **View Jobs**, send icon · empty **Add client**
  - **Estimate Queue** (**View all**) — row → `/quotes?preview=:id` · empty **Create estimate**
  - **Inspections** (**View all**) — row → `/inspections/:id` · empty **Schedule inspection**
  - **Pending Payments** (**View all**) — row → `/invoice/:id`
- Footer Privacy / Terms · error **Retry**

### 4.2 `/tasks` — `pages/Tasks.tsx`
- **Header:** view switch List / Grid / Kanban · **Filters** (mobile) · CoachMark · **Add Task** (mobile; desktop via command bar)
- **Stat cards:** Total Tasks · To Do · In Progress · Overdue · Completed
- **Left sidebar:** Quick Filters (All Tasks, Starred, Today, Upcoming, Overdue) · Projects list (+ → `/projects/add`) · Categories (Roof Inspection, Roof Repair, Roof Replacement, Gutters & Fascia, Insurance Claim, Materials & Delivery, Permits & Paperwork, Customer Follow-up, Other) · "Show Completed" switch
- **Tabs:** All / To Do / In Progress / In Review / Completed · search "Search tasks..." · Sort by Due Date / Priority / Created Date / Title + asc/desc
- **List row:** checkbox, category icon, title, star, recurring icon, badges (project, priority, status/Overdue, subtasks, attachments, comments), due date, avatar · ⋮ **View Details**, **Edit Task**, **Add/Remove Star**, **Duplicate**, **Archive**, **Delete**
- **Grid card menu:** View / Edit / Delete · **Kanban:** column per status, drag to change status
- **Right column:** Task Overview donut · AI Suggestions card (**Accept**, **Reschedule**) · Focus Time card
- **Dialogs:** TaskFormDialog "Create/Edit Task" (Title*, Description, Status, Priority, Project, Category, Due Date, Estimated Time, Assignees, Subtasks, Tags, Recurring) · TaskDetailsDialog (**Delete**, **Edit Task**) · "Delete Task" confirm

### 4.3 `/leads` — `pages/Leads/AllLeads.tsx`
- **Own top bar:** search, priority (All/Hot/Warm/Cold), notifications, profile · breadcrumb Dashboard → Leads · title "All Leads"
- **Header:** Import icon · Export icon (CSV) · **Add Lead** (mobile) · CoachMark
- **Stat cards (with sparklines):** Total Leads · Hot Leads · Qualified · Won Deals · Total Value
- **Left rail:** AI Lead Intelligence · Quick Filters (All, New, Qualified, Hot, Won, Lost) · Leads by Source donut (click filters)
- **Toolbar:** tabs All/New/Qualified/Hot/Won/Lost · list/grid · search "Search leads..." · selects Source / Status / Temperature · Sort (Date Added, Lead Score, Value, Name) · filter chips + **Clear all** · mobile "Filters" drawer
- **Bulk bar:** Email · Add Tags · Assign · Status ▸ · Temp ▸ · Export · Delete
- **Table:** ☐, Lead, Company, Phone, Status, Score, Value, Assigned To, Created, Actions · icons View (side sheet), Edit, Send Email · ⋯ **View Details**, **Edit**, **Duplicate**, **Send Email**, **Call**, **Schedule Follow-up**, **Delete**
- **Grid card:** name, company, temperature/status badges, Lead Score bar, Potential Value, assignee · menu View / Edit / Send Email / Call / Delete
- **Bottom analytics:** Lead Activity (7 days) · Conversion Rate donut · Top Sources · Recent Leads (**View All**) · "Grow your business" **Add New Lead**
- **Dialogs/sheets:**
  - **LeadFormDialog** "Add New Lead/Edit Lead" (shared with Pipeline) — tabs Basic Info · Property · Service · Qualification · Insurance (conditional) · Assessment · Lead Details · **Cancel / Previous / Next / Add Lead (Update Lead)**
  - **Lead quick-view sheet** — contact, value, assignee, property & service, notes · **Full Details** → `/leads/:id`, **Edit**
  - **ScheduleMeetingDialog** (on status → QUALIFIED or Schedule Follow-up) — Online/Offline, Title, Date, Time, Duration, Link/Location, Notes
  - "Delete Lead" · "Potential Duplicate Detected" (**Merge** / **Create Anyway**) · "Assign Selected Leads" · "Add Tags" · drawer "Filter Leads"
  - ComposeEmailSheet

### 4.4 `/leads/pipeline` — `pages/Leads/Pipeline.tsx`
- **Own top bar:** search, priority, **Create Roofing Job**, notifications, profile
- **Header:** "Sales Pipeline" + LIVE chip · KPIs Total Leads / Pipeline Value / Won · search · **Filter** popover (Temperature, Lead Source, **Clear Filters**) · **Add Lead**
- **Columns:** New Leads · Contacted · Qualified · Proposal Sent · Negotiation · Won · Lost (header: count, total $, **+**; empty "No leads in this stage" + **Add Lead**)
- **Lead card:** avatar, name, company, temperature chip, value, Score % bar, assignee, days in stage · click → `/leads/:id` · menu **View** (slide-over) / **Edit** / **Delete** ⚠️ no confirm · drag between columns (→ Won opens Convert dialog, → Qualified opens Schedule Meeting)
- **Slide-over "Lead Details":** Deal Value, Lead Score, contact info, details · **Send Email**, **Call**
- **Dialogs:** "Convert Lead to Client" (Individual/Company, "Create Primary Contact", summary, **Convert to Client**) · Schedule Meeting · LeadFormDialog · mobile FAB

### 4.5 `/leads/:id` — `pages/Leads/LeadDetailPage.tsx`
- **Header:** breadcrumb, back, name + status/temperature badges, "Assigned to" · **Call**, **Email**, **WhatsApp**, **View Client** (if converted) / **Convert**
- **Banners:** "Ready to convert?" **Convert to Client** · "Lead Converted" **View Client**
- **Stat cards:** Deal Value · Temperature · Lead Source · Lead Age · anchor tabs Info / Notes / Activity
- **Cards:** Contact Information · Property & Service · Qualification & Budget · Insurance & Assessment (**+ New Claim**) · Related Deals (**View All →**) · Project Tasks · Quotes · Emails (**Open Zodo Mail →**) · Inspections (**+ New**, edit, delete) · Insurance Claims (**+ New**, edit, delete) · Documents (Download) · Notes (**Save Note**) · Recent Activity · Tags
- **Mobile bar:** Call / Email / Edit (→ `/leads` with edit state)
- **Dialogs:** ConvertLeadDialog · New/Edit Inspection (InspectionEditor) · InsuranceClaimFormDialog (Claim Number, Status, ACV, Depreciation, RCV, Deductible, Supplement fields, Mortgage fields, Notes) · ComposeEmailSheet

### 4.6 `/leads/sources` — `pages/LeadSources/LeadSources.tsx`
- **Header:** "Lead Sources" · **Export** · ⚙ Integration settings → `/workspace/integrations` · add via command bar / **Add Your First Source** / FAB / suggested cards
- **Stat cards:** Total Sources · Active Sources · Total Leads · Converted · Revenue Generated · Conversion Rate
- **"Lead Sources Overview" source card:** name, status badge (Connected/Disconnected/Connecting/Error/Expired), Paused badge, Leads, Revenue · menu **View Details**, **Edit**, **Test Connection**, **Pause/Resume**, **Delete** · suggested "Not added" cards
- **Leads by Source donut** · **All Lead Sources table** (search, Type & Status filters; Source Name, Type, Status, Leads, Converted, Revenue, Conversion Rate, Trend, Actions)
- **Top Performing Sources** & **Insights** cards
- **AddSourceDialog** (5 steps): Choose Source Type → Details (name, description, cost/lead, budget, type config) → Lead Assignment (Manual / Round Robin / Load Balanced) → Automation (Welcome Email, Follow-Up Task, Notify Rep) → Review · **Create Source**
- "Delete Lead Source" confirm

### 4.7 `/lead-sources/:id` — `LeadSourceDetail.tsx`
Breadcrumb · **Test** · **Pause/Resume** · hero stats (Total Leads, Conversion Rate, Revenue, Last Lead) · tabs **Settings** (name, description, cost, budget, Auto-Assign, Welcome Email, Notify Rep, **Save Changes**) · **Connection** (Webhook URL copy, Secret **Regenerate**, API Endpoint, read-only meta) · **Logs** (event list).

### 4.8 `/inspections` — `pages/Inspections/InspectionList.tsx`
- **Header:** Export icon · **Schedule Inspection** → `/inspections/new`
- **Stat cards:** Total Inspections · This Week · Pending Report · Completed · Follow Up
- **Filters:** chips All / Today / This Week / Pending Report / Completed · search · Inspector, Status, Inspection Type, Damage/Claims selects · bulk Clear / Delete
- **Table:** ☐, Inspection ID, Client, Address, Inspector, Type, Date/Time, Status, Damage Rating, Actions · row → detail · icons **View PDF**, **Edit** · ⋯ **View Report**, **Email Report**, **Delete** · mobile cards
- **Dialogs:** "Delete inspection(s)?" · Inspection Report Preview

### 4.9 `/inspections/new` — `InspectionForm.tsx`
**Back** · **Preview Report** (print) · **Save Draft** · **Complete Report** · InspectionEditor body · side cards Report Progress / Report Summary / Inspection in Progress.

### 4.10 `/inspections/:id` — `InspectionDetail.tsx`
- **Header:** **Back** · "Inspection Report" · **Generate PDF** · **Save Draft** · **Complete**
- **Cards:** Customer (tel/mailto, insurance, Claim#) · Damage Summary (Severity, Rating, chips Hail/Wind/Flashing/Gutter/Deck) · Inspection Details · Roof Measurements (EagleView / Hover / Manual + 9 fields) · Damage Assessment (Roof Field, Flashings, Ridge/Hip, Gutters, Ventilation, Decking) · Roof Photos (**Upload Photos**/**Add Photo**) · Inspector Notes · Recommendation (Full Replacement / Partial Repair / No Action)
- **Footer:** **Generate Estimate** → `/roof-estimator` · **Schedule Adjuster Meeting** ⚠️ no-op · **Save Report** · **Cancel**

### 4.11 `/insurance-claims` — `pages/InsuranceClaims.tsx` (read-only)
**Manage claims in Leads** → `/leads` · stat cards Total claims / In review / Approved / Claim value · search + status select · table Claim, Customer, Status, RCV/ACV, Supplement, Updated, → `/leads/:leadId` · mobile cards **Open lead**.

### 4.12 `/client-list` — `pages/ClientList.tsx`
- **Header:** "Client Directory" · **Add Client** (mobile) · bell · **Export ▸ Export as CSV** · **Import**
- **Stat cards:** Total Clients · Active Clients · Total Revenue · Outstanding · Revenue Generated · Conversion Rate
- **Analytics strip:** Clients by Status donut · Top Lead Sources (**View All**) · Recent Activity · Revenue Overview
- **Toolbar:** search · Status & Category selects · **Filters** · chips + **Clear** · **Columns** · List/Grid · refresh · bulk **Delete**
- **Table:** ☐, ★, Client, Owner, Status, Category, Balance, Revenue, Last Contact, Tags, Phone, Actions · icons View / Edit · ⋯ **Send Email** ⚠️, **Call Client** ⚠️, **Duplicate** ⚠️ (no-ops), **Delete**
- **Grid card:** name, status, Revenue, Balance, ★ · menu View Details / Edit / Delete · pagination

### 4.13 `/client-list/add`, `/client-list/:id/edit` — `pages/AddClient.tsx`
Header **Cancel** / **Save Client** (**Update Client**) · section cards: Basic Information (logo, name*, type, email, phone, status, owner) · Business & Tax Details · Billing Address · Internal Notes · Primary Contact · Financial Settings (credit limit, payment terms, currency) · Property & Service · Roof & Insurance · Ownership & Secondary Contact · Categorization · side cards Editing Mode / Quick Tips · mobile sticky Cancel/Save.

### 4.14 `/client-list/:id` — `pages/ClientDetail.tsx`
- **Header:** name + DNC badge · **Call** · **Email** · **WhatsApp** · **Add Note** · **Create Deal** → `/projects/add` · ⋯ **Edit Client**, **View on Map**
- **Stat cards:** Total Deals · Open Tasks · Total Revenue · Last Contacted
- **Cards:** Contact Information (✏️ Edit) · Deals (**View All →**, **Create New Deal**) · Tasks (**View All →**, toggle, **Add New Task**) · Financial Summary (**View Details →**; Total Revenue, Open/Overdue Invoices, Outstanding, Lifetime Value) · Property Details · Inspections (**+ New**) · Recent Activity · Documents (**Upload Document** → `/filemanager`) · Lead & Source · Internal Notes (**+ Add Note**)
- **Modals:** Add New Task (Title, Due Date, Priority) · New/Edit Inspection · ComposeEmailSheet · mobile bar Call/Email/Edit

### 4.15 `/contacts` — `pages/ClientContactList.tsx`
- **Header:** "Client Contacts" · **Add Contact** · bell · **Export** · **Import**
- **Stat cards:** Total Contacts · Client Contacts · Lead Contacts · Primary Contacts + Contacts by Type donut
- **Toolbar:** search · Type (Client/Lead/Partner/Vendor) · Filters drawer · Columns · table/grid · refresh · bulk **Delete** ⚠️ no-op
- **Table:** ☐, ★, Contact, Company, Role, Email, Phone, Last Contact, Type, Actions · icons Email/Call · ⋯ **View Details**, **Edit Contact**, **Delete**, **Schedule Meeting** ⚠️, **Send Message** ⚠️, **Copy Email** ⚠️, **View LinkedIn** ⚠️
- **ContactDialog:** name*, Company, Type, Job Title, Department, email*, Office Phone, Mobile, LinkedIn, Primary toggle

### 4.16 `/clients/groups` — `pages/ClientGroups.tsx`
- **Header:** **Export** · **Import** · **Create Group**
- **Stat cards:** Total Groups · Total Clients · Avg Group Size · Total Revenue · Top Group · Avg Revenue
- **Toolbar:** search · type · sort (Name/Members/Revenue/Date Created) · grid/list
- **Group card:** name, auto-update icon, Members, Total Revenue, Avg Revenue · menu **View Details**, **Manage Members**, **Edit Group**, **Duplicate**, **Email Group**, **Export Members**, **Delete**
- **Dialogs:** GroupFormDialog (name*, description, type, icon, color, auto-membership rules) · ManageMembersDialog · GroupDetailsDialog (stats, rules, members table, **Email Group**/**Export**/**Edit Group**) · "Delete Group"

### 4.17 `/crm` — `pages/CRMPage.tsx` ⚠️ a public marketing landing page behind a workspace permission guard
Nav (Features, Pricing, Reviews, FAQ, **Sign In**, **Start Free Trial**) · hero (**Start 14-Day Free Trial**, **Watch Demo** ⚠️ no-op) · 8 feature cards · "See How It Works" tabs · pricing toggle + 3 plans · testimonials · integrations (**View All Integrations** ⚠️) · FAQ · final CTA (**Talk to Sales** ⚠️) · footer.

### 4.18 `/projects` (+ `/active` `/archived` `/templates`, `/jobs/*`) — `pages/Projects.tsx`
- **Header:** breadcrumb CRM › Roofing Projects · refresh · **Create Roofing Job** (→ **Create Template** on Templates tab)
- **Tabs:** Active · Archived · Templates
- **Stat cards:** Total Jobs · In Production · Completed · Contract Value · Actual Cost · Gross Profit
- **Toolbar:** search · Stage (Inspection, Estimate, Insurance, Permit, Production, Quality Check, Completed, Invoiced) · Job Type · Priority · Clear · view Kanban / Grid / List · selection bar
- **Kanban:** column per stage, drag to move; missing linked record → "Create estimate/inspection/invoice first?" dialogs
- **Project card:** name, client, code, stage, priority, site, due, Contract, Gross Profit, progress % · menu **View Details** / **Edit** / **Archive**
- **List:** ☐, Project, Stage, Priority, Contract, Profit, Site, Due, Progress, actions
- **Templates table:** Name, Job Type, Tasks Count, Created By, Last Updated · **View**, **Edit**, **Use Template** (→ `/projects/add?templateId=`), **Delete**
- **Dialogs:** Template dialog (name, job type, timeline, crew size, task list) · "Archive roofing job?"

### 4.19 `/projects/add`, `/projects/:id/edit` — `ProjectCreateWizard.tsx` → `components/projects/ProjectWizard.tsx`
Chrome: **Back to Projects** · completion progress · clickable step list · footer **Save Draft** / **Back** / **Next** / **Create Project** (**Update Project**).
1. **Client & Job Site** — existing/new client, client search, job site address, access notes, map preview
2. **Basic Information** — Project Name*, Type*, Property Type*, Priority*, Pipeline Stage*, Description, Tags
3. **Job Details** — roof type/material/squares/pitch/stories/layers/features, shingle & material, additional work, permit details
4. **Insurance** — insurance job?, company, claim status/numbers, date of loss, deductible, approved amount, adjuster
5. **Financial & Schedule** — Contract Value*, cost estimates, computed profit/margin, payment terms, warranty, dates
6. **Assignment & Review** — PM*, Sales Rep, crew, notification toggles, post-creation actions, notes, Full Summary Review

### 4.20 `/projects/:id` — `pages/ProjectDetail.tsx`
- **Header:** **Back to Board** · **Edit Job**
- **KPI cards:** Contract Value · Estimated Cost · Actual Cost · Gross Profit · Profit Margin · Progress
- **Tabs:**
  - **Overview** — Financial Visibility · Invoice Preview (**Review & Send Invoice** / **Update Job Costs**, invoice table) · Production · Field Snapshot
  - **Tasks** — **Add Roofing Task**, suggestion chips, stats, task cards
  - **Files** — **Manage Files** → `/filemanager?projectId=`
  - **Timeline** — Activity Timeline
- **Right sidebar:** Job Summary · Automated Stage select · Stage Progress rail · Quick Actions (Update Job Costs, Add Roofing Task, Manage Files, Operations Board)
- **Dialog "Add Roofing Task":** Name, Description, Priority, Status, Due Date, Assign To

### 4.21 `/kanban` — `pages/Kanban.tsx`
- **Own top bar:** search · priority · Filters drawer · CoachMark · bell · user
- **Hero:** "Kanban Board" · KPI tiles Total Tasks / To Do / In Progress / Review / Done
- **Columns:** To Do · In Progress · Review · Done (header **+**, drag & drop)
- **Task card:** title, description, tags, assignee, due · ⋯ **Edit Task**, **Move to …**, **Delete Task**
- **TaskDialog:** Title*, Description, Status, Priority, Assignee, Due Date, Tags · "Delete Task" confirm

---

## 5. Workspace pages — Finance, Team & Communication

### 5.1 `/invoice` — `pages/Invoice.tsx`
- **Header:** refresh · **Export** (CSV) · **New Invoice** → `/invoice/create` · mobile filter drawer + FAB · offline banner
- **KPI cards (sparklines):** Total Invoiced · Paid · Pending · Overdue · Collection Rate
- **Filters:** search "Search invoices..." · Status (Draft, Sent, Viewed, Paid, Partially Paid, Overdue, Cancelled) · Period (Today … This Year) · **Clear** · List/Grid · page size + pagination
- **Table:** ☐, Invoice, Client, Due Date, Status, Amount, Actions · icons Send (draft), Record payment, Download · row → `/invoice/:id`
- **Row menu:** **View Invoice**, **Edit Invoice**, **Duplicate**, **Send Invoice**, **Record Payment**, **Download PDF**, **Print**, **View History** ⚠️ (just opens invoice), **Delete**
- **Grid card:** invoice #, client, status, Total Amount, Due Date, **Send**, **PDF**, menu
- **Bulk bar:** **Send** · **Delete**
- **Right sidebar:** Revenue card · Overdue alert (**View Overdue**) · Quick Actions (**Create Invoice**, **Create Quote**, **Record Payment**, **Generate Report** → `/reports/revenue`, **Invoice Settings** → `/settings/billing`) · Recent Activity (**View All**) · Payment Methods bars · Pro Tip (**Configure Reminders →**)
- **Dialogs:** Record Payment (invoice picker, totals, amount, method tiles Bank Transfer/Cash/Card/UPI/Cheque, notes) · Send Invoice (recipient, message) · Delete Invoice · demo preview · mobile filter drawer

### 5.2 `/invoice/:id` — `pages/InvoiceDetail.tsx`
- **Header:** back · number + status · **Send** · **Record Payment** · **PDF** · **Duplicate** (→ edit copy) · mobile sticky bar
- **Online payment panel:** refresh · **Create payment link** · **Email invoice with payment link** · link field
- **KPI cards:** Total Amount · Amount Paid · Amount Due · Due Date
- **Content:** Billed By · Billed To · Invoice Items table (#, Description, Qty, Rate, Amount) · totals · Notes · Terms & Conditions · Activity
- **Drawer:** Record Payment (Amount, Method, Notes)

### 5.3 `/invoice/list` — `components/invoices/InvoiceList.tsx` (legacy, simpler)
**Create New Invoice** · table Invoice #, Client, Date, Status, Amount (CAD), Actions (Download, ⋮ **Update** / **Delete** via native `confirm()`). No filters, stats, loading or empty states.

### 5.4 `/invoice/create`, `/invoice/:id/edit` — `components/invoices/CreateInvoice.tsx`
- **Header:** back · **Preview** · **Download PDF** · **Save Draft** (**Save Changes**) · **Save & Send** (**Update & Send** / **Review & Send**) · "Due in N days" chip
- **Sections:** Invoice Details (number, dates, terms, currency, tax province, GST/PST/HST) · Billed By · Billed To (**New Client**, client search, **Add New Client**) · Invoice Items (Quick Add chips, table, **Add Line Item**) · Notes & Terms · Invoice Summary (discount $/%) · Additional Options (Payment Reminders, Recurring + Frequency) · Digital Signature ⚠️ static · Live Preview panel (print, download)
- **"New Client" dialog:** full client form · **Save Client**

### 5.5 `/payments` — `pages/Payments.tsx`
- **Create view (default):** header **Save Draft** · **Record Payment** · **Email Receipt Unavailable** ⚠️ disabled
  1. Payment Information — Invoice*, Payment Date*, Method tiles (Credit Card, Bank Transfer, E-Transfer, Other), Reference (copy), Amount*, Notes, Upload ⚠️ disabled
  2. Apply Payment — "Apply to Invoice Balance" · Custom Allocation ⚠️ disabled
  3. Receipt & Communication — ⚠️ both disabled
  - Aside: Payment Summary · Recent Payments (**View All**) · Need Help? (**Contact Support** → `/support/faq`) · feature tiles
- **History view:** **Create Payment** · KPI cards Filtered Payments / Filtered Volume / Visible This Month · search + Method filter · table Date, Client, Invoice, Method, Reference, Amount, ⋯ (**View**, **Edit**, **Delete**) · Previous/Next
- **Dialogs:** Record/Edit Payment · Payment Details (**View Invoice**, **Edit**) · "Delete this payment?"

### 5.6 `/quotes` ("Estimates") — `pages/Quotes.tsx`
- **Header:** "N quotes · Pipeline value $X" · **Refresh** · **Export** · **New Quote** · `?action=create` / `?quoteId=` deep links
- **AI Insights strip:** dismissible cards
- **KPI cards:** Total Pipeline · Signed Value · Pending · Win Rate · Avg. Value · Expiring Soon
- **Filters:** search · Status (Draft, Sent, Viewed, Accepted, Signed, Rejected, Expired) · Date · list/grid · mobile tabs
- **Table:** ☐, Quote, Client/Lead, Valid Until (days left), Status, Amount, Actions · icons Send for Signature, Convert to Job
- **Row menu:** **View Quote**, **Edit Quote**, **Duplicate**, **Send for Signature**, **Download PDF** ⚠️ no-op, **Print** ⚠️ no-op, **Convert to Job** (→ `/projects/:id`), **Delete**
- **Grid card:** data + Total · primary **Send for Signature** / **Convert to Job** / **View** · secondary **Edit**
- **Bulk bar:** **Send for Signature** · **Delete Selected** · **Clear Selection**
- **Dialogs:** Create/Edit Quote (Title*, Project, Send To Client/Lead, Email, Company, Valid Until, Priority, Line Items + **Add Item**, totals, Attach Roof Estimate PDF, Notes, Terms) · Quote detail (**Delete**, **Send for Signature**, **Convert to Job**, **Edit**) · Delete Quote · mobile filter drawer

### 5.7 `/quote/:token`, `/estimate/sign/:token` — `pages/PublicQuoteView.tsx` (client-facing)
Header (company, "Estimate Contract", status) · Client/Project Details · Scope of Work · Roof Assessment (area, pitch/type, AI total, $/sq ft, confidence, stories/layers) · photo gallery · material scenario · materials & line-item tables · totals · Contract Status · **Signature Section** (Full Name, **Draw**/**Type Signature**, **Clear Signature**, agreement checkbox, **Sign Contract** / **Reject Estimate**) · states Active / Rejected / Expired / Unavailable.

### 5.8 `/time-tracking` — `pages/TimeTracking.tsx` ⚠️ mock data only
- **Header:** view tabs List / Weekly / Calendar ⚠️ no-op · **Export** menu (CSV / PDF / Excel / Generate Report) ⚠️ all no-op · **Add Entry**
- **KPI cards:** Today · This Week (% of 40h) · This Month · Billable · Earnings
- **Active Timer card:** "What are you working on?", Project, Task, Billable switch, Start/Pause/Resume/Stop
- **Left:** Weekly Overview chart · Project Breakdown (**View All** ⚠️, menu items ⚠️ no-op)
- **Time Entries table:** search · period · filter icon ⚠️ · grouped rows · menu **Continue**, **Edit**, **Duplicate**, **Delete**
- **Dialog:** Add/Edit Time Entry (Description, Project*, Task, Date*, Start*, End*, Billable, Hourly Rate)

### 5.9 `/employees`, `/employees/all` — `pages/employees/AllEmployees.tsx` (admins only; others → attendance)
- **Header:** **Export** · **Add Employee** · mobile FAB
- **KPI cards:** Total Employees · Active · On Leave · Offline · Departments
- **Filters:** search · Department · Sort · filter sheet (Department, Status, Employment Type) · Grid/Table · `?department=`
- **Employee card:** avatar, name, position, department pill, email, phone, Joined, Type, **View Profile** · ⋮ **View Profile**, **Edit Employee**, **Remove Employee**
- **Table "Employee Directory":** ☐, Employee, Department, Status, Type, Join Date, Contact, ⋮
- **Bulk bar:** Clear · **Send Email** · **Export** · **Delete**
- **Right rail:** Team Overview donut · Departments (**View All**) · Quick Actions (**Add New Employee**, **Download Directory**) · Need Help?
- **Dialogs:** AddEmployeeDialog (tabs Basic Info / Employment / Address / Emergency / Crew Portal) · EmployeeDetailPanel slide-over (Overview / Details / Documents; **Upload Document**, **Send Email**, **Schedule Meeting**) · Schedule Meeting · ComposeEmailSheet · delete confirms

### 5.10 `/employees/departments` — `Departments.tsx`
- **Header:** **Export** · **Add Department**
- **KPI cards:** Total Departments · Total Employees · Total Budget · Department Heads + Overview panel (Active/Inactive)
- **Filters:** search · Status · Head · Sort · grid/list
- **Department card:** name, Employees, Budget, distribution bar, Department Head · ⋮ **View Employees** (→ `/employees?department=`), **Edit Department**, **Delete Department** ⚠️ no confirm
- **Dialog:** Create/Edit Department (Name, Code, Description, Head, Annual Budget, Color)

### 5.11 `/employees/attendance` — `Attendance.tsx`
- **Header:** **Refresh Location** · **Export Report** · GPS badges
- **KPI cards:** admin hero (Today's Attendance %, Present, No Check-In, Late, On Leave, Half Day) + Present Today / No Check-In / Late Arrivals / On Leave
- **Tabs (admin):** Overview · Records · Calendar · My Attendance
- **CheckInOutCard:** Location Capture (**Refresh**), Office/Remote tiles, **Check In From Office** / **Check In Remotely**, **Take a Break** / **End Break**, **Check Out**
- **Records:** search + Employee / Date Range / Status / Location filters · table Employee, Date, Check In, Check Out, Work Hours, Overtime, Status, Location, Actions (**View Details**, **Edit Record**)
- **Calendar:** employee select + month calendar → details
- **Dialogs:** Attendance Details (with **Open on map** links) · Edit Attendance Record

### 5.12 `/employees/leave-requests` — `LeaveRequests.tsx`
- **Header:** **Export** · **Request Leave**
- **KPI cards:** Pending Requests · Approved This Month · Rejected This Month · Currently On Leave
- **Filters:** tabs All / Pending / Approved / Rejected · cards/table · search · Leave Type · Status
- **Leave card:** employee, type, From/To, days, reason · admin **Reject** / **Approve** ⚠️ no confirm or reason · ⋮ **View Details** ⚠️ toast only, **View Attachments** ⚠️ no-op
- **Side:** Leave Calendar · Leave Balance · Quick Actions (**Request Time Off**, **View Pending**, **View Approved**) · Upcoming Leaves
- **Dialog "Request Time Off":** Leave Type, Start, End, Reason · **Submit Request**

### 5.13 `/users` — `pages/Users.tsx`
- **Header:** "User Management" · search · **Invite Users** · **Add User** (mobile) · bell · profile
- **Hero stats:** Total Users · Active Users · Online Now · Pending Accounts (⚠️ "12%/8% vs last month" hard-coded)
- **Tabs:** All Users · Roles · Departments · Activity Log
- **All Users:** filters (Role, Status, Department), grid/list, bulk **Actions** (Activate / Deactivate / Suspend)
  - **User card:** avatar + online dot, name, position, role, status, department, metrics (Task Logs, Project Logs, Logins) · ⋮ **View Profile**, **Edit User**, **Send Email**, **Reset Password**, **Change Status ▸**, **Suspend User**
- **Roles tab:** **Create Role**, role cards (Edit / Duplicate / Delete) · **Departments tab:** **Add Department**, cards (Edit / View Members / Delete) · **Activity Log:** action filter, **Export**, table
- **Right rail:** Quick Actions (Add New User, Invite Users, Manage Roles, Manage Departments) · Role Distribution donut · Recent Invites ⚠️ static · **View Help Center**
- **Dialogs:** Add/Edit User (+ Send Invitation Email) · Create/Edit Role (permission checkboxes) · AddDepartmentDialog · User profile (Overview / Activity / Permissions; **Manage Permissions**, **Change Role**) · Invite Team Members (emails, role tiles, **Send Invitations**) · SuspendUsersDialog · delete confirms

### 5.14 `/roles` — `pages/roles/RolesPage.tsx`
- **Header:** **Export** · **New Role** (mobile; desktop via command bar)
- **KPI cards:** Total Roles · Total Permissions · Users Assigned · Custom Roles
- **Tabs:**
  - **Roles** — inline Create form · search · **All Status** ⚠️ no-op · **+** · refresh · role card (name, system badge, Access Level %, users, permissions, created; **Permissions**, **Duplicate**, **Delete** ⚠️ no confirm)
  - **Permission Matrix** — role select, **Save Changes**, grid Module × View/Create/Edit/Delete
  - **User Assignments** — search, role filter, table (inline Role select, **Suspend/Activate**)
  - **Audit Log** — **Export Log** ⚠️ placeholder
- **Right rail:** Permissions Overview · Quick Actions (New Role, Edit Permissions, Assign Users, Export Roles)

### 5.15 `/letterbox` ("Zodo Mail") — `pages/LetterBoxPage.tsx`
- **No mailbox:** "Set Up Your Mailbox" · **Set Up My Mailbox**
- **Header:** **My Mailbox** · search (Ctrl+K) · **Refresh** · **Live Sync** · **Compose** · bell · profile
- **Sidebar:** **Compose** · folders Inbox, Starred, Snoozed, Important, Sent, Drafts, All Mail, Archive, Spam, Trash · Labels (Work, Personal, Clients, Finance, Urgent, Social; **+**) · Storage Used (**Manage Storage**)
- **Stat tiles:** Inbox · Important · Sent · Storage
- **List:** select-all, refresh, bulk Archive/Delete, search, filter/sort menu · email row (star, sender, subject, clip, labels, time; hover Archive/Delete/Mark read)
- **Reader:** Close, **Ask ZodoBot**, Archive, Delete, Mark read · More (**Print**, **Download**, **Labels ▸**, **Mark Important**, **Snooze**, **Move to Spam/Inbox**, **Delete Permanently**) · **Reply** / **Reply All** / **Forward**
- **Dialogs:** Compose (To/Cc/Bcc, Subject, rich editor, Track opens, **Save Draft**, **Send ▾** Send Now / Schedule Send) · My Mailbox (SMTP + IMAP, **Save Mailbox**) · permanent-delete confirm

### 5.16 `/chats` — `pages/Chat.tsx`
- **Sidebar:** **+ New Chat** · menu (New Group, Archived Chats, Starred Messages, Settings) · search · pills all / unread / groups · conversation row (avatar, last msg, time, unread) · row menu **Pin**, **Mute**, **Delete** ⚠️ no confirm
- **Chat header:** **Voice Call** (tel:) · **Video Call** (Google Meet) · **Contact Info** · ⋮ Pin, Mute, Search in Chat, Archive, Delete
- **Message bubble:** Reply, React ⚠️ toast only · menu Copy, Forward, Star, Edit, Delete · attachments
- **Input:** attach menu (Photo & Video, Document, Location, Contact) · "Type a message..." · Send / voice
- **Info panel:** Call / Video / Email · Contact Details · Shared Media · Shared Files · Chat Settings
- **Dialog "New Conversation":** Direct Message / Group Chat tabs · **Create Group**
- Empty: "Welcome to Messages" **Start New Chat**

### 5.17 `/calendar` — `pages/Calendar.tsx`
- **Toolbar:** prev/next · **Today** · Month / Week / Day / Agenda · settings icon
- **KPI cards:** Total Events · Meetings · Focus Time · This Week · Next Free Slot · dismissible smart alerts
- **Left:** AI Schedule Intelligence · Upcoming Events (**View All**, **Schedule Event**) · Focus Time ring
- **Views:** month day cells (+ add), week/day/agenda event cards → details
- **Right:** Overview · AI Suggestions (**Add Event**, **View Agenda**) · Quick Add Event · analytics (Weekly Activity, Events By Type, Productivity Score, Time Distribution)
- **Dialogs:** Event editor (Quick Templates, type tabs Meeting/Event/Task/Reminder, Title*, participants, date/time, online + link, location, rich description, More Options: category, color, duration, priority, private, notes; **Create/Update {Type}**) · Event details (**Join**, **Delete**, **Edit Event**) · Calendar settings · Delete Event

### 5.18 `/filemanager` — `pages/FileManager.tsx`
- **Header:** breadcrumbs · **Sync** · **Upload Files** (+ drag-drop) · **New Folder** · bell · profile
- **Left nav:** My Storage · Recent · Starred · Shared · Trash · Tags (+ ⚠️) · Storage breakdown · **Upgrade Storage** ⚠️
- **KPI cards:** Total Files · Storage Used · Shared Files · Starred Items
- **Filters:** search · File Type menu ⚠️ no handlers · sort (Date Modified, Name, Size) · grid/list
- **Bulk bar:** **Download** ⚠️ · **Share** ⚠️ · **Restore** · **Delete (Permanently)**
- **Folder card/row:** color, name, count, star · menu **Open**, **Share**, **Rename** ⚠️ placeholder toast, **Move to** ⚠️, **Delete** (Trash: Restore / Delete Permanently)
- **File card/row:** icon/thumbnail, name, size, date, download, star · menu **Preview**, **Download**, **Share**, **Rename** ⚠️, **Move to** ⚠️, **Delete**
- **Dialogs:** Create New Folder (name, color) · Share (link, access type, people, privacy; **Share** ⚠️ no-op) · File preview · delete confirms

### 5.19 `/documents` — `pages/Documents.tsx` ⚠️ mock data only (not in sidebar)
**Refresh** · **Upload** · AI Insights strip · KPI cards Total Files / Storage Used / Shared Files / Starred · Quick Access Folders (Contracts, Proposals, Invoices, Marketing, Reports, Templates) · search + Category + Type · table/grid · bulk Download/Delete · row menu (**View Details**, **Download** ⚠️ toast only, **Copy Link** ⚠️ unrouted URL, **Share/Unshare**, **Delete**) · Upload dialog ⚠️ fake · details dialog.

### 5.20 `/notifications` — `pages/Notifications.tsx`
- **KPI cards (click to filter):** Unread · Starred · Total · Archived
- **Banner:** **Manage Preferences** → `/settings/notifications`
- **Filters:** search · tabs All / Unread / Read / Starred · Category menu (Payments, Projects, Clients, Meetings, System Updates) · **Mark All Read**
- **Bulk bar:** **Mark Read** · **Archive/Unarchive** · **Delete** · **Clear**
- **Notification item:** unread dot, type icon, title, "New" badge, message, category pill, time, checkbox, star · click → target route · ⋮ **Mark as Read/Unread**, **Archive**, **Delete** ⚠️ no confirm
- **Right rail:** Notification Insights donut (**View Full Insights** → `/analytics`) · Quick Filters · **Enable Notifications**

---

## 6. Workspace pages — Settings, AI, Analytics, Support, Auth

> Every workspace page also works under `/demo/*` (see 6.17).

### 6.1 `/settings` (+ `/general` `/company` `/billing` `/email` `/security` `/notifications` `/team`) — `pages/settings/SettingsPage.tsx`
**Shared chrome:** breadcrumb "Settings › {tab}" · title "Workspace Settings" · tab status chip · desktop side-nav (promo card + General · Company Profile · Billing & Plans · Email Settings · Security · Notifications · Team Management · Integrations → `/workspace/integrations`) · mobile index (Workspace: General/Company/Billing · Communication: Email/Integrations · Security & Team: Security/Notifications/Team) + "Back to settings" · load-error banner **Try again** · every save → AlertDialog "Are you sure?" (**Cancel** / **Confirm changes**) · no-permission → "Access restricted". ⚠️ bare `/settings` opens **Email** tab, not General.

| Tab | Cards & fields | Buttons |
|---|---|---|
| **General** | "General Preferences": Organization name, Language (EN/FR/ES/DE/HI), Timezone, Currency (CAD/USD/EUR/GBP/INR), Date format, Workspace theme Light/Dark | **Save changes** |
| **Company** | Hero "Your brand, everywhere" · "Company Profile": logo (PNG/JPG/WEBP/SVG ≤2MB), Company name, Primary domain, Company email, Phone, Tax ID, Address (autocomplete) | **Upload logo** (confirm), **Save changes** |
| **Billing** | BillingPlanSelectionNotice (plan mismatch / stale renewal) · "{Plan} Plan" card: Monthly/Yearly toggle, plan cards (name, desc, "Current", price, "10% off", Users/Contacts/Storage/API limits, features), selection bar · stat cards: Current rate, Total paid, Selected plan price, Next billing date · "Usage Tracking" bars · "Billing Invoices" rows (status pill, amount — no actions) | **Refresh payment status**, **Manage subscription in Stripe**, **Continue to Stripe** |
| **Email** | Info card "Currently connected as …" · "Personal SMTP Configuration": host, port, username, password (show/hide, "Replace SMTP password"), encryption (SSL/TLS, STARTTLS, NONE), sender name/email, signature · "Personal IMAP Configuration": host, port, username, password, encryption · "Test Email & Templates": test address, template list (default TEAM_INVITE), editor Subject / HTML body / Plain text | **Save changes** ×2 (save + connection test), **Send test email**, **Save template** |
| **Security** | Hero (2-step required/optional, N active sessions) · "Security Policy": Require email two-step toggle, Password min length, Session timeout, IP whitelist · "Active Sessions" rows (device, Current badge, browser/IP/location, last active) · "Audit Log" rows | **Save changes** (enabling 2FA → TwoStepDialog: Verification code, **Cancel**/**Verify**), **Revoke** per session (disabled on current), **Export CSV** |
| **Notifications** | "Notification Preferences" toggles: Email, Push, Desktop (browser permission), Notification sound, Weekly digest, Product updates | **Save changes** |
| **Team** | "Invite Team Members": Email, First name, Last name, Phone, Role · "Team Directory" rows (initials, name, email, status, last login, inline Role select) | **Invite member**, **Suspend** → SuspendUsersDialog ("Reason for suspension" ≥3 chars, **Cancel**/**Suspend access**) |

### 6.2 `/settings/integrations`, `/settings/integrations/whatsapp`, `/integrations/whatsapp` — `WhatsAppIntegrationPage.tsx`
Placeholder ("Connection setup is not available yet"). Header "Integrations Hub" · hero "Connect with customers. From one workspace." · provider cards Meta WhatsApp Business (**Connect Meta** ⚠️ disabled) · Twilio WhatsApp (**Connect Twilio** ⚠️ disabled) · rail "Connection status" + "Need help?" **Contact Support** → `/support/tickets`.
Used elsewhere: `WhatsAppActionButton` ("WhatsApp", disabled w/ tooltip) on ClientDetail & LeadDetail → `WhatsAppChatSheet` (input "Type a WhatsApp message...", Send, Retry, internal note, attachment ⚠️ toast "coming soon").

### 6.3 `/workspace/integrations` — `pages/integrations/IntegrationsPage.tsx`
- **Header:** "Integrations" + icon refresh · hero "Connect everything. Work smarter."
- **Tabs:** Marketplace · Connected (count) · Webhooks · API Keys · Activity Log
- **Marketplace:** "Connected Integrations" panel (**Manage All →**) · "Explore Integrations" (read-only) · "All Integrations" catalog: search "Search integrations...", Grid/List, category chips (All, Communication, CRM & Sales, Marketing, Finance, Productivity, Developer, AI & Analytics, Storage)
  - **Integration card:** icon · status pill (Configured / Not configured / Coming soon / Checking / Status unavailable) · name · description · **Configure/Manage** (SMTP/IMAP → `/settings/email`, Stripe → `/workspace/integrations/stripe`) or "Connection setup is not available"
  - **Catalog (28):** Email SMTP, Email IMAP, WhatsApp Business, Slack, Microsoft Teams, Twilio, Zoom · Salesforce, HubSpot, Pipedrive · Mailchimp, SendGrid, Google Ads · Stripe, QuickBooks, PayPal · Google Calendar, Notion, Zapier, Clockify · GitHub, Jira, Custom Webhooks · OpenAI, Google Analytics, Mixpanel · Google Drive, Dropbox, AWS S3 — all but SMTP/IMAP/Stripe "Coming soon"
- **Connected:** KPI cards Configured Services, Configuration Status, Sync Health (—), Last Synced (—) · search + category select + Grid/List · rows (Events today/Sync health/Response time "—", Configured pill, ⚙ settings)
- **API Keys / Webhooks / Activity Log:** ⚠️ static placeholders — KPI cards all "—", "Management unavailable", disabled filters, empty table header (Event, Integration, Event Type, Status, Response, Time, Details)

### 6.4 `/workspace/integrations/stripe` — `StripeIntegrationPage.tsx`
"Stripe Payments" · section "Customer invoice payments" · status (Checking / Access restricted / Platform setup required / Not connected / Ready to accept payments / Account needs attention) · icon **Refresh Stripe status** · **Connect Stripe** (OAuth) ↔ **Open Stripe Dashboard** · **Disconnect** (confirm) · **View invoices** → `/invoice`.

### 6.5 `/profile` — `pages/Profile.tsx`
- **Hero:** **Refresh** · **Edit Profile** · avatar, name, position · department, pills (status, employment type, role, employee ID) · summary strip Email / Phone / Hire Date / Address
- **KPI cards:** Days Worked This Year · Approved Leave Requests · Leave Days Taken · Attendance Rate
- **Cards (each with Edit):** Work Profile (Role, Position, Department, Annual Salary, Manager, Avg Check-In) · Contact And Address · Emergency Contact
- **Right rail:** Skills badges · Leave Snapshot (last 5) · Documents (**Open**) · promo **Go to Dashboard**
- **Dialog "Edit Employee"** (`AddEmployeeDialog`): tabs Basic Info / Employment / Address / Emergency · **Cancel**, **Previous**, **Next**, **Update Employee**
- Error state "Profile unavailable" + **Try again**

### 6.6 `/onboarding` — `pages/Onboarding.tsx`
- **Layout:** left rail (plan badge, "Upgrade anytime" text, Step N of M, non-clickable step list) · top bar (tenant dropdown ⚠️ no-op, country dropdown ⚠️ no-op, ✕ → `/dashboard`) · progress cards (Progress %, Automation Ready, Modules selected, Features enabled) · footer **Back** / **Continue** / **Finish Setup**
- **Steps:**
  1. **Company Identity** — Upload logo, Company Name*, Website, Email, Phone, GST/HST Number, Business Address
  2. **Roofing Profile** — services checkboxes (replacement, repair, inspection, insurance claims, maintenance, gutters), Service Area*, Primary Roof Material, Standard Job Time
  3. **Workflow Builder** — module toggle cards (Leads, Clients, Finance, Zodo Mail, Support, Projects, Communication, Team, AI Roof Estimator, Advanced Analytics, Reports, Ask Zodo AI), automation switches (Won lead → client, Converted client → job, Flag skipped inspections), Currency/Timezone/Date Format
  4. **Estimate & Invoice Defaults** — Invoice Prefix, Payment Terms, Deposit %, tax settings (country, province, GST/HST/PST/QST %, PST default switch)
  5. **Team Setup** (optional) — Email + Role rows, **Add another**, **Remove**, **Skip for now**
  6. **Job Templates** (non-basic plans) — name, job type, days, crew, task plan rows, **Add task**, **Add job template**
  7. **Workspace Ready** — "Welcome to {tenant}", stats, invitation issues, **Go to Dashboard**

### 6.7 `/analytics` — `pages/analytics/AnalyticsPage.tsx`
- **Header:** date range select (7d / 30d / 90d / 12m / YTD / Custom ⚠️ no date inputs) · icon Refresh / Share (copy URL) / Print · **Export** CSV
- **Tabs:** Overview · Sales Analytics · Pipeline · Team Performance · Forecasting · link **Sales & Permissions**
- **Overview:** KPI cards Total Revenue, Deals Won, Conversion Rate, Avg. Deal Size · Revenue vs Target (**Export →**) · Sales Pipeline Overview (**View Pipeline Details →**) · Lead Sources · Top Performing Reps (**View All →**) · Activity Metrics table (Today/Week/Month, **Refresh →**)
- **Sales Analytics:** Monthly Revenue Trend · Deals Closed by Month · Win/Loss + AI Insight · Top Deals table (Deal, Company, Value, Stage, Probability, Owner, Close Date)
- **Pipeline:** Pipeline Funnel + stage cards (Deals, Value, Conversion, Avg Days)
- **Team Performance:** Leaderboard (Rank, Rep, Revenue, Deals Won, Win Rate, Quota %, Activities) + rep cards
- **Forecasting:** Revenue Forecast table (Quarter, Target, Committed, Best Case, Pipeline, Attainment) · quarterly bars · ⚠️ hard-coded "AI Forecast Insights"

### 6.8 `/analytics/sales-permissions` — `SalesPermissionsPage.tsx`
- **Header:** **Refresh** · **Export CSV** · **Manage Access** → `/roles`
- **Filters:** date presets (+Custom From/To) · search "Search rep, role, email..." · All Sales Reps / All Roles / All Permission Status (Full Access, Limited, Restricted, Inactive) · error **Retry**
- **KPI cards:** Total Revenue · Deals Won · Win Rate · Active Deals · Limited Access Users
- **Charts:** Revenue Over Time (Week/Month) · Sales Performance by Role · Permission Coverage (**View Permission Matrix →**)
- **Table "Sales Team Performance & Access":** sort select · columns Sales Rep, Role, Revenue, Deals Won, Win Rate, Access Level, Permissions, Status, Actions (**Manage role** → `/roles`)
- **Footer:** **Open Analytics →** · **Manage Sales Roles →**

### 6.9 `/reports` (+ `/sales` `/revenue` `/expenses` `/custom`) — `pages/reports/ReportsPage.tsx`
- ⚠️ Only `/reports/revenue` differs; `/expenses` and `/custom` show the Sales view.
- **Header:** "Sales Performance" / "Revenue Report" · **Refresh** · **Export CSV**
- **Filters:** presets (+Custom dates) · All Sales Reps
- **KPI cards (Sales):** Total Projects, Revenue Generated, Win Rate, Avg Deal Cycle, Active Deals · **(Revenue):** Total Revenue, Closed Jobs, Avg Deal Size, Top Revenue Rep
- **Charts:** Revenue Over Time (Week/Month) · Win Rate / Revenue by Sales Rep · Sales Pipeline Overview donut (**View Pipeline Details** → `/leads/pipeline`)
- **Table "Sales Rep Performance":** Rep Name, Total, Won, Lost, Open, Win Rate, Revenue, Avg Size, Pipeline (sortable)

### 6.10 `/roof-estimator` — `pages/RoofEstimator.tsx`
- **Header:** breadcrumb "CRM › EagleView Roof Estimator" · chip "EagleView Sandbox" · **Create Estimate** → `/roof-estimator/new`
- **Demo only:** "Analyze Johnson Residence" · **Generate sample estimate**
- **KPI cards:** Total Estimates · Total Revenue · Avg Roof Area · Avg Confidence · Wallet Balance (**+ Add Funds**) · **Refresh payment status**
- **Toolbar:** search "Search by address, client, or ID..." · status tabs All / Draft / Completed / Sent · Grid/Table toggle · bulk bar "{n} selected" + **Clear Selection**
- **Table:** ☐, Estimate, Client, Address, Roof Area, Price, Status, actions · **Grid card:** party name, address, Roof Area, Price, status
- **Row actions:** **View Report** (PDF) · **Edit** → `/:id/edit` · **Delete** (confirm) · row click → edit
- **Wallet Transactions table:** Date, Type, Amount, Description, Balance After · mobile FAB → new
- **Dialogs:** "Delete Estimate" · "Add Funds to Wallet" (Amount CAD, quick $50/$100/$200/$500, **Cancel** / **Continue to Stripe**)

### 6.11 `/roof-estimator/new`, `/roof-estimator/:id/edit` — `RoofEstimatorWizard.tsx`
- **Header:** **Back to Estimates** · "Create Estimate"/"Edit Estimate" · chip "EagleView Connected"
- **Sidebar:** live summary (Client, Property, Roof Area, Live Total) · "Wallet Check" ($20.00/estimate) · clickable "Estimator Sections"
- **Live Estimate Preview card:** ortho view, Roof Area / Squares / Pitch / Roof Type, Materials/Labor/Equipment bar, TOTAL
- **Steps:**
  1. Client / Lead Information — Estimate For: Client / Lead / Manual, record select (**Clear**), name, company, email, phone
  2. Address & Roof Measurement — address autocomplete (auto-loads EagleView sandbox), Roof Area, Pitch, Roof Type, Stories, Layers, Waste %, tear-off checkbox
  3. Material Pricing — Shingle Type, 8 material qty/unit rows, "Other Materials" (add/remove), Total Material Cost
  4. Labor Inputs — Cost/Square, Laborers, Days, Rate/Worker/Day
  5. Equipment & Extra Costs — Dumpster, Permit, Delivery, Equipment Rental, Disposal
  6. Profit & Overhead — Overhead %, Profit %, Tax %, breakdown
  7. Estimate Summary — review, "Generate Estimate — $20.00", Notes
- **Footer:** **Previous** · **Next** · **Generate Estimate** (charges wallet, builds PDFs, creates/sends quote → `/roof-estimator`)

### 6.12 `/roof-estimator/editor` — `RoofEstimatorPolygonEditor.tsx` (`components/EstimateModule.tsx`)
- **Back to AI Roof Estimator**
- **Roof Polygon Editor:** Property Address (suggestions) · **Load Satellite** · **Detect + Seed Polygon** · **Segment Roof (SAM)** · **Save Estimate**
- **EagleView Report:** **Order Measurement Report** · Order/Report ID, Status, Area, Pitch, Facets, Ridge, Valley, aerial image · **Refresh Status**
- **Material Estimate:** **Calculate Materials** · table Material / Unit $ / Total · **Print Proposal**
- **Live Calculation:** Zoom, Pixel Area, Roof Area, Price/sq ft · Estimate Notes
- **Proposal Form & PDF:** Recipient Type, recipient, Valid Until, Title, Issue Date, company/client fields, Scope, Terms · **Create and Save** · **Download**
- API Payload Preview

### 6.13 `/construction-estimator`, `/construction-estimator/:id` — `ConstructionEstimator.tsx`
- **List mode:** "Construction Estimates" · **New Estimate** · card: project name, address, type pill, status (DRAFT/SENT/ACCEPTED), grand total, updated date → click opens `/:id` · empty "No estimates yet"
- **Wizard mode:** **Back** · **PDF** (disabled until saved) · **Save** · clickable step bar:
  1. Address (search, City, Postal, Country, Satellite Preview)
  2. Measurements (Area, Pitch, Ridge, Valley, Hip, Eave, Rake, Facets — ⚠️ "fetch from EagleView" has no button)
  3. Project (Name, Type, Currency, Start/End, Payment Terms)
  4. Materials (**Add Material** rows)
  5. Labour (**Add Labour**)
  6. Equipment (**Add Equipment**)
  7. Transport (**Add Transport**)
  8. Summary (Tax/Overhead/Profit/Wastage %, misc/safety/contingency, GRAND TOTAL, Notes)
- **Footer:** **Previous** / **Next** / **Save Estimate**

### 6.14 `/support/tickets`, `/support/knowledge-base`, `/support/faq` — `pages/Support.tsx`
- **Top:** **Refresh** · **Live Sync** · **New Ticket** · tabs Tickets (count) / Knowledge Base / FAQ · `?contact=message|callback|feedback` prefills New Ticket
- **Tickets tab:** hero "Support Center" + **AI Insights** popover · stat cards Open Tickets, In Progress, Resolved, Waiting · search · filter menu (Status, Priority, Category, Clear filters) · status pills All/Open/In Progress/Waiting/Resolved/Closed · view menu List / Compact / Grid / Kanban (drag & drop)
  - **Ticket card:** subject, status & priority badges, ⋯ menu **View Ticket** / **Reopen Ticket** or **Close Ticket** / **Delete**
  - Banner **Explore Knowledge Base**
- **Knowledge Base tab:** search "Search articles...", topic chips, article cards → Article dialog (**Close**, **Open Page**)
- **FAQ tab:** search, category stat cards, Popular Topics (**View All**), "Still need help?" **Contact Support**, FAQ accordion, Quick Help (**Message Support**, **Email Support**), Top Articles
- **Dialogs:**
  - **New Ticket** — Subject*, Category* (Technical, Billing, Feature Request, Integration, Other), Priority* (Low–Urgent), Description*, Page URL*, attachments · **Cancel** / **Submit Ticket**
  - **Ticket detail** — meta, attachments, conversation (Staff tag), activity, reply box · **Reopen/Close Ticket**, **Delete**, **Send Reply**
  - **Close/Reopen this ticket?** — comment (required to reopen), attachments
  - **Delete Ticket** — confirm

### 6.15 `/help` — `pages/HelpCenter.tsx`
- **Header:** **Contact Support** (scroll)
- **Hero search:** "How can we help you?" · **Search** · popular pills (Getting Started, Pipeline, AI Assistant, Invoicing, Templates, Team Management) · grouped results + **Clear**
- **Browse by Category:** 6 cards (Getting Started, CRM Basics, Roofing Jobs, Integrations, Quotes & Invoices, Security & Privacy)
- **Knowledge Base:** **Product Tour**, category tabs, accordion articles, **View All Articles**/**Show Less**
- **FAQ:** accordion, **View All FAQs**/**Collapse FAQs**
- **Video Tutorials:** 6 cards → TutorialDialog (**Previous**/**Next**/**Open module**)
- **Contact Support cards:** Live Chat **Start Chat** → `/support/tickets?contact=message` · Email **Send Email** · Phone **Request a Callback**
- **System Status** ("unavailable") · **Keyboard Shortcuts** (5 rows) · **Roofing Workflows** (**Open projects** + 4 **Open** cards → `/leads`, `/quotes`, `/projects`, `/reports`)
- **Was this helpful?** 👍/👎, text, **Submit Feedback**

### 6.16 Auth & system pages
| Route | UI |
|---|---|
| `/login` (`/signin`, `/sign-in.html`) — `Login.tsx` | top: **EN** ⚠️ no-op, **Need help?** → `/contact` · form "Welcome back!": Email, Password (show/hide), Remember me, **Forgot password?**, **Log in**, **Sign up** · **Continue with Google / Microsoft / Apple** (disabled unless configured) · TwoStepDialog · footer legal links |
| `/signup` — `Signup.tsx` | top: **Sign in** → `/sign-in.html`, **Need help?** · 5 steps: (1) Create your account — name, work email, password ×2 · (2) Company details — name + type cards Individual / Startup / SME / Enterprise · (3) Contact — country, phone, code via Text / WhatsApp · (4) Choose your plan — plan cards + "Start my 14-day free trial" checkbox · (5) Verify your phone — OTP, **Resend code**, **Verify & Create** → `/onboarding` |
| `/forgot-password` | "Reset your password" · Email · **Send reset link** → "Check your email" · **Return to login** / **Back to login** |
| `/reset-password` | "Choose a new password" · New + Confirm · **Update password** → `/login?passwordReset=success` |
| `/auth/callback` | spinner "Completing secure sign-in" → `/login` (2FA) or `/onboarding`/`/dashboard`; error "Could not sign in" + **Return to login** |
| `/payment-result` | "Checkout cancelled" / "Check your payment confirmation" · links "ZODO Roofing CRM" → `/` |
| `*` — `NotFound.tsx` | "404 error / This page does not exist" · **Return home** |

### 6.17 `/demo/*` — `features/demo/DemoWorkspace.tsx`
- **Dialog "Choose your demo experience":** 5 cards — Sales CRM · Job Management · Finance · Roofing / AI Tools ("Recommended") · Admin & Team (each starts a guided tour)
- **Shell:** persistent bottom bar (demo pill, **Book Live Demo** → `/book-demo`, **Start Free Trial** → `/signup`); internal links rewritten to `/demo{path}`
- **Routes:** renders the real pages (dashboard, calendar, tasks, leads/pipeline/sources, clients/contacts/groups, projects, kanban, files, invoices, quotes, payments, roof estimator, inspections, mail, chat, notifications, employees, users, roles, reports, analytics, sales-permissions, settings, stripe, integrations, help, support, profile)
- **Demo-only:** `/demo/complete` ("Ready to run this with your own customers?" — Start Free Trial / Book Live Demo / Talk to Sales) · `/demo/insurance-claims` preview (**Try protected action** → blocked toast) · unknown → Dashboard

---

## 7. Public marketing site

There are **two public chromes**:
- **(A) Static chrome:** navbar/footer from `public/landing/*.html`, rewritten at runtime by `src/pages/StaticLandingPage.tsx`.
- **(B) React chrome:** `components/public-v2/MarketingNavbar.tsx` + `LandingFooter` (`LandingSections.tsx`), wrapped in `PublicV2Shell`.

### 7.1 StaticLandingPage link rewriting (all static pages)
- `*.html` hrefs → SPA routes (`index`→`/`, `product`→`/product`, `about-us`→`/about`, `contact-us`→`/contact`, `whats-new`, `blog`, `pricing`, `roofing-blog-details`→`/blog/roofing-crm`, `sign-in`→`/login`, `book-demo.html`→`/book-demo`).
- `href="#"` resolved by label: get started / try free for 14 days / start free trial → `/signup`; get demo / book a demo / book live demo / schedule a demo → `/roofing/get-demo`; contact sales / talk to sales → `/contact?intent=sales`; view all industries / solutions → `/solutions`; careers → `https://www.zodo.ca/careers`; integrations → `/integrations`; view all faqs → `/contact#faq`; subscribe → `/contact?intent=updates`; rss feed → `/rss.xml`.
- Unresolvable `#` links → disabled (greyed, `aria-disabled`, tooltip "Coming soon"/"Not currently available").
- Buttons: Get demo/Book a demo → `/roofing/get-demo`; Get started/try free → `/signup`; Subscribe… → `/contact?intent=updates`; Load more… → disabled "All updates are shown".
- `/book-demo`, `/roofing/get-demo` → `RoofingDemoBookingRedirect` → `https://www.zodo.ca/book-demo/?interest=roofing` (+utm params).
- Footer legal links always replaced: **Privacy Policy** · **Terms of Service** · **Cookie Policy** · **Accessibility** · button **Cookie settings** (`/legal/privacy-controls.js`).

### 7.2 (A) Static navbar (`landing/index.html`)
- Logo → `/` · **Solution** `#solutions` · **Features** `#features` · **Automation** `#automation` (→ `/#…` off-home)
- **Industries ▾** mega-menu: "Find the right AI CRM for your trade" + **View all industries** → `/solutions`; list: Sales CRM, Roofing CRM, Real Estate CRM *(soon)*, Recruiter CRM, Clinic CRM *(soon)*, Automotive CRM *(soon)*; preview panels with **Explore Sales CRM** (sales.zodo.ca) · **Explore Roofing AI** (roofing.zodo.ca) · **Explore Recruiter CRM** (talentconnectors.ca) · Coming soon ×3 (disabled)
- CTAs: **Sign in** → `/login` · **Get demo** → `/roofing/get-demo`
- Mobile overlay: Sign in, Get demo, ×; links; "All Industries" + search "Search industry..."; 9 tab buttons; **View all solutions**; 8 industry cards (title + line + **Explore →**)
- Variants: pricing/contact/whats-new add **Blog**; blog nav = Product, What's New, Contact Us, About Us, Blog, Industries; about-us "Features" → `/product`.

### 7.3 (A) Static footer
Logo, H3 "Win more jobs and run smarter roofing ops" · Col 1: About Us, Contact, What's New, Blog · Col 2: Product, Solutions, Automation, Price (all absolute `https://www.zodo.ca/...`) · icon row · "© 2026. All rights reserved." · legal nav. Pricing variant: "Stay organized and boost your productivity", Careers instead of Blog, Integrations instead of Automation.

### 7.4 (B) MarketingNavbar + LandingFooter
- Navbar: Logo → `/` · Solution `/#solutions` · Features `/#features` · Automation `/#automation` · Industries ▾ `/#industries` (no dropdown) · **Sign in** (ghost) → `/login` · **Get demo** (outline) → `/book-demo` · mobile hamburger.
- Footer: tagline; "Industries" chips (Roofers, Contractors, Clinics, Salons, Real Estate, Agencies, Field Services, Local Businesses); **Company** (About Us, Contact, What's New, Blog) · **Product** (Product, Solutions, Automation, Price) — accordions on mobile; "© {year} Zodo…" · Privacy Policy · Terms of Service · Security.

### 7.5 Pages

#### `/` — `index.html`
- **Hero:** "Quote, Plan, and Track in one dashboard" · **Get free demo** → `/roofing/get-demo`
- **#solutions** "Fix roofing ops' biggest pain points": 3 pain-point cards
- **#features** "Keep all roofing ops in sync": 3 feature cards (Office & Crew Alignment, Job Scheduling Tools, Advanced job tracking)
- **Integrations**: 14 logo tiles (Google Ads, Google Analytics, Google Calendar, Google Drive, HubSpot, Salesforce, Slack, Microsoft Teams, Clockify, QuickBooks, SendGrid, Twilio, WhatsApp Business, Webhooks) — not links
- **#automation** "Lead-to-job automation": flow card (7 steps: Lead intake → Qualification → Estimation → Proposal → Acceptance → Execution → completion) + 4 benefit cards
- **#pricing**: Monthly/Yearly toggle ("20% OFF"); 3 plan cards — Basic $149, Pro $249, Advanced $399 — each **Get started** → `/signup` + **Learn more**
- **Blog**: 3 blog cards + **View all posts** → `/blog`

#### `/product` — `product.html`
Hero "One Platform. Complete Control." · **Get Demo** → `/contact` · **Explore Features** → `#pp-features` · 6 feature cards w/ **Learn more** (CRM & Leads → `/product/customer-crm`, Jobs & Projects → `/product/job-management`, Estimates & Proposals → `/product/proposals`, Invoices & Payments → `/product/invoicing`, Calendar & Scheduling → `/product/mobile-app`, Reports & Analytics → `/reports`) · "Built for mid-sized businesses" + **Get Demo** · 5 integration tiles · CTA **Get Demo**.

#### `/pricing` — `pricing.html` + `pricing.js`
Hero · **Monthly / Yearly** toggle · 3 plan cards: Starter $149 (≤10 users), Professional $249 "Most popular" (≤50 users), Enterprise $399 (unlimited) — each **Get started** + **Try free for 14 days** → `/signup` · 4 benefit tiles · "Compare plans" table (8 rows) · FAQ accordion (5) · CTA **Book a demo** → `/book-demo`.

#### `/contact` — `contact-us.html` + `contact-dialog.js`
- **Form "Send us a message"**: First Name*, Last Name*, Work Email*, Phone Number, Company Name, What can we help you with?* (Sales Inquiry / Customer Support / Partnership / Other), Message* (5–500 chars), consent checkbox, honeypot → **Send Message** → `POST /public/contact`. `?intent=sales|demo` preselects; `demo` retitles to "Book your product demo".
- **Method cards (4):** Live Chat (**Chat with us** → modal) · Email Us (contact@zodo.ca) · Call Us (**Request a call** → external) · Schedule a Demo (**Book a Demo**)
- Map card (**View Surrey on the map**), office list, FAQ accordion (3) + **View all FAQs**, CTA **Book a Demo**
- **Modal "Chat with ZODO"**: name*, email, "How can we help?"*, consent → **Start chat** → message log + **Send message** + **Start a new chat** (API `https://api.zodo.ca/api/v1/public/website-chat`, polls 3 s)

#### `/about` — `about-us.html`
Hero (**Our Story** → `#journey`, **Contact Us**) · partner strip · journey (**Learn More About Us** → `/contact`) · 5 value cards · product showcase (**Explore ZODO** → `/product`) · 6 team cards + **Join Our Team** · CTA **Get Demo**.

#### `/whats-new` — `whats-new.html`
Hero (**Subscribe to Updates**, **RSS Feed**) · sidebar filters "FILTER BY PRODUCT" (All 28, ZODO CRM, Books, Projects, HR, Platform) & "FILTER BY TYPE" (All, New Features, Improvements, Bug Fixes) · search "Search updates..." · sort select · update cards by month · **Load More Updates** · CTA **Subscribe Now**.

#### `/blog` — `blog.html` + `blog.js`
Hero "ZODO Blog" · category pills (All, CRM, Sales, Automation, Best Practices, Roofing CRM) · 11 blog cards → `/blog/{slug}`.

#### `/blog/roofing-crm` — `roofing-blog-details.html`
Breadcrumb · H1 · 4 share icons · TOC "In this article" · article (3 H2, 4 benefit mini-cards) · right rail: About the author (**View all posts**), Categories, Related Posts (3), CTA **Book a demo**.

#### `/blog/:slug` — `BlogArticlePage.tsx`
Published guide: **All articles**, meta, hero image, sticky "On this page" TOC, sections with "Put it into practice" boxes, CTA **Book a demo** → `/book-demo`, "Keep reading" 3 related cards. Legacy slugs (`faster-roofing-estimates`, `faster-lead-response`, `roofing-team-management`): **Back to blog**, 4 check rows, **Book a demo**. Unknown slug → NotFound.

#### `/features` — `FeaturesPage.tsx`
Hero (**Start free trial** → `/signup`, **Book a demo** → `/contact`, mock "Live workflow" panel) · 8 core-module cards (AI Roof Estimator, Lead & Client CRM, Proposals & Quotes, Projects & Jobs, Invoicing & Payments, Zodo Mail, Ask Zodo AI, Team/Roles & Mobile) · 4-step flow (Capture, Estimate, Deliver, Collect) · automation list · **Book a demo** / **See pricing**.

#### `/resources` — `ResourcesPage.tsx`
Hero (**Book a walkthrough**, **Explore features**, "Featured playbook" card) · 6 guide cards ("View guide") · playbook steps · adoption checklist · **Book a demo** / **See all features**.

#### `/integrations` — `PublicIntegrationsPage.tsx`
Hero (**Request integration**, **Explore features**, chips) · 6 story cards · 3-step journey · benefits · **Request integration** / **View resources**.

#### `/ai-estimator` — `AIEstimatorPage.tsx`
Hero form "Enter property address" + **Generate Estimate** (local preview; `?address=` prefill) · preview card (Roof Area / Pitch / Type, Materials / Labor / Projected Total) · 3 workflow step cards · 3 tech cards · slider calculator "Monthly estimate opportunities" → hours saved · **LeadCaptureForm** (Full name, Company, Work email, Phone, Team size, Property address, Project notes → **Request Estimate** → saves draft, navigates `/signup?intent=estimate&address=…`).

#### `/solutions` — `SolutionsPage.tsx`
Hero (**Start free trial**, **Book a demo**, 4 link cards) · "Choose your operating model" 4 cards (**View page** → `/solutions/{slug}`) · **Book a demo** / **See pricing**.

#### `/privacy-policy`, `/cookie-policy`, `/accessibility` — `LegalPolicyPage.tsx`
Static chrome + `data/legal-pages.json`: breadcrumb, H1, "On this page" toggle, numbered TOC, accordion sections (Privacy 9 · Cookie 5 · Accessibility 5), **Cookie settings** button, mailto contacts.

#### `/terms-of-service`, `/security` — TrustPageTemplate
Hero (eyebrow, pill nav Privacy/Terms/Security, H1, "Last updated", summary + "At a glance") · "Details" section cards (Terms 6, Security 5) · "Need help?" card · Contact card (**Contact us**, **Start free trial**).

#### `/product/reports` — `ProductReportsPage.tsx` (custom)
H1 "Know what is moving your roofing business forward." · **Explore sample reports** → `/demo/reports` · **Book a walkthrough** → `/book-demo` · 3 report cards · permissions note.

### 7.6 Templates

**ProductFeatureTemplate** (`/product/*` except reports): hero (eyebrow, pill nav of 6 product pages, H1, description, primary CTA → `/signup`, secondary → `/contact`, right "Best for" card) · "How it works inside ZODO" 3 numbered cards · "Outcomes" checklist · "Why it matters" (**View all product pages** → `/product`, **Book a demo**) · LandingFooter.

| Route | Title / eyebrow | Primary / Secondary CTA |
|---|---|---|
| `/product/ai-roof-estimator` | AI Roof Estimator / Business | Start free trial / Book estimator demo |
| `/product/job-management` | Job Management / Operations | Start free trial / Talk to sales |
| `/product/customer-crm` | Customer CRM / CRM | Start free trial / See CRM walkthrough |
| `/product/proposals` | Proposals / Sales | Start free trial / Book a demo |
| `/product/invoicing` | Invoicing / Finance | Start free trial / See pricing (→ `/contact`) |
| `/product/mobile-app` | Mobile App / Field access | Start free trial / Book mobile demo |

**SolutionFeatureTemplate** (`/solutions/*`): same anatomy; "How this audience uses ZODO"; "Next step" (**View all solution pages**, **Book a demo**).

| Route | Title | Primary | Secondary |
|---|---|---|---|
| `/solutions/residential-roofers` | Residential Roofers | Start free trial → `/signup` | Book residential demo → `/contact` |
| `/solutions/commercial-roofing` | Commercial Roofing | Talk to sales → `/contact` | See commercial workflow → `/contact` |
| `/solutions/storm-restoration` | Storm Restoration | Start free trial → `/signup` | Book storm demo → `/contact` |
| `/solutions/multi-location` | Multi-location | Talk to sales → `/contact` | Book multi-location demo → `/contact` |

**ComparePageTemplate** (`/compare/*`): hero (pill nav vs JobNimbus / AccuLynx / Roofr / JobProgress / Leap, H1 "ZODO vs X", "Best fit" ×2 cards, **Start free trial**, **Book a demo**, snapshot cards) · "Why roofers switch" 3 reason cards · "Feature-by-feature view" table (Platform area | ZODO | competitor; 8 groups with new/soon/ai badges & status pills) · "See ZODO live" CTA (**Start free trial**, **Talk to sales**).

### 7.7 Unrouted public files
`LandingPage.tsx`, `ProductPage.tsx`, `PricingPage.tsx`, `ContactPage.tsx`, `PrivacyPolicyPage.tsx`; unused `LandingSections` exports (HeroSection, RoofEstimatorSection, TabShowcase, FeaturesSection, StatsSection, SecuritySection, CtaSection); `components/site/SitePageShell`, `HeroAddressBar`; `public/landing/sign-in.html` (never rendered).

---

## 8. Shared component library

### 8.1 shadcn/ui primitives (`components/ui/`) — usage count (files importing)
Button 117 · Input 86 · Label 61 · Select 60 · Dialog 51 · use-toast 48 · DropdownMenu 45 · Badge 44 · Textarea 41 · Checkbox 39 · Avatar 26 · AlertDialog 26 · Tooltip 25 · Tabs 23 · Progress 18 · Table 17 · Switch 16 · Card 16 · Drawer 11 · Sheet 9 · Popover 9 · Separator 7 · Skeleton 6 · ScrollArea 6 · Calendar 4 · Slider 3 · Form 3 · Command 3 · RadioGroup 2 · Breadcrumb 2 · Toggle 1.
Present but unused: accordion, alert, aspect-ratio, carousel, chart, collapsible, context-menu, hover-card, input-otp, menubar, navigation-menu, pagination, resizable, sidebar, toggle-group.
> Note: `Card` is imported by only 16 files — most "cards" across the app are hand-rolled `div`s styled by the per-module `*-reference.css` files.

### 8.2 Recurring UI patterns (cross-page)
| Pattern | Anatomy | Where |
|---|---|---|
| **KPI / stat card row** | icon · label · big value · sub-label or Δ% · optional sparkline · often clickable filter | Dashboard, Tasks, Leads, Lead Sources, Inspections, Claims, Clients, Contacts, Groups, Projects, ProjectDetail, Kanban, Invoice, InvoiceDetail, Payments, Quotes, Time, Employees, Departments, Attendance, Leave, Users, Roles, Calendar, Files, Documents, Notifications, Integrations, Analytics, Reports, Roof Estimator, Profile |
| **Toolbar** | search · status/type selects · sort menu · filter chips + Clear · view toggle (list/grid/kanban) · mobile filter Drawer | all list pages |
| **Bulk action bar** | "N selected" · context actions · clear | Leads, Inspections, Clients, Contacts, Projects, Invoices, Quotes, Employees, Users, Mail, Files, Documents, Notifications, Roof Estimator |
| **Row ⋯ menu** | View / Edit / Duplicate / domain actions / Delete (AlertDialog) | all tables & cards |
| **Entity card** | avatar/icon · title · subtitle · status badge · 2–4 metrics · ⋮ menu · primary button | Job, Lead, Client, Group, Lead Source, Quote, Invoice, Employee, Department, User, Role, Integration, Leave, Ticket, Folder/File |
| **Kanban board** | columns w/ count & total · "+" · drag & drop · empty state | Tasks, Pipeline, Projects, Kanban, Support |
| **Multi-step wizard** | step list/progress · Back/Next · final submit | LeadForm, AddSource, ProjectWizard, RoofEstimatorWizard, ConstructionEstimator, AddEmployee, Signup, Onboarding |
| **Detail page** | header w/ actions · KPI row · tabbed/anchored cards · right rail · mobile sticky action bar | LeadDetail, ClientDetail, ProjectDetail, InvoiceDetail, InspectionDetail, LeadSourceDetail |
| **Right-rail widgets** | donut chart · quick actions · recent activity · tips/help | Tasks, Leads, Invoice, Employees, Users, Roles, Notifications, Calendar |
| **Mobile** | FAB "+" · swipe actions · bottom sheet menus · MobileBottomNav | most list pages |

### 8.3 Shared feature components
| Component | Used by |
|---|---|
| `LeadFormDialog` (in AllLeads) | `/leads`, `/leads/pipeline` |
| `ScheduleMeetingDialog` | Leads, Pipeline, EmployeeDetailPanel |
| `ConvertLeadDialog` | Pipeline, LeadDetail |
| `features/emails/ComposeEmailSheet` | Leads, Pipeline, LeadDetail, ClientDetail, EmployeeDetailPanel, Inspections |
| `features/whatsapp/WhatsAppActionButton` + `WhatsAppChatSheet` | LeadDetail, ClientDetail |
| `components/inspections/InspectionEditor` + `InspectionReportPreviewDialog` | InspectionForm, InspectionDetail, LeadDetail, ClientDetail, InspectionList |
| `components/employees/AddEmployeeDialog` | AllEmployees, Profile |
| `components/employees/AddDepartmentDialog` | Departments, Users |
| `features/users/SuspendUsersDialog` | Users, Settings › Team |
| `features/auth/TwoStepDialog` | Login, Settings › Security |
| `features/settings/useSettingsConfirmation` | Settings, Stripe |
| `ActivityTimeline` | LeadDetail, ClientDetail, ProjectDetail |
| `AddressAutocompleteInput` | AddClient, CreateInvoice, ProjectWizard, Onboarding, Settings › Company, Calendar, Estimators |
| `NotificationBell` | ClientList, Contacts, Kanban, FileManager, Users, LetterBox |
| `features/projects/RoofingStageRail` | ProjectDetail |
| `features/billing/InvoicePaymentLink` | InvoiceDetail |
| `components/billing/BillingPlanSelectionNotice` | Settings › Billing |
| `components/help/TutorialDialog` | HelpCenter |
| `components/public-v2/*` templates | public product / solution / compare / trust pages |

---

## 9. Issues & dead-ends found

> Form-level data/validation issues are summarised separately in **10.5**.

### Navigation / routing
- Sidebar "Invoices › Recurring" → `/invoice/recurring` has no route (shown as disabled "Soon").
- Routed but not in sidebar: `/crm`, `/time-tracking`, `/documents`, `/construction-estimator`, `/analytics/sales-permissions`, `/invoice/list`, `/settings/notifications`, `/settings/team`.
- `/crm` is a public marketing landing page (nav, pricing, testimonials) behind a workspace permission guard.
- `/reports` is declared twice in `App.tsx` (lines ~1208 and ~1300).
- Two invoice list pages: `/invoice` (full) and `/invoice/list` (legacy, no states, native `confirm()`).
- ClientDetail error button → `/clients` and ClientGroups breadcrumb "Clients" → `/clients` — route doesn't exist.
- Documents "Copy Link" produces `/documents/:id` — route doesn't exist.

### Core & CRM
- `/leads/pipeline` card Delete runs with no confirmation.
- `/leads/sources` "Edit" = View (no edit form); table "Trend" column always "—".
- `/inspections` "Schedule Inspection" gated on update permission instead of create.
- `/inspections/:id` **Schedule Adjuster Meeting** has no handler.
- `/client-list` row menu **Send Email / Call Client / Duplicate** no-op; quick-view dialog never opened.
- `/contacts` bulk **Delete**, **Schedule Meeting / Send Message / Copy Email / View LinkedIn** no-op; star not persisted.
- `/projects` Archived tab: "Archive" menu item actually restores; bulk selection only clears.
- `/crm` **Watch Demo / View All Integrations / Talk to Sales** no-op.
- Dead code: `components/dashboard/*`, `components/ai/AiSummaryCard`, `features/projects/RoofingProjectCard`, `components/kanban/AddTaskDialog`, AllLeads `LeadDetailsDialog`, LeadDetail `InspectionFormDialog`.

### Finance / Team / Communication
- `/quotes` **Download PDF** and **Print** menu items no-op.
- `/invoice` "View History" just opens the invoice; CreateInvoice "Digital Signature" is static; InvoiceDetail Billed-To GST never shown.
- `/payments` receipt email/PDF, upload, custom allocation all disabled placeholders.
- `/time-tracking` is mock-only: view tabs, Export menu, Project Breakdown actions, filter icon all no-op.
- `/documents` is mock-only: upload doesn't read files, download is a toast.
- `/filemanager` Rename (placeholder toast), Move to, File Type filter, bulk Download/Share, Share submit, Tags +, Upgrade Storage — no-op.
- No confirmation on: Department delete, Role delete, Leave reject, Chat delete, Notification delete.
- `/employees/leave-requests` View Details = toast; View Attachments no-op.
- `/users` hero "vs last month" % hard-coded; Recent Invites static.
- `/roles` "All Status" button & sort label static; Audit Log tab placeholder.
- `/chats` message React not persisted.
- Dead code: `components/invoices/form-parts/*`, `time-tracking/TimerCard`.

### Settings / AI / Analytics / Support / Auth
- Bare `/settings` opens the **Email** tab (`routeMap["/settings"] = "email"`), not General.
- Three routes (`/settings/integrations`, `/settings/integrations/whatsapp`, `/integrations/whatsapp`) render the same WhatsApp placeholder; **Connect Meta / Connect Twilio** disabled; sidebar "Integrations" under Settings points there.
- `/workspace/integrations` tabs **API Keys, Webhooks, Activity Log** are static placeholders; Connected tab Sync Health / Last Synced always "—"; 25 of 28 catalog items "Coming soon".
- `/reports/expenses` and `/reports/custom` render the Sales view (`reports/data.ts` unused); Export CSV errors only go to console.
- Analytics "Custom Range" has no date inputs; Forecasting/Pipeline AI insights are hard-coded.
- Onboarding: tenant-name & country dropdowns no-op; "Upgrade anytime" not a link; legacy step bodies unreachable.
- Login **EN** language button no-op; Signup "Sign in" links to `/sign-in.html` (works, but legacy URL).
- ConstructionEstimator measurements step says "fetch from EagleView report" with no button.
- WhatsAppChatSheet attachment → "coming soon" toast.
- Dead code: `settings/data.ts`, `reports/data.ts`, `WhatsAppConnectionCard/Modal`, roof-estimator `ManualEntryPanel/MaterialsLaborPanel/TakeoffPricingPanel`, `pages/signup/Signup{Enterprise,Friendly,Minimal,ThemeSelector}`, RoofEstimatorWizard `STEPS`/`StepIndicator`, unused DemoWorkspace module components.

### Public site
- Footers (static + LandingFooter) link to absolute `https://www.zodo.ca/...` → full reload / leaves host.
- MarketingNavbar "Industries ▾" has a chevron but no dropdown; navbar lacks Product / Pricing / Blog.
- about-us nav "Features" → `/product` instead of `#features`.
- product.html "Reports & Analytics – Learn more" → `/reports` (login-protected app route) instead of `/product/reports`; "Calendar & Scheduling" → `/product/mobile-app`.
- Homepage pricing "Learn more" ×3 all resolve to `/product/customer-crm`; plan names differ (Basic/Pro/Advanced vs Starter/Professional/Enterprise).
- Homepage blog cards 2–3 → `/blog`, not an article; `/blog/roofing-crm` breadcrumb "Roofing CRM" → external roofing.zodo.ca; related posts use legacy slugs.
- `/whats-new` **RSS Feed** client-navigates to `/rss.xml` → NotFound; sort select not wired.
- `/contact?intent=updates|industry` not handled by the form.
- about-us **Join Our Team** has no action.
- Demo CTAs split between `/roofing/get-demo`/`/book-demo` (external redirect) and `/contact` (all React templates); "See pricing" on invoicing goes to `/contact`.
- ResourcesPage "View guide" is plain text; AIEstimator "Generate Estimate" is a local mock.
- LandingFooter 3-col grid with only 2 link columns.
- TrustPageTemplate `privacy-policy` content unused (route renders LegalPolicyPage).

---

## 10. Forms & popups

### 10.1 Popup inventory (code scan)
| Type | Files using it | Behaviour |
|---|---|---|
| `Dialog` (modal) | 49 | centered modal — create/edit forms, previews, pickers |
| `AlertDialog` | 24 | blocking confirm — deletes, archive, stage gates |
| `Sheet` (side panel) | 9 | lead quick-view, compose email, filters, mobile card menus |
| `Drawer` (bottom, mobile) | 11 | "Filter …" drawers on list pages, record payment |
| `Popover` | 8 | filters, date pickers, AI insights |
| Native `confirm()` | 6 call sites | ⚠️ unstyled browser dialog (see 10.1.3) |
| `ZfPrompt` (styled `prompt()` replacement) | 6 files | single-input prompts in Mail, Chat, Calendar, Compose |
| Settings `useSettingsConfirmation` | Settings, Stripe | async styled confirm "Are you sure?" → **Cancel** / **Confirm changes** |
| Toasts | `use-toast` (48 files) + `sonner` | success / error feedback |

#### 10.1.1 Every titled popup by page
| Page / component | Popup type → title |
|---|---|
| Global | Dialog "Global search and command palette" · Dialog "Product Tour" / "Walkthrough finished" / "Your workspace is ready" (GuidanceRoot) · TwoStepDialog "Enable two-step verification" / "Verify your sign-in" · Dialog "Choose your demo experience" (demo) · TutorialDialog "{guide}" · AI Copilot panel · SessionTakeoverGuard |
| `/tasks` | Dialog "Create/Edit Task" · Dialog task details · AlertDialog "Delete Task" · Popover filters |
| `/leads` | Dialog "Add New Lead/Edit Lead" · Dialog "Add Tags" · Dialog "Assign Selected Leads" · Dialog "Lead details" ⚠️ never opened · Dialog Schedule Meeting/Follow-up · Sheet "{lead name}" quick view · AlertDialog "Delete Lead" · AlertDialog "Potential Duplicate Detected" · Drawer "Filter Leads" · native confirm bulk delete |
| `/leads/pipeline` | Dialog "Convert Lead to Client" · Dialog "Schedule Meeting" · Popover/Drawer "Filter Pipeline" · lead slide-over |
| `/leads/:id` | Dialog "Convert Lead to Client" · Dialog "New/Edit Insurance Claim" · Dialog "New/Edit Inspection" · native confirm delete inspection / claim · Sheet compose email |
| `/leads/sources` | Dialog "Add Lead Source" (wizard) · Dialog source preview (demo) · AlertDialog "Delete Lead Source" · Drawer "Filter Sources" |
| `/inspections` | AlertDialog "Delete inspection(s)?" · Dialog report preview |
| `/client-list` | AlertDialog "Delete Client" / bulk delete · Drawer "Filter Clients" · quick-view Dialog ⚠️ never opened |
| `/client-list/:id` | Modal "Add New Task" · Dialog inspection · native confirm delete inspection · Sheet compose email |
| `/contacts` | Dialog "Add New/Edit Contact" · AlertDialog delete · Drawer "Filter Contacts" |
| `/clients/groups` | Dialog "Create New/Edit Group" · Dialog Manage Members · Dialog Group Details · AlertDialog "Delete Group" · Drawer "Filter Client Groups" |
| `/projects` | Dialog "Create/Edit Template" · AlertDialog "Archive roofing job?" · AlertDialog stage gate "Create estimate/inspection/invoice first?" · Drawer "Filter Jobs" |
| `/projects/:id` | Dialog "Add Roofing Task" |
| `/kanban` | Dialog "Create New/Edit Task" · AlertDialog "Delete Task" · Drawer "Filter Board" |
| `/invoice` | Dialog Record Payment · Dialog Send Invoice · Dialog demo preview · AlertDialog "Delete Invoice" · Drawer "Filter Invoices" |
| `/invoice/:id` | Drawer "Record Payment" · confirm "Email this invoice and a Stripe payment link…?" |
| `/invoice/create` | Dialog "New Client" |
| `/invoice/list` | native confirm "Are you sure you want to delete this invoice?" |
| `/payments` | Dialog "Record/Edit Payment" · Dialog "Payment Details" · AlertDialog "Delete this payment?" |
| `/quotes` | Dialog "Create New/Edit Quote" · Dialog quote detail · AlertDialog "Delete Quote" · Drawer "Filter Quotes" |
| `/roof-estimator` | Dialog "Add Funds to Wallet" · AlertDialog "Delete Estimate" |
| `/time-tracking` | Dialog "Add/Edit Time Entry" |
| `/employees` | Dialog "Add New/Edit Employee" · slide-over EmployeeDetailPanel · Dialog "Schedule Meeting" · Sheet "Employee Filters" · AlertDialog "Are you sure?" / "Delete N employees?" |
| `/employees/departments` | Dialog "Create New/Edit Department" · Sheet department card menu (mobile) |
| `/employees/attendance` | Dialog "Attendance Details" · Dialog "Edit Attendance Record" |
| `/employees/leave-requests` | Dialog "Request Time Off" · Sheet leave card menu (mobile) · Popover leave calendar |
| `/users` | Dialog "Add New/Edit User" · Dialog "Create/Edit Role" · Dialog "Invite Team Members" · Dialog user profile · Dialog "Suspend {name}?" · AlertDialog delete role/department |
| `/letterbox` | Dialog "New Message / Reply / Forward" · Dialog "My Mailbox" · AlertDialog "Delete … permanently?" · ZfPrompt Schedule Send date, new label |
| `/chats` | Dialog "New Conversation" · ZfPrompt Forward / Edit / Search in Chat / Location / Contact |
| `/calendar` | Dialog event editor · Dialog event details · Dialog "Calendar settings" · AlertDialog "Delete Event" · ZfPrompt (link/image in editor) |
| `/filemanager` | Dialog "Create New Folder" · Dialog Share "{name}" · Dialog file preview · AlertDialog delete |
| `/documents` | Dialog "Upload Document" · Dialog document details · AlertDialog "Delete Document" |
| `/support/*` | Dialog New Ticket · Dialog ticket detail · Dialog Close/Reopen ticket · AlertDialog "Delete Ticket" · Dialog KB article · Popover AI Insights |
| `/settings/*` | Settings confirm (12 messages) · TwoStepDialog · SuspendUsersDialog |
| `/workspace/integrations/stripe` | Settings confirm "Disconnect this workspace's Stripe account?…" |
| Public `/contact` | `<dialog>` "Chat with ZODO" |

#### 10.1.2 Unrouted / dead popups
`components/booking/AddBookingDialog` ("Add New Booking") · `components/expenses/AddExpenseDialog` · `components/employee/AddEmployeeDialog` (old duplicate of `employees/`) · `components/kanban/AddTaskDialog` · `features/roof-estimator/MaterialsLaborPanel` (Add/Edit Material, Labor Rate) · `features/whatsapp/WhatsAppConnectionModal` · pages Applications, BookingPages, Bookings, Ecommerce, Expenses, ServicesPage, Services, `pages/Leads/LeadSources.tsx` (old copy) — all unreachable from routes.

#### 10.1.3 Native `confirm()` call sites (⚠️ inconsistent with styled AlertDialogs)
| Where | Message |
|---|---|
| `components/invoices/InvoiceList.tsx:44` | "Are you sure you want to delete this invoice?" |
| `pages/ClientDetail.tsx:462` | "Delete this inspection?" |
| `pages/Leads/LeadDetailPage.tsx:525` | "Delete this inspection?" |
| `pages/Leads/LeadDetailPage.tsx:671` | "Delete this insurance claim?" |
| `pages/Leads/AllLeads.tsx:4973` | "Delete {n} selected lead(s)? This cannot be undone." |
| `pages/Services.tsx:61` (unrouted) | "Are you sure you want to delete this service?" |

#### 10.1.4 Settings confirmation messages (`useSettingsConfirmation`)
"Save changes to workspace preferences?" · "Save changes to the company profile?" · "Replace the workspace logo?" · "Save notification preferences?" · security save (2FA-aware) · "Save your outgoing mailbox settings and test the connection?" · "Save your incoming mailbox settings?" · "Save changes to this email template?" · "Send a test email to {address}?" · "Invite {email} to this workspace?" · "Change this team member's role and access permissions?" · "Revoke this session and sign out the device?" · Stripe "Disconnect this workspace's Stripe account?…" · Invoice payment link "Email this invoice and a Stripe payment link to {recipient}?…"

#### 10.1.5 Popups with no confirmation where one is expected
Pipeline lead delete · Department delete · Role delete · Leave reject · Chat delete · Notification delete.

### 10.5 Forms — critical findings (summary)
Full per-form notes are in 10.2–10.4 (≈220 ⚠️ items). The ones that lose or corrupt data, or act without consent:

| # | Severity | Form | Problem |
|---|---|---|---|
| 1 | 🔴 Data loss | Inspection Detail (`InspectionDetail.tsx`) | ~15 inputs never saved; Eaves/Rakes value grows on every save; "Hit Count" saved into damage rating. |
| 2 | 🔴 Data loss | Construction Estimator | Measurement step fields are not in the save payload. |
| 3 | 🔴 Data loss | Quotes create/edit | Email, Company, Priority, status, description not sent; free-typed client → `clientId: null`. |
| 4 | 🔴 Data loss | Create Invoice | Payment Reminders & Recurring options never sent; Send Invoice "Personal Message" ignored. |
| 5 | 🔴 Data loss | Add Client | Uploaded logo (base64) never saved; Contact type Partner/Vendor coerced to CLIENT. |
| 6 | 🔴 Wrong data | Payments edit (standalone) | Falls back to `invoices[0]` → may attach payment to an unrelated invoice. |
| 7 | 🔴 Wrong data | Settings › SMTP | "Replace" then empty save sends `password: ""` (can wipe stored password). |
| 8 | 🔴 No consent | Roof Estimator wizard **Generate** | Charges $20 wallet **and auto-emails the quote** with no confirm. |
| 9 | 🔴 Fake submit | Public `/contact` form (static HTML) & `/ai-estimator` LeadCaptureForm | Nothing is sent to a backend; user sees success. |
| 10 | 🟠 No confirm | Bulk delete invoices, quotes, files (incl. permanent), documents; role delete; department delete; leave reject; message/chat delete; check-out; webhook secret regenerate | Destructive actions run immediately. |
| 11 | 🟠 Error UX | Contact dialog, Group dialog, Chat new group, Role dialog, Calendar event, Invoice Record Payment/Send | Dialog closes **before** API resolves → typed data lost on failure. |
| 12 | 🟠 Double submit | Task form, Group members save, Support reply | No loading/disabled state. |
| 13 | 🟠 Can't clear fields | Inspection editor, Lead Source edit, Contacts | Empty values stripped from payload on edit. |
| 14 | 🟠 Validation gaps | Settings (no validation at all), Trade Show required fields, Inspection Date/Inspector, invite email, Users invite, Sender Email, Meeting link URL, Insert-link URL (`javascript:` allowed), negative numbers everywhere | |
| 15 | 🟠 Auth | Signup password ≥6 vs reset ≥8+complexity; workspace min-length ignored; expired OTP submittable; OTP backspace shifts digits; Login "Remember me" unused; debug OTP shown in toast | |
| 16 | 🟡 Locale | Employee/Profile address placeholders are US (94105, CA, USA) but validation requires Canadian postal/phone; UTC date parsing shifts dates by a day | |
| 17 | 🟡 Consistency | Two toast systems (Radix `use-toast` ×~66 files vs Sonner ×9); 6 native `confirm()`s vs styled AlertDialogs; Support uses custom `ci-modal` divs not Radix; many required fields missing `*` | |

---

### 10.2 Forms — CRM, clients, tasks & jobs

All paths are under `frontend/src/`.

**Validators used throughout.** These come from `packages/contracts/contact.ts`:
- `getPersonNameError`: letters plus `. ' -` and spaces. Error text is "`<label>` can only contain letters, spaces, apostrophes, periods, and hyphens." When required and empty: "`<label>` is required."
- `getCanadianPhoneError`: a 10-digit NANP number, or 11 digits starting with 1. Error text is "Enter a valid Canadian phone number."
- `getEmailAddressError`: zod email check. Error text is "Enter a valid email address."
- `getCanadianPostalCodeError`: error text is "Enter a valid Canadian postal code (e.g. A1A 1A1)."

---

#### 10.2.1 Leads: `pages/Leads/AllLeads.tsx`

##### Add New Lead / Edit Lead (LeadFormDialog) — `pages/Leads/AllLeads.tsx:1293` (renders at 1850)
- **Type:** Dialog with tabs, in wizard style.
  - The tabs, in order, are Basic Info, Property, Service, Qualification, Insurance (only when "Is This an Insurance Claim?" = Yes), Assessment, Lead Details.
  - Clicking a later tab only advances one step, and only if the current tab passes validation.
- **Trigger:**
  - Toolbar "Add Lead" (mobile, 5313) or "Add New Lead" in the "Grow your business" card (6062).
  - Row/card Edit (5947, 6000).
  - Edit in the side panel (6566).
  - Edit inside LeadDetailsDialog. That dialog is never opened, so this path is dead (see Notes).
  - Pipeline.tsx reuses this dialog (Pipeline.tsx:1790).
- **Title:** "Add New Lead" / "Edit Lead". Description: "Capture a new potential customer" / "Update lead information".
- **Fields:**

| Tab | Field label | Input type | Required | Validation / limits | Options or default |
|---|---|---|---|---|---|
| Basic Info | First Name * | text | Yes | getPersonNameError required | placeholder "John" |
| Basic Info | Last Name * | text | Yes | getPersonNameError required | "Doe" |
| Basic Info | Email Address * | email | Yes | getEmailAddressError required | "john@company.com" |
| Basic Info | Phone Number * | text | Yes | getCanadianPhoneError required | "+1 (416) 555-0123" |
| Basic Info | Secondary Phone | text | No | Canadian phone if filled | "Alt phone number" |
| Basic Info | Spouse / Co-Owner Name | text | No | person name if filled | "Jane Doe" |
| Basic Info | Company | text | No | none | "Acme Inc." |
| Property | Property Address | AddressAutocompleteInput | No | none; choosing a suggestion fills City, State, Zip | "123 Main Street" |
| Property | City | text | No | none | "Toronto" |
| Property | State / Province | text | No | none | "ON" |
| Property | Zip Code | text | No | Canadian postal code if filled; normalized on save | "M5V 2H1" |
| Property | Property Type | Select | No | — | Residential, Commercial, Multi-Family |
| Property | Location (General) | text | No | — | "Toronto, ON" |
| Service | What Service Do You Need? | Select | No | — | Roof Replacement, Roof Repair, Storm/Hail Damage, Roof Inspection, Leak Repair (Emergency), Gutters, Siding, Other |
| Service | Is This an Insurance Claim? | Select | No | "Yes" shows the Insurance tab | Yes, No, Not Sure |
| Service | How Urgent Is This? | Select | No | — | Emergency (Leaking Now!), ASAP (Within a few days), Within a couple weeks, Just getting quotes / planning ahead |
| Service | Preferred Contact Method | Select | No | — | Phone Call, Text, Email |
| Service | Best Time to Reach | Select | No | — | Morning (8am-12pm), Afternoon (12pm-5pm), Evening (5pm-8pm), Anytime |
| Service | Describe the Issue | textarea | No | 500 characters max: "Issue description must be 500 characters or less." | hint "Max 500 characters" |
| Service | How Did You Hear About Us? | Select | No | — | keys of `sourceIconMap`; default "website" |
| Qualification | Name Confirmed / Phone Confirmed / Email Confirmed / Address Confirmed | Checkbox ×4 | No | — | false |
| Qualification | Are You the Homeowner? | Select | No | — | Yes, No, Tenant |
| Qualification | Are You the Decision Maker? | Select | No | — | Yes, No, Need Spouse Approval |
| Qualification | Approximate Roof Age | Select | No | — | 0-5 / 5-10 / 10-15 / 15-20 / 20+ years, Unknown |
| Qualification | Current Roof Material | Select | No | — | Asphalt Shingle, Metal, Tile/Clay, Flat/TPO/EPDM, Wood Shake, Slate, Unknown |
| Qualification | Number of Stories | Select | No | — | 1 Story, 2 Stories, 3+ Stories |
| Qualification | Previous Roof Work? | Select | No | "Yes" shows Previous Work Details (text) | Yes, No, Unknown |
| Qualification | Known Damage Types | multi-checkbox chips | No | — | Leak, Missing Shingles, Storm Damage, Hail Damage, Wind Damage, Age/Wear, Sagging/Structural, Unknown |
| Qualification | When Did Damage Occur? | free text | No | — | "e.g., Last week, June 2024 storm" |
| Qualification | Budget Range | Select | No | — | Under $5,000, $5,000 - $10,000, $10,000 - $20,000, $20,000+, Insurance Covering, Not Sure |
| Qualification | Timeline for Work | Select | No | — | ASAP, 1-2 Weeks, Within 1 Month, 2-3 Months, Flexible / Just Exploring |
| Qualification | Financing Needed? | Select | No | — | Yes, No, Maybe |
| Qualification | Getting Other Quotes? | Select | No | — | Yes, No |
| Qualification | How Many Other Quotes? (shown when Getting Other Quotes = Yes) | number, min 1, max 10 | Required when shown | "Enter how many other quotes the lead is getting." / "Other quotes must be a whole number between 1 and 10." | "1-10" |
| Qualification | Top Priority | Select | No | — | Price, Quality of Materials, Speed/Timeline, Warranty, Company Reputation |
| Qualification | HOA Community? | Select | No | "Yes" shows HOA Restrictions Details (textarea) | Yes, No, Not Sure |
| Insurance | Insurance Company Name * | text | Yes | "Insurance company name is required." | "e.g., State Farm, Allstate, USAA..." |
| Insurance | Has Claim Been Filed? | Select | No | — | Yes, No, Planning To |
| Insurance | Claim Number | text | No | — | "Claim #" |
| Insurance | Adjuster Assigned? | Select | No | "Yes" shows the three adjuster fields below | Yes, No, Not Yet |
| Insurance | Adjuster Name / Adjuster Phone / Adjuster Email | text / text / email | No | name, phone and email validators if filled | — |
| Insurance | Adjuster Meeting Date | date | No | stored as `new Date(v).toISOString()` | — |
| Assessment | Lead Score (1-10) | number, 1–10 | No | "Lead score must be a whole number between 1 and 10." | — |
| Assessment | Next Step | Select | No | — | Schedule Inspection, Send More Info, Follow Up Later, Needs Insurance Filed First, Dead Lead |
| Assessment | Follow-Up Date | date + Hour (01-12) + Min (00-55, 5-minute steps) + AM/PM | No | time selects disabled until a date is set | — |
| Assessment | Inspection Date | same date/time picker as Follow-Up Date | No | — | — |
| Assessment | Disqualified Reason | Select | No | — | Not Homeowner, No Budget, Tire Kicker, Outside Service Area, No Authority, Unreachable, Other |
| Assessment | Qualification Notes | textarea | No | — | — |
| Lead Details | Status | Select | No | — | `leadStatuses`; default NEW |
| Lead Details | Temperature | Select | No | — | Hot, Warm, Cold; default WARM |
| Lead Details | Potential Value | number | No | "Potential value must be zero or greater." | "50000" |
| Lead Details | Assigned To | Select | No | — | Unassigned plus employees from `getEmployees()` |
| Lead Details | Lead Source | Select | No | — | No Source plus `GET /lead-sources/active` |
| Lead Details | Tags | text, comma-separated | No | — | "enterprise, priority, tech" |
| Lead Details | Job Title | text | No | — | "VP of Sales" |
| Lead Details | Website | text | No | `new URL()`: "Enter a valid website URL, including http:// or https://" | — |
| Lead Details | Notes | textarea | No | — | — |

- **Buttons:**
  - Cancel closes the dialog.
  - Previous goes back one tab.
  - Next validates the current tab.
  - On the last tab: "Add Lead" / "Update Lead". This re-validates every tab and jumps to the first invalid one.
    - Add calls `handleAddLead` (4339): `buildLeadMutationPayload` (resolves or creates tags via `GET /tags/all` and `POST /tags`), then `createLead` (`POST /leads`).
    - Edit calls `handleEditLead` (4482): `updateLead` (`PUT /leads/:id`).
  - While saving the button reads "Saving...".
- **Feedback:**
  - Add success: "Lead Added" / "`<first> <last>` has been added to your leads."
  - Edit success: "Lead Updated" / "The lead has been updated successfully."
  - Error: "Error" / server message or "Failed to add lead." / "Failed to update lead."
  - A 409 response with `DUPLICATE_LEAD_DETECTED` opens the duplicate AlertDialog.
  - Demo mode: "Demo lead created".
  - Inline errors use `FieldErrorMessage`.
- **Notes:**
  - ⚠️ `ownershipType` is in state and in the payload but has no input, so it is always empty.
  - ⚠️ "How Did You Hear About Us?" (`formData.source`) is never put into the API payload (`buildLeadMutationPayload` at 4111 omits it). The choice is silently dropped.
  - ⚠️ The side-panel Edit button is not gated on `canUpdateLeads`; the check only runs at submit.
  - ⚠️ Adjuster Meeting Date uses `new Date("YYYY-MM-DD").toISOString()`, which is UTC midnight. It can show as the previous day in Canadian time zones.
  - ⚠️ The Notes textarea edits the same `notes` field that LeadDetailPage serializes as structured "[date | author]" entries. Editing here can corrupt that note history.
  - ⚠️ `LeadDetailsDialog` (2979) is dead code: `setIsDetailsOpen(true)` is never called.

##### Potential Duplicate Detected — `pages/Leads/AllLeads.tsx:6170`
- **Type:** AlertDialog.
- **Trigger:** `createLead` returns 409 `DUPLICATE_LEAD_DETECTED`.
- **Fields:** none. Lists each match: name, lead number, matched-field chips, "Confidence: N%".
- **Buttons:**
  - "Merge" (one per match) calls `handleMergeWithDuplicate`: `createLead({...pending, skipDuplicateCheck:true})`, then `mergeLeads(target, new)` (`POST /leads/:target/merge`), then a refetch with `getLeads`.
  - "Cancel" clears the pending data.
  - "Create Anyway" calls `createLead` with `skipDuplicateCheck:true`.
- **Feedback:**
  - Create Anyway: "Lead Added" / "… has been added (duplicate check skipped)."
  - Merge: "Leads Merged" / "Lead data merged into existing record. N fields updated."
  - Error: "Error" / "Failed to add lead." or "Failed to merge leads."
- **Notes:**
  - ⚠️ Merge is not atomic. If `mergeLeads` fails after the create succeeds, an orphan duplicate lead is left behind.
  - ⚠️ `AlertDialogAction` closes the dialog before the async call finishes, and the buttons have no loading state.

##### Assign Selected Leads — `pages/Leads/AllLeads.tsx:6238`
- **Type:** Dialog.
- **Trigger:** bulk bar "Assign" (5756, 6088). Requires selected leads and `canUpdateLeads`.
- **Fields:**

| Field label | Input type | Required | Validation / limits | Options or default |
|---|---|---|---|---|
| Assign to | Select | Yes (enforced by toast) | "Assignee Required" / "Choose who these leads should be assigned to." | employees; placeholder "Select employee" |

- **Buttons:**
  - Cancel.
  - "Assign Leads" ("Assigning...") calls `api.post("/leads/bulk/assign", {leadIds, assignedToId})`.
- **Feedback:** "Leads Assigned" / "N lead(s) assigned to X." On error: "Error" / "Failed to assign selected leads."
- **Notes:** there is no "Unassigned" option, so the bulk action cannot clear assignees.

##### Add Tags — `pages/Leads/AllLeads.tsx:6272`
- **Type:** Dialog.
- **Trigger:** bulk bar "Add Tags" (5750).
- **Fields:**

| Field label | Input type | Required | Validation / limits | Options or default |
|---|---|---|---|---|
| Tags | text, comma-separated | Yes (toast) | "Tags Required" / "Enter at least one tag to add to the selected leads." | "Insurance Claim, High Value, Repeat Customer" |

- **Buttons:**
  - Cancel.
  - "Add Tags" ("Saving...") resolves tags, calls `GET /tags/all`, then `updateLead(id,{tagIds})` once per lead via `Promise.allSettled`.
- **Feedback:** "Tags Added" or "Tags Partially Added" / "N lead(s) updated…" or "X of Y lead(s) were updated." On error: "Failed to add tags to selected leads."
- **Notes:** N+1 PUTs. The selection is cleared even after a partial failure.

##### Delete Lead — `pages/Leads/AllLeads.tsx:6149`
- **Type:** AlertDialog.
- **Trigger:** row/card delete (5951, 6004).
- **Text:** "Are you sure you want to delete this lead? This action cannot be undone."
- **Buttons:** Cancel; "Delete" calls `handleDeleteLead` (4510), which calls `deleteLead` (`DELETE /leads/:id`).
- **Feedback:** "Lead Deleted" / "The lead has been removed." (destructive variant). On error: "Failed to delete lead."

##### Bulk delete confirm — `pages/Leads/AllLeads.tsx:4973`
- **Type:** native `window.confirm`.
- **Trigger:** bulk bar "Delete" (5811, 6098).
- **Text:** "Delete N selected lead(s)? This cannot be undone."
- **Effect:** `deleteLead` once per lead (`Promise.allSettled`).
- **Feedback:** "Leads Deleted" / "N lead(s) removed." or "Leads Partially Deleted" / "X of Y lead(s) were removed."
- **Notes:** ⚠️ Inconsistent with the styled single-delete AlertDialog. Both toast variants are "destructive".

##### Filter Leads — `pages/Leads/AllLeads.tsx:6301`
- **Type:** Drawer, mobile only (`open={isMobile && …}`). Desktop uses inline selects at 5565–5607.
- **Trigger:** Filter icon button (5549).
- **Fields:**

| Field label | Input type | Required | Validation / limits | Options or default |
|---|---|---|---|---|
| Lead Source | Select | No | — | All Sources plus `sourceIconMap` keys |
| Status | Select | No | — | All Statuses plus `leadStatuses` |
| Temperature | Select | No | — | All, Hot, Warm, Cold |
| Sort By | Select | No | — | Date Added (default), Lead Score, Value, Name |
| Sort Order | Select | No | — | Descending (default), Ascending |

- **Buttons:** "Clear Filters" resets everything including search. "Apply Filters" only closes the drawer; filters apply live.

##### Lead quick-view — `pages/Leads/AllLeads.tsx:6411`
- **Type:** Sheet.
- **Trigger:** row/card view (5943, 5996) or the Recent leads list (6059).
- **Content:** read-only status, temperature, "Score:", Contact, Potential Value, Assigned To, Property & Service, Notes.
- **Buttons:**
  - "Full Details" navigates to `/leads/:id`. In demo mode it shows the toast "Sample record".
  - "Edit" opens LeadFormDialog.
- **Notes:** ⚠️ It shows `Score: {lead.leadScore}`, which renders "Score: undefined" when there is no score. The list uses `displayScore`.

##### Schedule Meeting / Schedule Follow-up (ScheduleMeetingDialog) — `pages/Leads/AllLeads.tsx:3347`
- **Type:** Dialog.
- **Trigger:**
  - Changing status to QUALIFIED (`handleStatusChange` at 4583): mode "qualification".
  - "Schedule follow-up" action (4713): mode "followUp".
- **Fields:**

| Field label | Input type | Required | Validation / limits | Options or default |
|---|---|---|---|---|
| Meeting Type | 2 toggle cards | — | — | Online Meeting (default) / Offline Meeting |
| Meeting Title | text | No | falls back to "Meeting with…" / "Follow-up with…" | prefilled |
| Date | date | Yes (HTML `required`) | — | next weekday (computed in UTC) |
| Time | time | Yes (HTML `required`) | — | 10:00 |
| Duration | Select | No | — | 15 min, 30 min (default), 45 min, 1 hour, 1.5 hours, 2 hours |
| Meeting Link (online) | text | No | — | empty means `https://meet.google.com/new` |
| Location (offline) | text with autocomplete (`autocompleteAddress`, 3+ characters, 300 ms debounce) | Yes (HTML `required`) | — | — |
| Notes (optional) | textarea | No | — | — |

- **Buttons:**
  - "Skip for now" (follow-up mode: "Cancel"). In qualification mode it calls `updateLeadStatus(id,"QUALIFIED")`.
  - "Schedule Meeting" / "Schedule Follow-up" ("Scheduling...").
    - Qualification mode: `updateLeadStatus` (`PATCH /leads/:id/status`), then `createCalendarEvent`.
    - Follow-up mode: `createCalendarEvent`, then `updateLead({followUpDateTime,nextStep})`.
- **Feedback:**
  - "🎉 Lead Qualified & Meeting Scheduled!"
  - "Follow-up Scheduled"
  - Skip: "Status Updated" / "Lead marked as qualified (no meeting scheduled)."
  - Error: "Failed to schedule meeting."
- **Notes:**
  - ⚠️ In qualification mode, if `createCalendarEvent` fails the lead is already QUALIFIED and an error toast appears.
  - ⚠️ The meeting link is not validated as a URL.
  - ⚠️ The default date uses `toISOString()` (UTC), so in the evening "tomorrow" can be off by a day.

---

#### 10.2.2 Pipeline: `pages/Leads/Pipeline.tsx`

##### Add/Edit Lead (shared LeadFormDialog) — `pages/Leads/Pipeline.tsx:1790`
- **Type:** Dialog (same fields as AllLeads).
- **Trigger:** "Add Lead" (1686), mobile FAB (1758), column add, card Edit (`handleLeadEdit` 1071 refetches `getLeadById`).
- **Feedback:** "Lead Added", "Lead Updated", or "Error".
- **Notes:** (Checked by hand: `buildNewFieldsPayload` in Pipeline.tsx:1100 and AllLeads.tsx:4245 does return the extended fields. An earlier automated note saying they were dropped was wrong.)

##### Card Delete (no popup) — `pages/Leads/Pipeline.tsx:1087`
- **Type:** none. A direct action from the card dropdown "Delete" (432) or a swipe.
- **Effect:** `deleteLead`. Toast "Lead Deleted" / "`<name>` has been removed."
- **Notes:** ⚠️ No confirmation at all.

##### Filter Pipeline — Popover `pages/Leads/Pipeline.tsx:1619` (desktop) / Drawer `:1805` (mobile)
- **Type:** Popover on desktop, Drawer on mobile.
- **Trigger:** "Filter" button with an active-count badge.
- **Fields:**

| Field label | Input type | Required | Validation / limits | Options or default |
|---|---|---|---|---|
| Temperature | Select | No | — | All Temperatures, Hot, Warm, Cold |
| Lead Source | Select | No | — | All Sources plus `sourceOptions` |

- **Buttons:** "Clear Filters". The drawer also has "Apply Filters", which only closes it.

##### Convert Lead to Client — `pages/Leads/Pipeline.tsx:1862`
- **Type:** Dialog.
- **Trigger:** dragging a card into the "won" column (1324).
- **Fields:**

| Field label | Input type | Required | Validation / limits | Options or default |
|---|---|---|---|---|
| Client Type | 2 toggle cards | — | — | Individual / Company. Default is Company if the lead has a company. |
| Create Primary Contact | Switch (only for Company) | — | — | true |

- **Buttons:**
  - Cancel.
  - "Convert to Client" ("Converting...") calls `convertLead(id,{clientType,createContact})` (`POST /leads/:id/convert`) and moves the card to Won.
- **Feedback:** "🎉 Lead Converted!" / "X is now a client." Error: "Conversion Failed" plus an inline red box with the message.

##### Schedule Meeting (qualified drop) — `pages/Leads/Pipeline.tsx:1968`
- **Type:** Dialog.
- **Trigger:** dragging into "qualified" (1335).
- **Fields:** same as ScheduleMeetingDialog, except Duration is a native `<select>`. Labels: Meeting Title, Date (required), Time (required), Duration, Meeting Link / Location (required when offline), Notes (optional).
- **Buttons:**
  - "Skip for now" calls `updateLeadStatus` QUALIFIED.
  - "Schedule Meeting" calls `updateLeadStatus` then `createCalendarEvent`.
- **Feedback:** "🎉 Lead Qualified & Meeting Scheduled!" / "Lead Qualified" / "Error".
- **Notes:** ⚠️ If the calendar call fails, the dialog stays open after the status has already changed. Retrying re-PATCHes the status.

---

#### 10.2.3 Lead detail: `pages/Leads/LeadDetailPage.tsx`

##### Convert Lead to Client (ConvertLeadDialog) — `pages/Leads/LeadDetailPage.tsx:276`
- **Type:** Dialog.
- **Trigger:** "Convert" (804) or "Convert to Client" (820), when `canConvert`.
- **Fields:** Client Type (Individual / Company toggle) and Create Primary Contact (Switch, Company only, default true).
- **Buttons:** Cancel; "Convert to Client" calls `convertLead`, then navigates to `/client-list/:clientId`.
- **Feedback:** "🎉 Lead Converted!" / "Conversion Failed" plus inline error.

##### New Inspection / Edit Inspection — `pages/Leads/LeadDetailPage.tsx:1196`
- **Type:** Dialog wrapping InspectionEditor (see section 5), with `lockedLeadId` set.
- **Trigger:** "+ New" (1066) or the pencil icon (1076).
- **Description:** "Use the same inspection workflow as the standalone inspections module."
- **Notes:** ⚠️ A legacy `InspectionFormDialog` (1281) is still in the file but never rendered (dead code).

##### Inspection delete — `pages/Leads/LeadDetailPage.tsx:525`
- **Type:** native `confirm("Delete this inspection?")`.
- **Effect:** `deleteInspection(leadId, inspectionId)` (`DELETE /leads/:id/inspections/:iid`).
- **Feedback:** "Inspection deleted" / "Failed to delete inspection."

##### New Insurance Claim / Edit Insurance Claim (InsuranceClaimFormDialog) — `pages/Leads/LeadDetailPage.tsx:1501`
- **Type:** Dialog.
- **Trigger:** "+ New Claim" (947), "+ New" (1085), or the pencil icon (1095).
- **Fields** (none required, no validation):

| Field label | Input type | Required | Validation / limits | Options or default |
|---|---|---|---|---|
| Claim Number | text | No | — | — |
| Claim Status | native select | No | — | Select..., Open, In Review, Approved, Denied, Supplement |
| Insurance Estimate (ACV) $ | number | No | none (negatives allowed) | — |
| Recoverable Depreciation $ | number | No | none | — |
| Full RCV Amount $ | number | No | none | — |
| Deductible Amount $ | number | No | none | — |
| Supplement Needed | Switch | No | — | — |
| Supplement Amount $ | number | No | always shown | — |
| Supplement Status | native select | No | — | Pending, Submitted, Approved, Denied |
| Mortgage Company | text | No | — | — |
| Mortgage Company Address | AddressAutocompleteInput | No | — | — |
| Mortgage Loan Number | text | No | — | — |
| Claim Notes | textarea | No | — | — |

- **Buttons:**
  - Cancel.
  - "Create Claim" / "Update Claim" calls `createInsuranceClaim(leadId,data)` (`POST /leads/:id/insurance-claims`) or `updateInsuranceClaim` (`PUT …/:claimId`).
- **Feedback:** "Insurance claim created" / "Insurance claim updated" / "Error" / "Failed to save insurance claim."
- **Notes:**
  - ⚠️ Empty values are stripped from the payload, so on edit a field cannot be cleared.
  - ⚠️ `setSaving(false)` is not in a `finally`. It works only because `onSave` catches its own errors.
  - ⚠️ No numeric or negative checks.

##### Insurance claim delete — `pages/Leads/LeadDetailPage.tsx:671`
- **Type:** native `confirm("Delete this insurance claim?")`.
- **Effect:** `deleteInsuranceClaim`.
- **Feedback:** "Insurance claim deleted" / "Failed to delete insurance claim."

##### Add note — `pages/Leads/LeadDetailPage.tsx:1131` (handler 681)
- **Type:** inline form.
- **Fields:** textarea, placeholder "Type your note here...". Must be non-blank.
- **Buttons:** "Save Note" (disabled when empty or saving) prepends a `{id,content,date,author}` entry and calls `updateLead(id,{notes: serializeLeadNotes(...)})`.
- **Feedback:** "Note saved" / "Error" / "Failed to save note."
- **Notes:** ⚠️ Notes are stored as serialized text in the lead's `notes` field, which LeadFormDialog's Notes box also edits.

---

#### 10.2.4 Lead sources

##### Add Lead Source (AddSourceDialog) — `pages/LeadSources/AddSourceDialog.tsx:42`
- **Type:** 5-step wizard inside a Dialog: "Select Source Type", "Configure Source", "Assignment Rules", "Automation", "Review & Create".
- **Trigger:** Add Source on the LeadSources page. An optional `initialType` pre-selects the type.

**Step 1: Choose Source Type.**
- Cards from `GET /lead-sources/types`, grouped "🌐 Digital Sources" / "📋 Manual Sources".
- Next is disabled until a type is chosen.

**Step 2: Configure Source.**

| Field label | Input type | Required | Validation / limits | Options or default |
|---|---|---|---|---|
| Source Name * | text | Yes (Next disabled if blank) | trim length > 0 | "`<Type> - Main`" |
| Description (optional) | textarea | No | — | — |
| Cost Per Lead ($) (hidden for GOOGLE_ADS and SOCIAL_MEDIA) | number | No | none | — |
| Monthly Budget ($) (same condition) | number | No | none | — |

Type-specific config, all under `pages/LeadSources/config/*`:
- **REFERRAL (`ReferralConfig.tsx`)**
  - Referral Types: checkboxes Customer Referral, Partner Referral, Insurance Agent Referral, Real Estate Agent Referral, Employee Referral, Other. Default customer.
  - Referral Rewards: checkbox. When on:
    - Reward Type (radio): Fixed Amount, % of Job Value, Gift Card, Service Discount.
    - Reward Amount ($), or Reward Percentage (%) (min 0, max 50), or Gift Card Value ($) plus Gift Card Type (Amazon, Visa, Home Depot, Lowe's, Restaurant, Other), or Discount Type (Fixed Amount Off / Percentage Off) plus Discount Value.
    - "When is reward paid?": When lead is qualified, …appointment is set, …proposal is accepted, …job is completed, …payment is received (default).
  - Referral Links: checkbox (default on), plus Custom Landing Page (optional).
- **TRADE_SHOW (`TradeShowConfig.tsx`)**
  - Event/Trade Show Name *, Start Date * (date), End Date * (date).
  - Venue Name, Address, City, State (US states select), Zip, Booth Number.
  - Lead Collection Method (radio): Manual Entry, Badge Scanner Import, QR Code Form, Tablet Form.
  - Event Budget & Goals: checkbox, then Total Event Cost ($), Lead Goal, Revenue Goal ($).
- **WEBSITE (`WebsiteConfig.tsx`)**
  - Your Website URL ("For reference only").
  - Instruction tabs: WordPress, Webflow, Squarespace, Custom HTML, Zapier.
- **GOOGLE_ADS / SOCIAL_MEDIA**
  - "How would you like to connect?" radio: Direct API Sync (Advanced), Use Webhook URL (Recommended, default), Manual Entry.
  - API mode adds `ApiConnectionFields`: API Endpoint, Request Method (GET/POST), Leads Path, Auth Type (No Auth / Bearer Token / Custom Header / Query Param), Incremental Sync Param, Header Name or Query Param, Token / API Key.
  - `FieldMappingEditor` ("Lead Form Mapping" / "Lead Payload Mapping"): Incoming Field, CRM Field, Transform, plus "Add Field".
  - Account / Campaign Label (Social: Page / Campaign Label), Lead Form Name (Social: Form Name).
  - Social only: platform checkboxes Facebook, Instagram (default), TikTok, LinkedIn, Twitter/X, Other.
  - Cost Tracking checkbox, then Avg. Cost Per Lead ($), Monthly Budget ($).
- **EMAIL_CAMPAIGN (`EmailCampaignConfig.tsx`)**
  - Platform radio: Mailchimp, Constant Contact, SendGrid, HubSpot, ActiveCampaign, Other / Webhook (default).
  - Non-"other" platforms show a disabled "Connect with X — Coming Soon" button.
  - "When should a lead be created?" checkboxes: When someone fills out an embedded form (default), …clicks a specific link in email, …replies to email, …is added to a specific list/segment.
  - Link URL or UTM parameter to track (shown when link_click is checked).
  - Track Campaign Source checkbox.

**Step 3: Assignment.**
- Auto-Assign Leads (checkbox). When on:
  - Method: Manual (specific person) (default MANUAL_ASSIGN), Round Robin, Load Balanced.
  - Assign To (employee select, Manual only).

**Step 4: Automation.**
- Checkboxes: Send Welcome Email (off), Create Follow-Up Task (on, "after 30 min"), Notify Assigned Rep (on).

**Step 5: Review.** Read-only summary.

- **Buttons:**
  - Cancel / Back.
  - Next, disabled by `canProceed`, which only checks step 1 and step 2's name.
  - "Create Source" ("Creating...") runs `buildLeadSourcePayload`, then `api.post("/lead-sources", payload)`.
- **Feedback:**
  - Success: "Source Created" / "\"`<name>`\" has been added successfully."
  - Error: "Error" / server message or "Failed to create source".
  - API mode without an endpoint: "API endpoint required" / "Add an API endpoint or switch to webhook mode before creating this source."
- **Notes:**
  - ⚠️ The Trade Show fields Event/Trade Show Name *, Start Date * and End Date * are marked required but never validated. There is also no end ≥ start check.
  - ⚠️ The API-endpoint check only runs at final submit (step 5), not at step 2.
  - ⚠️ Auto-assign with Manual method and no employee is allowed.
  - ⚠️ `assignedUserId` is still sent after switching the method to Round Robin.
  - ⚠️ Costs, budgets and reward amounts accept negatives. Reward % max 50 is only an HTML attribute.
  - ⚠️ No URL validation on the website, landing page or API endpoint.
  - ⚠️ The API token is stored in plain `integrationConfig`.

##### Lead Source detail: Settings tab — `pages/LeadSources/LeadSourceDetail.tsx:410` (handler `handleSave` 192)
- **Type:** inline page form ("General Settings").
- **Fields:**

| Field label | Input type | Required | Validation / limits | Options or default |
|---|---|---|---|---|
| Source Name | text | No (not enforced) | none | loaded |
| Description | text | No | — | "Optional" |
| Cost Per Lead ($) | number | No | none | — |
| Monthly Budget ($) | number | No | none | — |
| Auto-Assign Leads | Checkbox | — | — | — |
| Send Welcome Email / Create Follow-Up Task / Notify Assigned Rep | Checkbox ×3 | — | — | — |

- **Buttons:**
  - "Save Changes" calls `api.put("/lead-sources/:id", {...})`.
  - Header actions: pause/resume/test (`POST /lead-sources/:id/pause|resume|test`).
  - Connection tab: regenerate secret (`POST …/webhook/regenerate`).
- **Feedback:**
  - Save: "Saved" / "Settings updated successfully"; error "Failed to save".
  - Actions: "Success" / "Source pause d"; test result "OK" / "Issue".
  - Regenerate: "Webhook secret regenerated".
- **Notes:**
  - ⚠️ The name can be saved blank.
  - ⚠️ `assignmentMethod` is sent from state but has no UI. The assignee, follow-up delay and all type-specific `integrationConfig` cannot be edited after creation.
  - ⚠️ Regenerating the webhook secret has no confirmation, and it breaks existing integrations.

##### Delete Lead Source — `pages/LeadSources/LeadSources.tsx:922` (handler 530)
- **Type:** AlertDialog.
- **Trigger:** card or dropdown Delete (690, 709, 798).
- **Text:** "Are you sure you want to delete "X"? This cannot be undone. Sources with existing leads cannot be deleted."
- **Buttons:** Cancel; "Delete" calls `api.delete("/lead-sources/:id")`.
- **Feedback:** "Deleted" / "\"X\" has been deleted"; error is the server message or "Failed to delete".

---

#### 10.2.5 Inspections

##### InspectionEditor — `components/inspections/InspectionEditor.tsx:545`
- **Type:** embedded multi-tab form (General, Roof Assessment, Damage, Materials, Estimate, Scheduling).
- **Trigger:** used by the LeadDetailPage dialog, the ClientDetail inspection modal (1066), and the inspections create/edit page.
- **Layout:** it renders a "1 Inspection Information" reference block (1173) **and** an "Inspection Source" section **and** the General tab. Several fields therefore appear twice.

Reference block:

| Field label | Input type | Required | Validation / limits | Options or default |
|---|---|---|---|---|
| Client / Lead * | native select with optgroups | Marked * | — | Leads, Clients, "Create a new client" |
| Property Address * | read-only | Marked * | — | from the selection |
| Inspection Date * | date | Marked * | **not validated** | today (UTC) |
| Inspection Time | time | No | — | 09:00 |
| Inspector * | text | Marked * | **not validated** | "Inspector name" |
| Weather | text | No | — | "Clear" |
| Inspection Type | select | No | — | Initial, Follow-up, Re-inspect, Insurance, Final, Storm Damage, Maintenance, Other (Other filtered out) |
| Reference / Record ID | read-only | — | — | — |

Inspection Source section (create mode only):
- Toggle buttons: Existing Lead / Existing Client / New Client.
- Lead search ("Search leads by name, email, phone, or address") and client search: 8 results each.
- New Client fields: Name *, Email *, Phone *, Company, Address (autocomplete, "Start typing an address"), City, Province / State, Postal Code, New Client Notes.
  - The reference block's manual mode instead shows Client Name *, Email *, Phone *, Property Address *.

Tabs. Selects with "Other" switch to a free-text input.
- **General:** Inspection Date (datetime-local), Inspector Name, Inspection Type, Weather Conditions, Access Method (Ladder, Drone, Walk-on, Binoculars, Other; default Ladder), Overall Condition (Poor, Fair, Good, Excellent, Other), Inspector Notes, Customer Feedback, Internal Notes.
- **Roof Assessment:**
  - Roof Style (Gable, Hip, Flat, Mansard, Gambrel, Shed, Other).
  - Roof Pitch (Low (2-4), Medium (5-7), Steep (8-12), Other).
  - Numbers: Total Squares, Ridge/Valley/Eave/Rake Length (ft), Number of Layers.
  - Decking Type (Plywood, OSB, 1x6, Skip, Other); Decking Condition (Good, Needs Repair, Needs Replace, Other).
  - Underlayment Type (Felt, Synthetic, Ice & Water, Other); Ventilation Type (Ridge, Box, Turbine, Power, Soffit, Other); Ventilation Count.
  - Flashing Condition (Good, Repair, Replace, Other); Gutter Condition (Good, Repair, Replace, None, Other).
  - Skylight Count, Skylight Condition.
  - Chimney Present (switch) + Chimney Condition.
  - Soffit / Fascia Condition.
  - Drip Edge Present (switch) + Drip Edge Condition.
  - Ice / Water Shield Present (switch).
- **Damage:** Storm Damage Found (switch), Hail Size Found (Pea, Marble, Quarter, Golf Ball, Baseball, Other), Wind Damage Details, Hail Damage Details, Test Square Results, Interior Damage Found (switch), Overall Damage Rating (None, Minor, Moderate, Severe, Total Loss, Other), Interior Damage Details.
- **Materials:** Proposed Material (Asphalt, Metal, Tile, Flat, Wood, Slate, Other), Shingle Brand / Line / Color, Underlayment Choice, Ridge Cap Type, Ventilation Plan, Drip Edge Color, Warranty Type (Manufacturer, Workmanship, Extended, Other), Warranty Years.
- **Estimate:**
  - Material / Labor / Tear-Off / Permit / Dumpster / Misc Cost ($).
  - Subtotal ($) is auto-computed. Overhead %, Profit %.
  - Total Estimate ($) is auto-computed.
  - Customer Price ($), Deposit Required ($), Deposit Collected (switch).
  - Payment Method (Cash, Check, Card, Financing, Insurance, Other).
- **Scheduling:** Tentative Start Date, Estimated Duration (1 Day, 2-3 Days, 1 Week, 2 Weeks, 3+ Weeks), Crew Size, Crew Lead Name, Materials Ordered + Materials Delivery Date, Permit Pulled + Permit Number, Dumpster Ordered + Dumpster Delivery Date.
- Photos: `InspectionPhotoSection`, images only.

- **Validation:** only `validateCreateSource` (create mode) runs, on Next, on tab jumps and on save:
  - "Lead required" / "Select a lead for this inspection."
  - "Client required" / "Select a client for this inspection."
  - "Customer details required" / "Name, email, phone, and address are required to create a client from this inspection."
- **Buttons:**
  - Cancel.
  - "Save Draft" calls `createInspection` (`POST /inspections`) or `updateInspection` (`PUT /inspections/:id`), then uploads photos with `uploadFile` and calls `updateInspection({photoFileIds})`. Removed photos are deleted with `deleteFile`.
  - Next, or "Save & Complete" on the Scheduling tab (sets `estimateStatus:"completed"`).
  - Window events `zodo:inspection-save-draft` and `zodo:inspection-complete` also trigger saves.
- **Feedback:**
  - "Inspection created" / "Inspection saved as draft" / "Inspection updated" / "Inspection completed".
  - Error: "Save failed" / server message or "We couldn't save this inspection right now."
  - Load errors: "Load failed", "Photo load failed".
- **Notes:**
  - ⚠️ Inspection Date * and Inspector * are marked required but not enforced.
  - ⚠️ Manual-client email and phone are not format-validated, unlike every other form.
  - ⚠️ Duplicate controls: two source pickers, and Inspection Date, Inspector and Type appear both in the reference block and in the General tab.
  - ⚠️ Edit cannot clear fields. The payload uses `|| undefined`, and the service's `stripNullishFields` drops null and undefined.
  - ⚠️ Subtotal and Total Estimate are editable but overwritten by the auto-calculation.
  - ⚠️ No negative-number checks.
  - ⚠️ The default `inspectionDate` uses `toISOString().slice(0,16)` (UTC).
  - ⚠️ Photo upload failures after the record is saved surface as "Save failed", even though the inspection was saved.

##### InspectionReportPreviewDialog — `components/inspections/InspectionReportPreviewDialog.tsx:22`
- **Type:** Dialog.
- **Trigger:** "Generate PDF" or preview from the inspection pages.
- **Title:** default "Inspection Report Preview"; subtitle is the file name.
- **Fields:** none (iframe PDF).
- **States:** "Generating inspection PDF", or "Preview unavailable" / "Try generating the inspection report again."
- **Buttons:** "Download" (disabled while there is no URL or it is loading) calls the `onDownload` prop.

##### Inspection Report page form — `pages/Inspections/InspectionDetail.tsx` (save 625)
- **Type:** inline page form.
- **Fields:**
  - Roof Measurements source toggle: 📷 EagleView / 📡 Hover / ✏️ Manual.
  - Measurements: Total Squares, Pitch, Stories, Predominant, Hip/Ridge, Valley, Eaves/Rakes, Flashing, Gutters (text inputs).
  - Damage-check chips: hail, wind, flashing, gutter, deck.
  - ROOF FIELD: Shingles Condition (radio), Hail Size, Hit Count.
  - FLASHINGS: Step Flashing (Good, Damaged, Replace), Pipe Boots.
  - Ridge Cap, Hip Shingles.
  - GUTTERS: Condition (Replace, Repair, Clean Only), Downspouts (Replace All, Repair).
  - VENTILATION: Ridge Vent, Soffit Vent, Box Vents (switches), Recommendation.
  - Decking Condition, Soft Spots, Replacement Squares.
  - Photos.
  - 📝 Inspector Notes (textarea, maxLength 2000, counter).
  - Recommendation (radio): Full Replacement, Partial Repair, No Action.
- **Buttons:**
  - "Generate PDF" calls `ensureInspectionReportFile`.
  - "Save Draft" and the bottom ghost save call `updateInspection(id,payload)` with `estimateStatus:"pending"`.
  - "Complete" saves with `estimateStatus:"completed"`.
  - "Generate Estimate" navigates to `/roof-estimator`.
  - "Schedule Adjuster Meeting" does nothing.
  - "Back" navigates to `/inspections`.
- **Feedback:** "Report Saved" / "Report Completed" / "Error" / "Failed to save inspection."; "Inspection PDF ready" / "PDF generation failed"; "Photos uploaded", "Images only", "Photo removed", "Upload failed".
- **Notes:**
  - ⚠️ These inputs are never saved: Stories, Predominant, Flashing, Gutters, Pipe Boots, Ridge Cap, Hip Shingles, Downspouts, ventilation Recommendation, Soft Spots, Replacement Squares, the measurement source toggle, and the flashing/gutter/deck damage chips.
  - ⚠️ Eaves/Rakes loads as eave+rake but saves into `eaveLength` only. `rakeLength` is unchanged, so the value grows on every save and reload.
  - ⚠️ "Hit Count" is saved into `overallDamageRating`.
  - ⚠️ Lowercase values ("damaged"/"replace") don't match InspectionEditor's capitalized options.
  - ⚠️ The Gutter Condition radio has no "Good" option, yet defaults to "good".
  - ⚠️ `estimateStatus` "pending" here versus "draft" in the editor.
  - ⚠️ null values are stripped by the service, so fields cannot be cleared.
  - ⚠️ "Schedule Adjuster Meeting" has no `onClick`.
  - ⚠️ The measurement inputs are free text with no numeric validation.

---

#### 10.2.6 Clients

##### Add New Client / Edit Client — `pages/AddClient.tsx` (validate 368, submit 734)
- **Type:** inline page form.
- **Fields:**

| Field label | Input type | Required | Validation / limits | Options or default |
|---|---|---|---|---|
| Client Logo / Photo | file, image/* | No | 10 KB max: "File too large" / "Please select a client photo under 10KB." | "Supports JPG, PNG (Max 10KB)" |
| Client / Company Name * | text | Yes | "Client / Company name is required."; Individual type uses the person-name rule | "e.g. Maple Leaf Tech" |
| Client Type | Select | — | — | Business, Individual |
| Primary Email * | email | Yes | getEmailAddressError | "contact@domain.ca" |
| Primary Phone * | text | Yes | Canadian phone | "+1 (416) 555-0199" |
| Status | Select | — | — | Active, Inactive, Pending |
| Assigned Owner | Select | — | sent only if a UUID | employees |
| GST/HST Number | text | — | — | "12345 6789 RT0001" |
| PST/QST Number | text | — | — | "If applicable" |
| Business Structure | Select | — | — | `businessTypes` |
| Corp Registration No. | text | — | — | "123456-7" |
| Street Address | autocomplete | — | — | "123 King St W" |
| (Address line 2) | text | — | — | "Suite 100 (Optional)" |
| City | text | — | — | "Toronto" |
| Province / Territory | Select | — | — | Canadian provinces |
| Postal Code | text | — | Canadian postal code if filled | "M5V 2T6" |
| Country | text, disabled | — | — | "Canada" |
| Notes | textarea | — | — | "Internal notes about this client..." |
| Contact Name | text | — | person name | "e.g. Jane Doe" |
| Position | text | — | — | "e.g. VP Sales" |
| Direct Phone | text | — | Canadian phone | "+1 (555) 123-4567" |
| Credit Limit ($) | number | — | none | "0.00" |
| Payment Terms | Select | — | — | Due on Receipt, Net 15, Net 30, Net 45, Net 60 |
| Currency | Select | — | — | CAD ($), USD ($), EUR (€) |
| Property Type | Select | — | — | Residential, Commercial, Multi-Family |
| Number of Stories | Select | — | — | 1 Story, 2 Stories, 3+ Stories |
| Service Type | Select | — | — | Roof Replacement, Roof Repair, Storm/Hail Damage, Inspection, Maintenance, Gutter Work, Siding, Other |
| Preferred Contact Method | Select | — | — | Phone Call, Text, Email |
| Best Time to Contact | Select | — | — | Morning, Afternoon, Evening, Anytime |
| Current Roof Material | Select | — | — | Asphalt Shingles, Metal, Tile, Flat/TPO, Wood Shake, Slate, Unknown |
| Roof Age | Select | — | — | 0-5 … 20+ years, Unknown |
| Insurance Company Name | text | — | — | "e.g. State Farm, Allstate" |
| Insurance Claim? | Select | — | — | Yes, No, Not Sure |
| Homeowner? | Select | — | — | Yes, No, Tenant |
| HOA? | Select | — | — | (options) |
| HOA Restrictions | textarea | — | — | — |
| Spouse / Co-Owner Name | text | — | person name | — |
| Secondary Phone | text | — | Canadian phone | — |
| Lead Source | Select | — | — | `leadSources` |
| Client Category | Select | — | — | VIP, Regular (default), New |
| Tags | text | — | — | "e.g. Tech, Retail" |

- **Buttons:**
  - Cancel navigates to `/client-list`.
  - "Save Client" / "Update Client" (header and footer) calls `createClient` or `updateClient` from `@/services/clientService`, then navigates to `/client-list`.
- **Feedback:**
  - Validation: "Validation error" / "Please fix the highlighted client details and try again." plus inline errors.
  - Success: "Success!" / "Client created successfully." or "Client updated successfully."
  - Error: server message or "Failed to save. Check required fields."
  - Load failure: "Error", then navigates away.
- **Notes:**
  - ⚠️ The uploaded logo is never saved. It is stored as a base64 `data:` URL, and `mapFormDataToApiPayload` only sends `clientLogo` when the value matches `^https?://`.
  - ⚠️ Credit Limit allows negatives.
  - ⚠️ The edit banner says "All changes will be saved automatically", but there is no autosave.

##### Add New Contact / Edit Contact (ContactDialog) — `pages/ClientContactList.tsx:846`
- **Type:** Dialog on desktop, Drawer on mobile.
- **Trigger:** Add or Edit contact (1688, 1693).
- **Fields:**

| Field label | Input type | Required | Validation / limits | Options or default |
|---|---|---|---|---|
| Contact Name * | text | Yes | person name required | "John Doe" |
| Company | Select | No | — | clients; "Select company" |
| Type | Select | — | — | Client (default), Lead, Partner, Vendor |
| Job Title | text | — | — | "CEO, Manager..." |
| Department | text | — | — | "Sales, Marketing..." |
| Email Address * | email | Yes | email required | "john@company.com" |
| Office Phone | text | — | Canadian phone | "+1 (555) 000-0000" |
| Mobile | text | — | Canadian phone | same |
| LinkedIn URL | text | — | `new URL`: "Enter a valid LinkedIn URL, including http:// or https://" | "https://linkedin.com/in/username" |
| Primary Contact | Checkbox | — | — | "Set as the main contact for this company"; false |

- **Buttons:**
  - Cancel.
  - "Add Contact" / "Update Contact" (disabled if name or email is empty) calls `api.post("/contacts")` (`handleAddContact` 1405) or `api.put("/contacts/:id")` (`handleUpdateContact` 1438).
- **Feedback:** "Success" / "Contact added successfully" or "Contact updated successfully"; "Error" / "Failed to add contact." or "Failed to update contact."
- **Notes:**
  - ⚠️ On create, Type "Partner" or "Vendor" is coerced to "CLIENT". The edit path sends the uppercased value as-is.
  - ⚠️ `notes` is in form state but has no UI and is not sent.
  - ⚠️ A company cannot be unlinked on edit: an empty `clientId` becomes `undefined` and is not sent.

##### Delete Contact — `pages/ClientContactList.tsx:2488`
- **Type:** AlertDialog.
- **Text:** "Are you sure you want to delete X? This action cannot be undone."
- **Buttons:** Cancel; "Delete Contact" ("Deleting...") calls `api.delete("/contacts/:id")`.
- **Feedback:** "Deleted" / "X has been deleted."; error "Failed to delete contact".
- **Notes:** dark text (`text-[#0F172A]`) on a red button, so contrast is poor.

##### Create New Group / Edit Group (GroupFormDialog) — `pages/ClientGroups.tsx:1120`
- **Type:** Dialog.
- **Fields:**

| Field label | Input type | Required | Validation / limits | Options or default |
|---|---|---|---|---|
| Group Name * | text | Yes (submit disabled if blank) | no max length | "e.g., Enterprise Clients, VIP Members" |
| Description | textarea | — | no max length | "Describe this group's purpose..." |
| Group Type | Select | — | — | Segment, Tier, Industry, Region, Custom (default) |
| Icon | icon grid | — | — | users |
| Color | swatches | — | — | #3B82F6 |
| Auto-update Members | Switch | — | — | false |

- **Buttons:** Cancel; Create/Update calls `handleFormSubmit` (2104), which calls `createGroupApi` or `updateGroupApi`, then `fetchData`.
- **Feedback:** "Group Created" / "Group Updated" / "Error" / "Failed to save group".
- **Notes:**
  - ⚠️ The dialog closes immediately, before the API resolves (`onSubmit` is not awaited), so typed data is lost on error.
  - ⚠️ `isAutomatic` (Auto-update Members) is never sent.
  - ⚠️ No 100/500 character limits, although the JSON import enforces them.

##### Manage Members (ManageMembersDialog) — `pages/ClientGroups.tsx:1370`
- **Type:** Dialog, or Drawer on mobile.
- **Fields:** "Search clients..." plus a selectable client list.
- **Buttons:**
  - Cancel.
  - "Save Changes" calls `addGroupMembers(groupId, toAdd)`, then `removeGroupMember` once per removed client, sequentially.
- **Feedback:** "Members Updated" / "N members in X."; "Update Failed" / "Could not save all group membership changes…"
- **Notes:** ⚠️ Save has no loading or disabled state, so double-submit is possible. Membership changes are not atomic.

##### Group Details (GroupDetailsDialog) — `pages/ClientGroups.tsx:1580`
- **Type:** Dialog, read-only.
- **Content:** stats (Total Members, Active, Total Revenue, Avg Projects) and a members table.
- **Buttons:** "Manage", "Email Group", "Export" (all disabled when `!memberDetailsAvailable`), "Edit Group".

##### Delete Group — `pages/ClientGroups.tsx:2768`
- **Type:** AlertDialog.
- **Text:** "…This action cannot be undone. The clients in this group will not be deleted."
- **Buttons:** "Delete Group" calls `deleteGroupApi`.
- **Feedback:** "Group Deleted" / "Failed to delete group".

##### Client detail: Add New Task — `pages/ClientDetail.tsx:1030` (handler 447)
- **Type:** custom div modal, not a Dialog (no focus trap, no Esc).
- **Fields:** Task Title (text, "Enter task description...", must be non-blank), Due Date (date), Priority (native select: High, Medium (default), Low).
- **Buttons:** Cancel; "Add Task" calls `createTask({title, dueDate, priority, clientId, status:"TODO"})`.
- **Feedback:** "Task Created" / "Error" / "Failed to create task."
- **Notes:** ⚠️ "Add Task" is enabled with an empty title and silently does nothing.

##### Client detail: Internal Notes — `pages/ClientDetail.tsx:995` (handler 424)
- **Type:** inline form.
- **Fields:** textarea "Type your note here...".
- **Buttons:** "Save Note" prepends the note with a `---` separator and calls `updateClient(id,{internalNotes})`.
- **Feedback:** "Note Saved" / "Your note has been saved."

##### Client detail: inspection delete — `pages/ClientDetail.tsx:462`
- **Type:** native `confirm("Delete this inspection?")`.
- **Effect:** `deleteInspection(id)` (`DELETE /inspections/:id`).

---

#### 10.2.7 Tasks

##### Create Task / Edit Task (TaskFormDialog) — `pages/Tasks.tsx:1131`
- **Type:** Dialog.
- **Fields:**

| Field label | Input type | Required | Validation / limits | Options or default |
|---|---|---|---|---|
| Title * | text | Yes (submit disabled) | — | "Enter task title" |
| Description | textarea | — | — | — |
| Status | Select | — | — | To Do (default), In Progress, In Review, Completed, Cancelled |
| Priority | Select | — | — | Low, Medium (default), High, Urgent |
| Project | Select | — | — | No Project plus projects |
| Category | Select | — | — | Roof Inspection, Roof Repair, Roof Replacement, Gutters & Fascia, Insurance Claim, Materials & Delivery, Permits & Paperwork, Customer Follow-up, Other |
| Due Date | Calendar popover | — | — | — |
| Estimated Time (minutes) | number | — | none | "e.g., 120" |
| Assignees | search + pick list | — | **single only** | users from `getUsers()` (employeeId) |
| Subtasks | text + add list | — | — | "Add a subtask..." |
| Tags | text | — | — | comma-separated |
| Recurring Task | Switch | — | — | false |

- **Buttons:** Cancel; Create/Update calls `createTaskApi(buildTaskPayload)` or `updateTaskApi(id, buildTaskPayload({...currentTask,...data}))`.
- **Feedback:** "Task Created" / "Task Updated" / "Error". Demo mode: "Demo task created".
- **Notes:**
  - ⚠️ No saving or disabled state, so double-click creates duplicate tasks.
  - ⚠️ The "Assignees" UI implies multiple people, but toggling replaces the selection, and only `assignees[0]` is sent.
  - ⚠️ "Recurring Task" has no schedule fields.
  - ⚠️ Negative estimated time is allowed.

##### TaskDetailsDialog — `pages/Tasks.tsx:1700`
- **Type:** Dialog, read-only details.
- **Buttons:**
  - Complete toggle calls `updateTaskStatus`.
  - Star toggle calls `updateTaskApi({isStarred})`.
  - Clicking a subtask calls `updateTaskApi({subtasks})`.
  - "Delete" opens the Delete Task AlertDialog.
  - "Edit Task" opens TaskFormDialog.
  - All gated by `canUpdate` / `canDelete`.

##### Delete Task — `pages/Tasks.tsx:3017`
- **Type:** AlertDialog.
- **Text:** "Are you sure you want to delete "X"? This action cannot be undone."
- **Buttons:** "Delete" calls `deleteTaskApi`.
- **Feedback:** "Task Deleted" / "The task has been removed."

##### Create New Task / Edit Task (Kanban TaskDialog) — `pages/Kanban.tsx:676`
- **Type:** Dialog with a fieldset that is disabled while saving.
- **Fields:**
  - Title * (required).
  - Description.
  - Status: To Do, In Progress, Review, Done (defaults to the column).
  - Priority: Low, Medium, High, Urgent.
  - "Assignee (read-only)", editable only in demo mode.
  - Due Date (date).
  - Tags ("design, frontend, urgent...").
- **Buttons:** Cancel; "Create Task" / "Update Task" calls `createTask` or `updateTask` from `@/features/tasks`.
- **Feedback:** error "Task was not saved" plus an inline `saveError`.
- **Notes:** ⚠️ No success toast on create or update.

##### Kanban Delete Task — `pages/Kanban.tsx:1553`
- **Type:** AlertDialog.
- **Text:** "Delete "X"? This action cannot be undone."
- **Buttons:** "Delete Task" ("Deleting...") calls `deleteTask`.
- **Feedback:** "Task deleted"; inline error on failure.

---

#### 10.2.8 Projects

##### Create / Edit Roofing Project wizard — `components/projects/ProjectWizard.tsx` + `wizard/*` + `hooks/useProjectForm.ts`
- **Type:** wizard.
  - Uses react-hook-form with `zodResolver(projectWizardSchema)` from `lib/validations/project.schema.ts`.
  - Step order: Client & Site, Basic, Job Details, Insurance (only when projectType = INSURANCE_CLAIM or isInsuranceJob), Financial, Assignment.
  - Next validates `STEP_FIELDS[step]` (useProjectForm.ts:52). Final submit runs `form.trigger()` on all fields.

**Client & Site (`Step2ClientSite.tsx`).**
- Client Selection *: Use Existing Client / Create New Client.
- Existing: Find Client * (search plus select). Error "Please select an existing client".
- New:
  - First Name * and Last Name *: "First name is required" / "Last name is required", plus the person-name message.
  - Email *: "Email is required", plus the email message.
  - Phone *: "Phone is required", plus the Canadian phone message.
  - Company (optional).
- "Use client address as job site" (checkbox).
- Job Site Address * (autocomplete): "Job site address is required".
- Address Line 2.
- City *: "City is required".
- Province * (select): "Province is required".
- Postal Code *: "Postal code is required", plus the Canadian postal code message.
- Site Access Notes.
- ConsentMapPreview: "Load Google map".

**Basic (`Step1BasicInfo.tsx`).**
- Project Name *: min 2, "Project name is required".
- Project Type *: Repair, Replacement (default), New Construction, Inspection, Maintenance, Emergency, Insurance Claim, Commercial, Gutter, Siding, Other.
- Property Type *: Residential (default), Commercial, Multi-Family, HOA, Government, Industrial.
- Priority *: Low, Normal (default), High, Urgent, Emergency.
- Pipeline Stage *: "Stage is required"; auto-defaults.
- Description.
- Tags (chip add/remove).

**Job Details (`Step3JobDetails.tsx`).**
- Roof Type *: Asphalt Shingle … Synthetic. "Roof type is required".
- Current Roof Material.
- Roof Squares * (number, step 0.1): must be > 0, "Roof squares is required".
- Roof Pitch: Flat … 10/12+.
- Stories *: 1, 2, 3, 4+. "Stories is required".
- Existing Layers: 1, 2, 3+.
- Roof Features (checkboxes).
- Shingle Manufacturer *: GAF … Other. "Shingle manufacturer is required".
- Shingle Product: depends on the manufacturer.
- Shingle Color.
- Underlayment.
- Additional Work (checkboxes) plus a description textarea.
- Permit: radio Permit Required (default) / No Permit Needed.
  - Permit Status is required when a permit is required ("Permit status is required"; default PENDING). Options: NOT_REQUIRED, PENDING, SUBMITTED, APPROVED, REJECTED, EXPIRED.
  - Permit Number, Submitted Date, Approved Date, Permit Cost (≥ 0).

**Insurance (`Step4Insurance.tsx`).**
- Switch: "Is this an insurance job?"
- Insurance Company *: "Insurance company is required for insurance jobs".
- Claim Status, Policy Number, Claim Number, Date of Loss.
- Deductible (≥ 0), Insurance Approved Amount (≥ 0).
- Adjuster Name, Adjuster ID, Adjuster Phone.
- Adjuster Email (email validator).
- Insurance Notes.

**Financial (`Step5Financial.tsx`).**
- Contract Value *: ≥ 0, "Contract value is required".
- Estimated Material / Labor / Other Costs (≥ 0, "Must be 0 or greater").
- Payment Terms, Warranty Type, Workmanship Warranty Years.
- Estimated Start Date *: "Estimated start date is required".
- Estimated End Date: "End date must be after start date".
- Estimated Duration.

**Assignment (`Step6Review.tsx`).**
- Project Manager *: "Project manager is required".
- Sales Rep.
- Crew: an "assign later" checkbox (default on); otherwise "Select a crew or choose assign later".
- Notifications: Notify client after creation, Notify team and project manager, Auto-create standard task checklist.
- Post Creation Actions: Open project detail after submit, Generate invoice draft, Schedule initial inspection, Upload documents.
- Internal Notes, Crew Instructions.
- Review summary.

- **Buttons:**
  - "Back to Projects".
  - "Save Draft" calls `saveProjectDraft` (`createDraftPayload`). A silent draft also runs every 30 s, and localStorage autosaves every 500 ms.
  - Back / Next. Enter key advances.
  - "Create Project" / "Update Project":
    - New client: `createClient` first.
    - Then `createProject` or `updateProject`.
    - Then navigates to `/filemanager?projectId=` (upload docs), `/projects/:id` (open project), or `/projects`.
- **Feedback:**
  - "Validation failed" / "Please review the highlighted fields."
  - "Project created" / "Project updated"; "Unable to create project" / "Unable to update project" plus the message.
  - "Draft saved" / "Draft sync unavailable".
  - "Template loaded" / "Template unavailable".
  - "Error" / "Could not load project data for editing."
- **Notes:**
  - ⚠️ The new client is created before the project. If project creation fails, an orphan client remains, and retrying creates duplicate clients.
  - ⚠️ "Use client address as job site" with a new client: nothing gets copied and the schema skips the address checks, so the project can be created with no job site address.
  - ⚠️ The 30-second silent server draft and the localStorage autosave also run in edit mode. Editing an existing project overwrites the "new project" local draft.
  - ⚠️ Silent drafts may create stray DRAFT project records.
  - ⚠️ In edit mode, a missing `projectType` falls back to "RE_ROOF", which is not a valid enum value, so the update fails validation.
  - ⚠️ "Generate invoice draft" and "Schedule initial inspection" are only stored in `customFields`. There is no client-side action.
  - ⚠️ Adjuster Phone is not validated.
  - ⚠️ `submitProject`'s useCallback deps omit `isEditMode`.

##### Create Template / Edit Template — `pages/Projects.tsx:1871` (mutation 1116)
- **Type:** Dialog.
- **Fields:**

| Field label | Input type | Required | Validation / limits | Options or default |
|---|---|---|---|---|
| Template Name | text | Yes (Save disabled) | — | "Roof Replacement Standard" |
| Job Type | Select | — | — | Replacement (default), Repair, Inspection, Maintenance, Insurance Claim, Other |
| Default Timeline | text | — | `parseInt` → `estimatedDuration` | "4-5 Days" |
| Crew Size | number, min 1 | — | — | 4 |
| Task List: Task / Day / Minutes / description | text / number (min 0) / number / textarea | — | blank titles filtered out | 3 default tasks |

- **Buttons:**
  - "Add Task", "Up", "Down", trash icon.
  - Cancel.
  - "Save Template" ("Saving...") calls `createProject` or `updateProject` with `status:"DRAFT"` and `customFields.jobTemplate`.
- **Feedback:** "Template saved" / "Template save failed".
- **Notes:**
  - ⚠️ Templates are stored as real project records with no client.
  - ⚠️ Task priority cannot be edited.
  - ⚠️ Min values are HTML-only.

##### Archive roofing job? — `pages/Projects.tsx:2033`
- **Type:** AlertDialog.
- **Text:** "X will be removed from the active operations board. Historical financials and activity will remain in the system."
- **Buttons:** Cancel; "Archive Job" calls `archiveMutation`, which calls `deleteProjectById(id)`.
- **Feedback:** "Roofing job archived" / "Archive failed"; permission-denied toast.
- **Notes:** ⚠️ The copy says "Archive" but it calls the delete endpoint. "Archiving..." is never visible because the action closes the dialog immediately.

##### Stage gate (Create estimate / inspection / invoice first?) — `pages/Projects.tsx:2055` (rules 838)
- **Type:** AlertDialog.
- **Trigger:** dropping a card on estimate, inspection or invoiced without the prerequisite.
- **Titles and buttons:**
  - "Create estimate first?" → "Create Estimate" navigates to `/quotes?action=create&clientId&leadId&projectId`.
  - "Create inspection first?" → "Create Inspection" navigates to `/inspections/new?...`.
  - "Create invoice first?" → "Create Invoice" navigates to `/invoice/create?projectId=`.
- Cancel.
- Otherwise the drop calls `stageMutation` (`updateProjectStage`); toasts "Project stage updated" / "Stage update failed" / "Stage not ready".
- **Notes:** the estimate copy promises the project "will move forward automatically". Nothing in Projects.tsx does that, and I did not trace the quotes page.

##### Add Roofing Task — `pages/ProjectDetail.tsx:1351` (handler 345)
- **Type:** Dialog.
- **Trigger:** "Add Roofing Task" (1008, 1313).
- **Fields:**

| Field label | Input type | Required | Validation / limits | Options or default |
|---|---|---|---|---|
| (suggestion chips) | buttons | — | — | `ROOFING_TASK_SUGGESTIONS` fill the Task Name |
| Task Name | text | Yes (Create disabled) | — | "Inspection" |
| Description | textarea | — | — | "Add notes for the crew, permit runner, or office team..." |
| Priority | native select | — | — | Low, Medium (default), High, Urgent |
| Status | native select | — | — | To Do (default), In Progress, Done |
| Due Date | date | — | `new Date(d).toISOString()` (UTC) | — |
| Assign To | native select | — | — | Unassigned plus employees |

- **Buttons:** Cancel; "Create Task" ("Creating...") calls `createTask({... projectId})`.
- **Feedback:** "Roofing task created" / "\"X\" was added to this job."; "Task creation failed" / "The task could not be created right now."
- **Notes:**
  - ⚠️ Assign To uses `user.id` as the value (with `employee.id` as fallback), while Tasks.tsx sends `employeeId`. One of them is likely the wrong ID type for `assignedToId`.
  - ⚠️ The due date can shift by a day because of the UTC parse.

---

### 10.3 Forms — Finance, team & communication

All paths are relative to `frontend/src`. Line numbers point to the opening JSX tag or handler.

---

#### 10.3.1 Invoices

##### Create / Edit Invoice (main form): `components/invoices/CreateInvoice.tsx:2340`
- **Type:** inline page form (react-hook-form + zod `invoiceSchema` at :326)
- **Trigger:** route `/invoice/create` and the edit route. "Project review mode" applies when the invoice is linked to a project; it locks the core fields.
- **Title:** "Create Invoice" / "Edit Invoice" / "Review Job Invoice"
- **Fields:**

| Field label | Input type | Required | Validation / limits | Options or default |
|---|---|---|---|---|
| Invoice Number * | text | yes | zod `min(1)` "Invoice number is required" | auto |
| Invoice Date * | date | yes | "Invoice date is required" | |
| Payment Terms | select | no | – | Due on Receipt, Net 7, Net 15, Net 30, Net 45, Net 60 |
| Due Date * | date | yes | "Due date is required" | derived from terms |
| Currency | select | no | `CurrencySchema` | |
| Tax Province | select | no | – | `canadianProvinces` |
| GST / Recorded Tax, PST/QST, HST | checkbox + number | no | `min(0)`; GST/PST are disabled when HST is on | |
| Billed By (Business Name *, Email, Phone, Address, City, Province, Postal Code, GST/HST Number) | text/select | Business Name is marked with * | **no zod rule on billedBy** | from company profile |
| Billed To (client picker "Search clients...", Business Name *, Email, Phone, Address, City, Province, Postal Code "A1A 1A1", GST/HST Number "123456789RT0001") | text/select | Business Name, Email | "Client name is required", "Valid email required" | |
| Line items: Item name, Description (optional), Qty, Rate | text/number | name | "Item name is required", qty `min(0)` "Quantity cannot be negative", rate `min(0)` "Rate must be positive"; array `min(1)` "At least one item is required" | mock products |
| Notes to Client | textarea | no | – | |
| Terms & Conditions | textarea | no | – | default roofing terms |
| Discount + type | number + select ($ / %) | no | `min(0)`; cannot exceed the subtotal | |
| Send reminder | checkbox | no | – | |
| Recurring Invoice / Frequency | checkbox + select | no | – | Weekly, Bi-weekly, Monthly, Quarterly, Yearly |
- **Buttons:**
  - Preview: toggles the preview panel.
  - PDF / Download PDF: `downloadInvoicePdf(id)`.
  - Save Draft / Save Changes: `handleSubmit(onSave)` → `persistInvoice` → `createInvoice` or `updateInvoice` (`@/services/invoiceService`), then navigates to `/invoice` or `/projects/:id`.
  - Save & Send / Update & Send / Review & Send: does the same, then calls `sendInvoice(id, email)`.
  - New Client: opens the New Client dialog.
- **Feedback:**
  - Success: "Invoice Created!", "Invoice Updated!" or "Invoice Sent!", each with an "Invoice X has been ... successfully." description.
  - Errors: "Error / Failed to save invoice. Please try again." (or "Failed to send invoice...").
  - Guards:
    - "Invalid discount / Discount cannot exceed the invoice subtotal."
    - "Invoice tax needs review / ...No invoice changes were saved."
    - "Client required / Select an existing client or create one before saving this invoice."
    - "Email Required / Please enter a client email address to send the invoice."
    - "Save required / Save the invoice first to download its PDF."
    - "Downloaded / Your invoice PDF is ready."
- **Notes:**
  - ⚠️ `sendReminder`, `isRecurring` and `recurringFrequency` are not in `buildInvoicePayload`, so these UI options are silently dropped.
  - ⚠️ The "Digital Signature / Sign here" box is decorative only.
  - ⚠️ Billed By "Business Name *" is marked required but has no zod rule.
  - ⚠️ The PDF button has no effect for unsaved invoices.

##### New Client dialog: `components/invoices/CreateInvoice.tsx:2999`
- **Type:** Dialog
- **Trigger:** the "New Client" button in Client Details, or the `onCreateClient` action of the client picker. It is prefilled from Billed To.
- **Title / description:** "New Client"
- **Fields** (validated by `validateNewClientForm` at :528):

| Field label | Input type | Required | Validation / limits | Options or default |
|---|---|---|---|---|
| Client / Company Name * | text | yes | "Client / company name is required." | e.g. Maple Leaf Roofing |
| Client Type | select | no | | Business / Individual |
| Primary Email * | email | yes | "Primary email is required." / "Enter a valid email address." (regex) | |
| Primary Phone * | text | yes | "Primary phone is required." (no format check) | |
| Status | select | no | | Active / Inactive / Pending |
| Assigned Owner | select/text | no | | employees |
| Client Logo / Photo URL | text | no | – | |
| Street Address (autocomplete), Suite / Unit, City, Province / Territory, Postal Code, Country | mixed | no | – | state ON, country Canada |
| GST/HST Number, PST/QST Number, Business Structure, Corp Registration No., Tax Category | mixed | no | – | Tax Category: Standard |
| Internal Notes | textarea | no | – | |
| Contact Name, Position, Direct Phone, Secondary Phone, Spouse / Co-owner Name | text | no | – | |
| Credit Limit ($), Payment Terms, Currency, Price Tier | mixed | no | – | 0 / 30 / CAD / Standard |
| Property Type, Number of Stories, Service Type, Preferred Contact Method, Best Time to Contact | select | no | | |
| Current Roof Material, Roof Age, Insurance Company Name, Insurance Claim?, Homeowner?, HOA?, HOA restrictions | mixed | no | | |
| Lead Source, Client Category, Tags | mixed | no | | Client Category: Regular |
- **Buttons:**
  - Cancel: closes the dialog; disabled while saving.
  - Save Client: `createClient(mapNewClientFormToApiPayload(...))` from `features/clients/services/clients-service`, then auto-selects the new client.
- **Feedback:**
  - Validation: "Client details required / Please fix the highlighted fields before saving the client." Inline errors appear per field.
  - Success: "Client created / X was added and selected for this invoice."
  - Error: "Client not saved / {api message} or Could not create the client right now."
- **Notes:** The phone format is not validated. The dialog cannot be closed while it is creating.

##### Record Payment dialog (list page): `pages/Invoice.tsx:1183`
- **Type:** Dialog
- **Trigger:** the row action "Record Payment" (`setInvoiceForPayment`, :2045), or the quick action "Record Payment" (:2894), which opens with no invoice and shows the selector. Requires `invoices.mark-paid`.
- **Title:** "Record Payment"
- **Fields:**

| Field label | Input type | Required | Validation / limits | Options or default |
|---|---|---|---|---|
| Select Invoice * (only when no invoice was preselected) | select | yes | – | "{number} - {client} - {outstanding}" |
| Payment Amount * | number | yes | button disabled if empty or ≤0 | defaults to the amount due; "Pay full amount (...)" link |
| Payment Method | button grid | no | – | Bank Transfer (default), Cash, Credit/Debit Card, UPI, Cheque |
| Notes (optional) | text | no | – | "Transaction ID, reference number, etc." |
- **Buttons:**
  - Cancel: closes the dialog.
  - Record Payment: `recordInvoicePayment(id, {amount, paymentMethod: paymentMethodMap[method], notes})`.
- **Feedback:**
  - Success: "Payment Recorded / Payment of $X has been recorded."
  - Error: "Error / Failed to record payment".
  - Permission: "Permission denied / You no longer have permission to record invoice payments."
- **Notes:**
  - ⚠️ No overpayment check against the amount due (the InvoiceDetail drawer has one).
  - ⚠️ The dialog closes and resets even when the API call fails.
  - ⚠️ "UPI" is sent as `E_TRANSFER`.
  - ⚠️ The amount field shows an `IndianRupee` icon in a CAD app.

##### Send Invoice dialog: `pages/Invoice.tsx:1381`
- **Type:** Dialog
- **Trigger:** the row action Send (`openSendDialog`, :2028). Requires `invoices.send`.
- **Title:** "Send Invoice" / "Send invoice {no} to the client"
- **Fields:**

| Field label | Input type | Required | Validation / limits | Options or default |
|---|---|---|---|---|
| Recipient Email * | email | yes | button disabled if empty; **no format check** | client email |
| Personal Message (optional) | textarea | no | – | |
- **Buttons:**
  - Cancel: closes the dialog.
  - Send Invoice: `sendInvoice(id, email)`.
- **Feedback:**
  - Success: "Invoice Sent / Invoice has been sent to {email}".
  - Error: "Error / Failed to send invoice".
- **Notes:**
  - ⚠️ The Personal Message is never sent (the `_message` parameter is ignored).
  - ⚠️ The dialog closes even on failure.

##### Delete Invoice: `pages/Invoice.tsx:3133`
- **Type:** AlertDialog
- **Title / text:** "Delete Invoice" / "Are you sure you want to delete invoice {no}? This action cannot be undone."
- **Buttons:**
  - Cancel.
  - Delete Invoice / "Deleting...": `deleteInvoice(id)`.
- **Feedback:**
  - Success: "Deleted / Invoice X has been deleted."
  - Error: "Error / Failed to delete invoice".
- **Notes:**
  - ⚠️ **Bulk Delete** (:2311, :2518, `handleBulkDelete`) has **no confirm**. It runs `Promise.all(deleteInvoice)` directly and toasts "Deleted / N invoices have been deleted."
  - ⚠️ **Bulk Send** also has no confirm. It always toasts "Invoices Sent" even if individual sends failed, because it uses `allSettled`.

##### Demo invoice preview: `pages/Invoice.tsx:3114`
- **Type:** Dialog (demo mode only; replaces navigation to the invoice)
- **Title / text:** "{invoiceNumber} · {clientName}" / "Sample invoice preview. No production record will be changed."
- **Content:** read-only Status, Total, Invoice date, Due date.
- **Buttons:** Close preview.

##### Filter Invoices drawer: `pages/Invoice.tsx:3048`
- **Type:** Drawer (mobile only)
- **Title:** "Filter Invoices"
- **Fields:** Date range (select): All Time, Today, This Week, This Month, This Quarter, This Year.
- **Buttons:**
  - Export current results: `handleExport` (CSV).
  - Clear filters: sets "all" and closes.
  - Apply: closes only. The filter is already live.

##### Record Payment drawer (detail page): `pages/InvoiceDetail.tsx:641`
- **Type:** Drawer
- **Trigger:** "Record Payment" header button (:396) or the mobile "Payment" button (:733). Disabled when the invoice is PAID or CANCELLED.
- **Title:** "Record Payment" / "Apply a payment to {no} without leaving the invoice."
- **Fields:**

| Field label | Input type | Required | Validation / limits | Options or default |
|---|---|---|---|---|
| Amount | text, `inputMode="decimal"` | yes (button disabled if empty) | must be finite and >0: "Invalid payment amount / Enter a finite amount greater than zero."; must be ≤ outstanding: "Payment exceeds outstanding balance / Enter an amount no greater than $X."; "Invoice balance unavailable / Refresh the invoice before recording a payment." | prefilled with the outstanding balance |
| Method | select | no | | Bank Transfer (default), Cash, Credit / Debit Card, E-Transfer, Cheque, Other |
| Notes | textarea | no | | "Reference number, confirmation note, or collection details..." |
- **Buttons:**
  - Cancel.
  - Record Payment: `recordInvoicePayment`, then `getInvoiceById`.
- **Feedback:**
  - Success: "Payment Recorded / Payment recorded against {no}."
  - Error: "Payment not recorded / {api msg} or Failed to record payment. Refresh the invoice balance and try again."
- **Notes:** The label has no `*` marker.

##### Email invoice with payment link (confirm): `features/billing/components/InvoicePaymentLink.tsx:39`
- **Type:** AlertDialog via `useSettingsConfirmation`
- **Trigger:** the "Email invoice with payment link" button. It is disabled when there is no recipient. The section only renders with `invoices.update` permission (or in demo).
- **Title / text:** "Are you sure?" / "Email this invoice and a Stripe payment link to {recipient}? This sends a real email to your customer."
- **Buttons:**
  - Cancel.
  - Confirm changes: `sendInvoice(id, recipient, {includePaymentLink: true, idempotencyKey})` from `features/invoices/services/invoice-service`.
  - "Create payment link" (no confirm): `createInvoiceCheckout(id, key)`.
- **Feedback:** inline `role="status"` or `role="alert"` messages, no toasts:
  - "Invoice email accepted for delivery. Payment is still awaiting confirmation."
  - "Payment link created. No payment has been confirmed."
  - "Checkout status: ..."
  - "Payment link copied."
  - "Add a client email address before sending this invoice."
  - Errors come from `stripeErrorMessage`.
  - Demo mode calls `showDemoBlockedToast()`.
- **Notes:** The confirm button label "Confirm changes" is a generic settings label and doesn't fit this action.

##### InvoiceList delete: `components/invoices/InvoiceList.tsx:44`
- **Type:** native `confirm()`
- **Prompt text:** "Are you sure you want to delete this invoice?"
- **Effect:** `deleteInvoice(id)` from `@/services/invoiceService`.
- **Notes:**
  - ⚠️ No success or error toast. Errors are only logged to the console.
  - ⚠️ The menu label is "Update"; it navigates to `/invoice/:id/edit`.
  - The component is still routed (lazy loaded in `App.tsx:89`).

---

#### 10.3.2 Payments (`pages/Payments.tsx`)

##### Create Payment workspace (create view): `pages/Payments.tsx:319`
- **Type:** inline page form
- **Trigger:** the "Create Payment" button (`setViewMode("create")`).
- **Fields:**

| Field label | Input type | Required | Validation / limits | Options or default |
|---|---|---|---|---|
| Invoice * | native select | yes | "Select an invoice / A payment must be applied to an invoice." | the first invoice; shows "No outstanding invoices" if there are none |
| Payment Date * | date | marked * | **not validated** | today |
| Payment Method * | button group | yes | | Credit Card (default), Bank Transfer, E-Transfer, Other |
| Reference / Transaction ID | text + copy button | no | | |
| Payment Amount * | text, decimal | yes | must be >0: "Enter a valid amount"; commas are stripped | outstanding balance |
| Notes (Optional) | textarea | no | | "Add a note about this payment..." |
| Attachments | disabled ("Payment attachments unavailable", "Upload Unavailable") | – | | |
- **Buttons:**
  - Save Draft: writes `sessionStorage['zodo-payment-draft']`; toast "Draft saved / Payment details are saved in this browser session."
  - Record Payment: `createPayment` from `features/payments/services/payment-service`.
  - Disabled placeholders: "Email Receipt Unavail...", "Custom Allocation Unavailable", "Email Receipts Unavailable", "PDF Receipts Unavailable".
  - View All: switches to the history view.
- **Feedback:**
  - Success: "Payment recorded / The invoice balance was updated."
  - Error: "Unable to save payment / {apiError}".
  - Guards: "Payment disabled / {BLOCKED_MESSAGE}" (demo), "Permission denied / You do not have permission to record payments."
  - Copy: "Reference copied" / "Unable to copy reference".
- **Notes:**
  - ⚠️ The draft is never read back or restored.
  - ⚠️ No overpayment check.
  - ⚠️ An empty Payment Date produces an Invalid Date, which throws inside the try block and surfaces as a generic error.
  - ⚠️ Only 4 methods are offered here, against 9 in the dialog.

##### Record / Edit Payment dialog (`PaymentForm`): `pages/Payments.tsx:206`
- **Type:** Dialog
- **Trigger:** only the Edit actions: the row menu "Edit" or "Edit" inside Payment Details, both via `openEdit` → `getPayment`. The create path through this dialog is unreachable.
- **Title:** "Edit Payment" / "Record Payment"
- **Fields:**

| Field label | Input type | Required | Validation / limits | Options or default |
|---|---|---|---|---|
| Invoice | select (create) / read-only (edit) | create only | "Select an invoice..." | |
| Amount * | number, min 0.01 step 0.01 | yes | must be >0: "Enter a valid amount" | "Use full amount" link |
| Method * | select | | | Bank Transfer, E-Transfer, Cash, Credit Card, Debit Card, Check, Stripe, PayPal, Other |
| Payment Date * | date | marked * | not validated | |
| Reference | text | no | | "Transaction or check number" |
| Notes | textarea | no | | "Optional internal notes" |
- **Buttons:**
  - Cancel.
  - Save Changes / Record Payment: `updatePayment(id, payload)` or `createPayment`.
- **Feedback:**
  - Success: "Payment updated" or "Payment recorded".
  - Error: "Unable to save payment / {apiError}".
- **Notes:** ⚠️ When editing a *standalone* payment (no invoice), `invoiceId` falls back to `invoices[0]?.id` and is sent in the payload. This can silently attach the payment to an unrelated invoice.

##### Payment Details: `pages/Payments.tsx:739`
- **Type:** Dialog (row click or View)
- **Title / text:** "Payment Details" / "Transaction and linked customer information."
- **Content:** Amount received, Client, Invoice, Method, Date, Reference, Notes.
- **Buttons:**
  - View Invoice: navigates to `/invoice/:id`.
  - Edit: requires `canUpdate`.

##### Delete payment: `pages/Payments.tsx:768`
- **Type:** AlertDialog
- **Title / text:** "Delete this payment?" / "This removes the transaction and recalculates the linked invoice balance. This action cannot be undone."
- **Buttons:**
  - Cancel.
  - Delete Payment: `deletePayment(id)`.
- **Feedback:**
  - Success: "Payment deleted / The linked invoice balance was recalculated."
  - Error: "Unable to delete payment / {apiError}".

---

#### 10.3.3 Quotes

##### Create / Edit Quote: `pages/Quotes.tsx:556`
- **Type:** Dialog (cannot close while saving)
- **Title:** "Create New Quote" / "Edit Quote"
- **Fields:**

| Field label | Input type | Required | Validation / limits | Options or default |
|---|---|---|---|---|
| Quote Title * | text | yes (HTML `required` + button disabled) | – | "e.g. Asphalt Shingle Roof Replacement" |
| Project Name | text | no | | |
| Send To * | toggle Client / Lead | yes | | Client |
| Client Name * / Lead Name * | search text (`required`) | yes | button disabled if empty | dropdown from `getClients` / `getLeads` |
| Email | email | no | browser `type=email` only | auto-filled from the client |
| Company | text | no | | |
| Valid Until | date | no | | defaults to +30 days |
| Priority | select | no | | Low / Medium (default) / High |
| Line Items: Description, Qty, Rate | text / number | no | Qty `min=1`, Rate `min=0` (HTML only) | 1 item |
| Tax (%) | number 0–100 | no | HTML only | 13 |
| Discount | number min 0 | no | HTML only; can exceed the total | 0 |
| 📎 Attach Roof Estimate PDF | select | no | | "No attachment" + estimates from `getEstimates` |
| Notes, Terms & Conditions | textarea | no | | default terms text |
- **Buttons:**
  - Cancel.
  - Create Quote / Update Quote: `createQuote` or `updateQuote` from `@/features/quotes`.
  - Add Item; remove-item ✕ (at least one item is kept).
- **Feedback:**
  - Success: "Quote Created / New quote has been created successfully." or "Quote Updated / {no} has been updated."
  - Error: "Error / Failed to create quote" or "Error / Failed to update quote".
- **Notes:**
  - ⚠️ **Email, Company, Priority, status and description are not sent** in either API payload.
  - ⚠️ A free-typed client name without picking from the list sends `clientId: null`, so the recipient is lost.
  - ⚠️ No numeric validation: negative or empty line items and discount larger than the total are allowed.
  - ⚠️ In edit mode, `validUntil` is sent as "YYYY-MM-DD".

##### Quote detail: `pages/Quotes.tsx:910`
- **Type:** Dialog
- **Header:** "{quoteNumber}" + status badge + "High Priority".
- **Content:** Created, Valid Until, Sent, Viewed, Last Viewed, Accepted On, Signed On, Share Link, Signed By, items table, totals, Notes.
- **Buttons:**
  - Delete: opens the delete AlertDialog.
  - Send for Signature: `sendQuoteEmail`, **no confirm**. Toasts "Signature Request Sent / Estimate link has been emailed to the recipient." or "Error / {msg}".
  - Convert to Job (signed quotes only): `createProjectFromQuote`. Toasts "Converted to Job / Signed estimate has been converted into a job." or "Error / Failed to convert estimate into a job".
  - Edit: hidden when the quote is signed.

##### Delete Quote: `pages/Quotes.tsx:1890`
- **Type:** AlertDialog
- **Title / text:** "Delete Quote" / "Are you sure you want to delete this quote? This action cannot be undone."
- **Buttons:**
  - Cancel.
  - Delete: `deleteQuote` (`deleteQuoteApi`).
- **Feedback:**
  - Success: "Quote Deleted / {no} has been deleted."
  - Error: "Error / Failed to delete quote".
- **Notes:** ⚠️ Bulk Delete (:1595, :1715) and Bulk Send have **no confirm**. Their toasts are "Quotes Deleted / N quotes deleted." and "Signature Requests Sent".

##### Filter Quotes drawer: `pages/Quotes.tsx:1834`
- **Type:** Drawer (mobile)
- **Fields:** Date range (select).
- **Buttons:** Export current results (toast "Exported / Quotes exported to CSV successfully."), Clear filters, Apply.

##### Public quote signature form: `pages/PublicQuoteView.tsx:775`
- **Type:** inline page form (public route; uses raw `fetch`)
- **Fields:**

| Field label | Input type | Required | Validation / limits | Options or default |
|---|---|---|---|---|
| Full Name | text | yes (sign only) | "Full name is required to sign the estimate." | "Enter your full legal name" |
| Draw Signature / Type Signature | toggle | | | draw |
| (canvas) / "Type your signature" | canvas / text | yes | "Draw the signature before signing." / "Type the signature name before signing." (the typed value falls back to the full name) | "Clear Signature" button |
| Date | display | | | today |
| I agree to the estimate, scope of work, taxes, and terms shown above. | checkbox | yes (sign only) | "Please agree to the estimate terms before signing." | |
- **Buttons:**
  - Sign Contract: `POST /public/quotes/{token}/respond` with `{action:"sign"}`. Disabled when `!quote.canSign`.
  - Reject Estimate: the same call with `action:"reject"`.
- **Feedback:** inline red error from the API: "{message} or Unable to complete this action."
- **Notes:**
  - ⚠️ Reject has **no confirmation** and no reason field.
  - The "Full Name" label has no `*` marker.

---

#### 10.3.4 Roof Estimator (`pages/RoofEstimator.tsx`)

##### Add Funds to Wallet: `pages/RoofEstimator.tsx:1134`
- **Type:** Dialog (cannot close while `stripe.busy`)
- **Trigger:** "+ Add Funds" (:815). Disabled when checkout is unavailable.
- **Title / text:** "Add Funds to Wallet" / "Current balance: X. Funds are added only after Stripe payment is confirmed by the server."
- **Fields:**

| Field label | Input type | Required | Validation / limits | Options or default |
|---|---|---|---|---|
| Amount (CAD) | number, min 20, max 5000, step 0.01 | yes | `validateWalletAmount`: "Enter a CAD amount from $20.00 to $5,000.00 with at most two decimal places." | quick buttons $50 / $100 / $200 / $500 |
- **Buttons:**
  - Cancel.
  - Continue to Stripe / "Opening Stripe...": `stripe.startCheckout({amount})` → `createStripeCheckout`, which redirects to Stripe.
- **Feedback:** inline `stripe.error` and `stripe.unavailableReason`.

##### Delete Estimate: `pages/RoofEstimator.tsx:1116`
- **Type:** AlertDialog
- **Title / text:** "Delete Estimate" / "Are you sure you want to delete this estimate? This action cannot be undone."
- **Buttons:**
  - Cancel.
  - Delete / "Deleting...": `deleteEstimate(id)`.
- **Feedback:**
  - Success: "Deleted / Estimate removed successfully".
  - Error: "Error / Failed to delete estimate".

---

#### 10.3.5 Time Tracking (fully local or mock: **no API calls**)

##### Add / Edit Time Entry: `components/time-tracking/AddTimeEntryDialog.tsx:124`
- **Type:** Dialog
- **Trigger:** "Add Entry" (`pages/TimeTracking.tsx:224`) or the table row "Edit".
- **Title:** "Add Time Entry" / "Edit Time Entry"
- **Fields:**

| Field label | Input type | Required | Validation / limits | Options or default |
|---|---|---|---|---|
| Description | textarea | no | | "What did you work on?" |
| Project * | select | yes | submit disabled if empty | `mockProjects` |
| Task (Optional) | select | no | shown if the project has tasks | |
| Date * | date | marked * | not checked in `isValid` | today |
| Start Time * / End Time * | time | yes | duration must be >0; otherwise "Invalid time range" is shown and submit is disabled | 09:00 / 17:00 |
| Billable | switch | | | on |
| Hourly Rate ($) | number, min 0 | no | | 75 |
- **Buttons:**
  - Cancel.
  - Add Entry / Update Entry: `onSave` → local `setTimeEntries` only.
- **Feedback:** none (no toast).
- **Notes:**
  - ⚠️ Not persisted.
  - ⚠️ Cannot span midnight.
  - ⚠️ An empty rate produces NaN.
  - ⚠️ Delete in `TimeEntriesTable.tsx:295` has **no confirm** and no toast.

##### Active Timer card: `components/time-tracking/ActiveTimer.tsx`
- **Type:** inline page form
- **Fields:**
  - "What are you working on?" (text)
  - "Select Project" (dropdown)
  - "Select Task" (dropdown)
  - Billable (switch)
- **Buttons:** Start, Pause, Resume (one toggle button), and Stop (`handleStopTimer` creates a local entry).
- **Notes:**
  - ⚠️ `pausedTime` is never accumulated, so paused time is still counted in the duration.
  - ⚠️ With no project selected, the entry defaults to `mockProjects[0]`.
  - ⚠️ The hourly rate is hard-coded to 75.
  - ⚠️ No persistence or toast.

---

#### 10.3.6 Employees

##### Add / Edit Employee (stepped tabs): `components/employees/AddEmployeeDialog.tsx:362`
- **Type:** Dialog with Tabs: Basic Info → Employment → Address → Emergency → Crew Portal (create only)
- **Title:** "Add New Employee" / "Edit Employee"
- **Fields** (zod `employeeFormSchema` at :68; each step is validated with `form.trigger` on "Next"):

| Tab / Field | Input type | Required | Validation / limits | Placeholder / options |
|---|---|---|---|---|
| Basic: (photo upload) | file | – | edit only: "Save the employee first before uploading a photo."; must be <2MB: "Please upload an employee photo smaller than 2MB." | |
| First Name | text | yes | min 2 "First name must be at least 2 characters" + `isValidPersonName` | Mike |
| Last Name | text | yes | min 2 + person-name rule | Thompson |
| Email | text | yes | `isValidEmailAddress` | mike.foreman@roofingteam.ca |
| Phone | text | yes | `isValidCanadianPhoneNumber` | +1 (555) 123-4567 |
| Skills (comma separated) | textarea | no | | |
| Employment: Position | text | yes | min 2 "Position is required" | Roofing Crew Lead |
| Department | select | yes | "Department is required" | departments |
| Employment Type | select | yes | enum | Full Time / Part Time / Contract / Intern |
| Status | select | yes | enum | Active / Probation / On Leave / Inactive |
| Join Date | date | yes | "Join date is required" | |
| Annual Salary | number | yes | `min(1)` string only: "Salary is required" | 75000 |
| Address: Street Address, City, State, ZIP Code, Country | text | no | ZIP: Canadian postal code rule | San Francisco / CA / 94105 / USA |
| Emergency: Contact Name, Relationship, Phone Number | text | no | name rule, Canadian phone rule | Jane Doe / Spouse, Parent, Sibling... |
| Crew Portal: Portal Email | text | create: yes (manual) | email rule + must end with `@zodo.ca`; "Portal email is required to create a new employee." | firstname.lastname@zodo.ca |
| Portal Password | password + show toggle | create: yes | min 8 "Password must be at least 8 characters"; "Portal password is required..." | Min 8 characters |
- **Buttons:**
  - Cancel.
  - Previous / Next.
  - Add Employee / Update Employee: `pages/employees/AllEmployees.tsx` `handleAddEmployee` (:796).
    - Create: `api.post('/employees/create-portal-access')`.
    - Edit: `api.put('/employees/:id')`.
  - Avatar upload: `api.post('/employees/:id/avatar')`.
- **Feedback** (sonner):
  - Create success: "{First Last} added with Crew Portal access".
  - Create error: "Portal creation failed: {msg}".
  - Edit success: "{First Last}'s profile has been updated".
  - Edit error: "Update failed: {msg}".
  - Fallback: "Crew Portal email and password are required to create a new employee."
  - Demo: "Employee changes are unavailable in the public demo."
  - Photo: "Employee photo uploaded successfully".
- **Notes:**
  - ⚠️ No `*` markers on any required label.
  - ⚠️ The Address placeholders are US values (94105, CA, USA), but the ZIP is validated as a Canadian postal code, so the placeholder example fails validation.
  - ⚠️ Salary is not checked to be numeric or positive.

##### Create / Edit Department: `components/employees/AddDepartmentDialog.tsx:113`
- **Type:** Dialog (zod at :35)
- **Title:** "Create New Department" / "Edit Department"
- **Fields:**

| Field | Input type | Required | Validation / limits | Placeholder / options |
|---|---|---|---|---|
| Department Name | text | yes | min 2 | Roofing Operations |
| Code | text | yes | 2–5 chars | ROOF |
| Description | textarea | yes | min 10 "Description must be at least 10 characters" | |
| Department Head | select | no | | "No Head Assigned" + employees whose position contains manager, lead or head |
| Annual Budget | number | yes | `min(1)` string only | 1200000 |
| Department Color | swatches | yes | "Color is required" | |
- **Buttons:**
  - Cancel.
  - Create Department / Update Department: `Departments.tsx handleAddDepartment` → `createDepartmentRequest` or `updateDepartmentRequest`.
- **Feedback:**
  - Success: "{name} department has been created" or "...updated".
  - Error: "Failed to save department" (rethrown, so the dialog stays open).
- **Notes:**
  - ⚠️ No `*` markers.
  - ⚠️ Negative budget is allowed.
  - ⚠️ In demo mode the handler returns without throwing, so the dialog closes as if it saved.
  - ⚠️ Department delete (`Departments.tsx:296`, triggered from the DepartmentCard menu or sheet) has **no confirm**. It toasts "{name} department has been deleted", or blocks with "Cannot delete X. It has N employees."

##### Request Time Off: `components/employees/AddLeaveRequestDialog.tsx:100`
- **Type:** Dialog (bottom sheet style on mobile)
- **Title / text:** "Request Time Off" / "Time-off dates and reason for review."
- **Fields:**

| Field | Input type | Required | Validation / limits | Default |
|---|---|---|---|---|
| Leave Type | select | yes | enum | annual / sick / personal / unpaid; default annual |
| Start Date | date, min = today | yes | "Start date is required" | tomorrow |
| End Date | date, min = start | yes | "End date is required" | tomorrow |
| Reason | textarea | yes | min 10 "Please provide a detailed reason (at least 10 characters)" | |
- **Buttons:**
  - Cancel.
  - Submit Request / "Submitting...": disabled if the balance is insufficient. Calls `LeaveRequests.tsx handleAddLeaveRequest` → `createLeaveRequest`.
- **Feedback:**
  - Inline: "⚠️ You don't have enough leave balance for this duration".
  - Success: "Leave request submitted successfully".
  - Error: "Failed to submit leave request".
- **Notes:** ⚠️ End ≥ start is enforced only by the HTML `min` attribute, not by the schema. Typed dates can make the day count negative.

##### Schedule Meeting (employee panel): `components/employees/EmployeeDetailPanel.tsx:529`
- **Type:** Dialog
- **Trigger:** the "Schedule Meeting" button (:513).
- **Fields:**

| Field | Input type | Required | Validation / limits | Default |
|---|---|---|---|---|
| Meeting Type | Online Meeting / Offline Meeting toggle | | | online |
| Meeting Title | text | no | | "Meeting with {name}" |
| Date | date | `required` | | tomorrow |
| Time | time | `required` | | 10:00 |
| Duration | select | | | 15 min / 30 min / 45 min / 1 hour / 1.5 hours / 2 hours; default 30 |
| Meeting Link (online) | text | no | not validated | "https://meet.google.com/... (auto-generated if empty)" |
| Location (offline) | text | `required` | | "Meeting room / site address" |
| Notes (optional) | textarea | no | | "Agenda, topics to discuss..." |
- **Buttons:**
  - Cancel.
  - Schedule Meeting / "Scheduling...": `createCalendarEvent` (`features/calendar/services/calendar-service`).
- **Feedback:**
  - Success: "Meeting scheduled with {name}."
  - Error: "{api msg} or Failed to schedule meeting."
- **Notes:**
  - ⚠️ **The employee is not added as an attendee** (no `attendeeIds`), so they are never invited.
  - ⚠️ The "auto-generated" link is the static `https://meet.google.com/new`.
  - The panel also hosts a `ComposeEmailSheet`. With no email on file it toasts "This employee does not have an email address."

##### Employee Filters sheet: `components/employees/EmployeeFilters.tsx:253`
- **Type:** Sheet (bottom, mobile; on desktop the same panel is shown inline)
- **Trigger:** "Filters (n)"
- **Title / text:** "Employee Filters" / "Filter employees by department, status, and employment type."
- **Fields:**
  - Department (checkboxes).
  - Status (checkboxes): Active, Inactive, On Leave, Probation.
  - Employment Type (checkboxes): Full Time, Part Time, Contract, Intern.
- **Buttons:** Clear all.
- **Also:** a Sort select: Name (A-Z), Name (Z-A), Newest First, Oldest First, Department.

##### DepartmentCard actions sheet: `components/employees/DepartmentCard.tsx:144`
- **Type:** Sheet (mobile)
- **Title:** "{department.name}" / "Department actions"
- **Buttons:**
  - View Employees.
  - Edit Department (hidden when read-only).
  - Delete Department (hidden when read-only): ⚠️ **deletes immediately with no confirm**.

##### LeaveRequestCard actions sheet: `components/employees/LeaveRequestCard.tsx:133`
- **Type:** Sheet (mobile)
- **Title:** "{employeeName}" / "Leave request actions"
- **Buttons:**
  - View Details: only a toast "{name}: {type} leave, {range}".
  - Approve / Reject (pending only): `reviewLeaveRequest`. ⚠️ No confirm and no review note input. Reject sends the fixed note "Rejected by admin/reviewer".
- **Feedback:** "Leave request for X approved/rejected".

##### Attendance Details: `pages/employees/Attendance.tsx:1644`
- **Type:** Dialog (read-only)
- **Title / text:** "Attendance Details" / "Review the saved attendance record from the database."
- **Buttons:** Close.

##### Edit Attendance Record: `pages/employees/Attendance.tsx:1818`
- **Type:** Dialog
- **Title / text:** "Edit Attendance Record" / "Update the existing record and save it directly to the database."
- **Fields:**

| Field | Input type | Required | Validation / limits | Options |
|---|---|---|---|---|
| Check In Date | date | yes | "Check-in date and time are required" | |
| Check In Time | time | yes | same | |
| Check Out Date | date | no | | |
| Check Out Time | time | no | | |
| Location | select | | | Office / Remote |
| Notes | textarea | no | | "Add notes for this attendance record" |
- **Buttons:**
  - Cancel.
  - Save Changes / "Saving...": `updateAttendanceRecord`.
- **Feedback:**
  - Success: "Attendance record updated".
  - Error: "Failed to update attendance record".
  - Leave days: "Approved leave days are generated from leave requests and cannot be edited here."
- **Notes:** ⚠️ No check that check-out is after check-in. No `*` markers.

##### Check-in / out card: `components/employees/CheckInOutCard.tsx` (used at `Attendance.tsx:1343`, `:1563`)
- **Type:** inline page form
- **Fields:** Office / Remote toggle; Location Capture (Refresh).
- **Buttons:**
  - "Check In From Office" / "Check In Remotely": disabled unless the GPS fix is ready and accurate. Calls `checkInAttendance`.
  - Take a Break / End Break: `startAttendanceBreak` / `endAttendanceBreak`.
  - Check Out: `checkOutAttendance`.
- **Feedback:**
  - Success: "Checked in successfully (Remote)" or "(Office)", "Checked out successfully", "Break started", "Break ended".
  - Errors: "Failed to check in", "Failed to check out", "Failed to start break", "Failed to end break".
- **Notes:** ⚠️ Check Out has no confirm.

##### AllEmployees delete confirms: `pages/employees/AllEmployees.tsx:1160` and `:1184`
- **Type:** AlertDialog ×2
- **Single delete:**
  - Text: "Are you sure?" / "This will permanently delete {name}'s profile and all associated data. This action cannot be undone."
  - Button: "Delete Employee" → `api.delete('/employees/:id')`.
  - Feedback: "{name} has been removed" or "Failed to delete employee".
- **Bulk delete:**
  - Text: "Delete {n} employees?" / "...and all their associated data. This action cannot be undone."
  - Button: "Delete {n} Employee(s)" → `Promise.all(api.delete)`.
  - Feedback: "{n} employee(s) have been removed" or "Failed to delete employees".

---

#### 10.3.7 Users & Roles

##### Add / Edit User: `pages/Users.tsx:919`
- **Type:** Dialog
- **Title:** "Add New User" / "Edit User" ("Create a new team member account" / "Update team member details")
- **Fields:**

| Field | Input type | Required | Validation / limits | Options or default |
|---|---|---|---|---|
| Full Name * | text `required` | yes | trimmed, non-empty | Avery Thompson |
| Email Address * | email `required` | yes | browser only; disabled in edit | avery@zodo.ca |
| Phone Number | text | no | none | +1 (555) 123-4567 |
| Position / Title | text | no | | Production Manager |
| Role | select | **effectively required** (submit disabled) | | "Select role" + roles; defaults to the first role |
| Department | select | no | | departments |
| Status | select | | | Active / Inactive / Pending / Suspended |
| Send Invitation Email (create only) | switch | | | on |
- **Buttons:**
  - Cancel.
  - Create User / Update User / "Saving...": `handleSubmitUser` (:2697), using `@/features/users`:
    - Edit: `updateUserApi`, then `updateUserRoleApi`, then `updateUserStatusApi`.
    - Create with invite: `inviteUserApi`.
    - Create without invite: `createUserApi`.
- **Feedback:**
  - "User Updated / X was updated successfully."
  - "Invitation Sent / X was invited successfully." or "User Created - Email Not Sent / The account was created, but the invitation email could not be sent..."
  - "User Created / X was added. Use Reset Password to send a secure account setup link when ready."
  - Error: "Save Failed / The user could not be saved."
- **Notes:**
  - ⚠️ The Role label has no `*` although it is required.
  - ⚠️ On create, the Status field is ignored (not sent).
  - ⚠️ On edit, choosing Suspended or Inactive opens the SuspendUsersDialog but still toasts "User Updated" first.

##### Create / Edit Role (dialog): `pages/Users.tsx:1229`
- **Type:** Dialog
- **Title:** "Create Role" / "Edit Role"
- **Fields:**
  - Role Name: text, `required`, trimmed; placeholder "Production Manager".
  - Permission Count: read-only.
  - Description: textarea.
  - Permissions: checkbox list grouped by module.
- **Buttons:**
  - Cancel.
  - Create Role / Update Role / "Saving...": `createRoleApi` or `updateRoleApi`.
- **Feedback:**
  - Success: "Role Created / X was created successfully." or "Role Updated / ...".
  - Error: "Role Save Failed / The role could not be saved."
- **Notes:** ⚠️ `handleRoleSubmit` swallows errors, so the dialog **closes even when the save fails**. No `*` on Role Name.

##### Invite Team Members: `pages/Users.tsx:1647`
- **Type:** Dialog
- **Fields:**
  - Email Addresses *: textarea, split on comma or newline; placeholder "one@company.com\ntwo@company.com".
  - Assign Role: role cards; required (button disabled without one).
- **Buttons:**
  - Cancel.
  - Send Invitations / "Sending...": `inviteUserApi` per email, with names derived from the local part of the address.
- **Feedback:**
  - "Invitations Processed / N invitation(s) sent, M failed." or "N invitation(s) have been sent."
  - "Invitations Failed" (destructive) when all of them fail.
- **Notes:** ⚠️ No email format validation. The Assign Role label has no `*`.

##### User profile dialog: `pages/Users.tsx:1379`
- **Type:** Dialog (read-only)
- **Content:** name, role, status, department, metrics, activity.
- **Buttons:** Edit Profile, plus Manage permissions and Change role callbacks.
- **Notes:** ⚠️ No `DialogTitle` (Radix accessibility warning).

##### Delete Role / Department: `pages/Users.tsx:3579`
- **Type:** AlertDialog
- **Title / text:** "Delete {Role|Department}?" / "Are you sure you want to delete {name}? This action cannot be undone."
- **Buttons:**
  - Cancel.
  - Delete: `deleteRoleApi` or `deleteDepartmentApi`.
- **Feedback:**
  - Success: "Role Deleted" or "Department Deleted".
  - Error: "Delete Failed / Roles assigned to active users cannot be deleted." or "Departments with active employees cannot be deleted."
- **Notes:** Deleting a *user* routes to the SuspendUsersDialog instead.

##### Suspend users: `features/users/components/SuspendUsersDialog.tsx:16`
- **Type:** Dialog
- **Trigger:** status change to Suspended or Inactive, bulk suspend or deactivate, or user "delete".
- **Title / text:** "Suspend {name|N users}?" / "Workspace access will be suspended. The account, assignments and history will not be deleted."
- **Fields:** Reason for suspension: textarea, `required`, min 3, max 1000.
- **Buttons:**
  - Cancel.
  - Suspend access / "Suspending...": `api.post('/users/:id/suspend', {reason})`, called sequentially per user.
- **Feedback:** inline error "{msg} or Suspension failed. Completed changes are retained; retry the remaining users."
- **Notes:** ⚠️ No success toast. "Inactive" or "deactivate" is implemented as a suspend.

##### RolesPage inline "Create New Role" form: `pages/roles/RolesPage.tsx:440`
- **Type:** inline page form
- **Fields:**
  - Role Name *: placeholder "e.g. Account Executive".
  - Description: placeholder "Brief role description".
- **Buttons:**
  - Create Role: `createRole` from `./roles-api`, with all *view* permissions by default.
  - Cancel.
- **Feedback:**
  - Success: "Role Created / "X" has been created."
  - Errors: "Error / Role name is required." or "Error / {api msg} or Failed to create role."
  - Permission: "Permission denied / You do not have permission to create roles."
- **Notes:** ⚠️ The role-card **Delete** (:522) has **no confirm**. It calls `deleteRole` and toasts "Role Deleted".

##### Permission matrix save: `pages/roles/RolesPage.tsx:546`
- **Type:** inline page form (role select + per-module CRUD toggles)
- **Buttons:** Save Changes: `updateRole(matrixRole, {permissionIds})`.
- **Feedback:**
  - Success: "Permissions Saved / Permission matrix updated successfully."
  - Error: "Error / {msg} or Failed to save permissions."
- **Notes:**
  - ⚠️ No permission check before saving.
  - ⚠️ No confirm.
  - ⚠️ No guard against system roles.
  - ⚠️ Employee role and status changes (:732, :736) apply immediately with no confirm.

---

#### 10.3.8 Mail (LetterBox) & ZfPrompt

##### Compose / Reply / Forward: `pages/LetterBoxPage.tsx:950`
- **Type:** Dialog (can be minimized to a floating bar)
- **Title:** "New Message" / "Reply" / "Forward" — "Compose and send an email"
- **Fields:**

| Field | Input type | Required | Validation / limits | Placeholder |
|---|---|---|---|---|
| To | text, comma or semicolon list | yes | non-empty only; **no email format check** | recipient@email.com |
| Cc / Bcc (toggled) | text | no | | cc@email.com / bcc@email.com |
| Subject | text | yes | non-empty | Email subject |
| Body | contentEditable rich text | no | | |
| Attach Files | file (multiple) | no | **no size or type limit** | |
| Track opens | checkbox | no | | off |
- **Buttons:**
  - Toolbar: formatting, Insert Link (ZfPrompt), Insert Emoji (inserts 🙂).
  - Save Draft: `saveDraft`.
  - Send (dropdown): Send Now → `sendEmail` from `features/emails/services/emails-service`.
  - Schedule Send: ZfPrompt, then `saveDraft({scheduledFor})`.
- **Feedback:**
  - Missing fields: "Missing Fields / Please fill in recipient and subject."
  - Send: "Email Sent ✅ / Your email to X has been sent successfully via SMTP." or "Email Failed / {msg}".
  - Draft: "Draft Saved / Your email has been saved to drafts." or "Draft Save Failed".
  - Schedule: "Email Scheduled / ...", "Invalid Schedule / Enter a future date and time, for example 2026-04-02 09:00.", or "Schedule Failed".
- **Notes:**
  - ⚠️ Schedule Send and Save Draft skip the recipient and subject check.
  - ⚠️ Unlike `ComposeEmailSheet`, an empty body is allowed.
  - ⚠️ The Send button is the dropdown trigger *and* has `onClick={handleSend}`, so clicking it sends and opens the menu at the same time.
  - ⚠️ Insert Link URLs are not validated (`javascript:` is possible).

##### My Mailbox: `pages/LetterBoxPage.tsx:2180`
- **Type:** Dialog
- **Title / text:** "My Mailbox" / "Configure the mailbox this employee will use inside Zodo Mail."
- **Fields:**
  - SMTP: Host, Port (number), Username, Password, Encryption (SSL/TLS / STARTTLS / NONE), Sender Name, Sender Email.
  - IMAP: Host, Port, Username, Password, Encryption.
- **Buttons:**
  - Cancel.
  - Save Mailbox / "Saving...": `updateMailboxSettings`, then `fetchEmailsNow` / `loadEmails`.
- **Feedback:**
  - Validation: "Missing Mailbox Fields / SMTP and IMAP host, username, and sender email are required."
  - Success: "Mailbox Connected / Your personal Zodo Mail settings were saved successfully."
  - Error: "Mailbox Save Failed / {msg}".
- **Notes:** ⚠️ No email format check on Sender Email and no port range check. No required markers.

##### Delete email permanently: `pages/LetterBoxPage.tsx:3950`
- **Type:** AlertDialog
- **Trigger:** delete while in Trash, "permanently delete", or the bulk equivalent. A normal delete moves the email to Trash without a confirm and toasts "Moved to Trash".
- **Title:** "Delete this email permanently?" / "Delete N emails permanently?"
- **Text:** "Do you really want to delete this email? It cannot be recovered after this action and will be removed from Inbox, Spam, Trash, and every other folder."
- **Buttons:**
  - Cancel.
  - Yes, Delete: `permanentlyDeleteEmail` per id (optimistic).
- **Feedback:**
  - Success: "Email Deleted" or "Emails Deleted" / "...permanently deleted and cannot be recovered."
  - Error: "Delete Failed / Could not permanently delete the selected email."

##### Compose Email sheet (shared): `features/emails/components/ComposeEmailSheet.tsx:239`
- **Type:** Sheet (right side)
- **Title:** "Compose Email" / "Send an email to {name} from your configured mailbox ({address})."
- **Fields:**
  - To: required, no format check; placeholder recipient@email.com.
  - Cc, Bcc.
  - Subject: required.
  - Message: rich text, with Insert Link through ZfPrompt.
  - Attachments: Attach Files (multiple, no limit).
  - Track opens: checkbox.
- **Buttons:**
  - Cancel.
  - Send Email / "Sending...": `sendEmail({..., clientId, leadId})`. Disabled when SMTP is not configured.
- **Feedback:**
  - "Mailbox Not Configured / Set up your personal mailbox in Settings > Email before sending..."
  - "Missing Fields / Please fill in the recipient and subject before sending."
  - "Missing Message / Please write a message or attach a file."
  - Success: "Email Sent / Your email to X has been sent." or "Your email has been sent."
  - Error: "Email Failed / {msg}".

##### ZfPrompt: `components/forms/ZfPrompt.tsx:96`
- **Type:** ZfPrompt (an imperative Dialog that mounts its own React root)
- **Fields:** a single text input. **No validation**; it returns the raw string, or `null` on cancel or dismiss.
- **Buttons:** `cancelText` (default "Cancel") and `confirmText` (default "Apply").

**Every place ZfPrompt is used:**

| File:line | Title | Label | Placeholder / default | Confirm |
|---|---|---|---|---|
| `pages/LetterBoxPage.tsx:850` | Schedule Send | Pick a future date and time (YYYY-MM-DD HH:MM, 24-hour time) | 2026-04-02 09:00 | Schedule Send |
| `pages/LetterBoxPage.tsx:1169` | Insert Link | Enter a link URL | https://example.com | Insert Link |
| `pages/LetterBoxPage.tsx:3114` | New Label | Enter a new label name | e.g. Roofing Quotes | Create Label |
| `features/emails/components/ComposeEmailSheet.tsx:435` | Insert Link | Enter a link URL | https://example.com | Insert Link |
| `pages/Calendar.tsx:1445` | Insert Link | Enter the URL to link | https://example.com | Insert Link |
| `pages/Chat.tsx:553` | Edit Message | Update the message content | default = existing content | Save Changes |
| `pages/Chat.tsx:597` | Quick Reaction | Add a quick reaction emoji | default 👍 | Add Reaction |
| `pages/Chat.tsx:610` | Forward Message | Forward to which employee? Enter name or email. | name or email | Forward |
| `pages/Chat.tsx:737` | Search Chat | Filter messages in this conversation | default = current term | Search |
| `components/chat/ChatInput.tsx:112` | Insert Location | Enter the address or site location | 123 Main St, Toronto | Insert Location |
| `components/chat/ChatInput.tsx:125` | Insert Contact | Enter the contact name | Jane Doe | Next |
| `components/chat/ChatInput.tsx:133` | Insert Contact | Enter the phone number or email | +1 555 000 0000 or jane@example.com | Insert Contact |
| `components/chat/ChatInput.tsx:153` | Voice Input Unavailable | Voice input is not available in this browser. Type what you want to add. | Type your message… | Add Text |
| `pages/Applications.tsx:5043` (outside the requested scope) | Save View | Enter a name for this view | e.g. Hot Leads This Week | Save View |

- **New Label feedback:** "Label Created / X is now available in Zodo Mail." or "Label Creation Failed / Could not create the label." It calls `createEmailLabel`.

---

#### 10.3.9 Chat

##### New Conversation: `components/chat/NewChatDialog.tsx:82`
- **Type:** Dialog with Tabs: "Direct Message" | "Group Chat"
- **Title:** "New Conversation"
- **Fields:**
  - Direct Message: "Search contacts..." filter, then click a contact (empty state: "No contacts found").
  - Group Chat: "Group name" (required) and "Add participants..." (at least one required).
- **Buttons:**
  - Direct: clicking a contact calls `createConversationApi({participantIds:[id], isGroup:false})`.
  - Create Group ({n} selected): `createConversationApi({name, isGroup:true, participantIds})`.
- **Feedback** (sonner): "Failed to start a direct chat." or "Failed to create the group chat." Demo mode shows "Chat creation disabled".
- **Notes:** ⚠️ The dialog closes and resets before the API call resolves, so a failure loses the group name and selection.

##### Chat prompts and actions
- **Edit Message** (`Chat.tsx:553`): ZfPrompt → `updateMessageApi`. Empty input shows "Message content cannot be empty."; failure shows "Failed to update that message."
- **Quick Reaction** (`:597`): ⚠️ **fake**. It only toasts "Reaction X added for ...". No API call.
- **Forward Message** (`:610`): requires an exact name or email match.
  - No match: "No matching employee was found in your company directory."
  - Success: `createConversationApi` + `sendMessageApi`, then "Message forwarded to X."
  - Error: "Failed to forward that message."
- **Search Chat** (`:737`): sets a local filter and toasts `Filtering messages for "X".`
- **Delete message** (`:533`) and **Delete conversation** (`:720`): ⚠️ **no confirm**.
  - Delete message: `deleteMessageApi`; error toast only.
  - Delete conversation: `deleteConversationApi`; "Chat removed from your list." or "Could not remove that chat."
- **ChatInput:**
  - Message input: `maxLength=5000`.
  - File attach: base64 data URLs, ⚠️ **no size limit**; error "Attachment failed / ...".
  - Location prompt: appends a Google Maps link.
  - Contact prompt: two steps.
  - Voice input: falls back to a prompt; error "Voice input unavailable / Your browser could not capture voice input right now."

---

#### 10.3.10 Calendar (`pages/Calendar.tsx`)

##### Event editor: `pages/Calendar.tsx:1525`
- **Type:** Dialog
- **Title:** "{Create|Edit} {Meeting|Event|Task|Reminder}" / "Schedule a meeting and invite your team" or "Update event details"
- **Fields:**

| Field | Input type | Required | Validation / limits | Options or default |
|---|---|---|---|---|
| Type tabs | tabs | | | Meeting / Event / Task / Reminder |
| {Type} Title * | text `required` | yes | "A title is required." | "Enter meeting title..." |
| Invite Participants | popover search + chips | no | | "Search teammates by name or email..." |
| Date | date `required` | yes | | |
| Time | select (30-minute slots) | | | |
| Online meeting | switch + url | yes if online | regex: "Add a valid video meeting link, including https://." | https://meet.example.com |
| Location (Optional) | text | no | | "Add location..." |
| Description | rich text (bold, italic, underline, link via ZfPrompt, lists, emoji, image) | no | | |
| More options: Category, Color, Duration, All Day Event, Priority (Low/Medium/High), Private Event, Notes | mixed | no | | |
| Quick Templates | dropdown | | | |
- **Range check:** `calendarRangeError`: "Enter a valid start and end date." / "The event must end after it starts."
- **Buttons:**
  - Cancel.
  - "{Create|Update} {Type}" / "Saving...": `createCalendarEvent` or `updateCalendarEvent` (`@/features/calendar`).
- **Feedback:**
  - Success: "Event Created / X has been added to your calendar." or "Event Updated / The event has been updated successfully."
  - Error: "Error / {msg} or Failed to create event." / "...update event."
  - Inline when save fails: "The event could not be saved. Your changes are still here; please try again."
- **Notes:**
  - ⚠️ Inserted images are embedded as base64 inside the description.
  - ⚠️ Insert Link URLs are not validated.

##### Event details: `pages/Calendar.tsx:2018`
- **Type:** Dialog
- **Title / text:** "{event.title}" / "Calendar event details"
- **Content:** time, Location, Meeting Link, Description, Notes.
- **Buttons:** Delete (opens the AlertDialog), Edit Event.

##### Calendar settings: `pages/Calendar.tsx:2739`
- **Type:** Dialog
- **Title / text:** "Calendar settings" / "Choose a date and filter event categories."
- **Fields:** "Search events..." filter, mini-calendar (picking a date closes the dialog), Category filter.

##### Delete Event: `pages/Calendar.tsx:2751`
- **Type:** AlertDialog
- **Title / text:** "Delete Event" / `Are you sure you want to delete "{title}"? This action cannot be undone.`
- **Buttons:**
  - Cancel.
  - Delete: `deleteCalendarEvent`.
- **Feedback:** "Event Deleted / The event has been removed from your calendar." (styled destructive) or "Error / {msg}".

---

#### 10.3.11 Files & Documents

##### Create New Folder: `pages/FileManager.tsx:1315`
- **Type:** Dialog
- **Fields:**
  - Folder Name: required (trimmed, submit disabled if empty); placeholder "Enter folder name...".
  - Folder Color: swatches.
- **Buttons:**
  - Cancel.
  - Create Folder: `createFolder(name, currentFolderId)` from `features/files/services/files-service`.
- **Feedback:** "Folder Created / "X" has been created successfully." or "Error / Failed to create folder."
- **Notes:**
  - ⚠️ The color is ignored (`_color` is never sent).
  - ⚠️ The dialog closes before the API call resolves.
  - ⚠️ No length or character limits.

##### Share "{name}": `pages/FileManager.tsx:1422`
- **Type:** Dialog
- **Fields:**
  - Share Link: read-only, with a copy button.
  - Access Type: View Only / Can Comment / Can Edit.
  - Share with People: "Enter email addresses...".
  - Privacy Settings radios: Anyone with the link / Only people added / Only you.
- **Buttons:**
  - Copy: toast "Link Copied! / The sharing link has been copied to your clipboard."
  - Cancel.
  - Share.
- **Notes:**
  - ⚠️ **Mostly fake.** The Share button has no handler.
  - ⚠️ The emails input is uncontrolled, and access type and privacy are never sent.
  - ⚠️ The copied link is a hard-coded `https://crm.yoursoft.ca/files/{id}`.
  - ⚠️ `createShareLink` is called when the dialog opens and its result is discarded.

##### File preview: `pages/FileManager.tsx:1705`
- **Type:** Dialog (title is screen-reader only: "{file.name}")
- **Buttons:** Download.
- **Feedback:** "Preview not available for this file type" for unsupported files.

##### Delete file / folder: `pages/FileManager.tsx:3029`
- **Type:** AlertDialog
- **Title:** "Delete {type}?" / "Delete {type} permanently?"
- **Text:**
  - Normal view: "...This action can be undone from the trash."
  - Trash view: "...permanently delete... This action cannot be undone."
- **Buttons:**
  - Cancel.
  - Delete: `deleteFile` / `deleteFolder`.
  - Delete Permanently: `permanentDeleteFile` / `permanentDeleteFolder`.
- **Feedback:** "Deleted" or "Deleted permanently" / "..." on success; "Error / Failed to delete." or "Failed to permanently delete the item." on failure.
- **Notes:**
  - ⚠️ Bulk delete (:2686) has **no confirm**, including the permanent delete in Trash.
  - ⚠️ Upload has no size or type limit, and per-file failures are only shown in the upload list (no toast).
  - ⚠️ "Rename" only toasts "Rename dialog would open".
  - ⚠️ The delete button uses `text-[#0F172A]` (dark text on red).

##### Upload Document: `pages/Documents.tsx:479`
- **Type:** Dialog. ⚠️ **The whole page is mock data with local state only.**
- **Fields:**
  - Drop zone: decorative only, no file input. Text: "Supports PDF, DOCX, XLSX, PNG, JPG, MP4, ZIP".
  - Document Name *: required (button disabled); placeholder "Enter file name".
  - Description.
  - Category: select of `mockFolders`; default Contracts.
  - Tags (comma separated): placeholder "contract, active".
- **Buttons:** Cancel; Upload: adds a fake doc with a random size and type "pdf".
- **Feedback:** "Document Uploaded / X has been uploaded."
- **Notes:** ⚠️ No real file is ever selected or uploaded.

##### Document details: `pages/Documents.tsx:526`
- **Type:** Dialog
- **Buttons:**
  - Download: toast only.
  - Share toggle: "Sharing Updated".
  - Copy link: "Link Copied".
  - Delete: opens the confirm.

##### Delete Document: `pages/Documents.tsx:575`
- **Type:** AlertDialog
- **Title / text:** "Delete Document" / "This action cannot be undone."
- **Buttons:** Cancel; Delete (local state only). Toast "Document Deleted".
- **Notes:** ⚠️ Bulk delete (:341) has **no confirm**.

---

#### 10.3.12 Support (`pages/Support.tsx`; custom `ci-modal` divs with `role="dialog"`, not Radix)

##### New Ticket: `pages/Support.tsx:1639`
- **Type:** custom modal
- **Title:** "New Ticket" / "Describe your issue and our team will follow up"
- **Fields:**

| Field | Input type | Required | Validation / limits | Options or default |
|---|---|---|---|---|
| Subject * | text | yes | ≥3 chars (trimmed) | "e.g. Cannot sync my calendar" |
| Category * | native select | yes | | Technical (default), Billing, Feature Request, Integration, Other |
| Priority * | native select | yes | | Low, Medium (default), High, Urgent |
| Description * | textarea | yes | ≥10 chars | "Add as much detail as possible..." |
| Page URL * | text, maxLength 2048 | yes | `isValidTicketPageUrl`; inline "Enter a valid http:// or https:// page URL." | https://roofing.zodo.ca/page-with-issue |
| Attachments (`TicketAttachments`) | file | no | ≤10 files, ≤50MB each, limited types: "Use a screenshot, video, PDF, document or ZIP." | |
| Submitting as | display | | | current user |
- **Buttons:**
  - Cancel.
  - Submit Ticket / "Creating...": `createTicket` or `createTicketWithAttachments` from `@/services/supportTicketsService`.
- **Feedback:**
  - Validation: "Validation Error / Subject must be at least 3 characters." (and equivalents for the description and page URL).
  - Success: "Ticket created / {no} is now in your support inbox...". If the email notification failed: "...was saved. {error}".
  - Error: "Error / {msg}".

##### Ticket detail (reply): `pages/Support.tsx:1771`
- **Type:** custom modal
- **Title:** "{subject}", or "Ticket details unavailable".
- **Fields:** reply textarea, placeholder "Type your reply...". ⚠️ No `maxLength`.
- **Buttons:**
  - Attachment download: failure shows "Download unavailable / ...".
  - Reopen Ticket / Close Ticket: open the status modal.
  - Delete (permission-gated).
  - Send Reply: `addMessage`; disabled if empty.
  - Close.
- **Feedback:** "Reply Sent" or "Error / Failed to send reply."
- **Notes:** ⚠️ Send Reply has no in-flight state, so a double click can send duplicates.

##### Close / Reopen ticket: `pages/Support.tsx:1962`
- **Type:** custom modal
- **Title:** "Close this ticket?" / "Reopen this ticket?"
- **Fields:**
  - "What still needs to be fixed? *": required for reopen, maxLength 10000. For close it is "Closing note (optional)".
  - Page URL *: reopen only, validated.
  - Attachments: reopen only.
- **Buttons:**
  - Close Ticket / Reopen Ticket / "Saving...": `updateStatus(id, status, comment, {pageUrl, files})`.
- **Feedback:**
  - "Comment required / Tell support why this ticket still needs attention."
  - "Page URL required / Enter the affected page's http:// or https:// URL."
  - Success: "Status Updated / Ticket status changed to X."
  - Error: "Error / {msg}".

##### Delete Ticket: `pages/Support.tsx:2036`
- **Type:** custom modal
- **Title / text:** "Delete Ticket" / "This action cannot be undone."
- **Buttons:**
  - Cancel.
  - Delete: `deleteTicket`.
- **Feedback:** "Ticket Deleted" or "Error / Failed to delete ticket."

##### Knowledge-base article: `pages/Support.tsx:1608`
- **Type:** custom modal
- **Title:** "{selectedArticle.title}"
- **Buttons:**
  - Close.
  - Open Page: `openArticlePage`, which navigates.

##### AI Insights: `pages/Support.tsx:973`
- **Type:** Popover (custom `role="dialog"` panel)
- **Trigger:** "AI Insights" toggle (`aria-expanded`).
- **Content:** computed alerts (not AI), for example "N high/urgent ticket(s) need immediate attention." and "N waiting ticket(s) last updated more than 24h ago.". Empty state: "All clear — no urgent tickets need attention right now."
- **Buttons:** Close insights (✕).
- **Notes:** ⚠️ Labelled "AI" but it is a client-side calculation.
---

### 10.4 Forms — Settings, auth, onboarding, estimators, global & public

All paths are relative to `frontend/src/`. Paths starting with `public/` are relative to `frontend/`. Shared validators come from `packages/contracts/contact.ts`.

---

#### Toast conventions (global)

- **Both toasters are mounted in `App.tsx:1437-1438`:**
  - `<Toaster/>` is the Radix one, from `hooks/use-toast`. `components/ui/use-toast.ts` just re-exports it.
  - `<Sonner/>` is from `components/ui/sonner.tsx`. It has `closeButton` and `duration={6000}`.
- **Radix `use-toast`:**
  - About 66 files use it, including Settings, Login, Signup, Onboarding, the roof wizard, EstimateModule, NotificationBell and HelpCenter.
  - `TOAST_LIMIT = 1`, so a new toast replaces the one on screen.
  - Variants: `default`, `destructive` and `success`. Destructive lasts 10 s, the others 6 s (`ui/toast.tsx:47`).
  - Call style: `toast({ title, description, variant })`.
- **Sonner:**
  - Used by 9 files: `LeadCaptureForm`, `AddEmployeeDialog`, `EmployeeDetailPanel`, `Profile`, `Chat`, and the employees pages (LeaveRequests, Departments, Attendance, AllEmployees).
  - Call style: `toast.success(...)` / `toast.error(...)`.
- ⚠️ Two toast systems with different looks. Profile and the employee dialogs use Sonner while the rest of the app uses Radix.

---

#### 10.4.1 Settings (`pages/settings/SettingsPage.tsx`)

**Common to every tab:**
- Labels come from `Field` (`:236`). No field has a required marker, and no tab has client-side validation. Inputs are not inside a `<form>`, so `type="email"` is never checked.
- Every Save button uses `SaveButton` (`:260`). Its label is "Save changes", or "Saving..." while loading.
- Every save first asks for confirmation through `useSettingsConfirmation`.
- The error toast is always **"Save failed"** with the server message, falling back to "Something went wrong."

##### Confirmation dialog — `features/settings/components/useSettingsConfirmation.tsx:34`
- **Type:** AlertDialog, promise-based `confirm(message)`.
- **Title:** "Are you sure?"
- **Buttons:** **Cancel** → resolves `false`. **Confirm changes** → resolves `true`.
- **Behaviour:** Closing the dialog or changing route resolves `false`. A second `confirm()` while one is pending returns `false` immediately.
- **Every confirm message:**

| Action | Message (exact) | Line |
|---|---|---|
| General save | "Save changes to workspace preferences?" | 674 |
| Company save | "Save changes to the company profile?" | 691 |
| Logo upload | "Replace the workspace logo?" | 728 |
| Notifications | "Save notification preferences?" | 758 |
| Security (turning 2FA on) | "Enable email two-step verification for everyone in this workspace? You must verify email delivery first. Existing sessions will need to sign in again." | 794 |
| Security (other changes) | "Apply this security policy to the workspace? Shorter timeouts may end idle sessions." | 795 |
| SMTP | "Save your outgoing mailbox settings and test the connection?" | 820 |
| IMAP | "Save your incoming mailbox settings?" | 852 |
| Template | "Save changes to this email template?" | 873 |
| Test email | `` `Send a test email to ${testEmailAddress}?` `` | 887 |
| Invite | `` `Invite ${inviteForm.email} to this workspace?` `` | 900 |
| Role change | "Change this team member's role and access permissions?" | 932 |
| Revoke session | "Revoke this session and sign out the device?" | 943 |
| Stripe disconnect (`StripeIntegrationPage.tsx:74`) | "Disconnect this workspace's Stripe account? Existing payments remain in Stripe. New invoice payment links will be unavailable." | — |

##### General tab — `SettingsPage.tsx:1166`
- **Type:** inline page form.
- **Fields:**

| Field label | Input type | Required | Validation | Options / default |
|---|---|---|---|---|
| Organization name | text | no | none | loaded from server |
| Language | select | no | — | English/en, French/fr, Spanish/es, German/de, Hindi/hi |
| Timezone | select | no | — | `availableTimezones` (list of 9 plus the current value). Hint: "Shared schedules and automations use this workspace timezone…" |
| Currency | select | no | — | CAD, USD, EUR, GBP, INR |
| Date format | select | no | — | YYYY-MM-DD, DD-MM-YYYY, MM-DD-YYYY, DD/MM/YYYY, MM/DD/YYYY |
| Workspace theme | 2 toggle buttons | no | — | Light / Dark |

- **Buttons:** Save changes → confirm → `updateGeneralSettings` (PUT `/settings/general`), then applies the theme.
- **Feedback:** "General settings updated" / "Workspace preferences saved successfully." On error: "Save failed".

##### Company Profile tab — `:1244`

| Field label | Input type | Required | Validation | Options / default |
|---|---|---|---|---|
| Company logo | file (hidden) behind an "Upload logo" button | no | ≤ 2 MB; accept png, jpeg, jpg, webp, svg+xml | "PNG, JPG, WEBP, or SVG. Maximum 2MB." |
| Company name | text | no | none | |
| Primary domain | text | no | none | |
| Company email | email | no | none (not inside a form) | |
| Phone | text | no | none | |
| Tax ID | text | no | none | |
| Address | AddressAutocompleteInput | no | none | |

- **Buttons:**
  - **Upload logo** (shows "Uploading..." while busy) → size check → confirm → `uploadCompanyLogo` (POST `/settings/company/logo`).
  - **Save changes** → `updateCompanyProfile` (PUT `/settings/company`).
- **Feedback:**
  - File too big: "Upload failed" / "Please upload a logo image smaller than 2MB."
  - Upload success: "Logo uploaded" / "Your workspace logo was updated."
  - Save success: "Company profile updated" / "Branding and company details were saved."
- **Notes:** ⚠️ Company name can be saved blank. ⚠️ Email, phone and domain are not validated.

##### Billing & Plans tab — `:1320`
- **Type:** inline selection form.
- **Controls:**
  - Billing cycle buttons: Monthly / Yearly.
  - Plan cards, one per entry in `billing.availablePlans`.
  - Both are disabled when `!canManageBilling` (needs `settings.update`) or while `stripe.busy`.
- **Buttons:**
  - **Refresh payment status** (shows "Checking payment...") → `stripe.refresh`.
  - **Manage subscription in Stripe** → `stripe.openPortal`. Disabled when busy or the portal is unavailable.
  - **Continue to Stripe** (shows "Opening Stripe...") → `stripe.startCheckout(billingDraft)`. Disabled when there is no draft, checkout is unavailable, or Stripe is busy. No confirm step.
- **Feedback:** inline `stripe.message` (role=status) and `stripe.error` (role=alert). Static text such as "Stripe subscription management is unavailable for this workspace."

##### Email Settings — Personal SMTP Configuration — `:1601`

| Field label | Input type | Required | Validation | Options / default |
|---|---|---|---|---|
| SMTP host | text | no | none | |
| Port | number | no | none; empty becomes 0 | |
| Username | text | no | none | |
| Password | `MailboxPassword` (password with show/hide) | no | none | A stored value shows as `••••••••` with "Saved securely" and a **Replace SMTP password** link. Clicking the eye on a stored value shows: "Saved passwords are not returned by the server. Replace the password to enter and preview a new value." |
| Encryption | select | no | — | SSL/TLS, STARTTLS, NONE |
| Sender name | text | no | none | |
| Sender email | email | no | none | |
| Signature | textarea | no | none | Hint: "Stored with your mailbox profile for future personal email defaults." |

- **Status badge:** "SMTP configured for your account" / "SMTP incomplete for your account".
- **Button:** Save changes → `updateSmtpSettings` (POST `/settings/email/smtp`).
- **Feedback:**
  - "SMTP verified ✅" / "Settings saved and connection test passed. Your mailbox is ready to send."
  - Destructive: "SMTP saved, but connection failed" / server error, or "Could not verify SMTP. Check credentials and try again."
  - Otherwise: "SMTP settings updated" / "Your personal outgoing mailbox configuration was saved."
- **Notes:** ⚠️ If the user clicks "Replace" and then saves with the field empty, `password: ""` is sent (only the exact mask string becomes `undefined`). That may wipe the stored password. ⚠️ Port 0 and an empty host are accepted.

##### Email Settings — Personal IMAP Configuration — `:1644`
- **Fields:** IMAP host, Port, Username, Password (`MailboxPassword` protocol "IMAP"), Encryption (same options). None are required and none are validated.
- **Button:** Save changes → `updateImapSettings` (POST `/settings/email/imap`).
- **Feedback:** "IMAP settings updated" / "Your personal incoming mailbox configuration was saved."

##### Email Settings — Test Email & Templates — `:1678`

| Field label | Input type | Required | Validation | Options / default |
|---|---|---|---|---|
| Send a test email | email | no | none | Prefilled with sender email, then SMTP username, then mailbox address |
| Templates | list of buttons | — | — | `emailSettings.templates` |
| Subject | text | no | none | |
| HTML body | textarea | no | none | |
| Plain text body | textarea | no | none | |

- **Buttons:**
  - **Send test email** (shows "Sending...") → `sendTestEmail(toEmail)` (POST `/settings/email/test`).
  - **Save template** → `updateEmailTemplates([selected])` (PUT `/settings/email/templates`).
- **Feedback:**
  - Test sent: "Test email sent" / "A test email was sent to {addr}."
  - Test error: "Test failed".
  - Template saved: "Template updated" / "Email template changes were saved."
- **Notes:** ⚠️ An empty address is not blocked; the confirm reads "Send a test email to ?".

##### Security tab — Security Policy — `:1779`

| Field label | Input type | Required | Validation | Options / default |
|---|---|---|---|---|
| Require email two-step verification | Toggle (role=switch, aria-label set) | — | — | |
| Password minimum length | number | no | none; empty snaps to 8 | |
| Session timeout (minutes) | number | no | none; empty snaps to 30 | |
| IP whitelist | textarea | no | none | Hint: "One IP address per line. Leave empty to allow all." |

- **Button:** Save changes → `handleSaveSecurity`.
  - If 2FA is being turned on: POST `/settings/security/two-step/start`, then opens **TwoStepDialog** (activation mode). After verification it calls `updateSecuritySettings(draft)`.
  - Otherwise: `updateSecuritySettings` (PUT `/settings/security`).
- **Feedback:**
  - "Security policy updated" / "Security settings were saved for this workspace."
  - After activation: "Security policy updated" / "Email two-step verification is now active for this workspace."
  - Activation save failed: "Security settings not saved".
  - Start failed: "Unable to start email verification. No security settings were changed."
- **Notes:**
  - ⚠️ **IP whitelist cannot be typed into normally.** On every keystroke the value is split on `\n`, trimmed and `.filter(Boolean)`ed, then re-joined. Pressing Enter (empty trailing line) and typing spaces are both dropped immediately.
  - ⚠️ No range limits on min length or timeout (negative or huge values are accepted). Clearing either field snaps it back to 8 or 30 as you type.

##### Security tab — Active Sessions / Audit Log — `:1815`, `:1853`
- **Revoke** (disabled for the current session) → confirm → `revokeSession` (DELETE `/sessions/:id`).
  - Success: "Session revoked" / "The selected session has been revoked."
  - Error: "Revoke failed".
- **Export CSV** → `exportAuditLogs` (GET `/audit-logs/export`) and downloads `audit-logs-YYYY-MM-DD.csv`.
  - Error: "Export failed". No confirm step.

##### Notifications tab — `:1895`
- **Fields:** six Toggles, all optional:
  - Email notifications — "Receive task, lead, and workflow updates by email."
  - Push notifications — "Send push notifications to connected devices."
  - Desktop notifications — "Show browser desktop notifications while signed in."
  - Notification sound — "Play a sound when a new CRM notification arrives."
  - Weekly digest — "Send a weekly workspace summary."
  - Product updates — "Receive release notes and product announcements."
- **Behaviour:** Turning Desktop on calls `Notification.requestPermission()`. If permission is denied: "Desktop notifications blocked" / "Allow browser notifications to enable this setting." The save handler shows the same title with "…to keep desktop alerts enabled."
- **Button:** Save changes → `updateNotificationSettings` (PUT `/settings/notifications`), then saves the preferences to localStorage.
- **Feedback:** "Notifications updated" / "Your workspace notification preferences were saved."
- **Notes:** ⚠️ These toggles are given no `label`, so they have no aria-label. Screen readers announce an unnamed switch.

##### Team Management — Invite Team Members — `:1954`

| Field label | Input type | Required | Validation | Options / default |
|---|---|---|---|---|
| Email | email | no marker | none client-side | |
| First name | text | no | none | |
| Last name | text | no | none | |
| Phone | text | no | none | |
| Role | select | no | — | `roles`; defaults to the default role or the first role |

- **Button:** **Invite member** (shows "Inviting...") → confirm → `inviteUser` (POST `/users/invite`).
- **Feedback:**
  - "User invited" / "{email} received an invitation email." When no SMTP is configured: "No SMTP invite was sent. Temporary password: {pwd}".
  - Error: "Invite failed".
- **Notes:**
  - ⚠️ An empty or invalid email reaches the confirm step ("Invite  to this workspace?").
  - ⚠️ The temporary password is shown in plain text in a toast.

##### Team Directory — role change / Suspend — `:2012`, `:2023`
- **Role select** fires `handleRoleChange` directly from `onChange` → confirm → `updateUserRole` (PUT `/users/:id/role`).
  - Success: "Role updated" / "{name}'s role has been updated."
  - Error: "Role update failed".
- **Suspend / Suspended button:** disabled when the user lacks `users.manage-status` or the member is already suspended. Opens SuspendUsersDialog.
- **Notes:**
  - ⚠️ If the user cancels the confirm, the select does not visibly revert. It is controlled by `member.role.id`, so it snaps back on re-render, but there is no feedback.
  - ⚠️ There is no remove-member button, even though `removeUser` exists in the service.

##### SuspendUsersDialog — `features/users/components/SuspendUsersDialog.tsx:16` (used at `SettingsPage.tsx:981`)
- **Type:** Dialog.
- **Trigger:** the Suspend button in Team Directory.
- **Title:** "Suspend {name}?" (or "Suspend {n} users?").
- **Description:** "Workspace access will be suspended. The account, assignments and history will not be deleted."
- **Fields:**

| Field label | Input type | Required | Validation | Options / default |
|---|---|---|---|---|
| Reason for suspension | textarea | yes (`required`) | trimmed length ≥ 3; `maxLength` 1000 | |

- **Buttons:** **Cancel**. **Suspend access** (shows "Suspending...") → POST `/users/:id/suspend` `{reason}` for each user. Disabled until the reason is at least 3 characters.
- **Feedback:**
  - Inline alert: server message, or "Suspension failed. Completed changes are retained; retry the remaining users."
  - Parent toast: "Access suspended" / "The user and their records remain in the workspace."

---

#### 10.4.2 Integrations

##### Stripe Payments page — `pages/integrations/StripeIntegrationPage.tsx:121`
- **Type:** inline page with a confirmation AlertDialog for disconnect.
- **Status text:** Demo preview / Checking Stripe / Access restricted / Status unavailable / Platform setup required / Not connected / Ready to accept payments / Account needs attention.
- **Buttons:**
  - Refresh (icon, aria-label "Refresh Stripe status").
  - **Connect Stripe** (shows "Please wait...") → `authorizeStripeConnection()`, then redirects to Stripe.
  - **Open Stripe Dashboard** (external link, shown when connected).
  - **Disconnect** → confirm → `disconnectStripeConnection()`.
  - In demo mode: `showDemoBlockedToast()`.
- **Feedback:**
  - Inline errors from `stripeErrorMessage(...)` (role=alert).
  - OAuth callback error: "Stripe authorization was not completed. Check the connection status before trying again."
  - Incomplete callback: "The connection response is incomplete or you no longer have permission…"
- **Notes:** Users without `settings.update` see "A workspace administrator with settings update permission must manage this connection."

##### Integrations page — `pages/integrations/IntegrationsPage.tsx`
- **No dialogs.**
- Search inputs: "Search integrations...", "Search connected integrations...".
- Category select: "View: All".
- The activity filters are all `disabled`.
- Card actions navigate to `item.setupPath` or `/settings/email`.

---

#### 10.4.3 Authentication

##### Login form — `pages/Login.tsx:1110`
- **Type:** inline page form (`noValidate`).
- **Fields:**

| Field label | Input type | Required | Validation | Options / default |
|---|---|---|---|---|
| Email address | email | `required` (but `noValidate`) | non-empty after trim | placeholder "Enter your email address" |
| Password | password with Show/Hide | `required` | non-empty | placeholder "Enter your password" |
| Remember me | checkbox | no | — | default checked |

- **Buttons:**
  - **Log in** (shows "Logging in...") → `login({email: lowercased, password})`. Disabled while submitting or while email or password is empty.
  - **Forgot password?** → `/forgot-password`.
  - **Sign up** → `/signup`.
  - **Continue with Google / Microsoft / Apple** → `getSocialProviderStartUrl`. Disabled when the provider is not configured (tooltip "Google sign-in is not configured").
- **Behaviour:** If the response contains a 2FA challenge, the password is cleared and TwoStepDialog opens. Otherwise it navigates to `/onboarding` or `/dashboard`.
- **Feedback:**
  - Missing details: "Missing details" / "Enter your email and password to continue."
  - Error: "Login failed" / server message, or "Unable to sign in right now."
  - `?socialError=` in the URL: "Social sign-in failed".
  - `?passwordReset=success`: "Password updated" / "Sign in with your new password."
- **Notes:** ⚠️ The **Remember me** value is never sent to `login()` or used anywhere.

##### TwoStepDialog — `features/auth/components/TwoStepDialog.tsx:36`
- **Type:** Dialog. It cannot be closed while a submit is in progress.
- **Triggers:**
  - a login 2FA challenge (`Login.tsx:932`)
  - enabling 2FA in Settings (`SettingsPage.tsx:986`, `activation` mode)
- **Title:** "Verify your sign-in", or "Enable two-step verification" in activation mode.
- **Description:** "Enter the code sent to {destination}."
- **Fields:**

| Field label | Input type | Required | Validation | Options / default |
|---|---|---|---|---|
| Verification code | text, numeric, `one-time-code` | yes | non-digits stripped; `pattern [0-9]{6}`; `maxLength` 6; must match `/^\d{6}$/`; challenge must not have expired | |

- **Countdown text:** "Expires in m:ss". When expired: "Code expired. Cancel and try again to request a new code."
- **Buttons:**
  - **Cancel** → `onCancel`.
  - **Verify** (shows "Verifying...") → POST `/auth/two-step/verify` (or `/settings/security/two-step/verify` in activation mode) with `{challengeId, code}`. Disabled while busy, after expiry, or if the code is not 6 digits.
- **Feedback:** inline red alert with the server message, or "Verification failed. Try again."
- **Notes:** The challenge is validated with a zod schema: `challengeId` is a uuid and `expiresIn` is at most 300 s. ⚠️ There is no resend button; the user must cancel and sign in again.

##### Signup wizard — `pages/Signup.tsx:342` + `hooks/useSignupWizard.ts:268`
- **Type:** five-step wizard on an inline page.
- **Header:** "Step N/5" with a progress bar.
- **Step titles:** Create your account / Company details / Contact information / Choose your plan / Verify your phone.
- **Gating:** **Continue** marks the step's fields as touched and only advances when `stepValid[step]` is true. The buttons are never disabled; errors appear inline after blur or after clicking Continue.

**Step 1 — User Info**

| Field label | Input type | Required | Validation and error text | Placeholder |
|---|---|---|---|---|
| Full name | text | yes | at least 2 words → "Enter your first and last name." | Alex Morgan |
| Work email | email | yes | `/^[^\s@]+@[^\s@]+\.[^\s@]+$/` → "Enter a valid work email address." | alex@company.com |
| Password | password with show/hide | yes | length ≥ 6 → "Password must be at least 6 characters." Hint: "At least 6 characters. Both passwords must match." | Minimum 6 characters |
| Confirm password | password with show/hide | yes | non-empty and equal → "Passwords must match." | Re-enter password |

**Step 2 — Company**

| Field label | Input type | Required | Validation and error text | Options / default |
|---|---|---|---|---|
| Company name | text | yes | trimmed length ≥ 2 → "Company name is required." | placeholder Acme Roofing |
| (company type) | 4 choice cards | yes | — | Individual / Startup / SME / Enterprise; default **startup** |

**Step 3 — Contact**

| Field label | Input type | Required | Validation and error text | Options / default |
|---|---|---|---|---|
| Country | select | yes | "Choose your country." | 19 countries; default comes from `navigator.language`, falling back to US |
| Phone number ({dial code}) | text | yes | at least 8 digits after the dial code is prefixed → "Enter a valid phone number." | placeholder 555 010 2200 |
| Send verification code by | Text message / WhatsApp buttons | — | — | Only shown when `VITE_SIGNUP_WHATSAPP_ENABLED`; default sms |

**Step 4 — Plan**

| Field label | Input type | Required | Validation and error text | Options / default |
|---|---|---|---|---|
| (plan) | 3 cards | yes | — | Starter $149 / Professional $249 / Enterprise $399 per month; default **standard** (Professional) |
| "Start my 14-day free trial of {plan}" | checkbox | yes (`requireTrialChoice=true`) | "Choose the free trial to continue." | unchecked |

**Step 5 — Verify**
- **OTP:** `OtpInput`, 6 digits. It is sent automatically when the step loads (`sendSignupOtp`).
- **Note text:** "Sent by {text message/WhatsApp} to {dest}. Expires mm:ss." or "A verification code has not been sent. Check your phone number or try again."
- **Buttons:**
  - **Resend code** / **Try sending again** (shows "Sending code...").
  - **Back**.
  - **Verify & Create** (shows "Creating...") → `verifySignupOtp`, then `signup({name, email, password, companyName, companyType, phone, country, plan})`, then navigates to `/onboarding`. Disabled until the OTP has been sent and 6 digits are entered.
- **Feedback:**
  - OTP sent: "SMS OTP sent" / "WhatsApp OTP sent" — "We sent a 6-digit code to {dest}." or "Dev OTP: {code}".
  - OTP send failed: "Could not send OTP".
  - Success: "Welcome to Zodo CRM" / "Your workspace is ready. Let's finish your onboarding."
  - Error: "Signup failed".
  - Inline: "Debug OTP: {code}".
- **Notes:**
  - ⚠️ The signup password rule (≥ 6, no complexity) is weaker than the reset-password rule (≥ 8 with upper, lower, digit and special) and ignores the workspace "Password minimum length" setting.
  - ⚠️ OTP expiry is not part of `stepValid[5]`, so an expired code can still be submitted.
  - ⚠️ The debug OTP is shown in a toast and on the page whenever the backend returns `debugCode`.
  - Changing email, phone or country clears the OTP challenge.
  - The "Sign in" links point to `/sign-in.html`.

##### OtpInput — `components/signup/OtpInput.tsx:30`
- **Type:** six single-character inputs, `inputMode` numeric, aria-label "Digit N".
- **Behaviour:** non-digits are stripped; paste fills all boxes; arrow keys move between boxes; it focuses the first empty box on mount.
- **Notes:** ⚠️ Backspace on a middle box does `arr.join("").trimEnd()`. The emptied position collapses, so later digits shift left (for example, deleting box 3 of "123456" gives "12456").

##### Forgot password — `pages/AuthRecovery.tsx:33`
- **Fields:**

| Field label | Input type | Required | Validation | Options / default |
|---|---|---|---|---|
| Email address | email | `required` | HTML5 email check; trimmed and lowercased | |

- **Button:** **Send reset link** (shows "Sending...") → `requestPasswordReset`. Disabled while loading or when the email is empty.
- **Success view:** "Check your email" — "If a ZODO account exists for {email}, a one-time reset link is on its way. It expires in 60 minutes." with a "Return to login" link.
- **Error:** "We could not start password recovery. Please try again." (or the server message).

##### Reset password — `pages/AuthRecovery.tsx:53`
- **Fields:**

| Field label | Input type | Required | Validation | Options / default |
|---|---|---|---|---|
| New password | password with Show/Hide | `required` | ≥ 8 characters, a-z, A-Z, a digit, and a special character from ``!@#$%^&*(),.?":{}\|<>`` | |
| Confirm password | password | `required` | must equal New password | |

- **Button:** **Update password** (shows "Updating...") → `resetPassword(token, password)`, then navigates to `/login?passwordReset=success`.
- **Errors (exact):**
  - "This reset link is missing its secure token."
  - "Use at least 8 characters with uppercase, lowercase, a number, and a special character."
  - "The passwords do not match."
  - "This reset link is invalid or expired."
- **Notes:** ⚠️ Common symbols such as `-`, `_`, `+`, `=` and `/` do not count as special characters. The rules are only shown after a failed submit.

---

#### 10.4.4 Onboarding (`pages/Onboarding.tsx`)

- **Type:** wizard.
- **Steps:** brand → services → workflow → invoice → team → templates (not on the basic plan) → complete.
- **Gating:** `getStepError` (`:401`). Continue is disabled whenever the step has an error, except on the team step.
- **Final save:** On the second-to-last step the button reads **Finish Setup** and calls `completeTenantOnboarding(sanitizePayload)`.
  - Success: "Workspace ready" / "Your CRM is configured and ready to go."
  - Error: "Could not finish onboarding".
- **Load error:** "Unable to load onboarding" / "Please refresh and try again."
- **Footer:** **Back** (disabled on step 0), the pill "{n} features will launch with this workspace", and **Continue** / **Finish Setup** / "Finalizing".
- **Notes:**
  - ⚠️ Because Continue is disabled while an error exists, `showValidation` is never set on those steps. The inline error (`:1921`) never appears, and users get a disabled button with no reason.
  - ⚠️ The header buttons for tenant name and country flag (`:791`, `:795`) have no `onClick`.
  - ⚠️ The **X** button navigates to `/dashboard` without saving.

##### Step "Company Identity" (brand) — `:853`

| Field label | Input type | Required | Validation | Placeholder |
|---|---|---|---|---|
| Company logo ("Upload logo" button) | file | no | ≤ 2 MB; png, jpeg, webp, svg | |
| Company Name * | text | **yes** | non-empty → "Company name is required." | Company name |
| Website / Domain | text | no | none | Your website or domain |
| Company Email | text | no | if provided, must be an email → "Enter a valid company email." | Your business email address |
| Company Phone | text | no | none | Your business phone number |
| GST/HST Number | text | no | none | Your registered GST/HST number |
| Business Address | AddressAutocompleteInput | no | none | Street, city, province/state, postal code |

- **Logo feedback:** "Logo uploaded" / "Your company logo is ready for invoices and estimates." or "Upload failed" / "Please upload a logo image smaller than 2MB." There is no confirm step, unlike Settings.

##### Step "Roofing Profile" (services) — `:957`

| Field label | Input type | Required | Validation | Options / default |
|---|---|---|---|---|
| Services | checkboxes | yes | at least 1 → "Select at least one roofing service." | Roof replacement, Roof repair, Roof inspection, Insurance claims, Maintenance, Gutters |
| Service Area * | text | yes | non-empty → "Enter your primary service area." | placeholder "Surrey, BC + 50km" |
| Primary Roof Material | text | no | — | placeholder "Asphalt shingles" |
| Standard Job Time | number, min 1, max 30 | no | not enforced; 0 or empty becomes 5 | default 5 |

- ⚠️ `emergencyJobs` is part of the payload but has no control anywhere.

##### Step "Workflow Builder" — `:1075`

| Field label | Input type | Required | Validation | Options / default |
|---|---|---|---|---|
| Module cards | toggle buttons | at least 1 | "Select at least one module to continue." | Modules allowed for the plan; all on by default |
| Won lead creates client | Switch | — | — | on |
| Converted client creates job | Switch | — | — | on |
| Flag skipped inspections | Switch | — | — | on |
| Currency | Select | yes | "Currency, timezone, and date format are required." | USD, CAD, GBP, EUR, AUD, INR, JPY, CNY; default USD |
| Timezone | `OnboardingTimezoneSelect` (native select) | yes | same message | `Intl.supportedValuesOf` list; default UTC |
| Date Format | Select | yes | same message | MM/DD/YYYY (default), DD/MM/YYYY, YYYY-MM-DD |

##### Step "Estimate & Invoice Defaults" — `:1176` + `components/onboarding/OnboardingTaxSettings.tsx:8`

| Field label | Input type | Required | Validation | Options / default |
|---|---|---|---|---|
| Invoice Prefix | text | yes | non-empty → "Invoice prefix is required." | INV- |
| Payment Terms Days | number 0–120 | yes | whole number 0–120 → "Payment terms must be a whole number from 0 to 120 days." | 14 |
| Default Deposit % | number 0–100 | — | 0–100 → "Deposit and tax percentages must be from 0 to 100." | 30 |
| Tax Country | select | no | — | "Not selected" plus 19 countries |
| Province / Territory or State / Region | select (Canada) or text (`maxLength` 100) | no | — | |
| GST % (or "Primary tax %") | `OnboardingNumberInput` 0–100 | — | 0–100 | |
| PST %, QST %, RST % or "Regional tax %" | `OnboardingNumberInput` | — | 0–100 | |
| HST % | `OnboardingNumberInput` | — | HST > 0 zeroes GST and PST; error "HST cannot be combined with GST or enabled PST." | Canada or legacy only |
| "Enable {PST} on new invoices by default" | Switch | — | disabled when HST > 0 | on |

- **Helper text:** "Default deposit is the percentage requested upfront…". For Canada there is a "CRA reference" link.

##### Step "Team Setup" — `:1403`

| Field label | Input type | Required | Validation | Options / default |
|---|---|---|---|---|
| Teammate Email (one per row) | text | no | if not empty, must be an email → inline "Enter a valid email address." and step error "Please fix invalid teammate email addresses." | placeholder name@company.com |
| Role | Select | — | — | Admin / Manager / Employee; first row defaults to manager, added rows to employee |

- **Buttons:** **Remove** (clears the row if it is the only one), **Add another**, **Skip for now** (resets invites and advances).

##### Step "Job Templates" (not on basic) — `:1754`

| Field label | Input type | Required | Validation | Options / default |
|---|---|---|---|---|
| Template Name | text | conditional | at least one template must have a name and at least one task → "Keep at least one job template or add one task to continue." | |
| Job Type | Select | — | — | REPLACEMENT, REPAIR, INSPECTION, MAINTENANCE, INSURANCE CLAIM, OTHER |
| Days | `OnboardingNumberInput` 1–30 | — | browser validity only; an invalid draft is not committed | |
| Crew | `OnboardingNumberInput` 1–20 | — | same | |
| Task title / Days after job start (0–30) / Estimated minutes (0–1440) | text / number / number | — | — | |

- **Buttons:** trash icon (no aria-label), **Add task**, **Remove**, **Add job template** (adds "New Roofing Job Template").
- ⚠️ Tasks with an empty title are allowed.

##### Step "Workspace Ready" (complete) — `:1861`
- **Stats:** Modules, Features, Invitations sent, Metrics.
- **Alert:** "Some invitations need attention" listing each `email: message`.
- **Button:** **Go to Dashboard**.
- ⚠️ "Metrics" counts `analyticsSettings` from a legacy step that is no longer reachable.

---

#### 10.4.5 Profile edit — `pages/Profile.tsx:741` → `components/employees/AddEmployeeDialog.tsx:362`

- **Type:** Dialog with tabs, run as a wizard.
- **Title:** "Edit Employee". **Description:** "Update employee details."
- **Triggers:** the **Edit Profile** button (`:509`) and the per-card Edit buttons (`:570`, `:596`, `:619`).
- **Tabs in edit mode:** Basic Info → Employment → Address → Emergency. The Crew Portal tab is hidden in edit mode.
- **Gating:** **Next** runs `validateStep` against the zod schema (`:68`).
- **Fields:**

| Tab | Field label | Input type | Required | Validation (zod) | Placeholder |
|---|---|---|---|---|---|
| Basic | Photo | file | — | ≤ 2 MB; POST `/employees/:id/avatar`. Errors: "Save the employee first before uploading a photo." / "Please upload an employee photo smaller than 2MB." | |
| Basic | First Name | text | yes | ≥ 2 characters "First name must be at least 2 characters"; letters only ("First name can only contain letters, spaces, apostrophes, periods, and hyphens.") | Mike |
| Basic | Last Name | text | yes | same rules for last name | Thompson |
| Basic | Email | text | yes | "Enter a valid email address." | mike.foreman@roofingteam.ca |
| Basic | Phone | text | yes | Canadian NANP → "Enter a valid Canadian phone number." | +1 (555) 123-4567 |
| Basic | Skills (comma separated) | textarea | no | — | |
| Employment | Position | text | yes | ≥ 2 characters "Position is required" | Roofing Crew Lead |
| Employment | Department | Select | yes | "Department is required" | |
| Employment | Employment Type | Select | yes | Full Time / Part Time / Contract / Intern | |
| Employment | Status | Select | yes | Active / Probation / On Leave / Inactive | |
| Employment | Join Date | date | yes | "Join date is required" | |
| Employment | Annual Salary | number | yes | "Salary is required" | 75000 |
| Address | Street Address / City / State / ZIP Code / Country | text | no | ZIP must be a Canadian postal code: "Enter a valid Canadian postal code (e.g. A1A 1A1)." | 123 Main Street / San Francisco / CA / 94105 / USA |
| Emergency | Contact Name / Relationship / Phone Number | text | no | name letters only; phone Canadian | Jane Doe / Spouse, Parent, Sibling... / +1 (555) 987-6543 |

- **Buttons:**
  - **Cancel**, **Previous**, **Next**.
  - **Update Employee** → `handleEditProfile` → `updateMyEmployeeProfile` (PUT `/employees/me`).
- **Feedback:** Sonner `toast.success('Profile updated successfully')` / `toast.error('Failed to update your profile')`.
- **Notes:**
  - ⚠️ The placeholders are US-style ("94105", "San Francisco", "CA", "USA", "+1 (555)…"), but validation demands a Canadian postal code and phone number. Typing the placeholder format fails.
  - ⚠️ A self-service profile edit requires and sends Salary, Status, Employment Type and Department to `/employees/me`. Whether employees can change these depends entirely on the backend.

---

#### 10.4.6 Estimators

##### Roof Estimator wizard — `pages/RoofEstimatorWizard.tsx`
- **Type:** seven-section wizard.
- **Section validation:** `getSectionValidation` (`:780`).
- **Next behaviour:** **Next** is never disabled except while saving. When the section is invalid it shows the toast "Section Incomplete" with the reason, and the same reason appears inline in the footer.
- **Jumping ahead:** clicking a later section shows "Complete This Section First".
- **Required markers:** `Field` has none.

| Section | Fields (label: type, constraint) | Gate message(s) |
|---|---|---|
| 1 Client / Lead Information `:2199` | Estimate For: buttons Client / Lead / Manual. Filter {Client/Lead}s: text ("Type a … name or email to filter…"). Select {Client/Lead}: select, plus a **Clear** button. Client / Contact Name: text ("Full name"). Company: text. Email: email. Phone: tel. | "Select a client from the dropdown or switch to manual entry." / "Select a lead from the dropdown or switch to manual entry." / "Enter the client or contact name to continue." / "Enter a valid client email address to continue." |
| 2 Address & Roof Measurement `:2373` | Property Address: AddressAutocompleteInput ("Start typing an address…"); selecting an address triggers EagleView. Roof Area (sq ft): number. Pitch: select ("Select pitch", 3/12–12/12). Roof Type: select (gable, hip, flat, mansard, gambrel, shed). Stories: 1–5. Layers: 1–5. Waste %: number. Tear-off Required?: checkbox "Yes, existing roof needs to be removed". | "Select the property address first." / the EagleView error, or "Load valid EagleView roof area and pitch before continuing." |
| 3 Material Pricing `:2515` | Shingle Type: text ("e.g. Architectural Shingles"). Qty and Unit Price for Shingles (per sq), Underlayment, Ice & Water Shield, Ridge Cap, Starter Strip, Flashing, Vents, Nails & Accessories. Other Materials: **Add Material**, then Name ("e.g. Drip Edge") / Qty / Unit Price, with Remove. | "Enter the shingle type to continue." |
| 4 Labor Inputs `:2677` | Cost Per Square (optional). Number of Laborers. Days Required. Rate per Worker / Day. | each must be > 0: "Number of laborers must be greater than 0." / "Days required must be greater than 0." / "Rate per worker / day must be greater than 0." |
| 5 Equipment & Extra Costs `:2718` | Dumpster, Permit, Delivery Fee, Equipment Rental, Disposal Fee ($ numbers). | none |
| 6 Profit & Overhead `:2756` | Overhead %, Profit Margin %, Tax %. | each 0–100: "Overhead must be between 0% and 100%." (and the same for Profit margin and Tax) |
| 7 Estimate Summary `:2816` | Notes: textarea ("Add internal notes or customer-facing estimate notes"). Wallet "Balance: $x ✔/✖". | "Load valid EagleView roof area and pitch before generating the estimate." |

- **Buttons:**
  - **Previous**.
  - **Next**.
  - **Generate Estimate** (shows "Processing...") → `handleComplete` (`:1055`). Disabled unless the EagleView data is valid and nothing is saving or loading. It runs these steps:
    1. `checkBalance(20)`
    2. `saveEstimate` / `updateEstimate`
    3. `chargeEstimate`
    4. build PDFs and upload them
    5. `updateEstimate(status completed)`
    6. `sendQuoteEmail`
    7. navigate to `/roof-estimator`
- **Feedback:**
  - "Wallet Charge Confirmed"
  - "📁 PDFs Saved" or "PDF Upload Not Confirmed"
  - "📧 Quote Sent" or "Quote Email Not Sent"
  - "Estimate Completed" / "Estimate Report and {quote#} are ready."
  - "Estimate Not Completed" (destructive)
  - "EagleView Data Required"
  - Insufficient funds: "Insufficient wallet balance: … Wallet top-ups require configured and verified payment processing. No funds are added here."
- **Notes:**
  - ⚠️ Generate charges the $20 wallet and **automatically emails the quote to the client** with no confirmation dialog. It attempts the email even when there is no client email.
  - ⚠️ Roof Area and Pitch stay editable after EagleView loads, but `measurementSource` stays "eagleview", so manually edited numbers still count as "valid EagleView" data.
  - ⚠️ `NumberInput` turns 0 into an empty display (`value || ""`) and has no min or max.

##### Construction Estimator — `pages/ConstructionEstimator.tsx`
- **Type:** eight-step wizard.
- **Gating:** none. **Next** always advances and the step pills (`:435`) jump to any step. There is no validation anywhere.
- **Fields by step:**
  - **0 Property Address** `:454`: Search Address (custom suggestion list, "Start typing an address..."), City, Postal Code, Country, and a satellite preview.
  - **1 Measurements** `:487`: Roof Area (sq ft), Pitch ("e.g. 6/12"), Ridge, Valley, Hip, Eave, Rake (ft), Facets.
  - **2 Project Details** `:505`:
    - Project Name ("e.g. Smith Residence Roof Replacement")
    - Project Type: RESIDENTIAL, COMMERCIAL, ROOFING, RENOVATION, NEW_CONSTRUCTION, REPAIR
    - Currency: CAD, USD, INR
    - Start Date, End Date
    - Payment Terms: Due on receipt, Net 15, Net 30, Net 45, Net 60, 50% upfront, Progress billing
  - **3 Materials** `:538` (**Add Material**): Name, Category, Qty, Unit (KG, M, PCS, SQFT, BAG, TON, LF, ROLL, BOX, BUNDLE, GAL, SHEET), Rate/Unit, Supplier.
  - **4 Labour** `:573` (**Add Labour**): Type (MASON … GENERAL), Workers, Days, Rate/Day, OT Hrs, OT Rate.
  - **5 Equipment / Tools** `:612`: Equipment, Mode (RENTAL / PURCHASE), Units, Days, Cost/Day.
  - **6 Transport / Logistics** `:644`: Type ("e.g. Truck, Crane"), Distance (km), Trips, Cost/Trip.
  - **7 Cost Summary** `:669`: Tax %, Overhead %, Profit %, Wastage %, Miscellaneous Cost, Safety Equipment Cost, Contingency Budget, Notes for Client.
- **Buttons:**
  - Header: **Back**, **PDF** (disabled until saved), **Save**.
  - Footer: **Previous**, **Next**, **Save Estimate** → `createEstimate` / `updateEstimate` (`:227`).
- **Feedback:** "Saved" / "Estimate saved ({grand total})". Error: "Error" / "Save failed".
- **Notes:**
  - ⚠️ **None of the measurement fields are sent to the API.** The save body (`:230-245`) has no mRoofArea, mPitch, ridge, valley, etc. They only appear in the printed PDF and are lost after reload.
  - ⚠️ Rows with an empty name are silently dropped when saving.
  - ⚠️ End date can be before start date. Negative numbers are allowed.
  - ⚠️ "New Estimate" (`:359`) does not reset the previous form state.

##### EstimateModule — "Proposal Form & PDF" — `components/EstimateModule.tsx:1905`
- **Type:** inline panel form.
- **Fields:**

| Field label | Input type | Required | Validation | Default |
|---|---|---|---|---|
| Estimate Notes | textarea | no | — | "Optional contractor notes..." |
| Recipient Type | Select | — | — | Client / Lead |
| Client or Lead | Select | effectively | either this or the name field is needed: "Recipient required" / "Select a client/lead (or set recipient name) before continuing." | "No client selected" / "No lead selected" |
| Proposal # | text | no | blank becomes auto-generated | auto |
| Valid Until | date | no | none | today + 15 days |
| Proposal Title | text | no | blank becomes the default | "Roof Replacement Proposal" |
| Issue Date | date | no | none | today |
| Your Company Name | text | no | blank becomes "Zodo Roofing" | workspace branding name |
| Client Name or Lead Name | text | (see above) | | filled from the selected record |
| Client Company | text | no | | |
| Client Email | email | no | **none** | |
| Client Phone | text | no | none | |
| Scope of Work | textarea | no | | Default text: "Install full roofing system based on measured roof area…" |
| Terms & Conditions | textarea | no | | Default text: "Estimate is valid for the period shown above…" |

- **Buttons:**
  - **Create and Save** → `buildRoofProposalPdf`, then `saveEstimate`.
  - **Download** → `saveEstimate`, then build the PDF, then download it.
  - Both are disabled when there is no draft or another action is running.
- **Feedback:**
  - "Missing estimate data" / "Load satellite and adjust the polygon before creating the proposal."
  - "Proposal created and saved" / "Estimate is now in history. Open View Details to see the PDF."
  - "Estimate created and downloaded" / "{file} was downloaded after saving to history."
  - "Create and save failed" / "Download failed".
- **Notes:**
  - ⚠️ **Download also creates a new saved estimate every time**, so repeated downloads create duplicate records.
  - ⚠️ Valid Until can be earlier than Issue Date.
  - ⚠️ Client email is not validated.
  - ⚠️ Create and Save builds the PDF and then throws the result away.

---

#### 10.4.7 Global popups

##### Global Command Palette — `components/GlobalCommandPalette.tsx:240`
- **Type:** Dialog containing a cmdk Command list.
- **Triggers:**
  - ⌘/Ctrl+K or ⌘/Ctrl+Shift+P (`App.tsx:569-578`)
  - WorkspaceCommandBar `onOpenSearch`
  - the Sidebar "Open applications" button (`Sidebar.tsx:1060`), which fires a synthetic Ctrl+K
- **Search:** placeholder "Search pages, actions, and shortcuts...". It only fuzzy-matches the static labels and keywords below. **It does not search any CRM records.**
- **Empty state:** "No matching pages or actions found."
- **Navigate group:**

| Command | Route |
|---|---|
| Go to Dashboard | /dashboard |
| Go to Leads | /leads |
| Go to Client List | /client-list |
| Go to Jobs | /projects |
| Go to Calendar | /calendar |
| Go to Tasks | /tasks |
| Go to Invoices | /invoice |
| Go to Quotes | /quotes |
| Go to Zodo Mail | /letterbox |
| Go to Chats | /chats |
| Go to Settings | /settings |
| Go to AI Roof Estimator | /roof-estimator |

- **Actions group:**

| Command | Shortcut | Effect |
|---|---|---|
| Create New Item | ⌘N | `handleCreateShortcut` |
| Export Current Data | ⌘⇧E | clicks the export control on the current page |
| Import Data | ⌘⇧I | clicks the import control on the current page |
| Open Help Center | ⌘/ | navigates to /help |
| Open AI Assistant | ⌘⇧A | opens the AI panel |
| Toggle Sidebar | ⌘B | toggles the sidebar |

- **Other shortcut:** ⌘S triggers save.
- **Shortcut feedback toasts (`App.tsx`):**
  - "Access denied" / "You no longer have permission to create records from this screen."
  - "Choose what to create" / "Pick a create action from the command palette."
  - "No form to save" / "Open a form or editor first, then press Command+S again."
  - "No export action found" / "This screen does not have a visible export action right now."
  - "No import action found" / "This screen does not have a visible import action right now."
- **Notes:**
  - ⚠️ The "Choose what to create" toast tells users to pick a create action from the palette, but the palette only has "Create New Item", which runs the same handler again.
  - ⚠️ The Navigate items ignore the `/demo` prefix and feature/permission gating.

##### Ask Zodo AI panel — `components/ai/AiCopilotPanel.tsx:236`, launched by `GlobalAiFloatingButton.tsx:140`
- **Type:** global overlay. A slide-in side panel with a click-to-close backdrop. It is not a Radix dialog.
- **Triggers:**
  - The floating button (aria-label "Open Zodo AI assistant"; hover label "Ask Zodo AI"; pulses for 8 s).
  - The `APP_SHORTCUT_EVENTS.openAi` event (⌘⇧A or the palette).
  - The button is hidden on public, auth, onboarding and `/demo` routes, and whenever a `[data-inline-ai-launcher]` is visible. The panel closes on route change and on Escape (global handler).
- **Header:** "Ask Zodo AI" with a context badge (`copilotCtx.label`).
- **Welcome text:** "AI Business Intelligence" / "{Label} Intelligence".
- **Input:** text field. Placeholder "Ask about your CRM data..." or "Ask about this {module}...". Disabled while waiting. No `maxLength`.
- **Send button:** disabled when the input is empty or a reply is pending.
- **API:** `askCopilot(message, {module, entityId, page})` → POST `/copilot/ask`.
- **Quick prompts by module:**

| Module | Prompts |
|---|---|
| dashboard | Business Overview, Revenue Trends, Pipeline Summary, What to Focus On |
| leads | Pipeline Health, Lead Analysis, Stalled Leads, Conversion Tips |
| clients | Client Intelligence, Client Portfolio, Retention Risk, Growth Opportunities |
| projects | Project Status, At-Risk Projects, Task Overdue, Resource Check |
| tasks | Task Summary, Overdue Tasks, Prioritize Today, Team Workload |
| finance | Financial Overview, Revenue Forecast, Outstanding Balance, Expense Trends |
| bookings | Booking Status, Pending Bookings, Today's Schedule |
| general | Business Snapshot, Pipeline Summary, Revenue Analysis, Team Performance, KPI Report |

- **In each reply:** up to 3 clickable follow-ups ("→ …", sent as a new question) and up to 3 `suggestedActions` chips (display only).
- **Loading text:** "Analyzing {module|CRM} data...".
- **Errors:** "You don't have permission to use the AI Copilot. Contact your administrator." (403) or "Something went wrong while analyzing your data. Please try again." with a **Try again** button.
- **Notes:**
  - ⚠️ The close (X) button has no aria-label.
  - ⚠️ The suggested-action chips are not clickable.
  - ⚠️ **Try again** re-sends the question, so the user's message appears twice.
  - ⚠️ No conversation history is sent to the API.

##### Guidance: "Your workspace is ready" — `features/guidance/GuidanceRoot.tsx:192`
- **Type:** Dialog.
- **Trigger:** `progress.welcome === "pending"`, set after onboarding by `offerGuidanceAfterSetup`.
- **Description:** "Get hands-on guidance at your own pace. You can return to Product Tour from Help at any time."
- **Buttons:** **Start Guided Tour** (opens the catalog) / **Explore on My Own** (dismisses it).

##### Guidance: "Product Tour" catalog — `:195`
- **Type:** Dialog.
- **Triggers:** the `GUIDANCE_OPEN` event, or the Sidebar "Product Tour" button (`Sidebar.tsx:1332`).
- **Description:** "Choose a workflow. Only modules available to your role and plan are shown. You stay in control of every real action."
- **Tours:** Getting Started, Sales CRM, Job Management, Finance, Roofing Tools, Team Administration. Each has a **Start** / **Resume** / **Review again** button and a **Restart** button.
- **Footer:** **Show onboarding checklist** → `/help`.

##### Guidance: coach mark card — `:204`
- **Type:** global overlay. Floating, docked in the page flow, or injected into an open dialog.
- **Header:** "{Tour} · Step n of N". The close button is labelled "Close tour and save progress".
- **Status lines:**
  - "Step completed successfully."
  - "Waiting for the operation to finish..."
  - "The operation failed. Correct the form or retry the action. This step has not been completed."
  - "This control is not visible yet…"
  - "Waiting for a successful save, or choose Preview."
  - "Open the highlighted control to continue."
  - "Review the highlighted area, then continue."
- **Safety line:** "Demo only. No production data is changed." or "Real workspace. Preview or skip if you do not intend to save a change."
- **Buttons:**
  - Preview / Hide preview
  - Find control / retry
  - Minimize / Continue guidance
  - **Previous**
  - **Next** / **Finish** (disabled until the step is ready)
  - Skip step
  - Skip tour
- Escape pauses the tour.

##### Guidance: Workspace checklist — `:185`
- **Type:** section placed in `[data-guidance="checklist-slot"]`.
- **Content:** "Workspace checklist {x of y}". Items: Capture a lead, Save a follow-up task, Convert a qualified lead, Move a work card, Create an estimate.
- **Dismiss button:** aria-label "Dismiss onboarding checklist".

##### Guidance: "Walkthrough finished" — `:224`
- **Type:** Dialog.
- **Description:** "Completed actions are saved separately from previews and skipped steps. You can revisit any workflow from Product Tour."
- **Buttons:** **Choose another tour** / **Back to my workspace** / (demo only) **Explore options for your team** → `/demo/complete`.

##### SessionTakeoverGuard — `components/SessionTakeoverGuard.tsx:106`, `:120`
- **Type:** two global overlays.
- **(a) "Session check required"**
  - Full-screen `role="alertdialog"`.
  - Trigger: the monitor locks the session (offline or unverified).
  - Text: "Waiting for a secure connection to verify your session."
  - Button: **Sign out**.
- **(b) "Another device signed in"**
  - A plain div with a backdrop.
  - Trigger: the server status includes `warning` and `logoutAt`.
  - Text: "Your account was just used on another device. This device will be logged out automatically in {n}s." and "To keep one account on one device only, the newer login is being kept active."
  - Button: **Log out now** → `clearAuthSession()` and redirect to `/login`.
- **Notes:** ⚠️ Overlay (b) has no `role="dialog"` or `aria-modal` and does not trap focus. ⚠️ There is no "Keep me signed in" option.

##### TutorialDialog — `components/help/TutorialDialog.tsx:54`
- **Type:** Dialog with 4 steps.
- **Trigger:** HelpCenter video cards (`showVideoModal`).
- **Description:** "Step-by-step guide" with "Step n of 4" and a progress bar.
- **Guides:**
  - vid1 Getting Started with ZODO CRM
  - vid2 Mastering Pipeline Management
  - vid3 Using the AI Assistant
  - vid4 Professional Invoicing
  - vid5 Employee Management
  - vid6 Reports & Analytics
- **Buttons:** **Previous**, **Next**, and on the last step **Open module** (a Link to the guide's route, with the `/demo` prefix when on a `/demo/` path).

##### Demo experience chooser — `features/demo/DemoWorkspace.tsx:81`
- **Type:** Dialog.
- **Trigger:** opens on `/demo` when no experience is selected.
- **Title:** "Choose your demo experience".
- **Description:** "Explore a ready-made workspace with sample leads, jobs, invoices, messages, and AI roofing tools. No signup required."
- **Cards:** Sales CRM, Job Management, Finance, Roofing / AI Tools (**Recommended**), Admin & Team → `selectExperience(id)`.
- **Closing:** closing the dialog stores "roofing-ai" as the choice.

##### Notification bell — `components/NotificationBell.tsx:231`
- **Type:** Popover (custom; closes on outside click or Escape).
- **Trigger:** bell button (aria-label "Open notifications"). The badge shows the unread count, capped at "99+".
- **Content:** "Notifications" header with a sound toggle ("Turn notification sound on/off") and **Mark all as read** (disabled when nothing is unread).
- **Items:** clicking one calls `markRead`, then opens the target. External targets open in a new tab.
- **Footer:** **View all notifications** → `/notifications`.
- **Empty and loading states:** "No notifications yet" / "You're all caught up.", and "Loading notifications...".
- **Feedback:** "Could not mark notification as read". "Could not update notifications" / "Please try again in a moment."
- **Notes:** ⚠️ It navigates without the `/demo` prefix. ⚠️ It opens any `https://` URL supplied by the server.

##### SettingsDropdown — `components/SettingsDropdown.tsx:99`
- **Type:** DropdownMenu.
- ⚠️ **It is not imported anywhere (dead code).**
- **Items:**
  - Profile
  - Notifications
  - Theme (no handler)
  - General Settings, Company Profile, Billing & Plans, Email Settings, Security, Integrations (→ `/settings/integrations/whatsapp`)
  - Help & Support (no handler)
  - Keyboard Shortcuts "⌘K" (no handler)
  - Log out → `logout()`

##### Sidebar user menu — `components/Sidebar.tsx:1484`
- **Type:** custom popover (an animated div above the user button).
- **Trigger:** the avatar, name and email button.
- **Content:** "Signed in as {email}".
- **Items:**
  - **My Profile** → `/profile` (`/demo/settings` in demo)
  - **Settings** → `/settings`
  - **Help & Support** → `/help`
  - **Logout** → `logout()`, which revokes the session with POST `/auth/logout` and clears local auth. There is no confirm.
- **Notes:** ⚠️ No outside-click or Escape close, and no `aria-expanded` or menu roles.

##### Sidebar app launcher — `Sidebar.tsx:1060`
- **Button:** aria-label "Open applications". It just opens the Command Palette via a synthetic Ctrl+K.

---

#### 10.4.8 Help Center, public site and landing pages

##### Help Center feedback — `pages/HelpCenter.tsx:755`
- **Type:** inline banner form.
- **Heading:** "Was this helpful? 👋" — "Your feedback helps us improve the Help Center".
- **Fields:**

| Field label | Input type | Required | Validation | Options / default |
|---|---|---|---|---|
| Rating | 2 buttons | yes | "Please rate first" / "Click thumbs up or thumbs down before submitting." | "Yes, helpful" / "Not really" |
| (improvement text) | textarea, shown after rating | no | none | placeholder "Tell us how we can improve (optional)..." |

- **Button:** **Submit Feedback** → navigates to `/support/tickets?contact=feedback&feedback=<text>`. `Support.tsx:454` then prefills a ticket with subject "Help Center feedback". Nothing is sent to an API directly.
- **Notes:** ⚠️ The free text goes into the URL query string (browser history and logs). ⚠️ The rating toast has no variant.

##### AI Estimator page address form — `pages/AIEstimatorPage.tsx:104`
- **Fields:** Property address (Input, placeholder "Enter property address"). Prefilled from `?address=`.
- **Button:** **Generate Estimate** → only updates the preview address.
- **Other control:** a "Monthly estimate opportunities" range slider (10–120, step 5).
- **Notes:** ⚠️ No estimate is generated. The figures shown (2,860 sq ft, 7/12, Gable) are fixed mock values for any address.

##### LeadCaptureForm — `components/site/LeadCaptureForm.tsx:111`
- **Used in:** `AIEstimatorPage.tsx:314` and `ContactPage.tsx:126`.
- **AI Estimator instance:** title "Request an address-based estimate walkthrough", submit label "Request Estimate", `requestType` estimate, address shown, revenue hidden, message label "Project notes".
- **Type:** inline form using native HTML5 validation.
- **Fields:**

| Field label | Input type | Required | Validation | Options / default |
|---|---|---|---|---|
| Full name | text | `required` | none beyond required | "Your name" |
| Company | text | `required` | | "Roofing company" |
| Work email | email | `required` | HTML5 email | "name@company.com" |
| Phone | text | `required` | none | "(555) 123-4567" |
| Team size | select | — | — | 1-5 people (default), 6-15 people, 16-30 people, 31+ people |
| Revenue volume (if `showRevenue`) | select | — | — | Under $1M (default), $1M-$5M, $5M-$15M, $15M+ |
| Property address (if `showAddress`) | text | `required` | | "123 Main Street, Dallas, TX" |
| {messageLabel} (default "What would you like to improve first?") | textarea | `required` | | |

- **Button:** {submitLabel} (shows "Continuing...").
  - Writes the payload to `sessionStorage['zodo-public-site-draft']`.
  - Shows Sonner `toast.success("Details saved. Continue in ZODO to finish.")`.
  - Navigates to `/signup?intent=…&address=…`.
- **Notes:**
  - ⚠️ **Nothing is sent to a backend**, and **nothing reads `zodo-public-site-draft`**. The lead data is lost, and "Details saved" is misleading.
  - ⚠️ The property address goes into the URL query.
  - ⚠️ The submit button is never disabled.

##### Landing "Send us a message" form — `public/landing/contact-us.html:580`
- **Type:** static HTML form, `action="#"` `method="POST"`.
- **Fields:**

| Field label | Input type | Required | Validation | Options / default |
|---|---|---|---|---|
| First Name * | text | `required` | — | John |
| Last Name * | text | `required` | — | Doe |
| Work Email * | email | `required` | HTML5 | john@company.com |
| Phone Number | tel | no | — | (416) 123-4567 |
| Company Name | text | no | — | Your Company |
| What can we help you with? * | select | `required` | — | Select an option / Sales Inquiry / Customer Support / Partnership / Other |
| Message * | textarea | `required` | the "0/500" counter is static; there is no `maxlength` | |
| "I agree to the Privacy Policy and Terms of Service." | checkbox | `required` | — | |

- **Button:** **Send Message**.
- **Notes:**
  - ⚠️ **The form does nothing.** No input has a `name`, there is no submit handler, and `action="#"` just reloads the page. No data is ever sent.
  - ⚠️ The Privacy Policy and Terms links are `href="#"`.
  - ⚠️ The character counter never updates.
  - ⚠️ The page loads `https://unpkg.com/lucide@latest` (an unpinned third-party script).

##### Landing "Chat with ZODO" modal — `public/landing/contact-dialog.js:61`
- **Type:** native `<dialog>` with `showModal()`.
- **Trigger:** any `[data-contact-dialog]` element, for example "Chat with us" (`contact-us.html:659`).
- **Close:** a × button (aria-label "Close chat").
- **Availability line:** "Checking support availability…", then "Support inbox is online. Replies appear here." or "Our team is currently away. Leave a message and return to this chat for a reply."
- **Start form fields:**

| Field label | Input type | Required | Validation | Options / default |
|---|---|---|---|---|
| Your name | text | `required` | `maxlength` 80 | |
| Email (optional) | email | no | HTML5; `maxlength` 254 | |
| How can we help? | textarea | `required` | `maxlength` 2000; must not be only whitespace ("Enter a message.") | |
| "I consent to ZODO using these details to respond. Privacy Policy" | checkbox | `required` | — | |
| `website` | hidden honeypot | — | — | |

- **Follow-up form (after the chat starts):** Message (textarea, `required`, `maxlength` 2000) → **Send message**.
- **Endpoints** (base `https://api.zodo.ca/api/v1/public/website-chat`, 15 s timeout):

| Purpose | Request |
|---|---|
| Start chat | POST `/` with `{name, email?, message, consent, website, site: roofing\|sales\|zodo, pagePath, clientMessageId}` |
| Send a message | POST `/{id}/messages` with a Bearer token |
| Poll every 3 s | GET `/availability` and GET `/{id}` |

- **Session storage:** the conversation id and token are kept under `zodo-website-conversation-v1`. The token must be 64 hex characters.
- **Feedback (status line):**
  - "Sending..."
  - "Message received. Replies will appear in this chat."
  - "Too many messages. Please wait a minute and try again." (429)
  - "Chat is unavailable. Please try again or email support@zodo.ca."
  - "This conversation is closed. You can start a new chat." with a **Start a new chat** button
  - A 404 resets the session.
- **Notes:** The API host is hard-coded, so staging and local environments also post to production. `clientMessageId` makes retries safe from duplicates.