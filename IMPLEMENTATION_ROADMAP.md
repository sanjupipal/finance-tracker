# Implementation Roadmap

## Phase A — Foundation & Critical Integrity Fixes (Completed)
- **Flyway `V16__ux_redesign_and_chat_metadata.sql`**: Added `created_at_ms`, `seq_no`, and `metadata_json` to `chat_messages` plus `credit_limit` to `credit_cards`.
- **Chat Chronology & Persistence**: Fixed reverse-chronological chat history in `ConversationService` & `ChatMessageRepository`, and persisted structured `metrics`, `citations`, `appliedScope`, and `chart` payloads across page reloads.
- **Credit Card & Safe-to-Spend Fixes**: Fixed `CreditCardService.createCard`/`updateCard` dropping V12 fields (`accountId`, `statementBalance`, `minDue`, `dueDay`), added `recordPayment`, and fixed `SafeToSpendCalculator` `dueDay` horizon windowing.
- **FK-Safe Deletion & Purge**: Added `EntityCleanupService` handling SQLite `PRAGMA foreign_keys=ON` cleanly across `TransactionService.delete`/`bulkAction`, `BillService.delete`, and `MailboxService.markDisconnectedAndPurge`.

## Phase B — Domain Cohesion, Insights & Hybrid RAG Expansion (Completed)
- **Person-Scoped Evidence Insights**: Updated `InsightsService` to honor `personId` across all 6 insight generators, use split-aware category aggregation, and emit `supportingTransactionIds` + `actionRoute` on budget/bill/review insights.
- **Batch ID Deep-Linking**: Added `ids[]` filter to `TransactionSearchRequest` and `TransactionRepository.search`.
- **Wealth, Goals & Planning CRUD**: Added `NetWorthService` (`GET /api/v1/net-worth`), `GET /api/v1/inbox/summary`, Goal auto-`COMPLETED` + PUT/DELETE, Investment PUT/DELETE + `InvestmentView.id`, Account expanded types + PUT/Archive, MerchantRule PUT/DELETE + `categoryName`, and `BillView.candidatePayments` summaries.
- **Hybrid RAG Security & Intent Coverage**: Fixed prompt-injection whitelist leak in `RagQueryHandlers.merchantOrDocs`, handled epoch-millis `doc_date` scoring in `HybridDocumentRetriever`, added `RagExtraHandlers` (top expenses, MoM compare, top categories, budgets, goals, net worth/investments, card recommender, forecast/runway), and added `uiContext` scope inheritance.

## Phase C — Unified Information Architecture, Design System & SPA Redesign (Completed)
- **Design System**: Replaced legacy yellow CSS and unstyled Tailwind classes with modular Emerald & Slate tokens (`tokens.css`, `base.css`, `components.css`), dark-mode support, and shared components (`FinancialSummaryCard`, `DetailDrawer`, `TabStrip`, `ConfirmDialog`, `QuickAddDrawer`).
- **6-Pillar IA & Mobile Navigation**: Replaced 13 fragmented pages and `HomePage` stub with `Overview (/)`, `Transactions (/transactions)`, `Planning (/planning)`, `Insights (/insights)`, `Wealth (/wealth)`, `Assistant (/assistant)`, and `Settings (/settings)`, preserving all legacy route aliases and adding a 5-slot mobile bottom bar.
- **Connected Journeys**: Wired URL-synced ledger filters, clickable Overview category donut/insights/recent rows, contextual `"Ask AI"` triggers via `AssistantContext`, clickable AI evidence citations, and responsive `.mobile-card-list` views on every table.

## Phase D — Future Enhancements (Deferred / Post-Release)
1. **Live Valuation & Market Data Feeds**: Optional opt-in NAV/stock price sync once user-entered units/tickers are modeled (currently cost-basis only to preserve anti-fabrication).
2. **Server-Side Ledger Pagination**: Cursor/offset pagination beyond the current 200-row search window for multi-year high-volume ledgers.
3. **Interactive Conversation History Switcher**: Multi-thread sidebar on `/assistant` to rename/reopen historical conversations stored in `chat_conversations`.
4. **Live Docker & Mobile Device Verification**: Runtime smoke checks with Docker Engine active and Capacitor iOS / Android Studio device builds.
