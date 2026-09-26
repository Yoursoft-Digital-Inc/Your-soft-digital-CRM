# Reopened public UI tickets, September 26

Visual thesis: preserve the supplied ZODO colors and original artwork while fixing
layer order, spacing and edge alignment. No invented logos or replacement images.
Content plan: existing heroes, solutions preview, workflow, pricing and About copy.
Interaction thesis: retain accessible menus and reduced-motion entrance effects;
make pricing actions navigate to real signup/booking flows.

| Tickets | Work | Verification |
| --- | --- | --- |
| TK-0073 | Mobile advanced task graphics flush to right/bottom | Pending |
| TK-0047, TK-0059 | Reuse corporate workflow house on Roofing | Pending |
| TK-0137 | Enable pricing signup/trial and contact-sales links | Pending |
| TK-0127, TK-0134 | Roofing paper overlays and hero trailing gap | Pending |
| TK-0138 | Exact attached Canadian badge beside Z on all three sites | Pending |
| TK-0139 | Corporate reference dots/body and lower task position | Pending |
| TK-0140 | Exact attached dashboard in Roofing solutions; shared width | Pending |
| TK-0141 | Supplied dashboard in corporate About hero | Pending |
| TK-0069 | Mobile tick centered on paper, clock/logo separation | Pending |
| TK-0146 | No approved phone number provided | Leave open |
| TK-0147 | In-page support form works; no live-agent service configured | Reassess existing workflow |
| TK-0098, TK-0116 | Missing replacement design/assets | Leave unchanged |
| TK-0101 | Reserved by user | Leave unchanged |

Inspect live pages and ticket attachments independently; verify affected controls
and responsive geometry locally and on production before replying/resolving.

## Local verification

- New Playwright suite: 10 passed (48.3s), including all three sites at
  320/393/768/1440/1920px. Sales tested with its real /zodo-site asset mount.
- Existing support/public regression suite: 50 passed (2.2m).
- Frontend production build: passed (22.69s).
- Corporate build: 19 pages; 39 HTML files and 34 required outputs verified.
- Sales public build: 12 pages; 23 HTML files and 22 required outputs verified.
- Sales route tests: 41 public paths and 14 CRM/auth isolation paths passed,
  including traversal protection, Nginx scoping and idempotency.
- Focused frontend lint and both repository diff checks pass.
- Actual live defects independently confirmed before editing: disabled pricing
  links; Roofing layer z-index 3 behind 4 and 1 behind 2; outdated dashboard and
  workflow sources; 80px trailing section padding.
- No test signup, booking, email or production customer record was submitted.
- Deployment and final production verification pending.
