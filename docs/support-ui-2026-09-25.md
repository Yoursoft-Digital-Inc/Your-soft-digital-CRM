# In-progress support tickets: September 25

Visual thesis: preserve ZODO's supplied artwork, palette and responsive navigation while aligning public-page spacing and hierarchy.
Content plan: Roofing-specific hero/product content, unchanged policy text, existing comparison features and demo scheduling.
Interaction thesis: consistent mobile menu, synchronized policy navigation and headings, working booking CTAs and plan selection.

## Scope and checklist

- [x] TK-0075 implemented: keep 16px selector inner padding; remove the duplicate outer section padding.
- [x] TK-0132 implemented: homepage header/footer, single policy numbering, blue breadcrumb and synchronized active policy.
- [x] TK-0133 implemented: corporate product-page content widths, typography, workflow strip and responsive section alignment; shared Roofing navigation/footer.
- [x] TK-0134 implemented: existing corporate booking flow through /roofing/get-demo and /book-demo; supplied red-roof SVG; balanced hero sizing and correct overlay order.
- [x] TK-0127 implemented: supplied hero composition and original house asset; preserve current other three graphics per user scope.
- TK-0098: skipped at user request; public comment posted requesting the missing onboarding files. Keep In Progress.
- TK-0101: skipped at user request; do not comment or change its status.
- TK-0116: skipped at user request; user will handle this. No WhatsApp contact, comments or status change.

## Implementation map

- Reuse StaticLandingPage's homepage HTML, navigation scripts, assets and loading lifecycle for Privacy Policy chrome; retain React policy interactions.
- Modify PrivacyPolicyPage, StaticLandingPage, public landing hero/product styles and corporate pricing selector styles.
- Reuse the central corporate booking flow; add the requested Roofing get-demo alias and preserve tracking parameters.
- Add isolated public-page browser regressions at 320, 390, 768 and 1440px. No production form submissions or security-policy changes.
- Build, deploy via the established main-branch workflow, verify production, then post accurate resolution comments and resolve only completed tickets.

## Verification

- Frontend production build passed (4,316 modules); corporate build passed (12 pages).
- Corporate generated-site checks passed: 32 HTML files and 27 required outputs.
- Nginx route tests: 5 passed.
- Focused ESLint: passed.
- Full-project TypeScript: 174 existing errors; no diagnostics in App, StaticLandingPage, PrivacyPolicyPage or the booking redirect. Not reported as a passing full type check.
- Focused browser suite: 10 passed at 320, 390, 768, 1440 and 1920px, including menu/accordion interactions, exact active colors, local booking redirects, asset loading and overflow checks.
- Existing hero, favicon and workflow regression suite: 9 passed.
- Local browser inspection completed for desktop hero/product/policy and mobile policy menu; final production verification and ticket updates pending deployment.
- Initial release was safely stopped by an untracked VPS draft named DemoBookingRedirect.tsx. The new component uses RoofingDemoBookingRedirect.tsx to preserve that unrelated draft without overwriting or deleting it.
