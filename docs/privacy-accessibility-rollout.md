# ZODO privacy, consent and accessibility implementation

Date: October 8, 2026

Operator: **Yoursoft Digital Inc.**, registered in Canada (as provided by the owner).
Privacy, deletion, cookie and accessibility contact: **privacy@yoursoftdigital.ca** (confirmed by the owner).
General messaging help remains support@zodo.ca.

## Sites and routes

| Site | Source | Public routes |
| --- | --- | --- |
| zodo.ca / www.zodo.ca | Roofing repository's `corporate-site` | `/privacy-policy`, `/cookie-policy`, `/accessibility` |
| roofing.zodo.ca | Roofing repository's `frontend` | Same routes, with Roofing-specific content |
| sales.zodo.ca | `/Users/lucifer/Yoursoft-digital-Sales-CRM` | Same routes, with Sales-specific content |

Existing privacy pages were found, but their generic collection/tracking statements did not describe the inspected implementation closely enough. The new renderer supplies current policy content. Static reference HTML and older unreferenced page components are not the source of the published policy content.

Initial implementation and verification were completed locally. The production release status is recorded separately below. Sales deployment must publish both its frontend and corporate public-site output and regenerate its public route configuration using the existing deployment process. Its public route map now includes cookie and accessibility routes. The Roofing/Corporate Nginx allowlist also includes both routes and the /legal/ asset directory; the hardening helper installs a dedicated asset location with revalidation. Corporate consent assets use content-versioned URLs. The Roofing workflow now runs npm run build so generated policy data is refreshed before bundling.

## Content and maintenance

`corporate-site/legal-content.mjs` is the policy source in each repository. `generate-legal-data.mjs` generates the frontend JSON and runs before the frontend production build. The corporate build renders the same source into its static pages. Update both repositories when shared company practices change. Each renderer selects its own site/product, scope and storage inventory.

Policies describe collection, purpose, service-provider sharing, no sale of personal information, retention criteria, access/correction/deletion requests, optional messaging, browser storage and safeguards. We have not invented a fixed deletion deadline, office address, retention schedule, privacy certification or Canadian-only hosting guarantee. Existing email, messaging, external-font and other integration dependencies mean Canadian-only processing cannot be promised from this source audit.

Before treating the policy as a complete operational statement, the business should confirm its actual retention and backup schedules, service-provider list/processing locations, privacy request handling and province-specific obligations. The province was requested but not supplied. The implementation uses the confirmed Canadian company identity without guessing a province.

## Consent implementation

`frontend/public/legal/privacy-controls.js` and `legal.css` provide the reusable browser controls. They are also copied into each static site's assets during its build.

- Essential/requested service storage remains available.
- Optional analytics and advertising default to off. The original source scan found no active analytics/pixel loader. Rechecking against current production source found a newer Roofing homepage analytics loader; this release removes it because the tracker cannot reliably stop collection or pending transmissions on withdrawal. Optional tracking therefore remains disabled. The privacy runtime clears legacy visitor/session identifiers while preserving existing opt-out preferences. Integration catalog listings are not active trackers.
- The removed Roofing tracker must not be re-enabled until it provides tested teardown for recording observers, timers, pending queues, unload beacons and optional identifiers, and the policies/consent inventory are updated.
- Accept and reject use equivalent controls; category-specific saving is available.
- A persistent Privacy & cookies button and policy/footer links reopen the settings.
- Choices are origin-specific (including subdomains), expire after 180 days, synchronize across tabs and tolerate denied browser storage.
- Dialogs use native modal keyboard/focus handling and Escape cancellation.
- A skip link, visible focus treatment and reduced-motion overrides are included. The skip link prioritizes the main landmark over its React root ancestor.
- First-visit cookie settings restore focus to the visible launcher when the original banner trigger disappears. A failing provider cleanup does not prevent other providers from receiving withdrawal cleanup or stop the consent UI from completing.
- The optional CRM job-site Google Maps iframe is absent until Load Google map is selected after a disclosure. Unload map removes it, and an address change resets the choice. This per-feature permission is separate from analytics/advertising consent.

Future optional integrations must use `window.ZodoPrivacy.register(id, category, start)` with category `analytics` or `marketing`. `start` must return a synchronous cleanup callback that stops collection and clears that provider's optional storage. Do not put a live tracker script, iframe, pixel, preconnect or request in page markup and expect this API to intercept it; this is explicit load gating, not a network firewall. Update the inventory, banner and consent version when adding a provider or changing purposes, and test real provider network requests and withdrawal cleanup. Essential provider calls are not classified as optional analytics merely because they are external.

## Accessibility scope

Added domain-specific accessibility statements, accessible policy structure, table headers/captions, keyboard-scrollable tables, visible focus, zoom/mobile layouts and accessible consent controls. Fixed detected public-page contrast failures, contact-topic label association and Sales sign-in password-toggle target size.

Automated tests cover the nine policy pages and three consent dialogs, Corporate home/contact/demo, Roofing home/sign-in and Sales home/sign-in. Screenshots cover 320, 390 and 1440 px policy layouts. This is not a full audit of authenticated CRM workflows, uploaded documents, third-party features, every viewport, or manual screen-reader operation; it does not certify WCAG or legal compliance.

## Validation

- Corporate and Sales static build integrity checks.
- Roofing and Sales production frontend builds.
- Sales full TypeScript check.
- The original mixed Roofing worktree TypeScript check reported errors in unrelated CRM code (for example AddBookingDialog's `value_disabled`, InvoiceForm's `next/navigation` import, and attendance fixture types). No diagnostics reference the new policy page, generated policy data, route changes or consent implementation.
- `corporate-site/test-privacy.mjs`: routes, ownership/domain content, footer navigation, consent defaults/accept/reject/withdrawal/category settings, expiry, origin separation, blocked storage, dialog focus and mobile overflow; axe checks of policy pages/dialogs.
- `corporate-site/test-public-accessibility.mjs`: automated checks on the seven additional public routes listed above.
- Reports and screenshots: `output/privacy-audit/`.

To rerun browser checks, serve the Corporate static output on 127.0.0.1:8765, Roofing preview on :8766 and Sales preview on :8767. Run both scripts from the Roofing repository root with `PLAYWRIGHT_BROWSERS_PATH` pointing at `frontend/.playwright-browsers` if using the installed project browsers.

## Follow-up verification (October 8, 2026)

The follow-up caught and fixed production allowlist omissions that local preview servers did not enforce. Fourteen deployment routing/hardening unit tests cover policy routes, consent assets, preservation of unknown-route 404 handling, safe asset handling and idempotent upgrades of existing configurations. Native Nginx integration testing was unavailable on this workstation (no nginx binary or running Docker daemon).

`corporate-site/test-consent-resilience.mjs` exercises first-visit dialog focus, keyboard skip behaviour and provider cleanup error isolation against both runtime copies. The Sales `ConsentMapPreview.test.tsx` exercises no iframe before permission, removal on withdrawal/address changes and referrer protection; both products use the same component implementation.

`corporate-site/test-public-accessibility-expanded.mjs` covers 18 additional public routes and scrolls through animated sections before scanning. It also checks four mobile/form states. The final expanded report contains 22 states with zero reported axe violations; combined with the original seven public routes and nine policy pages, 34 distinct public routes were checked. These results are scoped automated checks, not certification. Findings fixed include static About placeholder links, pricing and public trust-page contrast, Sales signup/reset form labels and button target sizes, and the old Sales footer company name.

Read-only live HTTP checks still found the older public deployment: Corporate and Roofing cookie/accessibility routes returned 404, while Sales returned an existing app response without the new consent script. Local verification is not evidence of production rollout.

## Primary guidance consulted

- [Office of the Privacy Commissioner of Canada: meaningful consent](https://www.priv.gc.ca/en/privacy-topics/privacy-for-businesses/appropriate-handling-of-personal-information/collecting-personal-information-and-consent/consent/gl_omc_201805/)
- [OPC: PIPEDA self-assessment, including website cookies](https://www.priv.gc.ca/en/privacy-topics/privacy-laws-in-canada/the-personal-information-protection-and-electronic-documents-act-pipeda/pipeda-compliance-help/pipeda-compliance-and-training-tools/pipeda_sa_tool_200807/)
- [Ontario: accessible websites and applicability](https://www.ontario.ca/page/how-make-websites-accessible)

Requirements depend on jurisdiction, organization and audience. The supplied general statements about GDPR/ADA/EAA were not treated as universally applicable Canadian rules.

## Isolated release preparation (October 8, 2026)

The Roofing release was ported onto `07f6dc8`, preserving the newer deployed payment, routing and corporate-page work. Only privacy, consent and accessibility changes were selected; unrelated local administrator, backend and mobile changes were excluded. The newer homepage automation labels and numbered stages needed additional contrast fixes. Corporate static integrity checks, frontend production build, full TypeScript check, all 675 frontend unit tests, 14 routing tests, policy/consent checks and the public accessibility suites passed against the isolated release. Tests can use `CORPORATE_TEST_PORT`, `ROOFING_TEST_PORT` and `SALES_TEST_PORT` to target separate previews.

The scoped deployment publishes built frontend/public files and narrow legal routing only. It creates server-side backups and automatically restores files/configuration if publication verification fails. It does not run backend migrations or change customer records/uploads. See the GitHub release run for its final deployed commit and outcome.
