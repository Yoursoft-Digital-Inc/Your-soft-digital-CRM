# Open Support Ticket Release

Scope: the 11 Open tickets in the Roofing CRM admin support inbox, inspected September 11, 2026.
No backend, admin, authentication, database, or tenant-data changes.

## Ticket Map

| Ticket | Report | Implementation | Status |
| --- | --- | --- | --- |
| TK-0040 | ZODO mobile hero graphics clipped | Shared contained graphic grid, separate text row, fixed-size typography | Local verified |
| TK-0041 | Collaboration graphics too small | Full-width paired illustrations without inherited card padding | Local verified |
| TK-0042 | Scheduling graphics too small | Larger weekly schedule and edge-aligned chart pair | Local verified |
| TK-0043 | Tracking graphics gaps | Remove gaps and inset image whitespace at the media frame | Local verified |
| TK-0044 | Roofing hero alignment | Same responsive graphic frames with existing Roofing assets | Local verified |
| TK-0045 | Solutions carousel | Three-second rotation, controls, pause, swipe, keyboard focus, reduced-motion and resize handling | Local verified |
| TK-0046 | Roofing feature sizing/alignment | Shared responsive feature media rules | Local verified |
| TK-0047 | Use updated workflow design code | Screenshot shows old layout; available reference workflow CSS is identical to production. Requested exact updated file from user | BLOCKED: missing design source |
| TK-0048 | Contact icons missing | Bundled Lucide React portals; remove obsolete CDN initialization | Local verified |
| TK-0049 | Footer destinations and design | Roofing-local URLs in both footer implementations, light aligned mobile footer, Roofing-specific page content | Local verified |
| TK-0010 | ZODO pricing comparison clipped | Accessible mobile plan selector, two visible columns, preserved billing controls | Local verified |

## Verification

- `node corporate-site/test-open-tickets.mjs`: 19 scenarios passed; zero browser runtime errors.
- `ROOFING_URL=http://127.0.0.1:5188 CORPORATE_URL=http://127.0.0.1:8768 node corporate-site/test-support-tickets.mjs`: 18 previous regression scenarios passed.
- Browser widths: 320, 390, 768, 1440. Screenshots saved under ignored `output/support-eleven`.
- Manual screenshot inspection: both heroes, both feature sections, carousel, contact cards, pricing comparison, footers.
- In-app browser: manually exercised previous/next carousel controls and Roofing Contact footer navigation.
- Scoped axe WCAG 2 A/AA audit: carousel, contact methods, pricing comparison all returned zero violations after fixes.
- Vite production build: 4,303 modules, successful (latest local build 28.26s).
- Corporate build: 11 pages; 29 HTML files and 23 required outputs verified.
- Focused ESLint and JavaScript syntax checks passed.
- TypeScript baseline comparison: 193 existing diagnostics before/after, zero added diagnostics.
- Static publisher safety tests: 3 passed, including rollback.

## Deployment Safety

The VPS checkout is `edb7c02` with the previous public UI release `6b96aaa` applied as a scoped patch.
The release verifies the expected source hashes for that exact state before applying only the new public UI changes.
It builds using existing production environment/dependencies, backs up files outside the web root, publishes assets before HTML,
retains old hashed assets for open tabs, and verifies HTTPS responses. Failures roll back the two public sites and the source patch.
No broad main-branch reset, backend restart, admin build, schema migration, or customer mutation is performed.

Production deployment and ticket replies/statuses are pending live verification. TK-0047 must remain Open until the updated design is supplied.
