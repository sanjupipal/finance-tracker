# Implementation Plan — UI/UX redesign (Direction A)

Owner: UI/UX Design Lead with `lead-engineer` (sequencing). Status: **PLAN, awaiting user approval. Nothing is
implemented.**
Phases 1–3 (audit, strategy, specification) are complete: `PRODUCT_UX_AUDIT.md`, `DESIGN_STRATEGY.md`,
`DESIGN_SYSTEM.md`, `COMPONENT_SPECIFICATION.md`, `QA_CHECKLIST.md`, `mockups/direction-a.html`.

## Ground rules (every phase)

* **Environment:** **both** URLs in `frontend/.env` (`VITE_API_BASE_URL`, `VITE_BACKEND_ORIGIN`) are non-local
  (production). Every local dev run, **build** used for testing, Playwright run and capture must override both:
  `VITE_API_BASE_URL= VITE_BACKEND_ORIGIN=http://localhost:8080 npm run dev` (same prefix for `npm run build` and
  `npm run test:e2e`). The empty `VITE_API_BASE_URL` makes requests same-origin through the Vite proxy. For the
  capture stack use port 8180 (see `tools/README.md`). Never commit `.env*` changes, and never run tests with the
  default config.
* **Gate after every phase:** `cd frontend && npm run lint && npm test && npm run build` (baseline: lint PASS, 437/437,
  build PASS with a 702 kB warning). Backend phases: `cd Backend && ./gradlew clean test checkstyleMain checkstyleTest
  --offline --no-daemon` (needs Docker). Report each result as PASS, FAIL, BLOCKED or NOT TESTED.
* **Tests:** when the UI changes a selector or text, update the test **in the same change**. Role-gating assertions
  (USER cannot see or reach Import, Assistant, admin settings; 403 pages; 15 admin APIs → 403) are **rewritten
  against the new DOM, never deleted or loosened**. A reviewer checks the assertion count per security test file
  before and after.
* **File ownership:** one agent owns a file per phase. Parallel work only where the ownership table shows no overlap.
* Routes, `route-permissions.ts` policies, `?tab=` and `?section=` URLs, and `client.ts` usage are preserved.

---

## Phase 0 — Backend and data defects (SEPARATE TRACK, explicit user approval required per item)

These are outside the redesign. The UI ships **with or without** each one, as COMPONENT_SPECIFICATION D1–D5 specify.
Each fix has a JUnit regression test reproducing the defect first.

| ID | Fix | Agent | Files (owner) | Migration | Acceptance |
|---|---|---|---|---|---|
| BD-1 | Rewrite `InsightsService.queryCategoryTxIds` so DISTINCT and ORDER BY are valid in PostgreSQL (subquery or `ORDER BY` on a selected column) | backend-engineer | `InsightsService.java` + test | none | Overrun budget → `/dashboard/overview` and `/insights` return 200 (Testcontainers test) |
| BD-2 | Scope `ReferenceRepository.persons()` and every caller (`BudgetService` planning income) by `owner_user_id` / household of the caller | backend-engineer, then security-reviewer | `ReferenceRepository.java`, `BudgetService.java` + tests | none (V24 already has the column) | User B sees only B's persons and income; cross-user test fails before, passes after |
| BD-3 | Bind `fromDate`/`toDate` as typed `LocalDate`/`Timestamp` parameters in the ledger search builder | backend-engineer | search query builder + test | none | `/transactions?from=…&to=…` → 200 with correct rows |
| BD-4 | Seed-data cleanup: **new** `V27__remove_unused_seed_data.sql`. Delete V2 seed accounts, persons and goal **only if unreferenced and unmodified**: no transactions, bills, budgets, cards or contributions reference them, and the values still equal the seed values. Anything in use is kept, and a log lists what was kept. `V2` is never edited. On fresh installs V2 still runs, then V27 removes the still-untouched rows. | database-engineer → backend-engineer | `V27__…sql` + migration test | **V27 (new)** | On a DB where the seed rows are used: zero rows deleted. On a DB where they're unused: removed. `ddl-auto=validate` passes |
| BD-5 | Safe-to-spend: don't roll an unpaid past-due card or bill into next month. Include overdue amounts and expose an `overdue` flag/date | backend-engineer + finance-domain-rules | `SafeToSpendCalculator.java`, DTO + tests | none | Missed due date → safe-to-spend decreases and the row is flagged overdue |
| BD-6b *(optional)* | **Expose** the existing `accounts.balance_updated_at` (V12, `Account.balanceUpdatedAt`) in the account and safe-to-spend DTOs | backend-engineer | account DTO, `DtoMapper` + test | **none** (column exists) | Field present; the UI shows "as of" |
| BD-8 *(optional)* | Add `upcomingCardDues[]` (card, due date, amount) to the dashboard overview | backend-engineer | `DashboardService`, DTO | none | Per-card rows appear on the dashboard |
| BD-10 *(optional)* | Server pagination, sort and filtered totals for the ledger | backend-engineer | transaction search + DTO | none | `page`/`size` honoured; total count returned |
| BD-11/12 | Same-elapsed-days spend comparison; numeric-overflow 400; restrict `POST /settings/person` | backend-engineer, security-reviewer | as found | none | 400 instead of 500; USER gets 403 |

**BD-1 is a hard prerequisite of Phase 6 (Dashboard).** If the user declines it, Phase 6 is BLOCKED. Without the fix
an overrun budget still returns 500 for the whole overview, so per-widget isolation can't help.
Dependencies: BD-1 and BD-3 have no deps. BD-2 needs a security-reviewer sign-off. BD-4 needs the user's decision
about existing data. The optional items change API contracts, so `solution-architect` updates the DTO contract first.
Tests: the full backend gate above, plus the frontend gate if DTO types change.

---

## Phase 4 — Design system implementation

* **Agent:** frontend-engineer. Review: ui-ux-design-lead (visual), frontend-technical-lead (API), qa-engineer (a11y).
* **Owns:**
  * `src/styles/{index,tokens,fonts,base,utilities}.css` and `src/styles/components/*.css`
  * `public/fonts/*`, `public/theme-init.js`, `index.html` (script tag only)
  * `src/context/UserPreferencesContext.tsx`, `src/context/AssistantContext.tsx` (theme removal)
  * **`src/components/layout/Navigation.tsx` line 16 only** (`toggleTheme` consumer → preference update; the
    restyle is Phase 5)
  * `src/components/ui/*` (new), `src/components/common/{ui,FormInput}.tsx` (become re-exports)
  * `src/hooks/useModalFocus.ts`, `src/lib/format/{amount,date,localDate}.ts`, `src/services/queryKeys.ts`
* **Deliverables:**
  * Tokens (DESIGN_SYSTEM §1–5) in `@layer` order, the reduced-motion rule and self-hosted fonts.
  * One theme owner (`light|dark|system`) with no flash. **The logout reset is kept**: `data-*` attributes and the
    cache are cleared.
  * Primitives from COMPONENT_SPECIFICATION B2–B4, C1–C10, E1–E5 and F1–F2, plus icons, a local Zod resolver,
    `invalidateLedgerWrites()` and `localDateISO()`.
  * `useToast()` keeps its current local behaviour when no `ToastRegion` is mounted (spec E2).
* **Gate (blocking):** the ₹ glyph check (U+20B9, `tnum`, `lnum`) on both fonts, recorded in
  `docs/ui-ux/qa/font-gate.md`.
* **Dependencies:** user approval of this plan. Can run alongside Phase 0.
* **Acceptance:**
  * The token contrast unit test passes for every pair in DESIGN_SYSTEM §1.
  * Primitive tests cover keyboard, focus trap and return, ARIA and every state.
  * `Amount` covers crore grouping, U+2212, "+" inflow and paise rules. `DateText` covers the IST-midnight case.
  * Existing pages compile and render unchanged through the re-exports.
  * `tests/settings/sessionIsolation.test.tsx` (lines 126, 209–235) passes **unmodified**.
* **Tests to update:**
  * Tests that call `toggleTheme` through `AssistantContext`.
  * `tests/security/components.test.tsx` only where the ConfirmDialog/Drawer markup changes.
  * Helpers relying on `label.parentElement > input` (`helpers.tsx:432`), `.toast`, `span.field-error`. Keep the
    classes or update the helpers in the same commit.
* **Test results (2026-12-18, frontend-engineer):**
  * `npm run lint` PASS. `npm test` PASS, 531/531 (29 files): the 437 baseline tests unmodified, including
    `sessionIsolation.test.tsx`, plus 94 in `tests/ui/`. `npm run build` with the local overrides PASS, one 707 kB
    chunk warning (baseline 702 kB; code splitting is Phase 5).
  * Token contrast PASS (both themes). Font gate: rupee and `tnum` PASS on both faces; `lnum` absent from Inter at
    source (figures are lining by default), see `qa/font-gate.md`.
  * Built app under the nginx CSP with a mock API in Chrome: PASS for fonts, pre-paint theme and no console errors.
    Reviews (ui-ux-design-lead, frontend-technical-lead, qa-engineer a11y) and a run against the real backend:
    NOT TESTED.
  * Deviations: dialogs render in place (no portal) and inert each sibling up to `body`; `index.html` also has the
    Inter preload; `src/hooks.ts` changed for the `useToast` fallback; `tokens.css` keeps marked legacy aliases.
  * Left for later phases: the header overflow at 390 px (present before this phase, Phase 5); 11 px settings group
    labels and hard-coded chart colours in TSX (Phases 6-7); primitives are not yet used by any page.


## Phase 5 — Application shell and navigation

* **Agent:** frontend-engineer (single owner). Review: security-reviewer (role gating), code-reviewer,
  ui-ux-design-lead.
* **Owns:**
  * `src/components/layout/{AppShell,Navigation,AccessNotice}.tsx` (Navigation split into `AppHeader`, `PrimaryNav`,
    `MoreDisclosure`, `ProfileDisclosure`)
  * `src/components/common/{QuickAddDrawer,FloatingChat}.tsx`
  * `src/styles/layout.css`; `src/styles/base.css` (**removal of `overflow-x:hidden` on html/body, plus
    `scroll-padding`**)
  * `src/security/route-permissions.ts` (`NAV_ITEMS` labels and groups plus the new `matchNav` only; policies
    unchanged)
  * `src/app/router.tsx` (lazy routes, error boundary; paths unchanged)
  * Tests: `tests/security/{navigation,session,helpers}`, `tests/settings/visibility.test.tsx`, `e2e/helpers.ts`,
    `e2e/rbac.e2e.ts`, `e2e/auth.e2e.ts`
* **Deliverables:** COMPONENT_SPECIFICATION A1–A8:
  * One nav DOM, with a nav at every width including 769–1040 px.
  * Profile menu; More groups (Money / Plan / Analyse); review badge at every width.
  * "Add Income / Expense".
  * Launcher only at ≥ 1360 px; the chat panel still opens from "Ask why" below that.
  * Sheets layered above Add.
  * Skip link, route announcer, document titles.
* **Dependencies:** Phase 4.
* **Acceptance:**
  * 320–1440 px and 200%/400% zoom: no horizontal scroll, and every destination is ≤ 2 activations away.
  * `matchNav` has unit tests for every route, alias and tab.
  * USER sees no Import, Assistant, Household settings or mailbox items.
  * The bulk-action bar sticks (QA Q3) once overflow is removed.
* **Tests to update (selectors change; role assertions stay with the same count):**
  * `navigation.test.tsx`: nav labels.
  * `session.test.tsx` and `tests/settings/{sessionIsolation,activityAndSessions,passwordChange,errorHandling}`: Sign
    out via `openAccountMenu()`.
  * `routes.test.tsx`, `apiProtection.test.tsx`: Ask AI → More → Assistant.
  * `wizard.e2e.test.tsx`, `e2e/modules.e2e.ts`: the Add accessible name.
  * `e2e/helpers.ts`: the signed-in probe.
  * `e2e/rbac.e2e.ts:13-17` is corrected to current policy, with security-reviewer sign-off.
  * Update the `docs/ui-ux/tools/capture.mjs` selectors.
* **Test results (2026-12-18, frontend-engineer):**
  * `npm run lint` PASS. `npm test` PASS, 581/581 (32 files; baseline 531). `npm run build` with
    `VITE_BACKEND_ORIGIN=http://localhost:8180` PASS, largest chunk 398 kB, no size warning (baseline 707 kB).
  * `expect(` count in `tests/security`, `tests/settings` and `wizard.e2e`: 806 before, 812 after; no file lost any
    (navigation 43 → 48, visibility 25 → 26). `e2e/`: 78 → 81 (rbac 22 → 25).
  * Built app in Chrome with a fully mocked API, ADMIN and USER, 320, 360, 390, 640x400, 767, 768, 900, 1024, 1040,
    1100, 1279, 1280, 1360, 1440 and 320x256 (400% zoom): PASS for no horizontal scroll, no header clipping or
    overlap, navigation at every width, bulk bar sticks, tab order. Insights, planning and wealth had empty fixtures,
    so their overflow with real rows is NOT TESTED.
  * Playwright e2e: NOT TESTED (type-check and `--list` only; needs a live stack). `capture.mjs`: syntax check only.
    Real backend, screen reader and browser zoom: NOT TESTED. Reviews (security-reviewer incl. the `rbac.e2e.ts`
    policy correction, code-reviewer, ui-ux-design-lead): pending.
  * Deviations: "Add" short label only at 1024-1279 (the mockup also shortens at 768-1023); the brand subtitle is
    in the DOM only from 1280; `NAV_ITEMS` has a `requirement` for Household settings because `/settings` itself is
    open to every role; tests read alerts through `alerts()`, which skips the toast region's empty live region. Also
    edited outside the Owns list: `AssistantContext` (`openQuickAdd`), `tokens`, `toast`, `chat` and `legacy-*` CSS
    (overflow fixes), `ui-ux/tools`.
  * Left for Phases 6-7: the dashboard and ledger "+ Add Transaction" duplicates; page `h1` texts that differ from the
    navigation labels; the tall bulk bar on phones.


## Phase 6 — Dashboard

* **Agent:** frontend-engineer. Review: ui-ux-design-lead, finance-domain-rules review, code-reviewer.
* **Owns:**
  * `src/features/dashboard/*` (split into widget files)
  * `src/features/insights/InsightsPage.tsx` (**trend moves here in this phase**)
  * `src/services/api/dashboard.ts` (types and query keys)
  * `src/styles/features/{dashboard,insights}.css`
  * Tests: `tests/security/{session,routes,navigation}.test.tsx` **dashboard markers only** ("Financial Overview",
    "Action Needed", period labels used as page-loaded probes)
* **Deliverables:** COMPONENT_SPECIFICATION D0–D6 and `mockups/direction-a.html`:
  * Safe-to-spend in all 3 modes, with partial, deficit and labelled rows. Bills and cards are merged by due date
    (card date from `dueDay`), the server total is used, and the CASHFLOW_ESTIMATE state computes no client amount.
  * Mark paid and Pay **always confirm, with no Undo**; Confirm Match is kept.
  * QuickBalanceDialog; Needs attention placed directly after Safe-to-spend below 1024 px; MetricCards with no
    part-vs-full delta.
  * BudgetsAtRisk (≥ 80%, current month); BarList; NetWorth with partial warning; Recent (5 rows); SetupChecklist;
    per-widget loading and errors.
  * TrendChart (spec C5a) on Insights, with legend and partial month.
* **Dependencies:** Phase 5, **and BD-1 merged** (Phase 0). Runs in parallel with Phase 7 (no shared files).
* **Behaviour with and without Phase 0** (each tested with mocked responses):

  | Item | Without | With |
  |---|---|---|
  | BD-2/BD-4 | Fresh account may show seeded or other users' planning data on Budget: suppressed (spec F3) | Shown, labelled |
  | BD-5 | Overdue bills shown (`daysUntilDue < 0`); cards never overdue | Overdue cards too |
  | BD-6b | No "as of" date | "Balances as of …"; stale after 7 days |
  | BD-8 | Card rows from `getCreditCards().dueDay` | Server card-due rows |
  | BD-11 | "Nov total ₹X", neutral | "vs same days in Nov" % |

* **Acceptance:**
  * At 390 px, safe-to-spend (or its setup step) and the first payment row are visible without scrolling.
  * A fresh account shows no figure it didn't enter.
  * The QA_CHECKLIST §4 items pass.
  * Role assertions in the touched security tests keep their count.
* **Test results (2026-12-18, frontend-engineer):**
  * `npm run lint` PASS. `npm test` PASS, 597/597 (33 files; baseline 581, plus 16 in `tests/ui/dashboard.test.tsx`).
    `npm run build` with `VITE_BACKEND_ORIGIN=http://localhost:8180` PASS, largest chunk 400 kB, no size warning.
  * `expect(` count in `tests/security`, `tests/settings` and `wizard.e2e`: 812 before, 812 after (`session` 59,
    `routes` 47, `navigation` 48, `apiProtection` 45). The `navigation` dashboard role assertions are rewritten
    against the new DOM with the same count; `apiProtection` changed its page marker only (not in the Owns list).
  * Built app in Chrome with a fully mocked API: no horizontal scroll or console errors other than the forced 500
    at 320, 360, 390, 768, 1024, 1280 and 1440; first payment row ends at 652 px at 390x844; new-account, USER,
    budgets-500, overdue (crore, long name), dark, Insights and the balances dialog rendered. 200%/400% zoom,
    screen reader, Playwright e2e and the real backend: NOT TESTED.
  * Reviews (ui-ux-design-lead, finance-domain-rules, code-reviewer): pending.
  * Backend state used: BD-1 and BD-5 fixed, so overdue bills **and cards** show from `safeToSpend.overdueItems`.
    Without BD-6b no "as of" date; without BD-8 card rows come from `getCreditCards()`.
  * Deviations: card rows use `minDue` ("Card minimum due") when there is no statement balance, and are limited to
    the safe-to-spend window, both as the server counts them; with a member selected, one server "Credit card dues"
    row replaces them. Pay opens a new dashboard dialog (the Credit Cards one is not exported). "Ask why" replaces
    the header "Ask AI"; the dashboard "+ Add Transaction", goals and accounts cards are gone (spec D0). The
    checklist stores an active/dismissed flag per user in `localStorage`. `BarList` rows gained ledger links. Also
    edited outside the Owns list: `types/domain.ts`, `components/ui/BarList.tsx`, `styles/index.css`.
  * Left open: the `md`+ period row is 32 px high (Phase 8); `capture.mjs` page selectors not updated (Phase 9);
    the Insights "Period Spend" card still shows a part-vs-full difference in rupees.

## Phase 7 — Remaining module redesign

* **Agents** (frontend-engineer ×3, in parallel, disjoint ownership):
  * **T:** `src/features/transactions/*` (Ledger, Review, Sources, StatementWizard, GmailTelemetryCard).
  * **W:** `src/features/wealth/*` and `src/features/planning/*`.
  * **S:** `src/features/{settings,assistant,auth}/*`.
  * Each owns its `src/styles/features/*.css`.
* **Deliverables:**
  * **Ledger:** DataTable with **client-side sort and 50-row pages over the loaded rows (API cap 200, notice at the
    cap; BD-10 optional)**, FilterBar drawer, signed amounts, row-action menu, visible-row selection (Q2), no empty
    flash (Q8).
  * **Import & mailbox (T):**
    * StatementWizard restyled on Dialog (focus, Escape) with preview, row edit, discard confirm and resume notice.
    * PDF password modal on Dialog; SMS paste with Reprocess raw messages.
    * Gmail connect/sync/disconnect/purge, the vault, and telemetry under an "Advanced" disclosure (admin).
    * Demo mailbox hidden outside development.
    * Source evidence in the Inspect drawer.
  * **Planning/Wealth (W):**
    * Create forms move into drawers; one budget colour rule.
    * "Quick Balance" becomes **"Update balance"**.
    * Card Pay and the "Which card" lookup; goal Contribute; Track as bill; Copy previous month.
    * Bills Mark paid / Skip / Confirm Match always confirm (no Undo).
    * **Budget without BD-2: suppress planning income and unallocated surplus (spec F3).**
  * **Settings/Assistant/Auth (S):**
    * Settings opens on Profile; attention-only status; one Save in Notifications; mobile section sheet; rules
      (create, test, priority, history).
    * Assistant copy cleaned.
    * Auth restyled; register leads to the checklist.
  * **Action parity:** every item in QA_CHECKLIST §7a passes before the phase closes.
* **Dependencies:** Phase 5 (and Phase 4 primitives). Parallel with Phase 6.
* **Acceptance:**
  * QA_CHECKLIST §5–7a pass.
  * No solid red buttons outside ConfirmDialog.
  * All `?tab=` and `?section=` deep links work.
* **Tests to update:**
  * `tests/ledger_select_all.test.tsx`: visible-only selection, a documented behaviour change.
  * `tests/security/components.test.tsx:253-280` (owned by **W**): "Quick Balance" → "Update balance". The admin and
    USER visibility assertions keep the same count.
  * `tests/settings/*`: notifications single Save; sidebar `aria-current`.
  * `tests/auth.test.tsx`, `e2e/auth.e2e.ts`, `tests/vault_gmail.test.tsx`, `tests/wizard.e2e.test.tsx` (owned by **T**).
* **Test results:** _(empty until run)_

## Phase 8 — Responsive and accessibility improvements

* **Agent:** frontend-engineer, with qa-engineer (testing) and ui-ux-design-lead (review).
* **Owns:** fixes only, in the files of the earlier phases. Each fix goes to that file's original owner, one at a time.
* **Deliverables:**
  * Sweep at 320/360/390/768/900/1024/1040/1280/1366/1440 and at 200%/400% zoom.
  * Text-spacing override, forced-colors mode, `scroll-padding` checks, 44 px targets, text ≥ 12 px.
  * Long-name and crore-amount stress fixtures.
  * axe scan (dev dependency, only with approval; otherwise the Playwright accessibility snapshot).
  * Screen-reader smoke test.
* **Dependencies:** Phases 5–7.
* **Acceptance:** QA_CHECKLIST §3, §10 and §11 have no open Critical or High.
* **Test results (2026-12-18/19, frontend-engineer; throwaway backend 8180 + Vite 5199):**
  * Gates: `npm run lint` PASS. `npm test` PASS 626/626 (36 files; was 616). `npm run build` PASS, largest chunk
    406 kB. `npx playwright test` PASS 14/14. No hex, px font-size or z-index literal outside `tokens.css`.
  * Layout sweep (Chrome, admin and user, light and dark; 1440, 1366, 1280, 1040, 1024, 900, 768, 720, 640, 390, 360,
    320; 720/640 stand in for 200% zoom): PASS. No horizontal scroll, no text below 12 px, no text contrast failure,
    no control under 44 px below 768. From 768, controls are 40 px; desktop table actions stay 32 px.
  * 400% (320x256), tab order and focus not obscured: PASS.
  * Keyboard: skip link, route focus, and focus trap and return for Quick Add, Pay, Mark paid, balances, Ask why,
    filters, period, custom range, More, profile, settings sections, row menu and delete confirm: PASS.
  * Long names and crore amounts (responses rewritten in the browser) and text spacing: PASS at 320 to 1440.
  * Forced colours: current page, selection and bars visible: PASS (screenshot check).
  * axe: NOT TESTED (dependency not approved; a scripted DOM probe was used). Screen reader: NOT TESTED. Physical
    browser zoom: NOT TESTED (viewport equivalents only). Design-lead and QA review: pending.
  * Integration items closed: household settings link targets `?section=household`; Transactions `h1` and title
    follow the tab; the RBAC e2e check looks for a tab (shown to fail when the tab is exposed); dashboard two-column
    stacks from 1024 px and "Ask why" as a link; 40 px period buttons; one shared `CardPaymentDialog`; Insights does
    not compare a partial period.
  * Also fixed: direct load of `/assistant` returned 404 in the dev server; custom-range focus lost on phones;
    hidden chart table widened the page at 320; raw insight kinds; `2026-12` period label.
  * Deviations: from 1024 px the dashboard renders two column wrappers instead of grid areas (spec D0), so the focus
    order runs down each column. Spec A5 still lists Household settings as `/settings`.
  * Open (Low): a USER on `/assistant` gets the title "Assistant" over the 403 heading; `.env` variable names appear
    on the admin security page; Insights page copy still reads like developer text.



## Phase 9 — Visual regression and functional testing

* **Agent:** qa-engineer. Review: ui-ux-design-lead (visual sign-off).
* **Owns:** `docs/ui-ux/tools/*`, `docs/ui-ux/screenshots/after/`, `frontend/e2e/*` (new specs only).
* **Deliverables:**
  * The capture harness in `docs/ui-ux/tools/` is reused (throwaway stack on 8180/5199, with the env overrides
    above).
  * After-captures go in `screenshots/after/` with the same names as `before/`, for admin, user and new account, in
    both themes.
  * A before/after comparison sheet.
  * Full Vitest and Playwright runs against the local stack.
  * Functional run of every QA_CHECKLIST §7a action.
  * State runs (`?state`-equivalent fixtures: new account, widget 500, 403, session expiry).
* **Dependencies:** Phase 8 (and any approved Phase 0 items deployed to the capture stack).
* **Acceptance:** all gates PASS. Every before-defect in PRODUCT_UX_AUDIT Part 2 is either verified fixed or listed
  with a reason.
* **Test results (2026-12-19, qa-engineer; throwaway backend 8180 + Vite 5199; detail in `QA_RESULTS.md`):**
  * **Overall: FAIL** (gates pass; open defects below).
  * Gates: `npm run lint` PASS. `npm test` PASS 626/626 (36 files). `npm run build` PASS, largest chunk 406 kB.
    Backend `clean test checkstyleMain checkstyleTest` PASS 253/253. `npm run test:e2e` PASS 14/14.
  * Functional: 136 PASS, 2 FAIL of 138 (demo Gmail "Retry failed" 422; backup export omits modules).
  * Open: High, backup export omits much of the data and restore writes only transactions (older than this phase).
    Medium, axe serious `label-content-name-mismatch`; Settings tables off screen at 390. 15 Low or Low/Medium items.
  * After-captures: 145 files in `screenshots/after/`, 123 paired with `before/`.
  * BLOCKED: real Gmail OAuth, sync and retry. NOT TESTED: screen reader, native iOS picker, CSP, design-lead visual
    sign-off.

## Phase 10 — Final production-readiness audit

* **Agents:** release-manager (lead), security-reviewer, code-reviewer, qa-lead.
* **Deliverables:**
  * **No-hex / no-literal check** (colours, px font sizes, z-index outside `tokens.css`) enforced by a lint rule or
    a CI grep.
  * Bundle: no chunk > 500 kB; production source maps off or private.
  * CSP verified (fonts from `self`, theme script external).
  * Security review of the shell and role gating.
  * DoD check, release report in `.claude/reports/releases/`, memory and changelog updates.
* **Dependencies:** Phase 9.
* **Acceptance:** frontend gate PASS; backend gate PASS if Phase 0 shipped; no open Critical or High; the user signs
  off the before/after comparison.
* **Test results (2026-12-19): acceptance NOT met.** Gates PASS (backend 254, Vitest 636/636, lint, build);
  literal checks and bundle size PASS; source maps turned off; CSP in a browser NOT TESTED. Open Critical
  (default admin password in the public repository) and High (restore covers transactions only). Owner sign-off
  pending. The orchestrator ran the release checks; no separate release-manager or qa-lead pass.
  Report: `.claude/reports/releases/ui-redesign-2026-12-19.md`.

## Ownership and parallelism summary

| Phase | Parallel with | Exclusive files |
|---|---|---|
| 0 | 4, 5 (backend only) | `Backend/**` per item |
| 4 | 0 | styles (except layout), fonts, theme contexts, `Navigation.tsx:16`, `components/ui`, format libs |
| 5 | 0 | layout, nav, base.css overflow, route-permissions `NAV_ITEMS`, router, shell tests |
| 6 | 7 | `features/dashboard`, `features/insights`, dashboard markers in security tests |
| 7 | 6 | T: `features/transactions` · W: `features/{planning,wealth}` + `components.test.tsx:253-280` · S: `features/{settings,assistant,auth}` |
| 8 | — | fixes routed to the original owner |
| 9 | — | `docs/ui-ux/tools`, `screenshots/after`, new e2e specs |
| 10 | — | lint/CI config, reports, memory |
