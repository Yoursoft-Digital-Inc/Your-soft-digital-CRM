# TK0104 / TK0106 Handoff

Status: implementation FROZEN for parent integrated review/build. All edits are directly in `/Users/lucifer/.codex/worktrees/zodo-settings-loading-nav-fix`. No commit, push, deployment, production mutation, migration, live cross-tenant test, CUA, dependency install, or user-file cleanup was performed.

## TK0104: Actual Profile Identity

- New display-only `useWorkspaceProfile` reads validated name/email/initials from stored user facts and role from the current stored employee membership. A legacy user-level admin label cannot override a staff membership. Missing or malformed storage falls back to My account / Member, never Administrator.
- Shared command bar, mail (both profile header blocks and greeting), dashboard, ecommerce, file manager, users, clients, client contacts, Kanban and SettingsDropdown now use the same profile reader. It reacts to storage and auth-access events; explicit Demo Admin behavior remains separate.
- Long profile name/role labels are bounded and truncated with full-value titles. The actual mailbox profile JSX retains its original settings click action.
- Noether (`01a0b999-a864-7b00-9e8d-99255806b63a`) confirmed no overlapping mailbox edits. LetterBox changes are profile-only; no modal, mail handler or shared-style edits.
- Final scoped grep found no SAdmin / Administrator / R2 profile placeholders. Legitimate Admin role options, demo records, and customer/example names were preserved.

## TK0106: Complete Counts

- Role and employee reads enumerate all pages using `meta.page`, `meta.limit`, and `meta.total`; requests stay within the existing 100-role limit. Tests include 0, 100, 101, 200, 205 and 251 records, plus a lower server page size.
- Missing metadata, duplicate rows, changed totals/page size, incomplete pages and failed later pages reject the result rather than displaying a partial total. Malformed role assignment counts are rejected rather than converted to zero.
- Both backend lists now have an ID ordering tie-breaker. Role employee counts explicitly include only employees from the same tenant. List and total filters remain tenant-scoped.
- Access-context changes cancel/clear previous loads and ignore late responses. Employee 403/outage states are explicit and do not erase authorized role aggregates. Failed role/catalog reads hide totals instead of showing fabricated zeroes.
- The existing five-category chart plus Other now finishes at exactly 100% using cumulative counts. The 148-permission / 34-module fixture verifies the whole denominator: five named groups plus Other sum to 148. In this synthetic distribution, Other is 123 (83.1%); that distribution is not asserted to be production's distribution.

### Count Definitions

- Total Roles: all roles belonging to the current tenant, including system roles.
- Custom Roles: current-tenant roles whose `isSystemRole` is false.
- Total Permissions: distinct records in the system permission catalog returned by the existing roles.view-protected endpoint, not current-user grants or a sum of role grants.
- Users Assigned: sum of tenant-filtered role employee counts. This counts staff/employee memberships attached to roles, including inactive members. It excludes unassigned staff and user accounts without an employee membership. The card now says Staff with roles.
- User Assignments list total: all accessible current-tenant employee records, including unassigned/inactive members. Search filters do not change dashboard totals.
- Parent supplied read-only live baseline: 4 roles, 6 employees, 148 permissions, 34 modules. A matching-size fixture deliberately has 5 assigned + 1 unassigned staff to prove assigned counts are not assumed equal to total staff. The actual live assigned total still comes from the role counts, not an assumed 6.
- Offset pagination is not a database snapshot: detected changes fail closed for retry. Stable ordering and duplicate/total checks do not claim transactional consistency across all page requests during concurrent edits.

## Related Permission Safety Fix

Parent explicitly included this discovered hole in scope. GET `/permissions/roles/:roleId` and POST `/permissions/roles/:roleId/assign` now pass `req.context.tenantId` from controller to service/repository. Caller-supplied tenant fields are not used.

Reads assert ownership and apply a role-to-tenant filter. Assignment asserts ownership before validating IDs, then rechecks ownership inside a Prisma transaction before deleting/recreating grants. Delete/read queries in that transaction also include the tenant relation filter. Missing tenant context fails closed before Prisma can omit a filter. Existing roles.view / roles.assign-permissions guards are unchanged; no auth middleware was edited.

Mock regressions verify cross-tenant and nonexistent-role denial before permission reads, ID validation and destructive writes; empty clear requests; missing tenant; a failed transactional ownership recheck; invalid permission IDs; no permission escalation from roles.view; trusted controller tenant binding; authorized same-tenant reads/assignments; and transaction error propagation. No production cross-tenant request was made. Transaction tests use mocks, not a live database rollback/concurrency exercise.

## Test Evidence

- PASS: `cd frontend && node --test tests/roles-header.test.mjs`: **55/55**, final run 2.950 s. Includes rendered command-bar states, pagination/rendered-dashboard cases, count definitions, stale access, and source regression checks for all ten profile consumers.
- PASS: `cd backend && npx jest --runInBand --no-cache tests/unit/roles-dashboard.spec.ts tests/unit/permission.middleware.spec.ts`: **12/12**, 2 suites, 14.532 s. Both suites also passed during the subsequent three-suite attempt.
- PASS: `cd backend && npx jest --runInBand --no-cache tests/unit/permissions-isolation.spec.ts`: **22/22**, 11.667 s, after correcting a test parameterization typing error. **34 unique backend tests pass across these scoped suites.**
- PASS: `cd frontend && node tests/roles-header.browser.mjs`: isolated in-memory component harness using existing installed Chrome. All API data mocked; nonlocal requests blocked. Desktop shared/mail profile identity and truncation, original mailbox click, full 205-role/251-staff pagination, 148/34 chart denominator, mobile DOM totals, and zero page errors checked. No trace or video.
- Browser harness tests actual extracted mailbox profile JSX, not the entire LetterBox page/modal. It is not a replacement for parent full-app/live QA. The existing chart rail is hidden below 992px; mobile checks assert totals in DOM, not visible chart rendering. The mobile screenshot contains harness-only mailbox-container whitespace and is not full-app mobile acceptance evidence.
- Desktop component screenshot: `frontend/test-results/roles-header-desktop.png`. Mobile harness artifact: `frontend/test-results/roles-header-mobile.png`. Both are small local generated artifacts, not source changes.
- PASS: `git diff --check` before handoff.
- NOT GREEN: `cd frontend && npx tsc --noEmit -p tsconfig.app.json --incremental false` reports broader project errors (booking props, Sidebar types, Users non-header types, missing dependencies/contracts and other existing modules). This is not claimed as a passing type check. No full production build run here; parent owns integration/build.
- Disk fell to ~321 MiB available during verification. No further full builds, dependency installs or broad test runs were started; owned test/browser processes finished and closed.

## Scoped Files

Paths below are relative to the worktree root above. Preserve other agents' shared-worktree changes.

- `frontend/src/components/useWorkspaceProfile.ts` (new)
- `frontend/src/components/WorkspaceCommandBar.tsx`
- `frontend/src/components/SettingsDropdown.tsx`
- `frontend/src/pages/LetterBoxPage.tsx` (profile-only)
- `frontend/src/pages/Index.tsx` (profile-only)
- `frontend/src/pages/Ecommerce.tsx` (profile-only)
- `frontend/src/pages/FileManager.tsx` (profile-only)
- `frontend/src/pages/Users.tsx` (profile-only; also an existing consumer of the improved roles API)
- `frontend/src/pages/ClientList.tsx` (profile-only)
- `frontend/src/pages/ClientContactList.tsx` (profile-only)
- `frontend/src/pages/Kanban.tsx` (profile-only)
- `frontend/src/pages/roles/RolesPage.tsx`
- `frontend/src/pages/roles/roles-api.ts`
- `backend/src/modules/roles/roles.repository.ts`
- `backend/src/modules/employees/employees.repository.ts` (ordering tie-breaker only)
- `backend/src/modules/permissions/permissions.controller.ts`
- `backend/src/modules/permissions/permissions.service.ts`
- `backend/src/modules/permissions/permissions.repository.ts`
- `frontend/tests/roles-header.test.mjs` (new)
- `frontend/tests/roles-header.browser.mjs` (new)
- `backend/tests/unit/roles-dashboard.spec.ts` (new)
- `backend/tests/unit/permissions-isolation.spec.ts` (new)
- `docs/roles-header-ticket-handoff.md` (this file)

No edits by this task to auth/security middleware, SettingsPage, Onboarding, shared styles, Prisma schema, or deployment files. Those currently have unrelated edits owned by other workers. Parent owns final integrated review/build, live read-only verification, commit and deployment decisions.
