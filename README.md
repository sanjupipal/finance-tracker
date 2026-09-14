# Finance Tracker AI

A monolithic, server-rendered **household finance management web application** for two-person
income/expense tracking, with SMS/notification message ingestion, a rule-first + Spring AI
classification pipeline, deterministic `BigDecimal` financial calculations, investment & goal
tracking, a conversational AI assistant (full page + global floating widget), and JSON backup —
all persisted in local **SQLite** via **Flyway** migrations.

**Stack:** Java 21 · Spring Boot 3.4.4 · Spring AI 1.0.0 · Gradle Wrapper · SQLite + Flyway ·
Spring Data JDBC excluded in favour of lightweight `JdbcTemplate` repositories ·
Thymeleaf + Tailwind (CDN) + Alpine.js + Chart.js 4.4 · No Node.js / no SPA / no microservices.

---

## Table of Contents

1. [Quick Start](#1-quick-start)
2. [Features & Functionalities](#2-features--functionalities)
3. [High-Level Design (HLD)](#3-high-level-design-hld)
4. [Low-Level Design (LLD)](#4-low-level-design-lld)
5. [Database Schema](#5-database-schema)
6. [Message Ingestion Pipeline](#6-message-ingestion-pipeline)
7. [AI Integration](#7-ai-integration)
8. [UI / Design System](#8-ui--design-system)
9. [Configuration](#9-configuration)
10. [Verification & Testing](#10-verification--testing)
11. [Project Structure](#11-project-structure)
12. [Future Possibilities](#12-future-possibilities)

---

## 1. Quick Start

### Prerequisites

- **Java 21** (the wrapper build requires it; a system JDK 17 will fail with
  `invalid source release: 21`). Example:
  `export JAVA_HOME=/path/to/jdk-21`
- No database server needed — SQLite file `finance-tracker-ai.db` is created in the
  working directory on first run; Flyway `V1` + `V2` migrations apply automatically.

### Run

```bash
./gradlew clean build          # compile + package (skip tests with -x test)
./gradlew bootRun              # start; serves http://localhost:8080
```

On WSL bind-mounted checkouts (`/mnt/c/...`) Gradle file locks can stall; if so use:

```bash
export GRADLE_USER_HOME=/tmp/gradle-home
./gradlew clean build -x test --no-daemon --project-cache-dir /tmp/fnc-cache
```

### Seed data

`V2__seed_data.sql` loads persons `P01/P02` (₹1.8L / ₹1.4L monthly income), three HDFC/ICICI
accounts, 13 categories (+`INC01` salary, `TRF01` transfer), the `G01` Home Down Payment goal
(₹4.5L / ₹30L), and four merchant rules (Zomato, Swiggy, Nippon, Tanishq).

---

## 2. Features & Functionalities

| # | Area | What it does | Entry point |
|---|------|--------------|-------------|
| 1 | Dashboard (`/`, `/dashboard`) | Monthly income / expense / savings / savings-rate KPI cards, Chart.js bar + doughnut of category spend, goal progress, recent transactions | `DashboardController`, `DashboardService`, `FinanceEngine` |
| 2 | Transactions (`/transactions`) | Filterable table (latest 200) + inline manual creation (amount, type, merchant, category, person, account, notes) | `AppPageController`, `ActionController#create` |
| 3 | Import (`/import`) | Paste multi-line SMS blocks or upload `.txt`/`.csv`; shows per-batch stats (total/confirmed/review/ignored/duplicate/failed) and batch history | `ActionController#importPaste/importUpload`, `ImportService` |
| 4 | Review queue (`/review`) | Low-confidence drafts (`NEEDS_REVIEW`) with one-click **Approve / Reject / Re-categorize** | `ActionController#approve/reject/recategorize` |
| 5 | Investments (`/investments`) | SIP / Mutual Fund / Gold / Stocks / Retirement ledger with add form | `ActionController#addInvestment` |
| 6 | Goals (`/goals`) | Goal cards with progress bars, add-goal form, one-click contributions (`current_amount += amount` in SQL) | `ActionController#addGoal/contribute` |
| 7 | AI Assistant page (`/assistant`) | Alpine.js chat calling `POST /assistant/ask` | `AssistantController`, `AssistantService` |
| 8 | Global floating widget | Launcher + drawer on **all 9 pages**, server-proxied chat via `POST /api/v1/chat/widget`; credentials never reach the browser | `FloatingChatController`, `FinancialAssistantService`, `fragments/floating-chat.html` |
| 9 | Settings (`/settings`) | Manage persons, accounts, merchant rules; JSON **export** (download) / **import** (restore-by-id) | `ActionController`, `ExportService` |
| 10 | Deterministic finance | All money math in `FinanceEngine` with `BigDecimal` + `HALF_UP`; AI never computes totals | `domain/engine/FinanceEngine.java` |
| 11 | Rule-first ingestion | OTP/promo ignore, regex amount/type/merchant extraction, merchant-rule category mapping, SHA-256 message dedup, ±2h fingerprint dedup, 0.85 confidence gating | `rules/RuleEngine.java`, `service/ImportService.java` |
| 12 | AI fallback classification | `AiClassifier` (regex-first, `ChatModel` via `ObjectProvider` so the app boots with a mock key) + registered tool beans for summary / category / search | `ai/classifier/`, `ai/tools/`, `ai/assistant/` |

---

## 3. High-Level Design (HLD)

### 3.1 Architecture overview

```text
                    ┌─────────────────────────────────────────┐
                    │              Browser (Thymeleaf SSR)     │
                    │  9 pages + global floating chat widget  │
                    │  Tailwind CDN · Alpine.js · Chart.js    │
                    └───────────────┬─────────────────────────┘
                                    │ HTTP (forms + JSON APIs)
                    ┌───────────────▼─────────────────────────┐
                    │         Spring MVC Controllers          │
                    │ Home · Dashboard · AppPage (GET views)  │
                    │ Action (POST mutations) · Assistant     │
                    │ FloatingChat (REST /api/v1/chat/widget) │
                    └───┬─────────────────────────┬─────────┘
                        │                         │
        ┌───────────────▼──────────┐  ┌───────────▼──────────────┐
        │   Assistant services     │  │     Domain services      │
        │ AssistantService         │  │ TransactionService       │
        │ (intent router)          │  │ ImportService (pipeline) │
        │ FinancialAssistantSvc    │  │ ExportService · Dashboard│
        │ (widget facade)          │  │ ReferenceRepository      │
        └───────┬──────────────────┘  └───────────┬──────────────┘
                │                                 │
    ┌───────────▼──────────┐          ┌───────────▼──────────────┐
    │  Spring AI (opt.)    │          │ FinanceEngine (BigDecimal│
    │  ChatModel /         │          │ HALF_UP — SOLE source   │
    │  ChatClient via      │          │ of truth for all money  │
    │  ObjectProvider      │          │ math)                    │
    └──────────────────────┘          └───────────┬──────────────┘
                                                  │
                                      ┌───────────▼──────────────┐
                                      │  JdbcTemplate reposit.   │
                                      │  TransactionRepository   │
                                      └───────────┬──────────────┘
                                                  │
                                      ┌───────────▼──────────────┐
                                      │  SQLite + Flyway (V1/V2) │
                                      │  finance-tracker-ai.db   │
                                      └──────────────────────────┘
```

### 3.2 Key architectural decisions

1. **Monolith, server-rendered.** One deployable; Thymeleaf SSR keeps state on the server
   and eliminates any frontend build chain.
2. **AI is never the source of truth.** Model output is untrusted input: it cannot write to
   SQLite, invent category/account/person IDs (closed-world validation against DB), or do
   arithmetic. All figures come from `FinanceEngine`/`JdbcTemplate` tools.
3. **`JdbcTemplate` over JPA/Hibernate.** `JdbcRepositoriesAutoConfiguration` is excluded
   (`FinanceTrackerApplication`) because Spring Data JDBC has no SQLite dialect; repositories
   are thin SQL wrappers — simple, explicit, migration-friendly.
4. **SQLite + Flyway as single source of truth.** No `ddl-auto`; every schema/seed change is
   a versioned migration (`db/migration/V__*.sql`).
5. **Optional AI.** `ChatModel`/`ChatClient.Builder` are injected via `ObjectProvider`; with the
   default mock key the app boots and runs fully offline on rules + deterministic tools.
6. **Synchronous pipeline.** Import processing runs in-request (fine for household volumes);
   batch statistics are persisted in `import_batches` for progress feedback.

### 3.3 Request flows

- **Page view:** `GET` → controller queries `JdbcTemplate` (≤200 rows) → Thymeleaf model →
  HTML (+ widget fragment + nav fragment).
- **Mutation:** `POST` form → `ActionController` → repository update → `redirect:` (PRG pattern).
- **Assistant page:** `POST /assistant/ask {question}` → intent routing → engine/tool answer.
- **Widget:** `POST /api/v1/chat/widget {message, conversationId?, history?}` →
  `FinancialAssistantService` (deterministic answer, opportunistic ChatClient polish) →
  `{response, conversationId, timestamp, success}`.

---

## 4. Low-Level Design (LLD)

### 4.1 Package map (`com.financetracker.ai`)

| Package | Contents | Responsibility |
|---------|----------|----------------|
| `/` | `FinanceTrackerApplication` | Boot; excludes JDBC-repositories auto-config (no SQLite dialect) |
| `controller/` | `HomeController`, `DashboardController`, `AppPageController`, `ActionController`, `AssistantController`, `FloatingChatController` | GET views, POST mutations, JSON chat APIs |
| `service/` | `ImportService`, `TransactionService`, `DashboardService`, `ExportService` | Pipeline, search/approve, dashboard queries, backup |
| `service/assistant/` | `FinancialAssistantService` | Widget facade: deterministic-first + optional ChatClient |
| `ai/assistant/` | `AssistantService` | Regex intent router (summary / category / transaction / AI fallback) |
| `ai/classifier/` | `AiClassifier` | Rule-first type/amount/merchant extraction, model fallback |
| `ai/tools/` | `AssistantToolConfiguration` | 3 `@Bean` tool functions (summary, category, search) |
| `domain/engine/` | `FinanceEngine` | `monthlySummary()`, `categoryBreakdown()`, `sum()` — BigDecimal only |
| `domain/model/` | `TransactionRow` | Read-model record |
| `domain/enums/` | `TxType`, `TxStatus`, `MsgStatus` | `INCOME/EXPENSE/...`, `CONFIRMED/NEEDS_REVIEW/...`, pipeline states |
| `dto/` | `MonthlySummaryResponse`, `CategorySpendResponse`, `TransactionSearchRequest`, `ParsedTransaction`, `ChatMessageRequest/Response` | Tool I/O, search criteria, widget API contract |
| `repository/` | `TransactionRepository`, `ReferenceRepository` | SQL access, fingerprint dedup, closed-world checks, rule lookup |
| `rules/` | `RuleEngine`, `ParsedDraft` | OTP ignore, amount/type/merchant regex parsing |
| `config/` | *(application.yml + finance-config.json)* | AI keys/endpoints, datasource, Flyway, seed reference |

### 4.2 Core class contracts

- **`FinanceEngine.monthlySummary(YYYY-MM)`** → `{income, expense, savings, savingsRate}` —
  `LIKE 'YYYY-MM%'` sums over `CONFIRMED` rows; `savingsRate = savings*100/income` (0 if no income).
- **`FinanceEngine.categoryBreakdown(YYYY-MM)`** → per-`category_id` totals (feeds dashboard charts).
- **`RuleEngine.shouldIgnore(text)`** — OTP regex gate. **`parse(text)`** → `Optional<ParsedDraft>`
  (amount via `Rs/INR` regex, type via credit-keyword, merchant via `to X via` pattern).
- **`ImportService.importMessages(source, messages)`** → `BatchResult(batchId, total, confirmed,
  review, ignored, duplicates, failed)`; `processOne()` implements the pipeline (§6);
  `sha256()` + `splitMessages()` are pure static helpers.
- **`AssistantService.ask(question)`** — routes on keywords (`categor|breakdown|spend`,
  `summar|saving|income|expense|total`, transaction/merchant cues), extracts `YYYY-MM` or
  defaults to current month; model call only for open questions.
- **`FinancialAssistantService.processUserQuery(prompt, conversationId)`** — generates a
  conversation id when absent, takes the deterministic answer, and only substitutes model
  output when a live `ChatClient` call succeeds.
- **`ExportService.exportAll()`** — pretty JSON of 7 tables; **`importAll(json)`** — idempotent
  transaction restore (inserts only missing ids).

### 4.3 Controller endpoint catalogue

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/`, `/dashboard` | Home banner / full dashboard |
| GET | `/transactions`, `/import`, `/review`, `/investments`, `/goals`, `/assistant`, `/settings` | Section pages |
| POST | `/transactions/create` | Manual transaction (CONFIRMED) |
| POST | `/review/{id}/approve`, `/review/{id}/reject`, `/review/{id}/recategorize` | Review actions |
| POST | `/import/paste`, `/import/upload` | Ingestion entry points |
| POST | `/investments/create`, `/goals/create`, `/goals/{id}/contribute` | Investments & goals |
| POST | `/settings/person`, `/settings/account`, `/settings/rule` | Reference data |
| POST | `/settings/export`, `/settings/import` | Backup download / restore |
| POST | `/assistant/ask` | Page-assistant chat |
| POST | `/api/v1/chat/widget` | Floating-widget chat (validated DTO) |

---

## 5. Database Schema

Flyway `V1__initial_schema.sql` creates 9 tables + 6 indexes; `V2__seed_data.sql` seeds
reference data. Summary:

- **`persons`** (id, name, monthly_income, currency, active) — household members.
- **`accounts`** (id, name, institution, account_type `BANK|CREDIT_CARD|CASH|WALLET`, person_id).
- **`categories`** (id, name, group_type `NEEDS|WANTS|INVESTMENTS|GOAL_SAVINGS|INCOME|TRANSFER`).
- **`transactions`** (id, tx_date, amount, currency, type, merchant, category_id, person_id,
  account_id, payment_method, reference_id, source `MANUAL|SMS_IMPORT|CSV_IMPORT`,
  raw_message_id, confidence, status `CONFIRMED|NEEDS_REVIEW|REJECTED|DUPLICATE`, notes).
- **`raw_messages`** (id, source, message_hash UNIQUE, message_text, processing_status,
  classification, transaction_id) — audit trail of every ingested message.
- **`merchant_rules`** (pattern, merchant_name, category_id, match_type) — learned mappings.
- **`goals`** (name, target/current/monthly amounts, target_date, status).
- **`investments`** (name, type, contribution_amount, investment_date, person/account, notes).
- **`import_batches`** (source, total/processed/successful/review/ignored/duplicate/failed
  counters, status, started/completed timestamps).

---

## 6. Message Ingestion Pipeline

```text
paste / .txt / .csv
  → splitMessages (non-empty lines)
    → per message:
      SHA-256 hash ── duplicate? ──→ IGNORED
      RuleEngine.shouldIgnore (OTP) ──→ IGNORED
      RuleEngine.parse → draft(amount, type, merchant)
        └─ indeterminate? → AiClassifier fallback (regex-first, model-assisted)
      amount ≤ 0 / unparseable ──→ FAILED
      merchant-rule category lookup (NULL → confidence 0.5)
      fingerprint dedup (amount + merchant + account, ±2h) ──→ DUPLICATE
      confidence ≥ 0.85 + valid refs + category? ──→ CONFIRMED else NEEDS_REVIEW
      insert transaction + raw_messages audit row
    → import_batches counters + COMPLETED
```

Verified behaviour on the 6 synthetic samples:
`total=6, confirmed=3, review=2, ignored=1 (OTP), duplicates=0, failed=0`.

---

## 7. AI Integration

- **Config** (`application.yml`): `spring.ai.opencode.*` (`OPENCODE_API_KEY/BASE_URL/MODEL`,
  default model `deepseek-v4-pro`) mapped onto Spring AI's OpenAI-compatible
  `spring.ai.openai.*` so `ChatModel`/`ChatClient` work against the OpenCode endpoint when a
  real key is exported — and boot offline otherwise.
- **Tools** (`AssistantToolConfiguration`): `getMonthlyFinancialSummary`, `getCategorySpend`,
  `searchTransactions` — plain `Function` beans with `@Description`, wired to
  `FinanceEngine`/`TransactionService`.
- **Safety invariants:** model never writes to DB; never invents ids; never does arithmetic;
  missing references force `NEEDS_REVIEW`; all secrets stay server-side (widget posts only
  `{message}`; the controller proxies to the model endpoint).

---

## 8. UI / Design System

Warm **Yellow & White** system: brand tokens `#EAB308` primary / `#CA8A04` accent /
`#0F172A` text / `#FEFCE8` ivory background (Tailwind `brand.*` scale injected per page +
`fragments/layout.html` token config). Shared `fragments/navigation.html` (white sticky nav,
⚡ logo, 8 links, yellow CTA) and `fragments/floating-chat.html` (launcher + drawer + scoped
CSS + vanilla JS) are included on all pages. Dashboard renders Chart.js 4.4 bar + doughnut
charts from the existing `breakdown` model attribute with an empty-data fallback; all other
pages use white `rounded-2xl border-brand-100` cards, yellow focus rings, and badge statuses.

---

## 9. Configuration

| Key | Env var | Default | Purpose |
|-----|---------|---------|---------|
| `spring.ai.opencode.api-key` | `OPENCODE_API_KEY` | `opencode-mock-key` | Model API key (never in browser) |
| `spring.ai.opencode.base-url` | `OPENCODE_BASE_URL` | `https://opencode.ai/zen/go/v1` | OpenAI-compatible endpoint |
| `spring.ai.opencode.model` | `OPENCODE_MODEL` | `deepseek-v4-pro` | Chat model |
| `spring.datasource.url` | — | `jdbc:sqlite:finance-tracker-ai.db` | SQLite file |
| `server.port` | — | `8080` | HTTP port |

`src/main/resources/finance/finance-config.json` holds household seed reference
(persons/accounts/goals/categories, schemaVersion `1.0`).

---

## 10. Verification & Testing

- `clean build` — SUCCESSFUL (6 tasks).
- `bootRun` starts in ~45s; all 9 pages return **HTTP 200** with nav + widget markup.
- Pipeline test: 6 synthetic SMS → `3 confirmed / 2 review / 1 ignored`.
- Assistant tests: summary, category-spend, and widget queries return live engine figures;
  blank widget message → HTTP 400 (Jakarta validation).
- Server shutdown: find listener via `ss -ltnp | grep 8080` and `kill -9 <pid>`.

---

## 11. Project Structure

```text
finance-tracker-ai/
├── build.gradle.kts / settings.gradle.kts / gradlew(.bat) / AGENTS.md / README.md
└── src/main/
    ├── java/com/financetracker/ai/
    │   ├── FinanceTrackerApplication.java
    │   ├── ai/{assistant/AssistantService, classifier/AiClassifier, tools/AssistantToolConfiguration}
    │   ├── controller/{Home, Dashboard, AppPage, Action, Assistant, FloatingChat}
    │   ├── domain/{engine/FinanceEngine, enums/, model/TransactionRow}
    │   ├── dto/{MonthlySummary, CategorySpend, TransactionSearch, ParsedTransaction, ChatMessage*}
    │   ├── repository/{TransactionRepository, ReferenceRepository}
    │   ├── rules/{RuleEngine, ParsedDraft}
    │   └── service/{ImportService, TransactionService, DashboardService, ExportService,
    │                 assistant/FinancialAssistantService}
    └── resources/
        ├── application.yml
        ├── db/migration/{V1__initial_schema.sql, V2__seed_data.sql}
        ├── finance/finance-config.json
        └── templates/{index.html, dashboard/, transactions/, import/, review/,
                        investments/, goals/, assistant/, settings/,
                        fragments/{navigation.html, layout.html, floating-chat.html}}
```

---

## 12. Future Possibilities

1. **Resumable background ingestion** — move `ImportService` onto `@Async`/Spring Batch with
   per-message checkpointing in `import_batches` so 10k-message uploads survive restarts.
2. **Bank-statement parsers** — CSV-column mappers per institution (HDFC/ICICI/SBI), PDF
   statement extraction, and UPI AutoPay categorisation.
3. **Recurring-transaction detection** — fingerprint clusters (same merchant/amount cadence)
   auto-flagged as subscriptions with next-due predictions.
4. **Budgets & alerts** — per-category monthly budgets, overspend warnings, and savings-rate
   targets on the dashboard.
5. **Multi-month trends & forecasting** — trend tables + 6-month Chart.js history (needs a
   `trendValues` model attribute), moving-average forecasts, goal-date projections.
6. **Full-text search & filters** — SQLite FTS5 over merchant/notes plus date-range,
   person, and status filters on `/transactions`.
7. **Receipt OCR** — image upload → vision-model line-item extraction into the review queue.
8. **Multi-user & auth** — Spring Security login, per-person workspaces, household sharing.
9. **PWA / mobile** — installable manifest, offline review queue, push alerts for budgets.
10. **Richer exports** — Excel/PDF monthly reports, per-person settlement sheets, CA-ready
    statements.
11. **Tool-calling agent loop** — bind `AssistantToolConfiguration` beans as true ChatClient
    `ToolCallbacks` with conversation memory once a live key is standard.
12. **Tests & CI** — `@JdbcTest` repository tests, `MockMvc` controller tests, pipeline
    golden-file tests on the synthetic samples, GitHub Actions build gate.
13. **Ops hardening** — externalised SQLite path, scheduled backups, Flyway repair tooling,
    actuator health endpoints.
