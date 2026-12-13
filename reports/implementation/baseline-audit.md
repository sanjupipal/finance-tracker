# Baseline Implementation Audit Report (Phase 0)

- **Date:** 2026-12-11
- **Branch / Commit:** `main` (`bc40633`)
- **Purpose:** Establish verified baseline architecture, build/test health, and existing gaps before implementing the Axio-inspired expense intelligence and Hybrid RAG platform.

---

## 1. Baseline Health & Verification Results

| Check | Status | Observed Evidence |
|---|---|---|
| Backend compile & tests | **PASS** | `./gradlew clean test --offline --no-daemon` → **45/45** tests passed across 13 suites (0 failed, 0 skipped) |
| Frontend Vitest | **PASS** | `cd frontend && npm test` → **9/9** tests passed (`tests/api.test.ts`) |
| Frontend ESLint | **PASS** | `cd frontend && npm run lint` → 0 errors |
| Frontend production build | **PASS** | `cd frontend && npm run build` (`tsc -b && vite build`) → succeeded (`dist/` generated) |
| Docker Compose config | **PASS** | `docker compose config --quiet` → valid configuration (`backend` + `frontend`) |
| Checkstyle (`10.12.5`) | **BLOCKED (offline)** | `com.puppycrawl.tools:checkstyle:10.12.5` not in offline Gradle cache (`./gradlew checkstyleMain --offline` failed to resolve JARs) |
| Docker daemon runtime | **BLOCKED (daemon off)** | `docker info` failed: `/var/run/docker.sock` not present |

---

## 2. Existing Subsystem Audit (Source-Verified)

### 2.1 Backend & Persistence
- **Stack:** Java 17, Spring Boot 3.4.4, Gradle 8.14.5, SQLite JDBC `3.45.1.0`, Flyway `V1`–`V11`, Spring Data JPA (`SQLiteDialect`, `ddl-auto=validate`) + legacy `JdbcTemplate` (`FinanceEngine`, `TransactionRepository`, `ReferenceRepository`).
- **Existing Entities (`13`):** `Person`, `Account`, `Transaction`, `Category`, `MerchantRule`, `RawMessage`, `ImportBatch`, `Goal`, `Investment`, `Budget`, `CreditCard`, `MailboxConnection`, `FinancialSourceDocument`, `ChatConversation`, `ChatMessage`.
- **Pre-existing Defects & Gaps Identified:**
  1. **Accounting / Aggregation Bug:** `FinanceEngine.categoryBreakdown()` sums all `CONFIRMED` transactions for `yearMonth` without filtering `type='EXPENSE'`, mixing `INCOME`/`TRANSFER` rows into category spend.
  2. **Transfer / Refund Double-Counting:** `transactions` has `type` (`EXPENSE`, `INCOME`, `INVESTMENT`, `TRANSFER`, `REFUND`), `BudgetService` and `FinanceEngine` do not exclude internal transfers / credit-card bill payments from net expense or link refunds (`linked_transaction_id`) to original expenses.
  3. **No Bills / Recurring Obligations Model:** `SubscriptionService.detectSubscriptions()` only inspects repeated merchant expenses in-memory; there is no persisted `bills` / obligations entity, due dates, payment matching, or safe-to-spend obligation deduction.
  4. **Import Timestamp & Reference Limitations:** `ImportService.processOne()` records `LocalDateTime.now()` as `txDate` instead of extracting the transaction date from the SMS/email text, and lacks `reference_id` / `tx_hash` idempotency keys and PDF/statement attachment extraction.
  5. **Gmail Sync Behavior:** `MailboxService.handleOAuthCallback()` and `sync()` silently fall back to `performSimulationSync()` (inserting fake HDFC/ICICI simulation records) on token errors or `enc_token_*`, masking real failures; `access_token` / `refresh_token` are stored plaintext in `mailbox_connections`.
  6. **Controller / DTO Debt (`ISS-004`):** `CreditCardController` and `MailboxController` return JPA entities directly and accept untyped `Map` bodies; `OAuthCallbackController` hardcodes `http://localhost:3000/mailbox`.
  7. **Unsafe Config Defaults (`ISS-002`, `ISS-003`):** `application.yml` and `docker-compose.yml` embed non-empty fallback strings for `OPENROUTER_API_KEY` and Google OAuth credentials, and `application.yml` sets `spring.flyway.validate-on-migrate: false` and `clean-on-validation-error: true`.
  8. **Authentication:** No authentication/authorization layer exists (`Spring Security` not on classpath); acceptable only on explicit local boundary unless user-scoped/API auth is added cleanly.

### 2.2 Existing AI & RAG Subsystem
- **Current Components:** `AssistantLlm` (`OpenRouterAssistantLlm` default, `OpenCodeAssistantLlm` with `tools-enabled: false`, or `none`), `AiClassifier`, `AssistantService`, `FinancialAssistantService`, `ConversationService`, `AssistantToolConfiguration`.
- **Critical Gaps vs. Hybrid RAG Requirements:**
  1. **No Vector / Hybrid Document Index:** `FinancialSourceDocument` rows store only `extraction_metadata` text — there is no document text chunking, TF-IDF/embedding vector indexing, BM25/keyword index, or reranker.
  2. **Naive Query Routing:** `AssistantService.ask()` uses basic `String.contains(...)` checks (`categor`, `summar`, `transaction`) and misses FY queries (Apr–Mar), period comparisons (`last 3 months`, `shopping vs travel`), refunds, bills due in 15 days, recurring subscriptions, safe-to-spend estimates, and "why did spending increase?" explanations.
  3. **No Grounded Evidence Citations:** Responses return raw `toString()` maps/lists or unformatted text without structured transaction IDs, document IDs, date ranges, or inclusion/exclusion rules.
  4. **Unused Tool Beans:** `AssistantToolConfiguration` defines 3 `@Bean Function` tools from the removed Spring AI setup, not invoked by `FinancialAssistantService`.
  5. **Prompt Injection Defense Missing for Retrieved Docs:** `FinancialAssistantService` checks output for code snippets, but does not wrap retrieved email/document excerpts as untrusted data or sanitize embedded instructions.

### 2.3 Frontend & Companion Apps
- **Frontend (`frontend/src/`):** React 19.3.0, TypeScript 5.9.3, Vite 8.3.2, TanStack Query 5.102.8, RHF + Zod, Capacitor 8.5.3. 13 routes implemented under `<AppShell />`.
- **Gaps:**
  1. `DashboardPage` only supports current month (`currentYearMonth()`), lacks period selectors (Day/Week/Month/Quarter/FY/Custom), previous-period deltas, safe-to-spend, upcoming bills, recurring obligations, account overview, and AI insights.
  2. `TransactionsPage` lacks date-range/type/account/status filtering, inline editing, category correction feedback (learning merchant rules), splitting, bulk categorization, and source-document inspection.
  3. `AssistantPage` shows a single question/answer box (`POST /assistant/ask`) without multi-turn chat history, suggested prompts, citations/evidence drawer, or visual breakdowns.
  4. `ImportPage` / `MailboxPage` lack CSV/PDF statement upload parsing feedback, explicit connector consent/retention controls, and duplicate-candidate visibility.
- **Companion (`android-sms-sync/`, `scripts/`):** Kotlin Android SMS sync worker (`SmsSyncWorker.kt`, `SmsReceiver.kt`, `ApiService.kt`) posting to `/api/v1/import/android`; Python scripts `extract_sms.py` and `android_sms_sync.py`.

---

## 3. Memory Accuracy Verification
- `.claude/MEMORY.md` and `.claude/memory/*` (restructured on 2026-12-11) match the verified baseline (`Java 17`, `Spring Boot 3.4.4`, `Gradle 8.14.5`, `V1`–`V11`, `45/45` backend tests, `9/9` frontend tests, `openrouter`/`opencode`/`none`).
- Root `README.md` and `AGENTS.md` remain older historical docs and should not override verified code facts.
