# QA Checklist — UI/UX redesign (Direction A)

Owner: UI/UX Design Lead (visual QA) and qa-engineer (execution). Use this checklist at the end of each phase for the
items it touched, in full in Phase 9 (visual regression and functional testing), and confirmed in Phase 10.
Mark every line **PASS / FAIL / BLOCKED / NOT TESTED** with evidence (screenshot path, test name, command output).
Severity of a failure follows the `PRODUCT_UX_AUDIT.md` scale.

**Environment:** local backend only. `frontend/.env` targets production, so run
`VITE_API_BASE_URL= VITE_BACKEND_ORIGIN=http://localhost:8080 npm run dev`. Both variables are non-local in `.env`, and the
same prefix applies to builds and e2e. The capture stack uses 8180 (`tools/README.md`). Accounts: ADMIN (fixture data), USER (fresh) and
a **new** account (no data).
**Widths:** 320, 360, 390, 768, 900, 1024, 1040, 1280, 1366, 1440. **Zoom:** 200% and 400% at 1280.
**Themes:** light, dark, system. **Preferences:** high contrast, reduced motion.

## 1. Gates
- [ ] `npm run lint` PASS
- [ ] `npm test`: all PASS; count ≥ baseline 437 minus documented removals plus new tests. Security assertion count per file is not lower than baseline
- [ ] `npm run build` PASS; no chunk > 500 kB
- [ ] Backend gate (if Phase 0 items shipped) PASS
- [ ] `npm run test:e2e` against a local backend PASS
- [ ] No hex colour, px font-size or z-index literal outside `styles/tokens.css` (grep)
- [ ] No `overflow-x: hidden` on `html` or `body`

## 2. Tokens and themes
- [ ] Automated token contrast test passes: text ≥ 4.5, field border, focus and chart ≥ 3 (DESIGN_SYSTEM §1), light and dark
- [ ] Theme: no flash on reload; matches the server preference after login; `system` follows the OS live; logout clears `data-theme`/density/motion/contrast and the theme cache (sessionIsolation tests stay green)
- [ ] The profile-menu theme control shows the actual current theme (`aria-pressed`)
- [ ] Light theme has no dark hero; dark charts have no invisible series
- [ ] Font gate recorded: ₹ U+20B9, `tnum`, `lnum` present; fonts load from `self` only (no CSP violations in console)
- [ ] No text below 12 px (computed-style scan)

## 3. Shell and navigation
- [ ] Primary nav visible at **every** width, including 769–1040 px and 200% zoom
- [ ] Header order: logo · Dashboard, Budget, Transactions, Credit Cards, Investments, More · Add Income / Expense · avatar
- [ ] One nav DOM (a single `nav[aria-label=Primary]`); identical labels at every width; page `h1` and `document.title` match
- [ ] `aria-current="page"` correct for all routes, aliases and tabs (including bills, goals, accounts → More)
- [ ] Review badge on Transactions at every width; hidden at 0; accessible name includes the count; absent without `transactions.review`
- [ ] More: groups Money / Plan / Analyse; Credit Cards and Investments plus Theme only below 768; disclosure semantics (`aria-expanded`, no `role=menu`)
- [ ] Profile: avatar, name, email, role; Profile, Account settings, Household settings (admin), Theme, Sign out
- [ ] Sign out reachable at 320 px and 400% zoom
- [ ] Below 768: More and Profile are modal sheets (focus trapped, background `inert`, Escape and Close return focus)
- [ ] Bottom bar never covers the focused control (tab through the ledger and settings at 390); `scroll-padding-bottom` set
- [ ] Assistant launcher only at ≥ 1360 and only for admin; it never overlaps content; below 1360 the chat panel still opens from "Ask why"; Assistant is in More at every width for admin
- [ ] With a More or Profile sheet open at 390, nothing (Add button, bottom bar) covers the sheet; the Theme control is fully visible and operable
- [ ] Skip link is the first tab stop; route change announces and focuses `h1`
- [ ] Touch targets ≥ 44 px below 768 (automated scan)

## 4. Dashboard
- [ ] 390 px: safe-to-spend (or its setup step) and the first payment row are visible without scrolling
- [ ] Safe-to-spend shows labelled rows: balances, each bill (max 3), card dues, total. No unlabelled bar
- [ ] Modes: BALANCE_BACKED, CASHFLOW_ESTIMATE (estimate note), UNCONFIGURED (setup step)
- [ ] `partialBalanceCoverage`: warning directly under the figure naming the accounts; the same on the net-worth card
- [ ] `deficit`/negative: `--negative` figure with the "exceeds your balances by ₹X" sentence
- [ ] The next payment appears exactly once on the page
- [ ] Mark paid, Skip, Reject and Confirm Match always confirm first; no Undo is offered (no reverse API)
- [ ] Needs attention: one list, a visible action per row, rows only when count > 0, "Nothing needs your attention" otherwise; the mailbox row is admin only
- [ ] Spending KPI: no % and no colour when comparing the current partial period with a full previous period
- [ ] All six periods work; Custom validates the range; the member filter applies; every widget has a correct scope chip, "Household-wide" where the API ignores the member
- [ ] Budgets at risk lists only ≥ 80% for the current month, sorted; "All n on track" otherwise
- [ ] Per-widget loading skeletons; force a 500 on one endpoint → only that widget shows Retry
- [ ] New account: setup checklist; no ₹0.00 wall; no non-zero figures the user didn't enter
- [ ] Without BD-6b no "as of" date is shown
- [ ] Payment rows merge bills and cards in due-date order (card due 22 Dec before bill due 24 Dec); card date from `dueDay`; the total is the server figure; falls back to one "Credit card dues" row when `dueDay` is missing
- [ ] Overdue bills (`daysUntilDue < 0`) sort first with an Overdue pill; overdue cards only with BD-5
- [ ] CASHFLOW_ESTIMATE: no client-computed amounts; server figure and explanation only
- [ ] Below 1024 px Needs attention comes directly after Safe-to-spend (DOM order = visual order)
- [ ] Below 768 px the period selector is one compact button opening a sheet with all six periods; nothing clipped

## 5. Transactions
- [ ] Signed, coloured amounts (+ inflow, − outflow), right-aligned, tabular
- [ ] Dates human-formatted; no ISO strings or raw enums anywhere (scan page text for `T\d\d:` and `[A-Z]+_[A-Z]+`)
- [ ] Search plus a Filters drawer with chips; date filter works (or shows the BD-3 inline error, never a fake empty list)
- [ ] Selection limited to visible rows; changing filters clears it; the bulk bar is visible (sticky) after selecting
- [ ] Row actions in a named overflow menu; Delete confirms with the object named
- [ ] Client-side sort (date, amount, merchant; `aria-sort`) and 50-row pages over the loaded rows; "Showing the latest 200" notice at the cap; no client-side totals
- [ ] Empty-new vs empty-filtered states are distinct; no empty flash while typing
- [ ] Review tab: badge count equals the queue count; StatusPill vocabulary

## 6. Budget, Bills, Goals, Credit Cards, Investments, Accounts
- [ ] Pages open on data, not on a create form; Add actions open drawers
- [ ] One budget colour rule (< 80 / 80–99 / ≥ 100) app-wide
- [ ] Liabilities and dues use one style everywhere (ink + Due pill; negative only when overdue)
- [ ] Archive is not styled as destructive; Delete only via confirm
- [ ] Update balance is reachable from Accounts & net worth and from the dashboard dialog
- [ ] Investments are labelled "at cost"; no performance deltas
- [ ] `?tab=` deep links and aliases (`/budget`, `/subscriptions`, `/goals`, `/credit-cards`, `/investments`) land on the right tab with the right nav state

- [ ] Budget page without BD-2: "Planning income" and "Unallocated surplus" are suppressed with the info alert

## 7. Insights, Assistant, Settings, Auth
- [ ] Insights uses the same PeriodSelector; trend has an axis and marks the partial month; scope labels on forecast and runway
- [ ] Assistant copy has no developer terms; the chat panel is a focus-managed drawer
- [ ] Settings opens on Profile; mobile section list is a sheet; Notifications has one Save; every `?section=` URL works; USER sees only personal sections
- [ ] Login/Register branded; primary button at full contrast; register → setup checklist

## 7a. Action parity (nothing the app can do today is lost)
Each action must exist after the redesign, work end to end, and keep its permission gating.
- [ ] Statement upload wizard (CSV/PDF, password-protected PDF, preview, row edit, discard, confirm and import)
- [ ] SMS paste, parse and **Reprocess raw messages**
- [ ] Gmail: connect, sync, disconnect, purge, PDF password vault, mailbox telemetry (admin)
- [ ] Credit card **Pay** and "Which card to use?" **lookup**
- [ ] Goal **Contribute**
- [ ] Bills: **Track as bill** from detected patterns, Mark paid, Skip, **Confirm Match**
- [ ] Budget **Copy previous month**
- [ ] Transaction **splits** (add, edit, remove rows)
- [ ] **Source evidence** in the Inspect drawer (raw message, statement line, attachment)
- [ ] Merchant **rules** (create, test regex, priority, history)
- [ ] **Bulk actions** (categorize, set type, confirm, delete) on visible selected rows
- [ ] Quick balance (dashboard dialog and Accounts "Update balance"), account archive, investments add/edit
- [ ] Review approve/reject and duplicate resolve
- [ ] Backup export, dry-run restore, diagnostics report (admin)

## 8. Forms and feedback
- [ ] Invalid submit: inline errors, `aria-invalid`, focus on the first invalid field (Quick Add, budgets, bills, goals, accounts, investments)
- [ ] Quick Add: five types available, Expense default; local date correct between 00:00 and 05:30 IST
- [ ] One toast region; errors assertive, success polite; auto-dismiss; not covered by the bottom bar
- [ ] Every dialog: focus in, trapped, inert background, Escape closes the top layer, focus returns

## 9. Roles and session
- [ ] USER: no Import, Assistant, Household settings, mailbox row, chat launcher; direct URLs → 403 `AccessNotice` with the shell intact
- [ ] Expired session → login with `next` and a toast; returns to the original page after sign-in
- [ ] 15 admin APIs as USER still return 403 (regression of QA RBAC PASS)

## 10. Content stress
- [ ] Long merchant and account names (60 chars) truncate in tables with the full text available; wrap ≤ 2 lines in cards
- [ ] Crore amounts (₹12,34,56,789.00) fit KPI, safe-to-spend, table and bottom-bar contexts at 320 px without wrapping mid-number
- [ ] 7+ categories: top 5 + Other; legend colours unique
- [ ] Zero, one and many items for every list

## 11. Accessibility sweep (WCAG 2.2 AA)
- [ ] axe: zero serious or critical issues on every page, both themes
- [ ] Keyboard-only run of: add transaction, filter ledger, mark bill paid, change theme, sign out
- [ ] Screen reader smoke test (NVDA or VoiceOver): nav, badge, dialogs, toasts, tables
- [ ] Forced-colors mode: focus ring and current page still visible
- [ ] Text spacing override (1.4.12) causes no clipping
