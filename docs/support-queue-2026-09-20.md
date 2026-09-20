# Support queue, 20 September 2026

## Implementation map

Reuse the authenticated CRM shell, permission helpers, Radix dialogs, toast system,
support ticket services and existing release workflows. No production test mutations.

| Ticket | Scope | Verification / status |
| --- | --- | --- |
| TK-0075 | Corporate pricing mobile plan selector | Implemented; browser verified at 320/390/768/1440 |
| TK-0076 | Corporate product native CTA links | Implemented; feature scroll and booking navigation verified |
| TK-0124 | Tenant wordmark proportions in sidebar | Implemented; CSS basis/padding and screenshot verified |
| TK-0123 | Support tab alignment | Implemented; equal heights at four widths; keyboard navigation added |
| TK-0122 | Cropped icon screenshot | Awaiting location clarification |
| TK-0112 | Duplicate floating AI launcher over mail card | Implemented; desktop inline and mobile floating entry points verified |
| TK-0105 | Role creation shortcut, permission enforcement | Implemented; mock API payload and forbidden creation verified |
| TK-0125 | Real support conversation, email and callback entry points | Implemented; real service wired, mocked submission verified |
| TK-0126 | Six usable tutorials in place of empty video players | All six guides verified; no actual video files supplied |
| TK-0088 | Sales lead primary-contact identity | Live mismatch confirmed; backend safeguards deployed; repair dry-run pending review |
| TK-0087 | Neutral onboarding field hints | Implemented; existing data retained and onboarding workflow verified |
| TK-0116 | New hero graphics | Blocked: user will attach newer assets |

Contact actions will route into the existing support form, retaining validation,
permissions and backend persistence. Email opens a real mail composer, without a
false delivery confirmation. Until a real phone number is supplied, phone support
is a callback request, not a fabricated telephone number. Tutorials are explicitly
step-by-step guides, not advertised as unavailable videos.

Product CTAs use native links, with build and browser regression tests. Pricing
retains the desktop comparison and selects one plan on small screens. CRM fixes
retain the existing mobile drawer, API contracts, tenant branding and permissions.

## Local verification

- `npx playwright test --config playwright.support-queue.config.ts`: 16 passed.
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

Pending Roofing/corporate deployment and final live checks. No ticket has been
marked resolved on the basis of local tests alone.
