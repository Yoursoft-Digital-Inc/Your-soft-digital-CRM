# Support queue, 20 September 2026

## Implementation map

Reuse the authenticated CRM shell, permission helpers, Radix dialogs, toast system,
support ticket services and existing release workflows. No production test mutations.

| Ticket | Scope | Verification / status |
| --- | --- | --- |
| TK-0075 | Corporate pricing mobile plan selector | RESOLVED with public reply; browser verified at 320/390/768/1440 |
| TK-0076 | Corporate product native CTA links | RESOLVED with public reply; live feature scroll and booking navigation verified |
| TK-0124 | Tenant wordmark proportions in sidebar | RESOLVED with public reply; CSS basis/padding and local screenshot verified |
| TK-0123 | Support tab alignment | RESOLVED with public reply; four-width tests and live mobile geometry verified |
| TK-0122 | Cropped icon screenshot | IN_PROGRESS; public clarification requests location and wider screenshot |
| TK-0112 | Duplicate floating AI launcher over mail card | RESOLVED with public reply; desktop/mobile automated checks and live mobile entry verified |
| TK-0105 | Role creation shortcut, permission enforcement | RESOLVED with public reply; final draft-preservation patch deployed, mock payload/access-change/forbidden-creation tests passed |
| TK-0125 | Real support conversation, email and callback entry points | RESOLVED with public reply; live forms opened, mocked submission verified |
| TK-0126 | Six usable tutorials in place of empty video players | RESOLVED with public reply; all six guides tested, live invoicing guide completed |
| TK-0088 | Sales lead primary-contact identity | RESOLVED with public reply; single-record repair applied and correct contact verified live |
| TK-0087 | Neutral onboarding field hints | RESOLVED with public reply; existing data retained and mocked onboarding workflow verified |
| TK-0116 | New hero graphics | IN_PROGRESS; blocked until user attaches newer assets |

Contact actions will route into the existing support form, retaining validation,
permissions and backend persistence. Email opens a real mail composer, without a
false delivery confirmation. Until a real phone number is supplied, phone support
is a callback request, not a fabricated telephone number. Tutorials are explicitly
step-by-step guides, not advertised as unavailable videos.

Product CTAs use native links, with build and browser regression tests. Pricing
retains the desktop comparison and selects one plan on small screens. CRM fixes
retain the existing mobile drawer, API contracts, tenant branding and permissions.

## Local verification

- Initial `npx playwright test --config playwright.support-queue.config.ts`: 16 passed.
- Final full expanded suite: **17 passed (1.3m)**, clean exit.
- An earlier run timed out on 1440px support page navigation alongside local
  browser/display errors. The isolated rerun passed, followed by the clean full
  17-test run above.
- New regression verifies an unsaved role survives unchanged access events but
  closes and cannot be reopened after create permission is revoked.
- Onboarding browser regression (`--grep 'onboarding edit'`): 1 passed.
- `node --test tests/*.test.mjs`: 105 passed, 0 failed.
- Frontend Vite production build: passed, 4,312 modules.
- Corporate build: 12 pages; output validation: 32 HTML files, 27 required outputs.
- Scoped ESLint on the new tutorial, AI launcher and shortcut helper: passed.
- Full frontend TypeScript still reports 176 errors, matching the prior baseline
  count. It is not a clean typecheck; unrelated errors were not concealed.
- Sales contact matching/repair/demo integration suites: 4 suites, 18 tests passed.
- Sales backend TypeScript production build: passed.
- Screenshots inspected for the pricing comparison, support tabs and sidebar logo.
- All automated browser API writes used loopback mocks; no test emails, roles or
  support tickets were created in production.

## Release verification

- Sales commit `ff71f655af442f9eceb8da1f3c01aae6906be981`: VPS deployment
  `35497623982` succeeded. Targeted repair dry run `35497979501` and apply run
  `35498096886` both succeeded. The repair updated one lead and its linked deal,
  retained the unrelated contact and company primary contact, and recorded an
  audit trail. No email or SMS was sent by the repair.
- Roofing/corporate commits `0f7aa1f` and `37293b7`: VPS deployments
  `35498092472` and `35498209409` succeeded, including workflow health checks.
- Final Roles draft-preservation commit `bfd8269`: deployment `35498970446`
  succeeded in 2m49s. Live `/roles` and its `RolesPage-Cz55OAFX.js` asset returned
  HTTP 200; inspecting the deployed bundle confirmed the access-context equality
  guard is present. This is release verification, not a substitute for the live
  interaction limitation described below.

Live browser checks completed:

- Product Explore Features scrolls to the real section; Get Demo opens the
  booking form. No booking was submitted.
- Pricing route opens with the desktop comparison. Mobile selector behavior
  was exercised locally at 320/390, not manually on the live pricing route.
- Help Center Message Support opens the existing Create Support Ticket form.
  Request a Callback opens the same form with the correct subject. Both were
  cancelled without submission. Send Email has the correct mailto target.
- Invoicing tutorial: next, previous, completion, and Open module to `/invoice`.
- Support tabs at a measured 390px viewport: all three were 41.25px high,
  document width 390px; screenshot inspected, no page-level horizontal overflow.
- Both role-create buttons opened the form on `/roles` without navigating to
  Calendar. A subsequent periodic-access refresh closed the form; the final
  patch fixes that and has a passing automated regression. Browser control
  disconnected before a post-patch live draft-persistence recheck.
- Mail at a measured 390px viewport: inline launcher hidden, floating launcher
  visible, and clicking it opened Ask Zodo AI. No AI prompt was submitted.
- Sales demo lead displays its own Demo Roofing contact after the audited repair.

Live logo-upload and onboarding-edit mutations were intentionally not performed;
their rendering/data-preservation behavior was verified with local mocked APIs.
Browser control became unavailable during the last desktop recheck, so no
additional live desktop checks or browser-tab cleanup are claimed after that.
