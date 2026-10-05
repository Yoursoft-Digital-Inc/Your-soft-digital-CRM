# Settings, Security, Roles, and Header Handoff

Worktree: `/Users/lucifer/.codex/worktrees/zodo-settings-loading-nav-fix`

## Current TK-0101 / TK-0103 / TK-0109 Handoff: Ready and Frozen

This section supersedes the historical TK-0101 deferral below. Current scoped source and tests are frozen for parent integration. No commit, push, migration application, deployment, production activation, credential change, or CUA was performed. Recovery archives under `tmp/deferred-two-step*` remain untouched. The archived patch was inspected, not applied wholesale.

### TK-0101: Explicit Verified Activation

- The additive migration is `backend/prisma/migrations/20260919140000_verified_two_step_activation/migration.sql`. It creates `TwoStepChallenge` and adds nullable `TenantSettings.mfaActivationId` (TEXT), `mfaActivatedAt` (TIMESTAMP(3)), and `mfaActivatedBy` (TEXT). There is NO legacy-policy backfill, data update, or automatic activation.
- Effective enforcement requires all three server-owned activation fields. Existing boolean/string `enforce2FA` / `requireMfa` values remain stored but inert; the Settings DTO reports actual enforcement, not those old flags. Unrelated settings saves preserve old flags.
- Enabling requires Settings confirmation, authenticated `settings.update` permission, delivery of an OTP to the account email, and OTP verification bound to the initiating user, tenant, and session. Verification issues a short-lived activation proof in signed tokens; the subsequent confirmed security save claims that proof once and writes the activation fields plus an AuditLog atomically. Generic and security-specific settings endpoints both go through this gate. Cancel before verification/save changes no policy.
- OTPs use keyed hashes, five-minute expiry, five attempts, atomic single consumption, purpose separation, delivery-success gating, and a five-per-15-minute per-user issuance quota serialized by a database row lock. No code is returned or logged by this implementation. Failed delivery does not activate settings or issue auth tokens.
- Password, social, and target-tenant sign-ins return a token-free challenge when active. OTP completion rechecks account/email, membership, tenant status, IP restrictions, and current policy version. Access and refresh enforce policy-version proof; refresh preserves the original verification time and idle deadline, and drops activation privilege. Optional auth does not grant context to unverified tokens. Re-enabling creates a new policy version, rejecting old proofs and sessions.
- No frontend switch-tenant caller was found. External API consumers must handle the `twoStepRequired` response from switch-tenant, as from login/social exchange. Existing source-workspace authentication is not replaced before the target challenge completes.
- Parent's read-only evidence: authorized tenant has enforce2FA=false, timeout=300, passwordMinLength=8, empty IP list; previous deployment logged GLOBAL_MAIL_READY/SMTP verified with no email sent. Other tenants were not individually audited. These are parent-reported facts, not production calls from this task.

### Counts-Only Deployment Audit

- Parent requested and owns wiring `node scripts/audit-two-step-policies.cjs` after migration/build from `backend` (or the deployed backend root).
- Exact query schema: PostgreSQL `TenantSettings.integrations` JSONB and the three nullable activation columns above. The script does not read `TwoStepChallenge`, but runtime auth requires that table from the same migration and a regenerated Prisma client.
- Output is one JSON object containing only numeric `totalSettings`, `legacyTrue`, `legacyFalse`, `legacyUnset`, `legacyOther`, `activeMarkers`, `legacyTrueInactive`, and `incompleteMarkers` counts. `legacyTrue` includes JSON boolean and string true, using `requireMfa` only as fallback. No names, IDs, email addresses, credentials, or raw records are selected or printed.
- The SQL runs in `SET TRANSACTION READ ONLY`. Unexpected query/schema/access errors produce a generic redacted error and nonzero exit status. The script was tested with mocked Prisma; it was NOT run against any live database here. Parent runs it after migration.

### TK-0103: Accessible Confirmation

- All Settings native `window.confirm` calls are replaced with `useSettingsConfirmation`, using the existing Radix AlertDialog primitives. General/company/billing/security/notifications/SMTP/IMAP/templates/logo/test-email/invite/role/remove/session-revoke actions await confirmation before requests. Billing business logic is unchanged.
- Cancel, Escape, route change, and unmount resolve false. One pending decision is supported; duplicate action/acceptance cannot resolve the promise twice. Focus returns to the initiating control. The dialog is viewport-bounded and scrollable.
- Existing TK-0100 SMTP/IMAP tests in `crm-reference-ui.spec.ts` were updated only to use the new AlertDialog rather than native dialog events. They retain masked-secret omission and exactly-one-save assertions.

### TK-0109: Existing Modal Verified

- No LetterBoxPage or mailbox-style source edits were made by this task. Harvey's profile-only changes are preserved.
- Parent live QA passed at 390x844, including internal IMAP scrolling and visible Save/Cancel. Additional mocked Playwright tests passed at 390x420 and 1366x500: dialog bounds, actual internal overflow/scrolling, Save hit testing, fixed footer access, and Cancel with no mailbox writes.

### Final Verification

- PASS: eight backend Jest suites, **106/106 tests**, 11.776s. Command: `./node_modules/.bin/jest --runInBand --no-cache tests/unit/security-enforcement.spec.ts tests/unit/security-activation.spec.ts tests/unit/two-step.service.spec.ts tests/unit/password-reset.spec.ts tests/unit/social-auth.spec.ts tests/unit/settings.manager.spec.ts tests/unit/settings.validators.spec.ts tests/unit/settings.service.spec.ts` from backend.
- PASS: frontend `node --test tests/session-security.test.mjs tests/billing-plan-selection.test.mjs`, **12/12**, including nine existing session tests and three other-agent billing tests.
- PASS: new isolated Playwright security suite, **12/12**, 47.8s; adapted SMTP/IMAP suite, **4/4**, 20.5s. Both are runnable with `./node_modules/.bin/playwright test --config playwright.security.config.ts`. All API requests are mocked and remote network is blocked; no CUA, real email, or policy mutation. Video, traces, and screenshots are disabled.
- PASS: backend `npm run build` earlier after the backend implementation; local `prisma generate` and final `git diff --check`.
- A later redundant backend build and broad frontend `tsc -p tsconfig.app.json` were intentionally interrupted as available disk fell to roughly 326 MiB. No completed frontend typecheck/build is claimed. Parent owns the final integrated builds. The new browser suite's own artifact directory was 0B when inspected; no shared/user files were deleted.
- Database concurrency/transactions are mocked, not live PostgreSQL integration tests. Real OTP delivery and explicit tenant activation were intentionally NOT exercised. Once a tenant explicitly activates, email delivery availability is a sign-in dependency; coordinated rollout and operational recovery remain parent/release responsibilities.

### Ownership Notes

New files: `two-step.service.ts`, `security-activation.ts`, the additive migration, the counts-only audit script, two backend security test files, `TwoStepDialog.tsx`, `useSettingsConfirmation.tsx`, `playwright.security.config.ts`, and `security-settings.spec.ts`. Narrow edits are in auth/JWT/middleware, settings repository/controller/routes/DTO/service, Login/AuthCallback/SettingsPage, existing security-enforcement tests, and four existing SMTP/IMAP browser cases. Other-agent billing/onboarding hunks in shared settings files were preserved. No deployment workflow edits were made by this task.

## TK-0115-Only Security Separation: Frozen

- Implementation is FROZEN. Current deployment run is limited to the parent's remaining **9 IN_PROGRESS tickets**. Parent selects the final deployment contents; no additional tickets or pagination work are being added by this task.
- TK-0115 and the assigned session/type fixes are ready for parent integration. Broad two-step enforcement (TK-0101) is DEFERRED and excluded from this release.
- Post-separation verification: **54/54 backend tests across six suites PASS**, **9/9 frontend session tests PASS**. The earlier 96-test/backend-build/frontend-build results predate this separation and are not represented as current build evidence.
- Parent reports final reduced-release checks PASS: backend build; frontend build (4,304 modules, 33.84 s); nine backend suites (90 tests, 6.282 s); nine session tests (215 ms); 31 notification/chat tests; six browser tests (48.1 s), plus eight earlier onboarding tests. These are parent-reported integration results, not additional tests run by this task.
- No source or test changes were made after the reduced backend checks; only this handoff and local recovery artifacts were finalized. Implementation is frozen for parent commit/push.
- TK-0106 roles-api pagination was NOT started and remains explicitly deferred. No pagination changes were made to `roles-api.ts` by this task.
- Complete two-step work was archived BEFORE removal. `tmp/deferred-two-step.patch` now restores the deferred changes onto the reduced checkout; `git apply --check tmp/deferred-two-step.patch` PASS. Do not stage/deploy this patch or `tmp/deferred-two-step/`.

## Safety and Scope

- No commit, deployment, database migration, production policy change, or credential change was performed.
- Signup/onboarding, billing service, chat, notification audio, and other agents' changes were preserved.
- Parent owns browser integration QA. No CUA/browser automation was used.
- This report distinguishes scoped code readiness from deployment approval. TK-0115 implementation and mock regressions are complete; parent retains deployment and browser-integration approval.

## Final TK-0115 Follow-Up

- Multi-tab idle deadlines are now server-authoritative. A hidden/stale tab confirms its deadline with `/sessions/current-status` instead of clearing shared credentials based on a local timestamp. Activity in another tab therefore preserves the shared session.
- Polling does not renew sessions. Only trusted visible browser input calls the throttled activity endpoint. Confirmed expiry/revocation signs out; offline expiry blocks cached content while retaining credentials for a later authoritative check.
- Status and activity requests are deduplicated/ordered. Delayed responses from an old token or a pre-renewal status check cannot overwrite the current session or trigger logout. The API 401 handler likewise ignores failures belonging to superseded tokens.
- Backend expiry revocation and activity renewal use conditional writes against the exact session snapshot, retrying if another tab renewed/revoked it. An expired/revoked session cannot be revived. Activity validates signed refresh-token user, tenant and session binding.
- Refresh preserves the original idle deadline, last activity and tenant binding. Optional authentication no longer grants context to revoked/expired sessions. No second-step claims are required or issued.
- SettingsPage retains the browser timer ID type fix; removal of its activation callback removes the reported unknown token/user errors. Runtime-validated `AuthApiResponse` parsing is retained for ordinary Login. The monitor's generic status type and AxiosHeaders initialization fixes are also retained.

### Final Test Evidence

- PASS, independently run after separation from `backend`: `npx jest --runInBand --no-cache tests/unit/security-enforcement.spec.ts tests/unit/password-reset.spec.ts tests/unit/social-auth.spec.ts tests/unit/settings.manager.spec.ts tests/unit/settings.validators.spec.ts tests/unit/settings.service.spec.ts`: **54/54 tests, 6/6 suites, 8.77 s**.
- The reduced security suite independently passed **35/35** on a final isolated rerun (20.65 s); these are included in the 54, not additional unique tests. It covers idle polls/boundary expiry, renewal, missing/revoked/expired/takeover/foreign sessions, renewal/revocation races, refresh preservation/bypass attempts, and account/membership/IP guards. Rollout regressions verify stored boolean/string MFA flags are not activated or mutated, and ordinary password/social login, tenant switching, authenticated access, and refresh continue with a pre-existing true policy.
- PASS, independently run after separation from `frontend`: `node --test tests/session-security.test.mjs`: **9/9 tests, 238.2555 ms**. DOM-free, no browser/network. Covers two-tab renewal, hidden-tab expiry, offline lock/recovery, late responses, token changes, polling/renewal deduplication, takeover, and typed login-response parsing.
- Earlier backend `npx tsc --noEmit` passed. Earlier frontend type checking had unrelated errors but zero scoped diagnostics. Neither full type check/build was rerun after separation; parent owns final builds. Jest compiles the reduced backend test dependencies.
- PASS: final `git diff --check`.
- No production calls, CUA, migration, commit, or deployment. Backend tests use mocked persistence/delivery with real locally signed JWTs. Database-concurrency tests are deterministic mocks, not a live PostgreSQL exercise.

### Deployment Prerequisites

- Deploy compatible frontend/backend together so activity tracking and server enforcement agree.
- TK-0115 has no new migration or mail-delivery prerequisite. The two-step model/migration/service/endpoints/UI/token claims/activation gates have been removed from the release tree, and stored policy values are untouched.
- The other agent's chat delivery-receipts migration and Prisma field remain intact; parent handles their rollout separately.
- Before any FUTURE TK-0101 rollout, audit tenant policies and platform email delivery, apply its deferred migration through an approved process, and review external switch-tenant callers. The admin tenant detail response currently omits security policy, so it cannot establish that audit on its own. No such production audit or activation was performed here.

## Ticket Status

| Ticket | Status | Saved Implementation / Evidence | Remaining Work |
| --- | --- | --- | --- |
| TK-0100 | Implemented; parent QA pending | `SettingsPage.tsx`: SMTP and IMAP use `MailboxPassword` with accessible show/hide controls. Stored masked secrets cannot be revealed; newly entered values can. Attachment was inspected and confirms the missing eye controls. | Verify both fields, independent visibility, and omission of unchanged masked passwords in mocked save requests. |
| TK-0103 | Implemented; parent QA pending | `SettingsPage.tsx`: confirmation precedes general/company/billing/security/notification/email/template saves, logo replacement, test email, invitation, role changes, removal, and session revocation. Existing cancellation confirmation retained. | Verify Cancel sends no mutation and Accept sends one. Two-step activation UI is deferred. |
| TK-0104 | Implemented; parent QA pending | `WorkspaceCommandBar.tsx`: reads stored user name/email, actual employee role, and derived initials. Reacts to auth-access and storage events. Removes Administrator/Workspace/R2 placeholders; demo preserved. | Staff, administrator, long-name, and malformed-storage rendering checks. |
| TK-0105 | Implemented; parent QA pending | Command bar dispatches `zodo:roles-create`; `RolesPage.tsx` handles it by selecting Roles and opening Create New Role instead of using generic create navigation. | Click New Role and verify URL does not change to Calendar. |
| TK-0106 | Chart defect implemented; total-count QA pending | Attachment inspected: 148 total permissions but only five small categories in legend and a misleading dominant final segment. `RolesPage.tsx` now aggregates all omitted modules into an explicit Other segment, so the chart covers the full denominator. | Parent should confirm expected role/user counts against mocked/API data. Existing role fetch is capped at 100; pagination/large-workspace totals were not fixed or verified. |
| TK-0115 | Ready for parent integration; scoped regressions PASS | Server-authoritative multi-tab idle checks, input-only renewal, conditional race-safe expiry/renewal, token-scoped response handling, offline lock/recovery, refresh preservation. Post-separation backend 54/54 and frontend 9/9 PASS. | Parent final builds/browser/deployment approval; no known scoped code blocker. |
| TK-0101 | DEFERRED; excluded from release | Full prior implementation, challenge tests, activation gates, UI, and migration are recoverable in `tmp/deferred-two-step.patch` with snapshots under `tmp/deferred-two-step/`. Recovery patch applies cleanly to this reduced checkout. | Production tenant-policy/mail audit and separately approved rollout. Existing MFA settings/UI retain baseline behavior; this release does not make them functional and must not claim TK-0101 fixed. |

## Notification Coordination

Coordinated with Bernoulli (`01a0b8d0-e3b4-7250-92ff-e9b03c642155`). The authenticated command bar now mounts `NotificationBell` with `buttonClassName="workspace-command-notification"`; demo retains its Link. Bernoulli owns the global NotificationProvider, audio, and deduplication. They confirmed compatibility and ownership of the AppRoutes wrapper.

## Retained Security Files

- `backend/src/modules/settings/security-policy.ts`: normalized timeout and effective deadline only.
- `backend/src/modules/auth/auth.service.ts`: refresh context/idle preservation and active-user/IP guards during workspace switching.
- `backend/src/common/middleware/auth.middleware.ts`: session validity, read-only polling, race-safe timeout revocation, optional-auth guard.
- `backend/src/modules/sessions/sessions.controller.ts`, `sessions.routes.ts`, `sessions.service.ts`: activity endpoint and status deadline.
- `backend/src/modules/settings/settings.constants.ts`: existing shared security defaults retained.
- `frontend/src/pages/Login.tsx`, `frontend/src/pages/settings/SettingsPage.tsx`: typed ordinary login response and retained timer/other settings fixes; no two-step UI.
- `frontend/src/components/SessionTakeoverGuard.tsx`, `frontend/src/features/auth/lib/session-monitor.ts`, `frontend/src/features/settings/services/settings-service.ts`: browser activity and server-authoritative multi-tab idle checks.
- `frontend/src/features/auth/lib/auth-session-response.ts`, `frontend/src/services/api/http-client.ts`: validated auth payloads and token-scoped error handling.
- `backend/tests/unit/security-enforcement.spec.ts`, `frontend/tests/session-security.test.mjs`: reduced passing mock regressions.

## Removed/Restored Files

- Removed new release files: `backend/src/modules/auth/two-step.service.ts`, `backend/tests/unit/two-step.service.spec.ts`, `backend/prisma/migrations/20260919090000_add_two_step_challenges/migration.sql`, `frontend/src/features/auth/components/TwoStepDialog.tsx`.
- Restored only own two-step hunks: `backend/src/common/utils/jwt.ts`, `backend/src/modules/auth/auth.controller.ts`, `auth.routes.ts`, `social-auth.service.ts`, `backend/src/modules/settings/settings.routes.ts`, `frontend/src/pages/AuthCallback.tsx`. These files now have no diff from HEAD.
- Prisma schema retains only the other agent's `ChatParticipant.lastDeliveredAt` addition; no `TwoStepChallenge` model remains.
- Static scan `rg -n 'twoStep|TwoStep|two-step|assertSecurityActivation' backend/src backend/tests frontend/src frontend/tests backend/prisma` returns no matches. Archived files are intentionally outside those release paths.

No known TK-0115 implementation blocker. Parent retains final builds, browser-test confirmation, nine-ticket selection and deployment approval. No commit/deployment/migration was performed. Implementation is frozen; roles pagination remains deferred.
