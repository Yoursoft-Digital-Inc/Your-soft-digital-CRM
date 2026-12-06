# Planora page map — roofing CRM (steps D and E)

Goal: every CRM page looks and moves like the purchased **Dashboard 26 / Planora** template, with roofing content and a roofing visual touch. Backend, routes, permissions and features stay as they are; only the presentation layer changes.

Already in place (steps A–C): Planora shell (dock rail, top-bar tabs, page transitions), Planora tokens + template CSS, every shared UI primitive (buttons, inputs, dialogs, tabs, badges, toasts, tables, menus), and the `TplPage` page frame (`pages/field/TplPage.tsx`, headings from `config/crm-pages.ts`).

## 1. Pages that copy a template page (same layout, roofing data)

| Roofing page | Route | Template page | Roofing touch |
|---|---|---|---|
| Dashboard | `/dashboard` | `Dashboard.jsx` (KPI ribbon, board cards, charts, activity) | Board cards = active roofing jobs with the house artwork already used today (`/assets/zodo-reference/*-roof-house.svg`, `roofing-project/bluehouse-roofingp.svg`); KPIs = jobs, estimates, inspections, payments |
| All Leads | `/leads` | `Contacts.jsx` (KPI strip, filters rail, table) | Lead temperature chips, property address column |
| Sales Pipeline | `/leads/pipeline` | `Deals.jsx` (stage board) | Stages = New → Contacted → Inspection → Estimate sent → Won; card shows roof type + value |
| Kanban Board | `/kanban` | `Deals.jsx` board / `Tasks.jsx` board | Production stages (tear-off, install, final inspection) |
| Tasks | `/tasks` | `Tasks.jsx` | Linked job chip on each task |
| Calendar | `/calendar` | `Calendar.jsx` | Event types: inspection, install, client visit |
| Clients / Contacts / Groups | `/client-list`, `/contacts`, `/clients/groups` | `Contacts.jsx` | Property thumbnail (house art) per client |
| Zodo Mail | `/letterbox` | `Inbox.jsx` | — |
| Chats | `/chats` | `Messages.jsx` | — |
| Notifications | `/notifications` | `Activity.jsx` | Job / estimate / payment event icons |
| Analytics, Reports | `/analytics`, `/reports/*` | `Analytics.jsx` | Revenue by roof type, close rate by lead source |
| Settings | `/settings/*` | `Settings.jsx` | — |
| Integrations | `/workspace/integrations`, `/settings/integrations/*` | `Integrations.jsx` | EagleView, Stripe, WhatsApp cards |
| Lead Sources | `/leads/sources` | `Integrations.jsx` cards + `Workflows.jsx` detail | — |

## 2. Roofing pages with no template page (built from template blocks in `TplPage`)

Assembled from the template's own markup (`.page-head`, KPI strip, `.card`, `.toolbar`, `.table`, `.empty`, board cards), so they match the copied pages.

| Roofing page | Route | Built from | Roofing touch |
|---|---|---|---|
| Jobs (active / archived / templates), job detail | `/projects/*` | Deals board + Contacts table + detail drawer | House artwork on job cards, crew + deadline rows (as on today's dashboard) |
| AI Roof Estimator, wizard, polygon editor | `/roof-estimator/*` | KPI strip + table; wizard in a Planora modal/stepper | Satellite preview card, "measure" illustration |
| Construction Estimator | `/construction-estimator/*` | Same as roof estimator | Address flow stays roofing's |
| Inspections, inspection form/detail | `/inspections/*` | Contacts table + form sections (`form-section.tsx`) | Inspection clipboard illustration |
| Insurance Claims | `/insurance-claims` | Deals board (claim stages) | Storm / shield illustration |
| Invoices, create invoice, Estimates, Payments, Expenses | `/invoice/*`, `/quotes`, `/payments`, `/expenses` | Contacts table + KPI strip; editors in Planora form sections | Print/PDF output keeps its own print styles |
| Employees, departments, attendance, leave | `/employees/*` | Contacts table + Calendar strip | — |
| Users, Roles | `/users`, `/roles` | Contacts table + Settings permission grid | — |
| File Manager, Documents | `/filemanager`, `/documents` | Card grid + table | Job folders with house thumbnails |
| Support tickets, knowledge base, FAQ, Help | `/support/*`, `/help` | Inbox list + Activity | — |

## 3. Roofing illustration set (new, in the template's hand-drawn style)

Same stroke, `--il-paper` / `--il-accent` / `--il-ink` tokens and motion classes (`il-swing`, `il-twinkle`, `il-dash`) as `components/planora/tpl/Illustrations.tsx`, so they follow accent presets and dark mode:

- **House** (pitched roof, chimney) — job and client cards, empty states
- **Roof measure** (house + measuring line) — AI Roof Estimator
- **Inspection** (clipboard over roof) — Inspections
- **Storm shield** (cloud + shield) — Insurance Claims
- **Crew ladder** (ladder against roof) — Kanban / production
- **Estimate sheet** (document with house stamp) — Estimates / Invoices

Real house artwork (`public/assets/zodo-reference/*.svg`) stays on job/property cards where a picture of the property is the content, as on today's dashboard.

## 4. Order of work

1. Dashboard, All Leads, Pipeline, Tasks (most used; template pages exist)
2. Jobs, Kanban, AI Roof Estimator, Inspections, Insurance Claims (roofing core) + roofing illustration set
3. Clients/Contacts, Invoices, Estimates, Payments, Calendar
4. Mail, Chats, Notifications, Analytics, Reports
5. Settings, Integrations, Lead Sources, Team pages, File Manager, Support, Help
6. QA: light/dark, accent presets, 1440 / 1024 / 390 widths, demo + signed-in, e2e

Each page: keep its data hooks, services, permissions and events; replace only the JSX layout and its page stylesheet. Old page CSS (`*-reference.css`) is deleted once its page is converted.
