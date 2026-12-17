# Product Requirements Document (PRD) — Finance Tracker AI

- **Version:** 2.0 (Axio-Inspired Expense Intelligence & Hybrid RAG Platform)
- **Date:** 2026-12-11
- **Owners:** Product Owner, Solution Architect, QA Lead
- **Currency & Locale:** `INR` (`₹`, `en-IN` grouping), Indian Financial Year (`April 1 – March 31`, `Q1–Q4`).

---

## 1. Product Vision & Scope

Minimize manual ledger upkeep through **automatic multi-source transaction discovery** (Gmail, Android SMS, CSV/PDF statements, iOS file/share import) paired with a **deterministic, evidence-grounded Hybrid RAG Financial Assistant**. Manual entry remains an always-available fallback.

### P0 Scope vs. Explicit Non-Goals
- **P0 (This Release):** Modules A–F below, Gmail OAuth + encrypted tokens, SMS/CSV/PDF parsers, 3-tier confidence & duplicate candidates, Bills & Safe-to-Spend, Accounting separation (Transfers/Refunds/Splits), Hybrid RAG (Type A/B/C with citations & prompt-injection guard), Security hardening (`ISS-002`/`003`/`004`, optional token auth), Responsive React UI.
- **Deferred (Future):** Live RBI Account Aggregator APIs, outbound UPI/bank payment initiation, multi-currency FX conversion, person-level Splitwise IOU settlements, automated tax filing.

---

## 2. Module Specifications & Acceptance Criteria

### Module A: Financial Overview Dashboard
- **Metrics (100% backend-computed):** Total Income, Total Expenses (gross & net of same-period refunds), Net Cash Flow, Total Savings, Previous Period Comparison (`delta`, `deltaPct`), Monthly Budget Utilization, **Safe-to-Spend** (3-mode: `BALANCE_BACKED`, `CASHFLOW_ESTIMATE`, `UNCONFIGURED` — never clamped at 0), Upcoming Bills (15/30d), Recurring Obligations, Account Balances overview.
- **Widgets:** Income vs. Expenses, Spending Trend, Category Distribution (by category name, not ID), Account-wise Overview, Recent Transactions, Upcoming Bills, Budget Utilization, Recurring Payments, AI Spending Insights (with supporting `txIds`), Ask Finance Assistant quick entry.
- **Period Support:** Day, Week, Month, Quarter (`Q1 Apr–Jun`, `Q2 Jul–Sep`, `Q3 Oct–Dec`, `Q4 Jan–Mar`), Financial Year (`FY YYYY-YY`), Custom date range (`fromDate`, `toDate`), plus Household (`ALL` | `P01` | `P02`).

### Module B: Expense & Income Management
- **Fields:** `id`, `txDate` (canonical `yyyy-MM-dd HH:mm:ss`), `postingDate`, `amount` (`BigDecimal`), `currency`, `type` (`EXPENSE`, `INCOME`, `TRANSFER`, `REFUND`, `INVESTMENT`, `CASH_WITHDRAWAL`, `CASH_DEPOSIT`, `CC_PAYMENT`, `LOAN_REPAYMENT`), `merchant`, `description`/`notes`, `categoryId`, `subcategory`, `accountId`, `personId`, `paymentMethod`, `referenceId`, `tags[]`, `status` (`CONFIRMED`, `NEEDS_REVIEW`, `REJECTED`), `source`, `confidence`, `linkedTransactionId`, `isSplit`, `splits[]`, `sourceDocumentId`, `rawMessageId`, `createdAt`, `updatedAt`.
- **Capabilities:** Search & multi-filter (merchant, category, account, person, type, status, date range, tag), sorting, post-confirmation inline editing, category splitting (`SUM(splits) == amount`), bulk categorize/confirm/delete, duplicate candidate resolution (`MERGE`, `KEPT_BOTH`, `DISMISS`), source message/document inspection, and 1-click user correction → `MerchantRule` creation.

### Module C: Accounts & Accounting Separation
- **Account Types:** `BANK`, `SAVINGS`, `CURRENT`, `CREDIT_CARD`, `DEBIT_CARD`, `UPI`, `WALLET`, `CASH`, `INVESTMENT`, `LOAN`.
- **Accounting Rules:**
  - `currentBalance` & `creditLimit` tracked separately from transaction flow totals.
  - `TRANSFER` (inter-account transfers, CC bill payments, default ATM withdrawals) **excluded** from Expense & Category Budget totals.
  - `REFUND` linked via `linkedTransactionId`; same-period refunds net against `netExpense` without mutating closed historical periods.
  - `CreditCard` records optionally link to `accountId` for statement dues & bill reconciliation.

### Module D: Budget Management
- Monthly category budgets (`budgets`), actual spend computed strictly from `CONFIRMED` net `EXPENSE` rows (split-aware), zero-base budget summary, carry-forward/copy from prior month, custom categories, alert thresholds (`>= 80%` warning, `>= 100%` overrun), and monthly/FY history comparison.

### Module E: Bills & Recurring Obligations
- Persisted `bills` table (`name`, `merchantPattern`, `amount`, `isVariableAmount`, `cadence`, `dueDay`, `nextDueDate`, `categoryId`, `accountId`, `autoPay`, `status`, `lastPaidTxId`, `lastPaidDate`).
- Dual discovery: (1) bill extraction from Gmail/PDF utility & CC statements, (2) cadence-verified recurring detector (28–31d / 85–95d / 360–370d intervals, filtering `CONFIRMED` expenses only).
- Payment matching surfaces candidate payment transactions for verification or confirmed linkage rather than blindly assuming any merchant charge paid a bill.

### Module F: Search & Financial Insights
- Cross-ledger search across merchant, category, description/notes, date, amount, tags, account, and source document text.
- Deterministic `InsightsService` producing evidence-backed insights: MoM category spikes, unusual/high-value outliers, repeated merchant charges, newly detected recurring commitments, budget overruns, and income shifts—every insight carrying `supportingTransactionIds[]` and numeric justification.

---

## 3. Automatic Data Ingestion Architecture
- **Connectors:** Gmail OAuth (`gmail.readonly`, multi-account, incremental `historyId`/date cursor, explicit `NEEDS_REAUTH`/`SYNC_FAILED` states), Android SMS (`/api/v1/import/android` honoring `receivedAt`), CSV/TXT upload, PDF bank/CC statement upload (PDFBox with in-memory password unlock retry `422 PDF_PASSWORD_REQUIRED`), iOS document/share import, manual fallback.
- **Pipeline:** `Connector → MIME/PDF/CSV Extraction → Rule/Template Parsing (Indian banks/UPI/cards) → Timestamp & Ref Extraction → Bounded AI Fallback (<=25/batch, circuit breaker) → 3-Tier Confidence (CONFIRMED >=0.85 / NEEDS_REVIEW 0.55–0.84 / FAILED <0.55) → Idempotency (source_msg_key + tx_hash + reference_id + ±48h duplicate_candidates) → Ledger + FTS5 Search Index`.

---

## 4. Hybrid RAG Financial Assistant
- **Query Routing:**
  - **Type A (Structured Analytics):** All counts, sums, comparisons, FY totals, Safe-to-Spend, bills due, refunds → `FinanceEngine` / `AnalyticsService` (`BigDecimal`).
  - **Type B (Document Search):** Receipts, statement terms, electricity/insurance emails → SQLite `document_chunks_fts` (BM25) + optional cosine vector RRF + reranking.
  - **Type C (Hybrid):** Combines Type A deterministic metrics + Type B scoped document snippets (`why did spending spike?`, `electricity total + bills`).
- **Safety & Grounding:** Multi-turn `ConversationFilterState` inheritance; `<untrusted_evidence>` isolation; `NumericGroundingVerifier` fallback; structured `citations` (`transactions[]`, `documents[]`, `appliedScope`, `metrics[]`, `chart`).

---

## 5. Non-Functional & Release Gates
- **Security:** Remove hardcoded secrets (`ISS-002`); AES-256-GCM OAuth token encryption; OAuth `state` CSRF validation; HTML/PDF/CSV injection sanitization; `app.auth.mode=none|token`; strict `ExportService` secret exclusion.
- **Database:** Fix `ISS-003` (`validate-on-migrate: true`, `clean-on-validation-error: false`); SQLite WAL + `busy_timeout=5000`; migrations `V12`–`V15` verified with `ddl-auto=validate`.
- **Quality:** Backend JUnit 5 + integration + golden accounting + RAG grounding tests passing; Frontend `npm run lint`, `npm test`, `npm run build` passing; Checkstyle 300-line file rule respected.
