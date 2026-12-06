# Planora Theme — Deferred Items Backlog

Everything from sprints 1–5 that was **not done**, **not checked**, or **deliberately left unchanged**.
We work through this list after sprint 6. Tick items off as they close.

Legend: ⏳ not done · 👁 not checked · 🔒 left unchanged on purpose (needs a decision) · 🐞 pre-existing bug

---

## A. Verification gaps (👁 not checked)

| # | Item | Why not checked | How to check |
|---|---|---|---|
| A1 | Lead detail, client detail and project detail pages (light + dark) | In demo mode `/demo/leads/:id` and `/demo/client-list/:id` fall back to the list pages, and `/demo/projects/:id` redirects to `/login` | Sign in to a test or staging account, then open each detail page in both themes |
| A2 | Mobile floating dock (`MobileBottomNav.tsx`, sprint 2) | Only renders when signed in | Sign in at 390px width; check that the active tab is `bg-primary` |
| A3 | `chromium-authenticated` e2e project | Needs real `api.zodo.ca` credentials, so it's always skipped | Run it with test credentials |
| A4 | Reports, notifications and chat active states: selectors repointed from `[class*="bg-[#6c5ce7]"]` to `:is([class~="bg-primary"], [class*="bg-primary/"])` in `styles/crm-reference-system.css`. Settings nav checked in sprint 5 (solid-fill rules for settings/chat/help narrowed to the exact `bg-primary` class) | Reports is sprint 6; chat/notification active states not clicked through | Click the active tabs/conversations on `/demo/chats`, `/demo/notifications`, `/demo/reports` |
| A5 | Leads phone column `whitespace-nowrap` fix (`AllLeads.tsx:1149`) | Applied in sprint 4, not looked at | Open `/demo/leads` at 1440 and 1024 |
| A6 | Contacts header "Demo Admin" colour fix (`:where(.crm-module-header p)` in `index.css`) | Applied, not re-scanned | Run the dark contrast scan on `/demo/contacts` |
| A7 | ✅ Sprint 3 e2e: 35 failed vs the baseline's 30. All 30 baseline failures unchanged; 5 new ones fixed in sprint 4: four TK-0100 tests located the SMTP/IMAP card by `bg-white` (test updated to `bg-card`), and the `/demo/calendar` sweep failed because the collapsed sidebar lost its link text when tooltips moved to portals in sprint 2 (added `sr-only` labels). Re-confirm in the sprint 4 run | — | `e2e4-after.log` |
| A11 | e2e tests that locate elements by colour classes (`bg-white`, hex classes) | Each codemod can break them silently | `grep -n "bg-white\|\[#" e2e/specs/*.ts` before every codemod |
| A8 | ✅ Sprint 4 e2e: 33 failed / 49 passed. All 30 baseline failures unchanged, the 5 sprint 3 regressions fixed; 3 extra failures (forgot-password a11y timeout, bootstrap skeleton timeout, "lucide is not defined" on public pages) all passed on a solo rerun, so they're flaky | — | `e2e4-after.log` |
| A16 | ✅ Sprint 5 e2e: 31 failed / 51 passed (15 min). All 30 baseline failures unchanged; the one extra (`public-route-integrity.spec.ts:154`, page-load timeout on `/roofing/get-demo`) passed on a solo rerun, so it's flaky. Unit tests: same 32 baseline failures | — | `e2e5-after.log` |
| A9 | Print/PDF output of invoices and quotes | Never printed after the token changes | Print preview `/invoice/:id` and Create Invoice "Download PDF" |
| A12 | Sprint 3/4 pages after the sprint 5 classifier fix: their stylesheets were regenerated (pale slate greys had been mapped to the blue `info` tokens). Only Tasks was re-checked in light mode | Regenerated in sprint 5 | Light + dark look at Leads, Pipeline, Projects, Kanban, Client List, Invoices |
| A13 | Sprint 5 pages not scanned: `/demo/users`, employee sub-pages (attendance, departments, leave requests), settings tabs other than Email, support sub-routes, chat/mail dialogs and composers | Time | Run the dark contrast scan on each |
| A14 | `--zcrm-*` workspace variables in `crm-reference-system.css` are now tokens, which affects every CRM page that uses them (including sprint 6 pages) | Changed in sprint 5 | Covered by the sprint 6 page checks |
| A15 | Settings in dark mode was only checked by forcing the `dark` class after load (see D8) | Settings resets the theme | Re-check once D8 is decided |
| A10 | Accent presets (`data-accent=blue/teal/rose/orange`) on sprint 3/4 pages | Only tested on the dashboard | Switch the accent and check Leads, Payments, Client List |

## B. Not done yet (⏳)

| # | Item | Where | Planned sprint |
|---|---|---|---|
| B1 | Inline-style hex colours. Sprint 5 ran `scripts/theme/inline-style-codemod.py` on the communication/admin files (92 replaced). Still to do: `RoofEstimatorWizard` (~194), `CreateInvoice` (~44, part print template — keep print colours), `Invoice` (~25), `ClientGroups` (~22). Payments' remaining ones are SVG illustrations (fine) | S6 |
| B2 | `zodo-reference-scoped.css` (~20k lines, shared by all CRM pages): tokenized so far `.cp-`, `.sp-`, `.ci-`, `.hc-`, `.nt-`, `.ae-`, `.calendar-`, `.st-`, `.fm-sync-btn`. Rest (file manager `.fm-*`, analytics, reports, …) not done | `styles/zodo-reference-scoped.css` | S6 |
| B3 | `zodo-reference-design.css` looks unused (only the scoped copy is imported in `App.tsx:148`) — confirm, then delete | `styles/` | S6 cleanup |
| B4 | Leftover hexes the CSS tokenizer couldn't classify: 35 in sprint 4 sheets, 4 in `.cp-*` rules | `crm-reference-system.css` and others | S6 |
| B5 | Dead selectors that still target old hex classes | `crm-reference-system.css` (~594, ~5659), `roofing-projects-reference.css` (~737–742), `reports/sales-performance-reference.css` | S6 cleanup |
| B6 | Tailwind palette status classes (~1,600 uses: `bg-red-100`, `text-green-700`, …) are only patched for dark mode via CSS rules at the end of `index.css`. Not covered: `hover:` variants, solid `-500/-600` backgrounds | 85+ `.tsx` files | S6: codemod to `bg-*-soft` / `text-*-ink` tokens, then drop the CSS patch |
| B7 | `pink` and `teal` have no `-ink` token, so dark text falls back to the base hue | `index.css` tokens | S6 |
| B8 | Delete ~26k lines of reference CSS, Font Awesome, and the Urbanist/Inter font loads | global | S6 |
| B9 | ✅ Mail tokenized in sprint 5; the test pin `demo-public.spec.ts:135` now expects the dark card token rgb(29, 32, 68) | — | done |
| B10 | Dev-only gallery route `/dev/ui` — decide whether to keep it | `App.tsx` | S6 |
| B12 | `features/guidance/guidance.css` (onboarding checklist) was tokenized in sprint 5 but isn't part of `regen-all.sh` — add it if the CSS ever gets regenerated | `scripts/theme/regen-all.sh` | S6 |
| B13 | Hand-picked token choices worth a design review: `--zm-purple-hover`/`--zcrm-primary-hover` now equal plain primary (no darker hover); the tokenizer guesses a variable's role from its name | mail, crm-reference-system | S6 |
| B11 | Two toast systems (Radix `use-toast` ×~66 files vs Sonner ×9); 6 native `confirm()`s vs styled AlertDialogs | global | S6 consistency pass |

## C. Left unchanged on purpose (🔒 needs a decision)

| # | Item | Reason |
|---|---|---|
| C1 | Brand hex classes: `#FF7B36` orange, `#4285F4` Google blue, `#23D3EE`, `#0F766E`, `#3B82F6`, etc. | Brand/integration colours; decide which become tokens |
| C2 | Dark hex backgrounds `bg-[#0F172A]`, `bg-[#1E293B]`, `bg-[#141836]`, `bg-[#1C1B2D]` | Intentionally dark panels (tooltips, hero cards); check that they look right in light mode |
| C3 | Light hex text such as `text-[#E2E8F0]` and `text-[#a0a0b8]` | Used on dark surfaces |
| C4 | e2e colour pins: light sidebar rgb(255, 255, 255), public ticket/support pages, `crm-reference-ui.spec.ts:1088` white text | Kept so tests stay green; revisit when those areas get re-themed |
| C5 | Public site (`components/public-v2`, `components/site`) | Outside the CRM theme scope; `bg-white` and hex codemods skip it |
| C6 | Payment/invoice SVG illustrations (hex fills) | Artwork, not UI chrome |

## D. Pre-existing bugs found along the way (🐞 not caused by the theme)

| # | Item |
|---|---|
| D1 | Create Invoice hero: the title column is squeezed to ~149px, so the subtitle wraps into a narrow strip and "Due in 14 Days" breaks. Same in `?ui=legacy` |
| D2 | 32 unit test failures (`node --test tests/*.test.mjs`) — identical before and after every sprint; list in the scratchpad `fail-before.txt` |
| D3 | 30 e2e failures in the pre-sprint baseline |
| D4 | Client list KPI text truncates at 800px viewport width |
| D5 | Clicking a row on `/demo/client-list` doesn't navigate to the detail page; on `/demo/projects` it redirects to `/login` |
| D7 | Static public pages (`public/landing/*.html`) load `https://unpkg.com/lucide@latest` from a CDN: unpinned version, and flaky in e2e ("lucide is not defined"). Pin a version or self-host |
| D8 | Opening Settings re-applies the theme saved on the account (`SettingsPage.tsx:611`). In demo the saved theme is light, so a user in dark mode gets switched to light just by visiting Settings |
| D6 | Form data-loss / no-confirm / validation issues (≈220 items, 18 critical) — see `UI_MAP.md` §10.5 (lead form fields never saved, Roof Estimator Generate charges + emails without confirm, fake public contact form submit, etc.) |

## E. Tooling / environment notes

| # | Item |
|---|---|
| E1 | No git repo — backups are tarballs in `../.backup-pre-sprint1/` (`frontend-src.tgz`, `frontend-pre-sprint3.tgz`, `frontend-pre-sprint4.tgz`, `frontend-pre-sprint5.tgz`). Consider `git init` before S6 |
| E2 | Playwright ffmpeg is missing locally, so runs use `playwright.novideo.config.ts` |
| E3 | `.claude/launch.json` says port 5174 but the dev server actually runs on 5175 |
| E4 | Never run `vite build` while e2e is running (the webServer serves `dist/`) |
| E5 | Codemod scripts copied to `frontend/scripts/theme/` (`hex-codemod.py`, `neutral-codemod.py`, `css-tokenize.py`, `inline-style-codemod.py`, `regen-all.sh`). `regen-all.sh` still points at the session scratchpad for its backup extracts — repoint it at `../.backup-pre-sprint1/` tarballs before reusing |
| E6 | Sprint 5 tokenizer fix: pale slate greys (`#f8fafc`, `#f5f6fc`, `#cbd5e1`, …) had been read as blue, because saturation is large at extreme lightness. Now anything with RGB spread under 0.045 is grey, and custom properties (`--x: #hex`) are tokenized by name. All sprint 3–5 sheets were regenerated from backups with the fixed rule |

## F. Full Planora port — step A (shell) notes

The Planora shell (dock rail, top-bar tabs, page stage) was ported from the Sales CRM's `redesign/planora-foundation` branch. The Sales repo was only read, never changed. Roofing-specific versions:

| # | Item | Status |
|---|---|---|
| F1 | `components/shell/navigation.ts`: roofing menu (9 groups: Home, CRM, Jobs, Finance, Business, Communication, Team, Analytics, Settings) with the old sidebar's feature/permission rules; no tenant-module gating (roofing backend has none) | done |
| F2 | Demo workspace: `/demo/...` matched as the workspace path, every module shown, fixed demo badges, links built with `hrefFor` | done |
| F3 | Nav badges: `services/navBadgesService.ts` calls the same list endpoints the old sidebar did (no `/nav/badges` endpoint in roofing) | 👁 not checked signed-in (A3) |
| F4 | `lib/live-events.ts` is a stub (no `/live/stream` in roofing); badges poll every 60s | ⏳ backend work if live updates are wanted |
| F5 | Top-bar route actions use the roofing table (moved from `WorkspaceCommandBar.tsx`), so page events stay wired | done |
| F6 | Old `Sidebar.tsx`, `WorkspaceCommandBar.tsx`, `MobileBottomNav.tsx`, `Layout.tsx` sidebar import are no longer mounted | ⏳ delete after step B–D, once nothing imports them |
| F7 | Bootstrap loading skeleton (index.html / route fallback) still draws the old sidebar layout | ⏳ redraw as rail + top bar |
| F8 | Demo CTA bar ("Book Live Demo / Start Free Trial") sits right above the mobile dock | 👁 decide spacing in step E/F |
| F9 | Page-level command bars hidden via `styles/planora/roofing-shell.css` (was `.main-content` ≥768px in `crm-reference-system.css`) | done; drop when pages are redesigned |
| F10 | Settings "Plans & billing" link in the account menu points at `/settings/billing` | 👁 check in demo |
| F11 | `support-queue.spec.ts:189` (tenant logo) and `ticket-sep26.spec.ts:210` (brand name / collapse button) assert the old sidebar; they run only in the signed-in e2e project (A3), so they were not updated | ⏳ rewrite against `.pl-rail-logo` when A3 runs |
| F12 | Tour card can sit under the privacy banner (bottom-left) on the Invoices step; the e2e test now answers the banner first | 👁 consider moving the banner or the card |
