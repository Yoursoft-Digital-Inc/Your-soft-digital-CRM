# Reopened public UI tickets, September 26

Visual thesis: preserve the supplied ZODO colors and original artwork while fixing
layer order, spacing and edge alignment. No invented logos or replacement images.
Content plan: existing heroes, solutions preview, workflow, pricing and About copy.
Interaction thesis: retain accessible menus and reduced-motion entrance effects;
make pricing actions navigate to real signup/booking flows.

| Tickets | Work | Verification |
| --- | --- | --- |
| TK-0073 | Mobile advanced task graphics flush to right/bottom | Verified live; replied and resolved |
| TK-0047, TK-0059 | Reuse corporate workflow house on Roofing | Verified live; replied and resolved |
| TK-0137 | Enable pricing signup/trial and contact-sales links | Verified live; replied and resolved |
| TK-0127, TK-0134 | Roofing paper overlays, hero trailing gap and both booking CTAs | Verified live; replied and resolved |
| TK-0138 | Exact attached Canadian badge beside Z on all three sites | Verified live; replied and resolved |
| TK-0139 | Corporate reference dots/body and lower task position | Verified live; replied and resolved |
| TK-0140 | Exact attached dashboard in Roofing solutions; shared width | Verified live; replied and resolved |
| TK-0141 | Supplied dashboard in corporate About hero | Verified live; replied and resolved |
| TK-0069 | Mobile tick centered on paper, clock/logo separation | Verified live; replied and resolved |
| TK-0146 | No approved phone number provided | Leave open |
| TK-0147 | In-page support form works; no live-agent service configured | Leave open; do not claim live chat |
| TK-0098, TK-0116 | Missing replacement design/assets | Leave unchanged |
| TK-0101 | Reserved by user | Leave unchanged |

Inspect live pages and ticket attachments independently; verify affected controls
and responsive geometry locally and on production before replying/resolving.

## Local verification

- Final follow-up Playwright suite: 12 passed (48.2s), including all three sites at
  320/393/768/1440/1920px. Sales tested with its real /zodo-site asset mount.
- Existing support/public regression suite: 50 passed (2.2m).
- Previous September 26 regression suite: 16 passed (46.4s).
- Frontend production build: passed again after the final CTA fix (11.80s).
- Corporate build: 19 pages; 39 HTML files and 34 required outputs verified.
- Sales public build: 12 pages; 23 HTML files and 22 required outputs verified.
- Sales route tests: 41 public paths and 14 CRM/auth isolation paths passed,
  including traversal protection, Nginx scoping and idempotency.
- Focused frontend lint and both repository diff checks pass.
- Actual live defects independently confirmed before editing: disabled pricing
  links; Roofing layer z-index 3 behind 4 and 1 behind 2; outdated dashboard and
  workflow sources; 80px trailing section padding; hero Get free demo still
  opening /demo while the header used booking. Both CTAs now use the existing
  /roofing/get-demo route; direct /demo access remains available.
- No test signup, booking, email or production customer record was submitted.
- Full frontend type checking was not rerun; the previously documented 174
  existing errors are not claimed to be fixed by this UI work.

## Deployment and production verification

- Roofing/corporate release: b76ededa04812fc9b6b5de1c346a13a4f64b616e,
  deployment 36262125537 succeeded in 2m30s. Earlier related releases
  cf28a893d7a1bc203bfacc9046b219ce8619941c and
  19dab03a4d97cffa8e6c0e39d226fc291c86bbc6 also deployed successfully.
- Sales public-site release: 617052d14afa6261e82617f45ddc98c46e431117,
  deployment 36260732165 succeeded. Sales CRM/backend were not changed.
- Final Roofing deployment: 30 admin gateway/routing tests passed; production
  health, shared admin authentication and workspace route-isolation checks passed.
  SMTP connection verified without sending mail.
- Opened live ZODO and Sales homepages on desktop and mobile; verified the exact
  supplied Canadian badge loads next to Z. Checked 320/393/768/1440px geometry
  across these checks with no horizontal overflow.
- Opened the live Roofing hero at 393/1440px; verified overlay order, 36px section
  spacing, 1120px dashboard container and loaded supplied dashboard image.
  Scrolled to the workflow and verified the corporate house SVG loads.
- Inspected the live corporate Advanced task tracking card on mobile; artwork
  reaches the bottom/right boundaries while text keeps its inset.
- Opened corporate About on desktop and at 393px; supplied dashboard loads at
  its original 3658px source width and the mobile page does not overflow.
- Opened actual signup and booking forms from live corporate pricing. Contact
  sales selects Roofing CRM using the existing interest=roofing parameter.
- After the final deployment, clicked the Roofing hero CTA on mobile and header
  CTA on desktop. Both reach the real corporate booking form with Roofing CRM
  selected. No form was submitted. Automated checks exercise both buttons at
  both widths and also confirm direct public /demo access.
- Re-read every ticket and its comments before resolving. Posted a specific
  public fix note, then changed status to RESOLVED for each of the 11 completed
  tickets. Re-read each record to verify both the reply and final status.
- Final queue contains only TK-0147, TK-0146, TK-0098, TK-0101 and TK-0116.
  Their updatedAt values are unchanged; no additional comments/status changes
  were made to these deferred tickets.
