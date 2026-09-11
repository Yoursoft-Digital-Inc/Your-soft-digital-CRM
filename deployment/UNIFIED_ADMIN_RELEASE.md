# Unified Admin Production Release

## Sidebar Placement Update

The admin-only update at commit `24bfd00339a09f332a2e6533f4df434ebef52e11`
moves the CRM selector into the sidebar workspace box below the logo. There is
no selector in the top bar or login page. It remains usable in the mobile drawer
and collapsed desktop sidebar. Login, API routing and backend services did not change.

Successful publication: https://github.com/YoursoftDigitalCanada/Your-soft-digital-CRM/actions/runs/34593003326

Lint, production build, 14 palette checks, publisher tests and the expanded
browser switching test passed. The browser test used 90 mocked API requests,
including switching at 320/390px and in the collapsed sidebar; no production
mutation was sent. Screenshots were reviewed at 390px and 1440px. Public HTML,
JavaScript and CSS were checked against the tested build, and the production
browser loaded the new `index-BltviQem.js` bundle.

## Initial Backend and UI Release

Published September 11, 2026 at 09:54 UTC to https://admin.zodo.ca.

- Runtime commit: `d754cb2e00080cc5eef340a67ae56562cd1e8160`.
- Release branch: `codex/unified-admin-live-20260911`.
- Successful workflow: https://github.com/YoursoftDigitalCanada/Your-soft-digital-CRM/actions/runs/34586437480
- Admin document root: `/var/www/zodo-crm/admin-panel/dist`.
- Backend process restarted: `zodo-crm-api` only.
- No customer records, tenant settings, or subscriptions were mutated.

## Scope and Authentication

One platform admin login serves both workspaces. The CRM selector exists only
inside the authenticated panel. An active platform SUPER_ADMIN can switch
between Roofing and Sales without entering a second password. Existing manager
access is not elevated. Each request rechecks the platform admin's active role.

A dedicated Sales service account was created with a randomly generated
password held only in the Roofing backend's private `.env`. The browser never
receives this password or its Sales session token. No credentials were added to
the repository or deployment logs. No customer-facing frontend was republished.

## Verification

- Admin TypeScript/Vite production build, lint and brand contrast check: PASS.
- Backend compiled from the existing live source, retaining other VPS fixes: PASS.
- Gateway Jest tests: 22 passed, including real Express/compression SSE regression.
- Static publisher tests: 15 passed.
- Scoped source/environment update tests: 6 passed.
- Existing browser switch test: PASS using 65 intercepted API requests and local
  synthetic data, not production mutations. This exercises one login, all panel
  modules, CRM switches, per-tab selection, record-detail reset and logout.
- Live Roofing API verification: 16 tenants, matching the independent DB count.
- Live Sales gateway verification: 8 tenants, matching the independent DB count.
- Both workspaces: metrics, tenant list/detail, revenue, subscriptions, health,
  audit logs, support team, support tickets and connected SSE event verified.
- Unauthenticated gateway access returns 401; unapproved gateway paths return 404.
- Public CORS response allows the established `https://admin.zodo.ca` origin.
- Production login opened in the browser with the new single-login copy and no
  selector. Mobile login inspected at 390x844. Unauthenticated `/tenants` redirected
  to `/login`. Viewport override reset after testing.
- Public HTML, JavaScript and CSS match the locally tested build byte-for-byte.

Authenticated live API checks used a short-lived verification session entirely
inside the VPS. An interactive browser sign-in using the operator's password was
not performed. Authenticated dropdown interactions were tested with API fixtures.

## Backups and Rollback

Release ID: `d754cb2e00080cc5eef340a67ae56562cd1e8160-34586437480-1`.

- Backend sources, previous compiled output, private environment and manifest:
  `/var/backups/zodo-unified-admin/d754cb2e00080cc5eef340a67ae56562cd1e8160-34586437480-1`.
- Admin static file backup and publisher manifest:
  `/var/backups/zodo-admin/d754cb2e00080cc5eef340a67ae56562cd1e8160-34586437480-1`.

Backups are outside public document roots. The deployer automatically restores
the previous backend and newly provisioned service account if compilation or
live verification fails. The static publisher independently rolls back failed
asset/HTTPS verification. This rollback path was exercised by the first release
attempt, which detected SSE compression buffering; that defect was fixed before
the successful release.

For a later manual rollback, restore only this release's manifested backend
files and compiled output, restart `zodo-crm-api`, use the static publisher's
`rollback --release-id` command, and revoke the bridge account if no longer used.
First check for later releases so subsequent changes are not overwritten.

## Future Releases

This is a scoped release branch, based on the previously deployed admin redesign.
The main deployment workflow does not publish the admin panel and resets backend
source to `main`. Integrate the gateway/config/routes changes into `main` before
the next general main deployment, or that workflow can remove the gateway. Do not
replace unrelated backend or corporate-site changes with this branch wholesale.
