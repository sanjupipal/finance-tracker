# Engineering Decision Log

> Record architectural and engineering decisions using [architecture-decision.md](file:///home/sanju/Desktop/FNC-app/.claude/templates/architecture-decision.md). Only `solution-architect` (or User for major/breaking decisions) may mark a decision `Approved`.

---

## DEC-001: Dual Persistence (Spring Data JPA + Legacy JdbcTemplate) with SQLite + Flyway

- Date: 2024-01-15 (verified against source 2026-12-11)
- Note (2026-12-18): the code now runs on PostgreSQL 16, not SQLite. SQLite references in this log are historical; no ADR recording the switch was found under DEC-001.
- Status: Approved
- Owner: Solution Architect
- Context: Application runs as a single-node household monolith with SQLite persistence.
- Problem: Support typed CRUD entities without losing `JdbcTemplate` flexibility for financial aggregations and dynamic search.
- Options considered:
  1. Pure `JdbcTemplate` — verbose CRUD boilerplate.
  2. Spring Data JDBC — no SQLite dialect support.
  3. Spring Data JPA (`SQLiteDialect`, `ddl-auto=validate`) + `JdbcTemplate` for reporting/import (`JdbcRepositoriesAutoConfiguration` excluded).
- Decision: Option 3 — dual repository layer governed by Flyway SQL migrations.
- Reasoning: Preserves SQLite as single source of truth while giving services typed JPA repositories.
- Consequences: Every schema change requires a versioned Flyway migration matching JPA entity mappings exactly; `FinanceEngine` remains `JdbcTemplate`-bound.
- Related files:
  - `src/main/java/com/financetracker/ai/FinanceTrackerApplication.java`
  - `src/main/resources/application.yml`
  - `src/main/resources/db/migration/`

---

## DEC-002: Versioned `/api/v1` JSON Contract Alongside Legacy `/assistant/ask` and SSR

- Date: 2024-01-15 (verified against source 2026-12-11)
- Status: Approved
- Owner: Solution Architect
- Context: Application migrated primary UI from Thymeleaf SSR (`:8080`) to React SPA (`:3000`).
- Problem: Decouple the React SPA from HTML scraping without breaking existing SSR or assistant clients.
- Options considered:
  1. Remove Thymeleaf SSR immediately — risks breaking fallback UI.
  2. Serve typed JSON REST endpoints under `/api/v1/*` while preserving `/assistant/ask` and Thymeleaf controllers.
- Decision: Option 2 — canonical `/api/v1/*` REST API with preserved `/assistant/ask` and SSR.
- Reasoning: Enables clean React + TanStack Query integration with zero backward-compatibility breakage.
- Consequences: Controllers must remain thin and use DTOs (`ApiController` follows this; `CreditCardController` and `MailboxController` have open debt in `ISS-004`).
- Related files:
  - `src/main/java/com/financetracker/ai/controller/api/ApiController.java`
  - `src/main/java/com/financetracker/ai/controller/AssistantController.java`

---

## DEC-003: Read-Only `AssistantLlm` Abstraction with Deterministic Financial Priority

- Date: 2024-01-15 (updated for OpenRouter/OpenCode reality 2026-12-11)
- Status: Approved
- Owner: Solution Architect
- Context: Household finance totals and transaction integrity cannot depend on probabilistic LLM behavior or model server availability.
- Problem: Integrate LLM classification and Q&A while guaranteeing exact `BigDecimal` math and zero AI-driven DB corruption.
- Options considered:
  1. Direct LLM tool-calling with write access — unsafe for financial ledger integrity.
  2. Read-only `AssistantLlm` (`openrouter` | `opencode` | `none`) with `FinanceEngine` owning all math and `tools-enabled: false` on OpenCode.
- Decision: Option 2 — deterministic calculations first, read-only LLM fallback/polishing, graceful offline degradation.
- Reasoning: Guarantees exact `HALF_UP` arithmetic and uninterrupted operation when external LLM providers are unreachable.
- Consequences: Any new AI provider must implement `AssistantLlm` without write tools.
- Related files:
  - `src/main/java/com/financetracker/ai/ai/llm/AssistantLlm.java`
  - `src/main/java/com/financetracker/ai/ai/openrouter/OpenRouterAssistantLlm.java`
  - `src/main/java/com/financetracker/ai/ai/opencode/OpenCodeAssistantLlm.java`
  - `src/main/java/com/financetracker/ai/domain/engine/FinanceEngine.java`

---

## DEC-004: Centralized Frontend HTTP Client with `credentials: 'same-origin'`

- Date: 2026-10-03 (verified against source 2026-12-11)
- Status: Approved
- Owner: Frontend Technical Lead
- Context: React SPA runs on `:3000` (Nginx), `:5173` (Vite proxy), or Capacitor/Tailscale origins against a no-auth Spring Boot backend.
- Problem: Prevent CORS credential rejections and scattered raw `fetch()` calls across UI components.
- Options considered:
  1. Per-component `fetch()` calls — inconsistent error handling and CORS behavior.
  2. Centralized `frontend/src/services/http/client.ts` with `credentials: 'same-origin'` and typed `ApiError`.
- Decision: Option 2 — all API calls route through `client.ts` and `frontend/src/services/api/*`.
- Reasoning: Aligns with backend `CorsConfig` (`allowCredentials(false)`, `allowedOriginPatterns("*")`) and ensures uniform error mapping.
- Consequences: Components never invoke raw `fetch()`.
- Related files:
  - `frontend/src/services/http/client.ts`
  - `src/main/java/com/financetracker/ai/config/CorsConfig.java`

---

## DEC-005: `.claude` Multi-Agent Governance & Persistent Memory Architecture

- Date: 2026-12-11
- Status: Approved
- Owner: Solution Architect
- Context: Legacy `.claude/` config had duplicated `CLAUDE.md` sections, `developer` vs specialist overlap, stale tech facts, broken `docs/*` links, and no persistent memory.
- Problem: Establish a maintainable, Claude Code-compatible AI engineering organization with persistent cross-session memory.
- Options considered:
  1. Keep ad-hoc 15 agents and duplicated `CLAUDE.md`.
  2. Standardize 14 governed agents (retiring `developer` into backend/frontend/database specialists), 8 updated skills, centralized `.claude/governance/` & `.claude/templates/`, and `.claude/MEMORY.md` + `.claude/memory/*`.
- Decision: Option 2 — structured `.claude/` organization aligned with [DECISION_MATRIX.md](file:///home/sanju/Desktop/FNC-app/.claude/governance/DECISION_MATRIX.md).
- Reasoning: Eliminates context bloat, resolves authority conflicts, and ensures fresh sessions inherit verified facts.
- Consequences: Agents and skills reference `.claude/governance/` and `.claude/memory/` as single sources of truth.
- Related files:
  - `CLAUDE.md`
  - `.claude/CLAUDE.md`
  - `.claude/MEMORY.md`
  - `.claude/governance/DECISION_MATRIX.md`

---

## DEC-006: Accounting Separation, Refund Netting & 3-Mode Safe-to-Spend

- Date: 2026-12-11
- Status: Approved
- Owner: Product Owner & Solution Architect
- Context: `FinanceEngine.categoryBreakdown()` omitted `type='EXPENSE'`, `DashboardService.runway()` fabricated `3 * income`, and transfers/CC bill payments/refunds lacked separation.
- Problem: Prevent double counting and synthetic balances across Indian household workflows (CC bills, UPI/bank transfers, ATM withdrawals, cross-period refunds).
- Decision:
  1. Expense & budget aggregations count `CONFIRMED` `EXPENSE` rows (split-aware via `transaction_splits`) and exclude `TRANSFER`, `INVESTMENT`, and CC bill payments.
  2. ATM withdrawals default to `TRANSFER` (1-click review toggle to `EXPENSE`).
  3. Linked `REFUND`s net against same-period `netExpense` while keeping closed historical periods immutable and exposing `priorPeriodRefunds`.
  4. Safe-to-Spend operates in 3 explicit modes: `BALANCE_BACKED`, `CASHFLOW_ESTIMATE`, and `UNCONFIGURED` (`null`), never clamping negative values to zero or double-subtracting planned budgets.
- Related files:
  - `src/main/java/com/financetracker/ai/domain/engine/FinanceEngine.java`
  - `src/main/java/com/financetracker/ai/service/DashboardService.java`
  - `src/main/java/com/financetracker/ai/service/BudgetService.java`

---

## DEC-007: SQLite WAL Concurrency, Canonical `tx_date` & `V12`–`V15` Schema

- Date: 2026-12-11
- Status: Approved
- Owner: Database Engineer & Solution Architect
- Context: SQLite lacked WAL/busy_timeout, JPA vs `JdbcTemplate` disagreed on `tx_date` (`T` vs `' '`), and `application.yml` had `clean-on-validation-error: true`.
- Problem: Prevent `SQLITE_BUSY`, range-query mismatches, and Hibernate `ddl-auto=validate` conflicts when adding bills, splits, tags, dedup candidates, and FTS5 chunks.
- Decision:
  1. Enable SQLite `WAL`, `busy_timeout=5000`, `foreign_keys=ON`, `synchronous=NORMAL`, Hikari `maximum-pool-size=4`.
  2. Standardize `tx_date` as `'yyyy-MM-dd HH:mm:ss'` via JPA `@Converter` + half-open range queries (`>=` and `<`).
  3. Fix `ISS-003` (`validate-on-migrate=true`, `out-of-order=false`, `clean-on-validation-error=false`).
  4. Add Flyway `V12`–`V15`; keep `document_chunks_fts` (SQLite FTS5) strictly outside JPA (`JdbcTemplate`-only) so `ddl-auto=validate` passes.
- Related files:
  - `src/main/resources/application.yml`
  - `src/main/resources/db/migration/`

---

## DEC-008: Modular Ingestion SPI, 3-Tier Confidence & User-Driven Rule Learning

- Date: 2026-12-11
- Status: Approved
- Owner: Backend Technical Lead & Data Ingestion Engineer
- Context: `ImportService` stamped `LocalDateTime.now()`, `SmsPatterns` misclassified CC debits as income, CSV/PDF parsers were absent, and `MailboxService` silently fell back to fake simulation sync.
- Problem: Deliver reliable, idempotent multi-channel ingestion without blocking HTTP batches on slow LLMs or polluting rules.
- Decision:
  1. Introduce pluggable parsers (`IndianBankSmsParser`, `CsvStatementParser`, `PdfStatementParser` via PDFBox with in-memory password unlock, `EmailAlertAndBillParser`).
  2. Extract actual `tx_date` and `reference_id`; enforce 3-tier confidence (`CONFIRMED >= 0.85`, `NEEDS_REVIEW 0.55–0.84`, `FAILED < 0.55`) and `duplicate_candidates` staging.
  3. Cap batch `AiClassifier` fallback (`<= 25` + circuit breaker); retire automatic noisy rule creation during ingest in favor of explicit user-correction rule learning (`PATCH /api/v1/transactions/{id}`).
  4. Remove silent `performSimulationSync()` fallback from production sync paths.
- Related files:
  - `src/main/java/com/financetracker/ai/service/ImportService.java`
  - `src/main/java/com/financetracker/ai/service/MailboxService.java`
  - `src/main/java/com/financetracker/ai/rules/SmsPatterns.java`

---

## DEC-009: Hybrid RAG (Type A/B/C), FTS5 Retrieval & Grounding Verifier

- Date: 2026-12-11
- Status: Approved
- Owner: AI/RAG Architect
- Context: `AssistantService` used brittle keyword matching without document search, FY awareness, citations, or prompt-injection isolation.
- Problem: Answer structured, document, and hybrid questions accurately using live ledger + document evidence even when offline.
- Decision:
  1. Route queries across Type A (deterministic SQL/`FinanceEngine`), Type B (`document_chunks_fts` BM25 + optional vector RRF/rerank), and Type C (scoped SQL + document evidence).
  2. Persist `ConversationFilterState` per conversation for safe multi-turn period/entity inheritance.
  3. Wrap retrieved text in `<untrusted_evidence>` tags and post-check LLM prose with `NumericGroundingVerifier` (falling back to deterministic template if mismatch or `AI_PROVIDER=none`).
  4. Return structured `citations` (`transactions[]`, `documents[]`), `appliedScope`, `metrics[]`, and optional `chart`.
- Related files:
  - `src/main/java/com/financetracker/ai/service/assistant/FinancialAssistantService.java`
  - `src/main/java/com/financetracker/ai/ai/assistant/AssistantService.java`

---

## DEC-010: Security Hardening, Encrypted OAuth Tokens & Optional API Token Auth

- Date: 2026-12-11
- Status: Approved
- Owner: Security Reviewer & Backend Technical Lead
- Context: `application*.yml`/`docker-compose.yml` contained hardcoded fallback credentials (`ISS-002`), `mailbox_connections` stored plaintext tokens, OAuth lacked `state`, and `CreditCardController`/`MailboxController` returned entities (`ISS-004`).
- Problem: Protect sensitive OAuth/financial data without breaking local dev, Vite/Nginx, Capacitor iOS, or Android SMS sync.
- Decision:
  1. Remove all hardcoded credential defaults (`ISS-002`).
  2. Encrypt OAuth tokens at rest via AES-256-GCM JPA `@Converter` (`APP_TOKEN_ENCRYPTION_KEY`); add single-use OAuth `state`, configurable redirect base URL, and token revocation + data purge on disconnect; keep tokens excluded from `ExportService`.
  3. Support `app.auth.mode=none|token` (`X-Api-Key` / `Bearer` token filter, defaulting `none` locally/in tests).
  4. Replace raw entity / `Map` contracts in controllers (`ISS-004`) with validated `record` DTOs.
- Related files:
  - `src/main/resources/application.yml`
  - `src/main/java/com/financetracker/ai/service/MailboxService.java`
  - `src/main/java/com/financetracker/ai/controller/OAuthCallbackController.java`
