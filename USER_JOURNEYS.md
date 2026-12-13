# End-to-End User Journeys

Every core workflow in Finance Tracker AI is connected end-to-end across UI, REST API, SQLite persistence, deterministic engine, and Hybrid RAG.

```mermaid
flowchart LR
    Ingest["Ingestion (Gmail / PDF / CSV / SMS / Manual)"] --> Pipeline["Parse + Dedup + 3-Tier Confidence"]
    Pipeline --> Review["Review Queue & Duplicate Resolution"]
    Review --> Ledger["Confirmed Ledger (Splits, Tags, Rules)"]
    Ledger --> Engine["FinanceEngine + BudgetService + NetWorthService"]
    Engine --> Dash["Overview & Insights"]
    Dash --> Ledger
    Dash --> AI["Hybrid RAG AI Assistant"]
    AI --> Ledger
```

## Journey 1: Transaction Ingestion to Financial Insight
- **Entry Point**: `+ Add Transaction` global drawer (`QuickAddDrawer`), `/transactions?tab=sources` (SMS/CSV/PDF/Gmail), or Android SMS sync (`/api/v1/import/android`).
- **User Action**: User records a manual transaction or uploads/syncs bank alerts.
- **Required Data**: Amount (`BigDecimal > 0`), type, date, merchant, optional account/person/category, or raw message/file bytes.
- **Backend API**: `POST /api/v1/transactions`, `POST /api/v1/import/paste`, `POST /api/v1/import/upload`, or `POST /api/v1/mailbox/sync`.
- **Database Interaction**: `RawMessageProcessor` hashes messages (`raw_messages`), `SmsPatterns`/`CsvStatementParser`/`PdfStatementParser` extract fields, `TransactionIngestionWriter` checks `tx_hash` & `(account_id, reference_id)` and stages `duplicate_candidates`, persisting `CONFIRMED` or `NEEDS_REVIEW` rows in `transactions` and chunks in `document_chunks_fts`.
- **Expected Result**: TanStack Query invalidates `transactions`, `dashboard`, `budgets`, `insights`, `inbox-summary`, and `net-worth`; Overview KPIs, Budgets, Insights, and AI retrieval immediately reflect the new data.
- **Error Handling**: 422 `PDF_PASSWORD_REQUIRED` opens an in-memory password unlock modal (`ImportPage`/`SourcesPanel`); 400 validation errors display field errors or Toast alerts.
- **Exit Point**: Confirmed transaction visible in Ledger, reflected in Overview/Insights, or flagged in Review Queue with a post-import `"Review N Item(s) →"` CTA.

## Journey 2: Budget Management & Planning
- **Entry Point**: **Planning → Monthly Budgets** (`/planning?tab=budgets`).
- **User Action**: User selects month, copies previous month (`Copy Previous Month`), or sets a category limit; inspects zero-base allocation against planning income, committed bills, and goal targets.
- **Required Data**: `categoryId`, `yearMonth`, positive `budgetAmount`.
- **Backend API**: `GET /api/v1/budgets?yearMonth=`, `GET /api/v1/budgets/zerobase?yearMonth=`, `POST /api/v1/budgets`, `POST /api/v1/budgets/copy-previous`, `DELETE /api/v1/budgets/{id}`.
- **Database Interaction**: Upserts `budgets` row; `BudgetService` joins `FinanceEngine.categoryBreakdown(yearMonth)` (split-aware `CONFIRMED EXPENSE` only, excluding `TRANSFER` & `INVESTMENT`) + `bills` + `goals` + `persons`.
- **Expected Result**: Real-time envelope progress bars (`>= 80%` warning, `> 100%` critical), updated `unallocated` surplus, and updated Dashboard budget summary.
- **Error Handling**: `ConfirmDialog` protects budget deletion; invalid amounts show inline `FieldError`.
- **Exit Point**: Click `"View Transactions →"` on any envelope to drill into `/transactions?category=<id>&from=...&to=...`, or `"Ask AI why"` on over-budget envelopes.

## Journey 3: Email & Message Ingestion + Review Resolution
- **Entry Point**: **Transactions → Import & Sources** (`/transactions?tab=sources`).
- **User Action**: Connect Gmail OAuth (or Demo Mailbox for local testing) or upload PDF/CSV/SMS → run sync → click `"Review N Item(s) →"` in result banner or red nav badge.
- **Required Data**: OAuth CSRF `state` & AES-GCM encrypted tokens (`APP_TOKEN_ENCRYPTION_KEY`) or pasted/uploaded statements.
- **Backend API**: `GET /api/v1/mailbox/auth-url`, `GET /api/v1/mailbox/callback`, `POST /api/v1/mailbox/sync`, `GET /api/v1/transactions/review`, `GET /api/v1/duplicates`, `POST /api/v1/transactions/{id}/approve|reject`, `PATCH /api/v1/transactions/{id}`, `POST /api/v1/duplicates/{id}/resolve`.
- **Database Interaction**: Persists encrypted `mailbox_connections`, `financial_source_documents`, FTS5 `document_chunks`, `raw_messages`, `transactions`, and `duplicate_candidates`.
- **Expected Result**: Pending items are approved, marked as `TRANSFER`, recategorized (with optional `"Always apply merchant rule"` creating `merchant_rules`), or merged/dismissed in `duplicate_candidates`.
- **Error Handling**: Explicit `NEEDS_REAUTH` / `SYNC_FAILED` states with reconnect CTA; FK-safe purge via `EntityCleanupService`.
- **Exit Point**: Clean Review Queue (badge drops to 0) and updated Overview/Budgets.

## Journey 4: AI Financial Question (Hybrid RAG)
- **Entry Point**: `/assistant`, global `FloatingChat` launcher, or any `"Ask AI"` button on Overview / Insights / Budgets / Ledger.
- **User Action**: User asks a natural-language question (e.g., *"Why did my spending increase this month?"*, *"What is my net worth?"*, *"Compare my spending with last month"*).
- **Required Data**: `message`, `conversationId`, optional `uiContext` (`personId`, `yearMonth`, `periodType`, `categoryId`).
- **Backend API**: `POST /api/v1/chat/widget` (and `/assistant/ask`), `GET /api/v1/chat/conversations/{id}/messages`.
- **Database Interaction**: `QueryIntentRouter` classifies into Type A (`FinanceEngine` / `BudgetService` / `GoalService` / `NetWorthService` / `BillService` / `CreditCardService`), Type B (`HybridDocumentRetriever` over `document_chunks_fts`), or Type C (hybrid). `ConversationService` persists `seq_no`, `created_at_ms`, and `metadata_json` in `chat_messages`.
- **Expected Result**: Deterministic summary (optionally phrased by `AssistantLlm` and checked by `NumericGroundingVerifier` against ungrounded currency or code) + metric cards + inline charts + clickable citations.
- **Error Handling**: Out-of-scope prompts return polite guardrail; LLM outages degrade cleanly (`degradedMode = true`) to verified deterministic metrics; `<untrusted_evidence>` fences prevent email/PDF prompt injection.
- **Exit Point**: Click any cited transaction pill to open `/transactions?txId=<id>` or `"Open in Ledger →"` for batch filtering.

## Journey 5: Dashboard to Action (Anomaly Investigation & Correction)
- **Entry Point**: **Overview (`/`)** or **Insights (`/insights`)**.
- **User Action**: User sees *"Dining spending up 38%"* or a category slice spike → clicks `"Inspect N transaction(s) →"` (or clicks the Category legend row) → Ledger opens pre-filtered (`?ids=...` or `?category=...&from=...&to=...`).
- **Required Data**: `FinancialInsight.supportingTransactionIds` or category/date URL parameters.
- **Backend API**: `GET /api/v1/dashboard/overview`, `GET /api/v1/insights`, `POST /api/v1/transactions/search` (with `ids[]`), `PATCH /api/v1/transactions/{id}`, `PUT /api/v1/transactions/{id}/splits`.
- **Database Interaction**: `InsightsService` queries person-scoped, split-aware transaction IDs; `TransactionService` updates classification/splits/rules; `FinanceEngine` recalculates period summary and category totals.
- **Expected Result**: Misclassified or split transactions are corrected in the `DetailDrawer`, merchant rule is optionally saved, and Dashboard + Budgets + Insights reflect the updated figures immediately.
- **Error Handling**: Split sum mismatch returns 400 validation message; Drawer `Escape` closes cleanly.
- **Exit Point**: Updated Dashboard & Insights with accurate category spend and budget utilization.
