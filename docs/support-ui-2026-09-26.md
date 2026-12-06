# September 26 support queue

Visual direction: retain the supplied ZODO visual system and correct the specific
alignment, asset and navigation defects in the reopened screenshots. Keep the
existing responsive navigation and product functionality.
Content: existing homepage/product content, six substantive product detail pages,
and an honest Careers page without invented vacancies. Preserve existing subtle
entrances, menu transitions and hover/focus feedback with reduced-motion support.

## Implementation map

| Ticket | Scope / existing files | Status |
| --- | --- | --- |
| TK-0136 | Corporate pricing icons, reference/pages/pricing.html | Deployed, production verified, replied and resolved |
| TK-0069 | Corporate mobile hero, responsive-overrides.css | Deployed, production verified, replied and resolved |
| TK-0133 | Shared product spacing/type/rocket, landing/product-layout.css | Deployed, production verified, replied and resolved |
| TK-0142 | Corporate product dashboard asset | Supplied asset deployed, production verified, replied and resolved |
| TK-0143 | CRM sidebar brand alignment, Sidebar.tsx | Deployed, production verified, replied and resolved |
| TK-0144 | Chat presence derived from session activity | Deployed, production verified, replied and resolved |
| TK-0145 | Login checkbox/footer mobile alignment | Deployed, production verified, replied and resolved |
| TK-0146 | Contact email/location and publicly approved phone | Partial fix deployed and replied; awaiting approved phone number |
| TK-0147 | Start Chat incorrectly opens email application | Email-response form deployed and replied; awaiting live-chat decision |
| TK-0148 | Six corporate product detail routes | Deployed, production verified, replied and resolved |
| TK-0149 | Careers route and working enquiry path | Deployed, production verified, mocked delivery/error checks pass; replied and resolved |
| TK-0098 | Missing WhatsApp onboarding reference | Pending files; existing request comment retained |
| TK-0101 | Security test | Leave untouched per user |
| TK-0116 | Replacement artwork | Leave untouched per user |

## Verification

- Add focused visual/interaction and route tests using existing Playwright setup.
- Keep production writes out of automated tests; use mocked APIs.
- Test 320, 393, 768, 1440 and 1920px as relevant.
- Run frontend/backend builds and focused regression tests.
- Deploy through the established push-to-main workflow.
- Verify live pages before public replies and resolution status updates.
- Do not resolve blocked, partially tested, or externally dependent requests.

### Local results

- New Playwright suite: 16 passed (48.3s), including centered support dialogs and desktop workflow row.
- Backend presence/contact/chat suite: 41 tests across 3 suites passed (6.928s).
- Deployment route/hardening tests: 12 passed; release-safety tests: 8 passed.
- Existing chat access/interaction tests: 9 passed.
- Corporate build: 19 pages; 39 HTML files and 34 required outputs verified.
- Frontend and backend production builds pass.
- Focused frontend lint: no errors, two existing warnings.
- Focused backend lint: passed.
- Frontend type check: 174 diagnostics, identical to HEAD baseline; zero new diagnostics.
- Regression Playwright suite: 50 passed (2.5m), including custom-logo readability.
- Local browser inspection: mobile hero, desktop product detail and mobile Careers.
- Initial deployment f5c3142 and HTML-cache follow-up 3a121c4 succeeded.
- SMTP connection verified during deployment; no test email sent.
- Production browser: pricing icons/plan switching; hero; supplied dashboard image;
  product widths; login checkbox; authenticated sidebar collapse/mobile drawer;
  existing chat activity label; on-page support open/close; Careers required fields.
- All six detail pages opened at 393/768/1440px without horizontal overflow.
- New corporate routes return 200; missing route and corporate-only Roofing path return 404.
- Production verification found stale corporate HTML caching; revalidation policy deployed.
- Final desktop workflow-row and dialog-centering polish deployed in
  `2afa14f3f833ad23f9109624c7811ebbbbf8a85a`.
- GitHub deployment run `36254718543` succeeded (2m31s):
  https://github.com/YoursoftDigitalCanada/Your-soft-digital-CRM/actions/runs/36254718543
- Production verification confirmed all five desktop workflow labels share one row
  on both product pages, 1280px aligned content widths at 1440px, and centered
  support dialogs on both sites at 393px.
- Corporate HTML now returns `Cache-Control: no-cache, must-revalidate`; immutable
  asset caching and existing security headers remain in place.
- No production contact forms or chat messages submitted during testing.

### Final ticket state

- Nine resolution comments and their RESOLVED statuses were read back from the
  production support API and verified.
- TK-0146 and TK-0147 received accurate partial-progress comments and remain
  IN_PROGRESS. No unapproved personal phone number was published and no live-agent
  chat capability was claimed.
- TK-0098 still has zero attachments; its existing design-file request comments
  were retained without posting another duplicate.
- TK-0101 and TK-0116 were not commented on or changed, per the user's explicit
  instruction to handle those tickets themselves.
