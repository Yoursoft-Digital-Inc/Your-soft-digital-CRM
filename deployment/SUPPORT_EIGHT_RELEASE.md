# Eight in-progress support tickets: 2026-09-11

## Scope and Status

| Ticket | Report | Implementation | Verification |
| --- | --- | --- | --- |
| TK-0050 | Roofing Terms mobile menu/footer | Reuse homepage navigation, drawer, and light footer | PASS; live verified; public reply saved; CLOSED |
| TK-0051 | Privacy duplicate/clipped headings | One responsive heading per section; naturally sized React panels | PASS; live verified; public reply saved; CLOSED |
| TK-0052 | Privacy breadcrumb alignment | Center text inside accessible touch targets | PASS; live verified; public reply saved; CLOSED |
| TK-0053 | Dark Privacy footer | Shared light website footer on both legal pages | PASS; live verified; public reply saved; CLOSED |
| TK-0054 | Incorrect CRM favicon | Existing four-color Z app icon, cache-versioned | PASS; live verified; public reply saved; CLOSED |
| TK-0055 | Terms inconsistent with ZODO legal design | Shared light legal layout and blue accents; existing legal wording preserved | PASS; live verified; public reply saved; CLOSED |
| TK-0056 | Corporate Terms mobile clipping | Build accordions for every section, include SMS navigation, remove fixed expanded height | PASS; live verified; public reply saved; CLOSED |
| TK-0007 | Missing sixth mobile integration icon | Gmail already shipped in cf771e8; verified existing six-card grid | PASS; live verified; public reply saved; CLOSED |

## Checks

- Frontend Vite production build: PASS (4,301 modules, 11.93 seconds).
- Focused ESLint: PASS.
- TypeScript comparison: 193 diagnostics before and after; zero introduced. Existing project-wide errors remain outside this ticket scope.
- Corporate build: 11 pages; static assertions: 29 generated HTML files and 23 required outputs PASS.
- Support browser regression suite: 18 scenarios PASS on both development and compiled preview, widths 320/390/768/1440; zero browser runtime errors.
- Static publisher: 3 unit tests PASS, including rollback of both sites after failed HTTPS verification.
- No legal wording, backend APIs, authentication logic, account data, or integration capabilities changed.

## Deployment

The dedicated Support UI release workflow applies only the allowlisted public frontend changes on top of the verified VPS source baseline edb7c02. It rejects conflicting source changes and verifies each nginx document root. Existing production environment files and dependencies are used for the build without printing credentials.

Both website artifacts are backed up outside their document roots. Assets publish before HTML; old hashed chunks remain for existing browser sessions. HTTPS responses are checked against the new build. Failed publication restores both websites and reverses the source patch. No backend/admin deployment, database migration, nginx edit, or service restart occurs.

Release 6b96aaa25791c47c315e8350a5a5b68e9d7774b2 is live. GitHub Actions run 34596515725 succeeded; the VPS build completed in 32 seconds, with 402 Roofing and 244 corporate files published and HTTPS-verified. Backups are at /var/backups/zodo-support-ui/6b96aaa25791c47c315e8350a5a5b68e9d7774b2. An earlier attempt stopped at SSH key verification before making changes; the successful run pins the previously verified Ed25519 key.

All 18 browser scenarios also passed against https://roofing.zodo.ca and https://www.zodo.ca. Live mobile screenshots were reviewed. All eight customer-visible replies and CLOSED statuses were verified again after refreshing the admin inbox. Final counts: All 65, Open 11, In progress 0, Waiting 0, Resolved 9, Closed 45.

Source changes are committed on codex/support-eight-20260911 and applied as a scoped patch on the VPS. Future broad main-branch deployments must include these UI changes and preserve the separately deployed unified-admin gateway; this release intentionally does not reset the server checkout or deploy the backend.
