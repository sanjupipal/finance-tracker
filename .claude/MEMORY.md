# Finance Tracker AI — Persistent Project Memory Index

> **Central memory index for Claude Code sessions.** Read this file at session start, then load only the specific `memory/*.md` files needed for the task. Keep this index concise; put detailed facts in `.claude/memory/`.

---

## 1. Project Identity & Purpose
**Finance Tracker AI** is a monolithic two-person household (`P01` / `P02`) personal finance application featuring income/expense tracking, SMS & Gmail financial ingestion, rule-first + LLM classification, deterministic `BigDecimal` financial calculations, zero-base budgeting, investments, goals, credit card recommendations, recurring subscription detection, and an AI financial assistant.

## 2. Current Project Status (Verified 2026-12-13)
- **Active Branch:** `main` (evolved on top of `bc40633`).
- **UI Surfaces:** React 19 SPA (`:3000` via Nginx, primary UI — includes 7-step Bank/Card Statement Upload Wizard, `Sources -> Automated Gmail Mailbox Sync`, `Settings` 15-section Searchable Configuration Center w/ theme/formatting persistence, Rule Tester/Audit/Rollback, Manifested Backups & Encrypted Bank PDF Vault), JSON REST API (`/api/v1/*`), and legacy `/assistant/ask`.
- **Build & Test Verification (Latest Run):**
  - Backend tests & static analysis: **99/99 PASS** (`0` failures, `0` errors, `0` skipped), `:jacocoTestReport`, `:checkstyleMain`, and `:checkstyleTest` all **PASS** (`rm -f ':memory:?cache=shared' build/test-gmail-intel.db* && ./gradlew clean test checkstyleMain checkstyleTest --offline --no-daemon`).
  - Frontend tests & checks: **20/20 PASS** across **5 files** (`npm test`), `npm run lint` **PASS**, `npm run build` (`tsc -b && vite build`) **PASS**.
  - Docker Compose: `docker compose up -d --build` **PASS**; `finance-tracker-backend` (non-root `appuser` `uid=10001`, `:8080`, Flyway `V20`, `tesseract 4.1.1`) & `finance-tracker-frontend` (`:3000`) both **healthy**; live `/api/v1/settings-center/overview`, `/diagnostics`, `/user-preferences`, and `/rules/audit` verified.
- **Documentation Sets:** [STATEMENT_ENGINE_DOCS/README.md](file:///home/sanju/Desktop/FNC-app/STATEMENT_ENGINE_DOCS/README.md) · [PHASE2_VALIDATION_REPORTS/README.md](file:///home/sanju/Desktop/FNC-app/PHASE2_VALIDATION_REPORTS/README.md) · [GMAIL_FINANCIAL_SECURITY_DOCS/20_FINAL_PRODUCTION_SIGN_OFF.md](file:///home/sanju/Desktop/FNC-app/GMAIL_FINANCIAL_SECURITY_DOCS/20_FINAL_PRODUCTION_SIGN_OFF.md) · [SETTINGS_CENTER_DOCS/06_FINAL_SETTINGS_SIGN_OFF.md](file:///home/sanju/Desktop/FNC-app/SETTINGS_CENTER_DOCS/06_FINAL_SETTINGS_SIGN_OFF.md).
- **Note on Drift:** Root `README.md` (Oct 17) and `AGENTS.md` (Oct 4) predate the Oct 17–24 feature additions (`V8`–`V11`, OpenRouter, Budgets, Mailbox/Gmail, Credit Cards, Subscriptions, Capacitor iOS, Android SMS sync, and `DashboardServiceTest` fix). Verified source code is authoritative.

## 3. High-Level Tech Stack
- **Backend:** (`Backend/`) Java 17, Spring Boot 3.4.4, Gradle 8.14.5, Spring Data JPA + Hibernate `PostgreSQLDialect` + `JdbcTemplate`, PostgreSQL 16 (driver `42.7.5`), Flyway (`V1`–`V26`, `tsvector` search), Spring Security + Spring Session JDBC, Apache PDFBox `3.0.3`, Apache POI `5.3.0`, Apache Commons CSV `1.12.0`, Lombok, Jakarta Validation.
- **Frontend:** React 19.3.0, TypeScript 5.9.3, Vite 8.3.2, TanStack Query 5.102.8, React Hook Form 7.89.0, Zod 4.6.5, React Router DOM 7.18.4, Capacitor 8.5.3 (`@capacitor/core`, `@capacitor/ios`), Vitest 4.1.11.
- **AI Providers (`AssistantLlm`):** `openrouter` (default), `opencode` (`opencode serve` `:4096`, `tools-enabled: false`), or `none` (deterministic only).
- **Containers:** `backend` (`eclipse-temurin:17-jdk/jre-jammy`, `:8080`) and `frontend` (`node:22-alpine` → `nginx:alpine`, `:3000`).

## 4. Architectural Overview
- Monolith layered as `Controller → Service → Repository (JPA + JdbcTemplate) → PostgreSQL`.
- Two REST API namespaces: `/api/v1/*` (`ApiController`, `CreditCardController`, `MailboxController`, `FloatingChatController`) and legacy `/assistant/ask` (`AssistantController`).
- Companion clients/scripts: `android-sms-sync/` (Android app) and `scripts/` (`extract_sms.py`, `android_sms_sync.py`) for SMS ingestion.

## 5. Important Development Conventions
- Checkstyle limit: max 300 lines per Java file, no unused imports, no star imports (`checkstyle.xml`).
- DTO boundary: validated Java `record` DTOs via `DtoMapper`; no business logic in controllers.
- Frontend API calls go exclusively through `frontend/src/services/http/client.ts` (never raw `fetch()` in components); handle `LoadingState`, `ErrorState`, `EmptyState`.
- Governance & roles: [DECISION_MATRIX.md](file:///home/sanju/Desktop/FNC-app/.claude/governance/DECISION_MATRIX.md), [DEFINITION_OF_READY.md](file:///home/sanju/Desktop/FNC-app/.claude/governance/DEFINITION_OF_READY.md), [DEFINITION_OF_DONE.md](file:///home/sanju/Desktop/FNC-app/.claude/governance/DEFINITION_OF_DONE.md).

## 6. Critical Business Invariants
1. **Money Math:** `BigDecimal` + `RoundingMode.HALF_UP` only in `FinanceEngine` and services; AI never computes totals or mutates the database.
2. **Schema Truth:** PostgreSQL 16 with `spring.jpa.hibernate.ddl-auto=validate`; never edit applied Flyway migrations (`V1`–`V26`); add new `V<n>__desc.sql` files only.
3. **Rule-First Ingestion & 3-Tier Confidence:** Deterministic SMS/CSV/PDF/Email parsers + SHA-256 deduplication (`raw_messages`, `duplicate_candidates`) run before AI classification fallback; low-confidence items enter `NEEDS_REVIEW`.
4. **Opt-In Token Auth & Encrypted OAuth Tokens:** Optional `APP_AUTH_MODE=token` (`ApiTokenAuthFilter`), AES-256-GCM encryption at rest (`TokenCryptoService` / `EncryptedTokenConverter` via `APP_TOKEN_ENCRYPTION_KEY`), sanitized FTS5 chunks + `NumericGroundingVerifier`.

## 7. Key Engineering Decisions
- `DEC-001` (Approved): Dual JPA + JdbcTemplate persistence with SQLite + Flyway.
- `DEC-002` (Approved): Versioned `/api/v1` JSON REST contract alongside `/assistant/ask` and SSR.
- `DEC-003` (Approved): Read-only `AssistantLlm` abstraction (`openrouter` / `opencode` / `none`) with deterministic priority.
- `DEC-004` (Approved): Centralized frontend HTTP client (`client.ts`) with `credentials: 'same-origin'`.
- `DEC-006` (Approved): Accounting separation (exclude transfers/CC bill payments/investments, split-aware expenses, same-period refund netting) & 3-mode `SafeToSpendCalculator`.
- `DEC-007` (Approved): SQLite FTS5 (`document_chunks_fts`) coexists with Hibernate `ddl-auto=validate` via `individually` metadata extraction strategy.
- `DEC-008` (Approved): 3-tier confidence thresholds, deterministic duplicate detection (`duplicate_candidates`), CSV (`commons-csv`) & PDF (`pdfbox`) parsers.
- `DEC-009` (Approved): Hybrid RAG (`QueryIntentRouter` Type A/B/C, `HybridDocumentRetriever`, `NumericGroundingVerifier`, prompt-injection barriers).
- `DEC-010` (Approved): Token auth gate (`app.auth.mode=token|none`), AES-256-GCM OAuth token encryption, Nginx/backend security headers.
- `DEC-011` (Approved): Modular Staged Statement Ingestion Engine (`FileValidationService`, `StatementParserRegistry`, PDF coordinate + OCR + opt-in AI fallback, `StatementDedupService`, `StatementReconciliationService`, `V18` `statement_imports`/`statement_import_rows`, 7-step `StatementWizard`).
- `DEC-012` (Approved): Complete Gmail Sync (`maxResults=500` unbounded `nextPageToken`, `historyId` incremental sync + 404 fallback, recursive MIME/HTML tables, `attachments.get`), 28-type Financial Email Intelligence Engine (`FlowDirection` + `EconomicClass`, multi-amount disambiguator), Dedicated Encrypted Bank PDF Password Vault (`APP_DOCUMENT_PASSWORD_KEY` domain-separated AES-256-GCM + key rotation), `OwnershipGuard`, non-root `Dockerfile` (`appuser`), and secretless `docker-compose.yml` + `.env.example`.
- `DEC-013` (Approved): Searchable 15-view Settings & Configuration Center (`V20` `user_preferences`, `household_preferences`, `notification_preferences`, `merchant_rule_history`), runtime-wired to `AutoReferenceService`, `TransactionIngestionWriter`, `StatementImportService`, `NetWorthService`, `BudgetService`, RAG indexing/retrieval, and React `UserPreferencesContext` (`[data-theme]`, `[data-density]`, `[data-motion]`, `[data-contrast]`, dynamic `formatINR` & `formatUserDate`).

## 8. Known Blockers & 9. Active Technical Debt
- **Resolved in v2 evolution:** `ISS-001` (Checkstyle offline), `ISS-002` (hardcoded fallback secrets), `ISS-003` (unsafe Flyway flags), `ISS-004` (entity exposure & hardcoded OAuth redirect).
- **Deprecated `@MockBean`** (`ISS-005`, Low) — used in `DashboardServiceTest.java`.
- **Stale Root Documentation & Prunable Git Worktree** (`ISS-006`, Low) — root `README.md` / `AGENTS.md` and `.claude/worktrees/ios-capacitor-worktree`.
- **Docker daemon & external credentials** (`ISS-007`, Env Limit) — host `/var/run/docker.sock` unavailable in this environment; live Google OAuth / Gmail sync and LLM streaming require runtime credentials.

## 10. Detailed Memory Index
| Document | Contents |
|---|---|
| [architecture.md](file:///home/sanju/Desktop/FNC-app/.claude/memory/architecture.md) | System layers, controllers, entities, AI pipeline, Nginx & Docker topology |
| [tech-stack.md](file:///home/sanju/Desktop/FNC-app/.claude/memory/tech-stack.md) | Verified runtime, library, tool, and container versions |
| [engineering-decisions.md](file:///home/sanju/Desktop/FNC-app/.claude/memory/engineering-decisions.md) | Formal ADR / Decision Log (`DEC-001`+) |
| [development-workflow.md](file:///home/sanju/Desktop/FNC-app/.claude/memory/development-workflow.md) | Verified build, test, run, migration, and Docker commands |
| [known-issues.md](file:///home/sanju/Desktop/FNC-app/.claude/memory/known-issues.md) | Tracked bugs, security/config debt, workarounds, and environment limits |
| [changelog.md](file:///home/sanju/Desktop/FNC-app/.claude/memory/changelog.md) | Meaningful updates to persistent project memory |

## Memory Update Policy
After completing meaningful work: (1) verify facts from source/command output, (2) distinguish **Verified** facts, **Approved** decisions, **Proposed** changes, and **Limitations**, (3) update affected `memory/*.md` + this index + `memory/changelog.md`, and (4) **never** store secrets, API keys, passwords, or private financial data.

> **Update 2026-12-18:** the database is PostgreSQL 16 + Flyway V26 (verified in `Backend/`). Sections 2 and 7 are dated snapshots; their SQLite and V20 wording is historical. See `memory/architecture.md` section 8.

> **Update 2026-12-19:** datasource is provider-independent with a zero-idle pool of 3 (not yet deployed). See `memory/architecture.md` section 9 and ISS-013.

> **Update 2026-12-19 (later):** production runs on Neon, not Cloud SQL. See `memory/architecture.md` section 10.
