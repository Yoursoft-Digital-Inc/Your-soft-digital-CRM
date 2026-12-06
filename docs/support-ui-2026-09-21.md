# Support UI follow-up: September 21

Visual thesis: preserve the existing ZODO visual system and fix specific inconsistencies; redesign the workflow section with unchanged content as explicitly requested.
Content plan: retain the current header, page content and footer; share the homepage header across corporate routes.
Interaction thesis: reliable hover and keyboard mega menu, synchronized policy navigation, and the existing responsive menu and native plan selector.

| Ticket | Implementation map | Status |
| --- | --- | --- |
| TK-0067 | Corporate build shares homepage header; shared runtime owns desktop navigation; policy script synchronizes active heading/navigation | Live verified; replied; Resolved |
| TK-0072 | Use the same pill class as Features; remove conflicting Solutions override | Live verified; replied; Resolved |
| TK-0075 | Add inner padding to the mobile plan selector without restoring wide-table scrolling | Live verified; replied; Resolved |
| TK-0122 / TK-0128 | Reuse compact Z favicon with a fresh URL; prevent landing pages overriding it | Live verified; replied to both; Resolved |
| TK-0047 | User confirmed: redesign with the same content. Refreshed workflow grid, numbered stages and automation panel preserve all nine steps, seven descriptions, copy and graphics on both sites | Live desktop/mobile verified; replied; Resolved |
| TK-0116 | New hero assets promised by requester, still not attached | In Progress; blocked on assets |

No API contracts, authentication, tenant logic, or legal policy text change.
## Verification

- Corporate build: 12 pages; build assertions passed for 32 generated HTML files and 27 required outputs.
- Browser regression suite: 34 passed (1.1m), including the existing 17 support workflow regressions. Local API requests are mocked; no production test mutations.
- Desktop hover, keyboard open, preview switching and Escape tested on all 12 corporate routes.
- Public-page layout checks at 320, 390, 768 and 1440px: matching pill styles, working plan selection, no page overflow, policy highlighting, and mobile menu/accordion behavior.
- Compact favicon: 256x256 asset and one shared icon on Roofing login, homepage and policy routes.
- Frontend unit tests: 105 passed, 0 failed.
- Scoped ESLint and git diff whitespace checks passed.
- Frontend production build passed (4312 modules, 12.48s).
- Browser visual inspection: desktop policy mega menu; 390px mobile menu, homepage Solutions label and pricing comparison; 320px pricing selector screenshot.

## Follow-up redesign

- User approved redesigning TK-0047 with the existing content, not a 15-stage conversion.
- Both marketing homepages use the same scoped workflow stylesheet. The build test enforces equality to prevent design drift. Existing copy and assets are unchanged.
- Expanded browser suite: 42 passed (1.6m). Final alignment adjustment rechecked: all 8 corporate/Roofing workflow cases passed (50.6s).
- Final production build: 4312 modules, passed in 27.98s. Corporate build assertions and scoped lint passed.
- Initial release fdabf9c deployed successfully via run 35625958813; live menu, mobile accordion, label styling and 16px pricing padding verified after reload.
- Production asset verification caught the route allowlist rejecting the new favicon filename. The final icon uses the existing allowed /favicon.png path with a new cache revision; its live HTTP 200 response matches the reviewed 256x256 compact Z asset byte-for-byte.
- Deployment of final code commit `947aebeca9afff02098f8b9e750deca7e824e768` succeeded through the established VPS workflow, run [35627775077](https://github.com/YoursoftDigitalCanada/Your-soft-digital-CRM/actions/runs/35627775077). The deploy job passed in 2m44s, including its production build and health checks.
- Final live Roofing login declares exactly one icon: `/favicon.png?v=zodo-mark-20260921`, with sizes `256x256`.
- Final favicon-focused browser regression: 1 passed (8.5s). Deployment route and Nginx hardening tests: 9 passed.
- Live desktop and 390px mobile screenshots of both workflow sections inspected: original nine steps and graphics present, all images loaded, no document horizontal overflow.
- Posted public implementation/verification summaries on TK-0067, TK-0072, TK-0075, TK-0047, TK-0122 and TK-0128. Re-read each ticket after mutation: all six are `RESOLVED`, with the exact public reply present.
- Re-read TK-0116: still `IN_PROGRESS`, with only the existing attachment and the previous public request for the four new files. No duplicate reminder or unsupported resolution was posted.
