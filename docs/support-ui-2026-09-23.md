# Reopened support queue: September 23

Visual thesis: match the supplied ZODO compositions, colors and original artwork without replacing the existing responsive navigation or business logic.
Content plan: retain each site's current hero copy, features, workflow and conversion paths; add the requested Sales-specific Solutions page.
Interaction thesis: preserve responsive menus and plan controls; make suspension, secret replacement and two-step activation explicit and testable.

| Ticket | Latest requirement | Implementation / verification |
| --- | --- | --- |
| TK-0066 | AI hero panel remains absent | Remove hiding override; preserve original icon and wording; pending |
| TK-0069 | Match mobile hero reference, remove extra graphic shadows | Scoped reference composition and all layers; pending |
| TK-0070 | Overlapping workspace/team reference not reproduced | Correct mobile image layout; pending |
| TK-0071 | Flush weekly/workload graphics | Remove container and SVG transparent-edge gaps; pending |
| TK-0059 | Roofing workflow matches corporate mobile design | Compare current shared stylesheet and live assets; pending |
| TK-0127 | Roofing hero reference positions and layers | Inspect supplied reference/archive; pending |
| TK-0129 | CRM favicon | Check authenticated routes with existing compact icon; pending |
| TK-0107 | Suspend, never delete, require reason | Settings UI and tenant-scoped, audited service; pending |
| TK-0113 | Chat still unreadable | Review whole conversation surface, not bubbles alone; pending |
| TK-0098 | Latest onboarding design from WhatsApp | File not attached; requested source |
| TK-0101 | Two-step verification fails; demonstrate full flow | Reproduce locally and inspect live response; real test account requested |
| TK-0130 | Sales footer Solutions opens separate Sales page | Sales repository route, content and link; pending |
| TK-0100 | Password eye appears broken | Stored secrets are masked by API; provide explicit saved/replacement state; pending |
| TK-0116 | Four newer hero assets | Still not attached; source requested |

Safety: no production test users, chats, suspensions, mailbox edits or security-policy changes. Test mutations use isolated fixtures. Post public replies and resolve only after deployment and verified behavior. Preserve unrelated untracked handoff files.

## Implementation and local verification

- TK-0066/0069/0070/0071: restored AI panel and original decorative layers; mobile overlap and transparent SVG edge compensation implemented. Hero checks pass at 320, 390, 768 and 1440px.
- TK-0059: existing nine-stage shared workflow retained, checked in the public suite at all four widths.
- TK-0127: restored corner layers and the exact crew/calendar/truck asset found in the reference archive. Red-roof house in screenshot is not in the supplied archive; final artwork parity remains pending.
- TK-0107: reasoned suspension in Settings and Users, including bulk deactivation. Tenant membership only, atomic audit record, self/owner protection, no user deletion. Three browser tests pass with isolated API fixtures.
- TK-0113: larger conversation, preview, receipt and composer text; failed draft and send-once regression passes.
- TK-0100: saved-secret explanation and replacement control; independent new-value visibility. Eight browser tests pass. Stored secrets are never returned to the browser.
- TK-0130: Sales Solutions page committed in Sales repository at `7a55a6f`; build/routing checks pass. Local mobile page and Sales demo preselection manually verified.
- TK-0129: no longer in the refreshed In Progress queue; existing favicon regression passes.
- TK-0098/0116: latest WhatsApp source files remain unavailable.
- TK-0101: production login and security page opened read-only; workspace policy is off. No workspace security changes made. End-to-end real-mail activation still requires a test account and OTP access.

Results: 122 backend tests, 105 frontend unit tests, 12 reopened CRM browser tests, 16 security/settings browser tests, 50 public/support browser tests passed. Backend and frontend production builds passed. Sales build checked 23 HTML outputs and 41 public routes / 14 protected-route exclusions. Frontend full typecheck still reports existing repository-wide errors outside this patch.

The first public run had a duplicated toast selector, corrected to exact text; the first concurrent security run missed Escape, then passed isolated and in the complete 16-test rerun. Visual screenshots now wait for the bootstrap loader to disappear.

Production release and post-release browser checks are pending. The Mac relocked during browser verification; unlock requested. Do not report tickets resolved until their live checks complete.
