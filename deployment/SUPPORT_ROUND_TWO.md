# Support Round Two

Roofing admin queue inspected September 12, 2026: 73 total, 10 Open, 0 In progress, 26 Resolved, 37 Closed.

## Implementation Map

| Ticket | Scope | Reuse / change | Status |
| --- | --- | --- | --- |
| TK-0040 | Reopened corporate mobile hero | User clarified that images must sit at the corners, not centered in each frame. Corporate-only edge alignment keeps all four images contained | Local verified |
| TK-0047, TK-0059 | Updated lead-to-job workflow design | Both attachments show the current layout; requested the exact updated design source | Awaiting reference |
| TK-0057 | Three solution items in one desktop row | Shared support-mobile.css and responsive SolutionCarousel; keep mobile controls | Local verified |
| TK-0058 | Solutions destination | Existing /solutions route; update shared static navigation and footer mapping | Local verified |
| TK-0060 | Legal active headings and sidebar | Existing PublicLegalPage and public-legal.css; scroll tracking, fractional-pixel tolerance, sticky sidebar and shared active state | Local verified |
| TK-0061 | Blog category filtering | Existing static-page event delegation; actual buttons, exact categories, router/history synchronization; reconnect the dead mobile drawer to the shared homepage navigation | Local verified |
| TK-0062 | Only real pagination pages | Replace mock page controls with the current single page | Local verified |
| TK-0063 | Article icons | Existing Lucide portal map and scoped article sizing | Local verified |
| TK-0064 | Article footer consistency | Reuse homepage footer markup and styles; remove separate article footer overrides | Local verified |

Visual intent: preserve the established Roofing colors, assets, type, and spacing; remove inconsistencies, not redesign the site.
Content stays in the existing hero, solution, article, and footer sections. Mobile carousel motion remains optional and pausable;
desktop shows all solution items together. Legal navigation highlights follow scrolling without hiding desktop content.

Work is isolated from the user's dirty main worktree. No backend, authentication, database, tenant, or admin changes planned.
Verification and deployment results will be recorded after execution. No ticket is resolved solely from code inspection.

## Local Verification

- New browser regression suite: 20 scenarios passed, zero browser runtime errors, at 320/390/768/1440px.
- Prior open-ticket suite: 19 scenarios passed, including the new corporate corner-position assertions.
- Prior legal/support suite: 18 scenarios passed, including protected-route login enforcement.
- Corporate build: 11 pages; 29 HTML files and 23 required outputs verified.
- Publisher and rollback safety unit tests: 3 passed.
- Final frontend production build: 4,303 modules, passed in 15.55 seconds.
- Focused mobile axe WCAG A/AA audits: blog filters/pagination, article feature icons and privacy legal content, all three passed with zero violations in the audited regions.
- TypeScript baseline comparison using the same installed dependencies: 179 existing diagnostics before and after, zero added. Full-project type checking is not clean.
- Scoped ESLint: zero errors; one pre-existing hook-dependency warning in LandingSections.tsx.
- Manual browser inspection: corner-anchored corporate hero, desktop three-item solution row, article icons, blog filtering and browser history, legal active headings, and blog mobile navigation.
