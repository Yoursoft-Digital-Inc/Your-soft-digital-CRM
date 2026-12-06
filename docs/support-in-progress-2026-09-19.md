# In Progress support fixes, 2026-09-19

## Release scope

- TK-0085: independent password visibility controls and signup password rules.
- TK-0086: explicit 14-day trial selection across the existing three plans.
- TK-0095: onboarding invitations preserve the selected tenant role and send a one-use account-setup link through the global signup email transport. Failures are visible and persisted rather than reported as sent.
- TK-0096: editable numeric task offsets normalize leading zeroes and preserve zero.
- TK-0102: one shared notification provider, gesture-unlocked audio, deduplication, and tenant/user-scoped device mute without workspace-setting writes.
- TK-0110: mailbox action sizes, responsive settings dialog, and unobstructed save controls.
- TK-0113: readable message text and receipts, mobile conversation visibility, and unobstructed composer.
- TK-0114: permission-scoped chat directory independent of employee administration; truthful sent/delivered/read receipts; retained failed drafts and usable retry feedback.
- TK-0115: server-enforced idle expiry, input-only renewal, multi-tab race protection, and refresh deadline preservation.
- TK-0080 was separately deployed and browser-verified in the preceding public-site release.

Signup displays the user-approved monthly prices of $149 / $249 / $399. Existing subscription records, provider prices, annual rates, and customer charges are unchanged.

## Verification before deployment

- Backend production build: PASS.
- Frontend Vite production build: PASS, 4,304 modules, 33.84 seconds.
- Backend focused regression run: 9 suites, 90 tests PASS, 6.282 seconds (chat, session security, onboarding, invitations, password reset, social auth, settings).
- Frontend notification/chat tests: 31 PASS, 442.712125 ms.
- Frontend session/parser tests: 9 PASS, 215.078041 ms.
- Browser support regressions: 6 PASS, 48.1 seconds. Includes real WebAudio oscillator invocation, mute persistence, forced logout, chat retry/contrast, and mailbox controls at desktop/tablet/mobile widths.
- Browser onboarding regressions: 8 PASS, 73.123 seconds. Includes trial/password controls, numeric input behavior, invitation failures, and all three selected-plan billing mappings.
- Screenshots inspected for desktop/mobile chat, mailbox reader/dialog, signup, and onboarding completion.
- Full frontend type checking still reports pre-existing unrelated errors; a Vite build is not a claim of a clean full-project type check.

Automated API, database, OTP, and email interactions use mocks. No customer invite, SMS, payment, or test chat was sent to production. The deployment runs an SMTP connection/authentication check without sending email; this does not establish final recipient inbox delivery.

## Rollout safeguards

- Apply the additive nullable chat delivery-receipt column with the repository's existing Prisma deployment workflow.
- Ship frontend and backend together for the new activity endpoint and chat directory.
- Two-step-login enforcement is NOT part of this release. Its work is preserved locally in `tmp/deferred-two-step.patch` and `tmp/deferred-two-step/`, excluded from deployment pending a policy/mail audit. Stored tenant policies are untouched.
- Public support replies and Resolved status changes must follow successful deployment and live smoke checks.
