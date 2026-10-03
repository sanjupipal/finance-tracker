# Finance Tracker AI

A monolithic **household finance management** application for a two-person
household: income/expense tracking, SMS/notification message ingestion with a
rule-first + Spring AI classification pipeline, deterministic `BigDecimal`
financial calculations, investment & goal tracking, a conversational AI
assistant (full page + global floating widget), and JSON backup — all persisted
in local **SQLite** via **Flyway** migrations.

The application currently runs **three UI surfaces from one Spring Boot
deployable**:

1. **Thymeleaf SSR** (the original, fully functional server-rendered UI) on the
   backend port `8080`.
2. **React SPA** (the new UI, migration **in progress**) served by Nginx on the
   frontend port `3000`.
3. A **JSON REST API** (`/api/v1`) that the React SPA is migrating toward.

> **Read this before implementing anything.** This README is the authoritative
> implementation contract. It was rewritten from the actual source code, not
> from the previous (largely stale) README. Where the previous README disagreed
> with the code, the code wins. See [§28. Current Limitations](#28-current-limitations)
> for the migration state and what does **not** yet work in the Docker deployment.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Current Architecture](#2-current-architecture)
3. [Repository Structure](#3-repository-structure)
4. [Backend](#4-backend)
5. [Frontend](#5-frontend)
6. [Backend ↔ Frontend API Contract](#6-backend--frontend-api-contract)
7. [Nginx](#7-nginx)
8. [Docker Architecture](#8-docker-architecture)
9. [Docker Compose](#9-docker-compose)
10. [Environment Variables](#10-environment-variables)
11. [Database Persistence](#11-database-persistence)
12. [Ollama](#12-ollama)
13. [Local Development](#13-local-development)
14. [Docker Development](#14-docker-development)
15. [Build](#15-build)
16. [Run](#16-run)
17. [Verification](#17-verification)
18. [Troubleshooting](#18-troubleshooting)
19. [Adding a New Backend Feature](#19-adding-a-new-backend-feature)
20. [Adding a New Frontend Feature](#20-adding-a-new-frontend-feature)
21. [Adding a Database Change](#21-adding-a-database-change)
22. [Adding a New API](#22-adding-a-new-api)
23. [API Contract Rules](#23-api-contract-rules)
24. [Legacy Thymeleaf Migration Rules](#24-legacy-thymeleaf-migration-rules)
25. [Testing](#25-testing)
26. [Production / Deployment Considerations](#26-production--deployment-considerations)
27. [Definition of Done](#27-definition-of-done)
28. [Current Limitations](#28-current-limitations)
29. [Agent Implementation Contract](#29-agent-implementation-contract)

---

## 1. Project Overview

Finance Tracker AI tracks income and expenses for a two-person household
(`P01` / `P02`), with:

- **Dashboard** — monthly income / expense / savings / savings-rate KPIs,
  per-category spend breakdown, goal progress, recent transactions.
- **Transactions** — filterable table (latest 200) plus inline manual creation.
- **Import** — paste multi-line SMS blocks or upload `.txt` / `.csv`; per-batch
  stats (total / confirmed / review / ignored / duplicate / failed) and batch
  history.
- **Review queue** — low-confidence drafts (`NEEDS_REVIEW`) with one-click
  **Approve / Reject / Re-categorize**.
- **Investments** — SIP / Mutual Fund / Gold / Stocks / Retirement ledger.
- **Goals** — goal cards with progress bars, add-goal form, one-click
  contributions (`current_amount += amount`).
- **AI Assistant** — full chat page (`POST /assistant/ask`) and a global
  floating widget (`POST /api/v1/chat/widget`).
- **Settings** — manage persons, accounts, merchant rules; JSON **export** /
  **import** (restore-by-id, idempotent).
- **Deterministic finance** — all money math in `FinanceEngine` with
  `BigDecimal` + `HALF_UP`. The AI model never computes totals or writes to the
  database.

### Stack (verified from source)

| Layer | Technology | Version | Source |
|---|---|---|---|
| Language | Java | **17** | `build.gradle.kts` (`VERSION_17`), `Dockerfile` (`eclipse-temurin:17`) |
| Framework | Spring Boot | **3.4.4** | `build.gradle.kts` |
| AI | Spring AI (Ollama starter) | **1.0.0** | `build.gradle.kts` (`spring-ai-bom`) |
| Build | Gradle (wrapper) | **8.11.1** | `gradle/wrapper/gradle-wrapper.properties` |
| ORM | Spring Data JPA + Hibernate (community `SQLiteDialect`) | — | `build.gradle.kts`, `application.yml` |
| Legacy SQL | `JdbcTemplate` repositories | — | `repository/TransactionRepository`, `ReferenceRepository` |
| DB driver | SQLite JDBC | **3.45.1.0** | `build.gradle.kts` |
| Migrations | Flyway | — | `build.gradle.kts` |
| Validation | Jakarta Validation | — | `build.gradle.kts` (`spring-boot-starter-validation`) |
| Boilerplate | Lombok | — | `build.gradle.kts` |
| Static analysis | Checkstyle **10.12.5** / JaCoCo **0.8.11** | — | `build.gradle.kts`, `checkstyle.xml` |
| Frontend | React / React DOM | **19.3.0** | `frontend/package.json` |
| Frontend language | TypeScript | **5.9.3** | `frontend/package.json` |
| Bundler | Vite | **8.3.2** | `frontend/package.json` |
| Routing | React Router DOM | **7.18.4** | `frontend/package.json` |
| Server state | TanStack Query | **5.102.8** | `frontend/package.json` |
| Forms / validation | React Hook Form **7.89.0** + Zod **4.6.5** | — | `frontend/package.json` |
| Lint / test / fmt | ESLint **9.35.0** / Vitest **4.1.11** / Prettier **3.9.9** | — | `frontend/package.json` |
| Node (Docker build) | Node | **22** (alpine) | `frontend/Dockerfile` |
| Frontend runtime | Nginx (alpine) | — | `frontend/Dockerfile` |

> **Correction to the previous README:** it claimed **Java 21** and that JPA was
> excluded. That is **wrong**. The project targets **Java 17** and **does use
> Spring Data JPA** (only `JdbcRepositoriesAutoConfiguration` — Spring Data
> *JDBC* repositories — is excluded, because there is no JDBC-repository SQLite
> dialect; JPA repositories work fine with the Hibernate community
> `SQLiteDialect`).

---

## 2. Current Architecture

```text
                          ┌──────────────────────────────────────┐
                          │            Browser                    │
                          │                                       │
                          │  React SPA (port 3000, via Nginx)     │
                          │   ├─ feature pages                    │
                          │   ├─ FloatingChat widget              │
                          │   └─ AssistantPage                    │
                          │                                       │
                          │  (Thymeleaf SSR pages also reachable  │
                          │   directly on port 8080)              │
                          └───────────────┬──────────────────────┘
                                          │
              ┌───────────────────────────┼────────────────────────────┐
              │                           │                            │
              │  JSON (/api/v1, /assistant)                           │
              │  (proxied by Nginx)                                    │
              │                           │                            │
              ▼                           ▼                            ▼
   ┌─────────────────────┐   ┌──────────────────────┐   ┌─────────────────────┐
   │  ApiController      │   │  FloatingChatCtrl    │   │  AssistantCtrl      │
   │  @RestController    │   │  @RestController     │   │  @Controller +      │
   │  /api/v1/**         │   │  /api/v1/chat/widget │   │  @ResponseBody      │
   │  (JSON)             │   │  (JSON)              │   │  /assistant/ask     │
   └─────────┬───────────┘   └──────────┬───────────┘   └──────────┬──────────┘
             │                          │                            │
             └──────────────────────────┼────────────────────────────┘
                                        ▼
                          ┌──────────────────────────┐
                          │        Services          │
                          │  TransactionService      │
                          │  DashboardService        │
                          │  ReferenceService        │
                          │  GoalService             │
                          │  InvestmentService       │
                          │  ImportService           │
                          │  ExportService           │
                          │  FinancialAssistantService│
                          └─────────────┬────────────┘
                                        │
            ┌───────────────────────────┼──────────────────────────┐
            ▼                           ▼                          ▼
  ┌──────────────────┐   ┌──────────────────────┐   ┌──────────────────────┐
  │ JPA repositories │   │ JdbcTemplate repos   │   │  domain/engine       │
  │ (repository/jpa) │   │ (repository/)        │   │  FinanceEngine       │
  │                  │   │                      │   │  (BigDecimal math)   │
  └────────┬─────────┘   └──────────┬───────────┘   └──────────┬───────────┘
           │                        │                          │
           └────────────────────────┼──────────────────────────┘
                                    ▼
                          ┌──────────────────────┐
                          │  SQLite + Flyway     │
                          │  (V1–V7)             │
                          │  finance-tracker-ai.db│
                          └──────────────────────┘
                                    ▲
                          ┌─────────┴──────────┐
                          │  Spring AI Ollama  │
                          │  (qwen2.5:0.5b)    │
                          │  via ObjectProvider │
                          └────────────────────┘
```

### Three coexisting UI surfaces

| Surface | Where it runs | Controller(s) | Returns | Status |
|---|---|---|---|---|
| Thymeleaf SSR | backend `:8080` | `HomeController`, `DashboardController`, `AppPageController`, `ActionController` | HTML view (`return "dashboard/index"`) | **CURRENT / fully functional** |
| JSON REST API | backend `:8080` | `ApiController` (`/api/v1/**`), `FloatingChatController` (`/api/v1/chat/widget`) | JSON | **CURRENT / fully implemented** |
| Assistant JSON | backend `:8080` | `AssistantController` (`/assistant/ask`) | JSON `{"answer": ...}` | **CURRENT** |
| React SPA | frontend Nginx `:3000` | `frontend/src/**` (React) | HTML/JS bundle | **NEW / migration in progress** |

### Key architectural decisions

1. **Monolith, one deployable.** One Spring Boot JAR serves Thymeleaf HTML,
   JSON REST, and the static React bundle is served separately by Nginx.
2. **AI is never the source of truth.** Model output is untrusted input: it
   cannot write to SQLite, cannot invent category/account/person IDs
   (closed-world validation against the DB), and cannot do arithmetic. All
   figures come from `FinanceEngine` / repositories.
3. **Dual repository layer (strangler migration).** Legacy
   `JdbcTemplate` repositories (`TransactionRepository`, `ReferenceRepository`)
   own the import pipeline, dynamic search, and write paths that predate JPA.
   New `JpaRepository` interfaces (`repository/jpa/*`) own the typed read/write
   paths. `JpaTransactionRepository` is explicitly marked "temporary … will be
   renamed/retired as domains migrate (strangler)."
4. **SQLite + Flyway as single source of truth.** `spring.jpa.hibernate.ddl-auto
   = validate` — Hibernate **never** creates or alters schema; every schema/seed
   change is a versioned Flyway migration.
5. **Optional AI.** `ChatModel` / `ChatClient.Builder` are injected via
   `ObjectProvider`; the app boots and runs fully offline on rules +
   deterministic tools when Ollama is unreachable.
6. **Synchronous pipeline.** Import processing runs in-request; batch
   statistics are persisted in `import_batches` for progress feedback.

---

## 3. Repository Structure

```text
finance-tracker-ai/                       (root = backend + Docker)
├── build.gradle.kts / settings.gradle.kts / gradlew(.bat)
├── checkstyle.xml
├── Dockerfile                            (backend multi-stage build)
├── docker-compose.yml                    (ollama, ollama-init, backend, frontend)
├── .dockerignore                         (excludes build/, *.db, .gradle, …)
├── AGENTS.md                             (agent directives — see caveats below)
├── README.md                             (this file)
├── finance-tracker-ai.db                 (local dev SQLite file — NOT shipped to Docker)
├── src/
│   ├── main/java/com/financetracker/ai/
│   │   ├── FinanceTrackerApplication.java
│   │   ├── controller/                   (Home, Dashboard, AppPage, Action, Assistant, FloatingChat)
│   │   │   └── api/ApiController.java    (the /api/v1 JSON REST controller)
│   │   ├── service/                      (Transaction, Dashboard, Reference, Goal,
│   │   │   │                             Investment, Import, Export)
│   │   │   └── assistant/FinancialAssistantService.java
│   │   ├── repository/                   (JdbcTemplate: TransactionRepository, ReferenceRepository,
│   │   │   │                             ChatConversationRepository, ChatMessageRepository)
│   │   │   └── jpa/                      (JPA: Person, Account, Category, Goal, Investment,
│   │   │                                  MerchantRule, ImportBatch, JpaTransaction)
│   │   ├── domain/
│   │   │   ├── engine/FinanceEngine.java (BigDecimal math — sole money authority)
│   │   │   ├── entity/                   (JPA @Entity classes + BaseEntity)
│   │   │   ├── enums/                    (TxType, TxStatus, MsgStatus, MessageRole)
│   │   │   └── model/TransactionRow.java
│   │   ├── dto/                          (Create*Request, *Response, Views, DtoMapper)
│   │   ├── ai/
│   │   │   ├── assistant/AssistantService.java   (regex intent router)
│   │   │   ├── classifier/AiClassifier.java      (regex-first, model fallback)
│   │   │   ├── prompt/ConversationService.java   (chat persistence)
│   │   │   └── tools/AssistantToolConfiguration.java (tool Function beans)
│   │   ├── rules/                        (RuleEngine, ParsedDraft)
│   │   ├── config/                       (CorsConfig, SecurityHeadersFilter)
│   │   └── exception/GlobalExceptionHandler.java
│   └── main/resources/
│       ├── application.yml               (default profile)
│       ├── application-docker.yml        (docker profile)
│       ├── finance/finance-config.json   (seed reference, schemaVersion 1.0)
│       ├── db/migration/                 (V1–V7, see §4.9)
│       └── templates/                    (Thymeleaf pages + fragments/)
├── src/test/java/...                     (10 test classes, 36 @Test methods)
└── frontend/                             (React SPA — see §5)
    ├── Dockerfile / nginx.conf / .dockerignore
    ├── package.json / vite.config.ts / vitest.config.ts / tsconfig*.json
    ├── .env / .env.example               (local dev only; .env is dockerignored)
    ├── index.html
    ├── src/
    │   ├── main.tsx / app/App.tsx / app/router.tsx
    │   ├── components/layout/ (AppShell, Navigation)
    │   ├── components/common/ (ui, FormInput, FloatingChat)
    │   ├── features/ (Home, dashboard, transactions, import, review,
    │   │              investments, goals, assistant, settings, budget)
    │   ├── services/http/client.ts       (centralized HTTP client)
    │   ├── services/api/ (chat.ts, legacy.ts, parsers.ts)
    │   ├── types/domain.ts / hooks.ts / styles/index.css
    ├── tests/parsers.test.ts
    └── reference/                        (copied Thymeleaf templates + API inventory, docs only)
```

> **Note on `AGENTS.md`:** it still says "NEVER introduce Node.js, React …" and
> "all 36 tests passing". Both are **stale**: the React frontend exists, and 2 of
> the 36 tests currently fail (see [§25 Testing](#25-testing)). Treat this
> README as the authority; AGENTS.md predates the React migration.

---

## 4. Backend

### 4.1 Package architecture

Base package: `com.financetracker.ai`.

```text
Controller  (@Controller → HTML view, or @RestController → JSON)
      ↓
Service     (@Service, @Transactional; business rules; validation of references)
      ↓
Repository  (JpaRepository in repository/jpa/  OR  JdbcTemplate in repository/)
      ↓
Database    (SQLite via Flyway; ddl-auto=validate)
```

Supporting layers:

- `domain/engine/FinanceEngine` — the **only** place money arithmetic happens
  (`BigDecimal`, `HALF_UP`). Called by services and the AI tool beans.
- `domain/entity` — JPA entities.
- `dto` — request/response records + `DtoMapper` (explicit entity→DTO conversion,
  no reflection library).
- `rules/RuleEngine` — regex SMS parsing (amount / type / merchant), OTP ignore.
- `ai/*` — classifier, assistant intent router, conversation persistence, tool beans.
- `config` — CORS, security headers.
- `exception` — centralized JSON error contract.

**Layer rules (enforced by convention):**

- Controllers must **not** contain business logic. They delegate to services.
  (`ActionController` and `ApiController` only orchestrate + redirect/return.)
- Services own validation of cross-references (e.g. `TransactionService.create`
  rejects unknown `categoryId`/`personId`/`accountId` via `ReferenceRepository`).
- Entities **never** leave the service layer; only DTOs cross the API boundary
  (`DtoMapper.toResponse(...)` etc.).
- The AI layer must **not** mutate the database or compute totals.

### 4.2 Controllers

There are **two kinds** of controllers. Do not confuse them.

#### A. JSON REST controllers (`@RestController`)

| Controller | Base path | Purpose |
|---|---|---|
| `controller/api/ApiController` | `/api/v1` | All domain CRUD/query operations as JSON |
| `controller/FloatingChatController` | `/api/v1/chat` | Floating-widget chat (JSON, validated DTO) |

#### B. Thymeleaf controllers (`@Controller`)

| Controller | Purpose |
|---|---|
| `controller/HomeController` | `GET /` → `index` (home page) |
| `controller/DashboardController` | `GET /dashboard` → `dashboard/index` (server-rendered) |
| `controller/AppPageController` | `GET /transactions`, `/import`, `/review`, `/investments`, `/goals`, `/assistant`, `/settings` → respective views |
| `controller/ActionController` | All Thymeleaf form `POST` mutations (PRG pattern, `redirect:`) |
| `controller/AssistantController` | `POST /assistant/ask` — `@Controller` + `@ResponseBody`, returns JSON `{"answer": ...}` |

> `AppPageController` also exposes `POST /transactions/{id}/delete`, which returns
> `ResponseEntity<Void>` (HTTP 204). This is the **only** delete-transaction path
> in the codebase; there is **no** `DELETE /api/v1/transactions/{id}` JSON
> endpoint.

### 4.3 API contracts (authoritative inventory)

#### REST / JSON endpoints (`/api/v1`) — `ApiController`

| Method | Path | Request | Response | Purpose |
|---|---|---|---|---|
| GET | `/api/v1/dashboard/summary` | `?yearMonth=YYYY-MM` (required) | `Map{yearMonth,income,expense,savings,savingsRate}` | Monthly summary |
| GET | `/api/v1/dashboard/breakdown` | `?yearMonth=YYYY-MM` (required) | `List<Map{category_id,total}>` | Per-category spend |
| GET | `/api/v1/dashboard/goals` | — | `List<GoalSummary>` | Goal progress |
| GET | `/api/v1/dashboard/recent` | `?limit` (default 10) | `List<TransactionResponse>` | Recent transactions |
| GET | `/api/v1/transactions` | `?limit` (default 200) | `List<TransactionResponse>` | Latest transactions |
| POST | `/api/v1/transactions` | `CreateTransactionRequest` (JSON) | `TransactionResponse` | Manual transaction (CONFIRMED) |
| GET | `/api/v1/transactions/review` | — | `List<TransactionResponse>` | Review queue (`NEEDS_REVIEW`) |
| POST | `/api/v1/transactions/{id}/approve` | — | `200 OK` (no body) | Approve a draft |
| POST | `/api/v1/transactions/{id}/reject` | — | `200 OK` (no body) | Reject a draft |
| POST | `/api/v1/transactions/{id}/recategorize` | `?categoryId=` (required) | `200 OK` (no body) | Re-categorize + confirm |
| POST | `/api/v1/transactions/search` | `TransactionSearchRequest` (JSON) | `List<Map>` | Dynamic filtered search |
| GET | `/api/v1/settings/categories` | — | `List<CategoryView>` | Categories |
| GET | `/api/v1/settings/persons` | — | `List<PersonView>` | Persons |
| GET | `/api/v1/settings/accounts` | — | `List<AccountView>` | Accounts |
| GET | `/api/v1/settings/rules` | — | `List<RuleView>` | Merchant rules |
| POST | `/api/v1/settings/person` | `CreatePersonRequest` | `PersonView` | Create person |
| POST | `/api/v1/settings/account` | `CreateAccountRequest` | `AccountView` | Create account |
| POST | `/api/v1/settings/rule` | `CreateRuleRequest` | `RuleView` | Create merchant rule |
| GET | `/api/v1/settings/export` | — | backup JSON (7 tables) | Download JSON backup |
| POST | `/api/v1/settings/import` | backup JSON (`Map`) | `{imported, skipped}` | Restore from JSON backup (idempotent) |
| GET | `/api/v1/investments` | — | `List<InvestmentView>` | Investments (newest first) |
| POST | `/api/v1/investments` | `CreateInvestmentRequest` | `InvestmentView` | Create investment |
| GET | `/api/v1/goals` | — | `List<GoalSummary>` | Goals |
| POST | `/api/v1/goals` | `CreateGoalRequest` | `GoalSummary` | Create goal |
| POST | `/api/v1/goals/{id}/contribute` | `?amount=` (required) | `GoalSummary` | Add contribution |
| GET | `/api/v1/import/batches` | `?limit` (default 5) | `List<ImportBatchView>` | Import batch history |
| POST | `/api/v1/import/paste` | JSON `{ "messages": "..." }` | `Map{batchId,total,confirmed,review,ignored,duplicates,failed}` | Ingest pasted SMS |
| POST | `/api/v1/import/upload` | multipart `file` | `Map{…same as paste…}` | Ingest uploaded `.txt`/`.csv` |

#### Assistant / chat JSON endpoints

| Method | Path | Request | Response | Controller |
|---|---|---|---|---|
| POST | `/api/v1/chat/widget` | `ChatMessageRequest` (JSON, validated) | `ChatMessageResponse` | `FloatingChatController` |
| POST | `/assistant/ask` | JSON `{ "question": "..." }` | `{ "answer": "..." }` | `AssistantController` |

> `/assistant/ask` is JSON but is **not** under `/api/v1`. It is a legacy
> convenience endpoint kept for the assistant page. New endpoints must use
> `/api/v1`.

#### Thymeleaf / HTML endpoints (legacy SSR)

**GET pages** (`HomeController`, `DashboardController`, `AppPageController`):
`/`, `/dashboard`, `/transactions`, `/import`, `/review`, `/investments`,
`/goals`, `/assistant`, `/settings` — each returns an HTML view with model
attributes.

**POST mutations** (`ActionController`) — all form-encoded, use PRG
(`redirect:`) except `/settings/export` (writes a JSON file download) and
`/transactions/{id}/delete` (returns `204`):

| Method | Path | Params | Purpose |
|---|---|---|---|
| POST | `/transactions/create` | form `CreateTransactionRequest` fields | Manual transaction |
| POST | `/transactions/{id}/delete` | — | Delete transaction (204) |
| POST | `/review/{id}/approve` | — | Approve |
| POST | `/review/{id}/reject` | — | Reject |
| POST | `/review/{id}/recategorize` | `categoryId` | Re-categorize |
| POST | `/import/paste` | `messages` | Ingest pasted SMS |
| POST | `/import/upload` | multipart `file` | Ingest file |
| POST | `/investments/create` | form fields | Create investment |
| POST | `/goals/create` | form fields | Create goal |
| POST | `/goals/{id}/contribute` | `amount` | Contribute |
| POST | `/settings/person` | `name`, `monthlyIncome` | Create person |
| POST | `/settings/account` | `name`, `institution`, `accountType` | Create account |
| POST | `/settings/rule` | `pattern`, `merchantName`, `categoryId` | Create rule |
| POST | `/settings/export` | — | Download JSON backup |
| POST | `/settings/import` | multipart `file` | Restore from JSON |

> **Do not document or rely on** `DELETE /api/v1/transactions/{id}` — it does
> **not** exist. The only delete is the Thymeleaf `POST /transactions/{id}/delete`.

### 4.4 DTOs

All write-path DTOs are Java `record`s in `dto/` with Jakarta Validation
annotations. Entities never leave the service layer; `DtoMapper` converts
entity → response DTO.

#### Request DTOs (write paths)

**`CreateTransactionRequest`**
| Field | Type | Validation |
|---|---|---|
| `amount` | `BigDecimal` | `@NotNull`, `@DecimalMin("0.01")` |
| `type` | `String` | `@NotBlank`, `@Pattern("INCOME\|EXPENSE\|INVESTMENT\|TRANSFER\|REFUND")` |
| `merchant` | `String` | `@Size(max=150)` (optional) |
| `categoryId` | `String` | `@Size(max=50)` (optional; must exist if provided) |
| `personId` | `String` | `@Size(max=36)` (optional; must exist if provided) |
| `accountId` | `String` | `@Size(max=36)` (optional; must exist if provided) |
| `notes` | `String` | `@Size(max=1000)` (optional) |

**`CreatePersonRequest`** — `name` (`@NotBlank`, `@Size(max=100)`),
`monthlyIncome` (`@NotNull`, `@DecimalMin("0.00")`).

**`CreateAccountRequest`** — `name` (`@NotBlank`, `@Size(max=100)`),
`institution` (`@NotBlank`, `@Size(max=100)`), `accountType` (`@NotBlank`,
`@Pattern("BANK\|CREDIT_CARD\|CASH\|WALLET")`), `personId` (`@Size(max=36)`,
optional; must exist if provided).

**`CreateRuleRequest`** — `pattern` (`@NotBlank`, `@Size(max=150)`),
`merchantName` (`@NotBlank`, `@Size(max=150)`), `categoryId` (`@NotBlank`,
`@Size(max=50)`; must exist).

**`CreateGoalRequest`** — `name` (`@NotBlank`, `@Size(max=100)`),
`targetAmount` (`@NotNull`, `@DecimalMin("0.01")`), `monthlyContribution`
(`@DecimalMin("0.00")`, optional), `targetDate` (`LocalDate`,
`@DateTimeFormat(ISO.DATE)`, optional).

**`CreateInvestmentRequest`** — `name` (`@NotBlank`, `@Size(max=100)`), `type`
(`@NotBlank`, `@Pattern("MUTUAL_FUND\|SIP\|GOLD\|STOCKS\|RETIREMENT")`),
`contributionAmount` (`@NotNull`, `@DecimalMin("0.01")`), `investmentDate`
(`@NotNull`, `LocalDate`, `@DateTimeFormat(ISO.DATE)`), `personId`
(`@Size(max=36)`, optional; must exist if provided), `notes` (`@Size(max=1000)`).

**`TransactionSearchRequest`** — `merchant` (`@Size(max=150)`), `categoryId`
(`@Size(max=50)`), `personId` (`@Size(max=36)`), `accountId` (`@Size(max=36)`),
`status` (`@Size(max=30)`), `fromDate` (`@Size(max=10)`), `toDate`
(`@Size(max=10)`), `limit` (`@Min(1) @Max(500)`).

**`ChatMessageRequest`** — `message` (`@NotBlank`), `conversationId`
(`String`, optional), `history` (`List<HistoryMessage>`, optional; nested
`record HistoryMessage(String role, String content)`).

#### Response DTOs (read paths)

- **`TransactionResponse`** — `id, txDate (LocalDateTime), amount, currency,
  type, merchant, categoryId, categoryName, personId, accountId, source,
  confidence (BigDecimal), status, notes`.
- **`GoalSummary`** — `id, name, targetAmount, currentAmount, monthlyContribution, status`.
- **`Views.CategoryView`** — `id, name, groupType`.
- **`Views.PersonView`** — `id, name, monthlyIncome`.
- **`Views.AccountView`** — `id, name, institution, accountType`.
- **`Views.RuleView`** — `pattern, merchantName, categoryId`.
- **`Views.InvestmentView`** — `investmentDate, name, type, contributionAmount`.
- **`Views.ImportBatchView`** — `source, totalMessages, successfulMessages, reviewMessages, status`.
- **`ChatMessageResponse`** — `response, conversationId, timestamp (LocalDateTime),
  success (boolean), errorMessage`; static factories `success(...)` / `error(...)`.
- **`MonthlySummaryResponse`** / **`CategorySpendResponse`** — tool I/O for AI
  function-calling.
- **`ParsedTransaction`** — parsed SMS draft.

### 4.5 Services

| Service | Responsibility |
|---|---|
| `TransactionService` | list/review/search/create/approve/reject/recategorize/delete; closed-world reference validation; `BigDecimal` scale + `HALF_UP`; review-state machine (`NEEDS_REVIEW` → `CONFIRMED`/`REJECTED`) |
| `DashboardService` | `monthlySummary`, `categoryBreakdown`, `recentTransactions`, `goals` (delegates math to `FinanceEngine`) |
| `ReferenceService` | list + create persons/accounts/rules with reference validation |
| `GoalService` | list/create/contribute (`currentAmount += amount`, `HALF_UP`) |
| `InvestmentService` | list (newest first) + create with person validation |
| `ImportService` | SMS ingestion pipeline (§ below), batch counters, `sha256`, `splitMessages` |
| `ExportService` | pretty-JSON export of 7 tables; idempotent import-by-id with row validation |
| `FinancialAssistantService` | widget facade: deterministic answer first, optional `ChatClient` polish; conversation persistence via `ConversationService`; scope/sanitization guards |

### 4.6 Repository layer

**JPA** (`repository/jpa/`, all extend `JpaRepository`):
`PersonRepository`, `AccountRepository`, `CategoryRepository`, `GoalRepository`,
`InvestmentRepository`, `MerchantRuleRepository`, `ImportBatchRepository`,
`JpaTransactionRepository` (findByStatus, findByAmountAndMerchantAndTxDateAfter,
findByMerchantContainingIgnoreCase). Plus `ChatConversationRepository` /
`ChatMessageRepository` (in `repository/`, extend `JpaRepository`).

**JdbcTemplate** (`repository/`): `TransactionRepository` (dynamic search,
`insert`, `updateStatus`, `updateCategory`, `exists`,
`findFingerprintDuplicates` ±2h, `deleteById`) and `ReferenceRepository`
(existence checks, `categoryForMerchant` rule lookup, active persons/accounts).

### 4.7 Domain engine

`FinanceEngine` (`@Component`, uses `JdbcTemplate`) is the **sole** authority for
money math:

- `monthlySummary(yearMonth)` → `{income, expense, savings, savingsRate}` over
  `CONFIRMED` rows where `tx_date LIKE 'YYYY-MM%'`; `savingsRate =
  savings*100/income` (0 if no income).
- `categoryBreakdown(yearMonth)` → per-`category_id` totals.
- `sum(sql, args)` → `BigDecimal` with `HALF_UP`, `ZERO` if null.

### 4.8 Message ingestion pipeline

```text
paste / .txt / .csv
  → splitMessages (non-empty lines)
    → per message:
      SHA-256 hash ── exists in raw_messages? ──→ IGNORED
      RuleEngine.shouldIgnore (OTP regex) ──→ IGNORED
      RuleEngine.parse → draft(amount, type, merchant)
        └─ indeterminate? → AiClassifier fallback (regex-first, model-assisted)
      amount ≤ 0 / unparseable ──→ FAILED
      merchant-rule category lookup (NULL → confidence 0.5)
      fingerprint dedup (amount + merchant, ±2h) ──→ DUPLICATE
      confidence ≥ 0.85 + valid refs + category? ──→ CONFIRMED else NEEDS_REVIEW
      insert transaction + raw_messages audit row
    → import_batches counters + COMPLETED
```

`ImportService.processOne` returns one of `CONFIRMED / REVIEW / IGNORED /
DUPLICATE / FAILED`. Draft-based parses get confidence `0.9` (`0.5` if no
category matched); AI-classifier fallbacks get `0.6`.

### 4.9 Database

SQLite is the single source of truth. `spring.jpa.hibernate.ddl-auto=validate`
— Hibernate validates entities against the schema but **never** creates/alters
tables. All schema/seed changes go through Flyway.

**Migrations** (`src/main/resources/db/migration/`):

| Migration | Contents |
|---|---|
| `V1__initial_schema.sql` | 9 tables (`persons`, `accounts`, `categories`, `transactions`, `raw_messages`, `merchant_rules`, `goals`, `investments`, `import_batches`) + 6 indexes |
| `V2__seed_data.sql` | `P01`/`P02` (₹1.8L / ₹1.4L monthly income), `A01`/`A02`/`A03` (HDFC/ICICI), 13 categories (+`INC01` salary, `TRF01` transfer), `G01` Home Down Payment (₹30L target / ₹4.5L current / ₹60L monthly), 4 merchant rules (Zomato, Swiggy, Nippon, Tanishq) |
| `V3__normalize_tx_date.sql` | `tx_date` `T` → space (unify ISO vs `CURRENT_TIMESTAMP` format) |
| `V4__normalize_date_columns.sql` | pad bare `DATE` values to full datetime for SQLite JDBC parsing |
| `V5__chat_columns.sql` | `chat_conversations` + `chat_messages` (TEXT timestamps) |
| `V6__change_chat_timestamps_to_epoch.sql` | recreate chat tables with INTEGER epoch timestamps |
| `V7__change_chat_timestamps_to_epoch.sql` | recreate chat tables **without** timestamp columns (id, conversation_id, role, content only) |

**Key relationships/constraints:** `transactions.category_id → categories.id`,
`.person_id → persons.id`, `.account_id → accounts.id`; `accounts.person_id →
persons.id`; `raw_messages.message_hash UNIQUE`; `raw_messages.transaction_id →
transactions.id`; `merchant_rules.category_id → categories.id`;
`investments.person_id → persons.id`, `.account_id → accounts.id`;
`chat_messages.conversation_id → chat_conversations.id` (`ON DELETE CASCADE`).

**Entity ↔ `BaseEntity`:** `BaseEntity` (`@MappedSuperclass`) provides `id`,
`createdAt`, `updatedAt`, `@PrePersist`/`@PreUpdate`. Only `Person`, `Account`,
and `Transaction` extend it. `Goal`, `Investment`, `MerchantRule`, `Category`,
`ImportBatch`, `ChatConversation`, `ChatMessage` declare their own `@Id` (some
use Lombok `@Builder`, UUID ids). Do not assume every entity extends
`BaseEntity` — follow the closest existing entity's pattern.

### 4.10 Security

- **No authentication/authorization is implemented.** There is no Spring
  Security dependency. All endpoints are open. Do **not** invent JWT/session
  auth.
- **Security headers** (`SecurityHeadersFilter`, `OncePerRequestFilter`):
  `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`,
  `Referrer-Policy: same-origin`, `Permissions-Policy:
  camera=(), microphone=(), geolocation=()`.
- **Input validation:** Jakarta Validation on all `Create*Request` DTOs;
  `@Validated`/`@Valid` on JSON write endpoints; closed-world reference checks
  in services (unknown `categoryId`/`personId`/`accountId` → `IllegalArgumentException`).
- **Centralized errors** (`GlobalExceptionHandler`, `@RestControllerAdvice`):
  `MethodArgumentNotValidException` → `400` `{success:false, errors:{field:msg}}`;
  `IllegalArgumentException` → `400` `{success:false, error}`;
  `IllegalStateException` → `422` `{success:false, error}`. Never leaks stack
  traces.
- **CSRF:** the frontend HTTP client (`services/http/client.ts`) has CSRF-token
  plumbing (`setCsrf`/`getCsrf`, reads `meta[name="_csrf"]` from HTML), but
  **no** Spring Security CSRF filter is active (no Spring Security on the
  classpath). The CSRF header is therefore a transitional no-op today.

### 4.11 CORS

`CorsConfig` (`WebMvcConfigurer`) reads `app.cors.allowed-origins` (comma-split):

- `/api/**` — methods `GET, POST, PUT, DELETE, PATCH, OPTIONS`; headers
  `Authorization, Content-Type, Accept, X-Requested-With, X-CSRF-TOKEN`;
  exposed header `Content-Disposition`; `allowCredentials=false`; `maxAge=3600`.
- `/assistant/**` — methods `GET, POST, OPTIONS`; headers
  `Authorization, Content-Type, Accept`; `allowCredentials=false`.

Default origin is `http://localhost:5173` (Vite dev server) in the default
profile and `http://localhost:3000` (Nginx) in the `docker` profile. See
[§10 Environment Variables](#10-environment-variables).

### 4.12 AI / Ollama

- Spring AI **Ollama** starter (`spring-ai-starter-model-ollama`).
- `application.yml`: `spring.ai.ollama.base-url=http://localhost:11434`,
  `spring.ai.ollama.chat.options.model=qwen2.5:0.5b`, `temperature=0.2`.
- Docker: `OLLAMA_BASE_URL=http://ollama:11434`.
- `ChatModel` / `ChatClient.Builder` are injected via `ObjectProvider`, so the
  app **boots and runs offline** when Ollama is unreachable (deterministic rules
  + tools only).
- **Tool beans** (`AssistantToolConfiguration`): `getMonthlyFinancialSummary`,
  `getCategorySpend`, `searchTransactions` — plain `Function` beans with
  `@Description`, wired to `FinanceEngine` / `TransactionService`.
- **Assistant flow** (`FinancialAssistantService.processUserQuery`): persist the
  user message, get the deterministic answer from `AssistantService.ask`
  (regex intent router: category/breakdown/spend → breakdown; summary/saving/
  income/expense/total → summary; transaction/payment/merchant → search), then
  if a `ChatClient.Builder` is available, re-prompt the model with the
  deterministic data as the source of truth and sanitize the output (rejects
  code-like content). Falls back to the deterministic answer on any model error.
- **Safety invariants:** model never writes to the DB, never invents IDs, never
  does arithmetic; missing references force `NEEDS_REVIEW`; secrets stay
  server-side (the widget posts only `{message, conversationId}`).

---

## 5. Frontend

### 5.1 Technology stack

React 19.3.0 + TypeScript 5.9.3 + Vite 8.3.2 + React Router DOM 7.18.4 +
TanStack Query 5.102.8 + React Hook Form 7.89.0 + Zod 4.6.5. Tooling: ESLint
9.35.0, Prettier 3.9.9, Vitest 4.1.11 (+ jsdom 27). Docker build uses
`node:22-alpine`; runtime is `nginx:alpine`.

### 5.2 Project structure

```text
frontend/src/
├── main.tsx                    (React root; QueryClientProvider + BrowserRouter)
├── app/
│   ├── App.tsx                 (renders <AppRouter/>)
│   └── router.tsx              (all routes, nested under <AppShell/>)
├── components/
│   ├── layout/                 (AppShell = Navigation + Outlet + FloatingChat)
│   │   ├── AppShell.tsx
│   │   └── Navigation.tsx      (nav links: dashboard, transactions, import, review,
│   │                           investments, goals, assistant, settings)
│   └── common/                 (reusable UI + the floating chat widget)
│       ├── ui.tsx              (Button, Card, Badge, EmptyState, LoadingState,
│       │                       ErrorState, Toast, PageTitle, ConfirmDialog)
│       ├── FormInput.tsx       (Input, Select, FieldError)
│       └── FloatingChat.tsx    (launcher + drawer; calls askWidget)
├── features/
│   ├── HomePage.tsx
│   ├── dashboard/DashboardPage.tsx
│   ├── transactions/TransactionsPage.tsx
│   ├── import/ImportPage.tsx
│   ├── review/ReviewPage.tsx
│   ├── investments/InvestmentsPage.tsx
│   ├── goals/GoalsPage.tsx
│   ├── assistant/AssistantPage.tsx
│   ├── settings/SettingsPage.tsx
│   └── budget/BudgetPage.tsx   (placeholder — see §5.4)
├── services/
│   ├── http/client.ts          (centralized HTTP client — see §5.5)
│   └── api/
│       ├── chat.ts             (askWidget → /api/v1/chat/widget; askAssistant → /assistant/ask)
│       ├── legacy.ts           (LEGACY — HTML scraping adapter; see §5.9)
│       └── parsers.ts          (DOMParser helpers used only by legacy.ts)
├── types/domain.ts             (TypeScript domain interfaces)
├── hooks.ts                    (useToast)
└── styles/index.css            (design tokens + component CSS, no Tailwind)
```

### 5.3 Routing

All routes are nested under `<AppShell/>` (Navigation + `<Outlet/>` +
`FloatingChat`). Defined in `frontend/src/app/router.tsx`:

| Route | Component | Feature | Data source |
|---|---|---|---|
| `/` | `HomePage` | Landing / nav cards | static |
| `/dashboard` | `DashboardPage` | Dashboard | `legacyApi.dashboard` (HTML) |
| `/transactions` | `TransactionsPage` | Transactions | `legacyApi.transactions` (HTML) |
| `/import` | `ImportPage` | Import | `legacyApi.imports` (HTML) |
| `/review` | `ReviewPage` | Review queue | `legacyApi.review` (HTML) |
| `/investments` | `InvestmentsPage` | Investments | `legacyApi.investments` (HTML) |
| `/goals` | `GoalsPage` | Goals | `legacyApi.goals` (HTML) |
| `/assistant` | `AssistantPage` | AI assistant page | `askAssistant` (JSON `/assistant/ask`) |
| `/settings` | `SettingsPage` | Settings | `settings.loadSettings` (JSON `/api/v1`) |
| `/budget` | `BudgetPage` | **Placeholder** | none |
| `*` | `NotFound` | redirect to `/` | — |

> **Important:** most feature pages still source data via `legacyApi` (HTML
> scraping), **not** the JSON `/api/v1` endpoints. The **Settings** page,
> the Assistant page, and the FloatingChat widget already use JSON.
> See [§5.9 Legacy integration](#59-legacy-integration) and
> [§28 Current limitations](#28-current-limitations).

### 5.4 Features

- **Dashboard** — KPI cards (income/expense/savings/savings-rate), CSS bar
  chart + donut legend of category spend, recent-transactions table. Uses
  TanStack Query `['dashboard']`, `staleTime: 30_000`.
- **Transactions** — table (latest 200) + inline create form (react-hook-form +
  zod), delete with `ConfirmDialog`, query invalidation on mutation.
- **Import** — paste textarea + file upload; per-batch stat cards; batch history
  table.
- **Review** — `NEEDS_REVIEW` rows with Approve / Reject / Re-categorize
  (category `<Select>`).
- **Investments** — table + create form (type `<Select>`: MUTUAL_FUND, SIP, GOLD,
  STOCKS, RETIREMENT).
- **Goals** — goal cards with progress bars + contribution input.
- **Assistant** — question input + answer box; calls `askAssistant`.
- **Settings** — persons / accounts / merchant-rules tables + add forms; JSON
  export (blob download) / import (file picker).
- **Budget** — **placeholder only.** `BudgetPage` explicitly renders that no
  budget Thymeleaf template or backend contract exists. Do **not** fabricate
  budget fields or endpoints.
- **FloatingChat** (global) — fixed launcher + drawer on every page; calls
  `askWidget` with a **hardcoded** `conversationId`
  (`'71829fd3-a915-4ba0-ad57-16e0e7352444'`), so all widget users currently
  share one conversation.

### 5.5 API layer (centralized HTTP client)

`frontend/src/services/http/client.ts` is the **only** HTTP entry point.
Components and feature API services call it; **never** call raw `fetch()` inside
a reusable component.

- `API_ROOT = import.meta.env.VITE_API_BASE_URL || ''`. `resolveUrl(path)`
  prepends `API_ROOT` unless `path` is already absolute (`/^https?:\/\//`).
- `getJson<T>(path)` — `GET` with `Accept: application/json`, returns parsed `T`.
- `postJson<T>(path, payload)` — `POST` JSON, returns parsed `T`.
- `postForm(path, values)` — `POST` form-urlencoded, or `multipart/form-data`
  when any value is a `Blob`.
- `postFormForBlob(path)` — `POST` returning a `Blob` (used for JSON export).
- `fetchHtml(path, init)` — `GET` with `Accept: text/html`, parses the response
  with `DOMParser`, extracts `meta[name="_csrf"]` / `meta[name="_csrf_header"]`
  and stores them via `setCsrf`.
- `ApiError` — carries `status` + `details`; `toApiError` maps status codes to
  friendly messages (400/401/403/404/409/5xx).
- CSRF: `setCsrf`/`getCsrf` store a token/header pair; `postJson`/`postForm`/
  `postFormForBlob` attach the header if present (transitional no-op today —
  see §4.10).

**Call flow:**

```text
React feature page
      ↓
feature API service (services/api/chat.ts  OR  services/api/legacy.ts)
      ↓
centralized HTTP client (services/http/client.ts)
      ↓
/api/v1  or  /assistant  or  Thymeleaf page path
      ↓
Nginx (production)  ── /api/* and /assistant/* → backend:8080
      ↓
Spring Boot
```

### 5.6 State management

TanStack Query (`@tanstack/react-query`) for all server state. `main.tsx`
configures `QueryClient` with `retry: 1` and `refetchOnWindowFocus: false`.
Pages use `useQuery` for reads and `useMutation` for writes, invalidating the
relevant query key on success (e.g. `['transactions']`, `['review']`,
`['goals']`, `['settings']`, `['imports']`, `['investments']`). There is no
global client state library (no Redux/Zustand).

### 5.7 Forms

React Hook Form + Zod. Pattern per page: define a `z.object` schema,
`useForm<T>({ defaultValues })`, validate with `schema.safeParse(values)` on
submit, show the first issue via `useToast`, then `useMutation`. Reusable
`Input` / `Select` / `FieldError` primitives in `components/common/FormInput.tsx`.

### 5.8 Error handling

Every data page renders three states: `LoadingState` (spinner), `ErrorState`
(message + Retry button calling `query.refetch()`), and `EmptyState` (no rows).
Mutations surface errors through `useToast` (`show(error.message, 'error')`).
The HTTP client throws `ApiError` on non-2xx, which mutations catch.

### 5.9 Legacy integration

`frontend/src/services/api/legacy.ts` is the **transitional** data adapter.

> **LEGACY — DO NOT COPY FOR NEW FEATURES.**

It fetches the **Thymeleaf-rendered HTML** pages (`fetchHtml('/dashboard')`,
`'/transactions'`, etc.) and parses tables/`<select>` options/`<form>` actions
with `DOMParser` helpers in `parsers.ts`. It exists because, when the React app
was first built, the Spring Boot JSON controllers were not yet available. The
JSON `/api/v1` endpoints now **are** available, so new code must use typed JSON
clients instead.

- **Local dev (Vite `:5173`):** works, because `frontend/.env` sets
  `VITE_API_BASE_URL=http://localhost:8080`, so `fetchHtml('/dashboard')` calls
  the backend directly and receives real Thymeleaf HTML (CORS allows
  `localhost:5173`).
- **Docker production (`:3000`):** does **not** work for these pages — Nginx
  serves the React SPA (`index.html`) for `/dashboard`, `/transactions`, …
  (only `/api/*` and `/assistant/*` are proxied), so the parser receives the
  React shell and finds no tables. The pages render empty.

The migration replaces each `legacyApi.*` call with a typed JSON client hitting
`/api/v1` (the pattern used in `chat.ts` and `settings.ts`). The page
components were already isolated behind `legacyApi`, so they can be swapped
without rewriting the pages. **Settings is the first migrated page**
(`services/api/settings.ts`); the remaining pages follow the same pattern.

---

## 6. Backend ↔ Frontend API Contract

The **canonical** contract is the JSON REST API under `/api/v1` (§4.3). The
frontend must call these paths via the centralized HTTP client, **not** the
Thymeleaf HTML paths.

| Frontend need | Use (current) | Should use (target) |
|---|---|---|
| Dashboard data | `legacyApi.dashboard` → `GET /dashboard` (HTML) | `GET /api/v1/dashboard/summary`, `/breakdown`, `/goals`, `/recent` |
| Transactions list | `legacyApi.transactions` → `GET /transactions` (HTML) | `GET /api/v1/transactions` |
| Create transaction | `legacyApi.createTransaction` → `POST /transactions/create` (form) | `POST /api/v1/transactions` (JSON) |
| Delete transaction | `legacyApi.deleteTransaction` → `POST /transactions/{id}/delete` (form) | **no JSON endpoint exists** — see §28 |
| Review queue | `legacyApi.review` → `GET /review` (HTML) | `GET /api/v1/transactions/review` |
| Approve/reject/recategorize | `legacyApi.*` → `POST /review/{id}/…` (form) | `POST /api/v1/transactions/{id}/approve` etc. |
| Import | `legacyApi.importPaste/Upload` → `POST /import/…` (form) | `POST /api/v1/import/paste` (JSON) / `POST /api/v1/import/upload` (multipart) |
| Import history | `legacyApi.imports` → `GET /import` (HTML) | `GET /api/v1/import/batches` |
| Investments | `legacyApi.investments` → `GET /investments` (HTML) | `GET /api/v1/investments` / `POST /api/v1/investments` |
| Goals | `legacyApi.goals` → `GET /goals` (HTML) | `GET /api/v1/goals` / `POST /api/v1/goals` / `POST /api/v1/goals/{id}/contribute` |
| Settings refs | `settings.loadSettings` → `GET /api/v1/settings/{persons,accounts,rules,categories}` (JSON) | already JSON ✅ (migrated) |
| Settings create | `legacyApi.add*` → `POST /settings/…` (form) | `POST /api/v1/settings/{person,account,rule}` (JSON) |
| Backup export/import | `settings.exportBackup/importBackup` → `GET /api/v1/settings/export` / `POST /api/v1/settings/import` (JSON) | already JSON ✅ (migrated) |
| Widget chat | `askWidget` → `POST /api/v1/chat/widget` (JSON) | already JSON ✅ |
| Assistant page | `askAssistant` → `POST /assistant/ask` (JSON) | already JSON ✅ |

**Contract change rule:** if a backend endpoint changes, update **all** affected
layers — controller → DTO → frontend API service → feature page → tests → this
README. Never update only the frontend or only the controller.

---

## 7. Nginx

`frontend/nginx.conf` (copied to `/etc/nginx/conf.d/default.conf` in the
frontend image):

```nginx
server {
    listen 80;
    server_name _;
    root /usr/share/nginx/html;
    index index.html;

    # React Router — SPA fallback
    location / { try_files $uri $uri/ /index.html; }

    # Backend API proxy — /api/ prefix PRESERVED
    location /api/ { proxy_pass http://backend:8080/api/; … }

    # Existing assistant endpoint — /assistant/ prefix PRESERVED
    location /assistant/ { proxy_pass http://backend:8080/assistant/; … }
}
```

**Routing behavior (verified):**

```text
Browser → http://localhost:3000
   │
   ├─ /api/*        → proxy_pass http://backend:8080/api/*   (prefix preserved)
   │                  e.g. /api/v1/chat/widget → backend:8080/api/v1/chat/widget
   ├─ /assistant/*  → proxy_pass http://backend:8080/assistant/*
   └─ everything else (/, /dashboard, /transactions, …)
                    → try_files … → /index.html  (React SPA)
```

- `proxy_pass http://backend:8080/api/` (with trailing slash) **preserves** the
  `/api/` prefix, so `/api/v1/...` reaches the backend as `/api/v1/...`. This
  is correct and matches the backend `@RequestMapping("/api/v1")`.
- **Page routes are NOT proxied.** `/dashboard`, `/transactions`, etc. are served
  by Nginx as the React SPA. This is why `legacyApi` (HTML scraping) does not
  work in the Docker deployment (§5.9).

---

## 8. Docker Architecture

```text
                    Docker Compose
                         │
        ┌────────────────┼─────────────────┐
        │                │                 │
        ▼                ▼                 ▼
   Frontend          Backend            Ollama
   (Nginx)        (Spring Boot)        (AI model)
    :3000              :8080              :11434
       │                 │                 │
       └── /api/*, ─────►│◄──── Ollama ───┘
          /assistant/*        (http://ollama:11434)
```

### Frontend container
- Build stage: `node:22-alpine`, `npm ci`, `npm run build` (`tsc -b && vite build`).
- Serve stage: `nginx:alpine`, copies `nginx.conf` → `/etc/nginx/conf.d/default.conf`,
  copies `dist/` → `/usr/share/nginx/html`, `EXPOSE 80`.
- Compose maps `3000:80`.

### Backend container
- Build stage: `eclipse-temurin:17-jdk-jammy`, `./gradlew clean bootJar --no-daemon`.
- Runtime stage: `eclipse-temurin:17-jre-jammy`, `WORKDIR /app`, `mkdir -p /app/data`,
  copies JAR → `app.jar`, `EXPOSE 8080`.
- `JAVA_OPTS="-XX:+UseSerialGC -Xms128m -Xmx512m"`.
- Entrypoint: `sh -c "java $JAVA_OPTS -jar app.jar"`.
- Compose maps `8080:8080`, mounts `finance_data:/app/data`, sets
  `SPRING_PROFILES_ACTIVE=docker`.

### Ollama container
- Image `ollama/ollama:latest`, container `finance-tracker-ollama`, maps
  `11434:11434`, volume `ollama_data:/root/.ollama`, env
  `OLLAMA_HOST=0.0.0.0:11434`, `OLLAMA_KEEP_ALIVE=10m`, healthcheck
  `ollama list` (30s interval, 10s timeout, 5 retries).

### Ollama-init container (one-shot model pull)
- Image `ollama/ollama:latest`, container `finance-tracker-ollama-init`,
  `depends_on: ollama (service_healthy)`, env `OLLAMA_HOST=http://ollama:11434`,
  entrypoint `/bin/sh -c`, command `ollama pull qwen2.5:0.5b`, `restart: "no"`.

---

## 9. Docker Compose

`docker-compose.yml` defines four services. `docker compose config` validates
successfully (verified).

| Service | Container | Image / Build | Ports | Volumes | Environment | Depends on |
|---|---|---|---|---|---|---|
| `ollama` | `finance-tracker-ollama` | `ollama/ollama:latest` | `11434:11434` | `ollama_data:/root/.ollama` | `OLLAMA_HOST=0.0.0.0:11434`, `OLLAMA_KEEP_ALIVE=10m` | — (healthcheck `ollama list`) |
| `ollama-init` | `finance-tracker-ollama-init` | `ollama/ollama:latest` | — | — | `OLLAMA_HOST=http://ollama:11434` | `ollama: service_healthy` |
| `backend` | `finance-tracker-backend` | build `.` / `Dockerfile` | `8080:8080` | `finance_data:/app/data` | `SPRING_PROFILES_ACTIVE=docker`, `APP_CORS_ALLOWED_ORIGINS=http://localhost:3000`, `OLLAMA_BASE_URL=http://ollama:11434`, `SPRING_DATASOURCE_URL=jdbc:sqlite:/app/data/finance-tracker-ai.db` | `ollama: service_healthy`, `ollama-init: service_completed_successfully` |
| `frontend` | `finance-tracker-frontend` | build `./frontend` / `Dockerfile` | `3000:80` | — | — | `backend` |

Top-level: `networks: finance-network (bridge)` and `volumes: ollama_data,
finance_data`.

> **Note:** `finance-network` is **declared but not attached** to any service
> (no service has a `networks:` key). All services therefore communicate on the
> Compose **default** project network, where service-name resolution
> (`backend`, `ollama`) works. `finance-network` is effectively dead config;
> removing it (or attaching services to it) is a safe future cleanup.

**Startup order:** `ollama` (healthy) → `ollama-init` (pulls `qwen2.5:0.5b`,
completes) → `backend` (runs Flyway, starts) → `frontend`.

---

## 10. Environment Variables

| Variable | Service | Purpose | Default | Required |
|---|---|---|---|---|
| `SPRING_PROFILES_ACTIVE` | backend | Activates `application-docker.yml` | — (compose sets `docker`) | In Docker |
| `APP_CORS_ALLOWED_ORIGINS` | backend | CORS allowed origins (comma-separated) | `http://localhost:5173` (default profile) / `http://localhost:3000` (docker profile) | No |
| `OLLAMA_BASE_URL` | backend | Ollama endpoint used by Spring AI | `http://localhost:11434` (default) / `http://ollama:11434` (docker) | No |
| `SPRING_DATASOURCE_URL` | backend | SQLite JDBC URL | `jdbc:sqlite:finance-tracker-ai.db` (default, cwd) / `jdbc:sqlite:/app/data/finance-tracker-ai.db` (docker) | No |
| `JAVA_OPTS` | backend (Docker) | JVM flags | `-XX:+UseSerialGC -Xms128m -Xmx512m` | No |
| `OLLAMA_HOST` | ollama / ollama-init | Ollama bind address | `0.0.0.0:11434` (ollama) / `http://ollama:11434` (init) | In Compose |
| `OLLAMA_KEEP_ALIVE` | ollama | Model keep-alive | `10m` | In Compose |
| `VITE_API_BASE_URL` | frontend | API root prepended by the HTTP client | `http://localhost:8080` (`frontend/.env`, **local dev only**) | No |
| `VITE_BACKEND_ORIGIN` | frontend | Vite dev proxy target | `http://localhost:8080` | No |
| `VITE_APP_TITLE` | frontend | App title | `Finance Tracker AI` | No |

**Docker vs host URL distinction (critical):**

- Inside Docker, the backend reaches Ollama at **`http://ollama:11434`** (the
  Compose service name). The browser reaches the backend through Nginx at
  **`http://localhost:3000`** (same-origin `/api/*`), so `VITE_API_BASE_URL`
  must be **empty** in the production build (it is, because `frontend/.env` is
  excluded by `frontend/.dockerignore`).
- In local development, the frontend (Vite `:5173`) reaches the backend directly
  at **`http://localhost:8080`** (`VITE_API_BASE_URL=http://localhost:8080`),
  and the backend reaches Ollama at **`http://localhost:11434`**.

> **Inconsistency to be aware of:** `frontend/README.md` advises keeping
> `VITE_API_BASE_URL` empty in dev so requests go through the Vite proxy, but the
> actual `frontend/.env` sets it to `http://localhost:8080` (direct backend
> calls, bypassing the Vite proxy). The actual `.env` wins: dev uses direct
  cross-origin calls (allowed by CORS on `localhost:5173`). The Vite proxy config
  in `vite.config.ts` (proxying `/dashboard`, `/transactions`, `/api`, … to
  `VITE_BACKEND_ORIGIN`) is currently bypassed for API calls because `API_ROOT`
  is absolute.

---

## 11. Database Persistence

**Local dev (no Docker):** the SQLite file is created in the **working
directory** as `finance-tracker-ai.db` (`spring.datasource.url=jdbc:sqlite:finance-tracker-ai.db`).
Flyway applies `V1`–`V7` on first run.

**Docker:**

```text
Backend container filesystem
        │
        ▼
/app/data/finance-tracker-ai.db   ←  SPRING_DATASOURCE_URL
        │
        ▼
Docker named volume  finance_data  →  /app/data
        │
        ▼
Persistent SQLite database (survives container rebuilds/removal)
```

**Important:** the repository-root `finance-tracker-ai.db` (your local dev
data) is **excluded** from the Docker build context by `.dockerignore`
(`*.db`). It is **not** copied into the backend image. Docker therefore starts
with a **fresh** database in the `finance_data` volume (seeded by Flyway
`V2`). Local dev data is **not** automatically preserved in Docker — to move
data into Docker, copy the file into the volume or use the JSON export/import.

---

## 12. Ollama

| Aspect | Value |
|---|---|
| Service / container | `ollama` / `finance-tracker-ollama` |
| Image | `ollama/ollama:latest` |
| Model | **`qwen2.5:0.5b`** (pulled by the `ollama-init` one-shot service) |
| Port | `11434` (host `11434` → container `11434`) |
| Volume | `ollama_data:/root/.ollama` (persists the model) |
| Health check | `ollama list`, 30s interval, 10s timeout, 5 retries |
| Backend URL (Docker) | `http://ollama:11434` (`OLLAMA_BASE_URL`) |
| Backend URL (host/local) | `http://localhost:11434` |
| Init behavior | `ollama-init` runs `ollama pull qwen2.5:0.5b` once, then exits (`restart: "no"`); `backend` waits for it via `service_completed_successfully` |

The backend uses Spring AI's Ollama integration. `ChatModel` / `ChatClient.Builder`
are obtained through `ObjectProvider`, so if Ollama is down the app still boots
and answers from deterministic rules + tools (no model call).

---

## 13. Local Development

### Prerequisites
- **Java 17** (the wrapper targets `VERSION_17`; a system JDK 21 is not required,
  and JDK 17 is what is installed/verified here).
- Node.js 18+ (for the React frontend; the Docker build uses Node 22).
- Ollama running locally on `http://localhost:11434` with `qwen2.5:0.5b` pulled
  (optional — the app runs offline without it).
- No DB server needed — SQLite file is created on first run.

### Backend

```bash
./gradlew clean build        # compile + package (+ checkstyle + tests)
./gradlew bootRun            # start; serves http://localhost:8080
```

### Frontend

```bash
cd frontend
npm ci            # or: npm install
npm run dev       # Vite dev server; http://localhost:5173
```

In dev, the frontend calls the backend directly at `http://localhost:8080`
(because `frontend/.env` sets `VITE_API_BASE_URL=http://localhost:8080`), and
CORS allows `http://localhost:5173`.

### Production frontend build (local)

```bash
cd frontend
npm run build     # tsc -b && vite build → dist/
```

### WSL / bind-mounted checkouts

If Gradle file locks stall on `/mnt/c/...`:

```bash
export GRADLE_USER_HOME=/tmp/gradle-home
./gradlew clean build -x test --no-daemon --project-cache-dir /tmp/fnc-cache
```

---

## 14. Docker Development

```bash
docker compose config            # validate compose file (verified OK)
docker compose build             # build backend + frontend images
docker compose up -d             # start ollama, ollama-init, backend, frontend
docker compose down              # stop (volumes persist unless -v)
docker compose logs -f backend
docker compose logs -f frontend
docker compose logs -f ollama
docker compose up -d --build backend     # rebuild only backend after code change
docker compose up -d --build frontend    # rebuild only frontend after code change
```

---

## 15. Build

### Backend

```bash
./gradlew clean build     # compile, checkstyle, test, jacoco, bootJar
./gradlew clean test      # runs Checkstyle + JaCoCo + 36 tests (see §25)
./gradlew bootJar         # package the executable JAR only
```

Checkstyle (`checkstyle.xml`, max 1000 warnings) and JaCoCo run as part of
`./gradlew test`. The Checkstyle config enforces `UnusedImportsCheck` and
`AvoidStarImportCheck` and a 300-line file-length limit.

### Frontend

```bash
cd frontend
npm run lint          # eslint .
npm run format:check  # prettier --check .
npm test              # vitest run
npm run build         # tsc -b && vite build
```

---

## 16. Run

### Stack via Docker (recommended)

```bash
docker compose up -d
# Frontend: http://localhost:3000   (React SPA via Nginx)
# Backend:  http://localhost:8080   (Thymeleaf SSR + /api/v1 JSON)
# Ollama:   http://localhost:11434
```

### Stack locally (no Docker)

```bash
# terminal 1 — backend
./gradlew bootRun                 # http://localhost:8080

# terminal 2 — frontend
cd frontend && npm run dev        # http://localhost:5173

# terminal 3 — Ollama (optional)
ollama serve && ollama pull qwen2.5:0.5b
```

### Stopping a local backend

Find the listener on 8080 and kill it:

```bash
ss -ltnp | grep 8080
kill -9 <pid>
```

---

## 17. Verification

Run these after startup to verify the full stack:

```bash
# 1. Compose config is valid
docker compose config

# 2. All services are up
docker compose ps

# 3. Ollama is healthy and the model is present
docker exec finance-tracker-ollama ollama list          # should list qwen2.5:0.5b
docker compose logs ollama-init                          # should show pull completed

# 4. Backend Thymeleaf home responds
curl -i http://localhost:8080/                           # HTTP 200 HTML

# 5. Backend JSON API responds
curl -i "http://localhost:8080/api/v1/dashboard/summary?yearMonth=2026-09"
curl -i "http://localhost:8080/api/v1/dashboard/goals"
curl -i "http://localhost:8080/api/v1/settings/persons"

# 6. Assistant JSON endpoint responds
curl -i -X POST http://localhost:8080/assistant/ask \
     -H 'Content-Type: application/json' \
     -d '{"question":"What is my summary for 2026-09?"}'

# 7. Widget chat endpoint responds (blank message → HTTP 400 via validation)
curl -i -X POST http://localhost:8080/api/v1/chat/widget \
     -H 'Content-Type: application/json' \
     -d '{"message":""}'

# 8. Frontend loads (React SPA served by Nginx)
curl -i http://localhost:3000/                           # HTTP 200 index.html

# 9. Nginx proxies /api/* to the backend (prefix preserved)
curl -i "http://localhost:3000/api/v1/dashboard/goals"  # HTTP 200 JSON via Nginx
```

Checklist: Compose validates → backend starts (Flyway applies V1–V7) →
frontend starts → Ollama healthy → model present → backend API responds →
frontend loads → React→Nginx→Backend works for `/api/*` and `/assistant/*` →
backend→Ollama works (or app runs offline) → database/Flyway works.

---

## 18. Troubleshooting

### Docker permission

```bash
docker ps          # verify you can talk to the Docker daemon
```
If permission denied, add your user to the `docker` group or prefix with `sudo`.

### Port 11434 already in use (host Ollama)

The Compose `ollama` service owns host port `11434`. If a local Ollama is
running, stop it first:

```bash
sudo lsof -i :11434
sudo systemctl stop ollama     # or: ollama stop qwen2.5:0.5b
```

### Ollama initialization

```bash
docker compose logs ollama-init        # did the pull succeed?
docker exec finance-tracker-ollama ollama list
```

### Backend logs

```bash
docker compose logs --tail=200 backend
```
Look for Flyway migration lines and `Started FinanceTrackerApplication`.

### Frontend logs

```bash
docker compose logs --tail=200 frontend
```

### Full stack logs

```bash
docker compose logs --tail=100 backend frontend ollama ollama-init
```

### React feature pages show empty data in Docker

This is the **expected transitional limitation** (§5.9 / §28): those pages still
use `legacyApi` (HTML scraping), which only works in local dev. Use the Thymeleaf
UI on `http://localhost:8080` for full functionality, or migrate the pages to
the JSON `/api/v1` endpoints.

### Backend test failures

`./gradlew clean test` currently reports **2 failures** in `DashboardServiceTest`
(see §25). They are caused by `FinanceEngine` (which needs `JdbcTemplate`) being
`@Autowired` in a `@DataJpaTest` slice. This is a test-infrastructure issue, not
a runtime defect — the app itself starts and runs.

---

## 19. Adding a New Backend Feature

Follow the existing pattern exactly. For a new domain feature (e.g. "budgets"):

1. **Inspect** the closest existing feature (e.g. `Goal`/`GoalService`/`GoalRepository`).
2. **Database change?** If yes, add a Flyway migration (§21) — never modify an
   applied migration.
3. **Entity** in `domain/entity/` (follow the closest existing entity — note only
   `Person`/`Account`/`Transaction` extend `BaseEntity`; others declare their own
   `@Id`).
4. **JPA repository** in `repository/jpa/` extending `JpaRepository` (unless the
   feature needs dynamic SQL, then a `JdbcTemplate` repository in `repository/`).
5. **Request DTO** in `dto/` (a `record` with Jakarta Validation annotations on
   every write path).
6. **Response DTO** in `dto/` + a mapping method in `DtoMapper`.
7. **Service** in `service/` (`@Service`, `@Slf4j`, `@Transactional`; validate
   cross-references against existing data; `BigDecimal` + `HALF_UP` for any money).
8. **Controller endpoint** — JSON under `/api/v1` in `ApiController`
   (`@RestController`), or a Thymeleaf page in `AppPageController`/`ActionController`
   if it is an SSR page. No business logic in the controller.
9. **Exception handling** — throw `IllegalArgumentException` (→400) /
   `IllegalStateException` (→422); `GlobalExceptionHandler` maps them.
10. **Test** in `src/test/...` (follow `TransactionServiceTest` /
    `ReferenceEntitiesJpaTest` patterns; note the `@DataJpaTest` + SQLite
    in-memory pattern and the `FinanceEngine` pitfall in §25).
11. Run `./gradlew clean build` and `./gradlew bootRun`; verify the endpoint.
12. **Update this README** (API inventory, DTO table, architecture) — the README
    is the living contract.

## 20. Adding a New Frontend Feature

1. **Types** in `frontend/src/types/domain.ts` (mirror the backend response DTO).
2. **JSON API service** — add functions that call the centralized HTTP client
   (`postJson`/`postForm`) against the **`/api/v1`** endpoints. Do **not** add
   to `legacy.ts` (that is migration-compatibility only) and do **not** call raw
   `fetch()` inside a component.
3. **Feature page** in `frontend/src/features/<name>/<Name>Page.tsx` using
   TanStack Query (`useQuery`/`useMutation`), react-hook-form + Zod, and the
   shared primitives in `components/common/` (`Card`, `Button`, `LoadingState`,
   `ErrorState`, `EmptyState`, `Toast`, `PageTitle`, `ConfirmDialog`, `Input`,
   `Select`).
4. **Route** in `frontend/src/app/router.tsx` (nested under `<AppShell/>`).
5. **Navigation link** in `components/layout/Navigation.tsx` if it is a top-level
   page.
6. **States** — always render `LoadingState`, `ErrorState` (with Retry), and
   `EmptyState`.
7. **Styling** — use the existing CSS classes/tokens in `styles/index.css`
   (yellow `#eab308`/`#ca8a04` brand, slate text, ivory `#fefce8` background).
   There is no Tailwind in the React app (Tailwind CDN is used only by the
   Thymeleaf pages).
8. `npm run lint`, `npm test`, `npm run build`.
9. Keep API paths consistent with `/api/v1`; never hardcode `backend:8080` or
   `http://ollama:11434` in browser code (use the centralized client + env).

## 21. Adding a Database Change

1. **Create a new Flyway migration** `src/main/resources/db/migration/V<next>__<description>.sql`
   (next is `V8`). Use the existing naming convention `V<n>__<snake_case>.sql`.
2. **Never modify an already-applied migration** (Flyway checksums them).
3. Update the corresponding **entity** and (if needed) **repository/service/DTO**.
   Remember `ddl-auto=validate` — the entity must match the migration exactly or
   startup fails.
4. Test the migration on a clean database (`docker compose down -v && docker
   compose up -d backend`) and against the existing seeded database.
5. Update this README's migration table (§4.9) and schema notes.

## 22. Adding a New API

1. Add the endpoint to `ApiController` (`@RestController`, `@RequestMapping("/api/v1")`)
   for JSON, or to `FloatingChatController` for chat. Use the HTTP method that
   matches the operation (`GET` read, `POST` create/action).
2. Use a validated request `record` DTO for any write body; return a response
   DTO (never an entity).
3. Follow `/api/v1` exactly. Do **not** create `/api/...`, `/v1/...`, or
   `/person` style paths. (The only exception is the pre-existing
   `/assistant/ask`, which is intentionally not under `/api/v1`.)
4. Delegate to a service; no business logic in the controller.
5. Add the endpoint to the §4.3 inventory and the §6 contract table, and update
   the frontend API service + feature that consumes it.

## 23. API Contract Rules

- All new endpoints use `/api/v1`.
- Reuse existing services; do not duplicate logic.
- No business logic in controllers.
- Use DTOs for API boundaries; entities never leave the service layer.
- Validate all input (Jakarta Validation + closed-world reference checks).
- Reuse `GlobalExceptionHandler` (`IllegalArgumentException`→400,
  `IllegalStateException`→422).
- Reuse `@Transactional` management; read paths use `@Transactional(readOnly=true)`.
- Schema changes require a Flyway migration; never edit an applied migration.
- Never invent an endpoint that is not implemented.
- A contract change requires updating **all** layers (backend DTO/controller,
  frontend API service, feature page, tests, README).

## 24. Legacy Thymeleaf Migration Rules

- **Do not delete working Thymeleaf functionality** unless explicitly asked. It
  remains the fully functional UI on `:8080`.
- **Do not blindly copy Thymeleaf/`legacyApi` patterns into new React features.**
  `legacy.ts` + `parsers.ts` are migration-compatibility code (LEGACY); new
  features use the JSON `/api/v1` endpoints via the centralized client.
- Mark code clearly: `LEGACY` (Thymeleaf SSR, `JdbcTemplate` repositories,
  `legacyApi`), `MIGRATION COMPATIBILITY` (the `legacyApi` bridge), `CURRENT`
  (JPA repositories, `ApiController`, React SPA), `NEW IMPLEMENTATION`.
- The strangler pattern is intentional: `JdbcTemplate` repositories own the
  legacy write/search paths; JPA repositories own the new typed paths. Migrate
  domain-by-domain; do not rip-and-replace.

## 25. Testing

### Backend

`./gradlew clean test` runs Checkstyle, JaCoCo, and JUnit 5 (36 `@Test` methods
across 10 classes: `TransactionServiceTest` (9), `ReferenceEntitiesJpaTest` (6),
`TransactionJpaRepositoryTest` (5), `PageReadServicesTest` (5),
`ExportServiceTest` (4), `InvestmentGoalServiceTest` (4), `PersonRepositoryTest`
(4), `DashboardServiceTest` (3 — 2 failing), `AccountRepositoryTest` (3),
`CategoryRepositoryTest` (3)).

> **Current state (verified by running `./gradlew clean test`): 36 tests, 2
> FAIL, 34 PASS.** Both failures are in `DashboardServiceTest`
> (`goalsReturnsSeedGoalAsDto`, `recentTransactionsRespectsLimit`) and are caused
> by `@Autowired private FinanceEngine engine` — `FinanceEngine` is a `@Component`
> that requires a `JdbcTemplate`, which is **not** available in a `@DataJpaTest`
> slice (only JPA repositories + an embedded/`@AutoConfigureTestDatabase`
> datasource are configured). The test even mocks `FinanceEngine` in `setUp()`,
> but the field injection fails first. **AGENTS.md's claim that "all 36 tests
> pass" is currently false.** To fix, either mock `FinanceEngine` without
> `@Autowired` (construct `DashboardService` with the mock, as `setUp` already
> does) or use a full `@SpringBootTest` slice. Do **not** claim tests pass without
> running them.

Test patterns:
- `@DataJpaTest` + `@AutoConfigureTestDatabase(replace = NONE)` +
  `@TestPropertySource(properties = { "spring.datasource.url=jdbc:sqlite::memory:?cache=shared",
  "spring.datasource.driver-class-name=org.sqlite.JDBC" })` for repository tests.
- Services are instantiated directly with mocked/real repositories (e.g.
  `new ReferenceService(categories, persons, accounts, rules)`).

### Frontend

`cd frontend && npm test` (Vitest, jsdom). There is one test file,
`tests/parsers.test.ts`, covering the legacy HTML parsers. (The frontend
`IMPLEMENTATION-REPORT.md` notes that `npm install`/`lint`/`test`/`build` could
not be executed in the original authoring environment due to npm registry access;
run them on a machine with registry access to confirm.)

## 26. Production / Deployment Considerations

- **SQLite** is a file DB — fine for a single-user household app, not for
  concurrent multi-user production. Back up the `finance_data` volume (or use the
  JSON export) regularly.
- The React SPA is served by Nginx; the backend Thymeleaf UI remains available on
  `:8080`.
- No authentication — do not expose `:8080` or `:3000` to untrusted networks.
- Ollama model (`qwen2.5:0.5b`) is small; for better answers, pull a larger
  model and update `spring.ai.ollama.chat.options.model` (and the `ollama-init`
  pull command) consistently.
- The `finance-network` in `docker-compose.yml` is unused (§9).
- `frontend/.env` is excluded from the Docker build (`.dockerignore`), so the
  production bundle has an empty `API_ROOT` and uses same-origin `/api/*` through
  Nginx.

## 27. Definition of Done

A task is done when:

- `./gradlew clean build` succeeds (checkstyle passes).
- `./gradlew bootRun` starts cleanly and serves `:8080`.
- New/changed endpoints are listed in this README's §4.3 inventory.
- New frontend features use the centralized HTTP client + `/api/v1` (not
  `legacyApi`/raw `fetch`).
- Database changes are new Flyway migrations (never edits to applied ones).
- Tests were actually run and their results reported honestly.
- Docker build (`docker compose build`) succeeds and `docker compose up -d`
  starts all four services.
- This README was updated if the architecture, API, or contract changed.

## 28. Current Limitations

1. **React feature pages (except Settings) do not work in the Docker
   deployment.** Dashboard, Transactions, Import, Review, Investments, and
   Goals still consume data via `legacyApi` (Thymeleaf HTML scraping), which
   only works in local dev. In Docker, Nginx serves the React SPA for those
   paths (only `/api/*` and `/assistant/*` are proxied), so those pages render
   empty. The **Settings page has been migrated** to the JSON `/api/v1`
   endpoints (`services/api/settings.ts`) and works in Docker; the remaining
   pages follow the same migration pattern.
2. **No JSON delete-transaction endpoint.** Delete exists only as Thymeleaf
   `POST /transactions/{id}/delete`. There is no `DELETE /api/v1/transactions/{id}`.
3. **`/budget` is a placeholder** with no backend contract.
4. **FloatingChat uses a hardcoded `conversationId`**, so all widget users share
   one conversation.
5. **No authentication/authorization.**
6. **2 backend tests fail** (`DashboardServiceTest`) — see §25.
7. **`./gradlew clean build` fails Checkstyle** on 3 pre-existing violations in
   files unrelated to the React migration: `ChatConversation` and
   `FloatingChatController` use star imports, and `FinancialAssistantService` is
   359 lines (Checkstyle `FileLength` max is 300). `./gradlew clean compileJava`
   and `./gradlew clean test` do not run Checkstyle (it runs on `build`/`check`).
8. **CSRF client plumbing is a no-op** (no Spring Security CSRF filter).
9. **`finance-network` in Compose is unused** (§9).
10. **AGENTS.md is stale** ("no React", "all 36 tests pass") — this README is
    the authority.

## 29. Agent Implementation Contract

> **Before implementing any new feature, an agent MUST read this README and
> inspect the relevant existing source files.** Do not guess the architecture,
> API conventions, Docker setup, frontend structure, or backend patterns.

The agent must:

1. **Identify the existing architectural pattern** (controller → service →
   repository → SQLite; `BigDecimal`/`HALF_UP` for money; DTOs at the API
   boundary).
2. **Find the closest existing implementation** (e.g. `Goal` for a new goal-like
   feature) and reuse the same pattern.
3. **Identify backend API requirements** — which `/api/v1` endpoints are needed,
   with which request/response DTOs and validation.
4. **Identify database changes** — a new Flyway migration `V<next>` if the schema
   changes (never edit an applied migration; `ddl-auto=validate`).
5. **Identify frontend changes** — types, JSON API service (centralized client,
   `/api/v1`), feature page, route, navigation, states.
6. **Identify Docker/runtime implications** — env vars, ports, volumes, startup
   order, Ollama.
7. **Implement all affected layers** (not just one).
8. **Run the build** (`./gradlew clean build`; `cd frontend && npm run build`).
9. **Run the application** (`./gradlew bootRun`; `docker compose up -d`).
10. **Verify the API manually** (`curl` the new endpoint; check the React page).
11. **Run tests and report results honestly** (do not claim tests passed without
    running them; currently 34/36 pass).
12. **Update this README** if the architecture, API, or contract changed.

The agent must **NOT**:

- Invent APIs, database tables, DTO fields, environment variables, or Docker
  services.
- Replace the existing working architecture without justification.
- Remove Thymeleaf functionality automatically.
- Break existing API contracts.
- Hardcode Docker service names (`backend`, `ollama`) into browser-side React
  code.
- Put business logic in controllers or in React.
- Bypass the centralized HTTP client with raw `fetch()` in components.
- Modify an already-applied Flyway migration.
- Claim tests or Docker work without actually running/validating them.
- Document planned functionality as implemented.

---

*This README was rewritten from the actual source code, configuration, Docker
files, Flyway migrations, and a live `./gradlew clean test` run. Treat it as the
living implementation contract for future agents and developers.*
