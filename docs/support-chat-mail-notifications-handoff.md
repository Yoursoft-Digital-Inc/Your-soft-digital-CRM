# Chat, Mail, and Notifications Handoff

Date: 2026-09-19
Worktree: `/Users/lucifer/.codex/worktrees/zodo-settings-loading-nav-fix`

## Status

Latest UI follow-up: parent confirmed all 6 browser regressions PASS in 47.9s after the chat-toast and mailbox-dialog fixes below. The final chat390 screenshot then revealed the floating AI launcher over Send/mic. Chat CSS now hides only `[data-testid="global-ai-fab"]` under `body:has(.chat-reference-page)` inside the existing `max-width: 767px` media block. Desktop chat and other routes retain the launcher. A PostCSS-based scoped test verifies the exact selector, media boundary, and display rule; parent's added mobile Send trial assertion remains the runtime hit-testing gate.

Previous UI fixes: All ChatPage Sonner feedback uses scoped top-right placement, with 80px plus safe-area header clearance and bounded scrollable toast height. Repeated send failures reuse `chat-send-error` instead of stacking. No forced clicks, dismissal, duration reduction, or e2e edits were used. Two desktop/mobile mocked failure-then-retry cases pass. Mailbox CSS hides only `[data-testid="global-ai-fab"]` while `.mailbox-settings-dialog[data-state="open"]` exists, following the existing employee-dialog pattern and restoring it on close. These fixes passed the parent's six-test browser rerun above.

Implementation and mock-only regression tests are saved. This report supersedes the earlier interrupted handoff. Active scope: TK-0102, TK-0110, TK-0113, TK-0114. Parent owns browser integration QA; parent-reported results are labeled below. No commit, deployment, database migration application, production message send, or credential change was performed. No CUA was used in this follow-up. Other agents' shared changes were preserved.

| Ticket | Handoff Status | Remaining Gate |
| --- | --- | --- |
| TK-0102 | Fixed; 22/22 mock tests and parent actual AudioContext browser test pass | No code blocker identified; browser test verifies oscillator playback, not human listening |
| TK-0110 | Fixed; parent mocked mailbox UI tests pass at 390/768/1366px | Parent owns final visual acceptance |
| TK-0113 | Fixed, including contrast, mobile info panel, and mobile AI launcher overlap; 2 state tests plus 1 scoped CSS test pass | Parent's added mobile Send trial assertion pending after latest launcher CSS patch |
| TK-0114 | Directory/send/receipt fixes pass mock tests; parent retry/send UI test passed | Receipt migration unapplied; actual affected staff role/effective permissions not available for read-only audit |

## TK-0114: Staff Chat Send and Receipts

Implemented:
- Chat initialization no longer depends on the admin employee-directory request succeeding. Previously `Promise.all(getMyEmployeeProfile(), getEmployees({ limit: 200 }))` could prevent the current employee from being set.
- Added authenticated, `chat.view`-protected `/chat/directory`, restricted to active employees in the current tenant and a small field selection. Existing conversation access remains usable if directory loading fails.
- Removed the conversation-state dependency that repeatedly retriggered message fetching after unread-count updates.
- Added optimistic `Sending`, API-backed `Sent` / `Delivered` / `Read` labels, duplicate-submit prevention, and text draft preservation on send failure. Stale poll responses cannot replace an optimistic send; late sends do not inject messages into another selected conversation.
- Backend derives receipts from recipient timestamps instead of hardcoding all saved messages to delivered. Group read/delivery states require all applicable current recipients. Delivered means the recipient's conversation-list fetch acknowledged that message snapshot; read means a messages fetch advanced their read cursor. These are polling receipts, not websocket or hardware delivery receipts.
- Read cursors advance monotonically to the fetched snapshot; unread counts are recalculated under the participant transaction lock. Notification rejection after a committed send does not turn it into a failed send response.
- Test-discovered fixes: synchronous notification throws are also isolated inside async callbacks; editing a read message preserves its recipient-derived receipt instead of reverting to Sent.

Files: `frontend/src/pages/Chat.tsx`, `frontend/src/components/chat/{ChatInput,ChatWindow,MessageBubble,types}.tsx/ts`, `frontend/src/features/chat/`, `backend/src/modules/chat/`.

Blockers / verification needed:
- Apply additive migration `backend/prisma/migrations/20260919090000_chat_delivery_receipts/migration.sql` and regenerate the Prisma client in the eventual release environment before running the changed backend. Migration is NOT applied here.
- `chat.create` authorization was not weakened or changed. Real permission-middleware tests prove a role with `chat.view` and `chat.create` can access chat while `employees.view` remains denied. The original page was reproduced with that exact grant combination: the employee-directory 403 left the profile unset and chat stuck loading. The fixed real ChatPage loads and sends with the same grants. A frozen legacy initialization fixture preserves this reproduction without depending on Git history.
- Seeded role semantics: Employee lacks both `chat.view` and `chat.create`; Viewer has `chat.view` but not `chat.create`; Manager has both plus `employees.view`. A role name alone does not grant send access. These are source defaults, NOT the affected tenant's current role configuration. Neither this scope nor the header/security agent has a live authenticated tenant/employee/role snapshot. Parent must inspect the affected employee's tenant-scoped effective grants read-only; do not blanket-widen permissions.
- Directory currently returns at most 200 active staff; pagination was not added.
- Automated evidence: 24 chat backend cases cover status derivation, tenant-directory isolation/projection, membership denial, notification rejection/synchronous throw after commit returning HTTP 201, database-save failure, monotonic receipt cursors, concurrent unread counts, edit receipt preservation, and real permission semantics. Four frontend chat cases cover legacy directory denial, fixed sending without employee-directory access, directory outage, and continued denial without `chat.create`.
- Parent reported the mock UI failure/retry test passing: failed text draft preserved, retry sends once, Sent label visible, 14px incoming text, no document horizontal overflow. Attachment retry and actual two-device/server receipt progression were not runtime-tested in this scope.

## TK-0113: Chat Readability

Implemented: message body increased from 10px to 14px, timestamp from 8px to 11px, explicit receipt labels, normal bubble corner radius, multiline/long-word wrapping, and constrained message scroll area. Latest patch explicitly forces incoming dark text on white and outgoing white text/timestamps/receipts on `#6c5ce7`, overriding workspace/dark-mode utility colors only inside message content. Hover action controls are not recolored. `Chat.tsx` closes the info panel on entering the mobile breakpoint; explicit reopening remains allowed and survives ordinary mobile rerenders.

Evidence: parent's first mock UI run passed but screenshots exposed dark text on the outgoing purple bubble and a desktop-open info panel covering chat after resize. Inspected local `frontend/test-results/artifacts/specs-crm-reference-ui-sup-23c05-once-with-readable-receipts-chromium-reference-ui/chat-{1440,390}.png`; fixed both findings. Two new DOM-free actual-ChatPage tests pass: desktop-to-mobile closure/manual reopen/reentry and initial mobile closure. Production frontend build passes after the patch. Latest CSS still needs parent computed-color/screenshot checks at desktop/mobile and both themes; no fresh browser rendering is claimed here.

## TK-0109: Mail Configuration Dialog

Implemented in `frontend/src/pages/LetterBoxPage.tsx`: viewport-constrained width and dynamic max height, flex dialog, independently scrolling field area, fixed header/footer, and earlier two-column breakpoint. Credential payload/save logic is unchanged.

Evidence: parent reported all three mock mailbox tests passing at 390/768/1366px wide, height 768px, including dialog bounds, Save/Cancel in viewport, and Cancel dismissal. Shorter viewport/keyboard scrolling not separately verified here. Retained previous-scope work; no new expansion after active-ticket narrowing.

## TK-0110: Mailbox Button Sizing

Implemented in `frontend/src/styles/zodo-mail-reference.css`: reader Reply/Reply All/Forward buttons share a 36px height, prevent label wrapping and icon shrinkage, and wrap the entire button group when necessary.

Evidence: parent reported all three mock mailbox tests passing at 390/768/1366px wide: Reply/Reply All/Forward visible with bounding-box heights at least 32px, plus reader screenshots. Shared CSS declares equal 36px heights. Parent owns final screenshot/compose-flow acceptance; this scope sent no email.

## TK-0112: ZodoBot Styling

Implemented: restrained contrasting panel, bounded non-absolute artwork, separately allocated action-button space, and recognizable Bot icon. The action now dispatches the existing `zodo:shortcut-open-ai` event instead of only displaying a toast.

Evidence: shared TK-0110 screenshot inspected. The alternative `ed82f8e7-...` attachment was not separately fetched. No targeted runtime overlap/panel-open test completed. Retained previous-scope work; not part of the narrowed active-ticket follow-up.

## TK-0102: Global Notification Sound

Implemented:
- One `NotificationProvider` wraps `AppRoutes` in `frontend/src/App.tsx`. `NotificationBell` consumes shared state instead of owning independent polling/audio. Refresh calls are serialized; initial history is silent, subsequent unread IDs are announced once per provider session, and muted/blocked arrivals are still recorded as seen.
- Parent/command-bar owner confirmed replacing the authenticated command-bar Link with `NotificationBell buttonClassName="workspace-command-notification"`; demo Link is preserved. This scope did NOT edit `WorkspaceCommandBar.tsx`.
- Audio context is created/resumed from pointer/keyboard gestures. Playback only runs on a running context, does not queue blocked chimes, catches resume failures, and disconnects completed audio nodes.
- Bell mute is now device-local and scoped to tenant/user. It does NOT call `updateNotificationSettings` or require settings-write permission. Explicit Settings-page workspace edits retain their existing semantics.
- Session changes reset notification state and invalidate old async work without a keyed wrapper or whole-app remount. Demo routes disable provider API polling, settings loading, and gesture listeners even when an auth token exists.
- Desktop notifications use `silent: true` so OS sound does not double the app chime. Preference storage failure is handled without breaking notification UI.
- Test-discovered fix: duplicate IDs within one response are collapsed before announcements, preventing duplicate desktop notifications in the same poll batch.

Blockers / verification needed:
- 22/22 automated mock cases pass, covering gesture unlock/rejected resume/pending resume, history silence, dedupe, serialized refresh, mute persistence and isolation with zero workspace writes, denied settings/storage handling, cross-tab mute, stale responses, session changes without child remount, and logged-in demo/login routes with no API/timer/gesture audio.
- Parent reported the actual browser AudioContext test PASS (sound test plus unrelated server-idle test: 2/2, 16.8s): initial history creates zero oscillators; a new notification creates exactly two tone oscillators; repoll adds none; local mute suppresses later oscillators; mute survives reload; workspace settings writes remain zero. This verifies the command-bar/provider/audio integration using mocked APIs, not human audibility or production delivery.
- Dedupe is within the mounted app/provider session; separate browser tabs can independently announce the same new notification. Polling loads the latest 100 items; more than 100 new arrivals between polls are not exhaustively fetched.

## Checks Actually Completed

- `git diff --check`: PASS after latest scoped edits.
- Backend `prisma generate`: PASS, Prisma Client v5.22.0 generated locally. No database connection/migration application was performed by that command.
- Backend `./node_modules/.bin/jest --runInBand tests/unit/chat-support.spec.ts tests/unit/permission.middleware.spec.ts`: PASS, 26/26 (24 chat + 2 existing permission tests), 5.073s.
- Frontend `node --test tests/session-security.test.mjs tests/chat-staff-access.test.mjs tests/notification-support.test.mjs`: PASS, 40/40 (9 parent-owned session + 9 chat + 22 notification), 589.5ms after mobile AI launcher change. Parent's earlier 12/13 result is superseded: the chat test now compares post-send message fetch count to its settled initialization baseline instead of incorrectly assuming initialization always fetches once. These DOM-free mocks and CSS contract tests do not assert browser hit testing.
- Backend `npm run build` (`tsc && tsc-alias`): PASS, exit 0.
- Frontend `npm run build -- --logLevel warn`: PASS, exit 0 after latest Chat.tsx/CSS patch.
- Full frontend typecheck remains FAIL in the shared tree. A TypeScript diagnostic audit reported 180 total diagnostics and zero in scoped Chat/LetterBox/chat/notification/preference files before the final small CSS/mobile effect patch. Examples outside scope: `AddBookingDialog.tsx`, missing `next/navigation`/`zustand`, Sidebar types, contracts `zod`. Vite build is not a substitute for a clean full-tree typecheck.
- Parent-reported additional evidence: backend aggregate 96/96 PASS; initial support browser regressions 4/4 PASS in 48.3s (chat plus three mailbox viewports); actual AudioContext/idle tests 2/2 PASS in 16.8s. The first chat screenshots led to the latest contrast/mobile patch, so that visual gate is still open.
- All automated APIs, messages, and notification sends in these tests are mocked. No production tests or real messages were sent.

## Parent Integration

Global provider wrapper and command-bar integration are already present; no additional mount should be added. This scope did not edit `WorkspaceCommandBar.tsx` or parent's e2e suite. Parent should rerun chat visuals, including computed incoming/outgoing text and timestamp/receipt colors, 1440-to-390 resize with conversation unobstructed, and explicit mobile info-panel reopen. Actual affected tenant role inspection and receipt migration rollout remain parent/release responsibilities. Do not mark TK-0114's specific support incident fully resolved until its effective permissions are known.
