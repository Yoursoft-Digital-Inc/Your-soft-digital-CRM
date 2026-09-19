# Roofing support follow-up, 2026-09-20

## Scope and checklist

Read the five live Roofing IN_PROGRESS tickets and their screenshots before editing.
Work is isolated from the dirty primary checkout. No backend contracts, tenant settings,
permissions, billing, or production customer records are changed by these fixes.

| Ticket | Finding and implementation | Local verification | Live status |
| --- | --- | --- | --- |
| TK-0118 | Mobile menu Sign in was vertically misaligned. Shared header actions now center their content with 44px targets. | PASS, 320/390/518/768/1024px; sign-in navigation and close/focus return; Contact and blog menus | Live; public reply verified; RESOLVED |
| TK-0119 | New hero illustrations inherited negative offsets and transforms from the old stacked graphics. Mobile wrappers now anchor inside all four corners without clipping or covering central content. | PASS, 320/390/518/768/1440px; all assets decode; no document overflow | Live; public reply verified; RESOLVED |
| TK-0120 | Badge said A CANADIAN COMPANY. Retained original SVG artwork and font outlines, with PROUDLY and CANADIAN as the visible words. Updated accessible title/alt. | PASS; desktop/mobile screenshots reviewed | Live; public reply verified; RESOLVED |
| TK-0121 | Large centered error/success notices interrupted forms. Shared Radix/Sonner notices now use compact, dismissible, semantic status styling. OTP failure remains inline, does not claim a code was sent, and requires an explicit retry without overlapping requests. Ticket creation no longer falsely promises email delivery. | PASS; real local components, mocked support POST and OTP failure/retry/resend; scoped WCAG A/AA checks | Live; public reply verified; RESOLVED |
| TK-0116 | Latest four WhatsApp graphics are unavailable. User confirmed they will attach newer files. | BLOCKED on user-supplied assets; existing AI panel preserved | Keep IN_PROGRESS |

## Architecture and safety

- Existing shared toast components remain the API; success is an additional supported variant.
- Neutral surfaces, status icons, visible close buttons, safe-area bounds, focus preservation,
  and reduced-motion styling replace the oversized centered notice design.
- Sonner retains its own absolute stacking and placement behavior.
- Changed public CSS/SVG assets receive versioned URLs through the existing static-page
  loader so returning visitors do not reuse the previous one-hour cached files.
- Failed OTP delivery clears the successful-send state; the auto-send effect does not retry
  a failed request on its own. An in-flight ref also prevents duplicate sends.
- All automated API calls are mocked on loopback. Remote APIs and WebSockets are blocked.
- No real SMS, WhatsApp, email, invitation, payment, or test customer record was sent/created.
- This resolves the notification presentation shown in TK-0121, not a claim that a Twilio
  delivery outage was reproduced or repaired.

Design/accessibility references consulted:
- https://www.w3.org/WAI/WCAG21/Understanding/status-messages
- https://www.radix-ui.com/primitives/docs/components/toast

## Checks executed

- `npx playwright test --config playwright.support-polish.config.ts`: final run
  17 passed, 47.2s, including assertions on versioned asset URLs.
- Final notification/OTP/support rerun after preserving Sonner stacking:
  `npx playwright test --config playwright.support-polish.config.ts --grep TK-0121`:
  5 passed, 19.1s.
- `npx playwright test --config playwright.onboarding.config.ts`: 20 passed, 55.3s.
- `node --test tests/*.test.mjs`: 104 passed, 0 failed, 914.818ms.
- `npm run build`: final run PASS, 4311 modules, 11.02s.
- Scoped ESLint on changed toast components, signup hook/page: 0 errors;
  1 existing Fast Refresh export warning in `sonner.tsx`.
- `git diff --check`: PASS.
- Full frontend TypeScript check remains failing: 176 diagnostics on both HEAD and
  current implementation. Comparison found only a union-member ordering difference in
  an existing Notifications.tsx diagnostic, not a new error. These pre-existing
  project-wide errors are not claimed as passing.
- Scoped axe checks on the rendered Radix notification container: no WCAG 2 A/AA
  violations for info/success/error at 320/390/1440px. This is not a full-site audit.

## Manual evidence

- Opened live admin support inbox and reviewed all five tickets and attached screenshots.
- Reproduced live mobile clipping and misaligned Sign in at the reported 518px width.
- Opened local homepage and visually checked loaded graphics at 320px and 518px.
- Opened the local 518px mobile menu and visually checked aligned Sign in/Get demo/close.
- Reviewed rendered 1440px hero and 390px notification screenshots.
- Automated support creation and OTP tests use real UI with mocked responses, not live sends.

## Release and live verification

- Main implementation commit: `0fb719f`; VPS run `35463857314` succeeded in 3m48s.
- Cache follow-up/runtime commit: `d41eaff15f8f2e9755c79b5e0cf0e57759bd3f4d`.
- VPS run `35464108170`: initial attempt timed out connecting to SSH before any server
  mutation; retry succeeded in 2m39s. No authentication/security protections were changed.
- Deployment ran both admin Sales gateway/routing suites: 30 passed, 2 suites passed.
- Production health returned OK. Post-deployment probe confirmed Roofing, Sales,
  shared authentication, and route isolation. SMTP connection verified without sending mail.
- Live browser: returned to the homepage with previously cached assets, verified all three
  changed asset URLs carry `v=20260920`, and confirmed the new badge/art positioning appears.
- Live hero visually checked at 320px, 518px, and 1440px. At 320px all four assets loaded
  and document horizontal overflow was zero.
- Live 518px mobile menu visually checked; Sign in navigated to the actual login form.
- Live demo: selector-close information notice and blocked-integration error notice checked;
  390px error notice dismissed successfully. No integration connected.
- Posted specific public replies to TK-0118/0119/0120/0121, changed each to RESOLVED,
  then fetched each ticket to verify its status and exact public reply.
- Posted the confirmed newer-assets dependency to TK-0116 without changing its status.
  Final API IN_PROGRESS queue: one ticket, TK-0116. Do not resolve it without newer assets.
