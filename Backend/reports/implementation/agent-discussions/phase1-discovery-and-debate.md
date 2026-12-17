# Phase 1: Multi-Agent Discovery, Cross-Questioning & Consensus Record

- **Date:** 2026-12-11
- **Method:** Live parallel subagent panel execution across 4 multi-role subagents (`panel-product-qa`, `panel-arch-db`, `panel-backend-ingestion`, `panel-rag-security-ui`) covering Product Owner, Solution Architect, Backend Technical Lead, Frontend Technical Lead, Database Engineer, AI/RAG Architect, Data Ingestion Engineer, QA Lead, and Security Reviewer. Round A (independent assessment) and Round B (cross-questioning via `send_message`) were executed interactively, followed by Round C resolution and Round D consensus verification.

---

## 1. Round A & B Highlights (Verified Contradictions Caught)

1. **Timestamp & Dedup Bug (`ImportService.java:220` & `TransactionRepository.java:56`):**
   - `ImportService` stamped `LocalDateTime.now()` as `tx_date`, and `findFingerprintDuplicates()` queried `datetime('now', '-2 hours')`, breaking historical Gmail/CSV/PDF backfills and cross-channel deduplication.
2. **Category Aggregation Bug (`FinanceEngine.java:31`):**
   - `categoryBreakdown()` omitted `AND type='EXPENSE'`, causing `INCOME` and `TRANSFER` records to inflate category spend and budget actuals.
3. **Type Precedence Bug (`SmsPatterns.java:108-123`):**
   - Checking `"credit"` before `"debited"` misclassified `"Credit Card ... debited"` alerts as `INCOME`.
4. **Silent Simulation Masking (`MailboxService.java:86,120,181,211`):**
   - OAuth/Gmail failures silently invoked `performSimulationSync()`, inserting fake HDFC/ICICI entries with `"status": "SUCCESS"`.
5. **Runway Fabrication (`DashboardService.java:68`):**
   - `runway()` computed `liquidAssets = savings + 3 * income` rather than using real account balances or budget/bill commitments.
6. **Hybrid RAG & Checkstyle Constraints:**
   - Hibernate `ddl-auto=validate` rejects `@Entity` mappings on SQLite `FTS5` virtual tables, and `AI_PROVIDER=none` must degrade cleanly offline without external vector DBs.
   - `tx_date` mixed ISO `'T'` (JPA) and space `' '` (`ImportService`), corrupting SQLite `LIKE`/`>=` queries.
   - `ISS-002` (hardcoded fallback secrets) and `ISS-003` (`clean-on-validation-error: true`) pose immediate security/data-loss hazards.

---

## 2. Round C — Resolved Architectural & Product Decisions

| Decision ID | Topic | Resolution | Owner |
|---|---|---|---|
| **DEC-006** | Accounting, Refunds, Transfers & Safe-to-Spend | Filter `type='EXPENSE'` + `status='CONFIRMED'` in spend queries; exclude `TRANSFER` (CC bill payments & default ATM withdrawals, with 1-click ATM expense toggle) & `INVESTMENT`; net same-period linked `REFUND`s while preserving closed-period history; compute 3-mode deterministic Safe-to-Spend (`BALANCE_BACKED`, `CASHFLOW_ESTIMATE`, `UNCONFIGURED`) without subtracting planned budgets from liquid cash. | Product Owner + Solution Architect |
| **DEC-007** | SQLite Concurrency, Canonical Dates & `V12`–`V15` Schema | Enable WAL mode, `busy_timeout=5000`, `foreign_keys=ON`, `maximum-pool-size=4`; standardize `tx_date` as `'yyyy-MM-dd HH:mm:ss'` via JPA `@Converter` + half-open range bounds; fix `ISS-003` (`clean-on-validation-error=false`, `validate-on-migrate=true`); add `V12` (account balances, card links, tx_hash/refunds/splits, multi-account mailbox, doc extracted text), `V13` (`bills`), `V14` (`transaction_splits`, `tags`/`transaction_tags`, `duplicate_candidates`, `ingestion_cursors`), `V15` (`document_chunks` + `document_chunks_fts` excluded from JPA). | Database Engineer + Solution Architect |
| **DEC-008** | Modular Ingestion, PDF/CSV, 3-Tier Confidence & Rule Learning | Implement `IngestionParser` SPI (`IndianBankSmsParser`, `CsvStatementParser`, `PdfStatementParser` via PDFBox, `EmailAlertAndBillParser`); parse real `tx_date`; enforce 3-tier confidence (`CONFIRMED >= 0.85`, `NEEDS_REVIEW 0.55–0.84`, `FAILED < 0.55`); cap batch AI fallback (`<= 25` + circuit breaker); retire automatic noisy rule creation on ingest and enable post-confirmation `PATCH /api/v1/transactions/{id}` feedback loop; remove silent `performSimulationSync()`. | Backend Tech Lead + Data Ingestion Engineer |
| **DEC-009** | Hybrid RAG (Type A/B/C) & Grounding | Unify assistant endpoints behind `QueryIntentRouter` + `DatePeriodParser` (India FY Apr–Mar) + `FinanceEngine` SQL (Type A) + SQLite `FTS5` BM25 + lexical/embedding RRF rerank (Type B/C) + `NumericGroundingVerifier`; persist `ConversationFilterState` for safe multi-turn inheritance; wrap retrieved chunks in `<untrusted_evidence>` delimiters; return structured `citations` (`transactions[]`, `documents[]`) and `appliedScope`. | AI/RAG Architect |
| **DEC-010** | Security, Token Encryption & Optional API Token Auth | Fix `ISS-002` (remove hardcoded secrets); encrypt OAuth tokens with AES-256-GCM (`APP_TOKEN_ENCRYPTION_KEY`); add single-use OAuth `state` + configurable redirect URL; revoke tokens + support purge on disconnect; keep tokens out of `ExportService`; implement `app.auth.mode=none|token` (`X-Api-Key`/`Bearer`); fix `ISS-004` DTO leaks. | Security Reviewer + Backend Tech Lead |

---

## 3. Round D — Consensus Verification Checklist

- [x] **Problem Fit:** Solves automatic multi-channel capture, Indian FY/INR reporting, Safe-to-Spend clarity, and evidence-backed Hybrid RAG Q&A.
- [x] **Architecture Consistency:** Reuses Spring Boot 3.4.4, SQLite + Flyway, `FinanceEngine`, `AssistantLlm`, React 19 + TanStack Query + `client.ts`; avoids unnecessary external vector DBs or breaking local/Android/Capacitor clients.
- [x] **Data Integrity:** Resolves `tx_date` drift, split double-counting (`COALESCE` / split-sum invariant), cross-channel dedup without colliding identical same-day purchases, and unsafe Flyway flags (`ISS-003`).
- [x] **Security:** Removes hardcoded keys (`ISS-002`), encrypts OAuth tokens, hardens OAuth CSRF `state`, defends against email/PDF prompt injection, and validates PDF/CSV uploads.
- [x] **UI/API Alignment & Testability:** Every metric, period filter, 3-tier review/duplicate flow, split form, and RAG citation maps directly to typed DTOs and deterministic golden-dataset tests.
