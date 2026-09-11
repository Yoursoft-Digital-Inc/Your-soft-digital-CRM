# Eight in-progress support tickets: 2026-09-11

## Scope and Status

| Ticket | Report | Implementation | Verification |
| --- | --- | --- | --- |
| TK-0050 | Roofing Terms mobile menu/footer | Reuse homepage navigation, drawer, and light footer | Local PASS; live pending |
| TK-0051 | Privacy duplicate/clipped headings | One responsive heading per section; naturally sized React panels | Local PASS; live pending |
| TK-0052 | Privacy breadcrumb alignment | Center text inside accessible touch targets | Local PASS; live pending |
| TK-0053 | Dark Privacy footer | Shared light website footer on both legal pages | Local PASS; live pending |
| TK-0054 | Incorrect CRM favicon | Existing four-color Z app icon, cache-versioned | Local PASS; live pending |
| TK-0055 | Terms inconsistent with ZODO legal design | Shared light legal layout and blue accents; existing legal wording preserved | Local PASS; live pending |
| TK-0056 | Corporate Terms mobile clipping | Build accordions for every section, include SMS navigation, remove fixed expanded height | Local PASS; live pending |
| TK-0007 | Missing sixth mobile integration icon | Gmail already shipped in cf771e8; verified existing six-card grid | Local PASS; final live check pending |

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

Live verification and ticket replies/status updates will be recorded after successful deployment. Do not close a ticket based only on this local checklist.
