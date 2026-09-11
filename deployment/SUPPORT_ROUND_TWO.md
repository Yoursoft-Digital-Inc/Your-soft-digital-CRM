# Support Round Two

Roofing admin queue inspected September 12, 2026: 73 total, 10 Open, 0 In progress, 26 Resolved, 37 Closed.

## Implementation Map

| Ticket | Scope | Reuse / change | Status |
| --- | --- | --- | --- |
| TK-0040 | Reopened corporate mobile hero | User clarified that images must sit at the corners, not centered in each frame. Corporate-only edge alignment keeps all four images contained | Live verified / Resolved |
| TK-0047, TK-0059 | Updated lead-to-job workflow design | Both attachments show the current layout; requested the exact updated design source | Awaiting reference |
| TK-0057 | Three solution items in one desktop row | Shared support-mobile.css and responsive SolutionCarousel; keep mobile controls | Live verified / Resolved |
| TK-0058 | Solutions destination | Existing /solutions route; update shared static navigation and footer mapping | Live verified / Resolved |
| TK-0060 | Legal active headings and sidebar | Existing PublicLegalPage and public-legal.css; scroll tracking, fractional-pixel tolerance, sticky sidebar and shared active state | Live verified / Resolved |
| TK-0061 | Blog category filtering | Existing static-page event delegation; actual buttons, exact categories, router/history synchronization; reconnect the dead mobile drawer to the shared homepage navigation | Live verified / Resolved |
| TK-0062 | Only real pagination pages | Replace mock page controls with the current single page | Live verified / Resolved |
| TK-0063 | Article icons | Existing Lucide portal map and scoped article sizing | Live verified / Resolved |
| TK-0064 | Article footer consistency | Reuse homepage footer markup and styles; remove separate article footer overrides | Live verified / Resolved |

Visual intent: preserve the established Roofing colors, assets, type, and spacing; remove inconsistencies, not redesign the site.
Content stays in the existing hero, solution, article, and footer sections. Mobile carousel motion remains optional and pausable;
desktop shows all solution items together. Legal navigation highlights follow scrolling without hiding desktop content.

Work is isolated from the user's dirty main worktree. No backend, authentication, database, tenant, or admin code changes were made.
Tickets were resolved only after deployment and live verification.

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

## Production Verification and Deployment

- Release commit: `43cfb09f64a07901c650cee5d56e29ad9be06cfa`, pushed to `codex/support-round-two-20260912`.
- GitHub Actions run: https://github.com/YoursoftDigitalCanada/Your-soft-digital-CRM/actions/runs/34646440522, succeeded in 1m31s.
- Server source hashes matched the previous verified release. The scoped patch did not reset the VPS checkout or deploy unrelated local changes.
- VPS Vite production build: 4,303 modules, passed in 54.26s.
- Published and HTTPS-verified Roofing: 403 files; corporate ZODO: 244 files.
- Backups: `/var/backups/zodo-support-ui/43cfb09f64a07901c650cee5d56e29ad9be06cfa`.
- Live browser suites: 20 new scenarios + 19 prior open-ticket scenarios + 18 legal/support scenarios = 57 passed, zero browser runtime errors. Viewports: 320/390/768/1440px. Tests blocked API mutation traffic.
- Live focused axe audits: all three audited regions passed WCAG A/AA checks with zero reported violations. This is a scoped check, not a whole-site accessibility certification.
- Manual production browser checks: 390px corporate corner graphics (new stylesheet hash `8451c8386953`), Roofing blog Estimates filter and mobile drawer, mobile Solution link opening the dedicated page, article feature icons, desktop privacy Introduction and Information We Collect synchronized highlights, and desktop three-item solutions row.
- The existing browser tab initially retained the previous corporate document; loading a fresh document confirmed the new hashed stylesheet and 8px corner inset. Fresh-context automated tests used the normal production URL without a cache-busting query.
- Existing full-project TypeScript failures remain unchanged: 179 baseline and current diagnostics, zero added. They were not described as passing.

## Ticket Verification

Public resolution replies were posted and the following eight statuses were set to Resolved only after live checks: TK-0040, TK-0057, TK-0058, TK-0060, TK-0061, TK-0062, TK-0063, TK-0064.
After refreshing the inbox, each ticket was reopened for read-only verification of both its Resolved status and exact saved reply; all eight passed.

Final Roofing queue: 73 total, 2 Open, 0 In progress, 0 Waiting, 34 Resolved, 37 Closed.

TK-0047 and TK-0059 remain Open. Their screenshots show the current Lead-to-job automation layout; an identifiable updated HTML/CSS/ZIP source is still needed to implement the requested exact replacement. TK-0059 now has a public request for that source; TK-0047 already had the equivalent request and was not duplicated.
