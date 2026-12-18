# Fintech UX audit (Round 1)

Method: before-screenshots plus static source reading. Nothing was run, and `frontend/` and `Backend/` were not edited. Already-verified EVIDENCE items are not repeated.

**Figures that reconcile (fixture):** liquid 2,45,000 + 3,200 = 2,48,200. Net worth 2,48,200 + 50,000 − 18,400 = 2,79,800. Safe-to-spend 2,48,200 − (999 + 18,400) = 2,28,801. Categories sum to 18,350. Shopping 7,900 / 6,000 = 131.7%. Goal 15%. Unallocated 3,20,000 − 24,000 − 999 − 85,000 = 2,10,001. The arithmetic holds; the problems are in the inputs, scope and labels.

**Capture caveat:** dashboard shows budgets at 5/2/9%, Planning at 38.3/30.8/131.7%. Both use `BudgetService.getBudgets`, so limits were probably raised for the dashboard recapture (inference). Do not treat it as a bug or as design data.

| ID | Sev | Page | Problem | Evidence |
|---|---|---|---|---|
| F1 | Critical | Planning > Budgets | Planning Income sums **every user's** household members. A fresh account sees ₹3,20,000 and "Available to assign" ₹3,20,000. The amount equals the seeded 1,80,000 + 1,40,000. Cross-user financial data exposure, and a false surplus. | `user-plan-budgets-1440-light`; `ReferenceRepository.persons()` has no owner filter; `BudgetService.sumConfiguredPersonIncome`; `V2__seed_data.sql` |
| F2 | Critical | Dashboard | An unpaid card statement whose due day has passed drops out of safe-to-spend: the due date rolls to next month, often beyond 15 days. Safe-to-spend **rises** after a missed payment, and nothing shows "overdue". | `SafeToSpendCalculator.resolveNextDue`, lines 106–110 |
| F3 | High | Dashboard | "CASH VERIFIED" (green) although 2 liquid accounts have no balance. `partialData` and `untrackedAccounts` are returned but never rendered. Only Wealth warns. | `admin-dashboard-1440-light` vs `admin-wealth-accounts-1440-light` |
| F4 | High | Dashboard, Wealth | Balances do not move when transactions are added; only manual edit, statement import or card payment changes them. No "as of" date anywhere, so safe-to-spend and net worth go silently stale. | `setCurrentBalance` call sites; `DashboardPage` accounts card |
| F5 | High | Dashboard | Member filter is partial: income, expense and liquid cash filter, but budgets, goals and upcoming bills stay household-wide. A member's safe-to-spend subtracts all household bills. Nothing labels this. | `DashboardService.overview` lines 173–181; `SafeToSpendCalculator` lines 74–87 |
| F6 | High | Dashboard | In Quarter/FY views, "Budgets & Goals" shows the period's **first month** (FY shows April), while its links open the current month. | `DashboardService` line 159 vs `DashboardPage` `budgetYm` |
| F7 | High | Insights | Runway and forecast use month-to-date spend. Runway 13.5 mo divides cash by 18 days of spend. Forecast ₹31,602.78 extrapolates front-loaded monthly charges linearly (recent months: 18–22k). Both ignore the period and member filters above them. | `DashboardService.runway/forecast`; `admin-insights-1440-light` |
| F8 | High | Planning > Goals | Emergency fund shows green ACTIVE and "~24 mo left" with a target date about 12 months away. No on-track/behind signal or required monthly amount. | `admin-plan-goals-1440-light`; `GoalsPanel` lines 165–196 |
| F9 | High | Ledger | Silent 200-row cap; no pagination or sorting. Heading count reads as the total. No filtered totals. | `listTransactions(limit = 200)`; `LedgerPanel` line 92 |
| F10 | High | Ledger, Recent | No +/− or colour on amounts: ₹1,85,000 salary looks like an expense. Refunds and transfers are also indistinct. Only a type badge differs; mobile dashboard cards omit even that. | `admin-tx-ledger-1440-light`, `admin-dashboard-390-light` |
| F11 | High | Budgets vs Dashboard | Two "available" figures with no explanation: safe-to-spend 2,28,801 ignores budgets and goals (`budgetHeadroom` computed, unused); Unallocated 2,10,001 is income-based. | screenshots; `SafeToSpendCalculator` |
| F12 | High | Bills, Dashboard, Cards | Money state changes are one click with no confirm or undo: Mark Paid, Confirm Match, Skip (also Review Reject). Mark Paid advances the due date and lowers obligations. | `BillsPanel` 269–311, `DashboardPage` 576; `BillService.markPaid/skip` |
| F13 | Medium | Dashboard, Insights | Partial current month is compared with a full previous month ("↓3.6% vs prev"), unlabelled. | `PeriodRange.previous()` |
| F14 | Medium | Planning | Quarterly/yearly bills count at full amount as monthly commitments. | `BudgetService.sumUpcomingMonthlyBills` |
| F15 | Medium | Dashboard trend | No axis; salary sets the scale so expense changes are barely visible; no savings series; partial month unmarked; ignores period selector. | `DashboardPage` 307–338 |
| F16 | Medium | Dashboard donut | Over six categories: slices 7+ are absorbed into the sixth colour and legend colours repeat. Donut is gross expense, KPI is net of refunds. | `buildConicStops`, `COLORS`; `FinanceEngine` |
| F17 | Medium | All | Server sentences print `₹248200.00`, `₹19399.00`, ungrouped beside `₹2,48,200.00`. Date-format preference is unused (`formatUserDate` has no TSX callers). | `admin-dashboard-1440-light` |
| F18 | Medium | Credit Cards | No utilisation %, available credit, min due, next due date or days left; only "Day 22". | `admin-wealth-cards-1440-light` |
| F19 | Medium | Goals, Cards | "Contribute" just raises a number: no source account, history or reversal. Card payment accepts more than the due (clamped to 0) and source account is optional. | `GoalService.contribute`; `CreditCardService.recordPayment` |
| F20 | Low | Dashboard, Budgets | Exactly 100% is red on dashboard but amber "80%+ Alert" on Budgets. "0 txns" on accounts does not say it is this period only. Liabilities are red on dashboard, orange on Wealth. | `DashboardPage` 452; `BudgetsPanel` `isOver` |

## Redesign direction
1. Fix F1 and F2 before visual work.
2. Safe-to-spend gets a breakdown (cash − bills − cards), a partial-data state and "balances as of".
3. One signed, coloured amount component with INR and date formatting; server returns numbers, not prose.
4. A scope chip on every card ("Household", "This month"), or honour the filters.
5. Ledger: server pagination, sort, filtered totals.
