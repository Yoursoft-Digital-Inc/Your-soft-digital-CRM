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
| TK-0136 | Corporate pricing icons, reference/pages/pricing.html | Fixed; local checks pass |
| TK-0069 | Corporate mobile hero, responsive-overrides.css | Repositioned; local visual/overlap checks pass |
| TK-0133 | Shared product spacing/type/rocket, landing/product-layout.css | Fixed; five viewport checks pass |
| TK-0142 | Corporate product dashboard asset | Exact supplied asset; render check passes |
| TK-0143 | CRM sidebar brand alignment, Sidebar.tsx | Fixed; long-name and collapse checks pass |
| TK-0144 | Chat presence derived from session activity | Fixed; backend and refresh checks pass |
| TK-0145 | Login checkbox/footer mobile alignment | Fixed; 320/393/768px checks pass |
| TK-0146 | Contact email/location and publicly approved phone | Email/location corrected; awaiting phone |
| TK-0147 | Start Chat incorrectly opens email application | On-page email-response form tested; awaiting live-chat decision |
| TK-0148 | Six corporate product detail routes | Implemented; navigation, content, metadata checks pass |
| TK-0149 | Careers route and working enquiry path | Implemented; mocked delivery/error checks pass |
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
- Final desktop workflow-row and dialog-centering polish is awaiting deployment.
- No production contact forms or chat messages submitted during testing.
