# Product audit (Round 1, Product Manager)

Basis: `screenshots/before/`, `frontend/src`, targeted backend reads. Static review only; nothing executed. Shot names omit width and theme.

## Findings

| ID | Severity | Page | Problem | Evidence |
|---|---|---|---|---|
| P-01 | Critical | Dashboard, Insights | One overrun budget, exactly when the user needs warning, replaces the whole dashboard with "Unable to load". | EVIDENCE #1; `state-error-dashboard` |
| P-02 | High | Budgets | A new account sees "Planning income ₹3,20,000" and all of it "Available to assign": money it never entered, from seeded Person 1/2. | `user-plan-budgets`; `V2__seed_data.sql:1-3`; `BudgetService:135-136` |
| P-03 | High | Dashboard, Ledger | Adding income or expense does not move account balances, so Safe-to-Spend, Liquid Cash and Net Worth go stale. Nothing says so. | No balance write on manual create (`setCurrentBalance` only in account edit, statement commit, card payment) |
| P-04 | High | Dashboard | "Cash Verified" shows while two bank accounts have no balance. The warning exists only under Wealth. | `admin-dashboard` vs `admin-wealth-accounts` "Balances missing" |
| P-05 | High | Dashboard | A ₹18,400 card due (day 22) is missing from Upcoming Bills and Insights (₹999 only). It appears only inside the Safe-to-Spend sentence. | `admin-dashboard`, `admin-insights`, `admin-wealth-cards`; `DashboardPage.tsx:555-593` |
| P-06 | High | Wealth, Add | Two unrelated "credit card" things: card-type Accounts and the Card portfolio. Add Transaction offers accounts only, so a purchase cannot be assigned to a portfolio card. | `admin-wealth-accounts`, `admin-wealth-cards`; `QuickAddDrawer.tsx:108-115` |
| P-07 | High | Dashboard (mobile) | Order is hero, banner, period filter, then Income, Expenses, Savings, Safe-to-Spend. The key figure is below the fold; bills and recent activity are near the bottom. | `user-dashboard-390` |
| P-08 | High | Onboarding | No first-run path. A new user gets zero cards, six blank trend bars, several empty panels, "Setup Needed", and three differently named buttons to the same Accounts page. Register gives no next step. | `user-dashboard`, `guest-register` |
| P-09 | Medium | Dashboard, Budgets | Competing "what can I spend" figures (Safe-to-Spend ₹2,28,801, Surplus ₹2,10,001, Net Savings ₹1,66,650) and two incomes (₹1,85,000, ₹3,20,000), without reconciliation. | `admin-dashboard`, `admin-plan-budgets` |
| P-10 | Medium | Transactions (mobile) | Eight stacked filters fill the first screen before any transaction; the list is unpaged (about 6,300px for 36 rows). | `admin-tx-ledger-390` |
| P-11 | Medium | Budgets, Bills, Goals, Accounts, Investments | A permanent create form sits above the data; checking status is secondary to data entry. | `admin-plan-bills`, `admin-plan-goals`, `admin-wealth-accounts`, `admin-wealth-investments` |
| P-12 | Medium | Global | Redundant actions: Add Transaction up to 3 times per screen; Ask AI in header, hero and floating button. | `admin-dashboard`, `user-dashboard` |
| P-13 | Medium | Global | One place, several names: Planning/Plan; Wealth/"Investments & Assets"; Transactions/Ledger; page titles differ again ("Transactions & Data Pipeline"). | `Navigation.tsx`, `route-permissions.ts:116-173`, `admin-state-more-390` |
| P-14 | Medium | Sources, Bills, Assistant, Settings | Developer language: Telemetry, Data Pipeline, Cadence-Verified, RAG chunks, BigDecimal, BOLA denials. | `admin-tx-sources`, `admin-plan-bills`, `admin-assistant`, `admin-settings-notifications` |
| P-15 | Medium | Ledger | A fresh account is told "No transactions match the current filters", with no filters and no action in the empty state. | `user-tx-ledger`; `LedgerPanel.tsx:419-423` |
| P-16 | Medium | Settings | Money setup is split: accounts created in Wealth, configured in Settings; budgets in Planning and Settings. Notifications is 18 forms, each with its own Save. | `admin-settings`, `admin-settings-accounts`, `admin-settings-notifications` |
| P-17 | Medium | Dashboard | "Mark Paid" is one tap with no confirm or undo offered. | `DashboardPage.tsx:575-583` |
| P-18 | Low | Sources | "Configure PDF Password" opens Settings overview, not Integrations. | `GmailTelemetryCard.tsx:38,104` |
| P-19 | Low | Credit Cards, Budgets | "Find Best Card" and "Copy Previous Month" lead when there is nothing to use. | `user-wealth-cards`, `user-plan-budgets` |

## Proposed nav: what could be lost

Brief: Dashboard, Budget, Transactions, Credit Cards, Investments, More; Add Income / Expense; user menu.

| Existing feature | Risk | Required placement |
|---|---|---|
| Net Worth and bank/wallet Accounts | **Highest:** "Investments" does not imply bank balances, and Safe-to-Spend setup lives here | More > "Accounts & Net Worth"; dashboard cards link to it |
| Bills & Recurring | No slot; "Budget" hides it | More > "Bills & Subscriptions"; due items on dashboard, including card dues |
| Savings Goals | Buried | More > Goals; dashboard summary |
| Insights (forecast, runway) | No slot | More > Insights; top alerts on dashboard |
| Review queue and duplicates | Unreviewed money goes unnoticed | Stays a Transactions tab; keep count badge and dashboard banner |
| Import, Gmail, SMS (admin) | Setup-critical | More > Import; link from empty Transactions |
| Ask AI (admin) | Three entries today | More plus floating button |
| Settings, theme, Sign out | Crowd the header | User menu (also on mobile) |
| Transfer, Refund, Investment types | "Add Income / Expense" hides them | Keep all five types in the drawer, default Expense |

Constraints: filter More by permission (members have no Import or Ask AI); keep old routes and `?tab=` links working; define the mobile bar explicitly (suggest Dashboard, Transactions, Add, Budget, More).

## Acceptance checks for the redesign

1. At 390px, Safe-to-Spend (or its setup step) and the next due payment are visible without scrolling.
2. Every feature in the table above is reachable in two clicks or fewer.
3. A fresh account shows no non-zero money figure it did not enter.
4. One name per destination across desktop nav, mobile nav and page title.
5. A new user sees one ordered setup path: account balance, income, first transaction, budget.

## Needs User decision (not UI-only)

P-01, P-02, P-03 and P-06 need backend or data-model changes. Removing seed data from existing databases, auto-updating balances and linking cards to accounts are scope decisions. A UI-only redesign should at least label stale or assumed figures.
