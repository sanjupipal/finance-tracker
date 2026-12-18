# Frontend architecture audit (Round 1)

Static reading of `frontend/`; nothing edited, built or tested (tests/build: NOT TESTED). Paths are relative to `frontend/src` unless they start with `tests/`, `e2e/` or `dist/`. Builds on `EVIDENCE.md`.

## Findings

| # | Sev | Finding | Evidence |
|---|---|---|---|
| 1 | Critical | **No primary navigation between 769 and 1040px.** `.desktop-nav` hides at 1040px; the bottom bar appears only at 768px. Affects tablet landscape and small windows. From CSS; no capture in that range. | `styles/components.css:1097-1100`, `1114`, `1151` |
| 2 | High | **Two theme writers fight.** Toggle writes `localStorage` only; server preference overwrites `data-theme` on load. Toggle label can then be wrong. Logout removes the attribute without re-syncing the toggle. `system` is unsupported by the toggle. No pre-paint theme, so flash. | `context/AssistantContext.tsx:26-41`; `context/UserPreferencesContext.tsx:27-31,47` |
| 3 | High | **Dates default to UTC.** Between 00:00 and 05:30 IST, new entries get yesterday's date; on the 1st, month views show the previous month. | `components/common/QuickAddDrawer.tsx:32`; `services/api/dashboard.ts:37`; `features/planning/BillsPanel.tsx:44`; `features/planning/BudgetsPanel.tsx:42` |
| 4 | High | **Field errors never render.** Forms call `safeParse` by hand, so `formState.errors` stays empty; Quick Add only toasts the first issue. | `QuickAddDrawer.tsx:65,78`; same `safeParse` pattern in Goals, Budgets, Investments panels |
| 5 | High | **Overlays are not accessible.** No focus trap or restore; More sheet has no `aria-modal` or focus move; wizard hand-rolls its own modal without Escape; fixed `confirm-title` id; confirm button is always `danger`, with no pending state. | `components/common/ui.tsx:178-262`; `components/layout/Navigation.tsx:165`; `features/transactions/StatementWizard.tsx:326` |
| 6 | High | **Primitive gaps.** No Menu/Dropdown, profile menu, Dialog base, DataTable, FilterBar, chart, Skeleton or toast host. `Button` drops `aria-*`, `title` and other native props, so it cannot be a menu trigger. | `ui.tsx:3-31`; zero `skeleton` matches |
| 7 | Medium | **Toasts are per component** (14 `<Toast>` mounts), share one fixed position, never auto-dismiss, and announce errors as `status`. | `hooks.ts:3-8`; `ui.tsx:74-91` |
| 8 | Medium | **One eager bundle:** 702 kB JS (193 kB gzip), 23 kB CSS in the existing `dist/`. No `lazy`, no error boundary: one render error blanks the app. Source maps ship to `dist/`. | `app/router.tsx:5-13`; `vite.config.ts` (`sourcemap: true`); `main.tsx` |
| 9 | Medium | **Tabs are incomplete/duplicated.** `role="tab"` without tabpanel or arrow keys; period selectors re-implement it (Insights without a label); `?tab=` parsing repeats in three pages. | `ui.tsx:150-176`; `DashboardPage.tsx:202`; `InsightsPage.tsx:114` |
| 10 | Medium | **Table/card markup is written twice** in nine feature files, so columns and actions can drift. Settings tables have no card view. | `LedgerPanel.tsx:368,427`; `BillsPanel.tsx:221,290`; `AccountsCardsSection.tsx:64,160` |
| 11 | Medium | **Cache keys are fragmented.** Accounts live under `accounts`, `settings-accounts` and `reference-data`; persons under two. Quick Add skips `reference-data`, `accounts`, `inbox-summary`; `runway`, `forecast`, `briefing` are never invalidated, so mounted views stay stale. No key factory. | `QuickAddDrawer.tsx:49-55`; `services/api/settings.ts:14`; `InsightsPage.tsx:71-78` |
| 12 | Medium | **CSS is one 1,392-line global file** with max-width patches at 1040/900/768/520. `chip-check`, `num`, `text-danger`, `text-success` are used but undefined. No spacing, type or z-index tokens (z from 40 to 120, literal). Density only affects cards and `.table`. | `styles/components.css:1096-1350`; `PreferencesSection.tsx:90`; `StatementWizard.tsx:288` |
| 13 | Medium | **Large page components** mix queries, mutations, forms and markup: Dashboard 692 lines, Ledger 653, CreditCards 483 (25 `useState` matches). Charts are inline divs/conic-gradient with literal colors; the donut's `aria-label` sits on a role-less div. | `DashboardPage.tsx:39,327-355` |
| 14 | Low | Nine legacy aliases render pages in place (two URLs per view); unknown paths silently redirect; no `@/` import alias; `pages/auth/*` re-exports look unused. Money totals are summed client-side in several panels, which should come from the backend. | `app/router.tsx:46-55,75`; `CreditCardsPanel.tsx:209`; `BudgetsPanel.tsx:111` |

API boundary is sound: no raw `fetch()` found in components.

## What tests depend on

Vitest (DOM text and classes):
- **Shell classes:** `.top-nav`; `.desktop-nav a` must equal `Overview, Transactions, Planning, Insights, Wealth`; `.nav-utilities a` must equal `Ask AI, Settings`; `.mobile-bottom-nav .mobile-tab` = `Overview, Ledger, Plan, More`; `.mobile-more-sheet .sheet-link` (`tests/security/navigation.test.tsx`, `session.test.tsx`, `settings/visibility.test.tsx`). **The new nav breaks these.**
- **Buttons:** `Sign out` (found or clicked without opening any menu), `+ Add Transaction`, `aria-label="Add transaction"`, `More`. **A closed profile menu breaks these.**
- **Structure:** `label.parentElement > input` (`helpers.tsx:432`), `.toast`, `.bulk-bar button`, `aside[aria-label="Settings sections"] button.active`, `label.chip-check`, `span.field-error`, `.settings-overview-card strong`, `[role="group"]`, `[role="dialog"]`, `tbody tr` counts.
- **Copy:** 80+ `hasText` calls, e.g. `Financial Overview`, `Action Needed`, `Search & Filter Ledger`, the three transaction tab labels.

Playwright: `Sign out` visibility is the signed-in probe (`e2e/helpers.ts`); link names `Transactions`, `Ask AI`, `Settings`; auth headings and field labels. `e2e/rbac.e2e.ts:13-17` expects no Settings for USER, contradicting current policy, so it looks already stale (not run).

## Recommended component/CSS strategy

1. **Stay on plain CSS, no UI library.** Split into `tokens`, `base`, `layout`, one file per primitive, then feature files, ordered with `@layer`. Keep global class names (tests use them). Add spacing, type, z-index and chart tokens; three documented breakpoints, mobile-first for new code. Self-host fonts in `public/`.
2. **Primitives in `components/ui/`,** keeping `common/ui.tsx` as a re-export during migration: `Button` (native props), `Menu`, `Dialog`/`Drawer` sharing one focus hook (avoid `showModal`, unsupported in jsdom), `Tabs`/`SegmentedControl`, `MetricCard`, `DataTable` (one column config, both layouts), `FilterBar`, `Skeleton`, `ToastProvider`, small SVG `BarChart`/`DonutChart`.
3. **One theme owner.** Server preference is truth, `localStorage` only a pre-paint cache (external script, per CSP); toggle calls `updatePreferences`; remove theme from `AssistantContext`.
4. **Navigation from `NAV_ITEMS` only.** `/budget`, `/credit-cards`, `/investments` already have policies, but active state ignores `?tab=` (`route-permissions.ts`), so "Budget" would stay lit on Bills/Goals. Make matching tab-aware or give them real pages. Mobile: Dashboard, Transactions, Add, Budget, More. Replace `setQuickAddOpen(true)` with `openQuickAdd('INCOME' | 'EXPENSE')`.
5. **Shared helpers:** query-key factory, one invalidation function for ledger writes, local-date helper, `zodResolver`-equivalent (small local resolver or approved dependency).
6. **Lazy routes** with `Suspense` and an error boundary inside `AppShell`.

## Migration order and risk

1. Fix 1, 3, 4 first (small, independent of the redesign).
2. Tokens, theme unification, primitives (low test churn).
3. Shell/header/profile menu in one change with a shared test helper that opens the menu and updated nav expectations. **Highest risk:** role-gating assertions live in these selectors, so rewrite them without weakening them.
4. Pages one at a time, preserving copy and accessible names; split large files as each is touched.

Gate each step: `npm run lint && npm test && npm run build`, plus captures at 360, 390, 768, **900, 1024**, 1366, 1440 in both themes.
