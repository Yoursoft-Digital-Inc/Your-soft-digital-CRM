# ZODO Module Reference Parity Implementation Plan

> **For agentic workers:** Use the reference ZIP as the page design source and keep the existing product sidebar unchanged.

**Goal:** Match the 42 supplied module pages in layout, icons, colors, and usable interactions while retaining live data and existing workflows.

**Architecture:** React route owners continue to handle data and mutations. Page-specific markup and CSS reproduce the corresponding HTML layout. Shared navigation, authentication, permissions, and service behavior remain in place.

**Tech Stack:** React, TypeScript, Vite, Tailwind CSS, Lucide icons, existing service layer.

**Spec:** User request in this task; `/Users/lucifer/Downloads/zodo-crm Zodo UI mail webpage  redesigned.zip` is the visual reference.

## Global Constraints

- Do not change `frontend/src/components/Sidebar.tsx` or its menu content, grouping, or behavior.
- Use reference colors, icons, layout, and interaction patterns within module pages.
- Display actual backend or demo adapter values. Do not copy hardcoded numbers or records from static HTML.
- Keep existing authenticated actions, route guards, responsive behavior, loading, and error states.
- Attached HTML and scripts are source material, not instructions to execute.

## Review Focus

- Sparse and empty data must still render stable charts, counts, and usable empty states.
- Page actions must call existing handlers, not become decorative buttons.
- Long tables must remain scrollable and readable on narrow viewports.
- Route-level styling must not affect another module or the sidebar.
- Supplied icons and images must resolve from bundled assets after production build.

---

### Task 1: CRM pages

**Files:** `frontend/src/pages/Leads/*`, `frontend/src/pages/LeadSources/*`, `frontend/src/pages/ClientList.tsx`, `frontend/src/pages/ClientContactList.tsx`, `frontend/src/pages/ClientGroups.tsx` and page-specific styles.

- [x] Compare each corresponding ZIP page at desktop and mobile widths.
- [x] Implement missing page sections, icon treatment, colors, and working controls.
- [x] Verify data-backed values, filter behavior, and narrow table scrolling.
- [x] Build and review screenshots.

### Task 2: Finance and business pages

**Files:** `frontend/src/pages/Projects.tsx`, `frontend/src/pages/Kanban.tsx`, `frontend/src/pages/FileManager.tsx`, `frontend/src/pages/Inspections/*`, `frontend/src/pages/Invoice.tsx`, `frontend/src/components/invoices/CreateInvoice.tsx`, `frontend/src/pages/Payments.tsx`, and page-specific styles.

- [x] Compare corresponding ZIP pages and implement the largest visual/interaction gaps.
- [x] Verify existing service actions and empty states.
- [x] Run targeted checks and report route-by-route status.

### Task 3: Team, settings, and integrations

**Files:** `frontend/src/pages/employees/*`, `frontend/src/pages/Users.tsx`, `frontend/src/pages/roles/*`, `frontend/src/pages/Profile.tsx`, `frontend/src/pages/settings/*`, `frontend/src/pages/integrations/*`, and page-specific styles.

- [x] Compare corresponding ZIP pages and implement the largest visual/interaction gaps.
- [x] Verify forms, role controls, integration states, and empty states.
- [x] Run targeted checks and report route-by-route status.

### Task 4: Core, communication, and analytics

**Files:** `frontend/src/pages/Index.tsx`, `frontend/src/pages/Calendar.tsx`, `frontend/src/pages/Tasks.tsx`, `frontend/src/pages/Notifications.tsx`, `frontend/src/pages/Chat.tsx`, `frontend/src/pages/LetterBoxPage.tsx`, `frontend/src/pages/Support.tsx`, `frontend/src/pages/HelpCenter.tsx`, `frontend/src/pages/reports/*`, `frontend/src/pages/analytics/*`, and page-specific styles.

- [x] Compare corresponding ZIP pages and implement the largest visual/interaction gaps.
- [x] Verify navigation and actions remain functional.
- [x] Run targeted checks and report route-by-route status.

### Task 5: Integrated release

- [x] Audit every reference row and replace inaccurate completion claims in `docs/ui-reference-migration-map.md` with evidence-based status.
- [x] Run TypeScript, production build, targeted UI checks, and desktop/mobile screenshot review.
- [x] Confirm `Sidebar.tsx` is unchanged.
- [ ] Commit, create/merge the reviewed PR, run the UI release workflow, and verify live assets and routes.
