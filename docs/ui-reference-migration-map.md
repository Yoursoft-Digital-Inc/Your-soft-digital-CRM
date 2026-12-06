# ZODO CRM UI Reference Migration Map

The attached HTML files are visual references. Production React components,
route guards, services, and mutation handlers remain the functional source of
truth. A mapped route means the page exists; it does not establish pixel-level
or interaction parity with the static reference. The status column records
implementation work, not a blanket claim that every ZIP screen is identical.

| Reference | Production route | React owner | Existing backend/service owner | Status |
| --- | --- | --- | --- | --- |
| `dashboard.html` | `/dashboard` | `pages/Index.tsx` | dashboard, projects, clients, tasks | Reference hierarchy and data-backed KPI reviewed at 1280px; priority filter verified |
| `all-leads.html` | `/leads` | `pages/Leads/AllLeads.tsx` | `features/leads` | Reference KPI, table, and analytics sections reviewed at 1280px; live values retained |
| `sales-pipeline.html` | `/leads/pipeline` | `pages/Leads/Pipeline.tsx` | `features/leads` | Reference toolbar and board reviewed at 1280px; live values retained |
| `lead-sources.html` | `/leads/sources` | `pages/LeadSources/LeadSources.tsx` | lead-source service | Reference KPI, overview, source donut, and table reviewed at 1280px |
| `client-directory.html` | `/client-list` | `pages/ClientList.tsx` | client service | Reference KPI and analytics reviewed at 1280px; CSV import/export connected |
| `client-contracts.html` | `/contacts`, client detail documents | `pages/ClientContactList.tsx`, `pages/ClientDetail.tsx` | contacts, clients, files | Reference KPI and type chart reviewed at 1280px; CSV import/export connected |
| `client-group.html` | `/clients/groups` | `pages/ClientGroups.tsx` | group service | Reference KPI and cards reviewed at 1280px; API now includes member identities and member edits persist |
| `calendar.html` | `/calendar` | `pages/Calendar.tsx` | calendar service | Reference five KPI and three-column calendar reviewed at 1440px |
| `tasks.html` | `/tasks` | `pages/Tasks.tsx` | task service | Reference KPI, quick filters, list, and overview reviewed at 1280px |
| `roofing-projects.html` | `/projects`, `/jobs` | `pages/Projects.tsx` | project service | Reference KPI and board density reviewed at 1280px |
| `kanban.html` | `/kanban` | `pages/Kanban.tsx` | project service | Reference board/card density reviewed at 1280px |
| `file-manager.html` | `/filemanager` | `pages/FileManager.tsx` | file service | Reference storage rail and active state reviewed at 1280px |
| `inspection-report.html` | `/inspections/new` | `pages/Inspections/InspectionForm.tsx` | inspection service | Reference report form, progress, summary, and save/complete actions reviewed at 1280px |
| `invoices.html` | `/invoice` | `pages/Invoice.tsx` | invoice service | Reference KPI bars and table layout reviewed at 1280px |
| `create-invoice.html` | `/invoice/create` | `components/invoices/CreateInvoice.tsx` | invoice service | Reference header and editor reviewed at 1280px |
| `create-payment.html` | `/payments` | `pages/Payments.tsx` | payment service | Reference form layout reviewed at 1280px; receipt/attachment backend unavailable |
| `all-employees.html` | `/employees` | `pages/employees/AllEmployees.tsx` | user/employee service | Reference directory and Team Overview reviewed at 1280px; production and demo route owners aligned |
| `department.html` | `/employees/departments` | `pages/employees/Departments.tsx` | user/employee service | Reference layout, status/head filters, and demo read-only state reviewed at 1280px |
| `attendance.html` | `/employees/attendance` | `pages/employees/Attendance.tsx` | user/employee service | Reference six KPI cards and admin overview reviewed at 1280px |
| `leave-request.html` | `/employees/leave-requests` | `pages/employees/LeaveRequests.tsx` | user/employee service | Reference full-width request cards reviewed at 1280px |
| `user-management.html` | `/users` | `pages/Users.tsx` | user service | Reference user management layout reviewed at 1280px; live counts retained |
| `roles&permission.html` | `/roles` | `pages/roles/RolesPage.tsx` | roles API | Reference role icons and hierarchy reviewed at 1280px |
| `sales&permission.html` | `/analytics/sales-permissions` | `pages/sales-permissions/SalesPermissionsPage.tsx` | reports, roles, employees | Dedicated KPI, chart, access, and rep view reviewed at 1280px; filters, CSV, and access navigation verified |
| `sales-performance.html` | `/reports/sales` | `pages/reports/ReportsPage.tsx` | report service | Reference three-chart layout reviewed at 1440px |
| `analytics.html` | `/analytics` | `pages/analytics/AnalyticsPage.tsx` | analytics service | Reference KPI, pipeline, and top-rep panels reviewed at 1280px; live chart is taller than sample |
| `notification.html` | `/notifications` | `pages/Notifications.tsx` | notification service | Reference right rail and preferences action reviewed at 1280px |
| `chat.html` | `/chats` | `pages/Chat.tsx` | chat/conversation service | Reference three-panel desktop layout reviewed at 1280px; first conversation opens automatically |
| `zodo-mail.html` | `/letterbox` | `pages/LetterBoxPage.tsx` | email and mailbox services | Dedicated three-panel reference UI complete; existing mobile flow preserved |
| `support.html` | `/support/*` | `pages/Support.tsx` | support ticket service | Reference FAQ-first hierarchy and tabs reviewed at 1280px |
| `help-center.html` | `/help` | `pages/HelpCenter.tsx` | help content | Reference hero/category ordering reviewed at 1280px; Product Tour remains functional |
| `my-profile.html` | `/profile` | `pages/Profile.tsx` | auth/profile service | Reference hero, contact, KPI, work, skills, and dashboard CTA reviewed; small trend illustrations differ |
| `workspace-setting.html` | `/settings` | `pages/settings/SettingsPage.tsx` | settings service | Reference Email-first layout and section heroes reviewed at 1280px |
| `general-setting.html` | `/settings/general` | `pages/settings/SettingsPage.tsx` | settings service | Reference settings section hero reviewed at 1280px |
| `company-profile.html` | `/settings/company` | `pages/settings/SettingsPage.tsx` | settings service | Reference company section hero reviewed at 1280px |
| `email-setting.html` | `/settings/email` | `pages/settings/SettingsPage.tsx` | settings/email services | Reference email section hero reviewed at 1280px |
| `security.html` | `/settings/security` | `pages/settings/SettingsPage.tsx` | settings/session/audit services | Reference security section hero reviewed at 1280px |
| `api-keys.html` | `/workspace/integrations` API Keys tab | `pages/integrations/IntegrationsPage.tsx` | no API key service | Reference KPI, inventory, usage, and security layout reviewed at 1280px; management unavailable without backend |
| `activity-log.html` | `/workspace/integrations` Activity Log tab | `pages/integrations/IntegrationsPage.tsx` | no integration activity service | Reference KPI, filter, and event table layout reviewed at 1280px; filters disabled without event data |
| `integrations.html` | `/workspace/integrations` | `pages/integrations/IntegrationsPage.tsx` | integrations API | Reference catalog, tabs, and hero reviewed at 1280px |
| `setting-integration.html` | `/settings/integrations` | `pages/integrations/WhatsAppIntegrationPage.tsx` | settings/integrations API | Reference integration states implemented; external connection backend unavailable |
| `connected-integration.html` | `/workspace/integrations` Connected tab | `pages/integrations/IntegrationsPage.tsx` | email settings | Reference hero, status KPI, search, category, and list layout reviewed at 1280px; only mailbox status can be verified |
| `webhooks.html` | `/workspace/integrations` Webhooks tab | `pages/integrations/IntegrationsPage.tsx` | no webhook service | Reference KPI, endpoint, and activity layout reviewed at 1280px; management unavailable without backend |

## Migration Strategy

- Authentication and permissions stay in `App.tsx`, `AccessGuard`, and `FeatureGuard`.
- The existing React pages and service modules remain responsible for all reads,
  writes, validation, errors, loading states, and cache synchronization.
- `crm-reference-system.css` translates the shared reference language onto
  existing live components without importing the archive's static JavaScript.
- Supplied SVG artwork lives in `frontend/public/assets/zodo-reference/` and is
  used by the dashboard, lead sources, client directory, contacts, and projects.
- Page-specific React layouts are retained where they carry real workflows;
  dedicated reference implementations remain in place for Dashboard, All
  Leads, Sales Pipeline, Analytics, and Zodo Mail.
- Responsive behavior is centralized at the shell and table/dialog layers,
  then verified at 1440px, 768px, and 390px.
- Public `/demo/*` routes reuse these production React owners with a route-aware
  shell and deterministic read adapter. Non-read requests are rejected before
  Axios can dispatch them, while explicitly supported lead, task, Kanban, and AI
  interactions update local demo state only.

## Remaining Parity Work

- API keys, webhook configuration, and integration activity need backend support
  before their reference controls can be made functional. The current views
  show reference structure with honest unavailable states.
- Payment receipt delivery and attachment controls need backend endpoints.
  They remain disabled in the live payment page instead of implying a completed
  action.
- Static ZIP values are sample content. Production counts and charts are based
  on the active workspace; screenshot values will differ.
