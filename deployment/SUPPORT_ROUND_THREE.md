# Support Round Three

Initial Roofing queue: 87 total, 16 Open, 0 In progress, 34 Resolved, 37 Closed.
The prior eight fixes remain Resolved. Fourteen new requests were added.

## Implementation Map

| Ticket | Request | Existing implementation | Verification/status |
| --- | --- | --- | --- |
| TK-0066, TK-0069 | Restore hero AI badge/yellow shape and match mobile reference composition | corporate reference assets, support-refinements.css | Local visual/interaction tests pass |
| TK-0067, TK-0068 | Corporate legal mega-menu, breadcrumbs, synchronized headings/scroll | build.mjs shared navigation, reference/js/script.js legal accordions | Local tests pass, scoped accessibility retest |
| TK-0070 | Overlapping workspace/team graphics | corporate feature SVGs and responsive styles | Local visual/geometry checks pass |
| TK-0071 | Time-management graphic edge alignment | corporate feature SVGs and responsive styles | Local visual/geometry checks pass |
| TK-0072 | Solutions pill | Existing Features pill style, corporate override | Local visual/style checks pass |
| TK-0073 | Inset/overlapping task tracking graphics | corporate feature SVGs and responsive styles | Local visual/geometry checks pass |
| TK-0074 | Create Ticket footer clipped at normal zoom | Support.tsx, existing Dialog/handlers/upload service | Five viewport tests pass; final accessibility retest |
| TK-0075 | Pricing comparison selector side padding | Corporate pricing toolbar shown in attachment (despite Roofing ticket title) | Local interaction/spacing tests pass |
| TK-0076 | Product demo/features links | reference product anchors and runtime link handling | Actual clicks tested locally |
| TK-0077 | Contact demo link | reference contact anchor and runtime link handling | Actual click tested locally |
| TK-0078 | Pricing get-started links | reference pricing anchors; existing signup route | Three signup targets and contact target verified |
| TK-0079 | Demo CTA link and dotted background | Product CTA shown in attachment; booking pattern | Click tested; visual verification pending |
| TK-0047, TK-0059 | Updated workflow design shared in WhatsApp | Requested attachment/local path; no WhatsApp access assumed | Awaiting file |

Visual thesis: match the supplied ZODO assets and reference compositions, preserving the established palette and readable responsive layout.
Content plan: retain existing hero, solution, feature, pricing and final-CTA content; restore the supplied AI product badge without invented customer claims.
Interaction thesis: retain reduced-motion behavior, working mobile drawers and keyboard navigation; use the existing menu reveal and legal section navigation.

Changes are isolated from the dirty main worktree. Preserve production APIs, permissions, validation and ticket upload/submission contracts.
No test ticket or booking will be submitted to production. Resolve support requests only after tested deployment.

## Local Verification

- Corporate build: 11 pages; build verifier: 29 generated HTML files, 23 required outputs.
- New corporate interaction suite: 16 scenarios at 320/390/768/1440px, zero page errors.
- Support form: five sizes from 320x568 to 1366x768, validation, 10 attachments, internal scrolling and existing multipart payload tested with mocked API only.
- Prior open-ticket suite: 19 scenarios pass; prior round-two suite: 20 scenarios pass.
- Production frontend build passes. Scoped ESLint passes.
- Application TypeScript check: 177 existing diagnostics remain; zero in changed components. Two existing Support priority type errors corrected without changing its payload.
- Static deployment publisher safety tests: 3 pass.
- No authentication, permission, tenant, booking, email or upload API contracts changed.
- New mobile reference intentionally supersedes the previous equal-sized/fully-contained corporate hero frames; Roofing retains those existing frame checks.
- Final modal verification includes assistant launcher hidden during dialogs/restored afterward, live dropdown selection, and a passing scoped WCAG A/AA audit.
- Four scoped legal/menu WCAG A/AA checks pass at 390px and 1440px. The green preview badge was darkened within the existing palette for readable contrast.
- Frontend final local production build: 4,303 modules, 15.64 seconds, successful.

## Deployment

- Initial release: `28908a7573aed9bb132ef6e9940146fde8e8c265`, successful workflow run `34707357232`.
- Final label-alignment follow-up: `88a6f13f46ea6643bd7183f846dec32a31b29b22`, successful workflow run `34707808477`.
- Both releases used source-hash verification against the preceding scoped release, non-destructive source patches, staged builds and static-directory backups. The admin/backend gateway was not redeployed or modified.
- Initial VPS build: 57.58 seconds. Published/verified 403 Roofing and 244 corporate static files.
- Backups are in `/var/backups/zodo-support-ui/<release-sha>`.

## Live Verification and Resolution

- All 16 corporate scenarios passed against `https://www.zodo.ca` at 320/390/768/1440px with no page errors, including actual product/contact booking clicks and pricing Contact sales navigation.
- All five support form scenarios passed against the deployed Roofing bundle with mocked authentication/API responses. Validation, priority selection, 10 attachments, existing multipart requests, internal scrolling, reachable footer, and assistant hide/restore passed. No test ticket or file was sent to production.
- Five scoped WCAG A/AA audits passed on the live deployment: four legal/menu checks and one ticket-dialog check.
- Browser visual review covered live mobile hero/corners/AI badge and final centered Solutions pill. Final pill padding matches Features at 390px and 1440px; its horizontal center offset is zero.
- Local screenshot review covered hero (320/390/1440), feature overlap (320/390), task artwork, product dotted CTA, and ticket modal (320/1366). Remaining tested viewport screenshots are retained in `output/support-round-three/`; live corporate captures are in its `live/` directory. Generated screenshots are not committed.
- Unauthenticated production Support access redirected to login. A real authorized login reached the dashboard, but that browser session returned to login before manual ticket-form verification; therefore the live form verification is explicitly simulated, not a claimed real production submission. Authentication was not weakened to perform testing.
- Fourteen public replies were saved and verified, followed by Resolved status: TK-0066 through TK-0079 inclusive.
- After refreshing the support inbox: **87 total, 2 Open, 0 In progress, 0 Waiting, 48 Resolved, 37 Closed**.
- TK-0047 and TK-0059 remain Open. The customer says the updated workflow file is in a WhatsApp group; its attachment or exact local path was requested. No WhatsApp access or missing design content was assumed.

## Roofing Hamburger Follow-up

- The Contact hamburger's bars stretched across a 44px touch target with `space-between`, making the icon oversized. Shared Roofing-only styles now center three 22x2px bars inside a 44x44px control with a light border, hover state and visible focus outline.
- The About and Product pages also lacked working menu handlers. They now reuse the existing homepage navigation and drawer; old drawer markup is removed before import to avoid duplicate IDs. Existing content and backend behavior are preserved.
- `corporate-site/test-roofing-hamburger.mjs`: 60 local checks passed across 10 public routes at 320, 390, 462, 768, 1024 and 1440px. Checks cover glyph geometry, hover stability, touch target size, viewport containment, click/Enter/Space opening, closing, and desktop navigation visibility. Zero browser runtime errors.
- Scoped ESLint passed; frontend production build passed with 4,303 modules in 18.89s. Corporate build produced 11 pages; verifier passed for 29 HTML files and 23 required outputs. Three static-publisher safety tests passed.
- Deployed source: `ca12811b79c30071a6dc1b9867f4a93e11de29ff`, successful workflow `34711690579`. VPS frontend build passed in 31.03s; 403 Roofing and 244 corporate static files published and verified. Previous source hashes were verified before deployment; no backend or authentication changes were deployed.
- Manual browser verification covered the corrected local Contact header at 390px and 768px, live Contact appearance and menu opening/closing, live About/Product menu opening and Escape closing, and the live menu's Sign in link reaching the login form. Browser viewport overrides were reset afterward.
- The same 60 responsive menu checks also passed against `https://roofing.zodo.ca` after deployment, with zero browser runtime errors. Production API requests were blocked by the test harness; no test mutations were sent.
- No support tickets, contact messages or booking forms were submitted in this follow-up. The earlier support queue counts above are historical, not newly re-audited.
