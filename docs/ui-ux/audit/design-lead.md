# Round 1 — Design Lead Audit (visual, IA, consistency, tokens, themes)

Scope: audit only, no design proposals (Round 2). Builds on `EVIDENCE.md` findings 1–9 without re-verifying them.
Screenshots are under `docs/ui-ux/screenshots/before/`; source paths are relative to `frontend/src/`.
Reviewed: both references, dashboard (admin/user, 1440/390, both themes), ledger, review, budgets, bills, insights,
wealth accounts/cards, assistant, settings (1440/390), login, quick-add, More sheet, mobile header.

## Summary
The app works, but it reads like an admin console, not a calm household finance product. Five problems shape everything
else: (1) there is no information hierarchy, so every card, number and button has the same weight; (2) the IA puts
product names on the nav (Planning, Wealth) instead of the jobs users come to do, and hides Credit Cards three levels
down; (3) the token layer covers colour only, so type, spacing, z-index and motion are hard-coded one-offs; (4) the two
themes are not equal: light mode keeps a dark hero, and dark mode has contrast and data-colour failures; (5) the same
concept looks different on different pages (liabilities, destructive actions, labels, dates).

## Findings

| ID | Sev | Page | Problem | Evidence |
|---|---|---|---|---|
| DL-01 | Critical | All (header) | Header crams 13 controls into one row: identity, Sign out, 5 nav items, Ask AI, Settings, theme and Add all have the same visual weight. Nothing reads as primary, and at ≤390 it overflows (EVIDENCE #2, #3). | `admin-dashboard-1440-dark.jpg` top bar; `admin-header-390.jpg`; `components/layout/Navigation.tsx:85,89-124` |
| DL-02 | Critical | Dashboard | No hierarchy. Nine equal-weight cards stacked to about 2,700px. The key figure (Safe-to-Spend / net worth) has the same size as 8 other KPIs, and there are 4 KPI tiles plus 4 more net-worth tiles. The full recent-transactions table is repeated from the ledger. | `admin-dashboard-1440-light.jpg`; vs. `reference/target-direction.jpg` (4 KPIs + 2 panels) |
| DL-03 | High | IA / nav | The nav uses the system's internal model: "Planning" holds Budgets, Bills and Goals; "Wealth" holds Accounts, Investments and **Credit Cards** (third tab). The brief asks for top-level Budget, Credit Cards and Investments. Insights duplicates Dashboard KPIs and the category bars. | `security/route-permissions.ts:120-171`; `admin-wealth-cards-1440-dark.jpg`; `admin-insights-1440-dark.jpg` |
| DL-04 | High | Nav (all) | One destination has a different name in each place: Transactions/"Ledger", Planning/"Plan", Insights/"Financial Insights", Wealth/"Investments & Assets", Ask AI/"AI Financial Assistant"/"AI Assistant", Settings/"Settings & Rules". Page H1s differ again ("Transactions & Data Pipeline", "Budgets, Bills & Savings Goals"). | `route-permissions.ts:131-171`; `admin-state-more-390.jpg`; H1s in `admin-tx-ledger-1440-light.jpg`, `admin-plan-budgets-1440-light.jpg` |
| DL-05 | High | All | The primary action is repeated: "+ Add Transaction" appears in the header, the dashboard hero, the ledger filter card and the empty state (up to 3 at once), and "Ask AI" appears 3 times (header, hero, chat FAB). Repetition weakens the action. | `admin-dashboard-1440-dark.jpg`; `admin-tx-ledger-1440-light.jpg` (header + filter card) |
| DL-06 | High | Ledger, Accounts, Budgets, Bills | Destructive styling is overused. Every row has a solid red **Delete** button (36 on the ledger), and reversible "Archive" is styled like Delete. The page is dominated by red, which hides real alerts like "Over Budget". | `admin-tx-ledger-1440-light.jpg`; `admin-wealth-accounts-1440-light.jpg`; `styles/components.css:733` |
| DL-07 | High | Theme (light) | Light mode is not really light. `--hero-bg` is a dark slate→emerald gradient in both themes, so a black slab sits on top of the light dashboard. | `tokens.css:36`; `components.css:224`; `admin-dashboard-1440-light.jpg`, `user-dashboard-1440-light.jpg` |
| DL-08 | High | Theme (dark) | Brand green fails as a fill. White on `--primary` is 2.54 in dark and 3.77 in light, used on every primary button, the active pill, the FAB and Add CTA. `.btn-success` reaches 1.92. The palette was chosen without contrast pairs (no `--on-primary` token). | `tokens.css:16,64`; EVIDENCE lowContrast rows (button.btn-primary 2.54/3.77, btn-success 1.92) |
| DL-09 | High | Dashboard (dark) | Chart colours are hard-coded hex, not theme tokens. "Dining" uses `#0f172a` and disappears into the dark donut and legend dot. The trend, budget and bar colours also ignore the theme. | `features/dashboard/DashboardPage.tsx:39,327,330,452`; `features/planning/BudgetsPanel.tsx:221`; `admin-dashboard-1440-dark.jpg` (Dining dot) |
| DL-10 | High | Header | The theme toggle label can be wrong. It reads `AssistantContext.theme`, but the rendered theme comes from server preferences, so the dark UI shows a "Dark" button (EVIDENCE #6). The user can't tell the current state. | `Navigation.tsx:124,186`; `admin-dashboard-1440-dark.jpg` ("Dark" while dark) vs `reference/current-app.jpg` ("Light") |
| DL-11 | High | Tokens | The token layer covers colour only. There is no type scale (18 distinct `font-size` values, including 10.5/11.5/12.5/13.5/15.5px), no spacing scale (42 distinct `padding` values), no z-index scale (9 ad-hoc values from 40 to 120), no motion or easing tokens, and no reduced-motion rule. Radius tokens are bypassed (6/10/12/20px literals). | `styles/tokens.css` (101 lines); `components.css` (measured with grep) |
| DL-12 | High | Typography | Declared fonts never load (EVIDENCE #5), so the "brand" is a system font. Weight is the only hierarchy tool: almost everything is 600–800, including labels, links and table cells. Tabular numerals are not used for money, so the amount columns jitter. | `admin-tx-ledger-1440-light.jpg` amount column; `base.css:10,47` |
| DL-13 | Medium | Money / data display | Formatting is inconsistent. Amounts always show `.00` paise, even in KPIs (₹1,85,000.00), while trend labels drop it (₹1,85,000). Some values are ungrouped (`₹248200.00`). Signs are mixed (`-₹685.00`, `↓ 3.6%`). Currency formatting is spread across 18 local formatter call sites. Raw ISO dates and enums also appear (EVIDENCE #8). | `admin-dashboard-1440-dark.jpg` Safe-to-Spend note; `admin-insights-1440-dark.jpg`; `grep Intl.NumberFormat` (18 files) |
| DL-14 | Medium | Cross-page | One concept, several colours. Liabilities are red on the dashboard, orange on Wealth and yellow ("Statement dues") on Cards. Pending ₹999 bill is amber. Net worth is green on Wealth and neutral on the dashboard. Semantic colour has no rules. | `admin-dashboard-1440-light.jpg`, `admin-wealth-accounts-1440-light.jpg`, `admin-wealth-cards-1440-dark.jpg`, `admin-plan-bills-1440-dark.jpg` |
| DL-15 | Medium | Budgets, Bills, Accounts | Pages open on a create form. A full "Add …" form sits above the content the user came to see on every planning and wealth tab. Creation should be secondary. | `admin-plan-budgets-1440-light.jpg`, `admin-plan-bills-1440-dark.jpg`, `admin-wealth-accounts-1440-light.jpg` |
| DL-16 | Medium | Tables | Ledger tables are hard to scan: amounts are not right-aligned, income and expense are not distinguished by colour or sign, there's no grouping by day, 36 rows have no pagination, and badges compete (EXPENSE + CONFIRMED on every row). Bills uppercases merchant names (`SAMPLE STORE`). | `admin-tx-ledger-1440-light.jpg`; `admin-plan-bills-1440-dark.jpg` |
| DL-17 | Medium | Settings | 15 sections and 15 status cards make an overview grid with 12 different badge words (READY, HEALTHY, CONFIGURED, DETERMINISTIC, ATTENTION…). On mobile, the sidebar becomes a horizontal strip that treats the "PERSONAL SETTINGS" heading as a tab and clips items. | `admin-settings-1440-dark.jpg`; `admin-settings-390-light.jpg`; `security/settings-sections.ts` |
| DL-18 | Medium | Empty states | A new user's dashboard shows a wall of ₹0.00, six empty trend bars and seven separate empty cards instead of one onboarding path. "Setup needed" appears 3 times (hero badge, banner, KPI). | `user-dashboard-1440-light.jpg` |
| DL-19 | Medium | Dashboard charts | The trend chart puts income and expense as stacked full-width bars in six rows. Income at 100% width every month says nothing, and the donut has no total. The "Insights" panel is mostly empty space at 1440. | `admin-dashboard-1440-dark.jpg` |
| DL-20 | Medium | Mobile nav | The bottom bar is text-only (no icons), the labels are tiny, and the active state shows only as colour. The More sheet uses a different visual style from the desktop nav and has an odd focus ring and stray glyph on "Switch to Dark Theme". | `admin-header-390.jpg`; `admin-state-more-390.jpg` |
| DL-21 | Medium | Login / Register | No brand, illustration or theme. The primary button looks disabled (pale green). "Create an account" is styled as a grey box, not a link. The pages don't match the app shell's visual language. | `guest-login-1440-light.jpg` |
| DL-22 | Low | Forms | Native controls aren't themed: blue checkbox (no `accent-color`), browser date pickers, and `dd/mm/yyyy` placeholders next to custom fields. The quick-add sheet is a right drawer at 1440 but the FAB is a different pattern on mobile. | `admin-wealth-accounts-1440-light.jpg` checkbox; `admin-state-quickadd-1440.jpg` |
| DL-23 | Low | Dashboard / Insights | The two pages use different period selectors (Dashboard has Day/Week, Insights doesn't). Household filter placement varies (in a card, full-width select on Wealth). | `admin-insights-1440-dark.jpg`; `admin-wealth-accounts-1440-light.jpg` |
| DL-24 | Low | Dark palette | `--border` equals `--surface-hover` (#1e293b), so card edges vanish on hover. The dark surface (#131c2e) has a blue cast that clashes with the emerald gradient hero. | `tokens.css:55-57,84` |
| DL-25 | Low | Assistant | The page explains how it works ("deterministic BigDecimal calculations") instead of helping the user. Nine suggestion chips have equal weight, and much of the canvas is unused. | `admin-assistant-1440-light.jpg` |

## Reference comparison (inspiration only)
`target-direction.jpg` shows the qualities the current app lacks: a single clear page title, four KPIs with a trend delta,
two content panels, an icon-labelled nav with a "More" overflow, one dark primary CTA, generous whitespace and a
restrained one-accent palette. `current-app.jpg` confirms DL-01, DL-05, DL-07 and DL-10 on the user's real install.

## Status
Status: **NOT TESTED** (audit only; no code changed, nothing run beyond read-only grep/wc).
Changed files: `docs/ui-ux/audit/design-lead.md` (this file).
Not verified: contrast ratios beyond `EVIDENCE.md`; 768/1366 views were only sampled.
