# Open Support Ticket Release

Scope: the 11 Open tickets in the Roofing CRM admin support inbox, inspected September 11, 2026.
No backend, admin, authentication, database, or tenant-data changes.

## Ticket Map

| Ticket | Report | Implementation | Status |
| --- | --- | --- | --- |
| TK-0040 | ZODO mobile hero graphics clipped | Shared contained graphic grid, separate text row, fixed-size typography | Live verified; Resolved |
| TK-0041 | Collaboration graphics too small | Full-width paired illustrations without inherited card padding | Live verified; Resolved |
| TK-0042 | Scheduling graphics too small | Larger weekly schedule and edge-aligned chart pair | Live verified; Resolved |
| TK-0043 | Tracking graphics gaps | Remove gaps and inset image whitespace at the media frame | Live verified; Resolved |
| TK-0044 | Roofing hero alignment | Same responsive graphic frames with existing Roofing assets | Live verified; Resolved |
| TK-0045 | Solutions carousel | Three-second rotation, controls, pause, swipe, keyboard focus, reduced-motion and resize handling | Live verified; Resolved |
| TK-0046 | Roofing feature sizing/alignment | Shared responsive feature media rules | Live verified; Resolved |
| TK-0047 | Use updated workflow design code | Screenshot shows old layout; available reference workflow CSS is identical to production. Requested exact updated file from user | BLOCKED: missing design source; Open |
| TK-0048 | Contact icons missing | Bundled Lucide React portals; remove obsolete CDN initialization | Live verified; Resolved |
| TK-0049 | Footer destinations and design | Roofing-local URLs in both footer implementations, light aligned mobile footer, Roofing-specific page content | Live verified; Resolved |
| TK-0010 (Roofing Demo) | ZODO pricing comparison clipped | Accessible mobile plan selector, two visible columns, preserved billing controls | Live verified; Resolved |

## Verification

- `ROOFING_URL=https://roofing.zodo.ca CORPORATE_URL=https://www.zodo.ca node corporate-site/test-open-tickets.mjs`: 19 live scenarios passed; zero browser runtime errors. Also passed local development and compiled-preview runs.
- `ROOFING_URL=https://roofing.zodo.ca CORPORATE_URL=https://www.zodo.ca node corporate-site/test-support-tickets.mjs`: 18 live regression scenarios passed; zero browser runtime errors. Also passed locally.
- Browser widths: 320, 390, 768, 1440. Screenshots saved under ignored `output/support-eleven`.
- Manual screenshot inspection: both heroes, both feature sections, carousel, contact cards, pricing comparison, footers.
- In-app browser: manually exercised previous/next carousel controls and Roofing Contact footer navigation.
- Scoped axe WCAG 2 A/AA audit: carousel, contact methods, pricing comparison all returned zero violations locally and live after fixes. This is not a full-site accessibility certification.
- Vite production build: 4,303 modules, successful (latest local build 11.28s; VPS build 33.64s).
- Corporate build: 11 pages; 29 HTML files and 23 required outputs verified.
- Focused ESLint and JavaScript syntax checks passed.
- TypeScript baseline comparison: 193 existing diagnostics before/after, zero added diagnostics.
- Static publisher safety tests: 3 passed, including rollback.

## Deployment Safety

The VPS checkout remains `edb7c02` with scoped public UI release patches applied.
Each release verifies the expected source hashes for the preceding deployed release before applying only the new public UI changes.
It builds using existing production environment/dependencies, backs up files outside the web root, publishes assets before HTML,
retains old hashed assets for open tabs, and verifies HTTPS responses. Failures roll back the two public sites and the source patch.
No broad main-branch reset, backend restart, admin build, schema migration, or customer mutation is performed.

## Production Result

- Initial release `4b6b027e984062c647c07e88cdadb34dc035c87d`: successful deployment, run `34601673347`.
- Follow-up release `01e3b985c34d0c6c11eb25db038cdab7957348be`: successful deployment, run `34601857723`, attempt 2. The first attempt timed out while connecting to SSH, before server writes.
- Deployment run: https://github.com/YoursoftDigitalCanada/Your-soft-digital-CRM/actions/runs/34601857723
- Published and HTTPS-verified 403 Roofing files and 244 corporate-site files.
- Rollback backup: `/var/backups/zodo-support-ui/01e3b985c34d0c6c11eb25db038cdab7957348be`.
- All ten fixed tickets received public replies and were marked Resolved only after live verification.
- Refreshed the admin inbox and reopened all ten tickets individually: saved replies and Resolved statuses confirmed.
- Reopened TK-0047 separately: explanatory reply saved and status remains Open pending the updated HTML/CSS or ZIP.
- Final Roofing inbox counts: All 65, Open 1, In progress 0, Waiting 0, Resolved 27, Closed 37.
