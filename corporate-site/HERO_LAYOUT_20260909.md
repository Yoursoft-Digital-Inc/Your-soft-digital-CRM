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

Production publication and verification receipt will be recorded here when complete.
