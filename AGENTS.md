# AGENTS.md

Compact ramp-up for OpenCode sessions. **`README.md` is the authoritative
implementation contract** — read it before non-trivial work (it has the full API
inventory, DTO tables, Docker/Nginx details, and the new-feature playbooks).
This file lists only what an agent would otherwise miss or get wrong.

## Stack (verified from source)
- Java **17** (not 21), Spring Boot 3.4.4, Spring AI 1.0.0 (Ollama starter),
  Gradle 8.11.1, SQLite + Flyway, Jakarta Validation, Lombok.
- Spring Data **JPA is used** (only `JdbcRepositoriesAutoConfiguration` — Spring
  Data *JDBC* — is excluded; JPA works via the Hibernate community
  `SQLiteDialect`). Dual repository layer: `repository/jpa/*` (new, typed) +
  `repository/*` `JdbcTemplate` (legacy — owns the import pipeline, dynamic
  search, and older write paths). Intentional strangler migration.
- **Three UI surfaces from one deployable:** Thymeleaf SSR (`:8080`, fully
  functional), JSON REST `/api/v1` (fully implemented), and a React SPA
  (`:3000` via Nginx, migration **in progress**). React 19 + TypeScript + Vite
  + TanStack Query + react-hook-form + zod.

## Commands
- Backend: `./gradlew clean build` (**always** run after Java changes) ·
  `./gradlew bootRun` (serves `:8080`) · `./gradlew clean test`.
- Frontend: `cd frontend && npm ci && npm run dev` (`:5173`) · `npm run build`
  (`tsc -b && vite build`) · `npm test` (vitest) · `npm run lint`.
- Docker: `docker compose config` (validates) · `docker compose up -d` ·
  `docker compose up -d --build backend|frontend` · `docker compose logs -f <svc>`.

## Hard rules
- **Money:** `BigDecimal` + `RoundingMode.HALF_UP` only, inside `FinanceEngine`
  and services. The AI model never computes totals and never writes to the DB.
- **DB:** SQLite is the single source of truth; `spring.jpa.hibernate.ddl-auto=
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
- **Tests: 36 total, 2 currently FAIL** (both in `DashboardServiceTest`) —
  `FinanceEngine` needs a `JdbcTemplate`, which is unavailable in the
  `@DataJpaTest` slice. Do **not** claim "all tests pass"; run
  `./gradlew clean test` and report the real result.
- Only `Person`/`Account`/`Transaction` extend `BaseEntity` (`@MappedSuperclass`
  with `id`/`createdAt`/`updatedAt`). `Goal`/`Investment`/`MerchantRule`/
  `Category`/`ImportBatch`/`ChatConversation`/`ChatMessage` declare their own
  `@Id` (some use Lombok `@Builder` + UUID). Match the closest existing entity.
- **No `DELETE /api/v1/transactions/{id}`** — delete exists only as Thymeleaf
  `POST /transactions/{id}/delete`. Don't invent it. (Backup export/import now
  have JSON endpoints: `GET /api/v1/settings/export` and
  `POST /api/v1/settings/import`.)
- React feature pages (Dashboard, Transactions, Import, Review, Investments,
  Goals) still fetch data via `legacyApi` (`frontend/src/services/api/legacy.ts`),
  which scrapes Thymeleaf HTML. That works in local dev (`.env` sets
  `VITE_API_BASE_URL=http://localhost:8080`) but **not in Docker** — Nginx serves
  the SPA for those paths (only `/api/*` and `/assistant/*` are proxied).
  **Settings is already migrated** to the JSON API (`services/api/settings.ts`,
  using `getJson`/`postJson`). New React features must call the JSON `/api/v1`
  endpoints through the central client `frontend/src/services/http/client.ts`
  (`getJson`/`postJson`/`postForm`); never raw `fetch()` inside a component,
  and never add to `legacy.ts`.
- `/budget` is a placeholder with no backend contract. FloatingChat uses a
  hardcoded `conversationId` (all widget users share one conversation).
- Docker: `finance-network` in `docker-compose.yml` is declared but **unused**
  (services run on the default network; service-name resolution still works).
  `frontend/.env` is dockerignored, so the production bundle has an empty
  `API_ROOT` and uses same-origin `/api/*` through Nginx. Ollama owns host port
  `11434` — stop a host `ollama` if it conflicts. Model is `qwen2.5:0.5b`;
  the backend reaches it at `http://ollama:11434` in Docker vs
  `http://localhost:11434` locally.
- No authentication/authorization (no Spring Security on the classpath). The
  frontend's CSRF client plumbing (`setCsrf`/`getCsrf`) is a no-op today.
