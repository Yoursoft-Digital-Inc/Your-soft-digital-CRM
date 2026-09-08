# Zodo admin UI redesign

This work updates the administration app in `admin-panel/`, which serves the account-management experience at `admin.zodo.ca`. The customer CRM in `frontend/` is a separate application. The four-color redesign was deployed successfully on September 8, 2026 at 17:58 UTC. See `deployment/ADMIN_RELEASE.md` in the repository root for the release and rollback record.

## Run the local review environment

Use two terminals, both in `admin-panel/`. Use the existing installed dependencies; if needed, restore this package's locked dependencies with `npm ci` first.

Start the synthetic API in the first terminal:

```sh
node scripts/ui-fixture-server.mjs
```

Start the actual Vite application against that API in the second terminal:

```sh
VITE_API_URL=http://127.0.0.1:4185/api/v1/admin npm run dev -- --host 127.0.0.1 --port 4184 --strictPort
```

Open `http://127.0.0.1:4184/login` and sign in through the form:

| Field | Fixture value |
| --- | --- |
| Email | `review@example.test` |
| Password | `ui-review-only` |
| Signed-in name | `UI Fixture Admin` |

The environment assignment applies to that Vite process. It does not edit a checked-in environment file or change the production API configuration. Keep it present when starting the local fixture review: the app's default API base points to the live service. Use Ctrl+C in each terminal to stop the review environment.

For the optimized preview used in the final browser checks, keep the fixture server running, stop the development server, and run these commands from `admin-panel/`:

```sh
VITE_API_URL=http://127.0.0.1:4185/api/v1/admin npm run build -- --outDir ../output/admin-ui-review-2026-09-08/fixture-build
npm run preview -- --host 127.0.0.1 --port 4184 --strictPort --outDir ../output/admin-ui-review-2026-09-08/fixture-build
```

This builds the real application with its API base pointing to the local fixture and serves the compiled assets at the same review URL. The fixture build is for local review only. Final asset inspection confirmed that the normal `dist/` build retains `https://api.zodo.ca/api/v1/admin`, while this separate fixture build uses loopback port 4185. No `.env` or package files were changed. At handoff, this optimized preview is open on port 4184 and the development server has been stopped.

## Fixture boundaries

`scripts/ui-fixture-server.mjs` is a standalone diagnostic server using Node's built-in HTTP module. It is not imported by the application, contains no database or backend imports, and makes no outbound requests. It always binds to `127.0.0.1:4185`.

The server exposes synthetic GET responses, a fake `POST /auth/login` for exercising the real login form, and OPTIONS preflight responses. Every other mutation returns HTTP 405. Account suspension, activation, cancellation, ticket assignment, replies, and other writes cannot change the fixture records or reach production through this server. Opening a confirmation dialog is supported; submitting it produces the expected read-only fixture error.

All company contact domains use `.test`. The server announces `LOCAL UI FIXTURE ONLY` on startup and returns `X-UI-Fixture: synthetic-local-only`. The fixture session token has no production authority. Charts and health indicators in this environment are illustrative data, not measurements of the live platform.

The fixed fixture snapshot is September 8, 2026. It includes 19 accounts: 1 active, 17 on trial, and 1 suspended. Subscription totals are derived separately from actual fixture subscription records; one account has no subscription. The list supports name/slug search, status/plan/billing filters, newest-first ordering, and pagination. The default account-directory page size is 20, so all 19 fixtures fit on one page; the API can exercise multiple pages with `limit=5`.

Useful review paths:

| Route | Available review data |
| --- | --- |
| `/` | Overview metrics, account-health breakdown, recent accounts, CSV export |
| `/tenants` | Account directory, search, status filters, empty-filter results |
| `/tenants?status=TRIAL` | Seventeen trial accounts |
| `/tenants?status=CANCELLED` | Empty status-filter result |
| `/tenants/fixture-account-01` | Northline Roofing: four users, storage usage, paid subscription, wallet |
| `/tenants/fixture-account-01?view=team` | Verified/unverified users, roles, last sign-in, profile details |
| `/tenants/fixture-account-01?view=billing` | Subscription schedule and four wallet transactions |
| `/tenants/fixture-account-18?view=billing` | Account without a subscription or wallet transactions |
| `/tenants/fixture-account-19` | Suspended account and expired subscription |
| `/revenue` | Revenue totals, plan/cycle breakdowns, top-paying accounts |
| `/subscriptions` | Subscription status, renewals, conversion, failed-payment data |
| `/system` | Synthetic server, memory, database, API, and record counts |
| `/support-tickets` | Eight tickets across five statuses, support team, conversations, internal note |

The support stream returns a fixture `connected` event and periodic pings. It does not relay real events. The fixture also covers profile, audit-log, and individual support-ticket GET contracts. This route matrix describes available coverage, not completed browser-test results.

## UI and interaction architecture

`src/App.tsx` owns a persistent administration shell with grouped navigation, a collapsible desktop sidebar, a mobile navigation overlay, breadcrumbs, and a workspace search dialog. The search dialog offers route navigation and links into the account directory using its `q` query parameter. Route components load through `React.lazy` and a `Suspense` fallback rather than entering one eagerly imported route bundle.

`src/index.css` provides the shared light workspace, white surfaces, four-color Zodo brand tokens, accessible blue actions, typography, buttons, status badges, responsive shell, focus treatment, and reduced-motion rules. Account-specific layout and interaction styles live in `src/accounts.css`.

`src/Dashboard.tsx` groups platform metrics, account health, attention links, and recent accounts. Status links open the corresponding account filter. Refresh uses the existing metrics and tenant endpoints; CSV export downloads displayed metrics locally.

`src/Tenants.tsx` presents a seven-column account directory with semantic account links, readable contact and plan details, status badges, and pagination. Search is debounced and follows the backend's supported account-name/slug search. Search, status, and page live in URL parameters (`q`, `status`, `page`); changing a filter returns to page one. Requests ignore obsolete responses, and the view distinguishes loading, network failure, empty directory, and no matching results. Links carry the directory URL so the detail screen can return to the previous filters.

`src/TenantDetail.tsx` organizes account information into Overview, Team, and Billing & wallet tabs. The tab selection uses the `view` query parameter, and tabs support arrow/Home/End keyboard navigation. The screen includes local team search, expandable profile details, storage meters, company contact links, a logo fallback, and visible request/action errors. Native dialogs provide labelled status confirmations and retain the dialog when an operation fails.

The existing backend contracts remain authoritative. In particular, `DELETE /tenants/:id` only marks the tenant `CANCELLED`; it does not cancel the subscription or erase account records. The UI therefore calls this action **Mark account cancelled** and explains its effect before confirmation. Suspend and activate keep their existing PUT endpoints.

`src/Login.tsx` provides associated input labels, browser autocomplete, password visibility, disabled submission while pending, and visible authentication feedback. The API interceptor clears local session data on a 401 while allowing a failed login to remain on the form so its error can be read.

`src/Revenue.tsx`, `src/Subscriptions.tsx`, and `src/SystemHealth.tsx` use consistent reporting surfaces, refresh controls, initial loading feedback, visible errors, and last-successful-data states. Revenue includes searchable top accounts and links into the account directory. System health labels API latency as an estimate from the database check and labels the last-24-hours audit count as audit activity rather than an error rate.

`src/SupportTickets.tsx` provides list and board views, status/priority/assignee filters, search across loaded tickets, and incremental page loading. Ticket details use a native dialog with public replies, internal notes, attachments, assignment, and status controls. Per-ticket reply and note drafts survive closing and reopening a conversation within the page. Failed mutations preserve drafts and require a successful refresh before retrying. SSE updates and periodic refreshes reconcile ticket snapshots; the UI uses the backend's existing activity DTO for the conversation. Ticket deletion is a backend soft-delete, so the confirmation describes removing the ticket from inbox views while retaining server records.

All routes remain connected to the existing API endpoints. Backend schema migrations and performance/network fixes to the separate customer CRM are outside this UI change.

## Validation

Run from `admin-panel/`:

```sh
node --check scripts/ui-fixture-server.mjs
node scripts/ui-fixture-smoke.mjs
npm run build
npm run lint
```

Run the smoke command while the fixture server is active. `scripts/ui-fixture-smoke.mjs` accepts no remote-origin override, rejects redirects, and verifies the fixture response header and metadata before its fake login and mutation-guard checks.

The fixture syntax check and the reusable local API contract smoke check have passed during implementation. The smoke check exercised fake login, the GET response shapes, consistent account/revenue totals, search/filter/pagination, rich account detail, support data, SSE connection, and HTTP 405 mutation guards. It confirmed that attempted fixture mutations leave the account and ticket records unchanged.

Final `npm run build` and `npm run lint` passed for the admin package. The optimized fixture build and reusable fixture smoke script also passed. The final whitespace check passed. Existing unrelated changes in the separate `frontend/` application were left untouched.

The following checks have completed in the browser using the actual application connected to the local fixture API:

| Area | Completed check |
| --- | --- |
| Optimized routes | Opened Overview, Accounts, Revenue, Subscriptions, System health, and Support inbox from the compiled fixture build. Each expected heading rendered; the captured warning/error list for this route loop was empty. |
| Authentication | Signed in through the form and signed out. Invalid credentials returned HTTP 401 with the error remaining visible on the form; a subsequent valid retry succeeded. |
| Workspace search | Searched for `Northline` in the command dialog and opened the account directory with one matching result. |
| Revenue account link | Searched top accounts for `Silverbrook`; its account action opened the directory with `Silverbrook Services` in the search field and exactly one matching data row. |
| Account filters | Selected `Cancelled` on desktop and verified the empty filtered-result state. |
| Team | Opened the account Team tab and searched for `Jamie`, producing one member. |
| Billing | Opened Billing & wallet and verified the fixture subscription and wallet data rendered. |
| Detail navigation | Used arrow keys to change tabs. After switching tabs, the All accounts link retained the original filtered directory URL. |
| Confirmation dialog | Opened the Suspend account dialog and safely dismissed it. No account mutation was submitted during this browser check. |
| Desktop navigation | Collapsed the sidebar and verified its width was 76 px. |
| Mobile containment | At a 390 × 844 viewport, all six main routes—Overview, Accounts, Revenue, Subscriptions, System health, and Support inbox list—had a document `scrollWidth` of 390 px. Revenue was rechecked on the optimized build after its containment adjustment. Wide tables scroll within their own regions. |
| Mobile keyboard navigation | Opening the drawer moved focus to Close menu; Shift+Tab wrapped to Sign out; Escape closed the drawer and returned focus to Open navigation. |
| Support filters and board | Open status returned two tickets; searching `SUP-1046` returned one. Board view displayed five status groups containing eight tickets. |
| Support drafts | Public-reply and internal-note drafts remained associated with their ticket after closing and reopening its dialog. |
| Support failure recovery | A fake reply returned the fixture's expected HTTP 405. The draft remained intact and Send stayed disabled until a successful Refresh reconciled the conversation and re-enabled it. No reply reached a real customer. |
| Support deletion confirmation | Opened the deletion confirmation and selected Keep ticket. No deletion was submitted in this browser check. |
| Mobile support detail | The ticket dialog fit the 390 × 844 viewport without document overflow, and its message composer remained reachable by scrolling. |

Screenshots are saved in the repository's `output/admin-ui-review-2026-09-08/` directory. Captures include the desktop login, overview, account detail, revenue, subscriptions, system health, support list/board/detail, and the mobile overview, accounts, reporting screens, support list, and ticket detail. `before-overview.png` records the earlier appearance. Key examples are `overview-desktop.png`, `overview-mobile.png`, `account-desktop.png`, `support-desktop.png`, and `support-detail-mobile.png`.

All authenticated interaction checks above used synthetic fixture data. Successful mutations were not exercised against the real backend; the fixture intentionally rejects them. This local review did not measure real production page-load performance or validate live API health. The later production deployment and live read-only checks are recorded in `deployment/ADMIN_RELEASE.md` in the repository root.

## Four-color brand update

The follow-up theme applies all four colors from the supplied Zodo SVG together, rather than selecting just one palette. The original vector is now `public/zodo-mark.svg` and `public/favicon.svg`, with the mark used in the sidebar and both login layouts.

| Brand color | Exact source | UI role | Small-text ink | Soft surface |
| --- | --- | --- | --- | --- |
| Blue | `#01ACE2` | Navigation, primary interactions, open tickets, reporting | `#006F96` | `#E7F6FD` |
| Green | `#67B52F` | Active accounts, healthy services, resolved tickets, positive metrics | `#3E781D` | `#EEF7E8` |
| Orange | `#F87B01` | Work in progress, suspended/expired accounts, billing attention | `#A94700` | `#FFF0E1` |
| Yellow | `#FDBF02` | Trials, waiting tickets, internal notes, highlights | `#825600` | `#FFF6D5` |

White surfaces and blue-gray neutrals keep dense CRM content readable. A narrow four-segment header strip and the overview metric accents bring the complete palette together. Charts retain the original vivid fills; revenue bars have a darker boundary. Labels and numbers accompany status colors. Destructive actions and urgent errors remain red, distinct from orange and yellow attention states.

Primary buttons use `#007BA6` (`#00648A` on hover) to support white text. `node scripts/brand-contrast-check.mjs` checks the four exact source hex values and ten text/background pairings, resolving simple CSS variable aliases directly from `src/index.css`. All 14 checks pass; the lowest checked ratio is 4.79:1. This token check is not a complete accessibility audit. The support composer focus outline was also verified in the browser as `rgb(0, 111, 150)`.

The final normal build, separate optimized fixture build, lint, and fixture smoke checks pass. The compiled fixture was reviewed across all six main routes at 1440px and 390px widths; document width matched viewport width for every route. The support detail dialog measured 390 × 844 at the mobile breakpoint. Mobile drawer focus moved to Close menu, wrapped backward to Sign out, and returned to Open navigation on Escape.

Current theme screenshots are in `output/admin-four-color-review/`. To run this updated optimized review, keep the fixture API running, stop any existing Vite server on 4184, and use:

```sh
VITE_API_URL=http://127.0.0.1:4185/api/v1/admin npm run build -- --outDir ../output/admin-four-color-review/fixture-build
npm run preview -- --host 127.0.0.1 --port 4184 --strictPort --outDir ../output/admin-four-color-review/fixture-build
```

This follow-up changes presentation and branding only; API contracts, authentication, and account/support operations remain unchanged. It is now live at `admin.zodo.ca`. The backend, database, customer CRM, and corporate site were not changed or restarted during the admin-only deployment.
