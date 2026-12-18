# Design Strategy — two directions (Round 2, proposal)

Owner: UI/UX Design Lead. **Status: Direction A selected in Round 3 (see §7 decision record); pending user approval. `frontend/` is unchanged.**
Inputs: `PRODUCT_UX_AUDIT.md` (consolidated findings), the user's brief, `screenshots/reference/*`.
Mockups for visual comparison: `mockups/direction-a.html`, `mockups/direction-b.html`. They are static, use sample data
only, make no external requests, and accept `?theme=dark|light` and `?menu=more|profile`.

---

## 1. Common foundation (both directions)

These apply whichever direction is chosen. They address the audit, not taste.

### 1.1 Header contract (from the brief)
`[logo] —— Dashboard · Budget · Transactions · Credit Cards · Investments · More ▾ —— [+ Add income / expense] [avatar ▾]`

* **Profile menu:** avatar, name, email, role badge → Profile, Account settings, *Household settings* (admin only),
  Theme (Light / Dark / System), Sign out. Sign out is reachable at 320 px (fixes UX-02, UX-07).
* **Add:** one global entry point (header CTA, or bottom-bar FAB on mobile). Remove the hero, ledger-card and repeated
  Ask AI buttons (UX-08). The drawer keeps all five types. **Expense / Income** is a segmented pair, and Transfer,
  Refund and Investment sit under "Other". This answers the critic's objection that the label "Income / Expense"
  hides the other three types (CR A5) without breaking the brief. The final label is open question Q1.
* **One name per destination** everywhere: nav, mobile bar, More, page `<h1>` and `document.title` (UX-06, AX A09).

### 1.2 Information architecture: nothing becomes unreachable
Existing routes stay. The nav links to the existing aliases, and active-state matching becomes tab-aware (FA 4).

| Feature (today) | Route kept | New home | Clicks |
|---|---|---|---|
| Overview | `/` (`/dashboard`) | **Dashboard** | 1 |
| Budgets tab | `/budget` → `/planning?tab=budgets` | **Budget** | 1 |
| Bills & recurring | `/subscriptions` → `?tab=bills` | More → Bills & subscriptions; Budget page tab; dashboard "Upcoming" | 2 |
| Savings goals | `/goals` → `?tab=goals` | More → Goals; Budget page tab | 2 |
| Ledger | `/transactions` | **Transactions** | 1 |
| Review & duplicates | `/review` → `?tab=review` | **Count badge on Transactions** + More → Review + dashboard "Needs attention" (CR A3) | 1–2 |
| Import & sources (admin) | `/import`, `/mailbox` | More → Import & sources; Transactions tab | 2 |
| Credit cards | `/credit-cards` → `/wealth?tab=cards` | **Credit Cards** | 1 |
| Investments | `/investments` → `?tab=investments` | **Investments** | 1 |
| Accounts & net worth | `/wealth?tab=accounts` | More → Accounts & net worth; dashboard net-worth card; Credit Cards/Investments page tab | 2 |
| Insights | `/insights` | More → Insights; dashboard "Needs attention" links | 2 |
| Assistant (admin) | `/assistant` | More → Assistant + floating chat button. Removed from the header and hero. | 1–2 |
| Theme | toggle | Profile menu (and mobile More) | 2 |
| Settings, all `?section=` | `/settings` | Profile → Account settings (`?section=profile`) / Household settings (overview) | 2 |
| Sign out | button | Profile menu | 2 |

Permission filtering stays in `NAV_ITEMS` and `route-permissions.ts`: USER never sees Import or Assistant. The Budget,
Credit Cards and Investments pages keep their sibling tabs, so the critic's concern about "flattening tabs into peers"
(CR A2) is handled. The nav adds shortcuts to the same pages without splitting them.

### 1.3 Breakpoints (one set, mobile-first)
`xs < 600` · `sm 600–767` · `md 768–1023` · `lg 1024–1279` · `xl ≥ 1280`. **Every range has a visible primary
nav.** Range 769–1040 (UX-01) falls in `md`/`lg` and is specified explicitly for each direction. The header never
relies on `overflow-x: hidden` (AX A02, QA Q3).

### 1.4 Tokens (both directions use the same token names; only values differ)
* Colour: `--bg, --surface, --surface-subtle, --border, --field-border, --ink, --ink-2, --muted, --primary,
  --on-primary, --positive, --negative, --warning, --info, --focus, --chart-1…6`. Every text and fill pair is
  checked (§4); `--field-border` and `--focus` are ≥ 3:1.
* Type scale (px): 12 · 13 · 14 · 16 · 18 · 22 · 28 · 36. Weights 400 / 500 / 600 (700 only for the display figure).
* Space (4-pt): 4 · 8 · 12 · 16 · 20 · 24 · 32 · 40 · 48. Radius, z-index (`base, sticky, header, overlay, menu,
  toast`) and motion (`--dur-1 120ms`, `--dur-2 200ms`, one easing) become tokens. `prefers-reduced-motion` is honoured.
* **Semantic money rules (UX-23):** inflow = positive colour with "+"; outflow = ink with "−"; liabilities and dues =
  ink plus a "Due" badge, with negative colour only when overdue; a lower-spend delta is positive. A delta appears only
  where the API returns the previous value, with its basis labelled ("vs Nov, full month") (CR A6, FX F13).
* `Amount` and `DateText` components: INR lakh grouping, paise hidden on summaries and shown in the ledger, local
  (not UTC) dates, and the user's date-format preference (UX-12, UX-16).

### 1.5 Component system (shared inventory; the directions differ in styling only)
Button (primary / secondary / ghost / **danger-ghost**: solid red only inside a confirm), IconButton, **Menu**
(disclosure, `aria-expanded`, arrow keys), **Dialog / Drawer / Sheet** on one focus hook (initial focus, inert
background, focus return), Tabs and SegmentedControl (APG keyboard), MetricCard, Amount, Badge (a fixed set: *Due,
Overdue, Paid, Needs review, Over budget*), Banner, **DataTable** (one column config renders the table ≥768 and cards
<768; row actions in an overflow menu named with context), FilterBar (search plus a Filters drawer), Meter, BarList,
EmptyState / SetupChecklist, Skeleton, ToastProvider (one live region). Plain CSS, no UI library (FA strategy).

### 1.6 Dashboard content (the same data for both; layouts differ)
1. **Safe-to-spend** with its breakdown (liquid cash − bills due − card dues) and "balances as of", plus a
   partial-data state when balances are missing (BD-7).
2. **Next due payment**, visible without scrolling at 390 px (PM acceptance check).
3. **Needs attention** (review count, balances missing, overdue, over-budget). Hidden when empty.
4. Income, spending (vs previous period) and net worth.
5. Spending by category (ranked bars, not a donut: UX-24).
6. Upcoming payments in the next 15 days (bills **and** card dues, BD-8 permitting).
7. Budgets at risk (≥ 80%) and the 5 most recent transactions.

Removed: hero banner, accounts quick-balance list (owned by Accounts & net worth), the duplicate Insights panel, the
6-month trend (moves to Insights), and Quick actions (CR A10). A new account gets a **setup checklist** (balance →
income → first transaction → budget) instead of ₹0.00 cards (UX-04).

---

## 2. Direction A — "Quiet Ledger" (calm, editorial, light-first)

**Identity.** A private-bank statement: warm paper background, deep navy ink, brass used only as a thin accent rule
and for small labels. One serif for page titles and the headline figure; everything else is a neutral sans. Inspired by
the target image but corrected for the critic's points: brass text uses a darker token (6.37:1), there is no condensed
serif, and page headers are compact (CR A7–A9). It shows no fabricated deltas.

**Navigation**
* `xl ≥1280`: a single 64 px row. Icon + label nav centred, active item gets a 2 px brass underline plus `aria-current`.
  CTA "+ Add income / expense", then the avatar.
* `lg 1024–1279`: same row, nav icons hidden, CTA shortens to "+ Add".
* `md 768–1023` (**covers 769–1040**): row 1 has logo, "+ Add" and avatar. Row 2 is a full-width tab strip with all
  six items (icon above label), all visible without scrolling down to 720 px.
* `< 768`: top bar with logo and avatar. Bottom bar: Dashboard · Transactions · **Add** (raised centre) · Budget ·
  More. Credit Cards and Investments sit at the top of the More sheet, and Theme is repeated there.
* More: a dropdown list with icons, a Review count badge and an admin group (Import, Assistant). It becomes a bottom
  sheet on mobile.

**Typography** (self-hosted woff2 in `frontend/public/fonts`, `font-display: swap`, Latin + ₹ subset):
*Source Serif 4* (SIL OFL 1.1) at 22–36 px for titles, the wordmark and the safe-to-spend figure. *Inter* (SIL OFL
1.1) for the UI with `tnum` for every amount. Budget ≤ 150 kB total. **₹ (U+20B9) coverage must be checked with
fonttools before adoption** (unverified).

**Dashboard layout (xl):** compact header ("Overview", period and member controls on the right). Safe-to-spend
statement strip (serif figure, breakdown line, next-due line). Row of three KPIs: income, spending, net worth.
"Needs attention" list. Two columns: spending by category | upcoming payments. Two columns: budgets at risk | recent
transactions. Max width 1200 px. At `md` it becomes one or two columns; at `xs` one column, with safe-to-spend first.

**Components:** 12 px radius, 1 px borders, no shadows except menus and dialogs, 44 px rows, brass 2 px rules for
active and focus accents (the focus ring itself is `--focus` blue for contrast).

**Strengths:** calmest and most trustworthy look; closest to the direction the user chose; serif headline gives the
product an identity without a logo redesign; light and dark are equal citizens.
**Risks:** the ledger and settings need a denser variant; two font families; the brass accent can read as "warning"
if misused (mitigated: warning is a separate amber-brown).

## 3. Direction B — "Command Deck" (dense, analytical, dark-first)

**Identity.** A trading-terminal-style household console: graphite surfaces, one teal signal colour, monospaced
figures, thin hairline grid. Information density is the identity: more numbers per screen, fewer words. Dark is the
default, and light is a crisp cool-grey counterpart.

**Navigation**
* `xl ≥1280`: one 56 px row with text-only labels centred, plus a **"Jump to… ⌘K"** command field left of the CTA.
  "+ Add income / expense" is a split button (main = Expense, caret = Income / Other).
* `md–lg 768–1279` (**covers 769–1040**): priority-plus. Dashboard, Budget and Transactions stay inline; Credit
  Cards and Investments move to the top of More (with a visible "2 more" hint). The CTA collapses to "+ Add" and Jump
  becomes an icon.
* `< 768`: top bar with logo, Jump icon and avatar. Bottom bar: Dashboard · Transactions · **Add** · Budget · More.
  More opens a **full-screen sheet with a search field** and grouped destinations.
* More (≥768): a **two-column panel** with groups *Plan* (Bills, Goals), *Money* (Accounts & net worth, Review, Import)
  and *Analyse* (Insights, Assistant). Each entry has a one-line description and a live count.

**Typography:** *IBM Plex Sans* (SIL OFL 1.1) for the UI and *IBM Plex Mono* (SIL OFL 1.1) for all figures, column
headers and IDs. One family in two cuts, budget ≤ 140 kB. Fallback if ₹ is missing: *Inter* + *JetBrains Mono* (both
OFL). **₹ coverage unverified for both pairs; check before adoption.**

**Dashboard layout (xl):** a 12-column bento grid. Row 1: Safe-to-spend tile with a horizontal waterfall bar (5 cols),
Needs-attention queue (4), net-worth composition bar (3). Row 2: spending by category (7), 15-day payment timeline
(5). Row 3: budgets compact meters (5), recent transactions as a dense table (7). `md`: 6 columns, tiles span 3 or 6.
`xs`: one column with Safe-to-spend first and the timeline second.

**Components:** 8 px radius, hairline borders, no shadows, 36 px rows (44 px touch targets on mobile), uppercase mono
micro-labels, a teal 2 px left bar for active and selected states. Status chips are outlined rather than filled.

**Strengths:** best fit for the heavy pages (ledger, bills, settings); Jump-to adds a fast second path to every
destination; priority-plus keeps one header row at tablet widths.
**Risks:** feels technical, which works against the household audience and the critic's copy concerns (UX-25);
priority-plus hides Credit Cards and Investments at tablet widths; dark-first means light mode needs equal QA; the
command palette is new scope.

---

## 4. Computed contrast (WCAG 2.x relative luminance; script output, not estimates)

| Pair | A light | A dark | B light | B dark |
|---|---|---|---|---|
| ink / bg | 14.97 | 15.62 | 17.32 | 16.30 |
| ink-2 / surface | 9.92 | 9.78 | 10.31 | 9.56 |
| muted / surface | 6.11 | 6.09 | 5.98 | 6.07 |
| muted / surface-subtle | 5.18 | 5.38 | 5.09 | 5.47 |
| on-primary / primary | 14.26 | 12.42 | 5.47 | 11.56 |
| positive / surface | 6.46 | 8.91 | 5.02 | 10.41 |
| negative / surface | 6.65 | 6.90 | 6.29 | 6.74 |
| warning / surface | 5.93 | 8.72 | 4.92 | 10.87 |
| info / surface | 6.82 | 7.83 | 5.93 | 10.88 |
| field border / surface (≥3) | 3.66 | 4.16 | 3.73 | 3.26 |
| focus / surface (≥3) | 6.82 | 7.83 | 5.93 | 10.88 |
| brass text / surface (A only) | 6.37 | 8.97 | — | — |
| chart 1–6 / surface (≥3, min) | 3.21 | 6.28 | 4.99 | 6.67 |

Hex values: A light `bg #F6F4EF surface #FFF ink #1B1F2A muted #5C6270 primary #1F2A44 brass #B08A3E/#7A5A12
pos #1E6B47 neg #A8322B warn #8A5A00 info #2C5AA0`; A dark `bg #14161B surface #1C1F26 ink #F1EEE7 muted #A09D96
primary #E9DFC8 on-primary #1B1F2A pos #74D19C neg #F28B82 warn #E9B44C info #8AB4F8`; B light `bg #F3F5F8 ink
#0E1116 muted #5B6472 primary #0F766E pos #15803D neg #BE123C warn #A16207 info #0369A1`; B dark `bg #0B0E12 surface
#12161C ink #E8ECF1 muted #8C96A5 primary #5EEAD4 on-primary #04201C pos #4ADE80 neg #FB7185 warn #FBBF24 info
#7DD3FC`. Card borders (1.3–1.4:1) are decorative; cards are also separated by surface contrast or spacing.
Every value also lives in the mockups' `:root` blocks.

---

## 5. Recommendation

**Direction A ("Quiet Ledger"), with two parts taken from B:** the **Needs-attention queue** and the
**safe-to-spend breakdown bar**. Reasons:
1. It matches the household audience and the target the user picked, and it fixes the target's contrast and density
   problems.
2. Its tablet nav (a second-row strip) keeps all six destinations visible from 768 to 1023 px. B's priority-plus hides
   two of them, which is the kind of discoverability gap that caused UX-01.
3. Lower scope: no command palette and no split button. Rows and spacing get a dense variant for the ledger and
   settings, borrowing B's 36 px table rows.

B remains a sound choice if the user values density and speed over calm. The shared foundation (§1) is identical, so
the decision affects tokens and layout only, not architecture.

## 6. Open questions for the user
* **Q1:** CTA label: "Add income / expense" (brief) or "Add transaction" (accurate for all 5 types)?
* **Q2:** Approve backend/data fixes BD-1 to BD-5 (500s, cross-user income, seed data, safe-to-spend after a missed due
  date) before or alongside the UI work? The redesign will otherwise show error states and wrong figures.
* **Q3:** Default theme: follow the system setting, or the direction's native theme?
* **Q4:** Admin Assistant: keep the floating chat button as well as More, or More only?
* **Q5:** Font licences (all SIL OFL) and a ~150 kB font budget are acceptable?
* **Q6:** Should the dashboard drop the 6-month trend and the accounts list (moved to Insights and Accounts)?

---

## 7. Decision record — DR-UX-001 (Round 3)

* **Date:** 2026-12-18. **Status:** Decided by the review panel; **pending user approval** of
  `IMPLEMENTATION_PLAN.md`.
* **Decision:** Direction **A "Quiet Ledger"** (six of six reviewers). From B it takes the Needs-attention list and an
  explicit safe-to-spend breakdown; the breakdown becomes labelled rows, and B's bar is dropped.
* **Binding specs:** `DESIGN_SYSTEM.md`, `COMPONENT_SPECIFICATION.md`, `QA_CHECKLIST.md`. The reference rendering is
  `mockups/direction-a.html` (`?theme`, `?menu`, `?state=new|error`, `?role=user`).

### Required changes from review: disposition
| Change | Decision |
|---|---|
| Partial-data warning under the safe-to-spend figure and on net worth; labelled rows instead of the bar; CASHFLOW_ESTIMATE / UNCONFIGURED states | **Accepted** (spec D1, D5) |
| One Needs-attention list with visible actions (review, balances, over budget, mailbox, duplicates) | **Accepted** (D3) |
| No green part-vs-full delta | **Accepted** (C3; a % only for complete periods or with BD-11) |
| Next payment shown once | **Accepted**: it's the first bill row inside the safe-to-spend card, not a separate block |
| Keep Mark paid; a home for quick balance editing | **Accepted**: Mark paid always confirms (no Undo, since there is no reverse API); `QuickBalanceDialog` plus "Update balance" on Accounts |
| Keep all six periods; define scope; label household-wide | **Accepted** (B4 `ScopeChip`) |
| No floating chat below 768; never covers content | **Accepted, stricter**: launcher only at ≥ 1360 px, where a gutter exists; elsewhere, More → Assistant |
| Review badge visible at every width | **Accepted** (A3) |
| Groups Plan / Money / Analyse; Accounts and Review not under "Plan & analyse" | **Accepted** (A4) |
| Budgets at risk follow their own rule | **Accepted**: ≥ 80%, current month, sorted; the mockup no longer lists an on-track budget |
| One nav DOM; disclosures after the trigger, no `role=menu`; modal sheets trap focus and set `inert`; scroll padding; text ≥ 12 px; targets ≥ 44 px; tab-aware active state | **Accepted** (A3–A5, DESIGN_SYSTEM §6). Consequence: bottom-bar order follows DOM order, so it reads Dashboard · Budget · Add · Transactions · More |
| Full state list (loading → crore amounts) | **Accepted** (spec §H, QA_CHECKLIST) |
| No dependency on unapproved backend changes; behaviour with and without each | **Accepted** (D1, Phase 6 table) |
| CTA "Add Income / Expense" | **Accepted**. One adjustment: the visible label is "Add" at 1024–1279 px, with the full accessible name kept, so the header fits without clipping |

### Consequences
* Navigation tests and e2e helpers change selectors in Phase 5. Role-gating assertions are rewritten, not reduced.
* "As of" dates need BD-6b (expose the existing V12 column), and overdue *cards* need BD-5. Card due dates come from each card's existing `dueDay`; overdue bills already work.

### Sign-off conditions (Product Manager, Frontend Architect): applied 2026-12-18
All conditions are accepted, with none rejected:
* Client-side sort and pagination over the 200-row cap.
* Import/mailbox deliverables and an action-parity checklist.
* Card due rows ordered by `dueDay`.
* Sheets layered above Add.
* Needs attention second below 1024 px.
* Budget income suppressed without BD-2.
* Compact mobile period selector.
* Both env overrides.
* BD-1 before the dashboard phase.
* `toggleTheme` removal, with the logout reset kept.
* Phase moves for overflow and hex checks.
* Trend moves to Insights in the dashboard phase.
* No Undo; Confirm Match kept.
* Overdue bills work today.
* No client-side estimate amount.
* BD-6b becomes expose-only (no V28).
* `useToast` provider fallback.
* Only the launcher is hidden below 1360.
* Test ownership per phase.

The plan is renumbered to the user's phases 4–10.
