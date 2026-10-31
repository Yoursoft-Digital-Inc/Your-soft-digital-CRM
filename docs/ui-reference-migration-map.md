# ZODO CRM UI Reference Migration Map

The attached HTML files are visual references. Production React components,
route guards, services, and mutation handlers remain the functional source of
truth.

| Reference | Production route | React owner | Existing backend/service owner | Status |
| --- | --- | --- | --- | --- |
| `dashboard.html` | `/dashboard` | `pages/Index.tsx` | dashboard, projects, clients, tasks | Dedicated reference UI complete |
| `all-leads.html` | `/leads` | `pages/Leads/AllLeads.tsx` | `features/leads` | Dedicated reference UI complete |
| `sales-pipeline.html` | `/leads/pipeline` | `pages/Leads/Pipeline.tsx` | `features/leads` | Dedicated reference UI complete |
| `lead-sources.html` | `/leads/sources` | `pages/LeadSources/LeadSources.tsx` | lead-source service | Reference KPI artwork and shared route styling |
| `client-directory.html` | `/client-list` | `pages/ClientList.tsx` | client service | Reference KPI and analytics layout with supplied icons |
| `client-contracts.html` | `/contacts`, client detail documents | `pages/ClientContactList.tsx`, `pages/ClientDetail.tsx` | contacts, clients, files | Reference contact KPI artwork and shared route styling |
| `client-group.html` | `/clients/groups` | `pages/ClientGroups.tsx` | group service | Shared system + route migration |
| `calendar.html` | `/calendar` | `pages/Calendar.tsx` | calendar service | Shared system + route migration |
| `tasks.html` | `/tasks` | `pages/Tasks.tsx` | task service | Reference KPI and task-overview layout complete |
| `roofing-projects.html` | `/projects`, `/jobs` | `pages/Projects.tsx` | project service | Reference page artwork and shared route styling |
| `kanban.html` | `/kanban` | `pages/Kanban.tsx` | project service | Reference board layout and demo-local movement complete |
| `file-manager.html` | `/filemanager` | `pages/FileManager.tsx` | file service | Shared system + route migration |
| `inspection-report.html` | `/inspections` | `pages/Inspections/InspectionList.tsx` | inspection service | Shared system + route migration |
| `invoices.html` | `/invoice` | `pages/Invoice.tsx` | invoice service | Reference illustration and KPI layout complete |
| `create-invoice.html` | `/invoice/create` | `components/invoices/CreateInvoice.tsx` | invoice service | Shared system + route migration |
| `create-payment.html` | `/payments` | `pages/Payments.tsx` | payment service | Shared system + route migration |
| `all-employees.html` | `/employees` | `pages/employees/AllEmployees.tsx` | user/employee service | Reference hero and team overview complete |
| `department.html` | `/employees/departments` | `pages/employees/Departments.tsx` | user/employee service | Shared system + route migration |
| `attendance.html` | `/employees/attendance` | `pages/employees/Attendance.tsx` | user/employee service | Shared system + route migration |
| `leave-request.html` | `/employees/leave-requests` | `pages/employees/LeaveRequests.tsx` | user/employee service | Shared system + route migration |
| `user-management.html` | `/users` | `pages/Users.tsx` | user service | Shared system + route migration |
| `roles&permission.html` | `/roles` | `pages/roles/RolesPage.tsx` | roles API | Shared system + route migration |
| `sales&permission.html` | `/roles` sales permissions | `pages/roles/RolesPage.tsx` | roles API | Shared system + route migration |
| `sales-performance.html` | `/reports/sales` | `pages/reports/ReportsPage.tsx` | report service | Shared system + route migration |
| `analytics.html` | `/analytics` | `pages/analytics/AnalyticsPage.tsx` | analytics service | Reference analytics layout and deterministic demo data complete |
| `notification.html` | `/notifications` | `pages/Notifications.tsx` | notification service | Shared system + route migration |
| `chat.html` | `/chats` | `pages/Chat.tsx` | chat/conversation service | Shared system + route migration |
| `zodo-mail.html` | `/letterbox` | `pages/LetterBoxPage.tsx` | email and mailbox services | Dedicated three-panel reference UI complete; existing mobile flow preserved |
| `support.html` | `/support/*` | `pages/Support.tsx` | support ticket service | Shared system + route migration |
| `help-center.html` | `/help` | `pages/HelpCenter.tsx` | help content | Shared system + route migration |
| `my-profile.html` | `/profile` | `pages/Profile.tsx` | auth/profile service | Shared system + route migration |
| `workspace-setting.html` | `/settings` | `pages/settings/SettingsPage.tsx` | settings service | Reference shell, typed demo data, and demo subroute ownership complete |
| `general-setting.html` | `/settings/general` | `pages/settings/SettingsPage.tsx` | settings service | Shared system + route migration |
| `company-profile.html` | `/settings/company` | `pages/settings/SettingsPage.tsx` | settings service | Shared system + route migration |
| `email-setting.html` | `/settings/email` | `pages/settings/SettingsPage.tsx` | settings/email services | Shared system + route migration |
| `security.html` | `/settings/security` | `pages/settings/SettingsPage.tsx` | settings/session/audit services | Shared system + route migration |
| `api-keys.html` | `/workspace/integrations` | `pages/integrations/IntegrationsPage.tsx` | integrations API | Shared system + route migration |
| `activity-log.html` | `/workspace/integrations` activity view | `pages/integrations/IntegrationsPage.tsx` | integrations API | Shared system + route migration |
| `integrations.html` | `/workspace/integrations` | `pages/integrations/IntegrationsPage.tsx` | integrations API | Reference illustrated hero and integration catalog complete |
| `setting-integration.html` | `/settings/integrations` | `pages/integrations/WhatsAppIntegrationPage.tsx` | settings/integrations API | Shared system + route migration |
| `connected-integration.html` | `/workspace/integrations` connected view | `pages/integrations/IntegrationsPage.tsx` | integrations API | Shared system + route migration |
| `webhooks.html` | `/workspace/integrations` webhook view | `pages/integrations/IntegrationsPage.tsx` | integrations API | Shared system + route migration |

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
