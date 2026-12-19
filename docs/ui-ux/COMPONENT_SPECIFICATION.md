# Component Specification — Direction A

Owner: UI/UX Design Lead. Status: SPECIFICATION. Tokens: `DESIGN_SYSTEM.md`. Reference rendering: `mockups/direction-a.html`
(`?theme=`, `?menu=`, `?state=new|error`, `?role=user`).
New primitives live in `frontend/src/components/ui/`. `components/common/ui.tsx` re-exports them during migration, so
imports keep working until each feature is migrated.

**Common contract for every interactive component:** keyboard operable; visible `:focus-visible` ring (`--focus`,
2 px, 2 px offset); ≥ 44 × 44 px target below 768 px; text ≥ 12 px; disabled state uses `aria-disabled` plus an
explanation where the reason isn't obvious; native element first, ARIA only where native is not enough.

---

## A. Shell and navigation

### A1 `AppShell` (replaces `components/layout/AppShell.tsx`)
Anatomy: `SkipLink` → `AppHeader` → `<main id="main" tabindex="-1">` → `ToastRegion` → `AssistantLauncher` (xxl only) →
`QuickAddDrawer`.
Behaviour: on every route change, set `document.title` to "`<Page> · FinanceTracker.AI`", move focus to the page `h1`,
and announce through `RouteAnnouncer` (AX A09). An error boundary wraps `<Outlet>` (FA 8) and renders
`ErrorState` with "Reload page".
Lazy routes use `Suspense` with the `PageSkeleton` fallback.

### A2 `AppHeader` (replaces the header part of `Navigation.tsx`)
Anatomy: brand (mark + "FinanceTracker.AI" wordmark; subtitle "Household finance" at xl only) · `PrimaryNav` ·
action group (`AddCta`, `ProfileDisclosure`).
Layout per breakpoint: `DESIGN_SYSTEM.md` §6. It must never clip and never scroll horizontally, from 320 px to 1440 px
and at 200% and 400% zoom.

### A3 `PrimaryNav` — one DOM, restyled per breakpoint (replaces desktop nav, mobile bottom nav and the More sheet in `Navigation.tsx`)
Markup: `<nav aria-label="Primary"><ul>` with items built **only** from `NAV_ITEMS` filtered by permissions, in this
order: Dashboard, Budget, Transactions, Credit Cards, Investments, More (disclosure).
* Labels are identical at every width (no "Ledger" or "Plan"). Item labels and page `h1` and `document.title` match.
* **Active state:** `aria-current="page"` plus a 2 px brass underline (bottom bar: a top rule plus a heavier icon
  stroke). A tabbed page reached through More also marks its **section** in the bar (`aria-current="true"`, same
  underline), and More is then not marked: Bills and Goals mark Budget; Accounts & net worth marks Credit Cards
  (≥ 768 px; on phones that item is not in the bar, so More stays marked). Matching is **tab-aware**:
  * `/planning?tab=budgets` and `/budget` → Budget.
  * `?tab=bills` and `?tab=goals` → Budget (the item inside More gets `aria-current="page"`).
  * `/wealth?tab=cards` and `/credit-cards` → Credit Cards.
  * `?tab=investments` and `/investments` → Investments.
  * `?tab=accounts` → Credit Cards (≥ 768 px) or More (phones).
  * `/transactions` (any tab) → Transactions.
  * `/insights`, `/assistant`, `/settings` → More.

  This needs a `matchNav(pathname, search)` in `route-permissions.ts`, with unit tests.
* **Review badge** on Transactions at every width: count = `needsReviewCount + pendingDuplicatesCount` from
  `InboxSummary`. Hidden when it's 0 and capped at "99+". The accessible name is "Transactions, 3 to review". Only
  rendered when the user has `transactions.review`.
* xs/sm: the bar is fixed at the bottom, `--z-bottom-bar`, 64 px + safe-area. Credit Cards and Investments are hidden
  (`display:none`, so they're also removed from the accessibility tree) and appear in More. The `AddCta` element is
  positioned into the bar's centre gap. Visual order is Dashboard, Budget, Add, Transactions, More. Focus order is the
  four destinations, then Add, then the avatar; this was reviewed as meaningful order (2.4.3).
* md: second row of the header, six equal columns, icon above label, 48 px tall.
* States: default, hover, active, focus, current, with badge, and permission-filtered (an item is absent, never
  disabled).

### A4 `MoreDisclosure` (replaces the More sheet in `Navigation.tsx`)
A disclosure button (`aria-expanded`, `aria-controls`), **not** `role="menu"`. Its panel is the DOM element right
after the trigger and contains a `<ul>` of links grouped under `h2`-level visual labels:
* **Money**: *Credit Cards* and *Investments* (xs/sm only), Accounts & net worth (`/wealth?tab=accounts`), Review
  (`/transactions?tab=review`, with badge), Import & sources (admin, `/transactions?tab=sources`).
* **Plan**: Bills & subscriptions (`/planning?tab=bills`), Goals (`/planning?tab=goals`).
* **Analyse**: Insights (`/insights`), Assistant (admin, `/assistant`).
* **Theme** (xs/sm only): a `SegmentedControl` with Light, Dark and System.

Groups with no permitted entries are omitted. A USER sees no Import and no Assistant.
Behaviour ≥ 768: a non-modal popover anchored below the trigger. Tab moves through the links naturally. Escape,
clicking outside, or focus leaving the panel closes it, and Escape returns focus to the trigger.
Behaviour < 768: a **modal bottom sheet**. It gets `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, focus moves
to the first link, Tab is trapped, the background (`main`, header, other nav items) gets `inert`, and Escape or the
scrim closes it and returns focus. It also has a visible Close button (44 px).
Selecting a link closes the panel.

### A5 `ProfileDisclosure` (new; replaces the loose name and "Sign out" in `Navigation.tsx`)
The trigger is an avatar (initials) with a chevron at ≥ 768. Its accessible name is "Account menu, Sample User".
Panel: avatar, name, email, role badge (`--brass-text`), then:
* Profile (`/settings?section=profile`)
* Account settings (`/settings?section=preferences`)
* Household settings (admin; `/settings`)
* Theme (`SegmentedControl` Light / Dark / System, `aria-pressed`)
* **Sign out** (a button; same logout handler as today)

It uses the same disclosure and sheet behaviour as A4. Sign out must be reachable at 320 px and at 400% zoom.
**Tests:** add `openAccountMenu()` to `tests/security/helpers.tsx` and `e2e/helpers.ts`. The signed-in probe becomes
the avatar button's accessible name (FA "What tests depend on").

### A6 `AddCta` + `QuickAddDrawer` (replaces the header button, FAB and `components/common/QuickAddDrawer.tsx`)
Label "**Add Income / Expense**" (user's brief). At lg the visible label is "Add", and the accessible name stays
"Add income / expense" (label-in-name 2.5.3). At xs/sm it's the 52 px round button in the bottom bar.
Drawer: a `Drawer` (right side ≥ 768, full-height sheet < 768). The type control is a `SegmentedControl` with Expense
(default) and Income, plus "Other type ▾" (Transfer, Refund, Investment): all five types stay available.
API: `openQuickAdd(type?: 'EXPENSE' | 'INCOME')`.
The default date is the **local** date (`localDateISO()`), not UTC (FA 3). Inline field errors use a Zod resolver. On
an invalid submit, focus moves to the first invalid field, and each field shows `aria-invalid` plus `aria-describedby`
for its error text. Saving invalidates through the shared `invalidateLedgerWrites()` (FA 11).
It's the only global Add on the page: the hero, ledger-card and empty-state duplicates are removed. Empty states link
to `openQuickAdd()`.

### A7 `AssistantLauncher` (replaces `components/common/FloatingChat.tsx` placement)
Admin only (`assistant.access`). The **launcher button** is rendered only at ≥ 1360 px, fixed in the right gutter
(`right: max(16px, (100vw - 1200px)/2 - 72px)`), so it never overlaps the 1200 px content column. Below 1360 px **only
the launcher is hidden**. The chat panel still works: contextual "Ask why" links open it at any width, and More →
Assistant opens the full `/assistant` page.
The chat panel itself is a `Drawer` (focus managed). The launcher has `aria-expanded` and its name toggles between
"Open assistant" and "Close assistant".

### A8 `SkipLink`, `RouteAnnouncer` (new)
"Skip to content" is the first tab stop, visible on focus, and targets `#main`. `RouteAnnouncer` is a single
`aria-live="polite"` region.

## B. Page structure

### B1 `PageHeader` (replaces `PageTitle` in `ui.tsx`)
Eyebrow (optional, `label` role, `--brass-text`), `h1` (`display`), one context line (period · scope), and a slot for
right-aligned controls. Height ≤ 96 px at xl. No hero gradient. Page titles: Dashboard, Budget, Transactions, Credit
Cards, Investments, Accounts & net worth, Bills & subscriptions, Goals, Insights, Assistant, Settings.
Tabbed pages (`/planning`, `/wealth`, `/transactions`) change `h1` with the active tab and keep their `Tabs`.

### B2 `Tabs` (replaces `TabStrip` in `ui.tsx`)
APG tabs: `role="tablist"`, `tab` with `aria-selected` and `aria-controls`, a `tabpanel`, roving tabindex, arrow
keys, and Home/End. `?tab=` stays the source of truth through a shared `useTabParam()` (FA 9). At xs it scrolls
horizontally inside its own container with a fade edge (at the leading edge too once scrolled), and never scrolls the
page.

### B3 `SegmentedControl` (new; used by period, theme and quick-add type)
A `role="group"` with a label, made of `button`s with `aria-pressed`. It isn't a tablist, because it filters data
rather than switching panels.

### B4 `PeriodSelector` + `ScopeChip` (replaces period pills in `DashboardPage.tsx` and `InsightsPage.tsx`)
All **six** periods (Day, Week, Month, Quarter, Financial year, Custom). **Below 768 px** it is compact: a single
button showing the current period ("Month ▾", 44 px) that opens a sheet listing all six. The segmented row is used only
at ≥ 768 px, and must never clip an option (Custom included).
Custom opens a date-range dialog (two native date inputs, validated `from ≤ to`). The member select (`Whole
household` / person) sits beside it. Dashboard and Insights use the same component.
`ScopeChip`: a small caption on every widget stating what it covers, e.g. "Dec 2026 · Person 1", "Household-wide ·
next 15 days", "This month · household-wide". Widgets that ignore the member filter (today: safe-to-spend bills and
card dues, budgets, goals, bills; FX F5) **must** say "Household-wide".

## C. Data display

### C1 `Amount` (new; replaces 18 local `Intl.NumberFormat` call sites)
Props: `value`, `kind` (`inflow | outflow | neutral | liability`), `precision` (`auto`: whole rupees in summaries;
`paise`: exact in ledger and forms, DESIGN_SYSTEM §1 "Money format"), `compact` (lakh/crore abbreviation only in charts: "₹1.2 Cr").
Formatting is `en-IN` grouping ("₹1,23,45,678"), with U+2212 for minus and a "+" for inflow. Colours follow
DESIGN_SYSTEM §1. Uses `tabular-nums`. Long values (crores) must not wrap mid-number: `white-space: nowrap`, and
the container allows the figure to shrink one type step at xs.
It only formats; it never computes totals (FinanceEngine rule).

### C2 `DateText` (new; replaces ISO output)
Displays "17 Dec" (same year) or "17 Dec 2025", respecting the user's date-format preference (`formatUserDate`). Wraps
the value in `<time dateTime>`. Relative phrases ("in 4 days") are only used when the API provides `daysUntilDue`.

### C3 `MetricCard` (replaces `FinancialSummaryCard`)
The only summary tile. Label (muted `label` role, never brass), value (`Amount`, or a preformatted `display` for counts,
rates and durations), one context line, optional `ScopeChip`. A delta appears only per DESIGN_SYSTEM's money rules:
* For the current, incomplete period, the context is "Nov total ₹19,035" (neutral). **No percentage, no colour.**
* For a complete period, it shows "↓ 3.6% vs Nov".
* If the backend later adds a same-elapsed-days comparison (BD-11), the percentage may show for the current period,
  labelled "vs same days in Nov".

States: loading (Skeleton), error (inline retry), value null ("—" plus a reason).

### C4 `StatusPill` / `Badge` (replaces `Badge`, `StatusPill` in `ui.tsx`)
A closed vocabulary: Due, Overdue, Paid, Needs review, Duplicate, Over budget, Near limit, On track, Partial data,
Admin. Unknown API enums are mapped through `labelFor(enum)` to sentence case, and are never printed raw (EV#8).
Colour is never the only signal; the pill's text carries the meaning.

### C5 `BarList` (replaces donut and inline bars in `DashboardPage.tsx`)
A ranked horizontal bar list: label · bar (`--chart-n` on `--track`) · `Amount` · % of total. Shows the top 5 plus
"Other" (`--chart-other`). Insights sets no limit, so every category keeps its ledger link (rows 6+ use
`--chart-other`). Bars are `aria-hidden`; each row is real text. On empty: "No spending recorded for <scope>".

### C5a `TrendChart` (Insights only; replaces the dashboard trend bars)
An inline SVG grouped column chart: income and spending per month for 6 months. It has a labelled y-axis (lakh
abbreviations through `Amount compact`) and an x-axis with month names. The current partial month is hatched and
labelled "so far". The **legend** sits above the plot and uses swatch + text ("Income", "Spending") in the same order
as the bars. Colour is never the only cue, because the series are also distinguished by position, and the hatch
pattern marks partial data. A visually hidden `<table>` carries the same data for screen readers. Tooltip on hover and
focus (each column is focusable by arrow keys within the chart).
**Legends (all charts):** BarList rows are self-labelling (no separate legend). Any multi-series chart has a legend
whose swatches meet 3:1 against `--surface`. Series order and colour are stable across pages (`--chart-1…5`, then
`--chart-other`).

### C6 `Meter` (replaces inline budget bars)
`role="meter"` (fallback `progressbar`) with `aria-valuenow/min/max` and `aria-valuetext` ("₹4,600 of ₹12,000, 38%").
Colour follows the budget rule. Values over 100% fill the bar, and the label says "Over by ₹1,900".

### C7 `DataTable` (replaces the duplicated table and card markup in 9 feature files, FA 10)
One column config renders a `<table>` at ≥ 768 px and a card list at < 768 px.
* Amounts right-aligned. Optional grouping by day.
* Sticky header (`--z-sticky`). `caption` (visually hidden).
* **Sorting and pagination (without BD-10):** both run client-side over the rows already loaded, which the API caps
  at 200 (`listTransactions(limit = 200)`). Sort by date (default, newest first), amount or merchant through
  `aria-sort` header buttons. Pages of 50 rows use a pager ("1–50 of 200 loaded"). When `rows === 200`, a persistent
  notice reads "Showing the latest 200 transactions. Narrow the filters to see older ones." Totals are never computed
  client-side.
* **With BD-10:** server `page`/`size`/`sort` replace the client logic. The notice is removed, and the total count
  comes from the API.
* Selection model scoped to **visible** rows: changing filters clears the selection, and the bulk bar states
  "3 selected (of 12 shown)" (QA Q2). The bulk bar becomes sticky once `overflow-x:hidden` is removed (QA Q3).
* Row actions: one overflow button named "Actions for Sample Cafe, − ₹1,850, 8 Dec", opening a disclosure list (Edit,
  Inspect, Delete). Delete is a danger-ghost item that opens `ConfirmDialog`. No solid red buttons in rows (DL-06).

States: loading (5 skeleton rows), error (retry), empty-new ("No transactions yet" + Add), empty-filtered ("No
transactions match these filters" + Clear filters), stale (keeps the previous data with a "Refreshing…" caption;
never flashes empty while typing, QA Q8).

### C8 `FilterBar` (replaces the 8 always-open ledger filters)
Search field (always visible) + "Filters (n)" button opening a `Drawer` with the remaining filters. Active filters show
as removable chips. Date filters are sent as ISO dates; while BD-3 is unfixed, the date chips show an inline error from
the 500 ("Date filter is temporarily unavailable"), not a fake empty list.

### C10 `Dropdown` / `ActionMenu` (row actions, quick-add "Other type", sort)
A disclosure button with `aria-expanded` and a following list of buttons. Arrow keys move between items, and
Home/End and Escape (returns focus) work. Positioned below the trigger, or as a bottom sheet below 768 px with the same
modal rules as A4. Native `<select>` (F1) is still used for form values.

## D. Dashboard widgets (data contract: `DashboardOverview`, `InboxSummary`, `getCreditCards`)

### D1 `SafeToSpendCard` (replaces the hero, the 4th KPI and the upcoming-bills card)
Header: label "Safe to spend · next {windowDays} days" + `ScopeChip` ("Household-wide bills").
Body by `safeToSpend.mode`:
* **BALANCE_BACKED:** `figure-hero` `safeToSpend`, then a **row list** (no bar):
  * "Bank & wallet balances" `+ liquidCash`
  * **one row per payment, ordered by due date**, merging bills and cards:
    * Bills come from `upcomingBills` (name, `DateText` of `nextDueDate`, `Amount`, **Mark paid** → `ConfirmDialog`).
    * Cards come from `getCreditCards()`, for cards with `statementBalance > 0` and a `dueDay`. The display date is
      the next occurrence of `dueDay`, derived for display only. The amount shown is the card's `statementBalance`,
      with a **Pay** action that opens the existing card-payment dialog.
    * Max 4 rows, then "+ n more" → Bills / Credit Cards.
  * The total rule "= Safe to spend" always shows the **server** figure. Card rows are never summed client-side. If
    the card rows can't be built (no `dueDay`), a single row "Credit card dues" `− unpaidCardDues` is shown instead.

  The first row is the "next payment" (e.g. a card due 22 Dec precedes a bill due 24 Dec). It's shown once, nowhere
  else.
* **CASHFLOW_ESTIMATE:** shows the server `safeToSpend` figure and the server `explanation` text. **No breakdown
  amount is computed client-side**: the API has no field for the estimated cash, so the balances row is omitted. The
  bill and card rows and a `warning` note remain: "Estimate: add account balances for an exact figure" with a "Set
  balances" action.
* **UNCONFIGURED:** no figure. The card becomes setup step 1: "Add your bank balances to see what's safe to spend",
  with a "Set balances" button.
* `deficit === true` / value < 0: figure in `--negative` with "−", plus the sentence "Upcoming payments exceed your
  balances by ₹X".
* `partialBalanceCoverage === true`: a `warning` `InlineAlert` **directly under the figure**: "Partial: no balance for
  HDFC Salary, ICICI Savings" (from `untrackedAccounts`, max 2 names + "and n more"), with a "Set balances" action that
  opens `QuickBalanceDialog`.

**Card rows:** built today from `getCreditCards()` as described above. **With BD-8:** the server's
`upcomingCardDues[]` replace the client-derived dates.
**Overdue bills work today:** `daysUntilDue < 0` → the row sorts first with an "Overdue" pill (`--negative`).
**Overdue cards need BD-5:** until then a past `dueDay` rolls forward on the server, so no card shows as overdue (a
known limitation stated in the plan).
**"As of" date:** the column `accounts.balance_updated_at` already exists (V12, `Account.balanceUpdatedAt`) but no API
returns it. **Without BD-6b:** no date is shown. The balances row caption reads "Balances you entered", with an
Update link. **With BD-6b (expose the field; no migration):** "Balances as of 17 Dec", and the `stale` state applies
when the date is > 7 days old.

### D0 Dashboard order
DOM and visual order are the same: SafeToSpendCard → **NeedsAttentionList** → MetricCards → BudgetsAtRiskCard →
BarList (spending by category) → Recent transactions. **Below 1024 px** this is a single column, so Needs attention
comes directly after Safe-to-spend. At ≥ 1024 px a two-column grid places Safe-to-spend, metrics and categories on
the left, and Needs attention, budgets and recent on the right (grid areas; no DOM reordering). At ≥ 1024 px `NetWorthCard` sits in the right column, after budgets, to
balance the two; below that it stays with the metric cards.

### D2 `QuickBalanceDialog` (new home for quick balance editing; also kept inline on Accounts & net worth)
A `Dialog` listing the accounts with `includeInSafeToSpend`: name, current balance input (`body-input`, `inputmode=
"decimal"`), Save per row, and inline errors. Opened from SafeToSpendCard, NeedsAttention and the net-worth card. The
Accounts & net worth page keeps its row-level "Update balance" action (it replaces "Quick Balance").

### D3 `NeedsAttentionList` (replaces the action banner, the insights panel and the "Setup needed" duplicates)
One list. Each row has a count, a sentence and a **visible action button**. It shows only rows with count > 0, in this
order:

| Row | Source | Action |
|---|---|---|
| Transactions to review | `InboxSummary.needsReviewCount` | Review → `/transactions?tab=review` |
| Possible duplicates | `pendingDuplicatesCount` | Resolve → review tab, duplicates |
| Balances missing | `safeToSpend.untrackedAccounts.length` | Set balances → `QuickBalanceDialog` |
| Over budget | budgets with `percentage ≥ 100` | View → `/budget` |
| Mailbox needs attention (admin) | `mailboxAttentionCount` | Open → `/transactions?tab=sources` |
| Overdue bills | `upcomingBills` with `daysUntilDue < 0` (today) | Pay → Bills |
| Overdue card dues | only with BD-5 | Pay → Credit Cards |

When all counts are 0, it shows a single line "Nothing needs your attention" with a check icon. Permission-filtered:
USER never sees the mailbox row.

### D4 `BudgetsAtRiskCard`
**Rule:** show budgets with `percentage ≥ 80` for the **current calendar month**, always fetched for the current month
whatever the dashboard period (avoids FX F6), sorted by percentage descending, max 4. Title "Budgets at risk" + chip
"This month · household-wide".
If no budget is ≥ 80: "All {n} budgets on track" plus a link to Budget. If no budgets exist: a checklist step "Set a
monthly budget".

### D5 `NetWorthCard`
`netWorth` figure (`figure`), rows: Bank & wallets, Invested (at cost), Card & loan liabilities. Caption: "Invested
shows amounts contributed, not market value." When `untrackedAccountNames.length > 0`: the same partial `InlineAlert`
as D1 ("Excludes HDFC Salary, ICICI Savings: no balance"). Links to Accounts & net worth.

### D6 `SetupChecklist` (new-account state; replaces the ₹0.00 wall)
Shown instead of D1, D3 and D5 when the account has no balances, no transactions and no budgets. Four ordered steps,
each with a state (todo or done) and one button:
1. Add bank balances → `QuickBalanceDialog` / Accounts
2. Add your income → `openQuickAdd('INCOME')`
3. Add a first expense → `openQuickAdd('EXPENSE')`
4. Set a monthly budget → `/budget`

When ≥ 1 step is done, the regular widgets appear below with their own empty states. It's dismissible only after step 1.

## E. Feedback and overlays

### E1 `Dialog` / `Drawer` / `Sheet` (replaces `DetailDrawer`, `ConfirmDialog`, wizard modal, PDF-password modal)
They share one hook, `useModalFocus(ref, {initialFocus, returnFocus})`:
* Focus moves inside on open, and Tab/Shift+Tab are trapped.
* Siblings of the portal root get `inert` plus `aria-hidden` fallback.
* Escape closes the **topmost** layer only.
* Focus returns to the trigger on close.

`role="dialog"`, `aria-modal="true"`, labelled by its title. The jsdom-friendly implementation is not `showModal()`
(FA strategy 2). It has a unique id per instance (no fixed `confirm-title`).
`ConfirmDialog`: title states the object ("Delete Sample Cafe, − ₹1,850?"), the confirm button variant follows the
action (danger only for delete), and there's a pending state with spinner and disabled while running. Mark paid,
Skip, Reject and **Confirm Match** use the neutral variant and **always confirm first**. There is no unpay or unskip
API, so the UI offers **no Undo** (FX F12). The confirm text states the effect ("Marks Sample Internet paid and moves
the next due date to 24 Jan").

### E2 `ToastRegion` (replaces 14 per-component `<Toast>` mounts)
**Migration rule:** `useToast()` must keep working **without** the provider until every page migrates. When no
`ToastRegion` is mounted, it falls back to its current local-state behaviour, so unmigrated pages and their tests are
unaffected.
A single provider in `AppShell` with two persistent live regions: polite for success and info, and assertive
(`role="alert"`) for errors. Auto-dismiss: 6 s (8 s with an action). It pauses on hover and focus, can be dismissed
with Escape, and holds max 3. It's positioned above the bottom bar at xs.

### E3 `InlineAlert` / `Banner`
Variants: info, warning (partial data, estimate), error (widget failure), success. They have an icon, text and an
optional action. Inside a widget it's `role="status"` (warning) or `role="alert"` (error, only when caused by a user
action).

### E4 `Skeleton`, `PageSkeleton`, `WidgetError`
Skeleton blocks match the final layout, with a shimmer that's disabled under reduced motion and `aria-busy` on the
container. **Each dashboard widget loads and fails independently.** `WidgetError` says "Couldn't load spending by
category." with a Retry button, and the rest of the page keeps working (BD-1 must never blank the whole dashboard again).
Session expiry (401) goes through the existing session handler, then to `/login?next=`, with a toast "Your session
ended. Sign in again." A 403 renders `AccessNotice` (kept, restyled).

### E5 `EmptyState` (replaces `EmptyState` in `ui.tsx`)
Variants: `new` (explains what will appear and offers the one action that fills it) and `filtered` (states the filter
and offers "Clear filters"). Never "No transactions match the current filters" when no filter is set (PM P-15).

## F. Forms

### F1 `Field`, `Input`, `Select`, `Checkbox`, `MoneyInput` (replaces `components/common/FormInput.tsx`)
The label is always visible and programmatically linked, and required fields are marked "(required)" in text. Error
text goes below the control with `aria-invalid` and `aria-describedby`. Border is `--field-border` (≥ 3:1). Focus is
a 2 px `--focus` ring (not a colour change only). `accent-color: var(--primary)` for checkboxes and radios.
`MoneyInput` has a "₹" prefix, `inputmode="decimal"`, and a client max of 1,00,00,00,000.00 until BD-12 adds
server-side 400s. Native date inputs keep the platform picker, styled with tokens.

### F2 Buttons (replaces `Button` in `ui.tsx`)
Variants: `primary`, `secondary`, `ghost`, `danger` (only inside ConfirmDialog), `danger-ghost` (row menus). Sizes:
`sm` 32 (desktop tables only), `md` 40, `touch` 44. `Button` forwards **all** native and `aria-*` props (FA 6) and has
a `loading` state with `aria-busy`. `IconButton` requires an `aria-label` (TypeScript enforced).

## F3 Page-level data rules (Budget)
**Budget without BD-2:** "Planning income" (and the derived "Unallocated surplus") can include other users' household
members and seeded persons. Until BD-2 ships, the Budget page **suppresses both figures**. In their place an
`InlineAlert` (info) reads "Planning income is unavailable while household data is being corrected." The category
envelopes, spent amounts and bills totals still show. **With BD-2 (and BD-4 if approved):** both figures return,
labelled "From household income settings".

## G. Auth pages (restyle `features/auth/LoginPage.tsx`, `RegisterPage.tsx`)
A centred card on `--bg` with the brand mark and wordmark above it, theme from system, and the primary button at full
contrast (never pale). "Create an account" is a text link. After registering, the user lands on the dashboard
`SetupChecklist`.

## H. State matrix (every page must define these)

| State | Required treatment |
|---|---|
| Loading | Skeleton per widget; no layout shift > 0.1 CLS |
| Widget error | `WidgetError` + Retry; other widgets unaffected |
| New account | `SetupChecklist`; no non-zero figures the user didn't enter |
| Filtered empty | `EmptyState filtered` + Clear filters |
| Stale / refetching | Previous data plus a "Refreshing…" caption; no empty flash |
| Negative safe-to-spend | `--negative` figure, "Upcoming payments exceed your balances by ₹X" |
| Overdue | Bills: "Overdue" pill from `daysUntilDue < 0` (works today). Cards: only with BD-5 |
| USER role | No Import, Assistant, Household settings or mailbox row; More groups that would be empty are hidden |
| 403 | `AccessNotice` in the page area, with the shell intact |
| Session expiry (401) | Redirect to login with `next`, and a toast |
| 320 px / 400% zoom | No horizontal scroll; Sign out reachable; bottom bar does not cover the focused control |
| 200% zoom on 1280 | `md` layout with all six nav items visible |
| Long names | Merchant and account names truncate with an ellipsis after 1 line in tables (full text in the title and accessible name), and wrap up to 2 lines in cards |
| Crore amounts | "₹1,23,45,678" fits KPI and safe-to-spend at 320 px (one type step down allowed); never wraps mid-number |

## I. Required-component coverage (brief §6)

| Brief component | Specified in |
|---|---|
| Header | A2 |
| Navigation | A3 (one DOM, every breakpoint), A4 (More) |
| Profile menu | A5 |
| Dashboard cards | D0–D6 |
| Metric cards | C3 |
| Data tables | C7 (incl. client-side sort and pagination over the 200-row cap) |
| Charts (with legends) | C5 BarList, C5a TrendChart + legend rules, C6 Meter |
| Filters | C8 FilterBar, B4 PeriodSelector and member filter |
| Dropdowns | C10 Dropdown/ActionMenu, F1 Select |
| Dialogs | E1 Dialog/Drawer/Sheet, ConfirmDialog, D2 QuickBalanceDialog |
| Forms | F1, A6 QuickAdd |
| Buttons | F2 |
| Tabs | B2 Tabs, B3 SegmentedControl |
| Notifications | D3 NeedsAttentionList, review badge (A3), E3 InlineAlert/Banner. There is no separate notification centre; alert *preferences* stay in Settings → Notifications |
| Empty states | E5, D6 SetupChecklist |
| Loading skeletons | E4 Skeleton/PageSkeleton |
| Error states | E4 WidgetError, AccessNotice (403), session expiry |
| Toasts | E2 ToastRegion |
