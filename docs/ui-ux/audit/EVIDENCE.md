# Evidence pack (Phase 1) — read this before auditing

Product: FinanceTracker.AI, a two-person household finance app (INR). React 19 SPA in `frontend/src`, plain CSS
(`styles/tokens.css`, `base.css`, `components.css` ~1400 lines). Dependencies: react-router, TanStack Query, RHF, Zod.
No chart, icon or UI library. CSP `font-src 'self'`, `script-src 'self'`.

## References
- `screenshots/reference/current-app.jpg` — the user's running app.
- `screenshots/reference/target-direction.jpg` — visual inspiration only, not a template.

## Before captures: `screenshots/before/`
Names: `<admin|user|guest>-<page>-<width>-<dark|light>.jpg`. `admin` has made-up fixture data, `user` is a fresh account.
`*-state-more-*` (mobile More sheet), `*-state-quickadd-*`, `*-header-*`, `state-error-*` (real HTTP 500 state).
Artifact, not a bug: in full-page mobile captures the fixed bottom bar and chat button appear mid-page.

## Where things are
Shell `components/layout/Navigation.tsx`, `AppShell.tsx`; routes `app/router.tsx`; permissions + nav items
`security/route-permissions.ts`, settings sections `security/settings-sections.ts`; shared primitives
`components/common/ui.tsx`; pages under `features/`.
Primary nav today: Overview, Transactions, Planning, Insights, Wealth; utilities Ask AI, Settings, theme, Add.
Brief asks for: Dashboard, Budget, Transactions, Credit Cards, Investments, More; right side Add Income / Expense + user menu.

## Verified findings so far (do not re-verify; build on them)
1. CRITICAL: `InsightsService.queryCategoryTxIds` runs `SELECT DISTINCT t.id ... ORDER BY t.amount` — invalid in
   PostgreSQL. Any overrun budget makes `/api/v1/dashboard/overview` and `/insights` return 500; dashboard shows only an error.
2. HIGH: user name + "Sign out" sit between brand and nav; no profile menu.
3. HIGH: horizontal overflow at 390 and 360 (header `.auth-user-controls` / `.nav-utilities`) on every page.
4. HIGH: `V2__seed_data.sql` inserts sample accounts and a goal (Home Down Payment, 4,50,000 saved) into real databases.
5. Declared fonts "Plus Jakarta Sans" / "JetBrains Mono" are never loaded; the app renders in a system fallback.
6. Two theme mechanisms: `AssistantContext` (localStorage toggle) and `UserPreferencesContext` (server preference).
7. 149 inline `style={{}}` and 15 hex literals in `features/` + `components/`; only 4 `@media` rules in components.css.
8. Raw ISO timestamps and enum names shown to users (`2026-12-17T10:00:00`, `EXPENSE`, `UPCOMING_BILLS`).
9. Dev server only: Vite proxies the `/assistant` prefix, so reloading `/assistant` returns 404 (nginx is fine).

## Measurements across captured views
```

## overflow: 6 distinct
- div.auth-user-controls | 108 views e.g. ['a:dashboard@360d', 'a:dashboard@360l', 'a:dashboard@390d']
- button.btn.btn-ghost.btn-sm | 108 views e.g. ['a:dashboard@360d', 'a:dashboard@360l', 'a:dashboard@390d']
- div.nav-utilities | 108 views e.g. ['a:dashboard@360d', 'a:dashboard@360l', 'a:dashboard@390d']
- a.icon-pill-btn | 108 views e.g. ['a:dashboard@360d', 'a:dashboard@360l', 'a:dashboard@390d']
- header.page-header | 16 views e.g. ['a:settings-accounts@360d', 'a:settings-accounts@360l', 'a:settings-accounts@390d']
- div | 16 views e.g. ['a:settings-accounts@360d', 'a:settings-accounts@360l', 'a:settings-accounts@390d']

## unnamed: 2 distinct
- textarea.field.textarea[placeholder only] | 10 views e.g. ['a:tx-sources@1366d', 'a:tx-sources@1366l', 'a:tx-sources@1440d']
- input.field | 10 views e.g. ['a:settings-accounts@1366d', 'a:settings-accounts@1366l', 'a:settings-accounts@1440d']

## lowContrast: 30 distinct
- div.brand-mark 2.54 | 147 views e.g. ['a:dashboard@1366d', 'a:dashboard@1440d', 'a:dashboard@360d']
- div.brand-mark 3.77 | 147 views e.g. ['a:dashboard@1366l', 'a:dashboard@1440l', 'a:dashboard@360l']
- span 3.77 | 147 views e.g. ['a:dashboard@1366l', 'a:dashboard@1440l', 'a:dashboard@360l']
- span 3.58 | 108 views e.g. ['a:dashboard@1366l', 'a:dashboard@1440l', 'a:insights@1366l']
- button.mobile-fab 2.54 | 87 views e.g. ['a:dashboard@360d', 'a:dashboard@390d', 'a:dashboard@768d']
- button.btn.btn-primary 2.54 | 63 views e.g. ['a:plan-bills@1366d', 'a:plan-bills@1440d', 'a:plan-bills@360d']
- button.btn.btn-primary 3.77 | 63 views e.g. ['a:plan-bills@1366l', 'a:plan-bills@1440l', 'a:plan-bills@360l']
- button.add-cta 2.54 | 60 views e.g. ['a:dashboard@1366d', 'a:dashboard@1440d', 'a:insights@1366d']
- button.add-cta 3.77 | 60 views e.g. ['a:dashboard@1366l', 'a:dashboard@1440l', 'a:insights@1366l']
- span 3.19 | 55 views e.g. ['a:settings-accounts@1366l', 'a:settings-accounts@1440l', 'a:settings-accounts@360l']
- span 2.54 | 51 views e.g. ['a:plan-bills@1366d', 'a:plan-bills@1440d', 'a:plan-bills@360d']
- button.btn.btn-danger.btn-sm 2.77 | 40 views e.g. ['a:plan-bills@1366d', 'a:plan-bills@1440d', 'a:plan-bills@360d']
- a.icon-pill-btn.desktop-only-util.active 3.58 | 34 views e.g. ['a:settings-accounts@1366l', 'a:settings-accounts@1440l', 'a:settings-ai@1366l']
- button.btn.btn-danger 2.77 | 15 views e.g. ['a:settings-ai@1366d', 'a:settings-ai@1440d', 'a:settings-ai@360d']
- button.btn.btn-success.btn-sm 1.92 | 10 views e.g. ['a:plan-bills@1366d', 'a:plan-bills@1440d', 'a:plan-bills@360d']
- button.btn.btn-success.btn-sm 2.54 | 10 views e.g. ['a:plan-bills@1366l', 'a:plan-bills@1440l', 'a:plan-bills@360l']
- button.btn.btn-primary.btn-sm 2.54 | 9 views e.g. ['a:tx-ledger@1366d', 'a:tx-ledger@1440d', 'a:tx-ledger@360d']
- button.btn.btn-primary.btn-sm 3.77 | 7 views e.g. ['a:tx-ledger@1366l', 'a:tx-ledger@1440l', 'a:tx-ledger@360l']
- button.pill-btn.active 2.54 | 7 views e.g. ['a:tx-review@1366d', 'a:tx-review@1440d', 'a:tx-review@360d']
- button.pill-btn.active 3.77 | 7 views e.g. ['a:tx-review@1366l', 'a:tx-review@1440l', 'a:tx-review@360l']
- div.eyebrow 4.34 | 7 views e.g. ['a:tx-sources@1366l', 'a:tx-sources@1440l', 'a:tx-sources@360l']
- div 3.77 | 7 views e.g. ['a:settings@1366l', 'a:settings@1440l', 'a:settings@360l']
- div.muted 4.34 | 5 views e.g. ['a:wealth-investments@1366l', 'a:wealth-investments@1440l', 'a:wealth-investments@360l']
- span 3.02 | 5 views e.g. ['a:settings-integrations@1366l', 'a:settings-integrations@1440l', 'a:settings-integrations@360l']
- a.btn.btn-primary.btn-sm 2.54 | 2 views e.g. ['u:dashboard@1440d', 'u:dashboard@390d']
- div.strong.text-positive 3.44 | 2 views e.g. ['u:dashboard@1440l', 'u:dashboard@390l']
- a.btn.btn-primary 2.54 | 2 views e.g. ['u:settings-rules@1440d', 'u:settings-rules@390d']
- a.btn.btn-primary 3.77 | 2 views e.g. ['u:settings-rules@1440l', 'u:settings-rules@390l']
- div.strong.text-negative 4.41 | 1 views e.g. ['u:dashboard@390l']
- span.text-positive 3.77 | 1 views e.g. ['u:dashboard@390l']

## errors: 7 distinct
- 500 /api/v1/dashboard/overview | 20 views e.g. ['a:dashboard@1366d', 'a:dashboard@1366l', 'a:dashboard@1440d']
- Failed to load resource: the server responded with a status of 500 (Internal Server Error) | 20 views e.g. ['a:dashboard@1366d', 'a:dashboard@1366l', 'a:dashboard@1440d']
- 500 /api/v1/insights | 10 views e.g. ['a:insights@1366d', 'a:insights@1366l', 'a:insights@1440d']
- 404 /assistant | 10 views e.g. ['a:assistant@1366d', 'a:assistant@1366l', 'a:assistant@1440d']
- Failed to load resource: the server responded with a status of 404 (Not Found) | 10 views e.g. ['a:assistant@1366d', 'a:assistant@1366l', 'a:assistant@1440d']
- 401 /api/v1/auth/me | 8 views e.g. ['g:login@1440d', 'g:login@1440l', 'g:login@390d']
- Failed to load resource: the server responded with a status of 401 (Unauthorized) | 8 views e.g. ['g:login@1440d', 'g:login@1440l', 'g:login@390d']

## admin dark, per page: width: page height / targets under 40px of all controls / h1 count
dashboard {1440: '900/11of13/h1=0', 390: '844/7of10/h1=0'}
tx-ledger {1440: '2713/124of170/h1=1', 390: '6336/84of130/h1=1'}
tx-review {1440: '900/16of17/h1=1', 390: '844/12of14/h1=1'}
tx-sources {1440: '1278/16of27/h1=1', 390: '2182/12of24/h1=1'}
plan-budgets {1440: '1238/24of30/h1=1', 390: '2086/20of27/h1=1'}
plan-bills {1440: '1295/20of30/h1=1', 390: '2399/16of27/h1=1'}
plan-goals {1440: '900/18of28/h1=1', 390: '1260/14of25/h1=1'}
insights {1440: '900/11of13/h1=0', 390: '844/7of10/h1=0'}
wealth-accounts {1440: '1289/29of39/h1=1', 390: '2578/25of36/h1=1'}
wealth-investments {1440: '1097/16of24/h1=1', 390: '1641/12of21/h1=1'}
wealth-cards {1440: '900/17of22/h1=1', 390: '1420/13of19/h1=1'}
assistant {1440: '900/0of0/h1=0', 390: '844/0of0/h1=0'}
settings {1440: '1266/27of44/h1=1', 390: '2489/7of41/h1=1'}
settings-profile {1440: '1013/27of36/h1=1', 390: '1075/7of33/h1=1'}
settings-security {1440: '1050/28of34/h1=1', 390: '1314/8of31/h1=1'}
settings-preferences {1440: '1062/27of54/h1=1', 390: '2339/7of51/h1=1'}
settings-notifications {1440: '4172/45of163/h1=1', 390: '8764/25of160/h1=1'}
settings-household {1440: '1013/33of44/h1=1', 390: '1469/13of41/h1=1'}
settings-accounts {1440: '1041/28of64/h1=1', 390: '1417/8of61/h1=1'}
settings-rules {1440: '1096/47of58/h1=1', 390: '2128/27of55/h1=1'}
settings-automation {1440: '1013/27of44/h1=1', 390: '1245/7of41/h1=1'}
settings-budgets {1440: '1013/28of41/h1=1', 390: '1469/8of38/h1=1'}
settings-statement {1440: '1013/27of41/h1=1', 390: '1176/7of38/h1=1'}
settings-integrations {1440: '1214/31of43/h1=1', 390: '2120/11of40/h1=1'}
settings-ai {1440: '1013/27of44/h1=1', 390: '1455/7of41/h1=1'}
settings-security-events {1440: '1013/27of37/h1=1', 390: '1254/7of34/h1=1'}
settings-backup {1440: '1013/27of39/h1=1', 390: '1743/7of36/h1=1'}
settings-diagnostics {1440: '1013/28of30/h1=1', 390: '1868/8of27/h1=1'}
```
Note: the dashboard/insights errors and `/assistant` rows above were recaptured cleanly afterwards. Contrast ratios are computed from rendered colours (WCAG AA needs 4.5, large text 3).
