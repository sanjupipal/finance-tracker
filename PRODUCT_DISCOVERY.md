# Product Discovery & Multi-Agent Brainstorming Record

## 1. Mission & Context
Finance Tracker AI is a local-first household personal finance platform built on Java 17 / Spring Boot 3.4.4 / SQLite + Flyway (`V1`–`V16`), a deterministic `BigDecimal` calculation engine (`FinanceEngine`), automated multi-channel ingestion (Gmail OAuth, SMS, CSV, PDF), a Hybrid RAG financial assistant (`FinancialAssistantService` + SQLite FTS5), and a React 19 + TypeScript SPA.

Before redesigning, the application exhibited classic feature-silo drift:
- **13 disconnected routes** (`HomePage`, `DashboardPage`, `TransactionsPage`, `BudgetPage`, `CreditCardsPage`, `InvestmentsPage`, `GoalsPage`, `SubscriptionsPage`, `MailboxPage`, `ImportPage`, `ReviewPage`, `AssistantPage`, `SettingsPage`), where 7 features were hidden inside a flat `More ▾` dropdown.
- **Broken or redundant landing page (`HomePage.tsx`)**: displayed a hardcoded `"Live Sync Active"` badge and linked `"Smart Import"` to `/dashboard` instead of `/import`.
- **Disconnected analytical & operational workflows**: `InsightsService` existed on the backend, yet no dedicated `/insights` view existed and dashboard insights rendered non-clickable evidence counts.
- **Design system & mobile layout defects**: JSX across 5 pages referenced nonexistent Tailwind utility classes (`text-2xl`, `bg-blue-50`, `p-3`, `stats-grid`), while inline styles in `Navigation.tsx`, `BudgetPage.tsx`, and `CreditCardsPage.tsx` broke mobile breakpoints.
- **Data & integration bugs**: `CreditCardService` dropped V12 statement/due fields on create/update; SQLite `PRAGMA foreign_keys=ON` caused FK constraint failures on SMS-imported transaction deletes and mailbox purges; `ConversationService` returned chat history in reverse chronological order; `QueryIntentRouter` missed core queries (`largest expenses`, `compare with last month`, `net worth`, `budgets`, `goals`).

## 2. Independent Specialist Brainstorming Summary

Four specialized perspectives audited the codebase independently and submitted structured findings:

| Specialist Role | Core Diagnosis | Key Proposals |
|---|---|---|
| **Product Manager & UX Researcher** | 13 peer routes without hierarchy; `HomePage` vs `DashboardPage` split; dead-end Import → Review handoff; opaque bill candidate IDs; missing URL filter state. | Consolidate into goal-oriented hubs; replace `/` splash with Financial Overview; add live Review badge; sync ledger filters to URL params; make `+ Add Transaction` global. |
| **Senior Product Designer & Frontend Architect** | Missing Tailwind CSS dependency vs raw utility classes; `.stack-sm`/`.stats-grid` undefined; yellow palette contrast; inline nav/grid styles breaking mobile; missing `Escape`/mobile card views. | Split modular Emerald & Slate CSS tokens (`tokens.css`, `base.css`, `components.css`); shared `DetailDrawer`, `FinancialSummaryCard`, `TabStrip`; mobile bottom tab bar with safe-area offsets. |
| **Financial Product & Backend Architect** | `CreditCardService` dropping V12 fields; FK delete failures; `InsightsService` ignoring `personId` and omitting `supportingTransactionIds`; missing `ids[]` search; incomplete Goal/Investment/Account CRUD. | `EntityCleanupService` for FK-safe deletes; `NetWorthService` (deduping linked `credit_cards.account_id`, zero fabricated returns); `Goal` auto-completion + CRUD; `Investment` CRUD; `ZeroBase` bills/goals alignment. |
| **AI Product Architect & Independent Auditor** | `ConversationService` reversing unordered rows; `V7` missing timestamps; prompt-injection leak via document snippet in `evidenceContext`; missing RAG intents; `personId` ignored in `RagQueryHandlers`. | `V16` `seq_no`/`created_at_ms`/`metadata_json` migration; strip doc snippets from `evidenceContext`/`allowedNumbers`; add 8 deterministic intents; UI-context-aware `FloatingChat` + clickable citations. |

## 3. Cross-Agent Review & Consolidated Product Owner Direction

```mermaid
flowchart LR
    D["Phase 1: Repo Discovery"] --> B["4 Independent Specialist Audits"]
    B --> X["Cross-Agent Conflict Review"]
    X --> C["Product Owner Consolidated Direction"]
    C --> IA["6-Pillar IA + Settings"]
    C --> DS["Emerald & Slate Design System"]
    C --> BE["V16 + FK-Safe + RAG + NetWorth"]
```

### Resolved Conflicts
1. **Navigation Count vs. Mobile Ergonomics**: Resolved by organizing the desktop header around **5 primary domain pillars** (`Overview`, `Transactions`, `Planning`, `Insights`, `Wealth`) plus utility actions (`Ask AI`, `Settings`, `Theme`, `+ Add Transaction`), and collapsing mobile into a **5-slot Bottom Tab Bar** (`Overview`, `Ledger`, `+`, `Plan`, `More` sheet).
2. **OAuth Callback & Bookmark Compatibility**: Legacy paths (`/dashboard`, `/review`, `/import`, `/mailbox`, `/budget`, `/subscriptions`, `/goals`, `/investments`, `/credit-cards`) resolve cleanly onto the corresponding consolidated hub tabs while preserving URL query parameters (`?connected=true`, `?error=...`).
3. **Checkstyle 300-Line Limit & API Stability**: Instead of merging `ApiController` and `LedgerApiController` into one >450-line file, existing `/api/v1/**` paths remain intact while new Net Worth, Inbox Summary, and Wealth/Planning CRUD endpoints live in `WealthApiController`, `NetWorthService`, `EntityCleanupService`, and `RagExtraHandlers`.
4. **Chat Schema & Security Boundary**: Flyway `V16` adds monotonic `seq_no`, `created_at_ms` epoch milliseconds, and `metadata_json` to `chat_messages` without breaking Hibernate `ddl-auto=validate`, while `RagQueryHandlers.merchantOrDocs` no longer embeds untrusted document snippets inside `evidenceContext`.
