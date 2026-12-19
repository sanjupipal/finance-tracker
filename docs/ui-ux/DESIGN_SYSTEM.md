# Design System — Direction A "Quiet Ledger"

Owner: UI/UX Design Lead. Status: **SPECIFICATION, approved direction A (Round 3 vote 6/0)**. It becomes binding once the
user approves `IMPLEMENTATION_PLAN.md`.
Rule: no colour, typeface, size, spacing, radius, shadow, z-index or duration may appear in `frontend/src` unless it is
a token below. Feature CSS and TSX reference tokens only. Exceptions need a design-lead change to this file.

---

## 1. Colour tokens

Every text pair has been computed (WCAG 2.x). **Text ≥ 4.5:1 and UI or graphic ≥ 3:1** in both themes.
`--border` is decorative (cards are also separated by surface contrast and spacing). `--field-border` is the
functional border for inputs.

| Token | Light | Dark | Use | Contrast (on `--surface`) L / D |
|---|---|---|---|---|
| `--bg` | `#F6F4EF` | `#14161B` | page | — |
| `--surface` | `#FFFFFF` | `#1C1F26` | cards, header, sheets | — |
| `--surface-subtle` | `#EFECE5` | `#252932` | wells, hover, segmented track | — |
| `--surface-sunken` | `#F9F8F5` | `#181A20` | table header, inputs (dark) | — |
| `--border` | `#E3DED3` | `#343945` | card edges, dividers | 1.34 / 1.43 (decorative) |
| `--field-border` | `#8C8577` | `#7A808C` | input, select, checkbox borders | 3.66 / 4.16 |
| `--ink` | `#1B1F2A` | `#F1EEE7` | primary text | 16.46 / 14.23 |
| `--ink-2` | `#3D4350` | `#CBC7BE` | secondary text | 9.92 / 9.78 |
| `--muted` | `#5C6270` | `#A09D96` | captions, hints | 6.11 / 6.09 (≥5.18 on subtle) |
| `--primary` | `#1F2A44` | `#E9DFC8` | primary button fill, brand mark | 14.26 / 12.45 |
| `--on-primary` | `#FFFFFF` | `#1B1F2A` | text on primary | 14.26 / 12.42 |
| `--primary-hover` | `#2D3B5C` | `#F4EDDC` | primary hover | on-primary 11.10 / 14.10 |
| `--brass` | `#B08A3E` | `#C9A45A` | decorative rules, active underline, chart-2 | 3.21 / 7.02 (graphic only) |
| `--brass-text` | `#7A5A12` | `#DDBB72` | eyebrow labels, role badge | 6.37 / 8.97 |
| `--positive` | `#1E6B47` | `#74D19C` | inflow amounts, on-track | 6.46 / 8.91 |
| `--negative` | `#A8322B` | `#F28B82` | over budget, overdue, deficit | 6.65 / 6.90 |
| `--warning` | `#8A5A00` | `#E9B44C` | due soon, partial data | 5.93 / 8.72 |
| `--info` | `#2C5AA0` | `#8AB4F8` | links | 6.82 / 7.83 |
| `--focus` | `#2C5AA0` | `#8AB4F8` | focus ring (2 px + 2 px offset) | 6.82 / 7.83 |
| `--positive-soft` | `#E6F0EA` | `rgba(116,209,156,.12)` | pill background | text on soft 5.54 / 6.97 |
| `--negative-soft` | `#F7E7E5` | `rgba(242,139,130,.12)` | pill background | 5.55 / 5.63 |
| `--warning-soft` | `#F5ECD9` | `rgba(233,180,76,.12)` | pill / banner background | 5.05 / 6.83 |
| `--danger` | `#A8322B` | `#F28B82` | destructive button fill (confirm dialogs only) | — |
| `--on-danger` | `#FFFFFF` | `#1B1F2A` | text on danger | 6.65 / 6.89 |
| `--track` | `#ECE8DF` | `#2B2F38` | meter and bar tracks | — |
| `--scrim` | `rgba(10,12,16,.38)` | `rgba(0,0,0,.55)` | modal backdrop | — |
| `--chart-1…6` | `#1F2A44 #B08A3E #5E8C6A #C0643F #5B7DB1 #8A5A8C` | `#E9DFC8 #C9A45A #7FB88D #E08A67 #7FA3DB #C291C4` | categorical series | min 3.21 / 6.28 |
| `--chart-other` | `#8C8577` | `#7A808C` | "Other" bucket (categories 7+) | 3.66 / 4.16 |

Soft-pill ratios are text on the soft fill (dark fills composited over `--surface`). `--surface-sunken`: muted text 5.75 / 6.43.
All values come from a computation script. Phase 4 re-checks them with an automated token test (QA_CHECKLIST §2).

**High-contrast preference** (`data-contrast="high"`, kept from today): `--border` = `--field-border`, `--muted` =
`--ink-2`.

### Semantic money rules (binding)
| Concept | Rendering |
|---|---|
| Inflow (INCOME, REFUND) | `--positive`, "+ ₹1,85,000" |
| Outflow (EXPENSE) | `--ink`, "− ₹7,900" (U+2212 minus) |
| TRANSFER, INVESTMENT | `--ink-2`, no sign, type shown as text ("Transfer") |
| Liability or due, not overdue | `--ink`, with a "Due" pill (`--warning`) |
| Overdue | `--negative` with an "Overdue" pill |
| Safe-to-spend < 0 (`deficit`) | figure in `--negative`, prefixed "−", with a "Short by" sentence |
| Spending delta | Shown **only** for complete periods. Lower spending = `--positive`, higher = `--ink` with an arrow. Never colour a partial-vs-full comparison. |
| Budget percentage | < 80 `--positive` · 80–99 `--warning` · ≥ 100 `--negative` (one rule app-wide, replacing the two today) |

### Money format (binding)
All money goes through `formatAmount` / `Amount` (`lib/format/amount.ts`), which only formats.

| Where | Precision | Example |
|---|---|---|
| Summaries: dashboard, summary tiles, category lists, charts, budget meters | whole rupees | "₹18,350" |
| Line items and forms: ledger, review, bills, cards, accounts, investments, statement preview, confirm dialogs, settings lists | exact; paise only when the value has them (the user's decimal precision) | "₹7,900" · "₹450.50" |

A signed flow is spaced, "+ ₹1,85,000" and "− ₹7,900", in tables and in the safe-to-spend breakdown ("= ₹2,28,801"
for its total). A negative balance or figure is not a flow and stays tight: "−₹1,500". Server-written sentences are
shown as sent.

## 2. Typography

Fonts are self-hosted from `frontend/public/fonts/` (CSP `font-src 'self'`) with `font-display: swap`.
| Family | Licence | Files (woff2, variable) | Use |
|---|---|---|---|
| **Inter** | SIL OFL 1.1 | `Inter-roman.var.woff2` (wght 400–600 subset) | all UI text and numbers |
| **Source Serif 4** | SIL OFL 1.1 | `SourceSerif4-roman.var.woff2` (wght 400–600, opsz) | page `h1`, wordmark, safe-to-spend figure |

Subset: Basic Latin, Latin-1, General Punctuation, **U+20B9 ₹**, U+2212 −, arrows U+2190–2193. Budget: **≤ 150 kB
total**, with only Inter preloaded.

**Phase 4 gate (blocking):** before any font ships, run `fc-query` or fontTools on both files and prove they contain
**U+20B9** and the `tnum` and `lnum` features. If Source Serif 4 lacks ₹, the safe-to-spend figure uses Inter 600
(the serif stays for titles). If Inter lacks it too, stop and return to design. Record the result in
`docs/ui-ux/qa/font-gate.md`.

| Role | Family | Size / line (xl) | Size / line (xs) | Weight | Notes |
|---|---|---|---|---|---|
| `display` (page h1) | Serif | 32 / 40 | 28 / 36 | 500 | one per page |
| `figure-hero` | Serif | 44 / 52 | 36 / 44 | 500 | safe-to-spend only, `tnum lnum` |
| `figure` | Inter | 24 / 32 | 22 / 30 | 600 | KPI values |
| `title` (h2) | Inter | 16 / 24 | 16 / 24 | 600 | card titles |
| `body` | Inter | 14 / 22 | 15 / 22 | 400 | default |
| `body-input` | Inter | 16 / 24 | 16 / 24 | 400 | inputs (prevents iOS zoom) |
| `small` | Inter | 13 / 20 | 13 / 20 | 400–500 | secondary lines |
| `caption` | Inter | 12 / 16 | 12 / 16 | 500 | **minimum size anywhere** |
| `label` | Inter | 12 / 16 | 12 / 16 | 600, uppercase, tracking .08em | eyebrows, column heads |

All amounts use `font-variant-numeric: tabular-nums lining-nums`. Text resizes in `rem`, so 200% zoom works.

## 3. Spacing, radius, elevation

Spacing (4-pt): `--space-1 4` · `-2 8` · `-3 12` · `-4 16` · `-5 20` · `-6 24` · `-8 32` · `-10 40` · `-12 48` (px).
Layout: container max 1200 px; page gutter 16 (xs) / 24 (≥ sm); card padding 16 (xs) / 24; grid gap 16.

Radius: `--radius-sm 6` (pills inside inputs, focus) · `--radius-md 10` (buttons, inputs, list rows) · `--radius-lg 14`
(cards, menus) · `--radius-sheet 18` (top corners of bottom sheets) · `--radius-pill 999`.

Elevation: `--elev-0` none (cards use border) · `--elev-menu` `0 12px 32px rgba(27,31,42,.14), 0 2px 6px rgba(27,31,42,.06)`
(dark: `0 16px 40px rgba(0,0,0,.5)`) · `--elev-dialog` `0 24px 56px rgba(27,31,42,.22)` (dark: `0 24px 64px rgba(0,0,0,.6)`).

Control heights: `--control-sm 32` (desktop table actions only) · `--control-md 40` · `--control-touch 44` (every
control below 768 px; nav items 48).

## 4. Motion

`--dur-fast 120ms` (hover, pressed) · `--dur-base 200ms` (menus, sheets) · `--dur-slow 280ms` (drawers) ·
`--ease-out cubic-bezier(.2,.8,.2,1)`. Animate only opacity and transform. With `prefers-reduced-motion: reduce` **or**
the in-app reduced-motion preference, all durations are 0 ms.

## 5. Z-index scale

| Token | Value | Layer |
|---|---|---|
| `--z-base` | 0 | content |
| `--z-sticky` | 10 | sticky table head, bulk-action bar |
| `--z-header` | 30 | app header (sticky) |
| `--z-bottom-bar` | 40 | mobile nav bar |
| `--z-launcher` | 45 | assistant launcher (≥ 1360 px only) |
| `--z-scrim` | 50 | modal backdrop |
| `--z-popover` | 60 | More / profile disclosures, sheets |
| `--z-dialog` | 70 | dialogs, drawers, quick add |
| `--z-toast` | 80 | toast region |

## 6. Breakpoints and layout behaviour

| Name | Range | Header | Nav (one DOM, restyled) | Assistant launcher |
|---|---|---|---|---|
| `xs` | 0–599 | 56 px: logo, avatar | fixed bottom bar: Dashboard · Budget · **Add** · Transactions · More (CC and Investments move into More) | none (More → Assistant) |
| `sm` | 600–767 | as xs | as xs | none |
| `md` | 768–1023 | 64 px row: logo, Add, avatar | **second row strip**, all six items, icon above label | none |
| `lg` | 1024–1279 | 64 px: logo, nav, Add (label "Add"), avatar | inline, text only | none |
| `xl` | 1280–1359 | 64 px: logo, nav, "Add Income / Expense", avatar | inline, icon + text | none |
| `xxl` | ≥ 1360 | as xl | as xl | floating launcher in the right gutter (never over content) |

Below 1360 px only the launcher *button* is hidden; the chat panel still opens from contextual "Ask why" links.

Media queries are written mobile-first (`min-width`). There's no `overflow-x: hidden` on `html` or `body`. When the bottom
bar is present, `html { scroll-padding-bottom: calc(var(--bottom-bar-h) + 16px) }` and `main` gets the same bottom
padding (AX A13). 200% zoom on 1280 px corresponds to `md` layout and must work.

## 7. CSS architecture

```
frontend/src/styles/
  index.css            @layer reset, tokens, base, layout, components, features, utilities;
  tokens.css           @layer tokens   — this file's values; [data-theme], [data-contrast]
  fonts.css            @layer base     — @font-face (self-hosted)
  base.css             @layer base     — element defaults, :focus-visible, reduced motion
  layout.css           @layer layout   — app shell grid, header, nav per breakpoint, page container
  components/*.css     @layer components — one file per primitive (button.css, disclosure.css, …)
  features/*.css       @layer features — page-specific composition only
  utilities.css        @layer utilities — .sr-only, .num, .visually-hidden
```
`components.css` (1,392 lines) is moved piece by piece into these files, and its global class names stay until their
tests migrate. Inline `style={{}}` is allowed only for data-driven values (bar width percentages) passed through a
custom property (`style={{'--pct': '38%'}}`); colours never go inline.

## 8. Theme ownership

The server preference (`UserPreferencesContext`) is the single owner: `light | dark | system`. A synchronous external
script `public/theme-init.js` (CSP `script-src 'self'`) reads a `localStorage` cache before first paint. The toggle in
the profile menu calls `updatePreferences`, and the cache updates on success. Theme is removed from `AssistantContext`,
including its consumer `toggleTheme` in `components/layout/Navigation.tsx:16` (same phase).
**Logout resets the document look**: `data-theme`, `data-density`, `data-motion` and `data-contrast` are cleared and the
pre-paint cache is wiped. This is the existing behaviour asserted in `tests/settings/sessionIsolation.test.tsx`
(lines 126 and 209–235), so one user's theme never flashes for the next. `system` follows `prefers-color-scheme` live.

## 9. Iconography

Inline SVG components in `components/ui/icons.tsx`: 24-unit viewBox, 1.7 stroke, `currentColor`, `aria-hidden` unless
standalone (then they get an accessible name). No icon font and no new dependency. The set is the one in
`mockups/direction-a.html`.
