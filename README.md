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
2. **React SPA** (the new UI, migration **complete**) served by Nginx on the
   frontend port `3000`. It is the primary UI and consumes the JSON REST API.
3. A **JSON REST API** (`/api/v1`) — the canonical contract the React SPA
   consumes (the Thymeleaf SSR UI remains available on `8080`).

> **Read this before implementing anything.** This README is the authoritative
> implementation contract. It was rewritten from the actual source code, not
> from the previous (largely stale) README. Where the previous README disagreed
> with the code, the code wins. See [§28. Current Limitations](#28-current-limitations)
> for the items that remain outstanding (budget placeholder, no auth, 2
> pre-existing test failures, 3 pre-existing Checkstyle violations).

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
| AI | Spring AI (Ollama starter) **or** the OpenCode server API (`AI_PROVIDER`) | **1.0.0** | `build.gradle.kts` (`spring-ai-bom`), `ai/opencode/` |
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
| React SPA | frontend Nginx `:3000` | `frontend/src/**` (React) | HTML/JS bundle | **CURRENT / primary UI (migration complete)** |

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
├── docker-compose.yml                    (backend, frontend + profile-gated ollama, ollama-init)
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
│   │   │   ├── llm/AssistantLlm.java             (LLM abstraction)
│   │   │   │   ├── SpringAiAssistantLlm.java     (provider=ollama)
│   │   │   │   └── (OpenCodeAssistantLlm is in opencode/)
│   │   │   ├── opencode/                         (provider=opencode)
│   │   │   │   ├── OpenCodeApiClient.java        (opencode serve HTTP API)
│   │   │   │   └── OpenCodeAssistantLlm.java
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
├── src/test/java/...                     (11 test classes, 38 @Test methods)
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
    │   ├── services/api/ (chat, dashboard, transactions, imports,
    │   │                  review, investments, goals, settings)
    │   ├── types/domain.ts / hooks.ts / styles/index.css
    ├── tests/api.test.ts
    └── reference/                        (copied Thymeleaf templates + API inventory, docs only)
```

> **Note on `AGENTS.md`:** it is a compact ramp-up that defers to this README as
> the authority. It records the 2 failing `DashboardServiceTest` cases and the 3
> pre-existing Checkstyle violations (see [§25 Testing](#25-testing)).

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
- `ai/*` — classifier, assistant intent router, conversation persistence,
  tool beans, and the `AssistantLlm` abstraction with the two
  selectable backends (`ai/llm/SpringAiAssistantLlm` for Ollama via
  Spring AI, `ai/opencode/OpenCodeAssistantLlm` for the OpenCode
  server API).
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

> `AppPageController` also exposes `POST /transactions/{id}/delete` (Thymeleaf
> form path, returns `204`). The **JSON** delete-transaction endpoint is
> `DELETE /api/v1/transactions/{id}` (see §4.3) — the React SPA uses that.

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
| DELETE | `/api/v1/transactions/{id}` | — | `204 No Content` | Delete a transaction |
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

> The React SPA deletes via `DELETE /api/v1/transactions/{id}` (§4.3). The
> Thymeleaf `POST /transactions/{id}/delete` remains for the SSR UI.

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
- **CSRF:** the frontend HTTP client has **no** CSRF-token plumbing (the
  `setCsrf`/`getCsrf` helpers were removed with the legacy HTML adapter),
  and **no** Spring Security CSRF filter is active (no Spring Security on
  the classpath). CSRF is therefore not enforced.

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

### 4.12 AI / LLM providers

Two pluggable LLM backends behind the `AssistantLlm`
interface (`ai/llm/AssistantLlm.java`), selected by
`app.ai.provider` (env `AI_PROVIDER`):

- **`ollama` (default)** — Spring AI **Ollama** starter
  (`spring-ai-starter-model-ollama`).
  `application.yml`: `spring.ai.ollama.base-url=http://localhost:11434`,
  `spring.ai.ollama.chat.options.model=qwen2.5:0.5b`, `temperature=0.2`.
  Docker: `OLLAMA_BASE_URL=http://ollama:11434`.
  Implemented by `SpringAiAssistantLlm` (wraps `ChatClient.Builder`).
- **`opencode`** — the **OpenCode server API** (`opencode serve`,
  default port `4096`). Implemented by `OpenCodeAssistantLlm` +
  `OpenCodeApiClient` (`ai/opencode/`). Each assistant call creates a
  session (`POST /session`), sends the prompt
  (`POST /session/{id}/message` with `{system, model:{providerID,modelID},
  parts:[{type:"text",text}]}`), extracts the assistant **text parts**,
  and deletes the session (`DELETE /session/{id}`). Config:
  `app.ai.opencode.base-url` (`OPENCODE_BASE_URL`),
  `app.ai.opencode.model` in OpenCode `provider/model` form
  (`OPENCODE_MODEL`, e.g. `ollama/qwen:latest`), optional HTTP basic
  auth (`OPENCODE_SERVER_USERNAME`/`OPENCODE_SERVER_PASSWORD` matching
  `OPENCODE_SERVER_USERNAME`/`OPENCODE_SERVER_PASSWORD` on the server),
  connect/read timeouts (5s/120s). **All OpenCode tools are disabled
  per request** (`tools-enabled: false` default) — the finance assistant
  is read-only and must never get `bash`/`edit`/`write`.
- **`none`** — no LLM bean; the app answers from deterministic rules +
  tools only.

`ChatModel` / `ChatClient.Builder` / the OpenCode client are injected
via `ObjectProvider`, so the app **boots and runs offline** when the
backing model server is unreachable (deterministic rules + tools only;
every LLM failure degrades to the deterministic answer).

- **Tool beans** (`AssistantToolConfiguration`): `getMonthlyFinancialSummary`,
  `getCategorySpend`, `searchTransactions` — plain `Function` beans with
  `@Description`, wired to `FinanceEngine` / `TransactionService`.
- **Assistant flow** (`FinancialAssistantService.processUserQuery`): persist the
  user message, get the deterministic answer from `AssistantService.ask`
  (regex intent router: category/breakdown/spend → breakdown; summary/saving/
  income/expense/total → summary; transaction/payment/merchant → search), then
  if an `AssistantLlm` is available, re-prompt the model with the
  deterministic data as the source of truth and sanitize the output (rejects
  code-like content). Falls back to the deterministic answer on any model error.
- **Safety invariants:** model never writes to the DB, never invents IDs, never
  does arithmetic; missing references force `NEEDS_REVIEW`; secrets stay
  server-side (the widget posts only `{message, conversationId}`).

> **Running the OpenCode backend:** start the server with
> `opencode serve --port 4096` (models come from the project
> `opencode.json` `provider.ollama.models`; the installed model must
> be listed there, e.g. `ollama/qwen:latest`), then run the backend
> with `AI_PROVIDER=opencode OPENCODE_MODEL=ollama/qwen:latest`.
> In Docker, the backend reaches a host `opencode serve` through
> `http://host.docker.internal:4096` (the `host-gateway` extra host).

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
│       ├── dashboard.ts        (loadDashboard → /api/v1/dashboard/*)
│       ├── transactions.ts     (list/create/delete → /api/v1/transactions)
│       ├── imports.ts          (listBatches/importPaste/importUpload → /api/v1/import/*)
│       ├── review.ts           (loadReview/approve/reject/recategorize)
│       ├── investments.ts      (list/create → /api/v1/investments)
│       ├── goals.ts            (list/create/contribute → /api/v1/goals)
│       └── settings.ts         (loadSettings/create*/export/import → /api/v1/settings/*)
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
| `/dashboard` | `DashboardPage` | Dashboard | `dashboard.loadDashboard` (JSON `/api/v1/dashboard/*`) |
| `/transactions` | `TransactionsPage` | Transactions | `transactions.loadTransactionsView` (JSON `/api/v1/transactions`) |
| `/import` | `ImportPage` | Import | `imports.*` (JSON `/api/v1/import/*`) |
| `/review` | `ReviewPage` | Review queue | `review.loadReview` (JSON `/api/v1/transactions/review`) |
| `/investments` | `InvestmentsPage` | Investments | `investments.loadInvestments` (JSON `/api/v1/investments`) |
| `/goals` | `GoalsPage` | Goals | `goals.listGoals` (JSON `/api/v1/goals`) |
| `/assistant` | `AssistantPage` | AI assistant page | `askAssistant` (JSON `/assistant/ask`) |
| `/settings` | `SettingsPage` | Settings | `settings.loadSettings` (JSON `/api/v1`) |
| `/budget` | `BudgetPage` | **Placeholder** | none |
| `*` | `NotFound` | redirect to `/` | — |

> **All feature pages source data via typed JSON API services** that call the
> `/api/v1` endpoints through the centralized HTTP client
> (`services/http/client.ts`). The `legacyApi` HTML-scraping adapter
> (`legacy.ts` + `parsers.ts`) has been **removed**. See
> [§5.9 API services](#59-api-services) and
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
  `askWidget`. `chat.ts` persists a **browser-local** `conversationId` in
  `localStorage` (generated per browser, then kept in sync with the
  `conversationId` the backend returns), so each browser keeps its own
  conversation.

### 5.5 API layer (centralized HTTP client)

`frontend/src/services/http/client.ts` is the **only** HTTP entry point.
Components and feature API services call it; **never** call raw `fetch()` inside
a reusable component.

- `API_ROOT = import.meta.env.VITE_API_BASE_URL || ''`. `resolveUrl(path)`
  prepends `API_ROOT` unless `path` is already absolute (`/^https?:\/\//`).
- `getJson<T>(path)` — `GET` with `Accept: application/json`, returns parsed `T`.
- `postJson<T>(path, payload)` — `POST` JSON, returns parsed `T`.
- `postNoBodyJson<T>(path)` — `POST` with no body, returns parsed `T` (e.g. goal contribute).
- `postVoid(path)` — `POST` with no body, expects no response body (approve/reject/recategorize).
- `deleteVoid(path)` — `DELETE`, expects no response body (`204`).
- `postForm<T>(path, values)` — `POST` `multipart/form-data`, returns parsed `T` (file upload).
- `ApiError` — carries `status` + `details`; `toApiError` maps status codes to
  friendly messages (400/401/403/404/409/5xx).
- All requests use `credentials: 'same-origin'`. No auth exists, so this sends
  credentials only for same-origin calls; cross-origin dev calls are therefore
  not blocked by CORS. There is no CSRF token plumbing (no Spring Security).

**Call flow:**

```text
React feature page
      ↓
feature API service (services/api/*.ts — chat, dashboard, transactions, …)
      ↓
centralized HTTP client (services/http/client.ts)
      ↓
/api/v1  or  /assistant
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

### 5.9 API services

Each feature has a typed JSON API service under `services/api/` that calls the
centralized HTTP client against the `/api/v1` endpoints. There is **no** HTML
scraping — `legacy.ts` and `parsers.ts` (the transitional `DOMParser` adapter
that scraped Thymeleaf HTML) have been **deleted**.

- **Local dev (Vite `:5173`):** `frontend/.env` sets
  `VITE_API_BASE_URL=http://localhost:8080`, so the client calls the backend
  directly (cross-origin; CORS allows `localhost:5173`).
- **Docker production (`:3000`):** `.env` is dockerignored, so `API_ROOT` is
  empty and the client calls same-origin `/api/*`, which Nginx proxies to the
  backend. Both deployments therefore hit the JSON API.

Service → endpoint map: `dashboard.ts`→`/api/v1/dashboard/*`,
`transactions.ts`→`/api/v1/transactions`, `imports.ts`→`/api/v1/import/*`,
`review.ts`→`/api/v1/transactions/review` + `/approve|/reject|/recategorize`,
`investments.ts`→`/api/v1/investments`, `goals.ts`→`/api/v1/goals`,
`settings.ts`→`/api/v1/settings/*`, `chat.ts`→`/api/v1/chat/widget` +
`/assistant/ask`.

---

## 6. Backend ↔ Frontend API Contract

The **canonical** contract is the JSON REST API under `/api/v1` (§4.3). The
frontend must call these paths via the centralized HTTP client, **not** the
Thymeleaf HTML paths.

| Frontend need | JSON API service call | Endpoint |
|---|---|---|
| Dashboard data | `dashboard.loadDashboard` | `GET /api/v1/dashboard/summary`, `/breakdown`, `/goals`, `/recent` |
| Transactions list | `transactions.loadTransactionsView` | `GET /api/v1/transactions` |
| Create transaction | `transactions.createTransaction` | `POST /api/v1/transactions` (JSON) |
| Delete transaction | `transactions.deleteTransaction` | `DELETE /api/v1/transactions/{id}` (`204`) |
| Review queue | `review.loadReview` | `GET /api/v1/transactions/review` |
| Approve/reject/recategorize | `review.approveTransaction` etc. | `POST /api/v1/transactions/{id}/approve` etc. |
| Import paste/upload | `imports.importPaste` / `imports.importUpload` | `POST /api/v1/import/paste` (JSON) / `POST /api/v1/import/upload` (multipart) |
| Import history | `imports.listBatches` | `GET /api/v1/import/batches` |
| Investments | `investments.loadInvestments` / `createInvestment` | `GET` / `POST /api/v1/investments` |
| Goals | `goals.listGoals` / `createGoal` / `contributeGoal` | `GET` / `POST /api/v1/goals` / `POST /api/v1/goals/{id}/contribute` |
| Settings refs | `settings.loadSettings` | `GET /api/v1/settings/{persons,accounts,rules,categories}` |
| Settings create | `settings.createPerson` etc. | `POST /api/v1/settings/{person,account,rule}` |
| Backup export/import | `settings.exportBackup` / `importBackup` | `GET /api/v1/settings/export` / `POST /api/v1/settings/import` |
| Widget chat | `chat.askWidget` | `POST /api/v1/chat/widget` |
| Assistant page | `chat.askAssistant` | `POST /assistant/ask` |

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
  by Nginx as the React SPA (client-side routing). The SPA calls the JSON API
  through `/api/*` (proxied), so it works fully in the Docker deployment (§5.9).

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
                              (only with --profile ollama)

   Backend AI backends (AI_PROVIDER):
     ollama   → http://ollama:11434   (Spring AI, profile-gated)
     opencode → http://host.docker.internal:4096 (opencode serve)
     none     → deterministic rules + tools only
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
- **Profile-gated** (`profiles: [ollama]`): deployed only with
  `docker compose --profile ollama up -d`. Without the profile the
  Ollama containers are **not deployed at all** — this is the flag to
  disable the Ollama deployment.

### Ollama-init container (one-shot model pull)
- Image `ollama/ollama:latest`, container `finance-tracker-ollama-init`,
  `profiles: [ollama]`, `depends_on: ollama (service_healthy)`, env
  `OLLAMA_HOST=http://ollama:11434`, entrypoint `/bin/sh -c`, command
  `ollama pull qwen2.5:0.5b`, `restart: "no"`.

### Backend container (AI note)
- Has **no** `depends_on` on the Ollama services (they are
  profile-gated; Compose rejects `depends_on` on disabled services).
  The backend degrades to deterministic answers until the LLM backend
  (Ollama or the OpenCode server) is reachable.
- `extra_hosts: host.docker.internal:host-gateway` lets the backend
  reach a host-run `opencode serve` at `http://host.docker.internal:4096`
  when `AI_PROVIDER=opencode`.

---

## 9. Docker Compose

`docker-compose.yml` defines four services; `ollama` and
`ollama-init` are **profile-gated** (`profiles: [ollama]`), so:

- `docker compose config` / `docker compose up -d` → **backend +
  frontend only** (Ollama deployment disabled — the flag to run
  without Ollama).
- `docker compose --profile ollama config` / `up -d` → all four
  services (both `docker compose config` variants validate
  successfully).

| Service | Container | Image / Build | Ports | Volumes | Environment | Depends on |
|---|---|---|---|---|---|---|
| `ollama` *(profile: ollama)* | `finance-tracker-ollama` | `ollama/ollama:latest` | `11434:11434` | `ollama_data:/root/.ollama` | `OLLAMA_HOST=0.0.0.0:11434`, `OLLAMA_KEEP_ALIVE=10m` | — (healthcheck `ollama list`) |
| `ollama-init` *(profile: ollama)* | `finance-tracker-ollama-init` | `ollama/ollama:latest` | — | — | `OLLAMA_HOST=http://ollama:11434` | `ollama: service_healthy` |
| `backend` | `finance-tracker-backend` | build `.` / `Dockerfile` | `8080:8080` | `finance_data:/app/data` | `SPRING_PROFILES_ACTIVE=docker`, `APP_CORS_ALLOWED_ORIGINS=http://localhost:3000`, `AI_PROVIDER`, `OLLAMA_BASE_URL=http://ollama:11434`, `OPENCODE_BASE_URL`, `OPENCODE_MODEL`, `OPENCODE_SERVER_USERNAME`, `OPENCODE_SERVER_PASSWORD`, `SPRING_DATASOURCE_URL=jdbc:sqlite:/app/data/finance-tracker-ai.db` | — (extra_hosts `host.docker.internal:host-gateway`) |
| `frontend` | `finance-tracker-frontend` | build `./frontend` / `Dockerfile` | `3000:80` | — | — | `backend` |

Top-level: `networks: finance-network (bridge)` and `volumes: ollama_data,
finance_data`.

> **Note:** `finance-network` is **declared but not attached** to any service
> (no service has a `networks:` key). All services therefore communicate on the
> Compose **default** project network, where service-name resolution
> (`backend`, `ollama`) works. `finance-network` is effectively dead config;
> removing it (or attaching services to it) is a safe future cleanup.

**Startup order (with `--profile ollama`):** `ollama` (healthy) →
`ollama-init` (pulls `qwen2.5:0.5b`, completes) → `backend` (runs
Flyway, starts) → `frontend`. The backend no longer *waits* for
`ollama-init` — it degrades to deterministic answers until the model
is present. **Without the profile:** `backend` → `frontend`; set
`AI_PROVIDER=opencode` (or `none`) when starting.

**Typical no-Ollama runs:**

```bash
# OpenCode-backed assistant (opencode serve on the host, port 4096)
AI_PROVIDER=opencode OPENCODE_MODEL=ollama/qwen:latest docker compose up -d

# No LLM at all — deterministic answers only
AI_PROVIDER=none docker compose up -d

# Full stack with local Ollama
docker compose --profile ollama up -d
```

---

## 10. Environment Variables

| Variable | Service | Purpose | Default | Required |
|---|---|---|---|---|
| `SPRING_PROFILES_ACTIVE` | backend | Activates `application-docker.yml` | — (compose sets `docker`) | In Docker |
| `APP_CORS_ALLOWED_ORIGINS` | backend | CORS allowed origins (comma-separated) | `http://localhost:5173` (default profile) / `http://localhost:3000` (docker profile) | No |
| `AI_PROVIDER` | backend | LLM backend: `ollama`, `opencode` or `none` | `ollama` | No |
| `OLLAMA_BASE_URL` | backend | Ollama endpoint used by Spring AI | `http://localhost:11434` (default) / `http://ollama:11434` (docker) | No |
| `OPENCODE_BASE_URL` | backend | OpenCode server API base URL (`opencode serve`) | `http://localhost:4096` (default) / `http://host.docker.internal:4096` (docker) | No (with `AI_PROVIDER=opencode`) |
| `OPENCODE_MODEL` | backend | Model for the OpenCode backend, in `provider/model` form (must be listed in `opencode.json`) | empty (server default) | No |
| `OPENCODE_SERVER_USERNAME` | backend | Basic-auth username for a password-protected OpenCode server | `opencode` | No |
| `OPENCODE_SERVER_PASSWORD` | backend | Basic-auth password; empty = no auth (matches `OPENCODE_SERVER_PASSWORD` on the server) | empty | No |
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
  and the backend reaches Ollama at **`http://localhost:11434`** or the
  OpenCode server at **`http://localhost:4096`** (`opencode serve`).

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
| Compose profile | **`ollama`** — only deployed with `docker compose --profile ollama up -d`; omit the profile to disable the Ollama deployment |
| Image | `ollama/ollama:latest` |
| Model | **`qwen2.5:0.5b`** (pulled by the `ollama-init` one-shot service) |
| Port | `11434` (host `11434` → container `11434`) |
| Volume | `ollama_data:/root/.ollama` (persists the model) |
| Health check | `ollama list`, 30s interval, 10s timeout, 5 retries |
| Backend URL (Docker) | `http://ollama:11434` (`OLLAMA_BASE_URL`) |
| Backend URL (host/local) | `http://localhost:11434` |
| Init behavior | `ollama-init` runs `ollama pull qwen2.5:0.5b` once, then exits (`restart: "no"`); `backend` no longer hard-waits for it (degrades gracefully) |

The backend reaches Ollama through Spring AI when
`AI_PROVIDER=ollama` (the default). `ChatModel` / `ChatClient.Builder`
are obtained through `ObjectProvider`, so if Ollama is down the app
still boots and answers from deterministic rules + tools (no model
call). To use the OpenCode server API instead, run `opencode serve`
and start the backend with `AI_PROVIDER=opencode OPENCODE_MODEL=<provider/model>`;
to run with no LLM at all, use `AI_PROVIDER=none`.

---

## 13. Local Development

### Prerequisites
- **Java 17** (the wrapper targets `VERSION_17`; a system JDK 21 is not required,
  and JDK 17 is what is installed/verified here).
- Node.js 18+ (for the React frontend; the Docker build uses Node 22).
- Ollama running locally on `http://localhost:11434` with `qwen2.5:0.5b` pulled
  (optional — the app runs offline without it).
- **OpenCode** (optional) — for the `AI_PROVIDER=opencode` backend:
  `opencode serve --port 4096`, with the model you want listed under
  `provider.ollama.models` in the project `opencode.json` (the installed
  Ollama model must be declared there, e.g. `qwen:latest`).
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
docker compose config                          # validate compose file (verified OK)
docker compose --profile ollama config         # validate with the ollama profile (verified OK)
docker compose build                           # build backend + frontend images
docker compose up -d                           # start backend + frontend (no Ollama)
docker compose --profile ollama up -d          # start ollama, ollama-init, backend, frontend
docker compose down                            # stop (volumes persist unless -v)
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
docker compose --profile ollama up -d
# Frontend: http://localhost:3000   (React SPA via Nginx)
# Backend:  http://localhost:8080   (Thymeleaf SSR + /api/v1 JSON)
# Ollama:   http://localhost:11434
```

### Stack via Docker without Ollama

```bash
# Assistant answered by a host-run OpenCode server (opencode serve :4096)
AI_PROVIDER=opencode OPENCODE_MODEL=ollama/qwen:latest docker compose up -d

# Or deterministic answers only (no LLM)
AI_PROVIDER=none docker compose up -d
```

### Stack locally (no Docker)

```bash
# terminal 1 — backend (default: Spring AI → Ollama)
./gradlew bootRun                 # http://localhost:8080

# or: backend using the OpenCode server API
AI_PROVIDER=opencode OPENCODE_MODEL=ollama/qwen:latest ./gradlew bootRun

# terminal 2 — frontend
cd frontend && npm run dev        # http://localhost:5173

# terminal 3 — Ollama (optional)
ollama serve && ollama pull qwen2.5:0.5b

# or terminal 3 — OpenCode server (for AI_PROVIDER=opencode)
opencode serve --port 4096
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

# 6b. OpenCode-backed assistant (when AI_PROVIDER=opencode)
curl -s http://localhost:4096/global/health            # {"healthy":true,...}
curl -i -X POST http://localhost:8080/assistant/ask \
     -H 'Content-Type: application/json' \
     -d '{"question":"What is an emergency fund?"}'     # LLM answer via OpenCode

# 7. Widget chat endpoint responds (blank message → HTTP 400 via validation)
curl -i -X POST http://localhost:8080/api/v1/chat/widget \
     -H 'Content-Type: application/json' \
     -d '{"message":""}'

# 8. Frontend loads (React SPA served by Nginx)
curl -i http://localhost:3000/                           # HTTP 200 index.html

# 9. Nginx proxies /api/* to the backend (prefix preserved)
curl -i "http://localhost:3000/api/v1/dashboard/goals"  # HTTP 200 JSON via Nginx
```

Checklist: Compose validates (with and without the `ollama` profile) →
backend starts (Flyway applies V1–V7) → frontend starts → Ollama healthy
(profile only) → model present → backend API responds → frontend loads →
React→Nginx→Backend works for `/api/*` and `/assistant/*` →
backend→Ollama works (or backend→OpenCode server, or the app runs
offline with deterministic answers) → database/Flyway works.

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

### React feature pages show empty data

The React SPA now calls the JSON `/api/v1` endpoints, so the pages work in both
local dev and Docker. If a page renders empty, check that the backend is up
(`docker compose ps backend`), that `APP_CORS_ALLOWED_ORIGINS` includes the dev
origin (`:5173`) in local dev, and that the browser console shows no CORS/network
error. The Thymeleaf UI on `http://localhost:8080` remains available as a
reference.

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
2. **JSON API service** — add functions in `services/api/<name>.ts` that call
   the centralized HTTP client (`getJson`/`postJson`/`postVoid`/`deleteVoid`/
   `postForm`) against the **`/api/v1`** endpoints. Do **not** call raw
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
- **Do not copy Thymeleaf/HTML-scraping patterns into React features.** The
  `legacy.ts` + `parsers.ts` adapter has been **deleted**; all React features
  use the JSON `/api/v1` endpoints via the centralized client.
- Mark code clearly: `LEGACY` (Thymeleaf SSR, `JdbcTemplate` repositories),
  `CURRENT` (JPA repositories, `ApiController`, React SPA + JSON services),
  `NEW IMPLEMENTATION`.
- The strangler pattern is intentional: `JdbcTemplate` repositories own the
  legacy write/search paths; JPA repositories own the new typed paths. Migrate
  domain-by-domain; do not rip-and-replace.

## 25. Testing

### Backend

`./gradlew clean test` runs Checkstyle, JaCoCo, and JUnit 5 (38 `@Test` methods
across 11 classes: `TransactionServiceTest` (9), `ReferenceEntitiesJpaTest` (6),
`TransactionJpaRepositoryTest` (5), `PageReadServicesTest` (5),
`ExportServiceTest` (4), `InvestmentGoalServiceTest` (4), `PersonRepositoryTest`
(4), `DashboardServiceTest` (3 — 2 failing), `AccountRepositoryTest` (3),
`CategoryRepositoryTest` (3), `OpenCodeApiClientTest` (2)).

> **Current state (verified by running `./gradlew clean test`): 38 tests, 2
> FAIL, 36 PASS.** Both failures are in `DashboardServiceTest`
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

`cd frontend && npm test` (Vitest, jsdom). `tests/api.test.ts` covers the
centralized HTTP client (`getJson`/`postJson`/`postVoid`/`deleteVoid`), the
dashboard breakdown mapping (`category_id` → `categoryId`), the transactions
create/delete service, and the browser-local chat `conversationId`
(`localStorage`) — all against a mocked `fetch`.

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
- The Ollama containers are **profile-gated** — `docker compose up -d`
  (no profile) runs backend + frontend only. To use the OpenCode server
  instead, run `opencode serve --port 4096` and set
  `AI_PROVIDER=opencode OPENCODE_MODEL=<provider/model>`.
- The `finance-network` in `docker-compose.yml` is unused (§9).
- `frontend/.env` is excluded from the Docker build (`.dockerignore`), so the
  production bundle has an empty `API_ROOT` and uses same-origin `/api/*` through
  Nginx.

## 27. Definition of Done

A task is done when:

- `./gradlew clean build` succeeds (checkstyle passes; note the
  2 pre-existing `DashboardServiceTest` failures in §25 fail the
  `test` task — see §28.4).
- `./gradlew bootRun` starts cleanly and serves `:8080`.
- New/changed endpoints are listed in this README's §4.3 inventory.
- New frontend features use the centralized HTTP client + `/api/v1` (not
  raw `fetch`).
- Database changes are new Flyway migrations (never edits to applied ones).
- Tests were actually run and their results reported honestly.
- Docker build (`docker compose build`) succeeds and
  `docker compose up -d` starts backend + frontend (add
  `--profile ollama` to also start the Ollama services).
- This README was updated if the architecture, API, or contract changed.

## 28. Current Limitations

1. **`/budget` is a placeholder** with no backend contract. Do not fabricate
   budget fields or endpoints.
2. **No authentication/authorization** (no Spring Security on the classpath).
3. **2 backend tests fail** (`DashboardServiceTest`) — see §25. Pre-existing,
   unrelated to the React migration.
4. **`./gradlew clean build` fails** on the 2 pre-existing
   `DashboardServiceTest` failures (§25). Checkstyle itself is
   clean (the 3 former violations — star imports in
   `ChatConversation` and `FloatingChatController`, and the
   359-line `FinancialAssistantService` — were fixed by the
   LLM-provider refactor, which extracted `AssistantPrompts`).
   `./gradlew clean compileJava`, `./gradlew clean test` and the
   Docker build (`./gradlew clean bootJar`) run without
   Checkstyle; the Docker image build succeeds.
5. **`finance-network` in Compose is unused** (§9).
6. **Ollama model pull** (`ollama-init`, only with `--profile ollama`)
   needs outbound access to `registry.ollama.ai`; the AI
   chat/assistant features require the `qwen2.5:0.5b` model when
   `AI_PROVIDER=ollama`. With `AI_PROVIDER=opencode` the model must
   instead be declared in `opencode.json` and installed in the Ollama
   instance the OpenCode server uses. All non-AI features work
   without any LLM.

The React SPA is fully migrated to the JSON `/api/v1` endpoints (no HTML
scraping; `legacy.ts`/`parsers.ts` removed), works in Docker via Nginx, and
`DELETE /api/v1/transactions/{id}` is implemented.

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
