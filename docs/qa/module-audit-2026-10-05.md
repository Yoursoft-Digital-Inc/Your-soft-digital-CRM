# Roofing CRM Module Audit - 2026-10-05

## Scope And Safety

Current release worktree: `codex/in-progress-sep27`, starting at `663e943`, including existing in-app guidance changes. Existing user edits are preserved. The older dirty main checkout is not being changed.

The audit uses the real local frontend/backend with a separate PostgreSQL database, `zodo_qa_20261005_audit`, and synthetic records. No production credentials are supplied to the backend. No live customer mutations, real payments, paid AI calls or external notifications are authorized by this QA run. External provider success must be marked unverified unless exercised through a local stub.

## Checklist

- [x] Inspect worktrees, current routes, test suites and local services.
- [x] Assign independent backend lifecycle, frontend workflow and access/support engineers.
- [x] Start isolated local application and seed synthetic accounts.
- [x] Verify unauthenticated route protection, logout and owner/restricted-employee login.
- [x] Open every sidebar module and record runtime/navigation outcomes (43 routes).
- [x] Exercise lead -> client -> auto-created job -> estimate -> invoice -> payment-record flow.
- [x] Exercise calendar/tasks, file uploads, inspection drafts/reports and claim creation; open estimator without paid calls.
- [x] Exercise internal chat, notification state and support ticket lifecycle; distinguish mail-provider limitations.
- [x] Exercise employee validation, departments and leave approvals; test user/role access and settings boundaries.
- [x] Check desktop, tablet and mobile navigation/layouts.
- [x] Retest reproduced fixes through browser and focused tests; list remaining verification limits.
- [x] Run focused/full feasible tests, type checks and production builds.
- [x] Record exact evidence and unverified external-provider boundaries.

## Evidence Policy

A route rendering is not a completed end-to-end workflow. Keep module navigation, interaction tests, persistence tests, permission checks and external delivery as separate evidence. Do not mark skipped tests as passed. Do not claim production deployment from a local build.

## Module Groups

| Group | Modules | Status |
| --- | --- | --- |
| Main | Dashboard, Calendar, Tasks | Opened; calendar creation/date persistence and task assignment/status verified |
| CRM | Leads, Pipeline, Sources, Clients, Contacts, Groups | Opened; lead create/search/detail/note/conversion and group creation verified |
| Jobs | Active, Archived, Templates, Kanban, Files | Opened; automatic job, Kanban menu/native drag movement and refresh persistence, task creation/priority filtering and upload verified |
| Finance | Estimates, Invoice creation/detail, Payments | Opened; quote create/preview and invoice draft/partial/final payment persistence verified |
| Roofing | Estimator, Inspections, Insurance Claims | Opened; inspection draft/detail/edit/report and claim creation persistence verified; paid provider calls not attempted |
| Communication | Mail, Chats, Notifications | Opened; internal chat and read/star/archive/unarchive persistence verified; one approved launch email confirmed in Inbox; IMAP and other external message flows remain unverified |
| Support | Tickets, Knowledge Base, FAQ | Opened; create with URL/file, reply, close with note, reopen with reason/second file verified |
| Team | Employees, Departments, Attendance, Leave, Users, Roles | Employee form/validation, department create/refresh, leave create/approve/refresh verified; API permission tests passed; GPS check-in not exercised |
| Analytics | Reports, Analytics | Opened; fabricated growth removed; source/conversion aggregation regression tests passed |
| Settings | General, Company, Billing, Email, Security, Integrations, Help | Opened; fake connections removed; actual unconfigured states retained; provider delivery unverified |
| Public/demo | Protected-route isolation, public entry, demo isolation | Logged-out demo entry, Sales tour start/skip, local lead creation, payment block, owner logout and restricted-role redirect verified |

## Reproduced Issues And Fixes

### Browser Evidence (Local Production Code, Not Demo)

- 43 sidebar routes opened at 1440px, 768px and 390px. All 43 had document scroll width equal to the viewport at tablet/mobile widths. This is a layout/navigation sweep, not a claim of full CRUD coverage on every page or every browser/device.
- Synthetic lead `QA Roof Audit` created, found through full-name search, reopened after refresh, annotated and converted to a client. Client detail retains the contact/address/note and links an automatically created job.
- Client-linked task `QA verify scope with homeowner` assigned to Mike Manager, moved to In Progress, then Review through Kanban; Review persisted after refresh. Done transition also exercised.
- A final successful Kanban move updated the genuine-action onboarding checklist from 4/5 to 5/5; no artificial completion signal or storage edit was used.
- Calendar October 7 selection originally initialized October 6 in Asia/Kolkata. Corrected local-date conversion and saved `QA roof inspection appointment` for October 7; agenda detail confirms the date after refresh.
- Mobile client-group create button overlapped the AI launcher and opened the assistant. Adjusted launcher position and hid it behind modal surfaces; browser confirmed the group dialog and successful group creation.
- Quote `QT-00001`: $1,000 + $130 tax = $1,130 saved and previewed after refresh. Title `QA roof repair estimate` and project name `QA Roof Audit residence` now survive API/database round trips. Recipient email visually confirmed on desktop and mobile (browser DOM tooling redacts email input values).
- Invoice `INV-2026-0662`: $1,000 less $100 discount plus $117 tax = $1,017. Draft creation and detail agree. Local payment records of $500 then $517 yield Paid, $1,017 paid and $0 due after refresh. No funds moved. Above-balance submission was rejected; inline validation added and tested.
- Ticket `TK-0001`: creation with page URL and synthetic text attachment, reply, close note, reopen reason and a second attachment all saved. UI correctly states support email is not configured. Customer-only stage transitions are guarded.
- Internal chat with synthetic Mike Manager retains its message after refresh.
- Inspection draft against QA Roof Audit saved, opened its report, retained inspector and subsequent notes after refresh. Generated report appears in File Manager. External measurement providers not called.
- File Manager uploaded a 207-byte synthetic text file and showed completed state/storage update.
- Notification Projects filter narrows to the one project alert. Read, star, archive, archived view and unarchive all persist through refresh after repair. Archived items retain their starred state.
- Claim `QA-CLAIM-001` saved as In Review: ACV $9,000, depreciation $1,000, RCV $10,000 and deductible $500. Claims overview correctly shows one claim/$10,000. No insurer submission occurred.
- Employee header Add Employee opens the correct five-tab form. Blank submission retains the form and shows required name/email/phone validation.
- Department header opens Create New Department, rejects codes over five characters, saves `QA Roof Operations` with code `QARF` and $25,000 budget, and retains it after refresh. Request Leave opens the actual form; Attendance Refresh remains on Attendance and reloads data.
- One synthetic annual leave request for October 6 was created, approved and refreshed. Approved count is one, annual used is one, available is eleven, and the upcoming-leave entry matches.
- Owner logout clears the session: direct `/dashboard` redirects to `/login`. A subsequent restricted employee login renders correct workspace branding immediately, hides finance/admin content and redirects direct `/roles` access to Dashboard.
- Logged-out `/demo` opens the experience selector and sample dashboard. Sales CRM starts guidance; Skip Tour works. Demo lead creation displays a local-only success message. A database read confirms zero real Lead rows with the synthetic demo email. Record Payment displays the required demo-disabled toast.
- Demo Leads initially crashed on missing `tags`. Added sparse-record guards and aligned demo API records with the production DTO, then reloaded the browser and confirmed all four sample leads and source summaries render. Removed fabricated defaults from local demo lead creation.
- Demo recent-payment cards incorrectly labeled pending invoices as Paid. Corrected status-derived labels and verified on mobile: Patel Paid; Johnson and Northview Pending.
- Final mobile department check shows a $25K CAD total (not $0.0M). The create dialog has an accessible description, fits the 390px viewport and leaves its save/cancel controls visible. Attendance now shows zero recorded employee-days/absences for the empty dataset rather than a fabricated trend or twelve absences.
- Mobile Kanban Delete Task opens a named confirmation that fits the viewport; Cancel closes it and retains the card. API failure, busy-state deduplication, successful retry, permission revocation and demo deletion blocking are covered by mocked interaction tests; no browser-confirmed permanent deletion was performed.
- Closed mobile navigation now has `inert` and `aria-hidden`; opening removes both restrictions. Browser keyboard verification at 390px confirms Tab from Open Menu moves to visible Search, not hidden sidebar links. The temporary viewport override was reset.

### Safety And Regression Fixes

- Employee self-update field allowlist; cross-tenant role rejection; permission-controlled role mutations and atomic rollback.
- Tenant-scoped parent references for finance/tasks/projects/inspections/claims and serialized invoice-payment balances.
- Removed hardcoded support SMTP fallback; protected support uploads through authenticated authorization. Any historically exposed credential needs rotation outside this patch.
- Removed fabricated growth, payment activity, provider connection/sync and invitation status claims. Real empty/unconfigured states remain explicit.
- Collection pagination, stale detail responses, financial calculations, quote edit failures, duplicate prevention and accessible animation refs covered by focused regression tests.
- Shared logout clears legacy/current access and refresh tokens plus workspace state and invokes existing token revocation; demo exit does not revoke or clear real sessions.
- Dashboard and sidebar data requests respect permissions; an unavailable finance endpoint no longer wipes permitted dashboard data.
- Quote metadata uses an additive migration: `backend/prisma/migrations/20261005143000_add_quote_title_project_name`. Applied only to the isolated QA database. Deployment must apply it to its target database.
- Invoice/quote discount ordering, rounding, concurrent payment balance locking, atomic quote edits, tenant-scoped references, zero initial wallet balance and conversion idempotency have backend regression coverage.
- Mobile finance cards no longer nest buttons; claim form fields have stable labels; support detail dialogs have accessible titles/descriptions; overlapping AI launcher is hidden while dialogs are open.
- Lead inspection-report downloads now use authenticated blob requests. Upload downloads enforce tenant/permission checks: owner request returned 200 with 207 bytes; unauthenticated request returned 401.
- Removed misleading fixed attendance trends and unsupported leave attachment control. Unimplemented provider integrations remain clearly unavailable rather than simulating a successful connection.
- Kanban failed deletes no longer remove cards from the UI. Deletion requires confirmation, preserves errors for retry and respects task permissions. Read-only users cannot edit, drag, create or delete through the board; demo deletes are blocked locally.

## Verification Results

- Frontend Node tests: `node --test tests/*.test.mjs`, 460 passed, 0 failed, 0 skipped (final run, 12.99 seconds).
- Frontend TypeScript: `npx tsc --noEmit -p tsconfig.app.json --pretty false`, exit 0.
- Frontend lint: `npm run lint -- --quiet`, exit 0. This validates lint errors; it is not a zero-warning claim.
- Frontend production build: `npm run build`, exit 0.
- Backend guarded unit suite: 57 suites passed, 528 tests passed, 0 failures; exactly 9 opt-in PostgreSQL tests skipped in that general run. Environment-file reads and nonlocal network/process calls were blocked; zero forbidden attempts reported.
- Backend focused run: 20 suites/153 tests passed, including the 9 opt-in PostgreSQL lifecycle tests against the isolated database. Counts overlap the general suite and must not be summed as unique tests.
- Real local HTTP/PostgreSQL lifecycle harness: 82/82 checks passed; its generated fixture tenants/records were cleaned up.
- Backend production build and lint both passed. `git diff --check` passed.
- Browser work used the connected in-app browser against the real local application. Standalone Playwright E2E specs were not executed in this run.

## Launch Readiness Follow-Up

This checkpoint follows the original module audit above. Test counts overlap and must not be added as unique coverage.

- A single explicitly authorized SMTP launch message to the approved IT inbox was accepted by the live transport. The user confirmed receipt in Inbox. Test ID: `82a724e9-1816-4c7d-a60a-af1c56cc31d7`. This does not prove every invitation, recovery, scheduled-mail or IMAP flow.
- Native browser drag moved the synthetic Kanban task `52170453-9b57-49ca-ad83-02a2e78d3231` from Review to In Progress and persisted after reload. Header Add Task and priority filters were also exercised; the mobile form fit the viewport.
- Isolated QA runtime now blocks external sockets and environment-file loading, including payment credentials. Tests cannot silently inherit live `.env` service configuration.
- Stripe has separate tenant-owned invoice direct charges and platform-owned subscription/wallet checkout. Tenant OAuth, signed raw-body webhooks, durable event/checkout records, amount/account/tenant verification, idempotency, transaction locks and reconciliation holds protect settlement. Browser redirects never assert payment success.
- Invoice email delivery can only stamp sentAt and move DRAFT to SENT under the invoice lock. It cannot overwrite PAID/PARTIALLY_PAID or financial fields. Unknown/partial SMTP acceptance is not reported as successful delivery.
- Connected-account readiness is freshly verified and requires charge/card/payout/account requirements. The UI uses the explicit backend readiness result, not merely a connected flag. Payment links are withheld when completion is awaiting webhook confirmation.
- Manual provider-payment edits and invoice financial mutations are blocked while checkout outcomes are unresolved. Partial refunds/disputes reverse only verified principal; duplicate and reordered events cannot apply the same credit again.
- Browser testing reproduced a missing CORS `Idempotency-Key` allowance on checkout POST requests. The shared CORS list now includes it, with real loopback HTTP preflight tests for the web and native origins.
- New migrations were applied successfully with `prisma migrate deploy` to a restored QA database. The final check found 36 local migrations and an up-to-date schema. Synthetic serving QA uses the same new tables without baselining its unrelated history.
- Deployment builds in a private isolated directory before touching the running API. It requires a private database backup before migration, activates matching compiled code/dependencies/configuration, verifies database health plus release identity and admin routes, and restores the previous trio on activation failure. Frontend publication retains old hashed chunks and switches HTML last.
- Stripe configuration and operator limits are documented in `backend/src/modules/stripe/README.md`. Payment flags remain off. No supplied `mk_...` identifier was stored as an API credential.

### Final Pre-Deployment Gates

- Frontend: 661/661 Node tests passed, zero failures/skips; application TypeScript, lint error gate and Vite production build passed. The build completed in 8.72 seconds.
- Backend: 74 guarded suites, 961/961 tests passed, zero failures/skips, 32.97 seconds. The three opt-in database suites were excluded from this general run and covered separately where reported. No forbidden network or child-process calls occurred.
- Stripe-focused backend run: seven suites, 110/110 tests passed, including 37 real PostgreSQL cases with a mocked Stripe provider. Separate real local HTTP/PostgreSQL lifecycle checks passed 117/117; synthetic fixture cleanup completed. These counts overlap other reports.
- Stripe Connect review: 107/107 focused tests passed. Backend production build, scoped/full lint error gates and diff whitespace checks passed.
- Browser checks used a real synthetic owner session: unavailable Stripe setup, refresh, invoice duplication, payment-link creation refusal with the actual backend error, and confirmed email action refusing an unconfigured workspace mailbox. No real payment/email was sent. The draft retained $1,017 due, $0 paid and no sent timestamp; Stripe checkout/event counts remained zero.
- Mobile billing preserves the current subscription while previewing another plan, and disabled Stripe controls explain missing configuration. The estimator wallet is unchanged. Public payment-return guidance renders while logged out, fits 390px, and never treats URL parameters as settlement evidence. Protected payment settings still redirect to login.
- Browser discovery also caught the demo Stripe route matching the integration catalog after workspace-prefix normalization. Corrected the matcher, added a route regression, and opened the fixed demo payment page; Connect Stripe shows the required blocked-action toast. Unit tests confirm no Stripe service calls from demo controls.
- Dashboard pending-payment cards now use the backend's clientName field, with honest legacy/missing-name fallbacks; 11 focused dashboard tests passed. This last mapping change was not separately rechecked in an authenticated browser.

## Remaining Verification Boundaries

- IMAP, SMS/WhatsApp, invitations/password-recovery delivery, paid AI/imagery, payment processing and social authentication still require dedicated provider verification. Only the single approved SMTP message has confirmed external delivery. The supplied SMS destination needs correction before sending.
- GPS, microphone/camera and real-device touch behavior were not exercised. Attendance location protections were not bypassed.
- Kanban menu movement and native browser drag persistence passed. Real-device touch drag and hardware GPS remain outside this verification.
- Support download authorization was verified via local HTTP and the UI button produced no error, but the browser download event timed out. A successfully saved browser download is not claimed.
- Route/layout sweeps do not prove every CRUD combination, every permission matrix, every billing/security setting or every error path. This report distinguishes those from the workflows actually exercised.
- Diagnostic workflows were committed/pushed and run successfully, but application deployment was not yet performed at this pre-release checkpoint. Production was still at `663e943`; the reviewed release must apply the additive migrations and pass live smoke checks.
- Stripe OAuth/hosted card checkout/webhook delivery/portal/payout routing have only mocked-provider and local transaction coverage. Valid securely configured sandbox credentials are still required; do not enable live payments based on these tests alone. Subscription refund/dispute entitlement handling requires operator cancellation/reconciliation, and prorated portal plan changes remain disabled.
- Historical migration replay against a brand-new empty database fails at a pre-existing support-ticket migration; existing-database upgrade rehearsal passed. This release does not rewrite checksums of previously applied migrations.

## Review Environment

- Frontend: http://127.0.0.1:4305
- Local API: http://127.0.0.1:4306
- Database: `zodo_qa_20261005_audit`, synthetic data only.
- Updated release frontend logs: `tmp/qa-20261005/frontend-release-tests.log`, `frontend-release-typecheck.log`, `frontend-release-lint.log`, `frontend-release-build.log`.
- The connected browser was logged out after QA and used to verify public/demo payment safety. Local services remain available for review; no public deployment was performed at this checkpoint.

No production application deployment or customer financial mutation has occurred at this pre-release checkpoint. The approved SMTP launch email was delivered. Other external-service limits are recorded above.

## Release Retry Findings

- Commit `055b4ba` was pushed, but deployment run `37340422422` stopped safely before backup/migrations/activation. Six of 661 frontend tests failed on Node 20.20.0 because compact CAD formatting inherited different minimum-fraction defaults. Setting `minimumFractionDigits: 0` preserves cents where present and makes all nine budget cases deterministic; the full 661-test suite subsequently passed locally under Node 20.20.0, with zero failures/skips.
- The staged SMTP readiness helper initially looked for `dist` rather than `dist.next`. It now accepts `--staged`; two isolated tests verify that both paths only verify transport and never send email.
- Five additional attendance PostgreSQL concurrency/timezone tests passed against the isolated QA database. No real GPS was used. Dashboard customer-name mapping and the tablet Stripe settings layout were subsequently verified in the browser.
- Frontend archive/sanitizer and transitive patch dependencies were updated. `tailwindcss-animate`, used only by `tailwind.config.ts`, is correctly classified as a development dependency; this classification is not a security patch. The production dependency audit reports zero advisories. The full development dependency audit still reports 12 advisories (11 high, one moderate), including the Tailwind 3 build-tool dependency chain; a dedicated toolchain migration remains necessary. These tools are not imported by application runtime source or served as browser application code.
- Backend mail and other affected runtime dependencies were patched. Root Nodemailer is 10.0.15, mailparser 3.9.36; Stripe remains pinned to 23.0.0. The production audit reports zero advisories at every severity. The relevant mail advisory is [GHSA-6vj9-mwq6-2f5v](https://github.com/advisories/GHSA-6vj9-mwq6-2f5v). Deployment now runs `npm audit --omit=dev --audit-level=high` for both packages before publication.
- Exact Node 20.20.0 backend verification: 75 suites, 966/966 tests passed, zero failures/skips (the three opt-in QA suites remain excluded from the general run). Focused mail tests passed 49/49, including loopback SMTP and cross-tenant DNS/TLS-identity cache regressions. Build and standard lint commands passed. A separate recursive lint audit exposed 22 pre-existing errors and 92 warnings outside that script's glob coverage; no comprehensive zero-lint-error claim is made.
- Read-only production inspection `37342677259` verified migration checksums: every locally present applied migration matched and no unfinished migration remained. The sole missing historical migration, `20260430120000_add_sales_lead_fields`, was recovered byte-for-byte from Git commit `a316dd1`; its SHA-256 exactly matches the production ledger (`4b35abf640860589a0a3c2c3f9f312ae1eaf61b9f5a4d02841a82f8ca0e76111`). No production history was edited. Restored QA migration deployment/status passed again with all 37 migrations.

## Production Deployment Result

Release `59b5b8bfa86f5d93b15300eda790848a59fe67c8` deployed successfully on 2026-10-05 at 16:49 UTC through [run 37343086593](https://github.com/YoursoftDigitalCanada/Your-soft-digital-CRM/actions/runs/37343086593). The first attempt's compatibility failures were corrected, not bypassed.

- VPS gates passed: backend build and 62 selected tests; frontend TypeScript, 661 tests with zero failures/skips and production build (34.49 seconds); 28 deployment helper tests and two Linux Nginx tests, all passing with zero skips. Both production dependency audits reported zero vulnerabilities. Full dev-inclusive installs still reported advisory debt (backend 34 high; frontend 14 total on VPS), so this is not a zero-advisory toolchain claim.
- A private custom-format PostgreSQL backup was created and archive-verified before schema changes. All three new migrations applied: quote metadata, zero default for newly created wallets, and Stripe payment tables. All 37 migration files are accounted for and `prisma migrate status` reports up to date. No production backup restoration was performed or claimed.
- API activation verified the expected release identity and healthy database; Roofing/Sales admin workspace, shared authentication and route isolation smoke checks passed. Matching rollback artifacts were retained. SMTP transport verification passed with the upgraded library, without sending another email.
- Independent HTTPS verification after deployment returned release `59b5b8bfa86f5d93b15300eda790848a59fe67c8` and `services.database=healthy`. Login, public payment return and demo Stripe routes returned 200, unknown-route probe returned 404, CSP/HSTS headers were present, and invoices/Stripe status/Connect status returned 401 without authentication. Checkout CORS preflight returned 204 for the Roofing origin and allowed `Idempotency-Key`.
- Production browser verification opened the public payment-return page, confirmed neutral pending-confirmation wording, and confirmed direct protected payment-settings access redirects to login. The first-visit demo selector appeared; the corrected demo Stripe preview rendered and Connect Stripe showed the demo-disabled toast. Mobile screenshot/DOM check at 390px confirmed document width 390px and readable controls/CTA. Temporary viewport override was reset.
- After dependency updates, the seven-suite Stripe local PostgreSQL/mocked-provider run passed 110/110 on exact Node 20.20.0. The rebuilt local HTTP/PostgreSQL harness also passed 117/117 again and cleaned its synthetic tenants/users. These are not live Stripe-provider tests.

The application release and migrations are live. Stripe payments and paid-AI gates remain disabled pending their separate credential/provider verification. No live charges, wallet funding, production invoice creation or customer messages were triggered by the smoke checks. Remaining provider/device, historical empty-database migration, build-tool advisory and recursive lint boundaries above still apply; this is not unconditional launch approval for every module.

## Users Add Action Follow-Up

- Reproduced on the authenticated production `/users` page: the shared header's Add User opened the global command palette and displayed "Choose what to create". The page-level Add New User already opened the form. This was a missing scoped header action, not evidence of a failed deployment.
- Connected the header and global create shortcut to `zodo:users-create`, using the existing form and current `users.create` permission. Invite actions also recheck permissions; create/update submission checks current access again. Demo routes continue using their existing isolated service adapter.
- Failed user saves now preserve the open form and entered values. Removed the frontend's fixed account password; the existing backend generates a unique password when omitted. Invitation transport failure no longer claims successful email delivery or exposes a temporary password in a toast.
- Raised the Add User dialog's close control above its sticky heading, and added an accessible name/tooltip to header secondary actions when their text is hidden at tablet widths.
- Added 14 React interaction regressions: production/demo header, shortcut, mobile create, edit/create reset, separate invitation dialog, create permissions and revocation, listener cleanup, failed-save retry, no-email payload, and truthful email failure feedback. Focused Users and adjacent employee coverage passed 35/35; full frontend regression passed 675/675, zero failures/skips. TypeScript, targeted ESLint and production build passed.
- Local browser checks used the synthetic QA workspace, not production account creation: header open/cancel/reopen, actual Ctrl+N, mobile floating create button, visible close control, tablet dialog, desktop at 1440px, tablet at 768px and mobile at 390px. Tablet/mobile document width matched the viewport, and the dialog remained scrollable. No invitations or new production users were created during these checks.
- An additional local browser submission using an existing synthetic email was rejected by the QA backend; the form stayed open with its entered name/email. The email option was off, and no new account or mail resulted. The real demo Users page also opened the form after dismissing its welcome toast.
- Deployed application release `9878c3a9de9498ad6fcd45c1aef0ae6abb233e02` through [run 37347676464](https://github.com/YoursoftDigitalCanada/Your-soft-digital-CRM/actions/runs/37347676464), which completed successfully on 2026-10-05. VPS checks passed all 675 frontend tests with zero failures/skips, TypeScript, production build (31.06 seconds), deployment helpers, backend/admin smoke checks and SMTP transport verification without sending mail. Database schema was up to date with no pending migrations. Independent health verification returned the exact release and a healthy database.
- After reloading and signing in on production, clicked the actual header Add User and verified the Add New User dialog, Close, Cancel and Ctrl+N reopening. On production at 390px, the floating create control opened the same form; screenshot and DOM checks confirmed a visible close button, a 390px-wide document, and a dialog contained within the viewport. No production account creation, invitations or customer-data edits were performed. Temporary viewport overrides were reset.
