# Phase 9 — visual regression and functional testing results

Run by qa-engineer, 2026-12-19, on the throwaway stack only (`fnc-uiaudit` backend on 8180, Vite on 5199, made-up
fixtures, fresh data per functional section). Ports 3000, 8080 and 5432 were not used. No AI provider, Gmail or other
external service was configured. No application source under `frontend/src` or `Backend/src/main` was changed.

**Overall: FAIL.** The gates and almost all actions pass. One High data-loss defect (backup/restore) and two Medium
accessibility defects are open, and the Phase 9 acceptance ("all gates PASS") is met for builds and tests but not for
the accessibility and content lines below.

## 1. Gates

| Check | Result | Evidence |
|---|---|---|
| `npm run lint` | PASS | exit 0 |
| `npm test` | PASS | 36 files, 626/626 |
| `npm run build` | PASS | largest chunk 406.36 kB; source maps are still emitted |
| `./gradlew clean test checkstyleMain checkstyleTest --offline --no-daemon` | PASS | 253 tests, 0 failures, 0 skipped |
| `npm run test:e2e` (against 5199/8180) | PASS | 14/14 |
| Backend image current (V27, V28, `overdue` fields) | PASS | at test start the image was newer than all `src/main` files; 28 migrations applied; no rebuild |

Changed by someone else during this run, not tested as a deployment: `config/SecurityConfig.java` (adds CORS
preflight handling) was edited after the image was built, so the functional and e2e runs do not include it (the
backend gate ran after the edit). `frontend/Dockerfile` and `frontend/nginx.cloudrun.conf` changed later and are
NOT TESTED.

## 2. Defects

| # | Sev | Defect and reproduction | Where |
|---|---|---|---|
| D1 | High | **Backup and restore lose data.** Settings > Backup > Download backup with every box ticked: the file holds only `accounts, transactions, goals, budgets`. Splits, tags, investments, bills, credit cards, merchant rules, persons and categories are missing (the unfiltered API returns them all). The "Rules" and "Preferences" boxes match no key. Restore writes **only** `transactions`, so accounts, goals and budgets in the file are never restored; the preview and confirm text do not say so. The export gap is verified by API and UI; the restore scope is from source. Not introduced by this phase. | `frontend/src/features/settings/sections/BackupAndDiagnosticsSection.tsx:25`; `Backend/.../service/settings/BackupAndDiagnosticsService.java:78`; `Backend/.../service/ExportService.java:47-101` |
| D2 | Medium | axe serious `label-content-name-mismatch` (WCAG 2.5.3): the accessible name does not contain the visible text, so voice users cannot say it. Brand link, avatar button, dashboard "Mark paid" ("Mark Sample Internet, ₹999, as paid"). 196 occurrences. | `components/layout/AppHeader.tsx:40`; `components/layout/ProfileDisclosure.tsx:45`; `features/dashboard/SafeToSpendCard.tsx:239` |
| D3 | Medium | At 390 the Settings tables are not turned into cards: Revoke (sessions), Actions (rules) and account/card preference columns are off screen. axe serious `scrollable-region-focusable` on the sessions table. | Settings Security, Rules, Accounts & Cards |
| D4 | Low/Med | Dashboard 768-1440: the Income and Spending tiles fill about half the left column, leaving a blank area; their error text wraps word by word. See `after/admin-dashboard-1440-light.jpg`. | `styles/features/dashboard.css` |
| D5 | Low/Med | 360/390: the active Planning or Wealth tab is clipped and not scrolled into view ("Savings Goals", "Credit Cards"). | `components/ui/Tabs.tsx` |
| D6 | Low/Med | 00:00-05:30 IST the server counts from the UTC date: the dashboard and Insights are one day off ("in 6 days" for 5, "Day 18/31" on the 19th). No time zone is configured. Older than the redesign. | `docker-compose.yml`, `application.yml`, `LocalDate.now()` uses |
| D7 | Low | Chat drawer messages show the raw route enum (`TYPE_A · 2026-12`) in a 10 px inline style. | `components/common/FloatingChat.tsx:148-149` |
| D8 | Low | Demo mailbox: "Retry failed" returns 422 "Gmail credentials expired". | `Backend/.../service/MailboxService.java:239-243` |
| D9 | Low | Insights "Month-End Pace Forecast" and "Liquid Runway" have no scope label. | `features/insights/InsightsPage.tsx:147-156` |
| D10 | Low | Saving incomplete splits is offered, then fails with developer text (`setSplits.splits[1].categoryId: ...`). | `features/transactions/TransactionDrawer.tsx` (split tab) |
| D11 | Low | Raw enum in the Settings banner: "Gmail: DISCONNECTED". | `Backend/.../service/settings/SettingsOverviewService.java:120` |
| D12 | Low | Developer copy: "Deterministic pattern analysis ... runway metrics", "BudgetService targets", environment variable names. | `InsightsPage.tsx:119`; `AutomationAndPlanningSection.tsx:144`; `IntegrationsAndSecuritySection.tsx:229` |
| D13 | Low | Tab labels differ from the page heading ("Savings Goals"/"Goals", "Bills & Recurring"/"Bills & subscriptions"); "Ask AI" and "Assistant" name the same thing. | Planning, Wealth, Insights |
| D14 | Low | Phone ledger cards cut long merchant names to one line; the full name is only in a `title` tooltip, which touch cannot open. | `features/transactions/LedgerPanel.tsx:204` |
| D15 | Low | 390 account cards: "Archive" wraps alone onto its own line. | Accounts & net worth |
| D16 | Low | Diagnostics says "Schema version V20" with 28 migrations applied. | `BackupAndDiagnosticsService.java:30` |
| D17 | Low | `POST /api/v1/import/paste` accepts a wrong body with 200 and total 0. | `ApiController.java:201-206` |
| D18 | Low | axe moderate `page-has-heading-one`: the Insights error state drops the `h1`. | Insights |

### Outcomes of the frontend fix pass (2026-12-19)

The tables elsewhere in this file record the run before these fixes. Verified on the same throwaway stack (8180/5199)
in Chrome. FIXED = seen working in the browser; OPEN = not changed.

| # | Outcome | What changed and how it was checked |
|---|---|---|
| D1 | FIXED (copy and choices); restore scope OPEN | The export and restore cards, the preview and the confirmation say what is left out. The `Rules`/`Preferences` boxes that matched no key are gone, and the choices now ask for all 13 keys `ExportService` returns (the file lacked splits, tags, bills and the rest because the screen never asked for them). Downloaded the file, restored one deleted transaction. Restore still writes transactions only (backend). From source, not reproduced: a restored split transaction keeps `is_split` with no split lines. |
| D2 | FIXED | Brand link, avatar button and "Mark paid" names contain the visible text. axe with `label-content-name-mismatch` enabled: no violation in the sweep. |
| D3 | FIXED | Settings tables stack into one block per row when the card is under 768 px wide. No control off screen and no `.table-wrap` scrolling at 320 to 1440; the Chrome accessibility tree still has table, row and cell roles at 390. |
| D4 | FIXED | Income and Spending fill the column. |
| D5 | FIXED | The open tab is scrolled into view at 320, 360 and 390. |
| D6 | OPEN | Backend and deployment configuration. |
| D7 | FIXED | Route enum removed, month reads "Dec 2026", 12 px. The full-page Assistant badge uses the same formatter: NOT TESTED in the browser. |
| D8 | OPEN | Backend. |
| D9 | FIXED | "(Dec 2026, all members)". Source: both requests take only the current month and read the signed-in account's records. |
| D10 | FIXED | Save is disabled, with a message, until every split has a category and an amount. |
| D11 | FIXED | "Gmail: not connected"; the OAuth key status is also put in words. |
| D12 | FIXED | Developer copy and variable names replaced. Server error messages shown in toasts were not reviewed. |
| D13 | FIXED for tabs | Planning, Wealth and Transactions tabs use the heading words. The per-insight "Ask AI" action is kept (UX-08). |
| D14 | FIXED | Phone ledger names wrap to two lines. |
| D15 | FIXED | The three account actions share one row at 390. |
| D16, D17 | OPEN | Backend. |
| D18 | FIXED | Loading and error states keep the Insights `h1`. |
| D19 | FIXED | (Low, added) A refused screen's `document.title` was the page name, not the 403 heading. |

After the fixes: lint PASS, `npm test` 634/634 (37 files), build PASS, `test:e2e` 14/14. Backend gate NOT TESTED (no
backend change). The updated `tools/functional` scripts were NOT TESTED.

Harness note: `tools/seed.mjs` posts SMS with the wrong field name, so it imports no messages. It was left as is to
keep the fixtures the same as the `before/` set.

## 3. Functional runs (`tools/functional.mjs`)

| Section | Checks | Result |
|---|---|---|
| `transactions` | Quick Add, edit, splits, delete, filters, sort, bulk, review, evidence, duplicates | 28/28 PASS |
| `import` | SMS, CSV/PDF wizard, Gmail demo, vault, purge, iOS button | 23/24, 1 FAIL (D8) |
| `planning` | bills, budgets, goals | 16/16 PASS |
| `wealth` | cards, accounts, balances, investments | 14/14 PASS |
| `settings` | rules, household, profile, preferences, notifications, sessions, backup, assistant | 19/20, 1 FAIL (D1) |
| `access` | USER permissions, session expiry, keyboard, dialogs, 320 px, stress, forced colours | 15/15 PASS |
| `shell` | navigation, dashboard rules, forms, toasts, settings and insights structure | 15/15 PASS |
| `states` | overdue, partial coverage, deficit, 200-row cap, empty filter | 6/6 PASS |

Total: 136 PASS, 2 FAIL of 138.

Each check performs the action in the UI and verifies the response and, where state changes, the API state.

## 4. QA checklist

### §1 Gates

| Line | Result | Note |
|---|---|---|
| lint, build, backend gate, e2e | PASS | section 1 |
| `npm test` count ≥ baseline | PASS | 626 (baseline 437) |
| Security assertion count per file not lower than baseline | NOT TESTED | not compared |
| No hex, px font-size, z-index outside `tokens.css` | PASS | CSS grep; one inline `fontSize: '10px'` in TSX (D7) |
| No `overflow-x: hidden` on `html`/`body` | PASS | computed style `visible` on every page |

### §2 Tokens and themes

| Line | Result | Note |
|---|---|---|
| Token contrast test | PASS | `tests/ui/tokens.test.ts`; axe found no contrast violation |
| No flash, server preference, `system` follows OS, logout clears | PASS | `data-theme` set at DOMContentLoaded; density/motion/contrast clearing by unit test only |
| Theme control shows the choice (`aria-pressed`) | PASS | |
| No dark hero in light; no invisible dark series | PASS | visual |
| Font gate (₹, `tnum`, `lnum`); no CSP violations | NOT TESTED | the dev server sends no CSP; Phase 4 record in `qa/font-gate.md` |
| No text below 12 px | FAIL | D7 (page scan found none; it does not open the chat with messages) |
| High contrast and reduced motion preferences, visual | NOT TESTED | |

### §3 Shell and navigation

| Line | Result | Note |
|---|---|---|
| Primary nav at every width | PASS | 320 to 1440; phone bar shows Dashboard, Budget, Add, Transactions, More |
| Header order; one nav DOM | PASS | |
| `h1` and `document.title` match | PASS | 17 routes and aliases; tab labels differ (D13) |
| `aria-current` for routes, aliases, tabs | PASS | More-destinations mark the More button (`aria-current="true"`) |
| Review badge with count in the name | PASS | 390 and 1440; absent-without-permission case NOT TESTED |
| More groups, disclosure semantics; profile content | PASS | |
| Sign out at 320 and 400% | PASS | |
| Phone sheets: trap, `inert`, Escape, focus return | PASS | |
| Bottom bar never covers the focused control | PASS | ledger tabbed at 390; settings NOT TESTED |
| Assistant launcher ≥ 1360, admin only; "Ask why" below | PASS | |
| Nothing covers an open sheet at 390 | PASS | visual |
| Skip link first; route change focuses `h1` | PASS | screen reader announcement NOT TESTED |
| Touch targets ≥ 44 px below 768 | PASS | automated scan |

### §4 Dashboard

| Line | Result | Note |
|---|---|---|
| 390: safe-to-spend and first payment row above the fold | PASS | row bottom 540 of 780 |
| Labelled rows | PASS | more than 3 bills NOT TESTED |
| Modes BALANCE_BACKED, CASHFLOW_ESTIMATE, UNCONFIGURED | PASS | |
| `partialBalanceCoverage` warning | PASS | safe-to-spend card; net-worth card NOT TESTED |
| Deficit sentence | PASS | |
| Next payment once; overdue bills first | PASS | |
| Mark paid, Skip, Reject, Confirm Match confirm first | PASS | |
| Needs attention list; mailbox row admin only | PASS | the admin mailbox row itself NOT TESTED |
| Spending KPI has no % against a full period | PASS | |
| Six periods, Custom validation, member filter | PASS | scope chips checked visually only |
| Budgets at risk | PASS | one over-limit case; multi-row sort and "All on track" NOT TESTED |
| Widget 500 shows Retry only where fed | PASS | budgets: 2 widgets; cards: falls back to "Credit card dues"; overview 500: per-widget Retry |
| Per-widget loading skeletons | NOT TESTED | |
| New account: checklist, no ₹0.00 wall | PASS | |
| No "as of" date | PASS | visual |
| Payment rows merged by due date; fallback row | PASS | missing `dueDay` NOT TESTED |
| CASHFLOW_ESTIMATE shows the server figure | PASS | server sentence has ungrouped money (BD-11, not approved) |
| Below 1024 DOM order; below 768 period sheet | PASS | |

### §5 Transactions

| Line | Result | Note |
|---|---|---|
| Signed, coloured, right-aligned amounts | PASS | visual |
| No ISO dates or raw enums anywhere | FAIL | D7, D11, D12 |
| Search, Filters drawer, chips, date filter | PASS | |
| Visible-only selection; bulk bar visible | PASS | |
| Row menu; Delete names the object | PASS | |
| Sort, 50-row pages, 200 notice | PASS | |
| Empty-new vs empty-filtered | PASS | "no empty flash while typing" NOT TESTED |
| Review badge equals queue; pills | PASS | |

### §6 Budget, bills, goals, cards, investments, accounts

| Line | Result | Note |
|---|---|---|
| Pages open on data; Add opens a drawer | PASS | |
| One budget colour rule | NOT TESTED | 80-99% band not exercised |
| Liabilities one style | PASS | visual, dashboard and cards only |
| Archive not destructive; delete via confirm | PASS | |
| Update balance from Accounts and dashboard | PASS | |
| Investments "at cost" | PASS | |
| `?tab=` and alias deep links | PASS | |
| Budget page without BD-2 | NOT TESTED | not applicable: BD-2 shipped, so planning income is shown |

### §7 Insights, assistant, settings, auth

| Line | Result | Note |
|---|---|---|
| Insights selector, axis, partial month | PASS | |
| Scope labels on forecast and runway | FAIL | D9 |
| Assistant copy; drawer focus-managed | FAIL | drawer PASS; D7 shows a developer enum |
| Settings opens on Profile; sheet; one Save; all `?section=`; USER personal only | PASS | |
| Login/Register branded; register leads to checklist | PASS | visual, e2e and new-account run |

### §7a Action parity

| Action | Result | Note |
|---|---|---|
| Upload wizard: CSV, PDF, password PDF, preview, row edit, account override, discard, import | PASS | |
| SMS paste and Reprocess raw messages | PASS | reprocess had nothing to process (total 0) |
| Gmail demo: connect, sync, pause, resume, full resync, disconnect, purge | PASS | |
| Gmail demo: Retry failed | FAIL | D8 |
| Gmail: real OAuth connect, sync and retry | BLOCKED | needs Google credentials; unconfigured error shown correctly (422 toast) |
| PDF password vault and mailbox telemetry | PASS | |
| iOS file picker | NOT TESTED | native picker; a stubbed Capacitor plugin imports, and the no-plugin message shows |
| Card Pay and "Which card to use?" | PASS | |
| Goal Contribute | PASS | |
| Bills: Track as bill, Mark paid without match, Skip, Confirm Match | PASS | |
| Budget Copy previous month | PASS | |
| Splits add, edit, remove | PASS | D10 |
| Source evidence: raw message | PASS | statement line and attachment evidence NOT TESTED |
| Rules: create, test regex, priority, edit, pause, history, rollback, reapply, delete | PASS | |
| Bulk categorize, set type, confirm, delete | PASS | |
| Quick balance, account archive, investments add/edit/delete | PASS | |
| Review approve, reject, transfer, fix; duplicates merge, keep both, dismiss | PASS | |
| Backup export | FAIL | D1 |
| Restore dry run; restore of a deleted transaction | PASS | restores transactions only (D1) |
| Diagnostics report | PASS | no secrets in the file |

### §8 to §11

| Line | Result | Note |
|---|---|---|
| Inline errors, `aria-invalid`, focus first invalid | PASS | Quick Add, budgets, bills, goals, accounts, investments, cards |
| Quick Add five types; local date at 01:30 IST | PASS | |
| Toasts polite/assertive, auto-dismiss, clear of the bar | PASS | |
| Dialog focus, trap, inert, Escape, return | PASS | Quick Add, More, Profile, chat; other dialogs not trap-tested |
| USER sees no admin controls; 14 direct URLs refused | PASS | |
| Expired session returns to the page | PASS | |
| 15 admin APIs return 403 for USER | PASS | |
| 60-character names | FAIL | no overflow; D14 (checklist asks for up to 2 lines in cards) |
| Crore amounts at 320 | PASS | |
| 7+ categories "Other"; zero/one/many for every list | NOT TESTED | |
| axe: no serious or critical | FAIL | D2, D3 |
| Keyboard-only run | PASS | add, filter, mark bill paid, change theme, sign out |
| Screen reader smoke test | NOT TESTED | no NVDA or VoiceOver |
| Forced colours | PASS | |
| Text spacing and 200% zoom | PASS | no page overflow; clipping checked visually on sample shots |

## 5. Capture and page probes

`tools/capture.mjs`: 933 probe records and 224 axe runs; widths 1440 to 320.

| Check | Result |
|---|---|
| Horizontal overflow, unnamed controls, text < 12 px, small targets on captured pages | PASS |
| Console errors | PASS: only the expected guest 401 on `/api/v1/auth/me` and the deliberately mocked 500s |
| Failed requests | PASS: one `ERR_ABORTED` from the harness navigating away |
| CSP violations | NOT TESTED (no CSP on the dev server) |

## 6. PRODUCT_UX_AUDIT Part 2

| ID | Status | Note |
|---|---|---|
| UX-01, 02, 03, 04, 05 | Fixed | nav at all widths, no header overflow, dialog focus, dashboard hierarchy, new IA |
| UX-06 | Partly | D13 |
| UX-07 | Fixed | |
| UX-08 | Fixed | per-insight "Ask AI" remains by design |
| UX-09, 10, 11 | Fixed | one theme owner, light hero, contrast |
| UX-12 | Partly | signs, dates, format fixed; `.00` and ungrouped server sentences remain (BD-11) |
| UX-13, 14, 15, 16 | Fixed | |
| UX-17 | Partly | D7 inline size; reduced motion NOT TESTED |
| UX-18 | Fixed | |
| UX-19 | Partly | D2; names, `aria-current`, titles, tab arrow keys fixed |
| UX-20, 21, 22 | Fixed | ledger still has no day grouping |
| UX-23 | NOT TESTED | only visual spot checks |
| UX-24 | Fixed | 7+ slice case NOT TESTED |
| UX-25 | Partly | D7, D12 |
| UX-26 | Fixed | |
| UX-27 | Partly | split bundle; source maps still emitted (Phase 10) |
| UX-28 | NOT TESTED | cache staleness not exercised separately |
| UX-29, 30 | Fixed | |
| UX-31 | Partly | limit and minimum due present; no utilisation, available credit or goal on-track signal |
| UX-32 | Partly | the file input is still native-styled |
| UX-33 | Fixed | |
| UX-34 | NOT TESTED | |
| UX-35, 37, 38 | Fixed | |
| UX-36 | NOT TESTED | |

## 7. Before and after screenshots

Same file name in `screenshots/before/` and `screenshots/after/` is a pair. The committed after set is focused: every
module at 1440 and 390 in light, with a subset at 1366, 768, 360 and in dark. Unpaired `before/` files are dark shots
of pages outside that subset. New states (header, More, Profile, Quick Add, 403, budgets at risk) have no before shot
where the old shell lacked them. Visual sign-off by ui-ux-design-lead: NOT TESTED (pending).

| Page (file prefix) | Paired (before and after) | After only |
|---|---|---|
| `admin-assistant` | 1440 light, 390 light | - |
| `admin-dashboard` | 1440 light, 1366 light, 768 light, 390 light, 360 light, 1440 dark, 390 dark | - |
| `admin-header` | 1440, 768, 390 | 1440 dark, 768 dark, 390 dark |
| `admin-insights` | 1440 light, 390 light, 1440 dark, 390 dark | - |
| `admin-plan-bills` | 1440 light, 390 light | - |
| `admin-plan-budgets` | 1440 light, 390 light, 1440 dark, 390 dark | - |
| `admin-plan-goals` | 1440 light, 390 light | - |
| `admin-settings` | 1440 light, 1366 light, 768 light, 390 light, 360 light, 1440 dark, 390 dark | - |
| `admin-settings-accounts` | 1440 light, 390 light | - |
| `admin-settings-ai` | 1440 light, 390 light | - |
| `admin-settings-automation` | 1440 light, 390 light | - |
| `admin-settings-backup` | 1440 light, 390 light | - |
| `admin-settings-budgets` | 1440 light, 390 light | - |
| `admin-settings-diagnostics` | 1440 light, 390 light | - |
| `admin-settings-household` | 1440 light, 390 light | - |
| `admin-settings-integrations` | 1440 light, 390 light | - |
| `admin-settings-notifications` | 1440 light, 390 light | - |
| `admin-settings-preferences` | 1440 light, 390 light | - |
| `admin-settings-profile` | 1440 light, 390 light | - |
| `admin-settings-rules` | 1440 light, 390 light | - |
| `admin-settings-security` | 1440 light, 390 light | - |
| `admin-settings-security-events` | 1440 light, 390 light | - |
| `admin-settings-statement` | 1440 light, 390 light | - |
| `admin-state-budgets-at-risk` | - | 1440 |
| `admin-state-more` | 768, 390 | 1440, 1440 dark, 768 dark, 390 dark |
| `admin-state-profile` | - | 1440, 768, 390 |
| `admin-state-quickadd` | 1440, 768, 390 | - |
| `admin-tx-ledger` | 1440 light, 1366 light, 768 light, 390 light, 360 light, 1440 dark, 390 dark | - |
| `admin-tx-review` | 1440 light, 390 light | - |
| `admin-tx-sources` | 1440 light, 390 light | - |
| `admin-wealth-accounts` | 1440 light, 390 light | - |
| `admin-wealth-cards` | 1440 light, 1366 light, 768 light, 390 light, 360 light, 1440 dark, 390 dark | - |
| `admin-wealth-investments` | 1440 light, 390 light | - |
| `guest-login` | 1440 light, 390 light, 1440 dark, 390 dark | - |
| `guest-register` | 1440 light, 390 light, 1440 dark, 390 dark | - |
| `state-error-dashboard` | 390 light, 1440 dark | - |
| `state-error-insights` | 390 light, 1440 dark | - |
| `state-no-nav` | 900 | - |
| `user-dashboard` | 1440 light, 390 light, 1440 dark, 390 dark | - |
| `user-header` | 1440, 768, 390 | 1440 dark, 768 dark, 390 dark |
| `user-plan-budgets` | 1440 light, 390 light | - |
| `user-settings` | 1440 light, 390 light | - |
| `user-settings-rules` | 1440 light, 390 light | - |
| `user-state-403` | - | 1440 |
| `user-state-more` | 768, 390 | 1440, 1440 dark, 768 dark, 390 dark |
| `user-state-profile` | - | 1440, 768, 390 |
| `user-state-quickadd` | 1440, 768, 390 | - |
| `user-tx-ledger` | 1440 light, 390 light | - |
| `user-wealth-cards` | 1440 light, 390 light | - |

Totals: 145 after files, 123 paired. Light `before/` files without an after shot: 0.
