# Reopened support queue: September 23

Visual thesis: match the supplied ZODO compositions, colors and original artwork without replacing the existing responsive navigation or business logic.
Content plan: retain each site's current hero copy, features, workflow and conversion paths; add the requested Sales-specific Solutions page.
Interaction thesis: preserve responsive menus and plan controls; make suspension, secret replacement and two-step activation explicit and testable.

| Ticket | Latest requirement | Implementation / verification |
| --- | --- | --- |
| TK-0066 | AI hero panel remains absent | Deployed, live verified, replied and RESOLVED |
| TK-0069 | Match mobile hero reference, remove extra graphic shadows | Deployed, live verified, replied and RESOLVED |
| TK-0070 | Overlapping workspace/team reference not reproduced | Deployed, live verified, replied and RESOLVED |
| TK-0071 | Flush weekly/workload graphics | Deployed, live verified, replied and RESOLVED |
| TK-0059 | Roofing workflow matches corporate mobile design | Shared design live verified, replied and RESOLVED |
| TK-0127 | Roofing hero reference positions and layers | Partial deployment verified; original red-roof house asset missing; IN_PROGRESS |
| TK-0129 | CRM favicon | Already CLOSED by the customer; status left unchanged |
| TK-0107 | Suspend, never delete, require reason | Deployed, live dialogs and isolated mutations verified; replied and RESOLVED |
| TK-0113 | Chat still unreadable | Deployed, live conversation verified; replied and RESOLVED |
| TK-0098 | Latest onboarding design from WhatsApp | File not attached; requested source |
| TK-0101 | Two-step verification fails; demonstrate full flow | Reproduce locally and inspect live response; real test account requested |
| TK-0130 | Sales footer Solutions opens separate Sales page | Deployed, live link/page/demo selection verified; replied and RESOLVED |
| TK-0100 | Password eye appears broken | Deployed, live saved-secret feedback and isolated replacement tests verified; replied and RESOLVED |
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

Results: 122 backend tests, 105 frontend unit tests, 12 reopened CRM browser tests, 16 security/settings browser tests, 50 public/support browser tests and 17 support-polish browser tests passed (95 browser tests total). Backend and frontend production builds passed. Sales build checked 23 HTML outputs and 41 public routes / 14 protected-route exclusions. Frontend full typecheck still reports existing repository-wide errors outside this patch.

The first public run had a duplicated toast selector, corrected to exact text; the first concurrent security run missed Escape, then passed isolated and in the complete 16-test rerun. Visual screenshots now wait for the bootstrap loader to disappear.

## Deployment and production verification

- Roofing/corporate implementation commit: `289010fd713375666852d2a6c24e9a822a905c22`; pushed to main. Deployment [35833472088](https://github.com/YoursoftDigitalCanada/Your-soft-digital-CRM/actions/runs/35833472088) succeeded.
- Sales implementation commit: `7a55a6f081c614e9e13567e47f6be5b95e3a4495`; pushed to main. Public-site deployment [35833004667](https://github.com/YoursoftDigitalCanada/Sales-Zodo-CRM/actions/runs/35833004667) succeeded. Sales CRM/API was not restarted or modified.
- Deployment log confirms `GLOBAL_MAIL_READY: SMTP connection verified; no email sent`.
- Corporate homepage opened after completed deployment at 320, 390, 768 and 1440px. AI panel visible; hero images loaded; no horizontal overflow. Live feature overlap and chart edges visually checked at 390px.
- Roofing hero opened at 390 and 1440px. Exact crew/calendar/truck asset loads; original decorative layers restored. Canadian-flag house remains, explicitly not claimed to match the missing red-roof house.
- Roofing `#automation` opened at 390 and 1440px. Nine stages, mobile grid, artwork/arrows and desktop detail column verified.
- Sales actual footer Solutions link clicked; dedicated page opened at 320, 768 and 1440px. Demo CTA clicked; booking page shows Sales CRM selected. No lead submitted.
- Signed into production Roofing, opened Team Settings and Users suspension dialogs, verified required reason and disabled empty submission, then cancelled. No access changes. These production dialog checks used the desktop viewport; mobile dialog behavior is covered by local browser tests.
- Opened live Email Settings and clicked both saved SMTP/IMAP password eyes. Correct explanation shown. No password replacement, save or email-send action on production.
- Opened existing live chat: message text 15px, composer 16px, no horizontal overflow at 1280px. No chat sent. Failure/retry behavior tested only against isolated fixtures.
- Opened live Security read-only. Workspace two-step policy off; no security-policy change. Real email/OTP demonstration is not verified.

All nine resolution replies and statuses were read back through the admin API. Final In Progress queue: TK-0101, TK-0098, TK-0127, TK-0116 (4 total). TK-0127, TK-0098 and TK-0101 received specific progress/blocker replies; TK-0116 already contains the customer's pending-new-assets request and was not given a duplicate request.

Remaining inputs: latest onboarding design for TK-0098, newer four hero assets for TK-0116, original red-roof house for TK-0127, and a designated test workspace/account with verification-email access for TK-0101. None of these tickets is reported resolved.
