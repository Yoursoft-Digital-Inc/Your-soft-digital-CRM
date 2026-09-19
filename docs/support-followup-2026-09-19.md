# In-progress support follow-up

Scope: the 12 Roofing queue tickets in progress at the start of this follow-up.
Unrelated open tickets and customer records are not modified by verification.

| Ticket | Report | State |
| --- | --- | --- |
| TK-0093 | Onboarding timezone dropdown | Browser regression passed; release pending |
| TK-0094 | Country/region tax fields and deposit clarity | Persistence and final invoice safety regressions passed; release pending |
| TK-0097 | Task typing loses focus | Multi-character input/focus regression passed; release pending |
| TK-0098 | Onboarding completion welcome | RESOLVED; live mobile Dashboard navigation and refresh passed; public reply saved |
| TK-0099 | Selected onboarding plan missing from billing | Mismatch and stale renewal full-app desktop/mobile tests passed; release pending |
| TK-0101 | Two-step verification | Explicit verified activation, login/social/refresh/tenant-switch protection tested; release pending |
| TK-0103 | Confirm settings changes | Accessible confirmation, Cancel/Escape, duplicate acceptance and mailbox confirmation tests passed; release pending |
| TK-0104 | Hardcoded Administrator profile | Shared identity display and bounded labels tested; release pending |
| TK-0106 | Roles/permission dashboard counts | Complete counts and tenant-isolated permission endpoints tested; release pending |
| TK-0109 | Mailbox popup does not fit or scroll | RESOLVED; live mobile scrolling and controls verified, public reply saved |
| TK-0116 | Wider yellow hero panel and latest four graphics | Panel/loaded artwork verified; latest asset confirmation requested |
| TK-0117 | Signup spacing | First/OTP steps passed at 1920/1365/390; delayed OTP input race fixed; release pending |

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
- Deployment and ticket closure remain pending until integrated tests/builds and live checks complete.
