# Hero layout — September 9, 2026

Reference: the operator's ChronoTask screenshot, 1290 × 812 pixels.

## Design scope

Visual thesis: a light, dotted canvas with one centered message and Zodo's existing
product artwork framing the four corners.

Content plan: preserve the Zodo mark, existing headline, supporting sentence and
demo CTA; leave all following sections and booking workflows unchanged.

Interaction thesis: a short staggered entrance establishes logo/headline/action
hierarchy, followed by the existing button hover affordance. Entrance motion is
only enabled when reduced motion is not requested.

Only `responsive-overrides.css` changes production styling. Desktop changes place
the main group at 48% of the hero height, increase headline scale, keep the hero
within the first viewport, crop lower artwork gently at the frame, and shorten
the oversized right-hand overlay. Existing mobile composition is preserved.
A 1200–1279px adjustment prevents the note from overlapping the heading.

## Validation

- `node corporate-site/build.mjs`: 11 primary pages built.
- `node corporate-site/test-build.mjs`: 29 generated HTML documents / 23 required
  outputs passed; local asset references and existing product/content invariants
  remain valid.
- Browser skill checked the reference-sized preview visually, then ran the
  read-only `auditHeroLayout` measurement from `hero-layout-audit.mjs`.
- All ten viewports passed: 320×568, 390×844, 768×1024, 1024×768, 1200×768,
  1280×900, 1290×812, 1440×900, 1920×1080, and 1366×600.
- All ten hero images loaded at each size. No horizontal overflow, clipped copy,
  off-center copy, or artwork/text intersection was found. Desktop heroes fit
  the initial viewport, including the short laptop window.
- Clicking the existing Get free demo button opened `/book-demo/` with the
  expected booking headings. No form was entered or submitted. Captured browser
  warning/error logs were empty.
- The existing standalone browser suite's desktop font cap was updated to 88px
  to reflect the requested reference scale; that entire suite was not run.

## Publication scope

Publication is constrained to the corporate stylesheet and the cache-version
references for that stylesheet and the unchanged runtime in 11 existing live HTML
documents. Existing HTML bytes outside those version references, feature flags,
runtime code, images, and backend/admin/CRM/database state must be preserved.

## Publication receipt

Published September 9, 2026 at 13:19 UTC:
[successful release 34356267623](https://github.com/YoursoftDigitalCanada/Your-soft-digital-CRM/actions/runs/34356267623).

- Release source: `67c11e948fad96156e39a8487a8c50dd227e7ed5`.
- Live CSS SHA-256: `87cc731adfb94c8c42177bd2ee5b3469e316bbe83748594a8ab6eeae78c8d97e`.
- Preserved runtime SHA-256: `705bb6cdd872ef7097ca11234f91b21695cafc8f6c9a51d20f9e6c3298f93120`.
- Shared cache version changed from `11a0c541f25b` to `8efae8b8c794`.
- Exactly 12 live files changed: CSS and two cache references in each of 11 HTML pages.
- All 26 publisher HTTPS content checks passed across apex and www. Public
  downloads independently matched the CSS and unchanged runtime hashes above.
- Live browser checks passed at 1290×812, 1200×768, and 390×844, with all ten
  hero images loaded and no measured clipping, overflow, or text/art overlap.
- Desktop/mobile screenshots were reviewed. The live Get free demo button opened
  `/book-demo/` with the expected headings; no form was submitted.
- The newer Gmail/product integration changes from `cf771e86` were preserved.
- Backup: `/var/backups/zodo-corporate-hero/67c11e948fad96156e39a8487a8c50dd227e7ed5-34356267623-1`.
- The four corporate source/test/audit/docs files were integrated into main at
  `fbca77a5bc9f4367d434deb1a93ff7f5d2353464` with `[skip ci]`, retaining the layout
  for future releases without running the unrelated backend/admin deployment.
- The temporary release workflow was returned to manual-only, read-only
  inspection after publication. Publisher and 12 unit tests remain reusable on
  this branch. The original dirty user workspace was not modified.
