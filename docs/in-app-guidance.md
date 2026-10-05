# In-App Guidance

## Discovery and Integration Map

The application uses Vite, React 18, React Router, an Axios service client, existing
Radix/shadcn dialogs and tooltips, and Playwright with axe. The original demo tour
was route-driven and did not wait for action success. It has been replaced at the
rendering/entry boundary by the shared guidance engine, not a second CRM.

| Existing surface | Integration |
| --- | --- |
| `frontend/src/App.tsx` | Mount guidance only in the authenticated/demo CRM shell; retain all existing route guards and mandatory onboarding. |
| `frontend/src/lib/access-control.ts` and `enabled-features.ts` | Reuse permission, subscription-feature, and access-change subscriptions. |
| `frontend/src/pages/Onboarding.tsx` | Queue the optional welcome offer only after successful workspace setup. |
| `frontend/src/components/Sidebar.tsx` and `pages/HelpCenter.tsx` | Persistent Product Tour entry, including the mobile drawer. |
| `frontend/src/pages/Index.tsx` | Dashboard checklist and real search/notification targets. |
| `frontend/src/services/api/http-client.ts` | Observe requests and successful/error responses without issuing requests or changing payloads. Existing demo interception runs first. |
| Existing lead/task/job/finance forms and services | Preserve validation, confirmations, API calls, errors, tenant context, and authorization. Add stable target markers only. |
| `frontend/src/features/demo/DemoContext.tsx` | Existing experience selector starts the matching shared tour. |

## Implementation Checklist

- [x] Inspect routing, permissions, mandatory setup, shell, API services, demo safety, and tests.
- [x] Create six configuration-driven, role-aware tours using existing UI components.
- [x] Add welcome, Help/sidebar entry, resume/restart, skip/close, and completion states.
- [x] Gate action steps on successful operations, not clicks; retain failure/retry states.
- [x] Add contextual coach marks and a genuinely completed-action checklist.
- [x] Scope and version progress; keep demo state separate.
- [x] Support dialogs, route transitions, unavailable targets, keyboard dismissal, and reduced motion.
- [x] Verify all six paths at 1440, 768, and 390 pixels with mocked/local data.
- [x] Verify real action success/failure with mocked production APIs and zero live mutations.
- [x] Finish final regression/build and manual review; record results below.

## Architecture

`frontend/src/features/guidance/tours.ts` defines stable tour and step IDs, routes,
targets, required permissions/features, completion signals, and optional previews.
`GuidanceRoot.tsx` renders the catalog, welcome, coach, checklist, and completion
dialog in the existing shell. No tour library or new dependency was installed.

Targets are found after actual DOM changes using MutationObserver; positioning
responds to resize, scroll, and visual viewport changes. Existing modal dialogs
receive inline, scrollable guidance inside their own focus boundary. A card that
cannot fit around its target falls back to normal document flow. Missing controls
offer retry/skip instead of a fabricated target. Only modal catalog/welcome surfaces
trap focus; ordinary guidance is non-modal.

`events.ts` observes the existing Axios request/response lifecycle. A WeakMap binds
each request to its initiating user/workspace and operation. Only a successful
response for that same scope completes an action. Failures keep the step incomplete.
Demo lead/task/card handlers emit success only after their local state operation.

Action signals cover lead creation/conversion, task creation, crew assignment,
scheduling, Kanban status updates, and estimate creation. Draft jobs and unrelated
requests do not count. A preview or skipped step never completes a checklist item.

### Tours

| Tour | Flow |
| --- | --- |
| Getting Started | Dashboard, navigation, real search, notifications, Help |
| Sales CRM | Save lead, open details, save follow-up task, confirmed conversion or preview, clients |
| Job Management | Jobs, crew save or preview, files, schedule save or preview, saved Kanban move |
| Finance | Open estimate, approval preview, open invoice, payment status |
| Roofing Tools | AI inputs/credit warning, inspections, claims, files, estimates |
| Team Administration | Employees, invitation preview, users, roles, settings |

No tour automatically submits a form, sends a message, invites an employee,
processes payment, uploads a file, or invokes paid AI. Consequential actions retain
the existing CRM controls and confirmations; preview and skip paths are available.

### Persistence

Production: `localStorage`, key
`zodo:guidance:v1:<encoded-workspace-id>:<encoded-user-id>`.
Demo: `sessionStorage`, key `zodo:guidance:v1:demo`.
This follows the application's browser-persisted onboarding/preferences pattern.
It is intentionally browser-local, not cross-device synchronization or a report
of historical backend activity. The checklist labels this scope explicitly.
Storage failure falls back to memory without blocking CRM usage.

Stable step IDs preserve outcomes when definitions change. Definition versions and
the storage schema version are distinct. Restarting a tour resets its steps, not
the user's genuine checklist milestones. Switching workspace or logging out cannot
apply a late request to the new user's guidance.

## Additional Fixes Found During Verification

- Failed production Kanban creates/updates no longer fabricate successful local
  cards or moves. Failed moves retain the prior stage and show an error toast.
- The demo lead detail action no longer navigates into an authenticated production
  record route; the existing sample detail panel stays available.
- The mobile Help wrapper no longer clips/double-offsets its sticky header over the
  Product Tour entry.
- Lead table detail buttons now support keyboard activation.

## Verification Commands

Run from `frontend`:

```sh
npm run test:guidance
npm run test:guidance:e2e
node --test --test-concurrency=1 tests/*.test.mjs
npx eslint src/features/guidance e2e/specs/guidance.spec.ts playwright.guidance.config.ts
npx tsc --noEmit --pretty false -p tsconfig.app.json
npm run build
```

The focused browser config uses installed Chrome, local port 4298, no recordings,
one worker, and service workers disabled. Guidance browser tests mock API requests,
block unrecognized mutations and external resources, and close websocket attempts.
No production account credentials or customer data are used.

## Results

Final verification on 2026-10-01:

| Check | Result |
| --- | --- |
| Node regression suite | 116 passed, 0 failed, including 11 guidance unit tests |
| Guidance Playwright suite | 16 passed, 0 failed, 1.3 minutes |
| Updated public-demo regression cases | 3 passed, 0 failed, 15.3 seconds |
| Focused ESLint | 0 errors, 0 warnings |
| Guidance TypeScript program | 6 entry modules and their dependencies, 0 diagnostics |
| Production build | PASS, 4324 modules, 7.96 seconds |
| `git diff --check` | PASS |
| Repository-wide TypeScript | BLOCKED by 174 pre-existing diagnostics, also 174 at HEAD |

The baseline comparison compiled the prior versions of modified source files
without changing the checkout. The only diagnostic text differences were union
member ordering in unchanged Notifications/Projects files; no new type errors were
introduced. The existing global errors are not hidden by the focused check.

Manual browser checks: Help catalog; Sales start; mobile lead wizard; actual local
lead save unlocking Next; opening a mobile lead detail drawer; desktop estimate
preview; Finance approval preview and navigation into invoices; tablet and mobile
invoice preview; Finance completion. Visually inspected 1440x1000, 768x1024, and
390x844 layouts. The compact dialog coach shows its navigation controls without
covering the form or preview. Reset the temporary viewport after checking.

Automated tests exercise all six tours at 1440/768/390, previews, task failure/retry,
Kanban failure/retry, lead conversion confirmation/failure/retry, refresh/resume,
permission changes, workspace changes, logout, unavailable targets, restart,
checklist persistence, and focused axe checks on the catalog and coach. The three
public-demo cases cover sample interactions and mutation protection, all experience
entry points, and the existing conversion completion screen.

The accessibility scan waits for the real dialog opacity to reach 1 rather than
sampling its fade-in. Reduced-motion mode disables guidance modal animation. All
action tests use local data or mocked production API responses.

Local preview: `http://127.0.0.1:4298/demo/help`. Choose **Product Tour**. The preview
server is detached from the test runner and bound only to localhost. Its API origin
is also localhost, so this preview is not configured to log in to production.

Deployment has not been performed for this task. Live production mutations, live
paid AI, real invitations, and real payment processing are deliberately not tested.
