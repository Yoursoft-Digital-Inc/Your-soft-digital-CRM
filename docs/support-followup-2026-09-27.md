# Support queue implementation map, September 27

Visual thesis: retain ZODO's supplied colors and artwork, with compact, aligned
responsive layouts and no substituted logos or invented images.
Content plan: repair existing About, Careers, Contact, Pricing, updates and
workflow sections; preserve existing CRM onboarding and production behavior.
Interaction thesis: native accessible navigation, restrained existing motion,
real subscription feedback and persistent two-way support conversations.

| Ticket | Implementation | Status |
| --- | --- | --- |
| TK-0150 | Shared logo home links on ZODO, Roofing and Sales | Implemented; local tests pass |
| TK-0151 | Verify exact supplied dashboard hash and live About image | Exact hash matches; local image loads |
| TK-0152 | Compact About headline/copy with first-view actions | Verified locally at four widths |
| TK-0153 | Real booking links and expanded FAQs | Verified locally at four widths |
| TK-0154 | Exact attached Careers image and blue ZODO title | Verified locally at four widths |
| TK-0155 | Pricing home badge contained on mobile | Verified locally at four widths |
| TK-0156 | Sixth existing-library feature icon in About preview | Verified locally |
| TK-0157, TK-0158 | Subscription dialog, persistent confirmed opt-in, RSS | Backend and mocked browser tests pass |
| TK-0159 | Center Roofing Workflow label | Verified locally at four widths |
| TK-0147 | Native website chat and protected admin reply surface | Two-way mocked browser test passes, including retry |
| TK-0098 | Reinspect available designs; preserve existing completion flow | 20 onboarding regressions pass; no newer design attached |
| TK-0116 | Reinspect available graphics; no substitutions | Only old screenshot attached; promised four replacements still missing |
| TK-0146 | Public phone number remains unspecified | Do not invent contact details |
| TK-0101 | User previously reserved security test | No policy changes |

Reuse corporate-site/build.mjs, site-runtime.js, responsive-overrides.css,
reference HTML/assets, StaticLandingPage, existing admin authentication and
Prisma/migration/test patterns. Native website conversations must be independent
of tenant tickets: no fake tenant, no auth bypass, no publicly readable admin data.
Use unguessable per-conversation credentials, bounded inputs, rate limits, and
server-authorized replies. Keep production tests isolated from customer records.

Verify each fix locally, deploy through existing workflows, recheck live pages,
then post a factual ticket note and resolve only completed requirements.

## Verification before deployment

- Backend: 62 tests in five suites pass, including authentication/routing,
  per-conversation authorization, message limits, closed chats, confirmed opt-in,
  delivery failure, confirmation expiry and unsubscribe.
- Browser: 10 current-ticket cases passed across initial and focused reruns;
  16 prior public/support cases and 20 onboarding cases pass.
- Desktop/tablet/mobile layout checked at 320, 390, 768 and 1440 px.
- Backend TypeScript build, Roofing Vite production build, admin TypeScript/Vite
  build and admin lint pass. Corporate: 39 HTML files / 34 outputs pass.
- Sales: 23 HTML files / 22 outputs; 41 public routes / 14 CRM isolation routes pass.
- Admin publisher: 15 rollback/publication safety tests and fixture smoke pass;
  14 palette/contrast checks pass.
- Full Roofing frontend TypeScript check is still blocked by existing unrelated
  errors (booking SelectItem props, invoice next/navigation import, attendance
  sample types, sidebar badge types, and other modules). Vite build succeeds.

## Operational notes

Native chat uses separate Prisma tables, not tenant support tickets. Visitor
credentials are random, stored hashed, expire after 30 days, and never appear in
URLs. Admin routes require an active authenticated platform administrator.
Presence expires after 60 seconds; an unattended inbox is not advertised online.
The new admin Website chats route is global even when Sales CRM is selected.
It is deployed from the current unified-admin source via the admin-only publisher,
not the outdated admin source on the Roofing main branch.

Subscriptions require an explicit consent checkbox followed by email confirmation.
Only confirmed, non-unsubscribed records are eligible for future update mailings.
Confirmation/unsubscribe tokens use fragments and are submitted by an explicit
button, not a GET request, to avoid email scanners changing subscription state.
No campaign emails or real booking/signup emails were sent during local tests.
RSS is a real XML feed of published changes, not a placeholder link.

## Production verification and ticket outcomes

All three releases completed successfully:

- Roofing/backend/corporate `ff9a1e0`, Actions run `36272461957`.
- Unified admin UI `a187c7d`, admin-only Actions run `36272525768`.
- Sales public site `d950d79`, Actions run `36272273029`.

The new migration applied successfully. Production reran all 62 backend tests,
verified SMTP connectivity without sending mail, and passed Roofing/Sales shared
admin authentication and route-isolation checks.

Manual production checks:

- Clicked Sales, corporate and Roofing header logos back to their homepages.
- About: shortened heading, first-viewport buttons, six rendered icons, and exact
  attached dashboard image confirmed. Deployed SHA-256 matches the attachment.
- Careers: exact supplied image renders at 1671x941; blue ZODO title and 390px
  mobile layout checked. Pricing badge fully visible at 390px with zero overflow.
- Contact: expanded FAQs and clicked the real booking link to the form without
  submitting a booking. Both update subscription buttons opened on mobile.
- RSS returns HTTP 200 with text/xml and valid RSS markup.
- Roofing Workflow label centered at 1440px and 390px, with zero page overflow.
- Created one labelled QA website conversation with no email/customer data,
  replied from the real admin inbox, sent a visitor reply, then closed it.
  All three messages persisted, and the visitor saw the closed state.
- Invalid conversation token returns 404; admin without token returns 401;
  invalid newsletter input returns 400 without sending mail.
- Roofing chat dialog fits 390px (354px wide, within viewport). No real newsletter
  email delivery was attempted; its success/failure and confirmation workflows
  were tested with mocked transport, plus live SMTP connection verification.

Final local browser runs: current-ticket suite **10/10**, prior public/support
suite **16/16**, onboarding suite **20/20**. Backend **62/62**.

Posted a specific verification reply and re-read the final RESOLVED status for
**TK-0147 and TK-0150 through TK-0159: 11 tickets resolved**.

Re-read the queue after updates. Four tickets remain unchanged and in progress:

- **TK-0098:** no newer onboarding design is attached. Existing completion and
  invitation-error workflows pass; the unseen WhatsApp design cannot be matched.
- **TK-0116:** only the old hero screenshot is attached. The promised four newer
  graphics are absent; no logos or artwork were invented/substituted.
- **TK-0146:** exact approved public phone number is not supplied. The previously
  fixed Surrey location and contact@zodo.ca remain live.
- **TK-0101:** user explicitly reserved the real two-step-security test. No
  production security settings or comments were changed.
