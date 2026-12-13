# Current Feature Audit (Pre-Redesign Baseline vs. Observed Codebase)

## 1. Executive Summary
Prior to the redesign, the codebase contained substantial backend capabilities (`V1`–`V15` Flyway migrations, `FinanceEngine`, `SafeToSpendCalculator`, `InsightsService`, `BillService`, `HybridDocumentRetriever`), paired with a fragmented 13-route frontend and several cross-layer integration defects.

## 2. Route & Feature Inventory (Pre-Redesign)

| Route / Component | What It Attempted to Solve | Observed Pre-Redesign State & Defects |
|---|---|---|
| `/` (`HomePage.tsx`) | Welcome landing page | 5-line static splash; hardcoded `"Live Sync Active"` badge; `"Smart Import"` linked to `/dashboard` (broken); `"Goal Tracking"` claimed investments + savings. |
| `/dashboard` (`DashboardPage.tsx`) | Financial overview & KPIs | Static `Insight` evidence counts (not clickable); `Category Distribution` non-interactive; `Income vs Expense Trend` only drew expense bar; stray `Top category bar max` debug text; `goals` payload ignored. |
| `/transactions` (`TransactionsPage.tsx`) | Ledger CRUD, splits, tags | Local `useState` filters (no URL query params, blocking deep-links); missing `txDate` input; hidden `personId` edit field; missing `Escape` on drawer; bulk delete had no confirmation; mobile cards lacked checkboxes & `<EmptyState>`. |
| `/import` (`ImportPage.tsx`) | SMS/CSV/PDF ingestion | Isolated from Gmail Mailbox & Review Queue; broken iOS detection (`!('ontouchend' in document)` always false on touch iPhones); PDF modal lacked `Escape`/backdrop close. |
| `/mailbox` (`MailboxPage.tsx`) | Gmail OAuth & source docs | Isolated from `/import`; missing mobile card view for documents; `syncMutation` didn't invalidate `review` or `duplicates`; `MailboxService.markDisconnectedAndPurge` hit SQLite FK errors when documents were linked to transactions. |
| `/review` (`ReviewPage.tsx`) | Low-confidence & duplicate queue | Isolated from `/transactions`; no merchant rule creation on recategorize; duplicate buttons didn't disable while pending; missing mobile card view for review rows. |
| `/budget` (`BudgetPage.tsx`) | Monthly category budgets | Missing Tailwind CSS classes (`text-2xl`, `text-red-600`, `mt-2`); inline `repeat(4, 1fr)` broke mobile layout; `saveMutation` forgot to invalidate `zerobase` & `dashboard`; delete lacked `ConfirmDialog`; no link to category transactions. |
| `/subscriptions` (`SubscriptionsPage.tsx`) | Bills & recurring patterns | `.stats-grid` typo broke 3-card layout; candidate match dropdown rendered raw UUID prefix (`Link Tx a1b2c3d4...`); delete lacked `ConfirmDialog`; duplicated recurring detection shown on `/assistant`. |
| `/goals` (`GoalsPage.tsx`) | Savings targets | No `<EmptyState>`; omitted `targetDate` & `monthlyContribution` display; no edit/delete; `GoalService` never set `status='COMPLETED'` on funding. |
| `/investments` (`InvestmentsPage.tsx`) | Investment ledger & allocation | `InvestmentView` omitted `id`, preventing edit/delete; no total invested KPI; unstyled Tailwind classes; no Net Worth integration. |
| `/credit-cards` (`CreditCardsPage.tsx`) | Card portfolio & rewards lookup | Hardcoded `P01`/`P02` dropdowns; raw JSON `rewardRules` text box; native `window.confirm()`; unstyled Tailwind classes; **critical backend bug** where `CreditCardService.createCard`/`updateCard` dropped `accountId`, `statementBalance`, `minDue`, `dueDay`. |
| `/assistant` (`AssistantPage.tsx`) & `FloatingChat.tsx` | AI Q&A | Duplicated `Monthly Briefing` & `Subscriptions` cards below chat; called legacy `/assistant/ask` instead of `/api/v1/chat/widget`; `ConversationService` reversed unordered DB rows; `QueryIntentRouter` missed top expenses, MoM compare, budgets, goals, net worth; prompt-injection leak in `merchantOrDocs`. |
| `/settings` (`SettingsPage.tsx`) | Persons, accounts, rules, backup | Create-only (no edit/delete); Merchant Rules displayed raw `categoryId` instead of name; `CreateAccountRequest` restricted `accountType` to 4 types; backup restore didn't invalidate budgets/goals/cards/bills. |
| *(Missing)* `/insights` | Financial intelligence hub | `InsightsService` existed on backend (`GET /api/v1/insights`) with **no frontend page**, ignored `personId` on several queries, and omitted `supportingTransactionIds` on budget/bill/review insights. |
