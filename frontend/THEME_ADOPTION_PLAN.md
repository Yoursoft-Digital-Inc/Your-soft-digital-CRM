# Planora theme ("Dashboard 26") → Zodo CRM: adoption plan

> Scope: re-skin the **workspace app** (everything behind login: ~70 routes in `src/`) with the purchased Planora theme's font, colours, surfaces, components, layout and motion.
> Out of scope: public marketing site (`public/landing/*`, `public-v2`) — it has its own CSS and stays as is.
> Companion docs: [UI_MAP.md](UI_MAP.md) (every page, card, button, form and popup we must re-skin).
> Date: 2026-12-06.

---

## 1. What we bought (theme summary)

| | Planora theme | Our CRM today |
|---|---|---|
| Stack | React 19 + **plain CSS**, no UI lib, no chart lib, hash routes | React 18 + Vite + **Tailwind + shadcn/Radix**, react-router, recharts, lucide + Font Awesome |
| Size | 12 pages, ~9k JSX + ~14k CSS lines | ~70 workspace routes, 500 src files, **58k CSS lines + 8.2k hard-coded hex classes** |
| Font | **Plus Jakarta Sans** 400–800 (heavy use of 650/750/800) | Urbanist (body) + Inter (reference shell, mail, dashboard) |
| Colour | Lavender canvas `#e7e8f3`, white cards, ink `#17193a`, violet accent `#6c63f0`, soft status pairs | Brand purple split across 5 values (`#6637F4`, `#6C5CE7`, `#4413F6`, `#8B5CF6`, `#5B4BD5`) + a blue form system (`#1264FF`); slate greys |
| Shape | Big radii (cards 28px, shell 44px, controls 13px), **borderless cards with soft violet-tinted shadows** | Mixed: `rounded-lg/2xl`, borders, flat |
| Shell | Rounded floating frame on a glowing canvas; curved violet **icon band** on the left (9 icons); top bar with tabs, search→palette, bell, export, theme switch | Wide text sidebar (≈40 destinations in 8 groups with submenus) + `WorkspaceCommandBar` with per-route actions |
| Components | Segmented control (sliding thumb), chips, gradient initials avatars, KPI tiles with sparkline/ring, lanes board, floating drawer, dark "undo" toasts, command palette, Locked (blurred) veil, stepper | shadcn primitives (mostly stock), many hand-rolled cards per page |
| Motion | Rich entrance choreography, count-up numbers, charts that draw, spring indicators, boot intro, dock magnification | Little, inconsistent |
| Themes | Light/dark + 5 accents + compact density + reduced motion | Light/dark via `next-themes` (dark `--primary` is **cyan**), no accent, no density |

**Verdict:** adopt the theme's **design language** (tokens, typography, shapes, components' look, layouts, motion grammar). **Do not port its JSX/CSS code wholesale**:
- its Popover/Select/Modal lack focus traps, keyboard nav and listbox semantics — our Radix primitives already do this right;
- it uses CSS `zoom` (0.82) for density, which breaks Radix/Floating-UI positioning, drag-and-drop coordinates and recharts tooltips and shrinks text below legibility;
- it has 12 simple pages; we have ~70 data-heavy ones (wizards, large forms, invoices, PDFs, permissions) the theme never designed.

So: **theme tokens → our Tailwind/shadcn token layer → restyled primitives + a few new components → shell → pages.**

---

## 2. Key decisions (need sign-off)

| # | Decision | Recommendation | Why |
|---|---|---|---|
| D1 | Accent colour | **Keep our brand `#6637F4`** as `--primary`, use theme `#6c63f0` family for `accent-2/deep` tints; offer the theme's 5 accent presets later | Brand continuity; white-on-`#6637F4` = **6.1:1** vs 4.5:1 for theme violet |
| D2 | Font | **Plus Jakarta Sans** for the whole workspace; drop Urbanist + Inter (and the duplicate Inter `@import`s) | It's the theme's identity; one font = fewer requests |
| D3 | Density / `zoom` | **No CSS zoom.** Get density from a slightly smaller type/spacing scale (+ optional `data-density="compact"`) | `zoom` breaks every Radix popup, drag-and-drop and recharts |
| D4 | Navigation | **Hybrid rail**: theme's curved violet icon band holds our **8 section groups**; hovering/clicking a group opens a **flyout panel** with its sub-pages (white card, theme styling). Collapsed = icons only; pinned = icon band + text panel | Theme's 9-icon band can't hold 40 destinations |
| D5 | Top bar | Keep `WorkspaceCommandBar` behaviour (per-route search + primary action — tests and UX depend on it), restyle to theme top bar (search pill → command palette, bell popover, theme segmented, accent primary button) | Preserves workflows, gains the look |
| D6 | Motion | Adopt a **calm subset** (see §8): fast card fade-in on first load, modal/drawer/popover/toast springs, sliding indicators, count-up on KPIs only. **Skip**: boot intro, dock magnification, word-by-word titles, typewriter search, infinite pulses | Users live in this app all day |
| D7 | Detail views | Keep **full detail pages** (lead/client/project/invoice) but re-skin with the theme's drawer anatomy (value header, stepper, fact grid, notes, mini-feed). Use the floating **drawer** for quick-views only | Our detail pages are too rich for a drawer |
| D8 | Contrast | Fix the theme's AA failures while porting: `--muted #9395b3` (2.9:1) → **`#6b6e8f` (4.9:1)**; status chip text darkened ~30% toward ink (green 2.2:1 → ≥4.5:1); danger button uses darker red | Theme fails WCAG AA on muted text and chips |
| D9 | Rollout | Ship behind a flag (`data-ui="planora"` on `<html>`, toggled by env/setting) per wave, so old and new can co-exist until each wave is done | Big-bang re-skin of 70 pages is too risky |
| D10 | Licence | Confirm the purchase licence covers use inside a commercial SaaS (no `LICENSE` file is in the zip) and that we don't redistribute the theme's source | Legal |

---

## 3. Target architecture

```
tokens (index.css :root / .dark / [data-accent])        ← theme values, single source of truth
   │   shadcn vars  (--background, --primary, --card, --muted, --border, --ring, --radius …)
   │   + theme vars (--page, --shell, --soft*, --line*, --ink*, --status pairs, --shadow-*, --ease*)
   │   + legacy aliases (--zcrm-*, --zf-*, --zm-*, --um-* … → point at the tokens, temporary)
   ▼
tailwind.config.ts  (colors/radius/boxShadow/fontFamily/transitionTimingFunction/keyframes map to vars)
   ▼
components/ui/*     (shadcn primitives restyled to theme anatomy — Radix behaviour unchanged)
components/ds/*     (NEW theme components: Segmented, Chip, KpiCard, Ring, Sparkline, Stepper, … )
   ▼
shell               (Sidebar band + flyout, CommandBar, MobileDock, Frame, CommandPalette, Toaster)
   ▼
pages               (migrated wave by wave; page *.css and reference CSS deleted as each page lands)
```

Rule for all new/migrated code: **no hex in TSX** (`bg-[#…]`), only token classes (`bg-card`, `text-ink`, `text-muted-foreground`, `bg-soft`, `border-line`, `text-status-green` …). Add an ESLint rule (`no-restricted-syntax` on `/\[#[0-9a-f]{3,8}\]/i` in className) once the codemod lands.

---

## 4. Token mapping (Phase 1)

### 4.1 Light (`:root`)
| Token (new / shadcn) | Theme source | Value (hex → HSL for shadcn) |
|---|---|---|
| `--page` (app canvas) | `--page` | `#e7e8f3` → `235 33% 93%` |
| `--background` (shell frame) | `--shell` | `#f7f7fc` → `240 45% 98%` |
| `--card`, `--popover` | `--card` | `#ffffff` → `0 0% 100%` |
| `--soft` / `--secondary` / `--muted` (fills) | `--soft` | `#f3f3fa` → `240 41% 97%` |
| `--soft-2` (hover fill) | `--soft-2` | `#ebebf6` → `240 38% 94%` |
| `--border`, `--input` | `--line` | `#ececf5` → `240 31% 94%` |
| `--line-2` (strong border) | `--line-2` | `#e2e2ef` → `240 29% 91%` |
| `--foreground` (ink) | `--ink` | `#17193a` → `237 43% 16%` |
| `--ink-2` | `--ink-2` | `#3a3d5c` → `235 23% 29%` |
| `--muted-foreground` | `--muted` **darkened** (D8) | `#6b6e8f` → `235 14% 49%` |
| `--faint` (placeholders/dividers) | `--faint` | `#c3c4d9` |
| `--primary`, `--ring` | brand (D1) | `#6637F4` → `255 90% 59%` |
| `--primary-2`, `--primary-deep`, `--accent` (soft tint) | theme `--accent-2/-deep/-soft` re-derived from brand via `color-mix` | — |
| `--solid` / `--on-solid` (dark buttons, toasts) | `--solid` | `#141836` / `#fff` |
| `--success/-bg`, `--destructive/-bg`, `--warning/-bg`, `--info/-bg`, `--pink`, `--teal` | status pairs | green `#45b88f`/`#e1f4ec`, red `#e8546a`/`#fde6ea`, amber `#f0a92e`/`#fdf1dc`, blue `#4a8af4`/`#e5eefe` (+ darker `-ink` text variants for chips) |
| `--chart-1..6` | `--c1..c6` | accent, green, amber, pink, blue, grey |
| `--radius` | `--r-sm` for controls | `0.8125rem` (13px); add `--r-xs 10`, `--r-md 20`, `--r-lg 28`, `--r-xl 44` |
| `--shadow-card/-lift/-pop/-accent` | same | copy verbatim |
| `--ease`, `--ease-in`, `--spring` | same | copy verbatim |
| `--font-sans` | `--font` | `'Plus Jakarta Sans', system-ui …` |

### 4.2 Dark (`.dark`) — theme navy set
`--page #07081a`, `--background #0e1026`, `--card #161936`, `--soft #1d2045`, `--border #22264a`, `--foreground #eef0ff`, `--muted-foreground #8a8db6`, translucent status backgrounds, theme dark shadows. **`--primary` stays purple** (today it's cyan — fix).

### 4.3 Legacy aliasing (stops the bleeding before pages are migrated)
Point every parallel variable set at the new tokens so un-migrated pages already shift toward the theme:
- `crm-reference-system.css`: `--zcrm-*`, `--um-*`, `--rp-*`, `--sp-*`, `--an-*`, `--st-*`, `--nr-*` → `hsl(var(--…))`
- `zform-system.css`: `--zf-blue/#1264FF`, `--zf-violet`, `--zf-ink`, radius → primary/ink/radius tokens
- `zodo-mail-reference.css`: `--zm-*`
- `notifications.css`: `--notice-accent`
- `index.css` hard-coded sidebar/AI-accent/`.metric-value` rules
- Global find/replace of the 5 brand purples in CSS files → `hsl(var(--primary))` (668× `#4413F6` lives in the **generated** `zodo-reference-scoped.css`: edit `zodo-reference-design.css` and re-run `npm run scope:css`, never hand-edit the scoped file).

### 4.4 Tailwind config
Extend `colors` (page, soft, soft-2, line, line-2, ink, ink-2, faint, solid, status `{green,red,amber,blue,pink,teal}` with `DEFAULT/bg/ink`), `borderRadius` (xs…xl), `boxShadow` (card, lift, pop, accent), `fontFamily.sans`, `transitionTimingFunction` (ease, spring), `keyframes/animation` (cardIn-lite, popOpen, toastIn/out, drawerIn, modalIn, fillIn, draw). Register `tailwindcss-animate` data-state animations with the theme easings.

---

## 5. Component plan (Phase 2)

### 5.1 Restyle existing shadcn primitives (behaviour untouched)
| Primitive | Theme anatomy to apply | Notes |
|---|---|---|
| `button` | `.btn` 44px / r13 / 13.5px 650; variants **accent** (primary + accent shadow), **solid** (navy), **soft**, **outline** (inset 1.5px line-2), **ghost**, **danger**; sizes sm 36 / default 44 / lg 50; `icon` 42 r13; loading spinner | Keep marketing variants (`hero`, `darkOutline`) intact for public-v2 |
| `input`, `textarea` | 46px, r13, `bg-soft`, transparent 1.5px border, hover soft-2, focus: accent border + card bg + 4px accent ring | add `aria-invalid` red style + **error text** slot (theme has none) |
| `select` (Radix) | trigger like theme `.select` (soft pill, rotating chevron); content = theme popover (r18, shadow-pop, popOpen spring); items = `.menu-item` 40px r11 | keeps typeahead & listbox a11y the theme lacks |
| `dropdown-menu`, `popover`, `context-menu` | `.pop` + `.menu-item`, danger tone, kbd hints | |
| `dialog`, `alert-dialog` | theme modal: blurred veil, r28, header icon tile + h3 19/750 + sub, scroll body, right-aligned footer (ghost Cancel + accent primary), `modalIn` spring; widths sm 420 / md 540 / lg 580 / xl 860 | replaces the 41 `zf-dialog zf-scope` overrides |
| `sheet` | theme **floating drawer** (12px inset, r28, `drawerIn`); mobile → bottom sheet r26 | |
| `drawer` (vaul) | bottom sheet styling | |
| `card` | borderless, `shadow-card`, r28, padding 26/28; `CardHeader` → theme `.card-head` (h3 19/700, sub 12.5 muted, actions right) | |
| `table` | 13.5px; th 11.5/650 muted; td 13/12 padding; row hover `card-2`; selected `accent-soft`; sortable header; sticky header (ours) | |
| `badge` | → theme **Chip**: 26px r8 11.5/650, tinted bg + dark tone text, optional dot; `sm`, `fill` | darkened text (D8) |
| `tabs` | two styles: **segmented** (sliding thumb, default) and **underline** (top-bar style) | |
| `checkbox`, `switch` | theme check (r7, drawn tick) and toggle (44×26 spring knob) | |
| `progress`, `slider`, `skeleton` | 6px pill fill; skeleton uses theme `shimmer` keyframe | theme has no skeleton component — we build one |
| `toast` + `sonner` | **one** system (pick sonner): dark solid toast r18, icon tile, **action button (Undo / View)**, bottom-right, spring in/out | merges Radix `use-toast` (66 files) + Sonner (9) — wrap behind one `notify()` helper |
| `tooltip` | dark bubble r9 11.5px (Radix → keyboard-accessible, unlike theme CSS tooltips) | |
| `command` | theme command palette (top 14vh, 640px, r26, grouped, key hints) | reuse in `GlobalCommandPalette` |
| `avatar` | gradient initials (`hsl(h 82% 72%) → hsl(h+28 64% 52%)`), online dot, ring | |
| `calendar` (day picker) | reskin with theme calendar month cell style | theme has only native date inputs |

### 5.2 New design-system components (`src/components/ds/`)
`PageHead` (eyebrow, h1 clamp 28–38/800, actions) · `CardHead` · `Segmented` (thumb, counts, icon-only, sm) · `Chip` / `Priority` / `StatusChip` (maps our status enums → tones) · `Delta` · `KpiCard` (icon tile tinted, value 26/800 tabular, delta, sparkline/ring slot, clickable) · `Sparkline` · `MiniBars` · `Ring` / `MultiRing` · `Gauge` · `CountUp` (≤600ms, KPIs only) · `AvatarStack` · `LogoMark` (client/company letter tile) · `Stepper` (deal-drawer stepper — reuse for **job stages, invoice status, wizards**) · `FactGrid` (`dl` 2-col on soft bg) · `MiniFeed` / `Timeline` (activity) · `Toolbar` + `FilterChip` + `Bulkbar` · `Empty` · `Locked` (blur veil + lock tile: use for **permission-gated** and **plan-gated** areas) · `Board` / `Lane` / `BoardCard` (lanes with coloured top cap, drop states — wraps our existing dnd) · `ChartTheme` helper so **recharts** reads `--chart-*`, axis/tooltip styles match theme `chart-tip`.

### 5.3 Things the theme doesn't have — we design in theme language
Multi-step wizard header (Stepper), long sectioned forms with sticky save bar + required `*` + inline errors (fix the gaps listed in UI_MAP §10.5 at the same time), searchable combobox (Command-based), date/date-range picker, data-dense table extras (page size, column toggle, sticky first col), file dropzone + upload progress, PDF/invoice preview, line-item editor, rich-text editor toolbar, permission matrix, typed confirmation for destructive bulk actions, skeleton/error/offline/403/404 states, breadcrumbs, tabbed detail page.

---

## 6. Shell plan (Phase 3)

| Piece | Today | Target |
|---|---|---|
| Canvas & frame | flat `bg-[#F8FAFC]` | `.app` lavender canvas with two radial accent glows; content in a rounded `--background` frame (r44 on ≥1280px, square on smaller) |
| Sidebar (`Sidebar.tsx`, 1,647 lines, 102 hex classes) | wide text list with 8 groups & submenus, light/dark skins | **Icon band** (theme curved violet band, white sliding indicator tile, tooltips) with 9 group icons: Main, CRM, Jobs, Finance, Business, Communication, Team, Analytics, Settings. Click/hover → **flyout panel** (card, r20, shadow-pop) listing that group's items (+ "Soon" pills, badges, permission filtering reused from today's `NAV` config). Pin button keeps the panel open as a classic 2-column sidebar. Brand mark at top; user avatar menu at bottom (My Profile, Settings, Help & Support, Product Tour, Logout); upgrade card moves into the flyout footer. |
| Command bar (`WorkspaceCommandBar.tsx`) | reference-CSS classes, Font Awesome icons | theme top bar: page title/breadcrumb left, search pill (opens palette, ⌘K hint — no typewriter), priority filter as `Select` sm, secondary action `btn outline`, primary action `btn accent` (same `zodo:*` events), bell popover (theme notif list), theme `Segmented` (light/dark), avatar. Lucide icons only. |
| Mobile | 4-tab `MobileBottomNav` + top bar | theme **floating bottom dock** (r26, accent glow, safe-area) with the same 4 items + "More" opening the group flyout as a bottom sheet |
| Loading | `AppLoadingScreen` | theme `page-loader` (3 dots) + skeleton cards; **no boot intro** |
| Global overlays | palette, AI copilot, guidance, session guard, toasts | restyle to theme command palette, drawer (AI panel), modal (tour/session), unified toasts |
| Footer | none | optional theme status line ("All systems normal · synced …") |

---

## 7. Page migration (Phase 5) — waves & templates

Each page: swap hand-rolled cards/hex to ds components + tokens → delete its `*-reference.css` and its block in `zodo-reference-scoped.css`/`crm-reference-system.css` → update tests → visual check light/dark/mobile.

| Wave | Pages (routes) | Theme template |
|---|---|---|
| **A — core daily** (≈2 wks) | `/dashboard` | Dashboard: hero greeting, `KpiCard` row, Active Jobs / Recent Clients / Estimate Queue / Inspections / Payments as theme cards, charts row |
| | `/leads` | Contacts › People table + toolbar + bulkbar + score bar; lead quick-view → floating drawer |
| | `/leads/pipeline`, `/projects` (kanban), `/kanban`, `/tasks` | Deals **lanes** board (stage-coloured caps) / Tasks board + summary |
| | `/leads/:id`, `/client-list/:id`, `/projects/:id` | DealDrawer anatomy as full page: value header + `Stepper` (lead stage / job stage), `FactGrid`, notes, `Timeline` |
| | `/client-list`, `/contacts`, `/clients/groups` | Contacts People table + Companies `.co-grid` cards |
| **B — money** (≈1.5 wks) | `/invoice`, `/quotes`, `/payments` | Deals list view (table + bulkbar + pager) + `dk-row` KPIs; status `Chip`s |
| | `/invoice/:id`, `/invoice/create`, quote dialog | Stepper (Draft→Sent→Paid), FactGrid; **line-item editor designed new** |
| | `/roof-estimator*`, `/construction-estimator` | wizard header = Stepper; KPI row; wallet card like Billing plan card |
| | `/quote/:token` (client-facing) | theme card/typography only |
| **C — communication** (≈1.5 wks) | `/letterbox` | Inbox 3-pane |
| | `/chats` | Messages |
| | `/calendar` | Calendar (month/week/agenda + side panel) |
| | `/notifications` | Activity timeline (`freshGlow` for new) |
| | `/support/*`, `/help` | Inbox-style queue / Deals list + drawer; Help = templates grid + palette search |
| **D — admin & insight** (≈2 wks) | `/employees/*`, `/users`, `/roles` | Settings › Team table, role `Select`, invites; permission matrix designed new |
| | `/settings/*` | Settings vertical nav + `st-card` stack; Appearance panel adds accent/density/reduced-motion |
| | `/workspace/integrations*` | Integrations grid + API card |
| | `/analytics*`, `/reports*` | Analytics rows; `Locked` veil for gated reports |
| | `/filemanager`, `/documents`, `/inspections*`, `/insurance-claims`, `/time-tracking`, `/profile` | Companies grid / tables / Stepper as fits |
| **E — entry** (≈1 wk) | `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/onboarding`, `/demo/*` | theme `signed-out` card + canvas glow; onboarding = Stepper wizard |

Recommended order inside Wave A: Dashboard → Leads → Pipeline → Projects → details (they share the most components, so later waves go faster).

---

## 8. Motion policy

| Adopt | Spec (trimmed from theme) |
|---|---|
| Page change | fade-out 130ms → fade/translate-in 250ms (theme `pageOut` + quick `cardIn`, no scale/blur) |
| First paint of a page | cards `cardIn` 350ms, max total stagger 200ms; **never** re-animate table rows on filter/paging |
| Dialog / drawer / popover / toast | modalIn 250ms soft spring · drawerIn 300ms · popOpen 200ms · toastIn spring, slide-out right |
| Indicators | Segmented thumb, tab underline, sidebar active tile: spring 400ms |
| Controls | checkbox tick draw, switch knob spring, button active scale .97 (no hover lift in tables) |
| Data | CountUp on KPI cards only (≤600ms); charts draw on first render only, durations halved |
| Feedback | new board card pop, new timeline item glow (real-time updates) |
| Reduced motion | **both** `prefers-reduced-motion` and a Settings › Appearance toggle (`data-motion="reduced"`) |

**Skip:** boot intro, dock magnification, word-by-word titles, typewriter search, infinite pulses (except one "live" dot), marching-ants connectors, lock bob, confetti (maybe later, opt-in, on "Invoice paid").

---

## 9. Phases, effort & deliverables

| Phase | Work | Effort (1 FE dev) | Done when |
|---|---|---|---|
| **0. Prep** | licence check (D10); decisions D1–D9 signed off; branch; Playwright screenshot baseline of ~40 key routes (light/dark/mobile); feature flag `data-ui` | 2 d | baseline images committed |
| **1. Tokens & font** | §4: tokens, dark set, Tailwind extend, Plus Jakarta Sans, alias legacy var sets, unify 5 purples, fix cyan dark primary, delete dead `App.css` | 3–4 d | whole app already looks ~30% "Planora" (colour/font) with no layout change |
| **2. Primitives & DS** | §5.1 restyle + §5.2 new components + unified toast helper + recharts theme; a `/__ds` (dev-only) gallery route to review every component light/dark | 6–8 d | gallery approved by design/owner |
| **3. Shell** | §6 sidebar band + flyout, command bar, mobile dock, frame, palette, loading | 5–6 d | all routes render in new shell; nav e2e green |
| **4. Codemod** (parallel with 3–5) | script mapping top hex classes → tokens (`#0F172A`→`text-foreground`, `#475569`→`text-ink-2`, `#94A3B8`/`#64748B`→`text-muted-foreground`, `#F8FAFC`/`#F1F5F9`→`bg-soft`, `#E2E8F0`→`border-line`, purples→`primary`, status reds/greens/ambers → status tokens); then delete `html.dark [class*="bg-[#…]"]` patch layer; add ESLint no-hex rule | 4–6 d | <500 hex classes left (rare one-offs), dark mode works via tokens |
| **5. Pages** | §7 waves A–E | 7–9 wks | each wave behind flag, reviewed, then flag removed for that wave |
| **6. Cleanup** | delete `zodo-reference-design/scoped.css` (40k lines), `crm-reference-system.css`, page `*-reference.css`, `zform-system.css`, Font Awesome, Urbanist/Inter, dead components listed in UI_MAP §9/§10.1.2 | 3 d | CSS < ~8k lines, single icon lib |
| **7. QA** | visual diff vs baseline, axe a11y pass (contrast, focus), keyboard pass of dialogs/menus/boards, perf (font + bundle), mobile devices, dark mode | 4–5 d | sign-off |

**Total ≈ 11–14 weeks for one front-end dev**, ≈ 6–8 weeks with two (Phase 4 codemod and Phase 5 waves parallelise well; shell and primitives must land first).

---

## 10. Risks & mitigations

| Risk | Mitigation |
|---|---|
| ~10 tests pin colours/classes/sizes (`demo-public.spec.ts:125,135,143` sidebar/mail colours; `crm-reference-ui.spec.ts:610` sidebar 240px, `:1088` reply colours; unit tests matching `bg-[#D97706]`, `text-[#0F172A]`, `#e7e5f4`) | update in the same PR as the page that changes; prefer `data-testid` + role assertions over colours |
| Public-v2 pages share shadcn primitives | keep marketing button variants; scope workspace-only styles under the shell (`.zodo-crm-v2` / `[data-ui]`); smoke-test `/features`, `/solutions/*`, `/compare/*` each phase |
| Generated `zodo-reference-scoped.css` gets regenerated over edits | edit the design source + re-run `scope:css`, or freeze and delete it page by page |
| Sidebar redesign changes muscle memory | pinned 2-column mode = near-identical to today; keep same order & names |
| Big radii/airy spacing reduce data density on tables | table rows use compact padding by default; `data-density="compact"` setting |
| Two toast systems unified | one `notify()` wrapper, codemod call sites |
| Font switch shifts layouts (Jakarta is wider than Urbanist) | Phase 1 screenshot diff catches overflow; fix truncation in shell first |
| Theme a11y gaps leak in | we only take visuals; behaviour stays Radix; contrast fixes D8 baked into tokens |

---

## 11. First sprint (concrete)

1. Confirm licence + decisions D1–D9.
2. `index.html`: replace Inter/Urbanist link with Plus Jakarta Sans 400–800; remove Inter `@import`s.
3. `src/index.css`: new token block (§4.1/4.2), accent presets, theme keyframes/easings, reduced-motion block; alias `--zcrm/--zf/--zm/--notice` sets.
4. `tailwind.config.ts`: extend colours/radius/shadows/fonts/easings (§4.4).
5. Restyle `button`, `input`, `card`, `badge`→Chip, `dialog`, `sheet`, `dropdown-menu`, `select`, `toast` + build `Segmented`, `KpiCard`, `PageHead`, `Stepper`, `Empty`; dev gallery route.
6. Migrate `/dashboard` end-to-end as the reference page; screenshot review.
