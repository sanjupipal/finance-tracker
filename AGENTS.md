# AGENTS.md

Compact ramp-up for OpenCode sessions. Read `CLAUDE.md` and `.claude/MEMORY.md` too.

> **Partly stale (checked 2026-12-18):** database facts below were corrected. Other claims (Ollama/Spring AI, Thymeleaf, test counts, "no authentication") are unverified or wrong: `Backend/build.gradle.kts` includes Spring Security. Verify against code. Backend paths are under `Backend/`.
implementation contract** — read it before non-trivial work (it has the full API
inventory, DTO tables, Docker/Nginx details, and the new-feature playbooks).
This file lists only what an agent would otherwise miss or get wrong.

## Stack (verified from source)
- Java **17** (not 21), Spring Boot 3.4.4, Spring AI 1.0.0 (Ollama starter),
  Gradle 8.14.5, PostgreSQL 16 + Flyway, Jakarta Validation, Lombok.
- **Two selectable LLM backends** behind `AssistantLlm`
  (`ai/llm/`), chosen by `app.ai.provider` (env `AI_PROVIDER`):
  `ollama` (default — Spring AI `ChatClient`), `opencode` (the
  OpenCode server API, `opencode serve` :4096, client in
  `ai/opencode/OpenCodeApiClient`), or `none` (deterministic only).
  All degrade gracefully when the model server is unreachable.
- Spring Data **JPA is used** (only `JdbcRepositoriesAutoConfiguration` — Spring
  Data *JDBC* — is excluded; JPA works via Hibernate
  `PostgreSQLDialect`). Dual repository layer: `repository/jpa/*` (new, typed) +
  `repository/*` `JdbcTemplate` (legacy — owns the import pipeline, dynamic
  search, and older write paths). Intentional strangler migration.
- **Three UI surfaces from one deployable:** Thymeleaf SSR (`:8080`, fully
  functional), JSON REST `/api/v1` (fully implemented), and a React SPA
  (`:3000` via Nginx, migration **complete** — the primary UI). React 19 +
  TypeScript + Vite + TanStack Query + react-hook-form + zod.

## Commands
- Backend (run inside `Backend/`): `./gradlew clean build` (**always** run after Java changes) ·
  `./gradlew bootRun` (serves `:8080`) · `./gradlew clean test`.
- Frontend: `cd frontend && npm ci && npm run dev` (`:5173`) · `npm run build`
  (`tsc -b && vite build`) · `npm test` (vitest) · `npm run lint`.
- Docker: `docker compose config` (validates) ·
  `docker compose up -d` (backend + frontend only) ·
  `docker compose --profile ollama up -d` (adds ollama + ollama-init) ·
  `docker compose up -d --build backend|frontend` · `docker compose logs -f <svc>`.

## Hard rules
- **Money:** `BigDecimal` + `RoundingMode.HALF_UP` only, inside `FinanceEngine`
  and services. The AI model never computes totals and never writes to the DB.
- **DB:** PostgreSQL 16 is the single source of truth; `spring.jpa.hibernate.ddl-auto=
  validate` (Hibernate never creates/alters schema). Every schema/seed change is
  a new Flyway `V<n+1>__desc.sql`; **never edit an applied migration**.
- **API boundary:** validated `record` DTOs only; entities never leave the
  service layer (convert via `DtoMapper`). No business logic in controllers.
  Services use `@Slf4j`; DTOs carry Jakarta Validation on all write paths.
- **New endpoints** are JSON under `/api/v1` in `ApiController`. The only
  exception is the pre-existing `POST /assistant/ask`, which is JSON but
  deliberately **not** under `/api/v1`.
- Checkstyle (`checkstyle.xml`): no unused imports, no star imports, **300-line
  file-length limit**, max 1000 warnings. JaCoCo runs with `test`.

## Gotchas an agent will miss
- **Tests** need Docker (Testcontainers `postgres:16-alpine`). Run
  `./gradlew clean test` in `Backend/` and report the real result.
- **Ollama deployment is profile-gated:** `ollama` and `ollama-init`
  in `docker-compose.yml` carry `profiles: [ollama]` — the flag to
  disable the Ollama deployment is simply *not* passing
  `--profile ollama`. `backend` therefore has **no** `depends_on` on
  them (Compose rejects `depends_on` on profile-disabled services);
  it degrades to deterministic answers until a backend is reachable.
- **`AI_PROVIDER` selects the LLM backend** (`ollama` | `opencode` |
  `none`; default `ollama`). With `opencode`, the backend calls the
  OpenCode server API (`opencode serve`, default `:4096`;
  `OPENCODE_BASE_URL`, `OPENCODE_MODEL` in `provider/model` form).
  The model **must be declared in the project `opencode.json`**
  under `provider.ollama.models` AND installed in the Ollama
  instance OpenCode uses, or the call fails with
  `ProviderModelNotFoundError`. `OpenCodeApiClient` disables every
  OpenCode tool per request (`tools-enabled: false`) — keep it that
  way; the finance assistant is read-only.
- Only `Person`/`Account`/`Transaction` extend `BaseEntity` (`@MappedSuperclass`
  with `id`/`createdAt`/`updatedAt`). `Goal`/`Investment`/`MerchantRule`/
  `Category`/`ImportBatch`/`ChatConversation`/`ChatMessage` declare their own
  `@Id` (some use Lombok `@Builder` + UUID). Match the closest existing entity.
- **`DELETE /api/v1/transactions/{id}` exists** (returns `204`) in
  `ApiController`; the React SPA uses it. The Thymeleaf
  `POST /transactions/{id}/delete` remains for the SSR UI. Backup
  export/import have JSON endpoints: `GET /api/v1/settings/export` and
  `POST /api/v1/settings/import`.
- **The React SPA is fully migrated to the JSON API.** Every feature page
  (Dashboard, Transactions, Import, Review, Investments, Goals, Settings) calls
  typed services under `frontend/src/services/api/` (`dashboard.ts`,
  `transactions.ts`, `imports.ts`, `review.ts`, `investments.ts`, `goals.ts`,
  `settings.ts`, `chat.ts`) through the central client
  `frontend/src/services/http/client.ts` (`getJson`/`postJson`/`postNoBodyJson`/
  `postVoid`/`deleteVoid`/`postForm`). The `legacyApi` HTML-scraping adapter
  (`legacy.ts` + `parsers.ts`) has been **deleted**. Never call raw `fetch()`
  inside a component.
- The HTTP client uses `credentials: 'same-origin'` (no auth exists). This is
  required so cross-origin dev calls (`:5173`→`:8080`) are not blocked by CORS
  (the backend sets `allowCredentials(false)`).
- `/budget` is a placeholder with no backend contract. FloatingChat uses a
  browser-local `conversationId` persisted in `localStorage` (kept in sync with
  the backend's response), so each browser keeps its own conversation.
- Docker: `finance-network` in `docker-compose.yml` is declared but **unused**
  (services run on the default network; service-name resolution still works).
  `frontend/.env` is dockerignored, so the production bundle has an empty
  `API_ROOT` and uses same-origin `/api/*` through Nginx. Ollama owns host port
  `11434` — stop a host `ollama` if it conflicts. Model is `qwen2.5:0.5b`;
  the backend reaches it at `http://ollama:11434` in Docker vs
  `http://localhost:11434` locally. In Docker with `AI_PROVIDER=opencode`,
  the backend reaches a host `opencode serve` at
  `http://host.docker.internal:4096` (`host-gateway` extra host).
- Authentication and authorization exist (Spring Security, Spring Session JDBC);
  see `SecurityConfig`.
