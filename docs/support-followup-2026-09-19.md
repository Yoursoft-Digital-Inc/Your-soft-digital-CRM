# In-progress support follow-up

Scope: the 12 Roofing queue tickets in progress at the start of this follow-up.
Unrelated open tickets and customer records are not modified by verification.

| Ticket | Report | State |
| --- | --- | --- |
| TK-0093 | Onboarding timezone dropdown | RESOLVED; browser/persistence regression verified, public reply saved |
| TK-0094 | Country/region tax fields and deposit clarity | RESOLVED; persistence and invoice safety regressions passed, deployed, public reply saved |
| TK-0097 | Task typing loses focus | RESOLVED; multi-character input/focus regression passed, public reply saved |
| TK-0098 | Onboarding completion welcome | RESOLVED; live mobile Dashboard navigation and refresh passed; public reply saved |
| TK-0099 | Selected onboarding plan missing from billing | RESOLVED; live desktop/mobile notice and renewal check passed, public reply saved |
| TK-0101 | Two-step verification | RESOLVED; isolated activation/sign-in/session tests passed, deployed control verified inactive, public reply saved |
| TK-0103 | Confirm settings changes | RESOLVED; mocked no-write/one-write checks and live mobile cancel verified, public reply saved |
| TK-0104 | Hardcoded Administrator profile | RESOLVED; live mailbox/header identity and staff-role tests verified, public reply saved |
| TK-0106 | Roles/permission dashboard counts | RESOLVED; live 4 roles/148 permissions/6 assigned staff/2 custom roles and 6-user list verified, public reply saved |
| TK-0109 | Mailbox popup does not fit or scroll | RESOLVED; live mobile scrolling and controls verified, public reply saved |
| TK-0116 | Wider yellow hero panel and latest four graphics | IN PROGRESS; panel/artwork checks passed, but latest WhatsApp asset versions require customer attachment; public request saved |
| TK-0117 | Signup spacing | RESOLVED; first/OTP steps passed at 1920/1365/390, delayed OTP input race fixed and deployed, public reply saved |

## Evidence So Far

- Read-only production billing inspection found a premium tenant selection but an active Starter billing record. Do not overwrite subscriptions or financial history to hide the mismatch.
- Read-only production counts: 4 roles, 6 employees, 148 permissions across 34 modules.
- Authorized tenant security policy has enforce2FA false. Previous deployment verified SMTP authentication without sending a message. Other legacy tenant policies require the deployment's count-only audit.
- Live mailbox dialog at 390x844: 360x814 bounds within the viewport, independently scrollable body, accessible fixed Save/Cancel controls. Scrolled to IMAP encryption and canceled; no mailbox save or email send.
- Hero panel is yellow (#fff7cc), 680px wide on desktop and within the mobile viewport. All four current graphics load. Five isolated browser tests passed (14.5s), with all non-local/API traffic blocked.
- Eight disposable-repository deployment tests passed. The new release preparation preserves staged/unstaged changes, local commits, and colliding untracked/ignored files, and checks out the reviewed SHA rather than a moving branch.

## Integrated Checks Before Release

- Backend `npm test -- --runInBand`: 25 suites, 236 tests passed (22.644s).
- Frontend `node --test tests/*.test.mjs`: final 104 tests passed (1.366s).
- Security/settings Playwright: 16 tests passed, all API/provider actions mocked.
- Onboarding Playwright: initial 12-case suite passed, then final targeted tax/billing rerun passed 9 cases (56.3s), including desktop/mobile mismatch, delayed defaults and both invoice/project review with nonzero, zero and missing recorded tax. Mutations were mocked.
- Backend `npm run build`: passed. Final frontend `npm run build`: passed (4310 modules, 46.11s).
- Scoped frontend lint: zero errors; existing hook warnings and one component/helper fast-refresh warning remain.
- Full frontend type checking is not clean. A compiler-host comparison against HEAD found 178 baseline diagnostics and 176 current diagnostics, with zero introduced diagnostics. These existing project-wide errors are not claimed as passing.
- Deployment helper retest: 8/8 passed (4.934s); workflow YAML and Bash syntax checks passed.

## Safety Notes

- Billing catalog prices remain separate from persisted subscription values. Onboarding selection does not automatically upgrade, charge, or rewrite a subscription. Stale renewal dates are no longer presented as future scheduled invoices.
- Tax country/region and manually entered decimal rates are persisted; HST is mutually exclusive with GST/PST. Existing invoices are not rewritten, and company jurisdiction is not used to infer customer tax liability.
- Role-permission reads and assignments now verify trusted tenant ownership; assignments recheck ownership inside a transaction before replacing grants. Cross-tenant denial tests are mocked, not production probes.

## Release Safety

- No production test emails, invitations, payments, settings changes, or two-step activations.
- Two-step activation must require proof of email delivery and an explicit new activation marker. Historical inert flags must not activate silently.
- Tests use mocked APIs/persistence for mutations. Live checks are read-only except authorized support replies/status updates.
- Browser automation encountered a blocking native settings confirmation. The temporary tab was closed without saving; the live welcome-to-dashboard mobile click and refresh then passed. Replacement in-app confirmations passed mocked Cancel/Escape/acceptance checks.
- Keep existing untracked handoffs and deferred recovery files out of the commit.
- Eleven tickets resolved with verified public replies. TK-0116 remains in progress pending the requested artwork.

## Deployment And Live Verification

- Runtime commit: `8b3569174df39911dc0feb1331dbaeefeb09f7e8`, pushed to main.
- [VPS deployment 35444764642](https://github.com/YoursoftDigitalCanada/Your-soft-digital-CRM/actions/runs/35444764642): success, 2m22s. The server fast-forwarded to the reviewed commit without discarding local files.
- Migration `20260919140000_verified_two_step_activation` applied successfully.
- Read-only activation audit: 18 settings records, 0 legacy true flags, 0 active markers and 0 incomplete markers. No tenant policy was enabled during deployment or verification.
- `GLOBAL_MAIL_READY`: SMTP connection verified without sending email.
- Post-deployment production health: HTTP 200. Unauthenticated settings/security and roles API requests: HTTP 401.
- Live billing at 1440px and 390px shows Starter subscription, Enterprise onboarding selection, and the stale-renewal warning. No UPCOMING row for the past date. Mobile document width equals 390px.
- Live general-settings confirmation fits mobile and Cancel closes it without saving. Live security page exposes the email two-step control, unchecked.
- Live roles page loads all counts and all six User Assignments. Mobile document width equals 390px.
- Live mailbox has Info Admin / Admin labels and zero SAdmin/Administrator placeholders. No message was opened or sent for this check.
- The completed onboarding welcome-to-dashboard click and subsequent refresh passed live at mobile width. No onboarding settings were edited or saved during that check.
- Existing unrelated untracked handoffs and deferred files were preserved and excluded from the release.
