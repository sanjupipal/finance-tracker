# Information Architecture — Finance Tracker AI

## 1. Goal-Oriented Navigation Structure

The redesigned SPA consolidates 13 fragmented pages into **6 cohesive goal-oriented pillars** plus **Settings** and a global **`+ Add Transaction`** quick-entry drawer:

```mermaid
flowchart TB
    Root["FinanceTracker.AI AppShell"]
    Root --> O["1. Overview (/)"]
    Root --> T["2. Transactions (/transactions)"]
    Root --> P["3. Planning (/planning)"]
    Root --> I["4. Insights (/insights)"]
    Root --> W["5. Wealth (/wealth)"]
    Root --> A["6. Ask AI (/assistant & FloatingChat)"]
    Root --> S["Utility: Settings (/settings) & + Add Transaction"]

    T --> T1["All Transactions (Ledger + URL Filters + Splits + Source)"]
    T --> T2["Needs Review & Duplicates (Live Nav Badge)"]
    T --> T3["Import & Sources (Gmail OAuth + PDF/CSV/SMS)"]

    P --> P1["Monthly Budgets (Zero-Base + Envelopes)"]
    P --> P2["Bills & Recurring (Candidate Matching)"]
    P --> P3["Savings Goals (Progress + ETA + Auto-Complete)"]

    W --> W1["Net Worth & Accounts (Balances + Limits)"]
    W --> W2["Investments (Cost Basis + Allocation)"]
    W --> W3["Credit Cards & Rewards (Lookup + Pay)"]
```

## 2. Route & Legacy Alias Map

| Primary Route | Hub / Tab | Legacy Aliases Preserved |
|---|---|---|
| `/` | Overview (Financial Command Center) | `/dashboard` (redirects preserving query params) |
| `/transactions` | Transactions → All Transactions | — |
| `/transactions?tab=review` | Transactions → Review & Duplicates | `/review` |
| `/transactions?tab=sources` | Transactions → Import & Sources | `/import`, `/mailbox` (preserves OAuth `?connected` / `?error`) |
| `/planning` | Planning → Monthly Budgets | `/budget` |
| `/planning?tab=bills` | Planning → Bills & Recurring | `/subscriptions` |
| `/planning?tab=goals` | Planning → Savings Goals | `/goals` |
| `/insights` | Financial Insights & Health Briefing | — |
| `/wealth` | Wealth → Net Worth & Accounts | — |
| `/wealth?tab=investments` | Wealth → Investments | `/investments` |
| `/wealth?tab=cards` | Wealth → Credit Cards & Rewards | `/credit-cards` |
| `/assistant` | Full-Screen AI Financial Assistant | — |
| `/settings` | Household Persons, Rules & JSON Backup | — |

## 3. Navigation Ergonomics (Desktop vs. Mobile)
- **Desktop (`> 768px`)**: Sticky top bar with 5 primary domain links (`Overview`, `Transactions [badge]`, `Planning`, `Insights`, `Wealth`), right-side utility controls (`Ask AI`, `Settings`, `Theme`, `+ Add Transaction`).
- **Mobile (`<= 768px`)**: Compact top brand bar + fixed **5-slot Bottom Tab Bar** (`Overview`, `Ledger [badge]`, `+ Add` FAB, `Plan`, `More` bottom sheet containing `Insights`, `Wealth`, `Ask AI`, `Settings`, and Theme toggle).

## 4. Deep-Linking Query Contract
- **Overview / Insights / Budgets → Ledger**: `/transactions?category=<id>&from=<date>&to=<date>&person=<id>` or `/transactions?ids=<comma-separated-ids>`.
- **Recent Transactions / AI Evidence → Transaction Drawer**: `/transactions?txId=<id>` auto-opens the `DetailDrawer` for inspection, editing, splitting, or viewing raw source evidence.
- **Any Insight / Budget Card → AI Assistant**: Opens `FloatingChat` via `AssistantContext` with `{ personId, yearMonth, periodType, categoryId, resetScope: true }`.
